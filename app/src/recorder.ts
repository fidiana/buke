import worklet from './microphone.worklet.js?url&no-inline'

export type Recording = {
  stop: () => void
  cancel: () => void
  /** New words were recognized, so the person is still talking, even if too softly for the loudness check. */
  heard: () => void
}

type Handlers = {
  /** Loudness from 0 to 1, about ten times a second. */
  onLevel: (level: number) => void
  /** Small pieces of sound while recording, for the live words. */
  onSound: (piece: ArrayBuffer) => void
  onDone: (audio: Blob) => void
  onSilent: () => void
}

const formats = ['audio/webm;codecs=opus', 'audio/webm', 'audio/mp4', 'audio/ogg;codecs=opus']
const speaking = 0.025
/** How long someone may pause to think before the recording ends by itself. Done ends it at once. */
const PAUSE = 3000

export async function startRecording({ onLevel, onSound, onDone, onSilent }: Handlers): Promise<Recording> {
  if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === 'undefined') {
    throw new Error('This browser cannot record here. Type it instead.')
  }
  let stream: MediaStream
  try {
    stream = await navigator.mediaDevices.getUserMedia({ audio: true })
  } catch (error) {
    const denied = error instanceof DOMException && error.name === 'NotAllowedError'
    throw new Error(denied ? 'Microphone access is blocked. Allow it in your browser, or type it instead.' : 'No microphone was found. Type it instead.')
  }

  const mimeType = formats.find((f) => MediaRecorder.isTypeSupported(f))
  const recorder = new MediaRecorder(stream, mimeType ? { mimeType } : undefined)
  const chunks: Blob[] = []
  const context = new AudioContext()
  void context.resume()
  const analyser = context.createAnalyser()
  analyser.fftSize = 1024
  const source = context.createMediaStreamSource(stream)
  source.connect(analyser)
  try {
    await context.audioWorklet.addModule(worklet)
    const microphone = new AudioWorkletNode(context, 'microphone', { numberOfOutputs: 0, channelCount: 1, channelCountMode: 'explicit' })
    microphone.port.onmessage = (event: MessageEvent<ArrayBuffer>) => onSound(event.data)
    source.connect(microphone)
  } catch {
    // No live words in this browser. The whole recording is still sent at the end.
  }
  const samples = new Float32Array(analyser.fftSize)

  const started = Date.now()
  let lastSpeech = 0
  let send = true

  const stop = () => {
    if (recorder.state !== 'inactive') recorder.stop()
  }
  const timer = setInterval(() => {
    analyser.getFloatTimeDomainData(samples)
    const level = Math.sqrt(samples.reduce((sum, v) => sum + v * v, 0) / samples.length)
    onLevel(Math.min(1, level * 6))
    const now = Date.now()
    if (level > speaking) lastSpeech = now
    if (now - started > 60_000) return stop()
    // Without a running analyser silence cannot be judged, so wait for the Stop button.
    if (context.state !== 'running') return
    if (lastSpeech && now - lastSpeech > PAUSE) return stop()
    if (!lastSpeech && now - started > 10_000) {
      send = false
      stop()
      onSilent()
    }
  }, 100)

  const release = () => {
    clearInterval(timer)
    stream.getTracks().forEach((track) => track.stop())
    if (context.state !== 'closed') void context.close()
  }

  recorder.ondataavailable = (event) => {
    if (event.data.size) chunks.push(event.data)
  }
  recorder.onstop = () => {
    release()
    if (send) onDone(new Blob(chunks, { type: recorder.mimeType || mimeType || 'audio/webm' }))
  }
  recorder.start()

  return {
    stop,
    heard: () => {
      lastSpeech = Date.now()
    },
    cancel: () => {
      send = false
      stop()
      release()
    },
  }
}
