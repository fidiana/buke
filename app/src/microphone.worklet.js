// Runs beside the page, on the browser's sound thread. Turns the microphone into what the server expects:
// 16,000 samples a second, 2 bytes each, sent in pieces of a twentieth of a second.
const RATE = 16000
const PIECE = RATE / 20

class Microphone extends AudioWorkletProcessor {
  constructor() {
    super()
    this.step = sampleRate / RATE
    this.sum = 0
    this.count = 0
    this.next = this.step
    this.position = 0
    this.piece = new Int16Array(PIECE)
    this.filled = 0
  }

  process([input]) {
    const samples = input[0]
    if (!samples) return true
    for (const sample of samples) {
      // Average the microphone's samples that fall within one of ours (usually three of them).
      this.sum += sample
      this.count++
      if (++this.position < this.next) continue
      this.next += this.step
      this.piece[this.filled++] = Math.max(-1, Math.min(1, this.sum / this.count)) * 0x7fff
      this.sum = 0
      this.count = 0
      if (this.filled === PIECE) {
        this.port.postMessage(this.piece.slice().buffer)
        this.filled = 0
      }
    }
    return true
  }
}

registerProcessor('microphone', Microphone)
