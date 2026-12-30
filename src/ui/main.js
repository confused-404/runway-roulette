import '@fontsource/lilita-one/latin-400.css'
import '@fontsource/nunito/latin-900.css'
import './style.css'
import { airfield } from '../airport/airfield.js'
import { airborne, busy, maxShifts } from '../game/game.js'
import { freeStands } from '../game/movement.js'
import { render } from '../render/scene.js'
import { workshopFrame } from './planner.js'
import { connect, listen } from './connection.js'
import { $ } from './dom.js'
import { updateHud } from './hud.js'
import { gateShown, placePins, updatePins } from './map-pins.js'
import { maskPlane, updateRoutes } from './routes.js'
import { placeTag, updateTags } from './tags.js'
import { dropPointers, placePointers, syncPointers } from './pointers.js'
import { updateLayers } from './layers.js'
import { closePanel, openPanel } from './panels.js'
import { resetPhase, updatePhase } from './phase-panels.js'
import { lobby, lost, workshop } from './lobby.js'
import { currentToast, flight, session, toast } from './session.js'
import './controls.js'
import './sound.js'

listen({
  pointers: syncPointers,
  lost,
  rejoined() {
    if (openPanel() !== 'lost') return
    resetPhase()
    closePanel()
    toast('Back in the tower')
  },
  entered() {
    if (openPanel() === 'lobby') closePanel()
    $('team').title = 'Room ' + session.code + ' · Invite friends'
  },
  game() {
    const s = session.state,
      p = flight()
    dropPointers()
    updateHud(s, p)
    updateTags(s)
    updatePins(s, p)
    updatePhase()
  },
})

// The most useful thing to say right now, if anything.
function hint(s, p, now) {
  const said = currentToast(now)
  if (said) return said
  if (s.ttl > 0) return s.notice
  const wake = s.wakes[p?.runway]
  if (wake > 0) return 'Wake turbulence • ' + Math.ceil(wake) + 's'
  if (airborne(p) && !freeStands(s, p).length) return 'No free compatible stand · Launch a departure'
  if (s.phase === 'ready') return 'Drag a flight to draw or pick an approach · Click a gate to land'
  if (s.time <= 15 && s.shift < maxShifts(s)) return 'Board in ' + Math.ceil(s.time) + 's'
  if (busy(s) && airfield(s).runways.length === 1) return 'Runway busy • ' + busy(s).id
  return ''
}
function frame(t) {
  requestAnimationFrame(frame)
  if (workshopFrame(t / 1000)) return
  const s = session.state
  if (!s) {
    render([], null, t / 1000, () => {})
    return
  }
  updateLayers(s)
  $('toast').textContent = hint(s, flight(), t)
  render(
    s.planes,
    session.selected,
    t / 1000,
    (p, x, y, r) => {
      if (p.id === session.selected) maskPlane(p, x, y, r)
      placeTag(p.id, x, y, r)
    },
    s,
  )
  updateRoutes(flight(), gateShown)
  placePins()
  placePointers()
}
requestAnimationFrame(frame)

if (/^[A-Z0-9]{6}$/.test(session.code)) connect(session.code)
else if (new URLSearchParams(location.search).has('planner')) workshop()
else lobby()
