// 每個聲部用「走過的週期」索引環形延遲線。回讀恰好一週期前的樣本，
// 不把週期取整，也不在滑音時瞬間跳到另一個讀頭位置。
const colours = {
  // 低弦補強二至六倍頻，讓小喇叭不必重現完整基頻仍有清楚的音高。
  bass: [.83, .54, .55, -.40, .30, -.23, .10, -.05],
  wood: [1, .38, .23, .05, .11, .07, .03, .02],
  glass: [1, .09, .08, .04],
  // 琴竹敲擊的高次泛音交錯相位，讓明亮的起音不會全擠在同一個波峰。
  metal: [.92, .64, -.34, .38, -.21, .32, .19, -.21, .25, -.12, .14, .09],
  metalBass: [.79, .69, -.48, .49, -.31, .29, .19, -.21, .25, -.12, .14, .09],
  silk: [1, .27, .18, .13, .04, .06],
}
const size = 2048
const waves = {}
for (const [name, weights] of Object.entries(colours)) {
  waves[name] = Float32Array.from({ length: size + 1 }, (_, i) =>
    weights.reduce((sum, w, k) => sum + w * Math.sin(i * (k + 1) * 2 * Math.PI / size), 0))
}

class StringVoice {
  constructor(rate) {
    this.rate = rate
    // 最低音 60 Hz 加上內插所需的餘量。
    this.length = 2 ** Math.ceil(Math.log2(rate / 60 + 8))
    this.mask = this.length - 1
    this.phaseAt = new Float64Array(this.length)
    this.line = new Float32Array(this.length)
    this.slew = 1 - Math.exp(-1 / (.003 * rate))
    this.gain = 0
  }
  start({ key, hz, tone = 'wood', offset = 0 }) {
    this.key = key
    // 以音高決定初始相位，避免大量不同音高同時起音時，第一個波峰對齊。
    this.origin = (hz * .61803398875) % 1
    const colour = hz < 120 && tone === 'wood' ? 'bass' : hz < 150 && tone === 'metal' ? 'metalBass' : tone
    this.wave = waves[colour]
    this.hz = this.target = hz
    this.gain = this.initial = tone === 'metal' ? .106 : .135
    this.decay = Math.exp(-1 / ((tone === 'metal' ? .84 : .8) * this.rate))
    this.attack = 1 / (this.rate * (tone === 'metal' ? .0006 : .002))
    this.phase = this.read = this.write = 0
    this.wait = Math.round(offset * this.rate)
  }
  damp() {
    if (this.wait > 0) this.gain = 0
    this.decay = Math.exp(-1 / (.003 * this.rate))
    this.key = null
  }
  render(out) {
    const { mask, line, phaseAt, wave } = this
    for (let i = 0; i < out.length; i++) {
      if (this.wait > 0) { this.wait--; continue }
      let sample
      if (this.phase < 1) {
        const pos = ((this.phase + this.origin) % 1) * size, k = Math.floor(pos)
        sample = wave[k] + (pos - k) * (wave[k + 1] - wave[k])
      } else {
        const goal = this.phase - 1
        while (phaseAt[(this.read + 1) & mask] <= goal) this.read++
        const k = this.read & mask, next = (k + 1) & mask
        const t = (goal - phaseAt[k]) / (phaseAt[next] - phaseAt[k])
        const a = this.read ? line[(k - 1) & mask] : 2 * line[k] - line[next]
        const b = line[k], c = line[next], d = line[(k + 2) & mask]
        // 三次內插減少高音在每次回授時的額外衰減。
        sample = b + .5 * t * (c - a + t * (2*a - 5*b + 4*c - d + t * (3*(b-c) + d-a)))
      }
      phaseAt[this.write & mask] = this.phase
      line[this.write & mask] = sample
      out[i] += sample * this.gain * Math.min(1, this.write * this.attack)
      this.write++
      this.hz += (this.target - this.hz) * this.slew
      this.phase += this.hz / this.rate
      this.gain *= this.decay
      if (this.gain < .00005) { this.gain = 0; break }
    }
  }
}

// 預讀兩段各 32 個樣本（48 kHz 約 1.33 ms）。每段的起迄增益都不超過
// 該段峰值所容許的增益。跨段漸變，避免同時重擊時截平波峰或突然改變音量。
// Float32 最接近 0.87 的值略大於上限，預留轉型誤差。
const ceiling = .8699999
class Limiter {
  constructor(rate) {
    this.play = new Float32Array(32)
    this.ready = new Float32Array(32)
    this.next = new Float32Array(32)
    this.cursor = this.peak = this.step = 0
    this.gain = this.cap = 1
    // 起音後快速回復，避免把整個齊奏的前段一起壓低。
    this.recover = Math.exp(32 / (.012 * rate))
  }
  apply(out) {
    for (let i = 0; i < out.length; i++) {
      this.peak = Math.max(this.peak, Math.abs(out[i]))
      this.next[this.cursor] = out[i]
      out[i] = this.play[this.cursor++] * this.gain
      this.gain += this.step
      if (this.cursor === 32) {
        const limit = ceiling / Math.max(ceiling, this.peak)
        const end = Math.min(limit, this.cap, this.gain * this.recover)
        this.step = (end - this.gain) / 32
        this.cap = limit
        this.cursor = this.peak = 0
        const tmp = this.play
        this.play = this.ready
        this.ready = this.next
        this.next = tmp
      }
    }
  }
}

const mixGain = 5.85 // 比原來的 4.4 增加約 2.47 dB，保留已儲存的音量百分比。

export class Bank {
  constructor(rate) {
    this.limiter = new Limiter(rate)
    this.mix = mixGain
    this.release = 1 - Math.exp(-1 / (.09 * rate))
    this.attack = 1 - Math.exp(-1 / (.0015 * rate))
    this.volume = this.target = 1
    this.fade = 1 - Math.exp(-1 / (.004 * rate))
    this.voices = Array.from({ length: 48 }, () => new StringVoice(rate))
  }
  send(event) {
    if (event.type === 'volume') {
      this.target = Math.max(0, Math.min(1, event.value / 100))
    } else if (event.type === 'mute' || event.type === 'damp') {
      for (const v of this.voices) if (event.type === 'mute' || event.key === v.key) v.damp()
    } else if (event.type === 'bend') {
      for (const v of this.voices) if (v.gain && v.key === event.key) v.target = event.hz
    } else {
      if (event.replace) {
        for (const v of this.voices) if (v.key === event.key) v.damp()
      }
      let quiet = this.voices[0]
      for (const v of this.voices) if (v.gain < quiet.gain) quiet = v
      quiet.start(event)
    }
  }
  render(out) {
    out.fill(0)
    // 按剩餘振幅估計聲部數。尾音仍保留部分權重，避免增益抵消自然衰減。
    let weight = 0, continuing = false
    for (const v of this.voices) if (v.gain) {
      if (v.write) continuing = true
      if (v.wait < out.length) weight += Math.min(1, 1.6 * v.gain / v.initial)
      v.render(out)
    }
    // 密集齊奏比等功率混音多留一些峰值空間。
    const mix = mixGain / Math.max(1, weight) ** .65
    if (!continuing) this.mix = mix
    const slew = mix < this.mix ? this.attack : this.release
    for (let i = 0; i < out.length; i++) {
      this.mix += (mix - this.mix) * slew
      out[i] *= this.mix
    }
    this.limiter.apply(out)
    // 音量在限幅後調整，多弦齊響也遵守使用者設定。
    for (let i = 0; i < out.length; i++) {
      this.volume += (this.target - this.volume) * this.fade
      out[i] *= this.volume
    }
  }
}
