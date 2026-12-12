import { describe, expect, it } from 'vitest';
import { buildBackupArchive, parseBackupArchive } from '../backup';
import type { Folder, Notebook } from '../../types/models';

describe('ClearNotes Zip Backup Round-Trip', () => {
  it('packs and unpacks folders, notebooks, and binary blobs accurately', () => {
    const folders: Folder[] = [
      {
        id: 'f1',
        name: 'Physics',
        parentId: null,
        color: '#3B82F6',
        icon: 'folder',
        createdAt: 100,
        updatedAt: 100,
      },
    ];
    const notebooks: Notebook[] = [
      {
        id: 'nb1',
        title: 'Quantum Notes',
        folderId: 'f1',
        mode: 'paged',
        cover: {
          styleId: 'academic-navy',
          primaryColor: '#1E3A5F',
          accentColor: '#93C5FD',
          showTitle: true,
        },
        defaultTemplate: 'grid',
        defaultPaperColor: 'white',
        defaultPaperSize: 'ipad',
        defaultOrientation: 'portrait',
        defaultSpacing: 28,
        pages: [],
        audioIds: [],
        isFavorite: true,
        isTrashed: false,
        createdAt: 100,
        updatedAt: 200,
      },
    ];
    const sampleBlob = new Uint8Array([1, 2, 3, 4, 5, 99]);

    const archive = buildBackupArchive({
      folders,
      notebooks,
      recordings: [],
      stickers: [],
      blobs: {
        blob_1: { data: sampleBlob, type: 'application/octet-stream' },
      },
    });

    const parsed = parseBackupArchive(archive);
    expect(parsed.manifest.app).toBe('ClearNotes');
    expect(parsed.folders).toEqual(folders);
    expect(parsed.notebooks).toEqual(notebooks);
    expect(Array.from(parsed.blobs.blob_1.data)).toEqual([1, 2, 3, 4, 5, 99]);
  });
});
