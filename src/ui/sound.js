import { $, icon, refreshIcons } from './dom.js'

let audio,
  muted = false
function beep(freq = 560) {
  if (muted) return
  audio ??= new AudioContext()
  const osc = audio.createOscillator(),
    gain = audio.createGain()
  osc.frequency.value = freq
  osc.type = 'sine'
  gain.gain.setValueAtTime(0.09, audio.currentTime)
  gain.gain.exponentialRampToValueAtTime(0.0001, audio.currentTime + 0.22)
  osc.connect(gain).connect(audio.destination)
  osc.start()
  osc.stop(audio.currentTime + 0.23)
}
$('sound').onclick = () => {
  muted = !muted
  $('sound').innerHTML = icon(muted ? 'volume-x' : 'volume-2')
  refreshIcons()
}
document.addEventListener('click', (e) => {
  if (e.target.closest('button')) beep()
})
