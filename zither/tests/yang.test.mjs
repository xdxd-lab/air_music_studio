import test from 'node:test'
import assert from 'node:assert/strict'
import { Board, courses, hz, note, pad } from '../board.mjs'

test('402 主碼 58 格按圖逐一核對音名、落點與發聲', () => {
  const expected = [
    'F♯6 E6 D6 C6 B5 A5 G5 F♯5 E5 D5 C5 A♯4 G♯4',
    'A6 G6 A♯5 G♯5 F5 D♯5 C♯5 B4 A4 G4 F4 D♯4 C♯4',
    'E5 D5 C5 A♯4 G♯4 F♯4 E4 D4 C4 A♯3 G♯3',
    'G4 F4 D♯4 C♯4 B3 A3 G3 F3 D♯3 C♯3',
    'C4 A♯3 G♯3 F♯3 E3 D3 C3 B2 A2 G2 F2',
  ]
  let hit
  const board = new Board(e => { hit = e })
  board.select('yang')
  let key = 0
  courses.forEach((column, c) => {
    assert.equal(column.map(note).join(' '), expected[c])
    column.forEach((midi, r) => {
      const x = (c+.5)/5, y = (r+.5)/column.length
      board.touch(1,'began',{x,y})
      assert.equal(pad(x,y), key)
      assert.deepEqual(hit, {type:'strike', key, hz:hz(midi), tone:'metal'})
      key++
    })
  })
  assert.equal(key, 58)
})

test('同格雙指快速交替，移動與放開不補敲', () => {
  const hits = []
  const board = new Board(e => { if (e.type === 'strike') hits.push(e) })
  board.select('yang')
  for (let i = 0; i < 20; i++) {
    board.touch(i%2,'began',{x:.4,y:.3})
    board.touch(i%2,'moved',{x:.9,y:.5})
    board.touch(i%2,'ended',{x:.9,y:.5})
  }
  assert.equal(hits.length, 20)
  assert.ok(hits.every(e => e.key === hits[0].key && !e.replace))
})
