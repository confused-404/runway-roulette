import { maxShifts, typeFor, types } from '../game/game.js'
import { blindTo } from '../game/cards/events.js'
import { promptFor } from '../game/pressure.js'
import { loads, truckNames } from '../game/trucks.js'
import { actions, isTruck, myRole, status } from './duties.js'
import { session } from './session.js'
import { planeBadge } from './size-badge.js'
import { $, icon, refreshIcons } from './dom.js'

// Planes launched, clock, this player's job and the bar for the selected plane.
const jobBadge = document.createElement('div')
jobBadge.id = 'job'
document.querySelector('footer').before(jobBadge)
const set = (el, html) => {
  if (el.dataset.shown !== html) el.innerHTML = el.dataset.shown = html
}
export function updateHud(s, p) {
  set($('shift'), 'Shift ' + s.shift + (maxShifts(s) === Infinity ? '' : '/' + maxShifts(s)))
  $('points').textContent = s.stats.launched
  $('time').textContent = new Date(Math.ceil(s.time) * 1000).toISOString().slice(14, 19)
  if ($('hearts').childElementCount !== Math.max(s.maxLives, s.lives)) {
    $('hearts').innerHTML = icon('heart').repeat(Math.max(s.maxLives, s.lives))
    refreshIcons()
  }
  Array.from($('hearts').children).forEach((el, i) => (el.style.opacity = i < s.lives ? 1 : 0.2))
  $('count').textContent = session.crew.length + '/5'
  const role = myRole(s)
  jobBadge.hidden = s.phase === 'lobby'
  set(
    jobBadge,
    role
      ? '<span>' + role.art + '</span> You are <b>' + role.name + '</b>'
      : 'You get a job at the next shift',
  )
  jobBadge.title = role?.brief ?? ''
  if (isTruck(p)) {
    set($('name'), truckNames[p.kind] + ' truck')
    const load = loads[p.kind]
    set(
      $('type'),
      (load ? Math.floor(p.load) + ' of ' + load + ' loads' : 'No refills needed') +
        (p.job ? ' · Working' : ''),
    )
    $('portrait').style.background = '#c78a12'
  } else {
    set($('name'), p ? planeBadge(p) + p.id : 'Tower')
    let line = p ? typeFor(p) + ' · ' + (status(s, p) || p.state) : 'Standing by'
    if (p?.state === 'At gate' && blindTo(s, session.me) !== 'clocks')
      line =
        'Gate ' +
        p.gate +
        (p.due >= 0 ? ' · Due in ' + Math.ceil(p.due) + 's' : ' · ' + Math.ceil(-p.due) + 's late')
    set($('type'), line)
    $('portrait').style.background = p ? types[p.kind][1] : ''
  }
  const list = actions(s, p)
  for (const [i, id] of ['clear', 'hold', 'divert'].entries()) {
    $(id).disabled = !!list[i].off
    $(id).querySelector('span').textContent = list[i].label
  }
  $('divert').title =
    s.diversions + ' left. One more each shift, for ' + promptFor + ' launches on time and for rescues'
}
