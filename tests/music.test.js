const { test } = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const vm = require('node:vm')

const source = fs.readFileSync(__dirname + '/../web/music.js', 'utf8')
const { stations, batonCodes, createSong, encodeSong, decodeSong, encodeRelay, decodeRelay, improvise, bit } =
  vm.runInNewContext(source + '\n;({ stations, batonCodes, createSong, encodeSong, decodeSong, encodeRelay, decodeRelay, improvise, bit })')

test('all stations have complete scores and a reversible v1 share code', () => {
  stations.forEach(({ pattern, chords, melody }, i) => {
    assert.match(pattern, /^[a-f0-9]{24}$/)
    assert.equal(melody.length, 16)
    assert.equal(chords.length, 4)
    const song = createSong(i)
    assert.deepEqual(decodeSong(encodeSong(song)), song)
    assert.equal(encodeSong(song).split('-').pop(), pattern)
    for (let j = 0; j < 32; j++) {
      improvise(song)
      song.bpm = j % 2 ? 50 : 180
      song.mute = j * 2 + 1
      assert.deepEqual(decodeSong(encodeSong(song)), song)
    }
  })
})

test('step order and leading zeroes are stable for shared loops', () => {
  const code = 'v1-0-90-63-8001800000010000ffff0000'
  const song = decodeSong(code)
  assert.equal(song.rows[0], bit(0) | bit(15))
  assert.equal(song.rows[1], bit(0))
  assert.equal(song.rows[2], bit(15))
  assert.equal(song.rows[3], 0)
  assert.equal(song.rows[4], 65535)
  assert.equal(encodeSong(song), code)
})

test('rejects bad channels, out-of-range settings, malformed and unsupported codes', () => {
  for (const prefix of ['v1-99-90-0', 'v1-0-49-0', 'v1-0-181-0', 'v1-0-90-64', 'v2-0-90-0']) {
    assert.equal(decodeSong(prefix + '-' + '0'.repeat(24)), null)
  }
  for (const code of [undefined, '', 'v1-0-90-0-1234', 'v1-0-90-0-' + 'x'.repeat(24)]) {
    assert.equal(decodeSong(code), null)
  }
})

test('loops passed on by earlier batons still decode the same way', () => {
  // The variation the first baton left in the README.
  const first = decodeSong('v1-0-92-0-9242822082a4aaab08088220')
  assert.equal(first.channel, 0)
  assert.equal(first.bpm, 92)
  assert.deepEqual(Array.from(first.rows), [0x9242, 0x8220, 0x82a4, 0xaaab, 0x0808, 0x8220])
  assert.equal(encodeSong(first), 'v1-0-92-0-9242822082a4aaab08088220')

  // The variation the second baton left in the README.
  const second = decodeSong('v1-3-70-8-922480208122222208088840')
  assert.equal(second.channel, 3)
  assert.equal(second.bpm, 70)
  assert.equal(second.mute, 8)
  assert.equal(encodeSong(second), 'v1-3-70-8-922480208122222208088840')
})

test('the rain channel is appended after the first three, keeping their numbers', () => {
  assert.deepEqual(Array.from(stations.slice(0, 3), s => s.title), ['落日海岸', '极光来信', '薄荷清晨'])
  const rain = stations.findIndex(s => s.weather === 'rain')
  assert.equal(rain, 3)
  assert.equal(stations[rain].title, '夜雨港口')
  assert.equal(decodeSong('v1-3-74-0-922480208122222208088040').channel, 3)
  for (const note of stations[rain].melody) assert.ok(note >= 60 && note <= 84)
})

test('the fog sign-off channel is appended fifth without moving earlier channels', () => {
  assert.deepEqual(Array.from(stations.slice(0, 4), s => s.title), ['落日海岸', '极光来信', '薄荷清晨', '夜雨港口'])
  const fog = stations.findIndex(s => s.weather === 'fog')
  assert.equal(fog, 4)
  assert.equal(stations[fog].title, '雾海收台')
  assert.equal(stations[fog].genre, 'SIGN-OFF')
  for (const note of stations[fog].melody) assert.ok(note >= 60 && note <= 84)
})

test('r1 relay codes round-trip the three-baton tape and reject invalid tapes', () => {
  const batonSongs = Array.from(batonCodes, decodeSong)
  assert.equal(batonSongs.length, 3)
  assert.deepEqual(batonSongs.map(s => s.channel), [0, 3, 4])
  const relayCode = encodeRelay(batonSongs)
  assert.ok(relayCode.startsWith('r1-'))
  assert.deepEqual(Array.from(decodeRelay(relayCode)), batonSongs)

  const fullCoast = Array.from(stations, (_, i) => createSong(i))
  assert.deepEqual(Array.from(decodeRelay(encodeRelay(fullCoast))), fullCoast)

  // Single-track, over-long, or malformed relay codes are rejected.
  assert.equal(decodeRelay('r1-' + batonCodes[0]), null)
  assert.equal(decodeRelay('r1-' + Array(13).fill(batonCodes[0]).join('~')), null)
  assert.equal(decodeRelay('r1-' + batonCodes[0] + '~v1-99-90-0-' + '0'.repeat(24)), null)
  assert.equal(decodeRelay('r2-' + batonCodes.join('~')), null)
  assert.equal(decodeSong(relayCode), null)
})
