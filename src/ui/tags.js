import { burnRate, needsDeice, stormBurn, types } from '../game/game.js'
import { airborne, ready } from '../game/planes.js'
import { blindTo } from '../game/cards/events.js'
import { same, stormTiles, tileAt } from '../game/airspace.js'
import { hasEvent } from '../game/effects.js'
import { position } from '../game/flight.js'
import { patience } from '../game/pressure.js'
import { manual } from '../game/roles.js'
import { depotReach, loads, network, truckAt, truckNames, wants } from '../game/trucks.js'
import { airfield } from '../airport/airfield.js'
import { dist } from '../geometry/geometry.js'
import { servicePool } from '../game/movement.js'
import { screen } from '../render/scene.js'
import { select } from './connection.js'
import { $ } from './dom.js'
import { gesture, needsMe, status } from './duties.js'
import { alarmed } from './lines.js'
import { beginRoute } from './routes.js'
import { session } from './session.js'
import { planeBadge } from './size-badge.js'

// Seconds until a flight runs dry if nothing changes.
function fuelLeft(s, p) {
  const [x, , z] = position(p),
    rough = stormTiles(s).some((tile) => same(tile, tileAt([x, z]))) ? stormBurn : 1
  const rate = (p.state === 'Holding' ? burnRate(s) : 1) * rough
  return rate ? Math.ceil(p.fuel / rate) + 's fuel' : 'Low fuel'
}
const setText = (el, text) => {
  if (el.textContent !== text) el.textContent = text
}
// One label with a fuel or work bar above every aircraft.
const tags = new Map()
export function updateTags(s) {
  for (const [id, el] of tags)
    if (!s.planes.some((a) => a.id === id)) {
      el.remove()
      tags.delete(id)
    }
  const danger = new Set(alarmed().flatMap((w) => w.ids))
  for (const a of s.planes) {
    let el = tags.get(a.id)
    if (!el) {
      el = document.createElement('button')
      el.className = 'tag'
      el.innerHTML = '<div><em></em>' + planeBadge(a) + a.id + '<small></small><span><b></b></span></div>'
      el.style.setProperty('--color', types[a.kind][1])
      const name = el
      el.onclick = () => performance.now() - (name.dragEnd ?? 0) > 300 && select(a.id)
      el.onpointerdown = (e) => beginRoute(e, a.id)
      $('flights').append(el)
      tags.set(a.id, el)
    }
    const flies = airborne(a) || a.state === 'Going around'
    el.classList.toggle('selected', a.id === session.selected)
    el.classList.toggle('vip', a.vip > 0)
    el.classList.toggle('mayday', !!a.mayday && flies)
    el.classList.toggle('parked', a.state === 'At gate')
    el.classList.toggle('danger', danger.has(a.id))
    el.classList.toggle('wanted', needsMe(s, a))
    // Planes this player has nothing to do with step back.
    el.classList.toggle('others', !gesture(s, a) && !needsMe(s, a))
    const bar = el.querySelector('b'),
      f = a.fuel / (a.tank ?? types[a.kind][2])
    bar.style.width = Math.min(1, f) * 100 + '%'
    bar.style.background = f < 0.25 ? '#ff5348' : f < 0.55 ? '#ffc22b' : '#61ed86'
    if (a.remaining) {
      bar.style.width = (1 - a.remaining / a.duration) * 100 + '%'
      bar.style.background = '#ffc22b'
    }
    const blind = blindTo(s, session.me)
    const unknown = flies && (blind === 'fuel' || (hasEvent(s, 'radar') && a.id !== session.selected))
    el.querySelector('span').hidden = unknown || (!a.remaining && !flies)
    const urgent = flies && a.fuel < 22 && !unknown
    // A plane on the ground is on a clock too, once it matters.
    const overdue = blind !== 'clocks' && a.due < 15 && ['At gate', 'Taxiing'].includes(a.state) && !a.revolt
    el.classList.toggle('urgent', urgent || (overdue && a.due < 0))
    el.classList.toggle('hurry', overdue && a.due >= 0)
    const clock = !overdue
      ? ''
      : a.due >= 0
        ? ' · due ' + Math.ceil(a.due) + 's'
        : ' · ' + Math.ceil(a.due + patience(s)) + 's to ♥ loss'
    setText(
      el.querySelector('small'),
      (a.vip > 0 ? ' ★ ' + Math.ceil(a.vip) + 's' : '') +
        ' ' +
        (a.layover > 0 && !ready(a) ? '⏳ ' : '') +
        (urgent ? fuelLeft(s, a) : status(s, a)) +
        (a.state === 'At gate' && needsDeice(s, a) ? ' ❄' : '') +
        clock,
    )
    const label = el.firstChild
    el.size = [label.offsetWidth, label.offsetHeight]
  }
  updateTrucks(s)
}
export function placeTag(id, x, y, r) {
  const el = tags.get(id)
  if (!el) return
  el.style.transform = 'translate(' + x + 'px,' + y + 'px)'
  el.style.setProperty('--r', r + 'px')
  // Keep the label readable for flights circling at the border.
  const [width, height] = el.size,
    room = width / 2 + 8
  const shift =
    x < -r * 2 || x > innerWidth + r * 2 ? 0 : Math.max(room - x, Math.min(innerWidth - room - x, 0))
  const under = y > -r * 2 && y - 1.35 * r - height < 8
  el.style.setProperty('--shift', shift + 'px')
  el.style.setProperty('--drop', under ? height + 2.7 * r + 'px' : '0px')
  el.classList.toggle('under', under)
}

// Handles for trucks, once somebody has to drive them.
const art = { bags: '🧳', loader: '📦', fuel: '⛽', tug: '🚜', rescue: '🚒' }
const trucks = new Map()
function updateTrucks(s) {
  const byHand = manual(s, 'drive')
  for (const [id, el] of trucks)
    if (!byHand || !s.trucks.some((t) => t.id === id)) {
      el.remove()
      trucks.delete(id)
    }
  if (!byHand) return
  const { depot } = network(airfield(s))
  const danger = new Set(alarmed().flatMap((w) => w.ids))
  for (const t of s.trucks) {
    let el = trucks.get(t.id)
    if (!el) {
      el = document.createElement('button')
      el.className = 'truck'
      el.dataset.id = t.id
      el.innerHTML = art[t.kind] + '<small></small>'
      el.title = truckNames[t.kind] + ' truck'
      el.onclick = () => performance.now() - (el.dragEnd ?? 0) > 300 && select(t.id)
      el.onpointerdown = (e) => beginRoute(e, t.id)
      $('flights').append(el)
      trucks.set(t.id, el)
    }
    const needed = s.planes.some((p) => wants(s, p) && servicePool(p) === t.kind)
    const empty = loads[t.kind] && t.load < 1
    const filling = loads[t.kind] && t.load < loads[t.kind] && !t.track && dist(t.at, depot) < depotReach
    el.classList.toggle('selected', t.id === session.selected)
    el.classList.toggle('danger', danger.has(t.id))
    el.classList.toggle('empty', !!empty)
    el.classList.toggle('others', !gesture(s, t))
    el.classList.toggle('wanted', needed && !t.job && !t.track && !!gesture(s, t))
    setText(
      el.lastChild,
      t.stuck
        ? Math.ceil(t.stuck) + 's'
        : t.job
          ? 'busy'
          : t.stop
            ? 'stopped'
            : filling
              ? 'filling ' + Math.floor(t.load) + '/' + loads[t.kind]
              : loads[t.kind]
                ? empty
                  ? 'empty'
                  : Math.floor(t.load) + '/' + loads[t.kind]
                : '',
    )
  }
}
// Several trucks at one place stand side by side.
export function placeTrucks(s) {
  const taken = new Map()
  for (const t of s.trucks) {
    const el = trucks.get(t.id)
    if (!el) continue
    const { at } = truckAt(t),
      key = at.map((n) => Math.round(n * 2)).join()
    const n = taken.get(key) ?? 0
    taken.set(key, n + 1)
    const [x, y] = screen(...at, 0.4)
    el.style.transform = 'translate(' + (x - n * 34) + 'px,' + (y - 16) + 'px) translate(-50%,-50%)'
  }
}
