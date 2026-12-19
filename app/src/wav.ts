// The speech server only accepts WAV, and the model works at 16 kHz.
const rate = 16_000

/** 16-bit mono WAV from samples between -1 and 1. */
export function encodeWav(samples: Float32Array, sampleRate = rate): ArrayBuffer {
  const view = new DataView(new ArrayBuffer(44 + samples.length * 2))
  const text = (at: number, value: string) => [...value].forEach((c, i) => view.setUint8(at + i, c.charCodeAt(0)))
  text(0, 'RIFF')
  view.setUint32(4, 36 + samples.length * 2, true)
  text(8, 'WAVE')
  text(12, 'fmt ')
  view.setUint32(16, 16, true) // size of this block
  view.setUint16(20, 1, true) // uncompressed
  view.setUint16(22, 1, true) // one channel
  view.setUint32(24, sampleRate, true)
  view.setUint32(28, sampleRate * 2, true) // bytes per second
  view.setUint16(32, 2, true) // bytes per sample
  view.setUint16(34, 16, true) // bits per sample
  text(36, 'data')
  view.setUint32(40, samples.length * 2, true)
  samples.forEach((s, i) => view.setInt16(44 + i * 2, Math.max(-1, Math.min(1, s)) * 0x7fff, true))
  return view.buffer
}

/** Turns a browser recording (WebM, MP4 or Ogg) into WAV. */
export async function toWav(recording: Blob): Promise<Blob> {
  // Decoding in a 16 kHz context also resamples.
  const context = new OfflineAudioContext(1, 1, rate)
  const audio = await context.decodeAudioData(await recording.arrayBuffer())
  const mono = new Float32Array(audio.length)
  for (let channel = 0; channel < audio.numberOfChannels; channel++) {
    audio.getChannelData(channel).forEach((s, i) => (mono[i] += s / audio.numberOfChannels))
  }
  return new Blob([encodeWav(mono)], { type: 'audio/wav' })
}
