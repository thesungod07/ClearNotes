import { useEffect, useRef, useState } from 'react';
import {
  Mic,
  Pause,
  Play,
  Scissors,
  Square,
  Trash2,
  X,
  Combine,
  Flag,
  Edit3,
} from 'lucide-react';
import { getSupportedAudioMimeType, mergeAudioBlobs, trimAudioBlob } from '../../engine/audio';
import { getBlobCached, useAppStore } from '../../store/useAppStore';
import type { AudioMarker, AudioRecording, Notebook } from '../../types/models';

interface AudioPanelProps {
  notebook: Notebook;
  currentPageId: string;
  onJumpToPageId: (pageId: string) => void;
  onClose: () => void;
}

function fmtTime(sec: number): string {
  const s = Math.max(0, Math.floor(sec));
  const m = Math.floor(s / 60);
  const rem = s % 60;
  return `${m}:${rem.toString().padStart(2, '0')}`;
}

export function AudioPanel({ notebook, currentPageId, onJumpToPageId, onClose }: AudioPanelProps) {
  const recordings = useAppStore((s) => s.recordings.filter((r) => r.notebookId === notebook.id));
  const addAudioRecording = useAppStore((s) => s.addAudioRecording);
  const updateAudioRecording = useAppStore((s) => s.updateAudioRecording);
  const deleteAudioRecording = useAppStore((s) => s.deleteAudioRecording);

  const [isRecording, setIsRecording] = useState(false);
  const [isPaused, setIsPaused] = useState(false);
  const [elapsedSec, setElapsedSec] = useState(0);
  const [level, setLevel] = useState(0);
  const [markers, setMarkers] = useState<AudioMarker[]>([]);

  const [playingRecId, setPlayingRecId] = useState<string | null>(null);
  const [playUrl, setPlayUrl] = useState<string | null>(null);
  const [playbackSpeed, setPlaybackSpeed] = useState(1);
  const [trimRec, setTrimRec] = useState<AudioRecording | null>(null);
  const [trimStart, setTrimStart] = useState(0);
  const [trimEnd, setTrimEnd] = useState(0);
  const [selectedForMerge, setSelectedForMerge] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);

  const recorderRef = useRef<MediaRecorder | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const streamRef = useRef<MediaStream | null>(null);
  const timerRef = useRef<number | null>(null);
  const startTimeRef = useRef<number>(0);
  const audioCtxRef = useRef<AudioContext | null>(null);
  const rafRef = useRef<number | null>(null);
  const audioElRef = useRef<HTMLAudioElement>(null);

  useEffect(() => {
    return () => {
      if (timerRef.current) clearInterval(timerRef.current);
      if (rafRef.current) cancelAnimationFrame(rafRef.current);
      streamRef.current?.getTracks().forEach((t) => t.stop());
      audioCtxRef.current?.close();
      if (playUrl) URL.revokeObjectURL(playUrl);
    };
  }, [playUrl]);

  useEffect(() => {
    if (audioElRef.current) {
      audioElRef.current.playbackRate = playbackSpeed;
    }
  }, [playbackSpeed, playUrl]);

  const startRecording = async () => {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      streamRef.current = stream;
      const mimeType = getSupportedAudioMimeType();
      const recorder = mimeType ? new MediaRecorder(stream, { mimeType }) : new MediaRecorder(stream);
      chunksRef.current = [];

      recorder.ondataavailable = (ev) => {
        if (ev.data.size > 0) chunksRef.current.push(ev.data);
      };

      recorder.onstop = async () => {
        const finalType = recorder.mimeType || mimeType || 'audio/webm';
        const blob = new Blob(chunksRef.current, { type: finalType });
        const dur = Math.max(1, elapsedSec);
        const now = Date.now();
        const rec: AudioRecording = {
          id: `aud_${now}`,
          notebookId: notebook.id,
          title: `Recording ${recordings.length + 1}`,
          blobId: `aud_blob_${now}`,
          mimeType: finalType,
          durationSec: dur,
          trimStartSec: 0,
          trimEndSec: dur,
          markers,
          createdAt: now,
        };
        await addAudioRecording(rec, blob);
        stream.getTracks().forEach((t) => t.stop());
        setIsRecording(false);
        setIsPaused(false);
        setElapsedSec(0);
        setLevel(0);
        setMarkers([]);
      };

      // Live level meter
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      const ctx = new AudioCtx();
      audioCtxRef.current = ctx;
      const src = ctx.createMediaStreamSource(stream);
      const analyser = ctx.createAnalyser();
      analyser.fftSize = 64;
      src.connect(analyser);
      const data = new Uint8Array(analyser.frequencyBinCount);
      const tickMeter = () => {
        analyser.getByteFrequencyData(data);
        const avg = data.reduce((a, b) => a + b, 0) / Math.max(1, data.length);
        setLevel(Math.min(1, avg / 110));
        rafRef.current = requestAnimationFrame(tickMeter);
      };
      tickMeter();

      recorder.start(250);
      recorderRef.current = recorder;
      startTimeRef.current = Date.now();
      setMarkers([{ timeSec: 0, pageId: currentPageId, label: 'Start' }]);
      setIsRecording(true);
      setIsPaused(false);

      timerRef.current = window.setInterval(() => {
        setElapsedSec((prev) => prev + 1);
      }, 1000);
    } catch (err) {
      alert(`Microphone access denied or unavailable: ${(err as Error).message}`);
    }
  };

  const togglePause = () => {
    const rec = recorderRef.current;
    if (!rec) return;
    if (rec.state === 'recording') {
      rec.pause();
      if (timerRef.current) clearInterval(timerRef.current);
      setIsPaused(true);
    } else if (rec.state === 'paused') {
      rec.resume();
      timerRef.current = window.setInterval(() => setElapsedSec((p) => p + 1), 1000);
      setIsPaused(false);
    }
  };

  const stopRecording = () => {
    if (timerRef.current) clearInterval(timerRef.current);
    if (rafRef.current) cancelAnimationFrame(rafRef.current);
    audioCtxRef.current?.close();
    recorderRef.current?.stop();
  };

  const addPageMarker = () => {
    if (!isRecording) return;
    const pageNum = notebook.pages.findIndex((p) => p.id === currentPageId) + 1;
    setMarkers((m) => [
      ...m,
      { timeSec: elapsedSec, pageId: currentPageId, label: `Page ${pageNum || 1}` },
    ]);
  };

  const playRecording = async (rec: AudioRecording) => {
    if (playingRecId === rec.id && audioElRef.current) {
      if (audioElRef.current.paused) audioElRef.current.play();
      else audioElRef.current.pause();
      return;
    }
    const blob = await getBlobCached(rec.blobId);
    if (!blob) return;
    if (playUrl) URL.revokeObjectURL(playUrl);
    const url = URL.createObjectURL(blob);
    setPlayUrl(url);
    setPlayingRecId(rec.id);
  };

  const handleApplyTrim = async () => {
    if (!trimRec) return;
    setBusy(true);
    try {
      const blob = await getBlobCached(trimRec.blobId);
      if (!blob) return;
      const { blob: trimmed, durationSec } = await trimAudioBlob(blob, trimStart, trimEnd);
      await updateAudioRecording(
        {
          ...trimRec,
          mimeType: trimmed.type,
          durationSec,
          trimStartSec: 0,
          trimEndSec: durationSec,
        },
        trimmed,
      );
      setTrimRec(null);
    } catch (err) {
      alert(`Trim failed: ${(err as Error).message}`);
    } finally {
      setBusy(false);
    }
  };

  const handleMergeSelected = async () => {
    if (selectedForMerge.length < 2) return;
    setBusy(true);
    try {
      const targetRecs = recordings.filter((r) => selectedForMerge.includes(r.id));
      const blobs: Blob[] = [];
      for (const r of targetRecs) {
        const b = await getBlobCached(r.blobId);
        if (b) blobs.push(b);
      }
      const { blob: mergedBlob, durationSec } = await mergeAudioBlobs(blobs);
      const now = Date.now();
      await addAudioRecording(
        {
          id: `aud_${now}`,
          notebookId: notebook.id,
          title: `Merged (${targetRecs.length} clips)`,
          blobId: `aud_blob_${now}`,
          mimeType: mergedBlob.type,
          durationSec,
          trimStartSec: 0,
          trimEndSec: durationSec,
          markers: [],
          createdAt: now,
        },
        mergedBlob,
      );
      setSelectedForMerge([]);
    } catch (err) {
      alert(`Merge failed: ${(err as Error).message}`);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="frosted-bar fixed right-4 bottom-4 z-40 flex w-88 max-w-[92vw] flex-col rounded-2xl bg-[var(--bg-surface-solid)] p-3.5 text-sm">
      <div className="mb-3 flex items-center justify-between">
        <div className="flex items-center gap-2 font-semibold">
          <Mic className="h-4 w-4 text-red-500" />
          Lecture Audio
        </div>
        <button onClick={onClose} className="rounded-full p-1 hover:bg-[var(--bg-muted)]">
          <X className="h-4 w-4" />
        </button>
      </div>

      {/* Recorder Controls */}
      <div className="mb-3 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-app)] p-3">
        {isRecording ? (
          <div className="space-y-2.5">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <span className={`h-2.5 w-2.5 rounded-full bg-red-500 ${isPaused ? '' : 'animate-pulse'}`} />
                <span className="font-mono text-sm font-bold">{fmtTime(elapsedSec)}</span>
              </div>
              <div className="flex h-5 items-center gap-0.5">
                {[0.3, 0.7, 1, 0.8, 0.5, 0.9, 0.4].map((m, i) => (
                  <span
                    key={i}
                    className="w-1 rounded-full bg-red-500 transition-all"
                    style={{ height: `${Math.max(20, Math.round(level * m * 100))}%` }}
                  />
                ))}
              </div>
            </div>
            <div className="flex items-center gap-2">
              <button
                onClick={togglePause}
                className="flex flex-1 items-center justify-center gap-1 rounded-lg bg-[var(--bg-surface-solid)] py-1.5 text-xs font-medium"
              >
                {isPaused ? <Play className="h-3.5 w-3.5" /> : <Pause className="h-3.5 w-3.5" />}
                {isPaused ? 'Resume' : 'Pause'}
              </button>
              <button
                onClick={addPageMarker}
                className="flex items-center gap-1 rounded-lg bg-[var(--bg-surface-solid)] px-2.5 py-1.5 text-xs font-medium"
                title="Bookmark current page timestamp"
              >
                <Flag className="h-3.5 w-3.5 text-[var(--accent)]" /> Mark
              </button>
              <button
                onClick={stopRecording}
                className="flex items-center gap-1 rounded-lg bg-red-500 px-3 py-1.5 text-xs font-semibold text-white"
              >
                <Square className="h-3 w-3 fill-white" /> Stop
              </button>
            </div>
          </div>
        ) : (
          <button
            onClick={startRecording}
            className="flex w-full items-center justify-center gap-2 rounded-xl bg-red-500 py-2 text-xs font-semibold text-white shadow-xs hover:bg-red-600"
          >
            <Mic className="h-4 w-4" /> Start Local Recording
          </button>
        )}
      </div>

      {/* Active Player */}
      {playUrl && (
        <div className="mb-3 space-y-1.5 rounded-xl bg-[var(--bg-app)] p-2.5">
          <audio ref={audioElRef} src={playUrl} controls autoPlay className="h-8 w-full" />
          <div className="flex items-center justify-between text-[11px] text-[var(--text-secondary)]">
            <span>Playback Speed</span>
            <div className="flex gap-1">
              {[0.75, 1, 1.25, 1.5, 2].map((sp) => (
                <button
                  key={sp}
                  onClick={() => setPlaybackSpeed(sp)}
                  className={`rounded px-1.5 py-0.5 ${
                    playbackSpeed === sp ? 'bg-[var(--accent)] text-white' : 'bg-[var(--bg-surface-solid)]'
                  }`}
                >
                  {sp}x
                </button>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* Merge Bar */}
      {selectedForMerge.length >= 2 && (
        <button
          disabled={busy}
          onClick={handleMergeSelected}
          className="mb-2 flex w-full items-center justify-center gap-1.5 rounded-xl bg-[var(--accent)] py-1.5 text-xs font-semibold text-white"
        >
          <Combine className="h-3.5 w-3.5" /> Merge {selectedForMerge.length} Clips
        </button>
      )}

      {/* Trim Editor */}
      {trimRec && (
        <div className="mb-3 space-y-2 rounded-xl border border-[var(--accent)] bg-[var(--accent-soft)] p-2.5 text-xs">
          <div className="font-semibold">Trim &ldquo;{trimRec.title}&rdquo;</div>
          <div className="flex items-center gap-2">
            <span>Start: {fmtTime(trimStart)}</span>
            <input
              type="range"
              min={0}
              max={Math.max(1, trimEnd - 0.5)}
              step={0.5}
              value={trimStart}
              onChange={(e) => setTrimStart(Number(e.target.value))}
              className="flex-1"
            />
          </div>
          <div className="flex items-center gap-2">
            <span>End: {fmtTime(trimEnd)}</span>
            <input
              type="range"
              min={Math.min(trimRec.durationSec, trimStart + 0.5)}
              max={trimRec.durationSec}
              step={0.5}
              value={trimEnd}
              onChange={(e) => setTrimEnd(Number(e.target.value))}
              className="flex-1"
            />
          </div>
          <div className="flex justify-end gap-2">
            <button onClick={() => setTrimRec(null)} className="rounded px-2 py-1 hover:bg-black/10">
              Cancel
            </button>
            <button
              disabled={busy}
              onClick={handleApplyTrim}
              className="rounded bg-[var(--accent)] px-3 py-1 font-semibold text-white"
            >
              Save Trim
            </button>
          </div>
        </div>
      )}

      {/* Recordings List */}
      <div className="max-h-56 space-y-1.5 overflow-y-auto">
        {recordings.length === 0 ? (
          <p className="py-3 text-center text-xs text-[var(--text-secondary)]">
            No recordings in this notebook yet.
          </p>
        ) : (
          recordings.map((rec) => (
            <div
              key={rec.id}
              className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-app)] p-2"
            >
              <div className="flex items-center justify-between gap-2">
                <div className="flex min-w-0 items-center gap-2">
                  <input
                    type="checkbox"
                    checked={selectedForMerge.includes(rec.id)}
                    onChange={(e) =>
                      setSelectedForMerge((prev) =>
                        e.target.checked ? [...prev, rec.id] : prev.filter((id) => id !== rec.id),
                      )
                    }
                    title="Select to merge"
                  />
                  <button
                    onClick={() => playRecording(rec)}
                    className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-[var(--accent)] text-white"
                  >
                    <Play className="h-3.5 w-3.5" />
                  </button>
                  <div className="min-w-0">
                    <div className="truncate text-xs font-semibold">{rec.title}</div>
                    <div className="text-[10px] text-[var(--text-secondary)]">
                      {fmtTime(rec.durationSec)}
                    </div>
                  </div>
                </div>
                <div className="flex items-center gap-0.5">
                  <button
                    onClick={() => {
                      const next = prompt('Rename recording', rec.title);
                      if (next) updateAudioRecording({ ...rec, title: next });
                    }}
                    className="rounded p-1 hover:bg-[var(--bg-muted)]"
                    title="Rename"
                  >
                    <Edit3 className="h-3.5 w-3.5" />
                  </button>
                  <button
                    onClick={() => {
                      setTrimRec(rec);
                      setTrimStart(0);
                      setTrimEnd(rec.durationSec);
                    }}
                    className="rounded p-1 hover:bg-[var(--bg-muted)]"
                    title="Trim"
                  >
                    <Scissors className="h-3.5 w-3.5" />
                  </button>
                  <button
                    onClick={() => deleteAudioRecording(rec.id)}
                    className="rounded p-1 text-red-500 hover:bg-red-500/10"
                    title="Delete"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>

              {rec.markers.length > 0 && (
                <div className="mt-1.5 flex flex-wrap gap-1">
                  {rec.markers.map((m, idx) => (
                    <button
                      key={idx}
                      onClick={() => {
                        onJumpToPageId(m.pageId);
                        if (audioElRef.current && playingRecId === rec.id) {
                          audioElRef.current.currentTime = m.timeSec;
                        }
                      }}
                      className="rounded bg-[var(--bg-surface-solid)] px-1.5 py-0.5 text-[10px] text-[var(--accent)] hover:underline"
                    >
                      {m.label ?? 'Page'} @ {fmtTime(m.timeSec)}
                    </button>
                  ))}
                </div>
              )}
            </div>
          ))
        )}
      </div>
    </div>
  );
}
