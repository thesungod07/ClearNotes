import { strFromU8, strToU8, unzipSync, zipSync } from 'fflate';
import type {
  AppSettings,
  AudioRecording,
  CustomSticker,
  FavoritePreset,
  Folder,
  Notebook,
} from '../types/models';
import { getDB } from './db';

export interface BackupManifest {
  app: 'ClearNotes';
  version: number;
  exportedAt: number;
  blobTypes: Record<string, string>;
}

export interface BackupPayload {
  manifest: BackupManifest;
  folders: Folder[];
  notebooks: Notebook[];
  recordings: AudioRecording[];
  stickers: CustomSticker[];
  favorites?: FavoritePreset[];
  settings?: AppSettings;
  blobs: Record<string, { data: Uint8Array; type: string }>;
}

export function buildBackupArchive(payload: Omit<BackupPayload, 'manifest'>): Uint8Array {
  const blobTypes: Record<string, string> = {};
  const files: Record<string, Uint8Array> = {};

  for (const [id, entry] of Object.entries(payload.blobs)) {
    blobTypes[id] = entry.type || 'application/octet-stream';
    files[`blobs/${id}`] = entry.data;
  }

  const manifest: BackupManifest = {
    app: 'ClearNotes',
    version: 1,
    exportedAt: Date.now(),
    blobTypes,
  };

  files['manifest.json'] = strToU8(JSON.stringify(manifest, null, 2));
  files['folders.json'] = strToU8(JSON.stringify(payload.folders));
  files['notebooks.json'] = strToU8(JSON.stringify(payload.notebooks));
  files['recordings.json'] = strToU8(JSON.stringify(payload.recordings));
  files['stickers.json'] = strToU8(JSON.stringify(payload.stickers));
  files['meta.json'] = strToU8(
    JSON.stringify({
      favorites: payload.favorites,
      settings: payload.settings,
    }),
  );

  return zipSync(files, { level: 6 });
}

export function parseBackupArchive(archiveBytes: Uint8Array): BackupPayload {
  const entries = unzipSync(archiveBytes);
  if (!entries['manifest.json']) {
    throw new Error('Invalid ClearNotes backup archive: missing manifest.json');
  }

  const manifest = JSON.parse(strFromU8(entries['manifest.json'])) as BackupManifest;
  if (manifest.app !== 'ClearNotes') {
    throw new Error('Archive is not a ClearNotes backup');
  }

  const folders = entries['folders.json']
    ? (JSON.parse(strFromU8(entries['folders.json'])) as Folder[])
    : [];
  const notebooks = entries['notebooks.json']
    ? (JSON.parse(strFromU8(entries['notebooks.json'])) as Notebook[])
    : [];
  const recordings = entries['recordings.json']
    ? (JSON.parse(strFromU8(entries['recordings.json'])) as AudioRecording[])
    : [];
  const stickers = entries['stickers.json']
    ? (JSON.parse(strFromU8(entries['stickers.json'])) as CustomSticker[])
    : [];
  const meta = entries['meta.json']
    ? (JSON.parse(strFromU8(entries['meta.json'])) as {
        favorites?: FavoritePreset[];
        settings?: AppSettings;
      })
    : {};

  const blobs: Record<string, { data: Uint8Array; type: string }> = {};
  for (const [path, bytes] of Object.entries(entries)) {
    if (path.startsWith('blobs/')) {
      const id = path.slice('blobs/'.length);
      blobs[id] = {
        data: bytes,
        type: manifest.blobTypes?.[id] ?? 'application/octet-stream',
      };
    }
  }

  return {
    manifest,
    folders,
    notebooks,
    recordings,
    stickers,
    favorites: meta.favorites,
    settings: meta.settings,
    blobs,
  };
}

export async function exportLibraryBackup(): Promise<Blob> {
  const db = await getDB();
  const folders = await db.getAll('folders');
  const notebooks = await db.getAll('notebooks');
  const recordings = await db.getAll('recordings');
  const stickers = await db.getAll('stickers');
  const allBlobs = await db.getAll('blobs');
  const favMeta = await db.get('meta', 'favorites');
  const settingsMeta = await db.get('meta', 'settings');

  const blobs: Record<string, { data: Uint8Array; type: string }> = {};
  for (const row of allBlobs) {
    const ab = await row.blob.arrayBuffer();
    blobs[row.id] = {
      data: new Uint8Array(ab),
      type: row.blob.type || 'application/octet-stream',
    };
  }

  const zipBytes = buildBackupArchive({
    folders,
    notebooks,
    recordings,
    stickers,
    favorites: favMeta?.value as FavoritePreset[] | undefined,
    settings: settingsMeta?.value as AppSettings | undefined,
    blobs,
  });

  return new Blob([zipBytes as BlobPart], { type: 'application/zip' });
}

export async function importLibraryBackup(file: File): Promise<void> {
  const buffer = new Uint8Array(await file.arrayBuffer());
  const parsed = parseBackupArchive(buffer);

  const db = await getDB();
  const tx = db.transaction(
    ['folders', 'notebooks', 'recordings', 'stickers', 'blobs', 'meta'],
    'readwrite',
  );

  await Promise.all([
    tx.objectStore('folders').clear(),
    tx.objectStore('notebooks').clear(),
    tx.objectStore('recordings').clear(),
    tx.objectStore('stickers').clear(),
    tx.objectStore('blobs').clear(),
  ]);

  for (const f of parsed.folders) await tx.objectStore('folders').put(f);
  for (const n of parsed.notebooks) await tx.objectStore('notebooks').put(n);
  for (const r of parsed.recordings) await tx.objectStore('recordings').put(r);
  for (const s of parsed.stickers) await tx.objectStore('stickers').put(s);
  for (const [id, entry] of Object.entries(parsed.blobs)) {
    const copy = new Uint8Array(entry.data.length);
    copy.set(entry.data);
    await tx.objectStore('blobs').put({
      id,
      blob: new Blob([copy.buffer], { type: entry.type }),
    });
  }

  if (parsed.favorites) {
    await tx.objectStore('meta').put({ key: 'favorites', value: parsed.favorites });
  }
  if (parsed.settings) {
    await tx.objectStore('meta').put({ key: 'settings', value: parsed.settings });
  }
  await tx.objectStore('meta').put({ key: 'seeded_v1', value: true });

  await tx.done;
}
