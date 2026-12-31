import '@fontsource/lilita-one/latin-400.css'
import '@fontsource/nunito/latin-900.css'
import './style.css'
import { maxShifts } from '../game/game.js'
import { render } from '../render/scene.js'
import { workshopFrame } from './planner.js'
import { connect, listen } from './connection.js'
import { $ } from './dom.js'
import { updateHud } from './hud.js'
import { updateTells } from './tells.js'
import { updateMods } from './mod-badges.js'
import { placePins, updatePins } from './map-pins.js'
import { needsMe } from './duties.js'
import { alarmed, placeLines, updateLines } from './lines.js'
import { placeEdges } from './edge-arrows.js'
import { placeSky, updateSky } from './sky.js'
import { hear } from './sound.js'
import { placeTag, placeTrucks, updateTags } from './tags.js'
import { dropPointers, placePointers, syncPointers } from './pointers.js'
import { updateLayers } from './layers.js'
import { closePanel, openPanel } from './panels.js'
import { resetPhase, updatePhase } from './phase-panels.js'
import { lobby, lost, workshop } from './lobby.js'
import { currentToast, flight, session, toast } from './session.js'
import './controls.js'

let heard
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
    hear(heard, s)
    heard = s
    dropPointers()
    // One part that fails must not keep the others from following the room.
    for (const update of [
      () => updateSky(s, session.selected),
      () => updateLines(s),
      () => updateHud(s, p),
      () => updateMods(s),
      () => updateTags(s),
      () => updatePins(s, p),
      updatePhase,
      () => updateTells(s),
    ])
      try {
        update()
      } catch (e) {
        reportError(e)
      }
  },
})

// The most useful thing to say right now, if anything.
function hint(s, p, now) {
  if (session.advice) return session.advice
  const said = currentToast(now)
  if (said) return said
  const [alarm] = alarmed()
  if (alarm && alarm.ids.includes(p?.id)) return alarm.ids.join(' and ') + ' are about to touch'
  if (s.ttl > 0) return s.notice
  if (s.shift === 1 && p && !p.out && needsMe(s, p)) return 'Drag from ' + p.id + ' to draw its line'
  if (s.time <= 10 && s.shift < maxShifts(s)) return 'Shift ends in ' + Math.ceil(s.time) + 's'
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
  render(s.planes, session.selected, t / 1000, (p, x, y, r) => placeTag(p.id, x, y, r), s)
  placePins()
  placeSky()
  placeEdges(s)
  placeLines()
  placeTrucks(s)
  placePointers()
}
requestAnimationFrame(frame)

if (/^[A-Z0-9]{6}$/.test(session.code)) connect(session.code)
else if (new URLSearchParams(location.search).has('planner')) workshop()
else lobby()
