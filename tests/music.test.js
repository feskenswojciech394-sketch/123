const { test } = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const vm = require('node:vm')

const source = fs.readFileSync(__dirname + '/../web/music.js', 'utf8')
const { stations, createSong, encodeSong, decodeSong, improvise, bit } =
  vm.runInNewContext(source + '\n;({ stations, createSong, encodeSong, decodeSong, improvise, bit })')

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
