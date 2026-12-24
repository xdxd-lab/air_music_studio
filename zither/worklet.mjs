import { Bank } from './sound.mjs'

class Strings extends AudioWorkletProcessor {
  constructor() {
    super()
    this.bank = new Bank(sampleRate)
    this.port.onmessage = e => this.bank.send(e.data)
  }
  process(_, outputs) {
    this.bank.render(outputs[0][0])
    return true
  }
}
registerProcessor('strings', Strings)
