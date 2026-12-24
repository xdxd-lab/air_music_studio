export const hz = midi => 440 * 2 ** ((midi - 69) / 12)
export function note(midi) {
  return ['C','C♯','D','D♯','E','F','F♯','G','G♯','A','A♯','B'][midi % 12] + (Math.floor(midi / 12) - 1)
}

export function row(y, count) {
  return Math.max(0, Math.min(count - 1, Math.floor(y * count)))
}

export class Board {
  constructor(send) {
    this.send = send
    this.fingers = new Map()
    this.select('bench')
  }
  select(name) {
    this.reset()
    this.name = name
    this.notes = [48, 50, 52, 55, 57]
  }
  reset() {
    this.fingers.clear()
    this.send({ type: 'mute' })
  }
  strike(i, offset) {
    this.send({ type: 'strike', key: i, hz: hz(this.notes[i]), offset })
  }
  touch(id, phase, point) {
    if (phase === 'cancelled') { this.fingers.delete(id); return }
    const i = row(point.y, this.notes.length)
    if (phase === 'began') {
      this.fingers.set(id, { i })
      this.strike(i, 0)
      return
    }
    const finger = this.fingers.get(id)
    if (!finger) return
    const steps = Math.abs(i - finger.i)
    const step = Math.sign(i - finger.i)
    for (let k = 1; k <= steps; k++) {
      this.strike(finger.i + k * step, (k - 1) * .008 / steps)
    }
    finger.i = i
    if (phase === 'ended') this.fingers.delete(id)
  }
}
