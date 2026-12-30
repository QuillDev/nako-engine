// The engine produces interleaved signed 16-bit stereo at 48 kHz.
export function connectMixer(e, at, audio, destination, fail) {
  if (!audio) return
  const gain = audio.createGain()
  gain.connect(destination ?? audio.destination)
  const frames = 2048, bytes = frames * 4
  const start = e.blood_alloc(bytes, 16) >>> 0
  let next = 0, timer
  function stop() {
    clearInterval(timer)
    timer = undefined
  }
  function fill() {
    try {
      if (audio.state !== 'running') return stop()
      const until = audio.currentTime + .14
      while (next < until) {
        if (!e.play_audio(at, start, bytes)) return stop()
        const pcm = new Int16Array(e.memory.buffer, start, frames * 2)
        const buffer = audio.createBuffer(2, frames, 48000)
        for (let channel = 0; channel < 2; channel++) {
          const samples = buffer.getChannelData(channel)
          for (let i = 0; i < frames; i++) samples[i] = pcm[i * 2 + channel] / 32768
        }
        const source = audio.createBufferSource()
        source.buffer = buffer
        source.connect(gain)
        next = Math.max(next, audio.currentTime)
        source.start(next)
        next += buffer.duration
      }
    } catch (error) { stop(); fail(error) }
  }
  return {
    gain: gain.gain,
    // Only a new frame can give a silent mixer something to play.
    pump() {
      if (timer == null && audio.state === 'running') {
        timer = setInterval(fill, 45)
        fill()
      }
    },
    stop,
    close() { stop(); gain.disconnect(); e.blood_free(start, bytes) },
  }
}
