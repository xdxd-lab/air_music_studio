// bounds 是全域座標。Safari 的 screenX 也是，screenY 卻從視窗所在的螢幕頂端算起。
// 依數值判斷，不看瀏覽器名稱：'global' 全域、'panel' 從觸控螢幕算起、'other' 視窗在別台螢幕。
function screenOrigin(w, bounds) {
  const s = w.screen
  if ('getScreenDetails' in w || 'mozInnerScreenY' in w || s?.availTop === undefined) return 'global'
  // 分螢幕計算時，availTop 只可能落在該螢幕扣除選單列與 Dock 的範圍。
  if (s.availTop < -1 || s.availTop > s.height - s.availHeight + 1) return 'global'
  const inset = s.availLeft - bounds[0]
  const same = Math.abs(s.width - bounds[2]) <= 1 && Math.abs(s.height - bounds[3]) <= 1 &&
    inset >= -1 && inset <= s.width - s.availWidth + 1
  return same ? 'panel' : 'other'
}

// 視窗在別台螢幕而無從換算時的座標。用有限負數，後續的比較與排序都能照常處理。
const elsewhere = -1e5

export function viewport(touch, w, bounds, full) {
  if (!bounds || full) return { x: touch.x * w.innerWidth, y: touch.y * w.innerHeight }
  const origin = screenOrigin(w, bounds)
  if (origin === 'other') return { x: elsewhere, y: elsewhere }
  const [left, , width, height] = bounds
  const top = origin === 'panel' ? 0 : bounds[1]
  return {
    x: left + width * touch.x - w.screenX - (w.outerWidth - w.innerWidth) / 2,
    y: top + height * touch.y - w.screenY - (w.outerHeight - w.innerHeight),
  }
}

// 同一連線收到首個 frame 才接管。背景 frame 也接管，但不得觸發按鈕或演奏。
export class Input {
  constructor(dispatch, clear) {
    this.dispatch = dispatch
    this.clear = clear
    this.active = true
    this.mtk = false
    this.ids = new Map()
  }
  reset() {
    this.mouse = null
    this.ids.clear()
    this.clear()
  }
  focus(active) {
    this.active = active
    if (!active) this.reset()
  }
  disconnect() {
    if (this.mtk) this.reset()
    this.mtk = false
    this.mouse = null
    this.bounds = null
  }
  pointer(id, phase, point, isMouse = false) {
    if (!this.active || this.mtk) return
    if (isMouse && phase === 'began') this.rememberMouse('p:' + id, point)
    this.dispatch('p:' + id, phase, point)
  }
  rememberMouse(id, point) {
    this.mouse = { id, point, time:performance.now() }
  }
  receive(m, project) {
    if (m.type === 'hello' || m.type === 'display') {
      this.bounds = m.display?.bounds
      if (m.type === 'display' && this.mtk) this.reset()
      return
    }
    if (m.type === 'device' && m.event !== 'added') {
      this.cancelDevice(m.device.id)
      return
    }
    if (m.type !== 'frame') return
    const first = !this.mtk
    this.mtk = true
    if (!this.active) return
    const before = this.ids.get(m.device) || new Set()
    const now = new Set()
    const events = []
    for (const t of m.touches) {
      const id = m.device + ':' + t.id
      if (t.phase !== 'began' && !before.has(id)) continue
      if (t.phase !== 'ended' && t.phase !== 'cancelled') now.add(id)
      if (t.phase !== 'stationary' && !(t.phase === 'began' && before.has(id))) {
        const point = project(t, this.bounds)
        // 按住時視窗被搬到別台螢幕：取消觸點，避免從原位一路掃到邊緣。
        if (t.phase !== 'began' && point.x === elsewhere) {
          now.delete(id)
          events.push([id, 'cancelled'])
        } else events.push([id, t.phase, point])
      }
    }
    for (const id of before) {
      if (!now.has(id) && !events.some(e => e[0] === id)) events.push([id, 'cancelled'])
    }
    if (first) {
      // 通常合成點擊比較晚到。若滑鼠先到，移交同一筆觸控，避免重撥或重切按鈕。
      const mouse = this.mouse
      const match = mouse && performance.now() - mouse.time < 80
        ? events.findIndex(([, phase, p]) => phase === 'began' &&
          Math.hypot(p.x - mouse.point.x, p.y - mouse.point.y) <= 8)
        : -1
      if (match < 0) this.reset()
      else {
        const [event] = events.splice(match, 1)
        this.clear(mouse.id, event[0])
        this.mouse = null
      }
    }
    this.ids.set(m.device, now)
    // 同一掃描先處理左手落指，右手再撥弦。
    events.sort((a, b) => (a[2]?.x ?? -1) - (b[2]?.x ?? -1))
    for (const e of events) this.dispatch(...e)
  }
  cancelDevice(device) {
    for (const id of this.ids.get(device) || []) this.dispatch(id, 'cancelled')
    this.ids.delete(device)
  }
}

export function offscreen({ x, y }, w) {
  return !(x >= 0 && y >= 0 && x < w.innerWidth && y < w.innerHeight)
}

// 整片面板都碰不到網頁。
export function misplaced(w, bounds) {
  const a = viewport({ x:0, y:0 }, w, bounds)
  const b = viewport({ x:1, y:1 }, w, bounds)
  return a.x >= w.innerWidth || a.y >= w.innerHeight || b.x <= 0 || b.y <= 0
}

// 系統單指 tap 在放開時才於起點合成 click。兩條事件路徑可能先後顛倒，
// 只配對異來源的同一次按鈕操作，保留連續滑鼠點擊和多指連按。
export class ButtonClicks {
  constructor() { this.reset() }
  reset() { this.pending = [] }
  releaseAll() {
    for (const item of this.pending) {
      if (item.until === Infinity) item.until = performance.now() + 120
    }
  }
  release(id) {
    for (const item of this.pending) {
      if (item.id === id && item.until === Infinity) item.until = performance.now() + 120
    }
  }
  touch(id, button, point) { return this.accept(id, button, point) }
  mouse(button, point) { return this.accept(null, button, point) }
  accept(id, button, point) {
    const time = performance.now()
    this.pending = this.pending.filter(item => item.until >= time)
    const index = this.pending.findIndex(item =>
      (id === null) !== (item.id === null) && item.button === button &&
      Math.hypot(item.point.x - point.x, item.point.y - point.y) <= 12)
    if (index !== -1) {
      this.pending.splice(index, 1)
      return false
    }
    this.pending.push({ id, button, point, until:id === null ? time + 120 : Infinity })
    return true
  }
}

// 不依賴 ACK，舊伺服器會直接忽略。每次重連都得重送當下的狀態。
export class GesturePause {
  open(socket, visible, fullscreen) {
    this.socket = socket
    this.sent = undefined
    this.sync(visible, fullscreen)
  }
  close() {
    this.socket = null
  }
  sync(visible, fullscreen) {
    const paused = visible && fullscreen
    if (!this.socket || this.socket.readyState !== this.socket.OPEN || this.sent === paused) return
    this.socket.send(JSON.stringify({ type:'gestures', paused }))
    this.sent = paused
  }
}
