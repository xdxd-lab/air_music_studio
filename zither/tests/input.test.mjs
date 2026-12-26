import test from 'node:test'
import assert from 'node:assert/strict'
import { Input, viewport, ButtonClicks, offscreen, misplaced, GesturePause } from '../input.mjs'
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

// Safari 27.2 實機排列與數值。觸控螢幕和超長螢幕的 X 起點、寬度相同，
// screenX 是全域座標，screenY 從視窗所在的螢幕頂端算起。
const main = [0,0,1920,1080], panel = [-1920,1607,1920,1080], tall = [-1920,-553,1920,2160]
function windowOn(display, dx, dy, { globalY = false, outer = [1629,957], toolbar = 52, ...extra } = {}) {
  const [x, y, width, height] = display
  const top = globalY ? y : 0
  return {
    screenX:x + dx, screenY:top + dy, outerWidth:outer[0], outerHeight:outer[1],
    innerWidth:outer[0], innerHeight:outer[1] - toolbar,
    screen:{ width, height, availLeft:x, availTop:top + 30, availWidth:width, availHeight:height - 30 },
    ...extra,
  }
}
const chrome = { globalY:true, getScreenDetails() {} }
const firefox = { globalY:true, mozInnerScreenY:0 }
function grid(w, bounds) {
  const points = []
  for (let i = 0; i <= 40; i++) for (let j = 0; j <= 40; j++) {
    points.push(viewport({x:i/40, y:j/40}, w, bounds, false))
  }
  return points
}
function assertExact(w, bounds, left, top) {
  for (const [x, y] of [[0,0], [.3,.6], [1,1]]) {
    const p = viewport({x, y}, w, bounds, false)
    assert.ok(Math.abs(p.x - (bounds[0] + x * bounds[2] - left)) < .01, `x ${p.x}`)
    assert.ok(Math.abs(p.y - (bounds[1] + y * bounds[3] - top)) < .01, `y ${p.y}`)
  }
}

test('Safari 實機點擊：面板兩個視窗位置都換算到點擊處', () => {
  for (const [w, taps] of [
    [windowOn(panel, 120, 55), [[.48437,.6079,809,549], [.59943,.53573,1030,471], [.49935,.53093,838,466],
      [.1863,.27881,237,194], [.79266,.27759,1401,192], [.18226,.8014,229,758], [.78766,.824,1392,782]]],
    [windowOn(panel, 257, 84), [[.55019,.52017,799,425], [.25641,.30976,235,198]]],
  ]) {
    for (const [x, y, clientX, clientY] of taps) {
      const p = viewport({x, y}, w, panel, false)
      assert.ok(Math.hypot(p.x - clientX, p.y - clientY) < 2, `(${p.x}, ${p.y}) 應為 (${clientX}, ${clientY})`)
      assert.ok(!offscreen(p, w))
    }
  }
})

test('Safari 視窗在超長螢幕或主螢幕，整片面板都不在網頁內，座標仍有限', () => {
  for (const [name, w] of Object.entries({
    '超長螢幕上緣':windowOn(tall, 120, 55), '超長螢幕上半':windowOn(tall, 120, 300),
    '超長螢幕下半':windowOn(tall, 70, 1103, {toolbar:90}), '主螢幕':windowOn(main, 120, 55),
  })) {
    const points = grid(w, panel)
    assert.equal(points.filter(p => !offscreen(p, w)).length, 0, name)
    assert.ok(misplaced(w, panel), name)
    assert.ok(points.every(p => Number.isFinite(p.x) && Number.isFinite(p.y) && p.x < 0 && p.y < 0), name)
  }
})

test('Safari 視窗搬離再搬回面板即恢復，綠色按鈕與 F 全螢幕都對應整片面板', () => {
  const w = windowOn(panel, 120, 55)
  assertExact(w, panel, -1800, 1607 + 55 + 52)
  assert.ok(!misplaced(w, panel))
  Object.assign(w, windowOn(tall, 120, 55))
  assert.ok(offscreen(viewport({x:.5, y:.5}, w, panel, false), w))
  Object.assign(w, windowOn(panel, 257, 84))
  assertExact(w, panel, -1663, 1607 + 84 + 52)
  assertExact(windowOn(panel, 0, 0, {outer:[1920,1080]}), panel, -1920, 1607 + 52)
  const full = windowOn(panel, 0, 0, {outer:[1920,1080], toolbar:0})
  assert.deepEqual(viewport({x:.25, y:.75}, full, panel, true), {x:480, y:810})
})

test('Chrome、Firefox 與缺少 screen 資訊時，Y 視為全域座標', () => {
  for (const kind of [chrome, firefox, {globalY:true, screen:undefined}]) {
    assertExact(windowOn(panel, 120, 55, kind), panel, -1800, 1607 + 55 + 52)
    assertExact(windowOn(panel, 257, 84, kind), panel, -1663, 1607 + 84 + 52)
    for (const [display, dx, dy] of [[tall,120,55], [tall,70,1103], [main,120,55]]) {
      const w = windowOn(display, dx, dy, kind)
      assert.equal(grid(w, panel).filter(p => !offscreen(p, w)).length, 0)
    }
  }
  // 沒有專用介面時，仍可由超出單一螢幕範圍的 availTop 認出全域座標。
  assertExact(windowOn(panel, 120, 55, {globalY:true}), panel, -1800, 1607 + 55 + 52)
})

test('按住時視窗搬到別台螢幕，取消觸點而不補掃琴弦，搬回後不續彈', () => {
  const w = windowOn(panel, 120, 55)
  const hits = []
  const board = new Board(e => { if (e.type === 'strike') hits.push(e.key) })
  board.select('se')
  const input = new Input((id, phase, p) =>
    board.touch(id, phase, p && {x:p.x / w.innerWidth, y:p.y / w.innerHeight}), () => board.reset())
  const frame = phase => input.receive({ type:'frame', device:0, touches:[{id:1, phase, x:.5, y:.5}] },
    t => viewport(t, w, panel, false))
  frame('began')
  assert.deepEqual(hits, [11])
  Object.assign(w, windowOn(tall, 120, 55))
  frame('moved')
  assert.equal(board.fingers.size, 0)
  Object.assign(w, windowOn(panel, 120, 55))
  frame('moved')
  frame('ended')
  assert.deepEqual(hits, [11])
})
