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

// 以 100 ms Hann 窗分析輸出。逐頻點用 Goertzel 算功率，避免依賴外部 FFT 套件。
function spectrum(samples) {
  const n = samples.length
  let norm = 0, energy = 0, weighted = 0, bass = 0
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
  }
  return { centroid:weighted / energy, band:2 * bass / (8192 * norm) }
}

test('揚琴低中高音區的亮度與餘音、古琴與揚琴的低音泛音', () => {
  // 同力度、80% 音量，對照 93c2b73 的輸出。數值為該版的頻譜重心與 T40。
  for (const [midi, originalHz, originalTime] of [[41,158.32,2.17],[60,474.20,2.19],[84,1772.89,2.13],[36]]) {
    const bank = new Bank(48000)
    bank.send({type:'volume', value:80})
    render(bank, 4800)
    bank.send({type:'strike', key:0, tone:midi === 36 ? 'wood' : 'metal', hz:hz(midi)})
    const data = render(bank, 48000 * 6)
    const { centroid, band } = spectrum(data.subarray(960, 5760))
    if (midi === 36 || midi === 41) assert.ok(band > 2 * (midi === 36 ? .02687 : .02404))
    if (midi === 36) continue

    // 10 ms RMS 連續十窗低於首秒最高值的 1%。
    const levels = Array.from({length:600}, (_, n) => {
      const frame = data.subarray(n * 480, (n + 1) * 480)
      return Math.sqrt(frame.reduce((sum, x) => sum + x*x, 0) / frame.length)
    })
    const threshold = Math.max(...levels.slice(0, 100)) * .01
    const t40 = levels.findIndex((_, n) => n <= levels.length - 10 &&
      levels.slice(n, n + 10).every(x => x < threshold)) / 100
    console.log({midi, centroid, t40})
    assert.ok(centroid > originalHz * 1.2)
    assert.ok(t40 > originalTime * 1.5)
  }
})
