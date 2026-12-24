import { Board, note } from './board.mjs'
import { Input, viewport } from './input.mjs'

const $ = id => document.getElementById(id)
const stage = $('stage')
const port = Number(new URLSearchParams(location.search).get('port') ?? 7778)
let audio, node, ready = false, connected = false
let field, rows
function send(event) {
  node?.port.postMessage(event)
  if (event.type === 'strike') {
    const el = rows[event.key]
    el.classList.remove('hit')
    void el.offsetWidth
    el.classList.add('hit')
  }
}
const board = new Board(send)

function draw() {
  for (const el of document.querySelectorAll('[data-mode]')) {
    el.setAttribute('aria-pressed', el.id === board.name)
  }
  stage.className = board.name
  field = document.createElement('div')
  field.className = 'field'
  rows = board.notes.map(midi => {
    const el = document.createElement('div')
    el.className = 'string'
    el.textContent = note(midi)
    field.append(el)
    return el
  })
  stage.replaceChildren(field)
}
draw()

function action(button) {
  if (button.dataset.mode) { board.select(button.id); draw() }
  if (button.id === 'mute') board.reset()
}
function dispatch(id, phase, point) {
  if (!ready) return
  if (phase === 'cancelled') { board.touch(id, phase); return }
  const { x, y } = point
  if (phase === 'began') {
    const button = document.elementFromPoint(x, y)?.closest('button')
    if (button) { action(button); return }
    const r = stage.getBoundingClientRect()
    if (x < r.left || x >= r.right || y < r.top || y >= r.bottom) return
  }
  const r = field.getBoundingClientRect()
  board.touch(id, phase, { x:(x - r.left) / r.width, y:(y - r.top) / r.height })
}
const input = new Input(dispatch, () => board.reset())
function focus() {
  input.focus(!document.hidden && document.hasFocus())
}
addEventListener('blur', () => input.focus(false))
addEventListener('focus', focus)
document.addEventListener('visibilitychange', focus)
addEventListener('pagehide', () => input.focus(false))
addEventListener('pageshow', focus)
addEventListener('resize', () => input.reset())

function status() {
  $('status').textContent = input.mtk ? 'MTK 觸控' : connected ? '等待觸控' : '指標模式'
}
function connect() {
  if (!Number.isInteger(port) || port < 1 || port > 65535) return
  const socket = new WebSocket('ws://127.0.0.1:' + port)
  socket.onopen = () => { connected = true; status() }
  socket.onmessage = e => {
    const prev = input.mtk
    input.receive(JSON.parse(e.data), (t, bounds) =>
      viewport(t, window, bounds, document.fullscreenElement || document.webkitFullscreenElement))
    if (prev !== input.mtk) status()
  }
  socket.onclose = () => {
    connected = false
    input.disconnect()
    status()
    setTimeout(connect, 2000)
  }
}
status()
connect()

for (const [name, phase] of Object.entries({
  pointerdown:'began', pointermove:'moved', pointerup:'ended',
  pointercancel:'cancelled', lostpointercapture:'cancelled',
})) {
  stage.addEventListener(name, e => {
    if (!ready || input.mtk || (name === 'pointerdown' && e.button !== 0)) return
    e.preventDefault()
    if (name === 'pointerdown') stage.setPointerCapture(e.pointerId)
    if (name === 'pointermove' && !stage.hasPointerCapture(e.pointerId)) return
    input.pointer(e.pointerId, phase, { x:e.clientX, y:e.clientY })
  })
}
document.addEventListener('click', e => {
  const button = e.target.closest('button')
  if (ready && button && (!input.mtk || !e.detail)) action(button)
})
for (const name of ['contextmenu','gesturestart','gesturechange','wheel']) {
  document.addEventListener(name, e => e.preventDefault(), { passive:false })
}
async function full() {
  const root = document.documentElement
  try {
    if (document.fullscreenElement || document.webkitFullscreenElement) {
      await (document.exitFullscreen || document.webkitExitFullscreen).call(document)
    } else {
      await (root.requestFullscreen || root.webkitRequestFullscreen).call(root)
    }
  } catch { $('full').hidden = true }
}
$('full').onclick = full
async function start() {
  if (ready || $('start').disabled) return
  $('start').disabled = true
  try {
    audio ??= new AudioContext({latencyHint:'interactive'})
    await audio.resume()
    await audio.audioWorklet.addModule('./worklet.mjs')
    node = new AudioWorkletNode(audio, 'strings', {numberOfInputs:0, outputChannelCount:[1]})
    node.connect(audio.destination)
    $('gate').hidden = true
    ready = true
    focus()
  } catch {
    $('intro').textContent = '無法啟用音訊，請使用本機網址與支援 AudioWorklet 的瀏覽器。'
    $('start').disabled = false
  }
}
$('start').onclick = start
addEventListener('keydown', e => {
  if (e.repeat || e.metaKey || e.ctrlKey || e.altKey) return
  if (!ready && e.key === 'Enter') start()
  if (ready && e.key.toLowerCase() === 'f') full()
  if (ready && e.code === 'Space' && e.target.tagName !== 'BUTTON') board.reset()
})
