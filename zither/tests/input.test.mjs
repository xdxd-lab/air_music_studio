import test from 'node:test'
import assert from 'node:assert/strict'
import { Input, viewport, ButtonClicks, offscreen, GesturePause } from '../input.mjs'
import { Board } from '../board.mjs'

test('副螢幕與標題列、全螢幕、無 bounds', () => {
  const w = { innerWidth: 800, outerWidth: 810, outerHeight: 600, innerHeight: 500, screenX: -1805, screenY: 20 }
  const t = { x: .5, y: .25 }, b = [-1920, 0, 1920, 1080]
  assert.deepEqual(viewport(t, w, b, false), { x: 840, y: 150 })
  assert.deepEqual(viewport(t, w, b, true), { x: 400, y: 125 })
  assert.deepEqual(viewport(t, w, null, false), { x: 400, y: 125 })
})

test('等第一個 frame 才接管，重複 began、背景及失焦期間的觸點不重播', () => {
  const log = []
  const input = new Input((id, phase) => log.push([id, phase]), () => log.push('clear'))
  const frame = phase => input.receive({ type:'frame', device:0, touches:[{id:7, phase}] }, t => t)
  input.receive({type:'device', event:'added'})
  input.pointer(5, 'began')
  frame('began')
  frame('began')
  input.pointer(5, 'began')
  input.focus(false)
  frame('began')
  input.focus(true)
  frame('moved')
  input.disconnect()
  input.pointer(6, 'began')
  assert.deepEqual(log, [['p:5','began'], 'clear', ['0:7','began'], 'clear', 'clear', ['p:6','began']])
})

test('不同裝置可重用 id，移除、漏報與取消釋放各自觸點', () => {
  const board = new Board(() => {})
  const input = new Input((...args) => board.touch(...args), () => board.reset())
  function frame(device, phase) {
    input.receive({type:'frame', device, touches:phase ? [{ id:1, phase, x:.98, y:.2 }] : []}, t => t)
  }
  frame(1,'began')
  frame(2,'began')
  assert.equal(board.fingers.size, 2)
  input.receive({type:'device', device:{id:1}, event:'removed'})
  assert.deepEqual([...board.fingers.keys()], ['2:1'])
  frame(2,'cancelled')
  assert.equal(board.fingers.size, 0)
  frame(3,'began')
  frame(3)
  assert.equal(board.fingers.size, 0)
})

test('首個 frame 和滑鼠順序顛倒仍只撥一次，移交後能繼續掃弦', () => {
  for (const mouseFirst of [true, false]) {
    const hits = []
    const board = new Board(e => { if (e.type === 'strike') hits.push(e.key) })
    board.select('se')
    const input = new Input((id, phase, p) =>
      board.touch(id, phase, p && {x:p.x/1000, y:p.y/1000}), (...args) => board.reset(...args))
    const mouse = () => input.pointer(4, 'began', {x:200, y:20}, true)
    const frame = (phase, y) => input.receive({
      type:'frame', device:1, touches:[{id:7, x:202, y, phase}],
    }, t => t)
    if (mouseFirst) mouse()
    frame('began', 22)
    if (!mouseFirst) mouse()
    frame('moved', 100)
    frame('ended', 100)
    assert.deepEqual(hits, [0,1,2])
    assert.equal(board.fingers.size, 0)
  }
})

test('點擊按鈕去重涵蓋兩種順序、抬指前後，保留多指、連點與其他按鈕', () => {
  const clicks = new ButtonClicks()
  const p = {x:100, y:50}, q = {x:102, y:52}
  assert.equal(clicks.mouse('yang', p), true)
  assert.equal(clicks.touch('0:1','yang', q), false)
  clicks.release('0:1')
  assert.equal(clicks.touch('0:2','harmonic', p), true)
  assert.equal(clicks.mouse('harmonic', q), false)
  assert.equal(clicks.mouse('harmonic', q), true)
  assert.equal(clicks.mouse('harmonic', q), true)
  assert.equal(clicks.touch('0:3','mute', p), true)
  clicks.release('0:3')
  assert.equal(clicks.mouse('mute', q), false)
  assert.equal(clicks.touch('0:4','softer', p), true)
  assert.equal(clicks.touch('0:5','softer', p), true)
  assert.equal(clicks.mouse('louder', p), true)
  assert.equal(clicks.mouse('softer', {x:120,y:60}), true)
  clicks.reset()
  assert.equal(clicks.mouse('softer', p), true)
})

test('舊主螢幕的座標落在視窗外，F 全螢幕可回到演奏區', () => {
  const w = { screenX:-3840, screenY:527, outerWidth:1920, outerHeight:1080, innerWidth:1920, innerHeight:990 }
  const t = {x:.5, y:.5}
  const stale = [0,0,1920,1080]
  assert.ok(offscreen(viewport(t,w,stale,false),w))
  assert.ok(!offscreen(viewport(t,w,stale,true),w))
  assert.ok(!offscreen(viewport(t,w,[-3840,527,1920,1080],false),w))
  assert.ok(offscreen({x:0,y:990},w))
  assert.ok(offscreen({x:NaN,y:0},w))
})

test('全螢幕且可見才暫停，重連時重送，不等伺服器回覆', () => {
  const sent = []
  const socket = { readyState:1, OPEN:1, send:text => sent.push(JSON.parse(text)) }
  const gestures = new GesturePause()
  gestures.sync(true, true)
  gestures.open(socket, true, false)
  gestures.sync(true, true)
  gestures.sync(true, true)
  gestures.sync(false, true)
  gestures.sync(true, true)
  socket.readyState = 2
  gestures.sync(true, false)
  gestures.close()
  gestures.sync(true, false)
  gestures.open({ ...socket, readyState:1 }, true, true)
  gestures.sync(true, false)
  assert.deepEqual(sent, [false,true,false,true,true,false].map(paused => ({type:'gestures', paused})))
})
