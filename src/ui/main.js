import '@fontsource/lilita-one/latin-400.css'
import '@fontsource/nunito/latin-900.css'
import './style.css'
import {
  createIcons,
  Star,
  Timer,
  Heart,
  CircleHelp,
  Pause,
  UsersRound,
  Plus,
  Plane,
  PlaneLanding,
  RotateCw,
  CornerUpRight,
  Volume2,
  VolumeX,
  Fuel,
  PlaneTakeoff,
} from 'lucide'
import { render, ground, screen, cameraVersion } from '../render/scene.js'
import {
  types,
  busy,
  typeFor,
  jobFor,
  incoming,
  demand,
  ballot,
  closedApproach,
  maxShifts,
  airborne,
  canWaveOff,
  towerConflict,
} from '../game/game.js'
import { fix, detour, curve, simplify, sideFor, approachName } from '../game/flight.js'
import { airfield, stripBy, classes, aircraftSize, portalsFor } from '../airport/airfield.js'
import {
  compatibleRunways,
  chosenRunway,
  dispatchPlan,
  taxiIntent,
  runwayWindow,
  gateReason,
  treating,
  freeStands,
} from '../game/movement.js'
import { openWorkshop, workshopFrame, clearAddress } from './planner.js'
import { drawAtlas, legend, layers } from './atlas.js'
import { communityLabel, communityImpact } from '../game/community.js'
import { masterPlan } from '../airport/planning.js'
import { rush } from '../game/civic.js'
import { voteCard, recap } from './diagrams.js'
import { dist, coordinate } from '../geometry/geometry.js'
const icons = {
  Star,
  Timer,
  Heart,
  CircleHelp,
  Pause,
  UsersRound,
  Plus,
  Plane,
  PlaneLanding,
  RotateCw,
  CornerUpRight,
  Volume2,
  VolumeX,
  Fuel,
  PlaneTakeoff,
}
const $ = (id) => document.getElementById(id)
const icon = (n) => '<i data-lucide="' + n + '"></i>'
$('hearts').innerHTML = icon('heart').repeat(3)
$('sound').innerHTML = icon('volume-2')
createIcons({ icons })
let state,
  selected,
  me,
  crew = [],
  message = '',
  until = 0
const tags = new Map()
let code = location.hash.slice(1).toUpperCase()
const send = (action, id = selected, to) =>
  ws?.readyState === 1 && ws.send(JSON.stringify({ action, id, to }))
let ws,
  retries = 0,
  retryTimer,
  leaving = false
function resumeKey(room) {
  return 'runway-seat-' + room
}
function ticketFor(room) {
  try {
    return sessionStorage.getItem(resumeKey(room))
  } catch {
    return ''
  }
}
function leaveRoom() {
  leaving = true
  clearTimeout(retryTimer)
  try {
    sessionStorage.removeItem(resumeKey(code))
  } catch {}
  if (ws?.readyState === WebSocket.OPEN) ws.close(1000, 'leave')
  history.replaceState(null, '', location.pathname + location.search)
  location.reload()
}
function connect(room) {
  code = room
  const resume = /^[A-Z0-9]{6}$/.test(room) && ticketFor(room)
  const socket = (ws = new WebSocket(
    (location.protocol === 'https:' ? 'wss://' : 'ws://') +
      location.host +
      '/play?' +
      code +
      (resume ? '&resume=' + encodeURIComponent(resume) : ''),
  ))
  ws.onclose = (e) => {
    if (leaving || ws !== socket) return
    const retry = e.code < 4000 && /^[A-Z0-9]{6}$/.test(code) && retries < 6
    const reason =
      e.code === 4001
        ? 'Crew is full'
        : e.code === 4004
          ? 'Room not found'
          : e.code === 4000
            ? 'Invalid airport layout'
            : retry
              ? 'Reconnecting to the tower…'
              : 'Tower disconnected'
    show(
      'lost',
      '<h2>' +
        reason +
        '</h2>' +
        (retry ? '<p>Your seat is held for up to 45 seconds.</p>' : '<button id="retry">Reconnect</button>') +
        '<button id="new">Back to lobby</button>',
      false,
    )
    if (retry) retryTimer = setTimeout(() => connect(code), Math.min(6000, 800 * 2 ** retries++))
  }
  ws.onmessage = (e) => {
    const data = JSON.parse(e.data)
    if (data.pointers) {
      syncPointers(data.pointers)
      return
    }
    if (data.id) {
      me = data.id
      code = data.code
      retries = 0
      if (data.ticket)
        try {
          sessionStorage.setItem(resumeKey(code), data.ticket)
        } catch {}
      if (data.selected) selected = data.selected
      if (panel === 'lost') {
        last = ''
        closePanel()
        toast('Back in the tower')
      }
      clearAddress()
      history.replaceState(null, '', '#' + code)
      if (panel === 'lobby') closePanel()
      $('team').title = 'Room ' + code + ' · Invite friends'
    }
    if (data.focus) {
      selected = data.focus
      toast('Your flight • ' + selected)
    }
    if (data.error) toast(data.error)
    if (!data.game) return
    state = data.game
    crew = data.crew
    if (!state.planes.some((p) => p.id === selected)) {
      selected = state.planes[0]?.id
      if (selected) send('select')
    }
    for (const [id, el] of peers)
      if (!crew.some((c) => c.id === id)) {
        el.remove()
        peers.delete(id)
      }
    update()
  }
}
function toast(text) {
  message = text
  until = performance.now() + 2200
}
function update() {
  const s = state,
    p = s.planes.find((a) => a.id === selected)
  $('shift').textContent = 'Shift ' + s.shift + '/' + maxShifts(s)
  $('points').textContent = s.score
  $('time').textContent = new Date(Math.ceil(s.time) * 1000).toISOString().slice(14, 19)
  Array.from($('hearts').children).forEach((el, i) => (el.style.opacity = i < s.lives ? 1 : 0.2))
  $('count').textContent = crew.length + '/5'
  $('name').textContent = p?.id || 'Tower'
  $('type').textContent = p ? typeFor(p) + ' · ' + p.state : 'Standing by'
  if (p?.state === 'At gate')
    $('type').textContent = 'Gate ' + p.gate + ' · ' + (p.short ? 'Inner junction' : 'Full length')
  if (p && treating(p)) $('type').textContent = 'De-icing · ' + Math.ceil(treating(p)) + 's'
  $('portrait').style.background = p ? types[p.kind][1] : ''
  const active = p && ['Inbound', 'Holding'].includes(p.state),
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
  for (const [id, el] of tags)
    if (!s.planes.some((a) => a.id === id)) {
      el.remove()
      tags.delete(id)
    }
  for (const a of s.planes) {
    let el = tags.get(a.id)
    if (!el) {
      el = document.createElement('button')
      el.className = 'tag'
      el.innerHTML = '<div><em></em>' + a.id + '<small></small><span><b></b></span></div>'
      el.style.setProperty('--color', types[a.kind][1])
      el.onclick = () => select(a.id)
      el.onpointerdown = (e) => beginRoute(e, a.id)
      $('flights').append(el)
      tags.set(a.id, el)
    }
    el.classList.toggle('selected', a.id === selected)
    el.classList.toggle('parked', a.state === 'At gate')
    const bar = el.querySelector('b'),
      f = a.fuel / types[a.kind][2]
    bar.style.width = f * 100 + '%'
    bar.style.background = f < 0.25 ? '#ff5348' : f < 0.55 ? '#ffc22b' : '#61ed86'
    if (a.remaining) {
      bar.style.width = (1 - a.remaining / a.duration) * 100 + '%'
      bar.style.background = '#ffc22b'
    }
    el.querySelector('span').hidden = !a.remaining && !['Inbound', 'Holding'].includes(a.state)
    const urgent = airborne(a) && a.fuel < 27
    el.classList.toggle('urgent', urgent)
    const status = urgent
      ? Math.ceil(a.fuel / (a.state === 'Holding' ? 0.74 : 1)) + 's fuel'
      : treating(a)
        ? 'De-ice'
        : a.state === 'At gate'
          ? jobFor(a) || 'Ready'
          : a.state
    el.querySelector('small').textContent =
      (a.owner ? ' P' + a.owner : '') + (status === 'Inbound' ? '' : ' ' + status)
  }
  updateMap(s, p, active)
  modalUpdate()
}
const pins = [],
  peers = new Map()
function pin(kind, label, click) {
  const el = document.createElement('button')
  el.className = 'pin ' + kind
  el.textContent = label
  el.onclick = click
  document.body.append(el)
  pins.push(el)
  return el
}
const routes = [-1, 1].map((side) => pin('route', '', () => send('route', selected, side)))
const stands = new Map()
const choices = document.createElement('section')
choices.id = 'strips'
document.body.append(choices)
let activeLayout
function updateMap(s, p, active) {
  const plan = airfield(s)
  if (plan.key !== activeLayout) {
    activeLayout = plan.key
    for (const el of stands.values()) {
      pins.splice(pins.indexOf(el), 1)
      el.remove()
    }
    stands.clear()
    for (const g of plan.stands) {
      const el = pin('stand', 'Gate ' + g.id, (e) => {
        if (e.detail && el.dragEnd && performance.now() - el.dragEnd < 300) {
          el.dragEnd = 0
          return
        }
        send('clear', selected, g.id)
      })
      el.onpointerdown = (e) => beginRoute(e, selected, g.id)
      el.onpointerenter = () => {
        hoverGate = g.id
      }
      el.onpointerleave = () => {
        if (hoverGate === g.id) hoverGate = null
      }
      el.title = classes[g.size] + ' stand · ' + g.terminal + ' · ' + g.role
      el.world = [...g.at, 0.4]
      el.dataset.size = g.size
      stands.set(g.id, el)
    }
    choices.innerHTML =
      '<label>Runway <kbd>R</kbd><small id="queue"></small></label>' +
      plan.runways
        .map(
          (r) =>
            '<button data-rwy="' + r.id + '">' + r.label + '<small>' + classes[r.size] + '</small></button>',
        )
        .join('')
    choices
      .querySelectorAll('button')
      .forEach((b) => (b.onclick = () => send('runway', selected, b.dataset.rwy)))
  }
  choices.hidden = (plan.runways.length < 2 && plan.runways[0].label === '09' && !rush(s)) || !p
  if (!choices.hidden) {
    const next = incoming(s)
    const event = rush(s)
    $('queue').classList.toggle('rush', !!event)
    $('queue').textContent = event
      ? (event.state === 'on' ? 'Convention rush · ' : 'Rush in ') + event.seconds + 's'
      : s.next > s.time
        ? 'Shift ending'
        : demand(s).blocked || typeFor(next) + ' · ' + Math.ceil(s.next) + 's'
    $('queue').title = 'Next arrival · ' + next.id
  }
  for (const el of choices.querySelectorAll('button')) {
    const r = stripBy(plan, el.dataset.rwy)
    el.disabled = !(active || p?.state === 'At gate') || r.size < aircraftSize(p.kind)
    el.classList.toggle('chosen', p?.runway === r.id)
    const used = s.planes.find((a) => a.runway === r.id && ['Landing', 'Departing'].includes(a.state))
    const blocked = s.planes.find(
      (a) => r.conflicts.includes(a.runway) && ['Landing', 'Departing'].includes(a.state),
    )
    const noise = !el.disabled
      ? communityLabel(s, communityImpact(s, p.kind, r.id, p.state === 'At gate'))
      : ''
    const slot = used && runwayWindow(used)
    const booking = slot && (slot.start > 0 ? 'Due ' + Math.ceil(slot.start) + 's' : used.id)
    const info =
      booking ||
      (blocked
        ? 'Crossing'
        : s.wakes[r.id] > 0
          ? 'Wake ' + Math.ceil(s.wakes[r.id])
          : noise || classes[r.size])
    el.querySelector('small').textContent = info
    el.classList.toggle('locked', !!(used || blocked || s.wakes[r.id] || noise.startsWith('−')))
    el.title =
      'Up to ' +
      classes[r.size] +
      ' · ' +
      r.length.toFixed(1) +
      ' map units' +
      (used ? ' · ' + used.id + ' until ' + Math.ceil(slot.end) + 's' : '')
  }
  routes.forEach((el, i) => {
    el.hidden = !active
    if (!active) return
    const side = i ? 1 : -1
    const [x, y, z] = fix(s.seed, side, p.field)
    el.world = [x, z, y]
    el.disabled = closedApproach(s, p, side)
    const title = approachName(p.field, side)
    el.textContent = title + (el.disabled ? ' ×' : detour(p, side) ? ' +' + detour(p, side) + 's' : '')
    el.classList.toggle('chosen', !p.path && p.route === side)
  })
  for (const g of plan.stands) {
    const el = stands.get(g.id)
    el.hidden = !active || !!gateReason(s, p, g)
    el.classList.toggle('planned', p?.taxi?.gate === g.id)
  }
}
function cycleRunway() {
  const current = state.planes.find((p) => p.id === selected)
  if (!current || (!airborne(current) && current.state !== 'At gate')) return
  const strips = compatibleRunways(airfield(state), current)
  const next = strips[(strips.findIndex((r) => r.id === current.runway) + 1) % strips.length]
  if (next) send('runway', selected, next.id)
}
const sketch = document.createElementNS('http://www.w3.org/2000/svg', 'svg')
sketch.id = 'sketch'
document.body.append(sketch)
sketch.innerHTML = '<path class="outline"/><path class="line"/><path class="flow"/>'
$('flights').before(sketch)
function showRoute(d = '') {
  if (sketch.firstChild.getAttribute('d') === d) return
  for (const path of sketch.children) path.setAttribute('d', d)
}
const project = (v) =>
  screen(v.x, v.z, v.y)
    .map((n) => n.toFixed(1))
    .join(' ')
function showFlight(p) {
  const course = curve(p)
  const blocked = !!(p.path && airborne(p) && towerConflict(state, p, course))
  sketch.classList.toggle('blocked', blocked)
  const segments = course.curves
  let d = 'M' + project(segments[0].v0)
  for (const { v1, v2, v3 } of segments) d += ' C' + [v1, v2, v3].map(project).join(' ')
  showRoute(d)
}
const groundTrace = document.createElementNS('http://www.w3.org/2000/svg', 'svg')
groundTrace.id = 'ground-trace'
groundTrace.innerHTML =
  '<defs><mask id="plane-mask" maskUnits="userSpaceOnUse" x="0" y="0" width="100%" height="100%"><rect width="100%" height="100%" fill="white"/><circle id="plane-cut" fill="black"/></mask></defs><g mask="url(#plane-mask)"><path class="outline"/><path class="line"/><path class="flow"/></g><g/>'
const cut = groundTrace.querySelector('#plane-cut')
sketch.before(groundTrace)
let hoverGate = null,
  taxiKey = '',
  drawing = false
function clearTrace() {
  if (!taxiKey) return
  taxiKey = ''
  groundTrace.hidden = true
  groundTrace.style.display = 'none'
  $('taxi-eta').hidden = true
}
function showTaxi(p, intent, arrival = false, gate = p.gate, sketching = false) {
  const frozen = ['Landing', 'Taxiing', 'Departing'].includes(p.state)
  const key = JSON.stringify([
    activeLayout,
    p.id,
    p.runway,
    p.state,
    p.short,
    gate,
    intent,
    sketching,
    cameraVersion(),
  ])
  if (key === taxiKey) return
  const path = frozen
    ? { points: p.track, taxiTime: p.travel, dwell: p.wait }
    : dispatchPlan(state, p, arrival, gate, p.short, [], intent)
  if (!path?.points?.length) {
    clearTrace()
    return
  }
  taxiKey = key
  const d =
    'M' +
    path.points
      .map(([x, z]) =>
        screen(x, z, 0.2)
          .map((v) => v.toFixed(1))
          .join(' '),
      )
      .join(' L')
  for (const el of groundTrace.querySelectorAll('path')) el.setAttribute('d', d)
  groundTrace.style.display = ''
  groundTrace.hidden = false
  const r = chosenRunway(airfield(state), p)
  const portals = portalsFor(r, aircraftSize(p.kind), arrival)
  groundTrace.lastChild.innerHTML = sketching
    ? portals
        .map((at) => {
          const [x, y] = screen(...at, 0.3)
          return (
            '<circle cx="' +
            x +
            '" cy="' +
            y +
            '" r="6" fill="' +
            (dist(at, path.portal) < 0.001 ? '#fff3ca' : '#152e42') +
            '" stroke="#ffd66d" stroke-width="2"/>'
          )
        })
        .join('')
    : ''
  const eta = $('taxi-eta')
  eta.hidden = frozen
  if (!frozen) {
    const label = arrival ? 'Gate ' + gate : path.fast ? 'Inner junction' : 'Full length'
    eta.textContent =
      label +
      ' · ' +
      (path.taxiTime + path.dwell).toFixed(1) +
      's taxi' +
      (path.dwell ? ' incl. de-ice' : '') +
      (sketching ? ' · Release to plan' : '')
  }
}
function beginRoute(e, id, gate = null) {
  const p = state.planes.find((a) => a.id === id)
  if (!p || e.button !== 0 || !['At gate', 'Inbound', 'Holding'].includes(p.state)) return
  const el = e.currentTarget,
    points = [[e.clientX, e.clientY]]
  let plan
  el.setPointerCapture(e.pointerId)
  el.onpointermove = (ev) => {
    const last = points.at(-1)
    if (Math.hypot(ev.clientX - last[0], ev.clientY - last[1]) < (drawing ? 3 : 7)) return
    drawing = true
    points.push([ev.clientX, ev.clientY])
    const current = state.planes.find((a) => a.id === id)
    if (!current) return
    if (p.state === 'At gate' || gate) {
      const stroke = simplify(points, 5).map((a) => {
        const [x, z] = ground(...a)
        return coordinate([Math.max(-38, Math.min(38, x)), Math.max(-23, Math.min(23, z))])
      })
      plan = taxiIntent(airfield(state), current, !!gate, gate || p.gate, stroke)
      showTaxi(current, plan, !!gate, gate || p.gate, true)
      if (!gate) showRoute()
    } else {
      plan = simplify(points, 15).map((a) => {
        const [x, z] = ground(...a)
        return [Math.max(-34, Math.min(34, x)), Math.max(-19, Math.min(19, z + 1.08))]
      })
      showFlight({ ...current, path: plan, route: sideFor(current, plan.at(-1)) })
    }
  }
  el.onpointercancel = () => {
    plan = undefined
  }
  el.onlostpointercapture = () => {
    el.onpointermove = null
    el.onlostpointercapture = null
    drawing = false
    if (plan === undefined || panel) return
    if (gate) {
      el.dragEnd = performance.now()
      hoverGate = null
    }
    select(id)
    send(gate || p.state === 'At gate' ? 'taxi' : 'draw', id, plan)
  }
}
function syncPointers(list) {
  for (const [id, x, z, flight] of list) {
    if (id === me) continue
    let el = peers.get(id)
    if (!el) {
      el = document.createElement('aside')
      el.className = 'peer'
      el.style.setProperty('--peer', ['', '#ffc44c', '#43edd3', '#ff92ae', '#aab6ff', '#c2f269'][id])
      document.body.append(el)
      peers.set(id, el)
    }
    el.world = [x, z]
    el.textContent = 'P' + id + (flight ? ' · ' + flight : '')
  }
}
let mouse, lastCursor
window.addEventListener('pointermove', (e) => {
  mouse = [e.clientX, e.clientY]
})
setInterval(() => {
  if (!mouse || !state || panel) return
  const coords = ground(...mouse)
  const key = coords.join(',')
  if (key !== lastCursor) {
    send('cursor', null, coords)
    lastCursor = key
  }
}, 80)
function placeOverlay(el) {
  if (el.hidden) return
  const [x, y] = screen(...el.world)
  el.style.transform = 'translate(' + x + 'px,' + y + 'px)'
}
function select(id) {
  selected = id
  send('select')
  update()
}
const inspect = $('inspect'),
  keyPanel = $('live-key')
let activeLayer = '',
  keyStamp = ''
inspect.onclick = () => {
  activeLayer = activeLayer === 'land' ? 'air' : activeLayer ? '' : 'land'
  inspect.setAttribute('aria-pressed', String(!!activeLayer))
  inspect.textContent = activeLayer
    ? layers[activeLayer] + (activeLayer === 'land' ? ' · Next' : ' · Close')
    : 'City map'
  keyStamp = ''
}
function frame(t) {
  if (workshopFrame(t / 1000)) {
    requestAnimationFrame(frame)
    return
  }

  if (!state) render([], null, t / 1000, () => {})
  if (state) {
    const s = state
    drawAtlas(s, activeLayer, null, true)
    if (keyStamp !== activeLayer + '|' + activeLayout) {
      keyStamp = activeLayer + '|' + activeLayout
      keyPanel.hidden = !activeLayer
      if (activeLayer) keyPanel.innerHTML = legend(masterPlan(s), activeLayer)
    }
    const focus = s.planes.find((a) => a.id === selected)
    const wake = s.wakes[focus?.runway]
    const noGate = airborne(focus) && !freeStands(s, focus).length
    $('toast').textContent =
      t < until
        ? message
        : s.ttl > 0
          ? s.notice
          : wake > 0
            ? 'Wake turbulence • ' + Math.ceil(wake) + 's'
            : noGate
              ? 'No free compatible stand · Launch a departure'
              : s.phase === 'ready'
                ? 'Drag a flight to draw or pick an approach · Click a gate to land'
                : s.time <= 15 && s.shift < maxShifts(s)
                  ? 'Board in ' + Math.ceil(s.time) + 's'
                  : busy(s) && airfield(s).runways.length === 1
                    ? 'Runway busy • ' + busy(s).id
                    : ''
    render(
      s.planes,
      selected,
      t / 1000,
      (p, x, y, r) => {
        const el = tags.get(p.id)
        if (p.id === selected) {
          cut.setAttribute('cx', x)
          cut.setAttribute('cy', y)
          cut.setAttribute('r', airborne(p) ? 0 : r * 0.95)
        }
        el.style.transform = 'translate(' + x + 'px,' + y + 'px)'
        el.style.setProperty('--r', r + 'px')
      },
      s,
    )
    if (!drawing) {
      const plane = s.planes.find((p) => p.id === selected)
      if (plane && ['Inbound', 'Holding', 'Landing', 'Going around'].includes(plane.state)) showFlight(plane)
      else showRoute()
      if (plane?.state === 'At gate') showTaxi(plane, plane.taxi)
      else if (airborne(plane) && (hoverGate || plane.taxi)) {
        const gate = hoverGate || plane.taxi.gate
        if (!stands.get(gate)?.hidden) showTaxi(plane, plane.taxi, true, gate)
        else clearTrace()
      } else if (plane?.track) showTaxi(plane, null)
      else clearTrace()
    }
    pins.forEach(placeOverlay)
    peers.forEach(placeOverlay)
  }
  requestAnimationFrame(frame)
}
requestAnimationFrame(frame)

const dialog = document.querySelector('dialog')
let panel = '',
  last = '',
  audio,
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
function show(name, html, closable = true) {
  panel = name
  dialog.innerHTML = (closable ? '<button id="close" aria-label="Close">×</button>' : '') + html
  if (!dialog.open) dialog.showModal()
  if (closable) $('close').onclick = closePanel
}
function closePanel() {
  panel = ''
  dialog.close()
}
dialog.oncancel = (e) => {
  e.preventDefault()
  if (['help', 'crew', 'ready'].includes(panel)) closePanel()
  else if (panel === 'paused') send('pause')
}
function crewPanel() {
  show(
    'crew',
    '<h2>Flight crew · ' +
      crew.length +
      '/5</h2><p>Invite controllers using this room code or link.</p><h3>' +
      code +
      '</h3><button id="copy">Copy invite link</button><p id="roster"></p><form><input maxlength="6" placeholder="Room code" aria-label="Room code" required pattern="[a-zA-Z0-9]{6}"><button>Join room</button></form>',
  )
  $('copy').onclick = async () => {
    try {
      await navigator.clipboard.writeText(location.href)
      $('copy').textContent = 'Link copied!'
    } catch {
      const link = document.createElement('input')
      link.readOnly = true
      link.value = location.href
      $('copy').replaceWith(link)
      link.select()
    }
  }
  dialog.querySelector('form').onsubmit = (e) => {
    e.preventDefault()
    const dest = e.target.querySelector('input').value.toUpperCase()
    if (dest === code) {
      closePanel()
      return
    }
    leaving = true
    try {
      sessionStorage.removeItem(resumeKey(code))
    } catch {}
    ws.close(1000, 'leave')
    location.hash = dest
    location.reload()
  }
  const leave = document.createElement('button')
  leave.textContent = 'Leave room'
  leave.id = 'new'
  dialog.append(leave)
  roster()
}
function roster() {
  const out = $('roster')
  if (!out) return
  const html = crew
    .map(
      (c) =>
        '<span>P' +
        c.id +
        (c.id === me ? ' (you)' : '') +
        ' · ' +
        (c.selected || 'Standby') +
        (c.id !== me && selected ? ' <button data-pass="' + c.id + '">Pass ' + selected + '</button>' : '') +
        '</span>',
    )
    .join('')
  if (out.innerHTML !== html) out.innerHTML = html
  out.onclick = (e) => {
    if (e.target.dataset.pass) {
      send('pass', selected, Number(e.target.dataset.pass))
      closePanel()
    }
  }
}
function modalUpdate() {
  const { phase, score, lives } = state
  if (panel === 'crew') roster()
  if (phase !== last) {
    last = phase
    if (phase === 'paused') {
      show(
        phase,
        '<h2>Shift paused</h2><p>The whole crew is on break.</p><button id="resume">Resume</button>',
        false,
      )
      $('resume').onclick = () => send('pause')
    } else if (phase === 'vote') {
      const offers = ballot(state)
      show(
        phase,
        '<h2>Shift ' +
          state.shift +
          ' complete · ' +
          score +
          ' pts</h2><p>Gold marks new construction. Leftmost wins a tie.</p><div class="offers" style="grid-template-columns:repeat(' +
          offers.length +
          ',1fr)">' +
          offers.map((id) => voteCard(state, id)).join('') +
          '</div><strong id="votes"></strong>',
        false,
      )
      for (const d of offers) $(d).onclick = () => send('vote', selected, d)
    } else if (phase === 'over') {
      show(
        phase,
        '<h2>' +
          (lives > 0 ? 'Shift complete!' : 'Tower grounded!') +
          '</h2><h3>' +
          score +
          ' points</h3>' +
          recap(state) +
          '<button id="reset">New run</button>',
        false,
      )
      $('reset').onclick = () => send('reset')
    } else if (['vote', 'paused', 'over', 'ready'].includes(panel)) closePanel()
  }
  if (phase === 'vote')
    for (const id of ballot(state))
      $(id).setAttribute('aria-pressed', String(crew.find((c) => c.id === me)?.vote === id))
  if (phase === 'vote')
    $('votes').textContent =
      Math.ceil(state.voteTime) +
      's · ' +
      crew.map((c) => 'P' + c.id + ' · ' + (c.vote || 'deciding')).join('   ')
}
$('team').onclick = crewPanel
$('reset-taxi').onclick = () => send('resetTaxi')
$('help').onclick = () =>
  show(
    'help',
    '<h2>Welcome to the tower!</h2><p>Click a plane or its tag, or use ← and → to cycle flights. Scroll to zoom, drag to pan and double-click the map to reset your view. Drag a flight to sketch its approach or pick North or South to reset it. Use R to cycle compatible runways. Drag from a free gate toward the runway to plan the taxi in, then confirm with 1. Drag a parked flight along your preferred taxiways to a runway entry to plan its launch. X restores automatic taxiing. Only compatible free gates appear. Extra seconds reflect the entry direction and downtown detour. Click a free gate to land there. After two minutes, vote on the next shift.</p><p><b>1 · Land</b> at the first available gate. At the gate press 1 for Bags, Fuel, Tug, then Launch. Freighters load pallets instead of bags and use the D stands. With the winter station, jets stop on the pad for a bonus. Shared equipment can be busy. Keep a gate free.</p><p><b>2 · Hold</b> to circle higher and save fuel. On approach, use 2 to go around before touchdown. It frees the gate and uses fuel. The bar above each flight shows fuel remaining. Empty tanks cost a heart.</p><p><b>3 · Divert</b> to send a flight away for 50 points.</p><p>Open <b>Crew</b> to invite up to four friends or pass control of a flight. Space pauses the whole room.</p><button id="ok">Got it</button>',
  )
dialog.addEventListener('click', (e) => {
  if (e.target.id === 'ok') closePanel()
})
$('pause').onclick = () => {
  if (state?.phase === 'ready')
    show(
      'ready',
      '<h2>Ready for takeoff?</h2><p>The clock is stopped until the first command.</p><button id="ok">Back to tower</button>',
    )
  else send('pause')
}
$('sound').onclick = () => {
  muted = !muted
  $('sound').innerHTML = icon(muted ? 'volume-x' : 'volume-2')
  createIcons({ icons })
}
document.addEventListener('click', (e) => {
  if (e.target.closest('button')) beep()
})
const commands = ['clear', 'hold', 'divert']
for (const action of commands)
  $(action).onclick = () => {
    const p = state?.planes.find((a) => a.id === selected)
    send(
      action === 'hold' && p?.state === 'Landing'
        ? 'wave'
        : action === 'clear' && p?.state === 'At gate' && jobFor(p)
          ? 'service'
          : action,
    )
  }
document.addEventListener('keydown', (e) => {
  if (!state || e.repeat || e.target.tagName === 'INPUT') return
  if (e.code === 'KeyX' && !panel && !e.metaKey && !e.ctrlKey && !e.altKey) {
    send('resetTaxi')
    return
  }
  if (e.code === 'KeyR' && !panel && !e.metaKey && !e.ctrlKey && !e.altKey) {
    cycleRunway()
    return
  }
  if (e.code === 'Space' && (!panel || panel === 'paused' || panel === 'ready')) {
    e.preventDefault()
    if (panel === 'ready') closePanel()
    else $('pause').click()
  } else if (
    !panel &&
    !e.altKey &&
    !e.ctrlKey &&
    !e.metaKey &&
    ['ArrowLeft', 'ArrowRight'].includes(e.key) &&
    state.planes.length
  ) {
    e.preventDefault()
    const planes = state.planes,
      index = planes.findIndex((p) => p.id === selected)
    select(planes[(index + (e.key === 'ArrowRight' ? 1 : -1) + planes.length) % planes.length].id)
  } else if (!panel && commands[e.key - 1]) $(commands[e.key - 1]).click()
})
function workshop() {
  closePanel()
  openWorkshop(lobby, connect)
}
function lobby() {
  show(
    'lobby',
    '<h2>Runway Roulette</h2><p>1–5 controllers · Two 2-minute shifts</p><button id="create">Create room</button><button id="workshop-button">Airport workshop</button><p>Plan a custom layout or invite friends from Crew.</p><form><input aria-label="Room code" placeholder="Room code" maxlength="6" pattern="[a-zA-Z0-9]{6}" required><button>Join room</button></form>',
    false,
  )
  const enter = (room) => {
    dialog.querySelectorAll('button').forEach((b) => (b.disabled = true))
    connect(room)
  }
  $('create').onclick = () => enter('new')
  $('workshop-button').onclick = workshop
  dialog.querySelector('form').onsubmit = (e) => {
    e.preventDefault()
    enter(e.target.querySelector('input').value.toUpperCase())
  }
}
if (/^[A-Z0-9]{6}$/.test(code)) connect(code)
else if (new URLSearchParams(location.search).has('planner')) workshop()
else lobby()
dialog.addEventListener('click', (e) => {
  if (e.target.id === 'new') leaveRoom()
  if (e.target.id === 'retry') {
    clearTimeout(retryTimer)
    location.reload()
  }
})
