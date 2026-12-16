// Each hexadecimal digit represents four steps, most significant beat first.
const stations = [
  {
    title: '落日海岸', genre: 'LO-FI', bpm: 86,
    pattern: '8422124892a4aaab080882a0',
    chords: [[53,57,60,64], [52,55,59,62], [50,53,57,60], [48,52,55,59]],
    melody: [76,72,69,67,64,67,69,72,74,72,69,67,64,67,60,67]
  },
  {
    title: '极光来信', genre: 'DREAM POP', bpm: 110,
    pattern: '492440a18822aaaa08088888',
    chords: [[50,54,57,61], [54,57,61,64], [52,56,59,62], [57,61,64,68]],
    melody: [73,76,78,81,78,76,73,71,69,71,73,76,73,69,66,69]
  },
  {
    title: '薄荷清晨', genre: 'CHILL HOP', bpm: 98,
    pattern: '914224248a90555508098228',
    chords: [[55,59,62,66], [52,55,59,62], [48,52,55,59], [50,54,57,60]],
    melody: [71,74,76,79,78,74,71,69,67,69,71,74,76,74,71,69]
  },
  // Second baton: the same coast after dark, in the rain. Am7, Fmaj7, Dm7, E7.
  {
    title: '夜雨港口', genre: 'RAIN JAZZ', bpm: 74, weather: 'rain',
    pattern: '922480208122222208088040',
    chords: [[57,60,64,67], [53,57,60,64], [50,53,57,60], [52,56,59,62]],
    melody: [69,72,76,74,72,71,69,64,65,69,72,71,68,71,74,76]
  },
  // Third baton: coastal sea fog and sign-off. Resolves E7 into Am7 -> G6 -> Fmaj7 -> Cmaj7.
  {
    title: '雾海收台', genre: 'SIGN-OFF', bpm: 66, weather: 'fog',
    pattern: '892280408020202000088000',
    chords: [[57,60,64,67], [55,59,62,64], [53,57,60,64], [48,52,55,59]],
    melody: [76,74,72,71,69,72,74,76,79,76,74,72,71,69,67,72]
  }
]

const tracks = ['八音盒', '和弦', '贝斯', '踩镲', '军鼓', '底鼓']
const steps = 16
const tempoRange = [50, 180]
// The three variations left by each baton, chained into a single relay broadcast.
const batonCodes = [
  'v1-0-92-0-9242822082a4aaab08088220',
  'v1-3-70-8-922480208122222208088840',
  'v1-4-64-16-892a80408020202000088000'
]

function createSong(channel) {
  const { pattern, bpm } = stations[channel]
  return {
    channel, bpm,
    rows: pattern.match(/..../g).map(hex => parseInt(hex, 16)),
    mute: 0
  }
}

function bit(step) {
  return 1 << (steps - 1 - step)
}

function encodeSong(song) {
  return ['v1', song.channel, song.bpm, song.mute,
    song.rows.map(row => row.toString(16).padStart(4, '0')).join('')].join('-')
}

function decodeSong(code) {
  if (typeof code !== 'string' || !/^v1-\d+-\d{2,3}-\d{1,2}-[\da-f]{24}$/.test(code)) return null
  const [, id, tempo, muted, pattern] = code.split('-')
  if (!stations[+id] || +tempo < tempoRange[0] || +tempo > tempoRange[1] || +muted >= 64) return null
  return { ...createSong(+id), bpm: +tempo, mute: +muted, rows: pattern.match(/..../g).map(hex => parseInt(hex, 16)) }
}

function encodeRelay(songs) {
  return 'r1-' + songs.map(encodeSong).join('~')
}

function decodeRelay(code) {
  if (typeof code !== 'string' || !code.startsWith('r1-')) return null
  const parts = code.slice(3).split('~')
  if (parts.length < 2 || parts.length > 12) return null
  const songs = parts.map(decodeSong)
  return songs.every(Boolean) ? songs : null
}

// Generate related call and response phrases, preserving the downbeat and backbeat.
function improvise(song) {
  const pick = choices => choices[Math.floor(Math.random() * choices.length)]
  song.rows = [
    pick([0x9248, 0x4224, 0x8882, 0x2821]) | pick([1, 4, 32, 256]),
    pick([0x8080, 0x2242, 0x4824, 0x8420]),
    pick([0x8290, 0x8888, 0x9082, 0xa248]),
    pick([0xaaaa, 0x55d5, 0x2223, 0xaaba]),
    0x0808 | pick([0, 1, 32, 0x400]),
    pick([0x8220, 0x8888, 0x8282, 0x80a0])
  ]
  song.mute = 0
}

// Schedule short envelopes on the audio clock. The visual clock is independent.
class Radio {
  constructor() {
    this.volume = 0.7
    // Audio-clock times of weather events, read by the coast animation.
    this.storms = []
    this.beacons = []
    this.ambient = []
    this.limit = Infinity
  }

  async wake() {
    if (!this.ctx) {
      const ctx = this.ctx = new AudioContext()
      this.master = ctx.createGain()
      this.master.gain.value = this.volume
      this.master.connect(ctx.createDynamicsCompressor()).connect(ctx.destination)
      this.noise = ctx.createBuffer(1, ctx.sampleRate / 4, ctx.sampleRate)
      const data = this.noise.getChannelData(0)
      for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1
      // Long enough that the looped rain and tide never repeat audibly.
      this.wash = ctx.createBuffer(2, ctx.sampleRate * 3, ctx.sampleRate)
      for (let c = 0; c < 2; c++) {
        const wet = this.wash.getChannelData(c)
        for (let i = 0; i < wet.length; i++) wet[i] = Math.random() * 2 - 1
      }
      this.resetBus()
    }
    if (this.ctx.state !== 'running') await this.ctx.resume()
  }

  resetBus() {
    if (!this.ctx) return
    if (this.bus) {
      const old = this.bus
      old.gain.setTargetAtTime(0, this.ctx.currentTime, .005)
      setTimeout(() => old.disconnect(), 100)
    }
    this.bus = this.ctx.createGain()
    this.bus.connect(this.master)
  }

  setVolume(value) {
    this.volume = value
    if (this.master) this.master.gain.setTargetAtTime(value, this.ctx.currentTime, .012)
  }

  setLimit(limit) {
    this.limit = limit
  }

  voice(source, time, peak, length, attack = .004, filter, dest = this.bus) {
    const envelope = this.ctx.createGain()
    const gain = envelope.gain
    gain.setValueAtTime(0, time)
    gain.linearRampToValueAtTime(peak, time + attack)
    gain.exponentialRampToValueAtTime(.0001, time + length)
    const output = filter ? source.connect(filter) : source
    output.connect(envelope).connect(dest)
    source.start(time)
    source.stop(time + length + .02)
  }

  tone(type, hz, time, peak, length, attack, endHz) {
    const osc = this.ctx.createOscillator()
    osc.type = type
    osc.frequency.setValueAtTime(hz, time)
    if (endHz) osc.frequency.exponentialRampToValueAtTime(endHz, time + .11)
    this.voice(osc, time, peak, length, attack)
  }

  play(song, row, step, bar, time) {
    const { chords, melody } = stations[song.channel]
    const chord = chords[bar % chords.length]
    const hz = note => 440 * 2 ** ((note - 69) / 12)
    const beat = 60 / song.bpm
    if (row === 0) {
      const pitch = hz(melody[step])
      this.tone('sine', pitch, time, .15, .96)
      this.tone('sine', pitch * 2.01, time, .04, .28)
      this.tone('sine', pitch, time + beat * .75, .032, .55)
    } else if (row === 1) {
      chord.forEach((note, i) => this.tone('triangle', hz(note), time + i * .018, .075, beat * 2.5, .04))
    } else if (row === 2) {
      this.tone('triangle', hz(chord[0] - 12), time, .24, beat * 1.1, .012)
    } else if (row === 5) {
      this.tone('sine', 155, time, .62, .45, .002, 43)
    } else {
      const hat = row === 3
      const noise = this.ctx.createBufferSource()
      noise.buffer = this.noise
      const filter = this.ctx.createBiquadFilter()
      filter.type = hat ? 'highpass' : 'bandpass'
      filter.frequency.value = hat ? 7200 : 1900
      this.voice(noise, time, hat ? (step % 4 ? .092 : .14) : .26, hat ? .075 : .21, .002, filter)
      if (!hat) this.tone('triangle', 205, time, .12, .14, .002, 120)
    }
  }

  // A looped hiss for the rain bed. It lives on the bus, so stop() fades it out.
  rain(time) {
    const source = this.ctx.createBufferSource()
    source.buffer = this.wash
    source.loop = true
    const low = this.ctx.createBiquadFilter()
    low.type = 'lowpass'
    low.frequency.value = 5200
    const high = this.ctx.createBiquadFilter()
    high.type = 'highpass'
    high.frequency.value = 650
    const gain = this.ctx.createGain()
    gain.gain.setValueAtTime(0, time)
    gain.gain.linearRampToValueAtTime(.055, time + 2.5)
    source.connect(low).connect(high).connect(gain).connect(this.bus)
    source.start(time)
    this.ambient.push(source)
  }

  // Drops on the tin roof of the keeper's cottage.
  drip(time) {
    const hz = 1400 + Math.random() * 2600
    this.tone('sine', hz, time, .018 + Math.random() * .02, .05, .001, hz * .7)
  }

  // Thunder arrives after the flash, the way it does at sea.
  thunder(flash) {
    this.storms.push(flash)
    const source = this.ctx.createBufferSource()
    source.buffer = this.wash
    source.loop = true
    source.playbackRate.value = .35
    const filter = this.ctx.createBiquadFilter()
    filter.type = 'lowpass'
    filter.frequency.value = 220
    this.voice(source, flash + .6 + Math.random() * .8, .55, 3.2, .08, filter)
  }

  // Slow breathing ocean surf behind the coastal sea fog.
  tide(time) {
    const source = this.ctx.createBufferSource()
    source.buffer = this.wash
    source.loop = true
    const filter = this.ctx.createBiquadFilter()
    filter.type = 'lowpass'
    filter.frequency.value = 640
    filter.Q.value = .7
    const swell = this.ctx.createGain()
    swell.gain.setValueAtTime(.038, time)
    const lfo = this.ctx.createOscillator()
    lfo.type = 'sine'
    lfo.frequency.value = .12
    const depth = this.ctx.createGain()
    depth.gain.value = .024
    lfo.connect(depth).connect(swell.gain)
    const fade = this.ctx.createGain()
    fade.gain.setValueAtTime(0, time)
    fade.gain.linearRampToValueAtTime(1, time + 2.4)
    source.connect(filter).connect(swell).connect(fade).connect(this.bus)
    source.start(time)
    lfo.start(time)
    this.ambient.push(source, lfo)
  }

  // Distant harbor foghorn in an open fifth (A2 + E3), synced with the bay buoy.
  foghorn(time) {
    this.beacons.push(time)
    for (const [type, hz, peak] of [['sawtooth', 110, .06], ['triangle', 164.81, .038]]) {
      const osc = this.ctx.createOscillator()
      osc.type = type
      osc.frequency.setValueAtTime(hz, time)
      const filter = this.ctx.createBiquadFilter()
      filter.type = 'lowpass'
      filter.frequency.value = 310
      this.voice(osc, time, peak, 3.2, .45, filter)
    }
  }

  // Brief analog FM dial static when relay mode switches to the next channel.
  tune() {
    if (!this.ctx) return
    const time = this.ctx.currentTime
    const noise = this.ctx.createBufferSource()
    noise.buffer = this.wash
    noise.loop = true
    const filter = this.ctx.createBiquadFilter()
    filter.type = 'bandpass'
    filter.Q.value = 2.4
    filter.frequency.setValueAtTime(950, time)
    filter.frequency.exponentialRampToValueAtTime(2600, time + .15)
    filter.frequency.exponentialRampToValueAtTime(1150, time + .32)
    this.voice(noise, time, .07, .34, .03, filter, this.master)
    const carrier = this.ctx.createOscillator()
    carrier.type = 'sine'
    carrier.frequency.setValueAtTime(1320, time)
    carrier.frequency.exponentialRampToValueAtTime(860, time + .24)
    this.voice(carrier, time, .016, .26, .02, null, this.master)
  }

  // Three-note coastal interval signal played when a relay broadcast signs off.
  signOff() {
    if (!this.ctx) return
    const base = this.ctx.currentTime + .05
    ;[523.25, 783.99, 1318.51].forEach((hz, i) => {
      const t = base + i * .36
      const osc = this.ctx.createOscillator()
      osc.type = 'sine'
      osc.frequency.setValueAtTime(hz, t)
      this.voice(osc, t, .11, 1.8, .012, null, this.master)
    })
  }

  start(song, startAt, tick, limit = Infinity) {
    let index = startAt
    let next = this.ctx.currentTime + .035
    this.limit = limit
    const weather = stations[song.channel].weather
    if (weather === 'rain') this.rain(next)
    if (weather === 'fog') this.tide(next)
    const schedule = () => {
      const now = this.ctx.currentTime
      if (next < now) next = now + .01
      while (next < now + .1) {
        if (index >= this.limit) {
          tick(index, next, true)
          clearInterval(this.timer)
          return
        }
        const step = index % steps
        const bar = Math.floor(index / steps)
        song.rows.forEach((row, r) => {
          if ((row & bit(step)) && !(song.mute & (1 << r))) {
            this.play(song, r, step, bar, next)
          }
        })
        if (weather === 'rain') {
          if (Math.random() < .45) this.drip(next + Math.random() * 15 / song.bpm)
          // Roughly one storm every eight bars, never on the very first beat.
          if (step === 0 && index > 0 && Math.random() < .13) this.thunder(next)
        } else if (weather === 'fog') {
          // Guaranteed on the second bar so a 4-bar relay always hears it, then occasional.
          if (step === 0 && (bar === 1 || (bar > 3 && bar % 4 === 1 && Math.random() < .6))) {
            this.foghorn(next)
          }
        }
        tick(index, next, false)
        index++
        next += 15 / song.bpm
      }
    }
    schedule()
    this.timer = setInterval(schedule, 25)
  }

  stop() {
    clearInterval(this.timer)
    this.storms = []
    this.beacons = []
    const end = this.ctx ? this.ctx.currentTime + .2 : 0
    for (const node of this.ambient) {
      try { node.stop(end) } catch { /* Already stopped. */ }
    }
    this.ambient = []
    this.resetBus()
  }
}
