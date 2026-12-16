const $ = selector => document.querySelector(selector)
const symbols = {
  help: '<circle cx="12" cy="12" r="9"/><path d="M9 9a3 3 0 116 0c0 3-3 2-3 5m0 3h.01"/>',
  share: '<path d="M12 15V3m-5 5 5-5 5 5M4 13v6q0 2 2 2h12q2 0 2-2v-6"/>',
  left: '<path d="m15 6-6 6 6 6"/>',
  right: '<path d="m9 6 6 6-6 6"/>',
  play: '<path fill="currentColor" d="M6 4v16l13-8z"/>',
  pause: '<path stroke-width="4" d="M8 5v14m8-14v14"/>',
  dice: '<rect x="3" y="3" width="18" height="18" rx="4"/><path stroke-width="2.7" d="M8 8h.01M16 8h.01M12 12h.01M8 16h.01M16 16h.01"/>',
  undo: '<path d="M4 10h10a6 6 0 010 12h-3M9 5l-5 5 5 5" transform="translate(0 -1)"/>',
  reset: '<path d="M4 4v6h6m-6 0a8 8 0 11.6 6"/>',
  bin: '<path d="M3 6h18M9 6V3h6v3M5 6l1 13q0 2 2 2h8q2 0 2-2l1-13m-9 4v7m4-7v7"/>',
  minus: '<path d="M5 12h14"/>',
  plus: '<path d="M5 12h14m-7-7v14"/>',
  loud: '<path d="M11 4 5 9H2v6h3l6 5zM15 9a4 4 0 010 6m3-9a8 8 0 010 12"/>',
  mute: '<path d="M11 4 5 9H2v6h3l6 5zM16 9l6 6m-6 0 6-6"/>',
  cursor: '<path d="M4 3l16 8-7 2-2 7z"/>',
  close: '<path d="M6 6l12 12M6 18 18 6"/>',
  copy: '<rect x="8" y="8" width="12" height="13" rx="2"/><path d="M4 16H3V3h12v1"/>'
}
function icon(name, cls = '') {
  return `<svg aria-hidden="true" class="${cls}" viewBox="0 0 24 24" stroke-width="1.8" fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round">${symbols[name]}</svg>`
}
document.querySelectorAll('[data-icon]').forEach(el => el.insertAdjacentHTML('afterbegin', icon(el.dataset.icon)))

const colors = ['#ffac86','#f6d67f','#77dec0','#74c5fb','#b59afa','#f18cb0']
const instruments = [
  'M5 1h2v1h2v2h1v4h1v1H1V8h1V4h1V2h2zM5 10h2v1H5z',
  'M0 3h12v7H0zM1 4v5h1V7h1V4zM4 4v3H3v2h2V4zM6 4v5h2V7H7V4zM9 4v3H8v2h3V4z',
  'M0 6h2v2H0zM3 3h1v7H3zM5 1h2v10H5zM8 4h1v5H8zM10 5h2v2h-2z',
  'M5 1h2v2h2v1h2v1H1V4h2V3h2zM1 6h10v1H7v3h2v1H3v-1h2V7H1z',
  'M1 4h10v1H1zM1 6h2v3h1V6h4v3h1V6h2v4H1zM2 1h2v1H2zM4 2h2v1H4zM8 1h2v1H8zM6 2h2v1H6z',
  'M4 1h4v1h2v2h1v4h-1v2H8v1H4v-1H2V8H1V4h1V2h2zM4 3v1H3v4h1v1h4V8h1V4H8V3zM5 5h2v2H5z'
]
const coast = drawCoast($('#coast'))
const radio = new Radio()
const grid = $('#grid')
const motion = matchMedia('(prefers-reduced-motion: reduce)')
const historyByChannel = stations.map(() => [])
const drafts = stations.map((_, i) => {
  try {
    const saved = decodeSong(localStorage.getItem('relay-' + i))
    if (saved?.channel === i) return saved
  } catch { /* Storage may be disabled for local files. */ }
  return createSong(i)
})
let song = drafts[0]
let imported = null
let importedHistory = []
const undoStack = () => song === imported ? importedHistory : historyByChannel[song.channel]

function updateAddress() {
  const local = song !== imported
  $('#return').hidden = local
  document.body.classList.toggle('imported', !local)
  const hash = local ? '' : '#' + encodeSong(song)
  if (location.hash !== hash) {
    try { window.history.replaceState(null, '', location.href.split('#')[0] + hash) } catch { /* file URL */ }
  }
}
let toastTimeout
function toast(message) {
  $('#toast').textContent = message
  $('#toast').classList.add('visible')
  clearTimeout(toastTimeout)
  toastTimeout = setTimeout(() => $('#toast').classList.remove('visible'), 2600)
}

const numbers = []
const labels = []
const pads = []
grid.append(document.createElement('div'))
for (let i = 0; i < steps; i++) {
  const n = document.createElement('span')
  n.textContent = i + 1
  n.className = 'number' + (i % 4 ? '' : ' strong')
  grid.append(n)
  numbers.push(n)
}
tracks.forEach((name, r) => {
  const label = document.createElement('button')
  label.className = 'track'
  label.style.setProperty('--color', colors[r])
  label.innerHTML = `<svg aria-hidden="true" viewBox="0 0 12 12" class="instrument"><path fill="currentColor" fill-rule="evenodd" d="${instruments[r]}"/></svg>${name}<span></span>`
  label.setAttribute('aria-label', name + '静音')
  label.title = '切换' + name + '静音'
  label.onclick = () => change(() => song.mute ^= 1 << r)
  grid.append(label)
  labels.push(label)
  pads.push([])
  for (let s = 0; s < steps; s++) {
    const pad = document.createElement('button')
    pad.className = 'pad' + (s % 8 >= 4 ? ' alt' : '')
    pad.style.setProperty('--color', colors[r])
    pad.dataset.row = r
    pad.dataset.step = s
    pad.setAttribute('aria-label', name + ' 第' + (s + 1) + '步')
    grid.append(pad)
    pads[r].push(pad)
  }
})

function render() {
  $('#bpm').textContent = song.bpm
  $('#slower').disabled = song.bpm <= tempoRange[0]
  $('#faster').disabled = song.bpm >= tempoRange[1]
  $('#undo').disabled = !undoStack().length
  $('#clear').disabled = song.rows.every(row => !row)
  pads.forEach((row, r) => {
    const muted = !!(song.mute & (1 << r))
    const label = labels[r]
    if (label.getAttribute('aria-pressed') !== String(muted)) {
      label.setAttribute('aria-pressed', muted)
      label.querySelector('span').innerHTML = icon(muted ? 'mute' : 'loud', 'speaker')
    }
    row.forEach((pad, s) => {
      const active = !!(song.rows[r] & bit(s))
      pad.classList.toggle('on', active)
      pad.classList.toggle('muted', muted)
      pad.setAttribute('aria-pressed', active)
    })
  })
}

function change(action, record = true) {
  const history = undoStack()
  const before = encodeSong(song)
  action()
  const after = encodeSong(song)
  if (after === before) return
  if (record) {
    history.push(before)
    if (history.length > 100) history.shift()
  }
  if (song === imported) {
    updateAddress()
  } else {
    try { localStorage.setItem('relay-' + song.channel, after) } catch { /* In-memory drafts still work. */ }
  }
  render()
}

let drag
function mark(pad) {
  const r = +pad.dataset.row, s = +pad.dataset.step
  if (!!(song.rows[r] & bit(s)) === drag.value) return
  change(() => song.rows[r] ^= bit(s), !drag.changed)
  drag.changed = true
  if (drag.value && !playing && !(song.mute & (1 << r))) {
    radio.wake().then(() => {
      if (!playing) radio.play(song, r, s, 0, radio.ctx.currentTime)
    }).catch(() => toast('当前浏览器无法播放音频'))
  }
}
grid.onpointerdown = event => {
  const pad = event.target
  if (!event.isPrimary || event.button !== 0 || !pad.matches('.pad')) return
  grid.setPointerCapture(event.pointerId)
  drag = { value: !pad.classList.contains('on'), pad }
  mark(pad)
}
grid.onpointermove = event => {
  if (!drag || !event.isPrimary) return
  const pad = document.elementFromPoint(event.clientX, event.clientY)
  if (!pad?.matches('.pad') || pad === drag.pad) return
  // Interpolate fast swipes to avoid missed columns on touch screens.
  const r = +pad.dataset.row, s = +pad.dataset.step
  const from = +drag.pad.dataset.step
  if (r === +drag.pad.dataset.row) {
    for (let i = from; i !== s; i += Math.sign(s - from)) mark(pads[r][i])
  }
  mark(pad)
  drag.pad = pad
}
grid.onlostpointercapture = () => { drag = null }
grid.addEventListener('click', event => {
  if (event.detail || !event.target.matches('.pad')) return
  drag = { value: !event.target.classList.contains('on') }
  mark(event.target)
  drag = null
})

let playing = false
let index = -1
let ticks = []
let frame = 0
let energy = 0
function highlight(i, active) {
  if (i < 0) return
  numbers[i % steps].classList.toggle('now', active)
  for (const row of pads) row[i % steps].classList.toggle('now', active)
}
function animate(ms) {
  while (ticks.length && ticks[0].time <= radio.ctx.currentTime) {
    highlight(index, false)
    index = ticks.shift().step
    highlight(index, true)
    if (song.rows.some((row, r) => row & bit(index % steps) && !(song.mute & (1 << r)))) energy = 1
  }
  while (radio.storms.length && radio.storms[0] <= radio.ctx.currentTime) {
    radio.storms.shift()
    // Respect reduced motion: no flashes, the thunder still rolls.
    if (!motion.matches) coast.flash()
  }
  if (!motion.matches && ms - frame > 65) {
    coast.animate(ms / 1000, energy)
    frame = ms
    energy *= .62
  }
  requestAnimationFrame(animate)
}
function pause(rewind = false) {
  playing = false
  radio.stop()
  ticks = []
  highlight(index, false)
  if (rewind) index = -1
  $('#play').innerHTML = icon('play') + '播放'
}
async function toggle() {
  if (playing) return pause()
  playing = true
  try {
    await radio.wake()
    if (!playing) return
    radio.resetBus()
    radio.start(song, index + 1, (step, time) => ticks.push({ step, time }))
    $('#play').innerHTML = icon('pause') + '暂停'
  } catch {
    pause()
    toast('无法播放，请检查浏览器音频权限')
  }
}

function select(channel) {
  const resume = playing
  pause(true)
  song = imported?.channel === channel ? imported : drafts[channel]
  updateAddress()
  const station = stations[channel]
  $('h1').textContent = station.title
  $('#channel').textContent = 'CH. ' + String(channel + 1).padStart(2, '0')
  $('#genre').textContent = station.genre
  Array.from($('#dots').children).forEach((dot, i) => dot.setAttribute('aria-pressed', i === channel))
  coast.paint(channel)
  render()
  if (resume) toggle()
}
stations.forEach((station,i) => {
  const dot = document.createElement('button')
  dot.setAttribute('aria-label', station.title)
  dot.onclick = () => select(i)
  $('#dots').append(dot)
})
$('#next').onclick = () => select((song.channel + 1) % stations.length)
$('#previous').onclick = () => select((song.channel + stations.length - 1) % stations.length)
$('#play').onclick = toggle
$('#slower').onclick = () => change(() => song.bpm--)
$('#faster').onclick = () => change(() => song.bpm++)
$('#random').onclick = () => change(() => improvise(song))
$('#clear').onclick = () => change(() => song.rows.fill(0))
$('#undo').onclick = () => change(() => Object.assign(song, decodeSong(undoStack().pop())), false)
$('#reset').onclick = () => change(() => Object.assign(song, createSong(song.channel)))
let lastVolume = 70
const volume = $('#volume')
volume.oninput = () => {
  const value = Number(volume.value)
  if (value) lastVolume = value
  radio.setVolume(value / 100)
  volume.style.setProperty('--value', value + '%')
  $('#sound').innerHTML = icon(value ? 'loud' : 'mute')
  $('#sound').setAttribute('aria-pressed', !value)
}
$('#sound').onclick = () => {
  volume.value = Number(volume.value) ? 0 : lastVolume
  volume.oninput()
}
const dialog = $('#info')
function showInfo(share) {
  $('#heading').textContent = share ? '分享乐段' : '使用帮助'
  $('#sharing').hidden = !share
  $('#instructions').hidden = share
  $('#link').value = location.href.split('#')[0] + '#' + encodeSong(song)
  $('#code').value = ''
  $('#hint').textContent = location.protocol === 'file:' ? '本地文件链接仅本机可用。跨设备请复制乐段码。' : '链接需要页面访问权限，跨站点接力请用乐段码。'
  dialog.showModal()
}
$('#help').onclick = () => showInfo(false)
$('#share').onclick = () => showInfo(true)
$('#close').onclick = () => dialog.close()
$('#link').onclick = event => event.target.select()
$('#copy').onclick = () => copy(false)
$('#copyCode').onclick = () => copy(true)
async function copy(codeOnly) {
  const value = codeOnly ? encodeSong(song) : $('#link').value
  try {
    await navigator.clipboard.writeText(value)
    dialog.close()
    toast(codeOnly ? '乐段码已复制' : '乐段链接已复制')
  } catch {
    const field = codeOnly ? $('#code') : $('#link')
    field.value = value
    field.select()
    $('#hint').textContent = '已选中内容，请手动复制'
  }
}
document.addEventListener('keydown', event => {
  if (dialog.open || event.altKey) return
  if (event.code === 'Space' && !event.target.matches('input') &&
      !(event.target.matches('button:focus-visible') && event.target !== $('#play'))) {
    event.preventDefault()
    if (!event.repeat) toggle()
  }
  if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'z') {
    event.preventDefault()
    $('#undo').click()
  }
})

// Imported loops live in a separate session. Never overwrite a listener's draft.
function receive(shared) {
  imported = shared
  importedHistory = []
  select(shared.channel)
  toast('已接收乐段，本机草稿保持不变')
}
$('#return').onclick = () => {
  imported = null
  select(song.channel)
}
$('#import').onsubmit = event => {
  event.preventDefault()
  const shared = decodeSong($('#code').value.trim().split('#').pop())
  if (!shared) {
    $('#hint').textContent = '无法识别，请检查乐段码是否完整'
    return
  }
  dialog.close()
  receive(shared)
}
function loadLink() {
  const shared = decodeSong(location.hash.slice(1))
  if (shared) return receive(shared)
  if (location.hash) toast('乐段链接无效，已打开本机频道')
  imported = null
  select(0)
}
window.addEventListener('hashchange', loadLink)
loadLink()
requestAnimationFrame(animate)
