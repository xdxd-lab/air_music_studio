// 各音區前十二個分音的相對振幅。低音的響板共鳴集中於第二至第四分音。
// 依音高在相鄰範本間內插，避免跨音區時音色突變。
const profiles = [
  [110, [.08, .48, 1, .86, .29, .26, .32, .23, .13, .06, .06, .06]],
  [196, [.34, 1, .39, .22, .17, .16, .09, .10, .08, .04, .05, .03]],
  [310, [.86, 1, .27, .19, .18, .10, .08, .05, .04, .03, .02, .01]],
  [523, [1, .26, .18, .06, .04, .018, .009, .006, .003, .002, .001, .001]],
  [1400, [1, .19, .12, .036, .019, .008, .004, .002, .001, .001, 0, 0]],
]
const clamp = x => Math.max(0, Math.min(1, x))
// 每對數值為相對頻偏及振幅。弦的受力不均，可避免同音弦在拍頻谷底完全抵消。
const pairs = [[-.39, .61], [.61, .39]]
const triples = [[-.91, .24], [0, .57], [1.15, .19]]
const quartet = [[-1.48, .19], [-.83, .14], [0, .51], [2.50, .16]]
const single = [[0, 1]]
const spread = [1, .83, 1.04, .94]

// 衰減正弦以二階遞迴合成。敲擊時一次計算係數，音訊迴圈不配置物件。
export class Yangqin {
  constructor(rate, index) {
    this.rate = rate
    // 十二個分音中前四個各最多多出三弦，再加兩個弱共鳴。每個振子存兩係數與兩樣本。
    this.modes = new Float64Array((12 + 4 * 3 + 2) * 4)
    this.frame = new Float32Array(128)
    this.noiseDecay = Math.exp(-1 / (.003 * rate))
    this.attack = 1 / (.0006 * rate)
    this.seed = 173 + index * 397
    const r = Math.exp(-2 * Math.PI * 590 / rate)
    this.noiseA = 2 * r * Math.cos(2 * Math.PI * 3100 / rate)
    this.noiseB = r*r
  }
  mode(freq, amplitude, phase, r) {
    if (freq >= .46 * this.rate) return
    const w = 2 * Math.PI * freq / this.rate
    this.modes[this.count++] = 2 * r * Math.cos(w)
    this.modes[this.count++] = r*r
    this.modes[this.count++] = amplitude * Math.sin(phase)
    this.modes[this.count++] = amplitude * Math.sin(phase - w) / r
  }
  start({key, hz, offset = 0}) {
    this.key = key
    this.write = 0
    this.wait = Math.round(offset * this.rate)
    const mid = clamp((hz - 150) / 150), high = clamp((hz - 370) / 153)
    const strings = hz < 210 ? pairs : hz < 395 ? triples : quartet
    const stiffness = .000025 + high * .00009
    const detune = Math.min(hz * .00102, .47 + hz * .000036)
    let p = 1
    while (p < profiles.length - 1 && hz > profiles[p][0]) p++
    const [lo, low] = profiles[p - 1], [hi, upper] = profiles[p]
    const blend = clamp((hz - lo) / (hi - lo))
    this.count = 0
    let power = 0
    for (let i = 0; i < low.length; i++) {
      const k = i + 1, amplitude = low[i] + (upper[i] - low[i]) * blend
      const freq = k * hz * Math.sqrt(1 + stiffness * (k*k - 1))
      if (freq >= .46 * this.rate || !amplitude) break
      power += amplitude * amplitude
      const phase = 2 * Math.PI * ((hz * .61803398875 * k + k*k * .191) % 1)
      const r = Math.exp(-(.025 * i*i + high * .14 * i) / this.rate)
      // 主要分音分弦合成，中心頻率兩側的微差產生拍頻。弱分音合併以節約運算。
      const group = i < 4 ? strings : single
      for (let j = 0; j < group.length; j++) {
        const delta = i < 4 ? group[j][0] * detune * k * spread[i] : 0
        this.mode(freq + delta, amplitude * group[j][1], phase, r)
      }
    }
    // 低音的前十二個分音未涵蓋敲擊後的高頻餘振，補入接近共鳴帶的弱分音。
    const scale = Math.sqrt(power)
    if (!scale) { this.gain = 0; return }
    if (hz < 180) this.mode(Math.round(2600 / hz) * hz, .083 * scale, hz, Math.exp(-3 / this.rate))
    if (hz < 420) this.mode(Math.round(5600 / hz) * hz, (.0076 + mid * .0024) * scale, hz, Math.exp(-4 / this.rate))
    // 依分音能量正規化。慢衰減作用於全聲部，快速衰減只乘在直達聲。
    this.gain = this.initial = .137 / scale
    this.decay = Math.exp(-(.59 + high * .22) / this.rate)
    this.tail = .56 - mid * .035 - high * .105
    this.direct = 1 - this.tail
    this.fast = Math.exp(-(2.6 + mid * 1.4 + high * 13.5) / this.rate)
    this.noise = (.071 + .024 * mid - .034 * high) * scale
    this.last = this.filtered = 0
  }
  damp() {
    if (this.wait > 0) this.gain = 0
    this.decay = Math.exp(-1 / (.003 * this.rate))
    this.key = null
  }
  render(out) {
    const {frame, modes} = this
    let start = Math.min(this.wait, out.length)
    this.wait -= start
    while (start < out.length) {
      const n = Math.min(out.length - start, frame.length)
      frame.fill(0, 0, n)
      for (let m = 0; m < this.count; m += 4) {
        const a = modes[m], b = modes[m + 1]
        let y = modes[m + 2], prev = modes[m + 3]
        for (let i = 0; i < n; i++) {
          frame[i] += y
          const next = a*y - b*prev
          prev = y
          y = next
        }
        modes[m + 2] = y
        modes[m + 3] = prev
      }
      for (let i = 0; i < n; i++) {
        let sample = frame[i] * (this.tail + this.direct)
        if (this.write < this.rate * .015) {
          // 琴竹觸弦的短促噪音，逐次敲擊沿用不同的亂數片段。
          this.seed = (Math.imul(this.seed, 1664525) + 1013904223) | 0
          const white = this.seed / 2147483648
          const next = this.noiseA * this.filtered - this.noiseB * this.last + white
          this.last = this.filtered
          this.filtered = next
          sample += this.noise * this.filtered
          this.noise *= this.noiseDecay
        }
        out[start + i] += sample * this.gain * Math.min(1, this.write++ * this.attack)
        this.direct *= this.fast
        this.gain *= this.decay
        if (this.gain < .00005) { this.gain = 0; return }
      }
      start += n
    }
  }
}
