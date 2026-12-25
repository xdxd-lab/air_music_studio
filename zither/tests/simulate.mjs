// 使用獨立的模擬程序，只在本機臨時埠接收。需要 Node 22+。
import { spawn } from 'node:child_process'
import { once } from 'node:events'
import { createServer } from 'node:net'
import assert from 'node:assert/strict'
import { Input, viewport } from '../input.mjs'
import { Board } from '../board.mjs'

const exe = process.argv[2]
assert.ok(exe, '請提供 mtk-server 執行檔路徑')
const probe = createServer()
probe.listen(0, '127.0.0.1')
await once(probe, 'listening')
const { port } = probe.address()
probe.close()
await once(probe, 'close')
const child = spawn(exe, ['--simulate', '--simulate-pattern', 'calibration', '--no-udp', '--no-tuio', '--ws', String(port)], {
  stdio:'inherit', env:{ ...process.env, MTK_CALIBRATION:'off' },
})
const exited = once(child, 'exit')
const screen = { innerWidth:1920, innerHeight:1080 }
let frames = 0, hits = 0, hello = false, socket, timer
const board = new Board(e => { if (e.type === 'strike') hits++ })
// 校正十字含右側撥弦區。一般鼓面模式的 x 最大為 0.8，只會按弦。
const input = new Input((...args) => board.touch(...args), () => board.reset())
try {
  await new Promise((resolve, reject) => {
    timer = setTimeout(() => reject(Error('等待模擬 frame 逾時')), 8000)
    exited.then(() => reject(Error('模擬器提前退出')), reject)
    const connect = () => {
      if (child.exitCode !== null || child.killed) return
      socket = new WebSocket('ws://127.0.0.1:' + port)
      socket.onerror = () => setTimeout(connect, 100)
      socket.onmessage = e => {
        const m = JSON.parse(e.data)
        if (m.type === 'hello') hello = true
        if (m.type === 'frame') {
          if (m.device !== 0) return reject(Error('非模擬裝置'))
          frames++
        }
        input.receive(m, t => {
          const p = viewport(t, screen, null, true)
          return { x:p.x / 1920, y:p.y / 1080 }
        })
        if (frames >= 45 && hits) resolve()
      }
    }
    connect()
  })
  assert.ok(hello && input.mtk)
  input.disconnect()
  assert.equal(board.fingers.size, 0)
  console.log({port, hello, frames, hits})
} finally {
  clearTimeout(timer)
  socket?.close()
  if (child.exitCode === null) child.kill('SIGTERM')
  console.log('模擬器結束', await exited)
}
