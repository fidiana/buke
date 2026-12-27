/** What was said, and the words that may be misheard. */
export type Heard = { text: string; unsure: string[] }

export type Live = {
  send: (piece: ArrayBuffer) => void
  /** Ends the sound and gives the final text. Fails when the live connection did not work. */
  finish: () => Promise<Heard>
}

type Message = { text?: string; unsure?: string[]; done?: boolean; error?: string }

/** The longest wait for the last words after talking stops. */
const LAST_WORDS = 4000

/** Sends sound to the server while someone talks, and gives everything heard so far each time it changes. */
export function listenLive(onText: (text: string) => void, signal: AbortSignal): Live {
  const socket = new WebSocket(`${location.protocol === 'https:' ? 'wss' : 'ws'}://${location.host}/api/listen`)
  socket.binaryType = 'arraybuffer'
  // Sound from before the connection was ready, so the first word is not lost.
  const waiting: (ArrayBuffer | string)[] = []
  const put = (data: ArrayBuffer | string) => {
    if (socket.readyState === WebSocket.CONNECTING) waiting.push(data)
    else if (socket.readyState === WebSocket.OPEN) socket.send(data)
  }

  const final = new Promise<Heard>((resolve, reject) => {
    socket.onopen = () => waiting.splice(0).forEach((data) => socket.send(data))
    socket.onmessage = (event: MessageEvent<string>) => {
      const { text, unsure, done, error } = JSON.parse(event.data) as Message
      if (error) return reject(new Error(error))
      if (done) return resolve({ text: text ?? '', unsure: unsure ?? [] })
      if (text !== undefined && !signal.aborted) onText(text)
    }
    socket.onclose = () => reject(new Error('The live connection closed.'))
  })
  // It may fail while someone is still talking; finish() reports that later.
  final.catch(() => {})
  signal.addEventListener('abort', () => socket.close())

  return {
    send: put,
    finish: () => {
      put('stop')
      const tooSlow = new Promise<never>((_, reject) => setTimeout(() => reject(new Error('The last words took too long.')), LAST_WORDS))
      return Promise.race([final, tooSlow]).finally(() => socket.close())
    },
  }
}
