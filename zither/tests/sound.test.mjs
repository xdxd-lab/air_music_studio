import test from 'node:test'
import assert from 'node:assert/strict'
import { Bank } from '../sound.mjs'
import { hz, qin, partial, hui, courses, se } from '../board.mjs'

function render(bank, count) {
  const samples = new Float32Array(count)
  for (let start = 0; start < count; start += 128) bank.render(samples.subarray(start, start + 128))
  return samples
}

// 在目標附近找正規化自相關最高的週期，以拋物線估計小數樣本偏移。
// 只讀取輸出波形，未讀取延遲線、相位或振盪器的內部狀態。
function measure(data, rate, target) {
  const approx = rate / target
  const first = Math.floor(approx * .92), last = Math.ceil(approx * 1.08)
  const scores = []
  for (let shift = first; shift <= last; shift++) {
    let xy = 0, xx = 0, yy = 0
    for (let i = last; i < data.length; i++) {
      const x = data[i], y = data[i - shift]
      xy += x*y
      xx += x*x
      yy += y*y
    }
    scores.push(xy / Math.sqrt(xx*yy))
  }
  const peak = Math.max(...scores), i = scores.indexOf(peak)
  assert.ok(peak > .98 && i > 0 && i < scores.length - 1, '週期不穩或超出搜尋範圍 ' + target)
  const d = .5 * (scores[i - 1] - scores[i + 1]) / (scores[i - 1] - 2*peak + scores[i + 1])
  return rate / (first + i + d)
}

for (const rate of [44100, 48000]) {
  test('離線發聲與滑音，取樣率 ' + rate, () => {
    const bank = new Bank(rate)
    let max = 0, worst, count = 0, peak = 0
    const check = (target, tone, bend = false) => {
      if (bend) bank.send({type:'bend', key:1, hz:target})
      else bank.send({type:'strike', key:1, hz:target, tone, replace:true})
      const data = render(bank, rate * .25)
      const measured = measure(data.subarray(Math.floor(rate * .06)), rate, target)
      const cents = Math.abs(1200 * Math.log2(measured / target))
      if (cents > max) { max = cents; worst = { target, measured, tone } }
      for (const s of data) peak = Math.max(peak, Math.abs(s))
      count++
    }
    for (const midi of qin) {
      check(hz(midi), 'wood')
      for (const ratio of hui) check(hz(midi) / ratio, 'wood')
      for (const multiple of partial) check(hz(midi) * multiple, 'glass')
    }
    for (const midi of courses.flat()) check(hz(midi), 'metal')
    for (const midi of se) check(hz(midi), 'silk')
    check(hz(50), 'wood')
    check(83.47, 'wood', true)
    check(317.13, 'wood', true)
    check(65.95, 'wood', true)
    for (let i = 0; i < 48; i++) bank.send({ type:'strike', key:i, hz:220, tone:'metal' })
    const stress = render(bank, rate * .2)
    for (const s of stress) peak = Math.max(peak, Math.abs(s))
    // 同相疊加最容易過載，也應保有波峰形狀，不可連續飽和。
    const flat = stress.filter((s, i) => Math.abs(s) > .8 && s === stress[i - 1]).length
    console.log({rate, count, maxCents:max, worst, peak, flat})
    assert.equal(flat, 0)
    assert.ok(peak > .8 && peak <= .87)
    assert.ok(max < 1)
    bank.send({type:'mute'})
    assert.ok(render(bank, rate * .05).subarray(-128).every(x => !x))
    bank.send({type:'strike', key:0, hz:110})
    assert.ok(render(bank, rate * 7).subarray(-128).every(x => !x))
  })
}

test('音量在限幅後生效，單音與齊奏保有相近的有效值', () => {
  const rms = data => Math.sqrt(data.reduce((sum, x) => sum + x*x, 0) / data.length)
  function play(notes, tone, value) {
    const bank = new Bank(48000)
    bank.send({type:'volume', value})
    render(bank, 4800)
    notes.forEach((midi, key) => bank.send({type:'strike', key, tone, hz:hz(midi)}))
    const data = render(bank, 48000 * 2.12)
    assert.ok(data.every(x => Math.abs(x) <= .87 * value / 100 + 1e-7))
    const initial = rms(data.subarray(960, 5760))
    // 密集齊奏不可先被起音峰值壓低，再於已無新觸點時明顯變響。
    if (notes.length > 1 && value > 0) {
      for (let start = 5760; start < data.length; start += 4800) {
        const later = rms(data.subarray(start, start + 4800))
        assert.ok(later <= initial, tone + ' 限幅回彈 ' + start)
      }
    }
    return initial
  }
  for (const [notes, tone] of [[qin,'wood'], [se,'silk'], [courses.flat(),'metal']]) {
    const single = play([notes[0]], tone, 80)
    const chord = play(notes, tone, 80)
    assert.ok(single > .2, tone + ' 單音過小 ' + single)
    assert.ok(Math.abs(20 * Math.log10(chord / single)) < 6, tone + ' 齊奏失衡 ' + chord)
    assert.ok(Math.abs(play(notes, tone, 40) * 2 - chord) < 1e-5)
    assert.ok(play(notes, tone, 0) < 1e-6)
  }
})

test('同格每秒 40 擊，超過聲部上限仍能持續敲擊、限幅與止音', () => {
  const bank = new Bank(48000)
  let peak = 0
  for (let i = 0; i < 120; i++) {
    bank.send({type:'strike', key:0, hz:hz(60), tone:'metal'})
    const data = render(bank, 1200)
    for (const sample of data) peak = Math.max(peak, Math.abs(sample))
    assert.ok(data.some(x => Math.abs(x) > .01))
    assert.equal(bank.voices.length, 48)
  }
  assert.ok(peak <= .87)
  bank.send({type:'mute'})
  assert.ok(render(bank, 4800).subarray(-128).every(x => !x))
})

// 以 Hann 窗分析輸出。逐頻點用 Goertzel 算功率，避免依賴外部 FFT 套件。
function spectrum(samples) {
  const n = samples.length
  let norm = 0, energy = 0, weighted = 0, bass = 0, treble = 0
  const data = Float64Array.from(samples, (x, i) => {
    const w = .5 - .5 * Math.cos(2 * Math.PI * i / (n - 1))
    norm += w * w
    return x * w
  })
  for (let bin = 4; bin * 48000 / 8192 <= 20000; bin++) {
    const frequency = bin * 48000 / 8192
    const a = 2 * Math.cos(2 * Math.PI * bin / 8192)
    let b = 0, c = 0
    for (let i = 0; i < n; i++) {
      const next = data[i] + a * b - c
      c = b
      b = next
    }
    const power = b*b + c*c - a*b*c
    energy += power
    weighted += frequency * power
    if (frequency >= 150 && frequency <= 500) bass += power
    if (frequency >= 5000 && frequency <= 12000) treble += power
  }
  return { centroid:weighted / energy, band:2 * bass / (8192 * norm), treble:treble / energy }
}

function strike(midi, tone = 'metal') {
  const bank = new Bank(48000)
  bank.send({type:'volume', value:80})
  render(bank, 4800)
  bank.send({type:'strike', key:0, tone, hz:hz(midi)})
  return render(bank, 48000 * 6)
}

test('古琴與揚琴低音的 150–500 Hz 能量', () => {
  for (const [midi, tone, baseline] of [[36,'wood',.02687], [41,'metal',.02404]]) {
    const { band } = spectrum(strike(midi, tone).subarray(960, 5760))
    assert.ok(band > 2 * baseline, tone + ' 低音能量 ' + band)
  }
})

test('揚琴隨音區改變泛音比例，起音衰減快於尾音', () => {
  // 參考 CTIS 三份逐音敲擊的分區量測，改看起音與尾音兩段。
  // 只看 T40 會把過於持續的起音和自然延長的弱尾音視為同一種包絡。
  for (const [midi, lo, hi, minDrop, maxDrop] of [
    [48, 340, 650, 4, 13], [60, 430, 800, 6, 15], [84, 1040, 1350, 11, 24],
  ]) {
    const data = strike(midi)
    const { centroid } = spectrum(data.subarray(960, 5760))
    assert.ok(centroid >= lo && centroid <= hi, midi + ' 頻譜重心 ' + centroid)
    const level = (t, duration) => {
      const x = data.subarray(Math.round(t * 48000), Math.round((t + duration) * 48000))
      return 10 * Math.log10(x.reduce((sum, v) => sum + v*v, 0) / x.length)
    }
    const peak = Math.max(...[0,.01,.02,.03,.04].map(t => level(t, .01)))
    const drop = peak - level(.5, .03)
    const tailRate = (level(1, .5) - level(3, .5)) / 2
    console.log({midi, centroid, drop, tailRate})
    assert.ok(drop > minDrop && drop < maxDrop, midi + ' 半秒衰減 ' + drop)
    assert.ok(tailRate > 0 && tailRate < 2 * drop, midi + ' 尾音衰減速率 ' + tailRate)
    assert.ok(level(3, .5) > peak - 50, midi + ' 尾音過短')
  }
})

test('琴竹起音的寬頻能量很快消退，同音弦的拍頻持續到尾音', () => {
  const low = strike(48)
  const attack = spectrum(low.subarray(64, 64 + 576)).treble
  const ring = spectrum(low.subarray(2400, 7200)).treble
  assert.ok(attack > .0001 && attack > 5 * ring, '5–12 kHz 起音能量 ' + attack + ' 餘音 ' + ring)

  // 以 80 ms Hann 窗投影至基頻。拍頻谷底之後，分音振幅應有局部回升。
  const high = strike(84), fundamental = hz(84)
  let lowest = Infinity, rise = 0
  for (let start = 9600; start < 96000; start += 960) {
    let x = 0, y = 0
    for (let i = 0; i < 3840; i++) {
      const phase = 2 * Math.PI * i
      const sample = high[start + i] * (.5 - .5 * Math.cos(phase / 3839))
      x += sample * Math.cos(phase * fundamental / 48000)
      y += sample * Math.sin(phase * fundamental / 48000)
    }
    const amplitude = Math.hypot(x, y)
    lowest = Math.min(lowest, amplitude)
    rise = Math.max(rise, amplitude / lowest)
  }
  assert.ok(rise > 1.25, '基頻拍頻起伏 ' + rise)
})

test('揚琴敲擊與止音可跨音訊區塊，延遲起音能在發聲前取消', () => {
  const event = {type:'strike', key:1, tone:'metal', hz:hz(60), offset:.005}
  const bank = new Bank(48000)
  bank.send(event)
  bank.send({type:'damp', key:1})
  assert.ok(render(bank, 4800).every(x => x === 0))
  bank.send(event)
  const out = new Float32Array(1024)
  bank.render(out)
  assert.ok(out.subarray(0, 240 + 64).every(x => x === 0))
  assert.ok(out.subarray(304).some(x => Math.abs(x) > .1))
  bank.send({type:'damp', key:1})
  assert.ok(render(bank, 2400).subarray(-128).every(x => x === 0))
})
