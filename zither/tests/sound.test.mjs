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
    assert.ok(peak > .8 && peak < .88)
    assert.ok(max <= 5)
    bank.send({type:'mute'})
    assert.ok(render(bank, rate * .05).subarray(-128).every(x => !x))
    bank.send({type:'strike', key:0, hz:110})
    assert.ok(render(bank, rate * 7).subarray(-128).every(x => !x))
  })
}
