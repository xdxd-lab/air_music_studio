export const hz = midi => 440 * 2 ** ((midi - 69) / 12)
export function note(midi) {
  return ['C','C♯','D','D♯','E','F','F♯','G','G♯','A','A♯','B'][midi % 12] + (Math.floor(midi / 12) - 1)
}

export function row(y, count) {
  return Math.max(0, Math.min(count - 1, Math.floor(y * count)))
}

export const qin = [36, 38, 41, 43, 45, 48, 50]
export const hui = [1/8, 1/6, 1/5, 1/4, 1/3, 2/5, 1/2, 3/5, 2/3, 3/4, 4/5, 5/6, 7/8]
export const partial = [8, 6, 5, 4, 3, 5, 2, 5, 3, 4, 5, 6, 8]
export const bridge = .97, span = .9, pluckAt = .884
export const huiX = i => bridge - span * hui[i]
const lengthAt = x => Math.max(.095, Math.min(1, (bridge - x) / span))
export function nearestHui(x) {
  let best = 0
  for (let i = 1; i < hui.length; i++) {
    if (Math.abs(x - huiX(i)) < Math.abs(x - huiX(best))) best = i
  }
  return best
}

// 瑟由下往上，內九接中七，外九重複內九。絕對音高為試奏設定。
const nine = [67,64,62,60,57,55,52,50,48]
export const se = [...nine, 84,81,79,76,74,72,69, ...nine]

// 香港揚琴協會 402 型音名排列圖。由左至右，高音碼兩側分欄，省略短輔助碼。
export const courses = [
  [90,88,86,84,83,81,79,78,76,74,72,70,68],
  [93,91,82,80,77,75,73,71,69,67,65,63,61],
  [76,74,72,70,68,66,64,62,60,58,56],
  [67,65,63,61,59,57,55,53,51,49],
  [60,58,56,54,52,50,48,47,45,43,41],
]
export function pad(x, y) {
  const column = row(x, courses.length)
  let index = row(y, courses[column].length)
  for (let c = 0; c < column; c++) index += courses[c].length
  return index
}

export class Board {
  constructor(send) {
    this.send = send
    this.fingers = new Map()
    this.assist = true
    this.harmonic = false
    this.select('qin')
  }
  select(name) {
    this.reset()
    this.name = name
    this.notes = { qin, yang:courses.flat(), se }[name]
  }
  reset(from, to) {
    if (to !== undefined) {
      const finger = this.fingers.get(from)
      for (const id of this.fingers.keys()) if (id !== from) this.touch(id, 'cancelled')
      this.fingers.clear()
      if (finger) this.fingers.set(to, finger)
      return
    }
    this.fingers.clear()
    this.send({ type: 'mute' })
  }
  stop(i) {
    let best
    for (const f of this.fingers.values()) {
      if (f.press && f.i === i && (!best || f.x > best.x)) best = f
    }
    return best
  }
  pitch(i) {
    const f = this.stop(i)
    const open = hz(this.notes[i])
    if (!f) return open
    if (this.harmonic) return open * partial[nearestHui(f.x)]
    return open / lengthAt(f.x + f.adjust)
  }
  strike(i, offset = 0) {
    if (this.name === 'se') {
      this.send({type:'strike', key:i, hz:hz(se[i]), tone:'silk', offset})
      return
    }
    const glass = this.harmonic && this.stop(i)
    this.send({ type:'strike', key:i, hz:this.pitch(i), tone:glass ? 'glass' : 'wood', replace:true, offset })
  }
  changeStop(i, release) {
    // 泛音放指後仍保留餘韻。按音放開最後一指時快速衰減，避免跳回散音。
    if (this.harmonic) return
    if (release && !this.stop(i)) this.send({type:'damp', key:i})
    else this.send({type:'bend', key:i, hz:this.pitch(i)})
  }
  touch(id, phase, point) {
    // 琴竹只有落下時敲擊。不設共用冷卻時間，同音可由兩手交替重擊。
    if (this.name === 'yang') {
      if (phase === 'began') {
        const key = pad(point.x, point.y)
        this.send({type:'strike', key, hz:hz(this.notes[key]), tone:'metal'})
      }
      return
    }
    const finger = this.fingers.get(id)
    if (phase === 'cancelled' || (phase === 'ended' && finger?.press)) {
      this.fingers.delete(id)
      if (finger?.press) this.changeStop(finger.i, true)
      return
    }
    const i = row(point.y, this.notes.length)
    if (this.name === 'qin' && phase === 'began' && point.x < pluckAt) {
      const x = Math.max(bridge - span, point.x)
      const ratio = lengthAt(x)
      const snapped = 2 ** (Math.round(12 * Math.log2(ratio)) / 12)
      const adjust = this.assist ? (ratio - snapped) * span : 0
      this.fingers.set(id, { press:true, i, x, adjust })
      this.changeStop(i, false)
      return
    }
    if (finger?.press) {
      finger.x = Math.max(bridge - span, Math.min(pluckAt, point.x))
      this.changeStop(finger.i, false)
      return
    }
    if (phase === 'began') {
      this.fingers.set(id, { i })
      this.strike(i, 0)
      return
    }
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
