/* global AudioWorkletProcessor, registerProcessor */
/** Runs on the phone's audio thread and hands the sound to the listening worker. */
class Capture extends AudioWorkletProcessor {
  constructor() {
    super();
    this.block = new Float32Array(4096);
    this.filled = 0;
    this.port.onmessage = ({ data }) => (this.out = data);
  }
  process([input]) {
    const samples = input[0];
    if (!samples || !this.out) return true;
    for (let i = 0; i < samples.length; i++) {
      this.block[this.filled++] = samples[i];
      if (this.filled < this.block.length) continue;
      this.out.postMessage(this.block, [this.block.buffer]);
      this.block = new Float32Array(4096);
      this.filled = 0;
    }
    return true;
  }
}
registerProcessor("capture", Capture);
