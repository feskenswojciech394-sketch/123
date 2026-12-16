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
  }
]

const tracks = ['八音盒', '和弦', '贝斯', '踩镲', '军鼓', '底鼓']
const steps = 16
const tempoRange = [50, 180]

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
    // Audio-clock times of lightning strikes, read by the coast animation.
    this.storms = []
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
      // Long enough that the looped rain never repeats audibly.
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

  voice(source, time, peak, length, attack = .004, filter) {
    const envelope = this.ctx.createGain()
    const gain = envelope.gain
    gain.setValueAtTime(0, time)
    gain.linearRampToValueAtTime(peak, time + attack)
    gain.exponentialRampToValueAtTime(.0001, time + length)
    const output = filter ? source.connect(filter) : source
    output.connect(envelope).connect(this.bus)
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
    this.drizzle = source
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

  start(song, startAt, tick) {
    let index = startAt
    let next = this.ctx.currentTime + .035
    const rainy = stations[song.channel].weather === 'rain'
    if (rainy) this.rain(next)
    const schedule = () => {
      const now = this.ctx.currentTime
      if (next < now) next = now + .01
      while (next < now + .1) {
        const step = index % steps
        song.rows.forEach((row, r) => {
          if ((row & bit(step)) && !(song.mute & (1 << r))) {
            this.play(song, r, step, Math.floor(index / steps), next)
          }
        })
        if (rainy) {
          if (Math.random() < .45) this.drip(next + Math.random() * 15 / song.bpm)
          // Roughly one storm every eight bars, never on the very first beat.
          if (step === 0 && index > 0 && Math.random() < .13) this.thunder(next)
        }
        tick(index, next)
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
    if (this.drizzle) {
      this.drizzle.stop(this.ctx.currentTime + .2)
      this.drizzle = null
    }
    this.resetBus()
  }
}
