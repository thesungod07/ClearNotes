export function getSupportedAudioMimeType(): string {
  if (typeof MediaRecorder === 'undefined') return 'audio/webm';
  const candidates = [
    'audio/mp4',
    'audio/webm;codecs=opus',
    'audio/webm',
    'audio/ogg;codecs=opus',
  ];
  for (const mime of candidates) {
    if (MediaRecorder.isTypeSupported(mime)) {
      return mime;
    }
  }
  return '';
}

function encodeWavFromAudioBuffer(buffer: AudioBuffer): Blob {
  const numChannels = Math.min(2, buffer.numberOfChannels);
  const sampleRate = buffer.sampleRate;
  const numSamples = buffer.length;
  const bytesPerSample = 2;
  const blockAlign = numChannels * bytesPerSample;
  const byteRate = sampleRate * blockAlign;
  const dataSize = numSamples * blockAlign;

  const arrayBuffer = new ArrayBuffer(44 + dataSize);
  const view = new DataView(arrayBuffer);

  const writeStr = (offset: number, str: string) => {
    for (let i = 0; i < str.length; i++) {
      view.setUint8(offset + i, str.charCodeAt(i));
    }
  };

  writeStr(0, 'RIFF');
  view.setUint32(4, 36 + dataSize, true);
  writeStr(8, 'WAVE');
  writeStr(12, 'fmt ');
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true); // PCM
  view.setUint16(22, numChannels, true);
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, byteRate, true);
  view.setUint16(32, blockAlign, true);
  view.setUint16(34, 16, true);
  writeStr(36, 'data');
  view.setUint32(40, dataSize, true);

  let offset = 44;
  const channels = [];
  for (let ch = 0; ch < numChannels; ch++) {
    channels.push(buffer.getChannelData(ch));
  }

  for (let i = 0; i < numSamples; i++) {
    for (let ch = 0; ch < numChannels; ch++) {
      const s = Math.max(-1, Math.min(1, channels[ch][i]));
      view.setInt16(offset, s < 0 ? s * 0x8000 : s * 0x7fff, true);
      offset += 2;
    }
  }

  return new Blob([arrayBuffer], { type: 'audio/wav' });
}

export async function trimAudioBlob(
  blob: Blob,
  startSec: number,
  endSec: number,
): Promise<{ blob: Blob; durationSec: number }> {
  const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
  const ctx = new AudioCtx();
  try {
    const decoded = await ctx.decodeAudioData(await blob.arrayBuffer());
    const startSample = Math.max(0, Math.floor(startSec * decoded.sampleRate));
    const endSample = Math.min(decoded.length, Math.ceil(endSec * decoded.sampleRate));
    const frameCount = Math.max(1, endSample - startSample);

    const out = ctx.createBuffer(decoded.numberOfChannels, frameCount, decoded.sampleRate);
    for (let ch = 0; ch < decoded.numberOfChannels; ch++) {
      const src = decoded.getChannelData(ch);
      const dst = out.getChannelData(ch);
      dst.set(src.subarray(startSample, startSample + frameCount));
    }

    return {
      blob: encodeWavFromAudioBuffer(out),
      durationSec: frameCount / decoded.sampleRate,
    };
  } finally {
    await ctx.close();
  }
}

export async function mergeAudioBlobs(blobs: Blob[]): Promise<{ blob: Blob; durationSec: number }> {
  const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
  const ctx = new AudioCtx();
  try {
    const buffers: AudioBuffer[] = [];
    for (const b of blobs) {
      buffers.push(await ctx.decodeAudioData(await b.arrayBuffer()));
    }
    if (buffers.length === 0) throw new Error('No audio blobs to merge');

    const sampleRate = buffers[0].sampleRate;
    const numChannels = Math.max(...buffers.map((b) => b.numberOfChannels));
    const totalLength = buffers.reduce((sum, b) => sum + b.length, 0);

    const out = ctx.createBuffer(numChannels, totalLength, sampleRate);
    let offset = 0;
    for (const buf of buffers) {
      for (let ch = 0; ch < numChannels; ch++) {
        const src = buf.getChannelData(Math.min(ch, buf.numberOfChannels - 1));
        out.getChannelData(ch).set(src, offset);
      }
      offset += buf.length;
    }

    return {
      blob: encodeWavFromAudioBuffer(out),
      durationSec: totalLength / sampleRate,
    };
  } finally {
    await ctx.close();
  }
}
