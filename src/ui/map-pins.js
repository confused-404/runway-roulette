import { airfield, classes } from '../airport/airfield.js'
import { traitOf } from '../airport/terminals.js'
import { luckyGate } from '../game/cards/tools.js'
import { level } from '../game/effects.js'
import { rush } from '../game/civic.js'
import { communityImpact, communityLabel } from '../game/community.js'
import { demand, incoming, typeFor } from '../game/game.js'
import { compatibleRunways, gateClosed, gateReason } from '../game/movement.js'
import { airborne, canWaveOff } from '../game/planes.js'
import { does } from '../game/roles.js'
import { send } from './connection.js'
import { $, placeOverlay } from './dom.js'
import { isTruck } from './duties.js'
import { session } from './session.js'
import { badge } from './size-badge.js'

// The names of free gates on the map, and the list of runways.
const stands = new Map()
const choices = document.createElement('section')
choices.id = 'strips'
document.body.append(choices)
let activeLayout
function rebuild(plan) {
  activeLayout = plan.key
  for (const el of stands.values()) el.remove()
  stands.clear()
  for (const g of plan.stands) {
    const el = document.createElement('button')
    el.className = 'pin stand'
    el.onclick = () => send('gate', session.selected, g.id)
    el.innerHTML = '<b>Gate </b>' + g.id + badge(g.size) + (traitOf(g).art ?? '') + '<small></small>'
    el.world = [...g.at, 0.4]
    el.dataset.size = g.size
    document.body.append(el)
    stands.set(g.id, el)
  }
  choices.innerHTML =
    '<label>Runways<small id="queue"></small></label>' +
    plan.runways
      .map(
        (r) =>
          '<div data-rwy="' + r.id + '"><span>' + r.label + badge(r.size) + '</span><small></small></div>',
      )
      .join('')
}
export function updatePins(s, p) {
  const plan = airfield(s)
  if (plan.key !== activeLayout) rebuild(plan)
  updateRunways(s, p, plan)
  // Whoever hands out gates can click them. For the others they are signs.
  const plane = p && !isTruck(p) && !p.out && p.state !== 'At gate' ? p : null
  const picks = does(s, session.me, 'ramp') && plane
  for (const g of plan.stands) {
    const el = stands.get(g.id),
      closed = gateClosed(s, g.id)
    el.hidden = s.phase === 'lobby' || s.planes.some((a) => a.gate === g.id)
    const why = plane ? gateReason(s, plane, g) : closed
    el.disabled = !!why
    el.classList.toggle('sign', !picks)
    el.classList.toggle('closed', !!closed)
    el.classList.toggle('lucky', level(s, 'doorman') > 0 && luckyGate(s) === g.id)
    el.classList.toggle('planned', !!plane && plane.goal === g.id)
    const goes = s.planes.find((a) => a.goal === g.id)
    const note = goes ? ' ← ' + goes.id : ''
    if (el.lastChild.textContent !== note) el.lastChild.textContent = note
    el.title =
      (why ? why + ' · ' : '') +
      [
        classes[g.size] + (g.role === 'cargo' ? ' cargo gate' : ' gate'),
        ...(traitOf(g).facts ?? []).map((f) => f.text),
      ].join(' · ')
  }
}
function updateRunways(s, p, plan) {
  choices.hidden = s.phase === 'lobby'
  const next = incoming(s),
    event = rush(s)
  $('queue').classList.toggle('rush', !!event)
  $('queue').textContent = event
    ? (event.state === 'on' ? 'Rush hour · ' : 'Rush in ') + event.seconds + 's'
    : s.next > s.time
      ? 'Shift ending'
      : demand(s).blocked || typeFor(next) + ' in ' + Math.ceil(s.next) + 's'
  $('queue').title = 'Next arrival · ' + next.id
  const fits = p && !isTruck(p) && p.state !== 'At gate' ? compatibleRunways(plan, p).map((r) => r.id) : null
  for (const el of choices.querySelectorAll('[data-rwy]')) {
    const r = plan.runways.find((q) => q.id === el.dataset.rwy)
    const wreck = s.wrecks.find((w) => w.runway === r.id)
    const lands = s.planes.find((a) => a.state === 'Landing' && a.runway === r.id),
      goes = s.planes.find((a) => a.state === 'Departing' && a.runway === r.id && a.age < a.travel + 3)
    const noise = fits?.includes(r.id) ? communityLabel(s, communityImpact(s, p.kind, r.id, !!p.out)) : ''
    const closed = wreck
      ? 'Wreck ' + Math.ceil(wreck.left) + 's'
      : s.wakes[r.id] > 0
        ? 'Wake ' + Math.ceil(s.wakes[r.id]) + 's'
        : s.rest[r.id] > 0
          ? 'Closed ' + Math.ceil(s.rest[r.id]) + 's'
          : ''
    const use = goes
      ? goes.id + ' takes off'
      : lands
        ? lands.id + (canWaveOff(lands) ? ' in ' + Math.ceil(lands.flight - lands.age) + 's' : ' landed')
        : ''
    el.querySelector('small').textContent = closed || use || noise || classes[r.size]
    el.classList.toggle('locked', !!closed || noise.startsWith('−'))
    el.classList.toggle('used', !closed && !!use)
    el.classList.toggle(
      'small',
      !!fits && (airborne(p) || p.out) && p.runway !== r.id && !fits.includes(r.id),
    )
    el.title = 'Up to ' + classes[r.size] + ' · ' + r.length.toFixed(1) + ' map units'
  }
}
export const placePins = () => stands.forEach(placeOverlay)
