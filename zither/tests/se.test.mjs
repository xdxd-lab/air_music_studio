import test from 'node:test'
import assert from 'node:assert/strict'
import { Board, note, hz, se } from '../board.mjs'

test('瑟外九與內九同音，中七與內九相接，點擊按最近弦取音', () => {
  const b = new Board(e => { if (e.type === 'strike') hits.push(e) })
  const hits = []
  b.select('se')
  assert.equal(b.notes.length, 25)
  assert.deepEqual(se.slice(0,9), se.slice(-9))
  assert.equal(se.slice(9).reverse().map(note).join(' '),
    'C3 D3 E3 G3 A3 C4 D4 E4 G4 A4 C5 D5 E5 G5 A5 C6')
  for (let i = 0; i < 25; i++) {
    for (const delta of [.01, .5, .99]) {
      const p = { x:.25, y:(i+delta)/25 }
      b.touch(1,'began',p)
      assert.equal(hits.at(-1).key, i)
      assert.equal(hits.at(-1).hz, hz(se[i]))
      b.touch(1,'ended',p)
    }
  }
  assert.equal(hits.length, 75)
})

test('瑟雙指跨 25 弦往返，取消、切換皆清除', () => {
  const hits = []
  const b = new Board(e => { if (e.type === 'strike') hits.push(e) })
  b.select('se')
  b.touch(1,'began',{ x:.15, y:0 })
  b.touch(2,'began',{ x:.9, y:1 })
  b.touch(1,'moved',{ x:.35, y:1 })
  b.touch(2,'ended',{ x:.8, y:0 })
  const all = Array.from({length:25}, (_,i) => i)
  assert.deepEqual(hits.map(e => e.key), [0,24,...all.slice(1),...all.slice(0,24).reverse()])
  assert.equal(b.fingers.size, 1)
  b.touch(1,'cancelled')
  assert.equal(b.fingers.size, 0)
  b.touch(3,'began',{x:.5,y:.3})
  b.select('qin')
  assert.equal(b.fingers.size, 0)
})
