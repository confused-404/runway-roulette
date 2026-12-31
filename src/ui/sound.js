import { ready } from '../game/planes.js'
import { $, icon, refreshIcons } from './dom.js'

// Short effects for what happens in the room. Files are described in
// docs/GAMEPLAY.md. `hear` compares two states, so a teammate's action and an
// automatic event sound the same as your own.
const files = import.meta.glob('./sounds/*.mp3', { eager: true, query: '?url', import: 'default' })
const urls = new Map(Object.entries(files).map(([path, url]) => [path.match(/(\w+)\.mp3$/)[1], url]))
const quiet = { snap: 0.5, select: 0.5, arrival: 0.45, hold: 0.5, storm: 0.9 }
let audio,
  muted = false
const buffers = new Map(),
  last = new Map()
try {
  muted = localStorage.getItem('runway-muted') === '1'
} catch {}
function wake() {
  if (audio) {
    if (audio.state === 'suspended') audio.resume()
    return
  }
  audio = new AudioContext()
  for (const [name, url] of urls)
    fetch(url)
      .then((r) => r.arrayBuffer())
      .then((data) => audio.decodeAudioData(data))
      .then((buffer) => buffers.set(name, buffer))
      .catch(() => {})
}
export function play(name) {
  if (muted || !audio || !buffers.has(name)) return
  // The same sound twice at once is only louder, never clearer.
  const gap = name === 'snap' ? 0.03 : 0.12
  if (audio.currentTime - (last.get(name) ?? -1) < gap) return
  last.set(name, audio.currentTime)
  const source = audio.createBufferSource(),
    gain = audio.createGain()
  source.buffer = buffers.get(name)
  source.playbackRate.value = ['snap', 'bags', 'select'].includes(name) ? 0.94 + Math.random() * 0.12 : 1
  gain.gain.value = 0.8 * (quiet[name] ?? 1)
  source.connect(gain).connect(audio.destination)
  source.start()
}
// Events borrow the nearest existing effect.
const odd = {
  crash: 'storm',
  bump: 'denied',
  combo: 'votecast',
  jackpot: 'votewin',
  vip: 'votewin',
  ufo: 'goaround',
  bounce: 'touchdown',
}
const jobs = (p) => (p.step === 0 && p.freighter ? 'pallets' : ['bags', 'fuel', 'tug'][p.step])
export function hear(before, s) {
  if (!before || before.seed !== s.seed || s.phase === 'paused') return
  const old = new Map(before.planes.map((p) => [p.id, p]))
  for (const p of s.planes) {
    const q = old.get(p.id)
    if (!q) {
      play('arrival')
      continue
    }
    if (p.state !== q.state) {
      if (p.state === 'Landing') play('cleared')
      if (p.state === 'Going around') play('goaround')
      if (p.state === 'Diverting') play('divert')
      if (p.state === 'Holding' && q.state === 'Inbound') play('hold')
      if (p.state === 'Taxiing' && q.state === 'At gate') play('release')
    } else if (p.state === 'Flying' && String(p.tiles) !== String(q.tiles)) play('hold')
    if (p.state === 'Landing' && q.age < p.flight && p.age >= p.flight) play('touchdown')
    const roll = p.travel
    if (p.state === 'Departing' && q.state === 'Departing' && q.age < roll && p.age >= roll) play('launch')
    if (p.remaining && !q.remaining) play(jobs(p))
    if (p.state === 'At gate' && ready(p) && !ready(q)) play('ready')
    if (p.pause && !q.pause) play('deice')
    if (p.stop && !q.stop) play('holdshort')
    if (q.stop && !p.stop) play('release')
    const airborne = ['Inbound', 'Holding', 'Flying'].includes(p.state)
    if (airborne && p.fuel < 27 && q.fuel >= 27) play('lowfuel')
    if ((p.due < 10 && q.due >= 10) || (p.due < 0 && q.due >= 0)) play('late')
  }
  if (s.fx && s.fx[0] !== before.fx?.[0]) play(odd[s.fx[1]])
  if (s.lives < before.lives) play('lifelost')
  if (s.storm && !before.storm) play('storm')
  if (s.notice !== before.notice && s.notice.startsWith('Rush hour ·')) play('rush')
  if (s.phase !== before.phase) {
    if (s.phase === 'vote') play('voteopen')
    if (s.phase === 'over') play('gameover')
    if (before.phase === 'vote' && (s.phase === 'brief' || s.phase === 'live'))
      play(s.stats.milestones > before.stats.milestones ? 'milestone' : 'votewin')
  }
}
function showMute() {
  $('sound').innerHTML = icon(muted ? 'volume-x' : 'volume-2')
  refreshIcons()
}
showMute()
$('sound').onclick = () => {
  muted = !muted
  try {
    localStorage.setItem('runway-muted', muted ? '1' : '0')
  } catch {}
  showMute()
}
// Browsers only allow sound after the first click or key.
document.addEventListener('pointerdown', wake, true)
document.addEventListener('keydown', wake, true)
document.addEventListener('click', (e) => {
  const button = e.target.closest('button')
  if (button && !['clear', 'hold', 'divert'].includes(button.id))
    play(button.closest('.offers') ? 'votecast' : 'select')
})
