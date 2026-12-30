import { airborne, types, typeFor, jobFor, canWaveOff, maxShifts } from '../game/game.js'
import { treating } from '../game/movement.js'
import { session } from './session.js'
import { $, icon, refreshIcons } from './dom.js'

$('hearts').innerHTML = icon('heart').repeat(3)
$('sound').innerHTML = icon('volume-2')
refreshIcons()
// Score, clock and the command bar for the selected flight.
export function updateHud(s, p) {
  $('shift').textContent = 'Shift ' + s.shift + '/' + maxShifts(s)
  $('points').textContent = s.score
  $('time').textContent = new Date(Math.ceil(s.time) * 1000).toISOString().slice(14, 19)
  Array.from($('hearts').children).forEach((el, i) => (el.style.opacity = i < s.lives ? 1 : 0.2))
  $('count').textContent = session.crew.length + '/5'
  $('name').textContent = p?.id || 'Tower'
  $('type').textContent = p ? typeFor(p) + ' · ' + p.state : 'Standing by'
  if (p?.state === 'At gate')
    $('type').textContent = 'Gate ' + p.gate + ' · ' + (p.short ? 'Inner junction' : 'Full length')
  if (p && treating(p)) $('type').textContent = 'De-icing · ' + Math.ceil(treating(p)) + 's'
  $('portrait').style.background = p ? types[p.kind][1] : ''
  const active = airborne(p),
    launch = p?.state === 'At gate'
  const job = launch && jobFor(p)
  $('clear').querySelector('span').textContent = job
    ? p.remaining
      ? Math.ceil(p.remaining) + 's'
      : job
    : launch
      ? 'Launch'
      : 'Land'
  if (active && p.taxi) {
    $('clear').querySelector('span').textContent = 'Land · ' + p.taxi.gate
    $('type').textContent = typeFor(p) + ' · Via gate ' + p.taxi.gate
  }
  $('reset-taxi').hidden = !p?.taxi
  $('clear').disabled = (!active && !launch) || !!p?.remaining
  const going = p?.state === 'Landing'
  $('hold').disabled = going ? !canWaveOff(p) : !active || p.state === 'Holding'
  $('hold').querySelector('span').textContent = going ? 'Go around' : 'Hold'
  $('hold').title = going
    ? 'Break off before touchdown, release the gate and rejoin holding'
    : 'Save fuel in the holding orbit'
  $('divert').disabled = !active
}
