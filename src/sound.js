let ctx, output, noise

// Slow filtered air movement and brief, irregular two- or three-note calls.
function ambience() {
  const air = ctx.createBufferSource(),
    tone = ctx.createBiquadFilter(),
    gain = ctx.createGain()
  const gust = ctx.createOscillator(),
    depth = ctx.createGain()
  air.buffer = noise
  air.loop = true
  tone.type = 'bandpass'
  tone.frequency.value = 630
  tone.Q.value = 0.63
  gain.gain.value = 0.012
  gust.frequency.value = 0.093
  depth.gain.value = 0.006
  gust.connect(depth).connect(gain.gain)
  gust.start()
  air.connect(tone).connect(gain).connect(output)
  air.start()
  function call() {
    if (ctx.state === 'running' && !document.hidden) {
      const base = 1850 + Math.random() * 810,
        count = 2 + Math.round(Math.random())
      for (let i = 0; i < count; i++) {
        const voice = ctx.createOscillator(),
          envelope = ctx.createGain()
        const t = ctx.currentTime + i * 0.174,
          f = base * (1 + 0.09 * i)
        voice.frequency.setValueAtTime(f, t)
        voice.frequency.exponentialRampToValueAtTime(f * 1.24, t + 0.053)
        voice.frequency.exponentialRampToValueAtTime(f * (i === count - 1 ? 0.74 : 1.06), t + 0.14)
        envelope.gain.setValueAtTime(0, t)
        envelope.gain.linearRampToValueAtTime(0.009, t + 0.022)
        envelope.gain.exponentialRampToValueAtTime(0.00001, t + 0.15)
        voice.connect(envelope).connect(output)
        voice.start(t)
        voice.stop(t + 0.16)
      }
    }
    setTimeout(call, 5200 + Math.random() * 10200)
  }
  setTimeout(call, 2100)
  document.addEventListener('visibilitychange', () => (document.hidden ? ctx.suspend() : ctx.resume()))
}
export function unlock() {
  if (!window.AudioContext) return
  if (!ctx) {
    ctx = new AudioContext()
    output = ctx.createGain()
    output.connect(ctx.destination)
    noise = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate)
    let data = noise.getChannelData(0)
    for (let i = 0; i < data.length; i++) data[i] = 2 * Math.random() - 1
    ambience()
  }
  if (ctx.state === 'suspended') ctx.resume()
}
export function mute(value) {
  if (ctx) output.gain.setTargetAtTime(value ? 0 : 1, ctx.currentTime, 0.012)
}
function play(freq, length, vol, delay = 0, rustle = false) {
  if (!ctx) return
  const start = ctx.currentTime + delay,
    g = ctx.createGain()
  let src
  if (rustle) {
    src = ctx.createBufferSource()
    src.buffer = noise
    const filter = ctx.createBiquadFilter()
    filter.type = 'bandpass'
    filter.frequency.value = freq
    src.connect(filter)
    filter.connect(g)
  } else {
    src = ctx.createOscillator()
    src.frequency.value = freq
    src.connect(g)
  }
  g.connect(output)
  g.gain.setValueAtTime(0, start)
  g.gain.linearRampToValueAtTime(vol, start + 0.005)
  g.gain.exponentialRampToValueAtTime(0.00001, start + length)
  src.start(start, rustle ? Math.random() * 0.6 : 0)
  src.stop(start + length)
}
export function pluck(note) {
  const f =
    440 * 2 ** ((12 * (Number(note[1]) - 4) + { C: -9, D: -7, E: -5, G: -2, A: 0 }[note[0]]) / 12)
  play(f, 1.8, 0.15)
  play(2 * f, 0.74, 0.048)
  play(3.01 * f, 0.32, 0.035)
  play(f * 0.5, 1, 0.043)
}
export function bell() {
  for (let t of [0, 0.176]) {
    play(1220, 1.3, 0.082, t)
    play(2450, 0.61, 0.026, t)
    play(3242, 0.45, 0.017, t)
  }
}
export const tracks = ['Ambient breeze', 'Lo-fi piano', 'Music box', 'Acoustic guitar']
export function playRecord({ track, at }) {
  if (!track) return
  const beat = [0, 485, 410, 330][track]
  const chords = [
    [48, 55, 59, 64, 67],
    [45, 52, 55, 60, 64],
    [41, 48, 52, 57, 60],
    [43, 50, 53, 59, 62],
  ]
  let last = -1
  function pulse() {
    if (!ctx || ctx.state !== 'running') return
    const n = Math.floor(Math.max(0, Date.now() - at) / beat)
    if (n === last) return
    last = n
    const chord = chords[Math.floor(n / 8) % 4]
    const hz = (m) => 440 * 2 ** ((m - 69) / 12)
    if (track === 1 && [0, 5].includes(n % 8))
      chord.forEach((m, i) => {
        play(hz(m), 2.65, 0.034, i * 0.029)
        play(hz(m) * 2.005, 1.14, 0.007, i * 0.029)
      })
    if (track === 2 && n % 8 !== 7) {
      const f = hz(chord[[2, 3, 4, 3, 1, 2, 3, 4][n % 8]] + 12)
      play(f, 1.75, 0.038)
      play(f * 2.007, 0.84, 0.014)
      play(f * 4.15, 0.21, 0.005)
    }
    if (track === 3) {
      const f = hz(chord[[0, 2, 3, 4, 1, 3, 2, 4][n % 8]])
      ;[1, 2, 3, 4].forEach((i) => play(f * i, 1.8 / i, 0.058 / i))
      play(1780, 0.036, 0.007, 0, true)
    }
  }
  pulse()
  const interval = setInterval(pulse, 45)
  return () => clearInterval(interval)
}
export function step(stone, coast) {
  if (coast) {
    play(2350, 0.031, 0.045, 0, true)
    play(846, 0.027, 0.014)
    return
  }
  play(stone ? 410 : 820, 0.23, 0.085, 0, true)
  for (let i = 0; i < 6; i++)
    play(
      (stone ? 1500 : 3500) * (0.6 + Math.random()),
      stone ? 0.06 : 0.15,
      stone ? 0.055 : 0.021,
      Math.random() * 0.1,
      true,
    )
}
