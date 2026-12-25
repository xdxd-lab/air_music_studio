import { Board, note, hui, huiX, nearestHui, bridge, span, pluckAt, courses } from './board.mjs'
import { Input, viewport, ButtonClicks, offscreen, GesturePause } from './input.mjs'

const $ = id => document.getElementById(id)
const stage = $('stage')
const port = Number(new URLSearchParams(location.search).get('port') ?? 7778)
let audio, node, ready = false, connected = false
let field, rows
function send(event) {
  node?.port.postMessage(event)
  if (event.type === 'strike') {
    const el = rows[event.key]
    if (el.classList.contains('hit')) {
      for (const animation of el.getAnimations({subtree:true})) animation.currentTime = 0
    } else {
      el.classList.add('hit')
    }
  }
}
const board = new Board(send)

function options() {
  $('assist').setAttribute('aria-pressed', board.assist)
  $('harmonic').setAttribute('aria-pressed', board.harmonic)
  $('assist').hidden = board.harmonic
  $('hint').innerHTML = board.harmonic
    ? '<b>泛音</b>左手按住徽位，右手撥弦，再放開左手'
    : '<b>正調</b>右側撥弦，左側按住同弦滑音'
}

function decorateQin() {
  const pct = x => (x * 100) + '%'
  stage.style.setProperty('--bridge', pct(bridge))
  stage.style.setProperty('--nut', pct(bridge - span))
  stage.style.setProperty('--pluck', pct(pluckAt))
  hui.forEach((_, i) => {
    const dot = document.createElement('span')
    dot.className = 'hui'
    dot.style.left = pct(huiX(i))
    dot.textContent = i + 1
    stage.append(dot)
  })
  const trim = document.createElement('div')
  trim.className = 'trim'
  trim.innerHTML = '<span>按弦</span><span>撥弦</span><span>岳山</span>'
  stage.append(trim)
  rows.forEach((el, i) => {
    el.style.setProperty('--gauge', (3.8 - i * .34) + 'px')
    el.innerHTML = '<small>' + (i+1) + '</small>' + note(board.notes[i]) + '<i hidden></i>'
  })
  options()
}

function markers() {
  if (board.name !== 'qin') return
  rows.forEach((el, i) => {
    const dot = el.querySelector('i')
    const f = board.stop(i)
    dot.hidden = !f
    if (f) {
      const x = board.harmonic ? huiX(nearestHui(f.x)) : f.x + f.adjust
      dot.style.left = x * 100 + '%'
      dot.textContent = board.pitch(i).toFixed(1)
    }
  })
}

function drawYang() {
  $('hint').innerHTML = '<b>402 型簡化</b>雙手交替敲擊同一音位可輪音'
  const names = ['高音碼 · 左', '高音碼 · 右', '中音碼', '次中音碼', '低音碼']
  rows = []
  courses.forEach((column, c) => {
    const group = document.createElement('div')
    group.className = 'course'
    group.dataset.label = names[c]
    for (const midi of column) {
      const el = document.createElement('div')
      el.className = 'pad'
      if (midi % 12 === 0) el.classList.add('root')
      el.textContent = note(midi)
      el.onanimationend = () => el.classList.remove('hit')
      group.append(el)
      rows.push(el)
    }
    field.append(group)
  })
}

function decorateSe() {
  $('hint').innerHTML = '<b>五聲 · 近似定弦</b>輕觸最近的弦，向上或向下掃弦'
  rows.forEach((el, i) => {
    const pitch = note(board.notes[i])
    el.innerHTML = '<small>' + String(i+1).padStart(2,'0') + '</small>' + pitch +
      '<i></i><b>' + pitch + '</b>'
    el.style.setProperty('--post', 28 + (board.notes[i] - 48) * 1.3 + '%')
  })
  for (const [start, count, text] of [[0,9,'外九'], [9,7,'中七'], [16,9,'內九']]) {
    const label = document.createElement('span')
    label.className = 'group'
    label.textContent = text
    label.style.top = start * 4 + '%'
    label.style.height = count * 4 + '%'
    stage.append(label)
  }
}

function draw() {
  for (const el of document.querySelectorAll('[data-mode]')) {
    el.setAttribute('aria-pressed', el.id === board.name)
  }
  stage.className = board.name
  field = document.createElement('div')
  field.className = 'field'
  stage.replaceChildren(field)
  $('options').hidden = board.name !== 'qin'
  if (board.name === 'yang') return drawYang()
  rows = board.notes.map(midi => {
    const el = document.createElement('div')
    el.className = 'string'
    el.textContent = note(midi)
    el.onanimationend = () => el.classList.remove('hit')
    field.append(el)
    return el
  })
  if (board.name === 'qin') decorateQin()
  if (board.name === 'se') decorateSe()
}
draw()

const volumeKey = 'zither.volume'
let volume = 80
try {
  const saved = localStorage.getItem(volumeKey)
  if (saved !== null && /^(100|[0-9]0|0)$/.test(saved)) volume = Number(saved)
} catch { /* 私密瀏覽可能停用儲存。 */ }
function setVolume(value) {
  volume = Math.min(100, Math.max(0, value))
  $('volume').value = volume + '%'
  send({ type:'volume', value:volume })
}
setVolume(volume)

function action(button) {
  if (button.id === 'full') return full()
  if (button.id === 'softer' || button.id === 'louder') {
    setVolume(volume + (button.id === 'softer' ? -10 : 10))
    try { localStorage.setItem(volumeKey, volume) } catch { /* 仍可調整本頁音量。 */ }
  }
  if (button.dataset.mode) { board.select(button.id); draw() }
  if (button.id === 'mute') { board.reset(); markers() }
  if (button.id === 'assist' || button.id === 'harmonic') {
    board.reset()
    board[button.id] = !board[button.id]
    options()
    markers()
  }
}
const clicks = new ButtonClicks()
let noticeTimer
function warn(text) {
  clearTimeout(noticeTimer)
  $('notice').hidden = !text
  if (!text) return
  $('notice').textContent = text
  noticeTimer = setTimeout(() => { $('notice').hidden = true }, 5000)
}
function dispatch(id, phase, point) {
  if (!ready) return
  if (phase === 'cancelled' || phase === 'ended') clicks.release(id)
  if (phase === 'cancelled') { board.touch(id, phase); markers(); return }
  const { x, y } = point
  const r = field.getBoundingClientRect()
  if (phase === 'began') {
    if (offscreen(point, window)) {
      warn('觸點在視窗外，請將視窗移至觸控螢幕並按 F 全螢幕')
      return
    }
    const button = document.elementFromPoint(x, y)?.closest('button')
    if (button) {
      // 進入全螢幕需要瀏覽器認可的操作。退出可直接使用 MTK，並配對舊伺服器合成的點擊。
      if (button.id === 'full' && !isFull()) return
      if (clicks.touch(id, button.id, point)) action(button)
      return
    }
    // 徽標與琴碼標題不屬於演奏區。離開邊界的既有手指仍須處理放開。
    if (x < r.left || x >= r.right || y < r.top || y >= r.bottom) return
  }
  board.touch(id, phase, { x:(x - r.left) / r.width, y:(y - r.top) / r.height })
  markers()
}
const input = new Input(dispatch, (from, to) => {
  clicks.releaseAll()
  board.reset(from, to)
  markers()
})
const gestures = new GesturePause()
let pageHidden = false
function isFull() {
  return !!(document.fullscreenElement || document.webkitFullscreenElement)
}
function visible() {
  return !pageHidden && !document.hidden
}
function focus() {
  input.focus(visible() && (isFull() || document.hasFocus()))
}
function syncPage() {
  gestures.sync(visible(), isFull())
  focus()
}
function fullscreenChanged() {
  syncPage()
  checkDisplay()
  const button = $('full')
  const active = isFull()
  const label = active ? '離開全螢幕' : '進入全螢幕'
  button.classList.toggle('fullscreen', active)
  button.title = label + '（F）'
  button.setAttribute('aria-label', label)
}
// 在另一台螢幕使用滑鼠時，仍讓可見的全螢幕頁接收新的面板觸控。
addEventListener('blur', () => {
  input.focus(false)
  if (isFull()) focus()
})
addEventListener('focus', focus)
document.addEventListener('visibilitychange', syncPage)
addEventListener('pagehide', () => { pageHidden = true; syncPage() })
addEventListener('pageshow', () => { pageHidden = false; fullscreenChanged() })
for (const event of ['fullscreenchange', 'webkitfullscreenchange']) {
  document.addEventListener(event, fullscreenChanged)
}
function checkDisplay() {
  const bounds = input.bounds
  if (isFull() || !bounds) return warn('')
  const a = viewport({x:0,y:0}, window, bounds)
  const b = viewport({x:1,y:1}, window, bounds)
  const mismatch = a.x >= innerWidth || a.y >= innerHeight || b.x <= 0 || b.y <= 0
  warn(mismatch ? '視窗與觸控螢幕位置不符，請移至觸控螢幕並按 F 全螢幕' : '')
}
addEventListener('resize', () => { input.reset(); checkDisplay() })

function status() {
  $('status').textContent = input.mtk ? 'MTK 觸控' : connected ? '等待觸控' : '指標模式'
}
function connect() {
  if (!Number.isInteger(port) || port < 1 || port > 65535) return
  const socket = new WebSocket('ws://127.0.0.1:' + port)
  socket.onopen = () => {
    connected = true
    gestures.open(socket, visible(), isFull())
    status()
  }
  socket.onmessage = e => {
    const prev = input.mtk
    const message = JSON.parse(e.data)
    input.receive(message, (t, bounds) =>
      viewport(t, window, bounds, isFull()))
    if (message.type === 'hello' || message.type === 'display') checkDisplay()
    if (prev !== input.mtk) status()
  }
  socket.onclose = () => {
    connected = false
    gestures.close()
    input.disconnect()
    warn('')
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
    input.pointer(e.pointerId, phase, { x:e.clientX, y:e.clientY }, e.pointerType === 'mouse')
  })
}
document.addEventListener('click', e => {
  const button = e.target.closest('button')
  if (!ready || !button || button.id === 'start') return
  if (e.detail && !clicks.mouse(button.id, { x:e.clientX, y:e.clientY })) return
  action(button)
})
for (const name of ['contextmenu','gesturestart','gesturechange','wheel']) {
  document.addEventListener(name, e => e.preventDefault(), { passive:false })
}
async function full() {
  const root = document.documentElement
  try {
    if (isFull()) {
      await (document.exitFullscreen || document.webkitExitFullscreen).call(document)
    } else {
      await (root.requestFullscreen || root.webkitRequestFullscreen).call(root)
    }
  } catch { warn('無法切換全螢幕，請使用瀏覽器選單或按 Esc 離開') }
}
async function start() {
  if (ready || $('start').disabled) return
  $('start').disabled = true
  try {
    audio ??= new AudioContext({latencyHint:'interactive'})
    await audio.resume()
    await audio.audioWorklet.addModule('./worklet.mjs')
    node = new AudioWorkletNode(audio, 'strings', {numberOfInputs:0, outputChannelCount:[1]})
    node.connect(audio.destination)
    setVolume(volume)
    checkDisplay()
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
  // 部分瀏覽器會把 Esc 交給頁面處理。已自行退出時不再切換。
  if (ready && (e.key.toLowerCase() === 'f' || (e.key === 'Escape' && isFull()))) full()
  if (ready && e.code === 'Space' && e.target.tagName !== 'BUTTON') action($('mute'))
  if (ready && board.name === 'qin' && /^[1-7]$/.test(e.key)) board.strike(Number(e.key) - 1)
})
