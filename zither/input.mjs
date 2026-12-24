export function viewport(touch, w, bounds, full) {
  if (!bounds || full) return { x: touch.x * w.innerWidth, y: touch.y * w.innerHeight }
  const [left, top, width, height] = bounds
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
        events.push([id, t.phase, project(t, this.bounds)])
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
