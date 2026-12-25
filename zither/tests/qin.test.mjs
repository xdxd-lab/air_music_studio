import test from 'node:test'
import assert from 'node:assert/strict'
import { Board, hz, qin, note, huiX, nearestHui } from '../board.mjs'
import { Input } from '../input.mjs'

const close = (a, b) => assert.ok(Math.abs(a-b) < 1e-7, a + ' ≠ ' + b)

test('散音、十三徽按音與泛音，含九徽 1.5 倍及 3 倍', () => {
  const events = []
  const b = new Board(e => events.push(e))
  b.assist = false
  assert.deepEqual(qin.map(note), ['C2','D2','F2','G2','A2','C3','D3'])
  const ratios = [8,6,5,4,3,2.5,2,5/3,1.5,4/3,1.25,1.2,8/7]
  const multiples = [8,6,5,4,3,5,2,5,3,4,5,6,8]
  qin.forEach((midi, i) => {
    const y = (i + .5) / 7
    b.strike(i)
    close(events.at(-1).hz, hz(midi))
    ratios.forEach((ratio, j) => {
      const x = .97 - .90 / ratio
      close(huiX(j), x)
      assert.equal(nearestHui(x + .004), j)
      for (const harmonic of [false,true]) {
        b.harmonic = harmonic
        b.touch(1, 'began', {x,y})
        b.touch(2, 'began', {x:.93,y})
        const e = events.at(-1)
        assert.equal(e.type, 'strike')
        assert.equal(e.tone, harmonic ? 'glass' : 'wood')
        close(e.hz, hz(midi) * (harmonic ? multiples[j] : ratio))
        b.reset()
      }
    })
  })
})

test('落指吸附後微移不再吸附，滑音鎖定原弦，各指獨立', () => {
  const events = []
  const b = new Board(e => events.push(e))
  const x = .526
  b.touch(1, 'began', { x, y:.05 })
  b.strike(0)
  close(events.at(-1).hz, hz(36) * 2)
  b.touch(2, 'began', { x:.52, y:.2 })
  b.touch(1, 'moved', { x:x + .001, y:.7 })
  assert.equal(events.at(-1).type, 'bend')
  close(events.at(-1).hz, hz(36) / (.5 - .001/.9))
  close(b.pitch(1), hz(38) * 2)
  b.touch(3, 'began', { x:.745, y:.2 })
  close(b.pitch(1), hz(38) * 4)
  b.touch(3, 'cancelled')
  close(b.pitch(1), hz(38) * 2)
  b.touch(2, 'ended')
  close(b.pitch(1), hz(38))
  assert.ok(b.stop(0))
})

test('掃過七弦再返回，兩取樣間不漏音；橫向不重撥', () => {
  const events = []
  const b = new Board(e => { if (e.type === 'strike') events.push(e) })
  b.touch(1,'began',{x:.95,y:0})
  b.touch(1,'moved',{x:.95,y:1})
  b.touch(1,'moved',{x:.92,y:.99})
  b.touch(1,'ended',{x:.92,y:0})
  assert.deepEqual(events.map(e => e.key), [0,1,2,3,4,5,6,5,4,3,2,1,0])
  assert.ok(events[6].offset > events[5].offset)
  assert.equal(b.fingers.size, 0)
})

test('MTK 同一掃描先按再撥，失焦、背景和斷線清除', () => {
  const events = []
  const b = new Board(e => events.push(e))
  const input = new Input((...args) => b.touch(...args), () => b.reset())
  const frame = phase => input.receive({ type:'frame', device:1, touches:[
    {id:1,phase,x:.92,y:.07}, {id:2,phase,x:.52,y:.07},
  ] }, t => t)
  frame('began')
  close(events.at(-1).hz, hz(36) * 2)
  input.focus(false)
  frame('began')
  input.focus(true)
  frame('moved')
  assert.equal(b.fingers.size, 0)
  frame('began')
  input.disconnect()
  assert.equal(b.fingers.size, 0)
  assert.equal(events.at(-1).type, 'mute')
})
