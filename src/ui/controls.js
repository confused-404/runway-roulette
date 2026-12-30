import { airfield } from '../airport/airfield.js'
import { airborne, jobFor } from '../game/game.js'
import { compatibleRunways } from '../game/movement.js'
import { select, send } from './connection.js'
import { crewPanel } from './crew-panel.js'
import { $ } from './dom.js'
import { closePanel, dialog, openPanel, show } from './panels.js'
import { flight, session } from './session.js'

function cycleRunway() {
  const current = flight()
  if (!current || (!airborne(current) && current.state !== 'At gate')) return
  const strips = compatibleRunways(airfield(session.state), current)
  const next = strips[(strips.findIndex((r) => r.id === current.runway) + 1) % strips.length]
  if (next) send('runway', session.selected, next.id)
}
dialog.oncancel = (e) => {
  e.preventDefault()
  const panel = openPanel()
  if (['help', 'crew', 'ready'].includes(panel)) closePanel()
  else if (panel === 'paused') send('pause')
}
$('team').onclick = crewPanel
$('reset-taxi').onclick = () => send('resetTaxi')
$('help').onclick = () =>
  show(
    'help',
    '<h2>Welcome to the tower!</h2><p>Click a plane or its tag, or use ← and → to cycle flights. Scroll to zoom, drag to pan and double-click the map to reset your view. Drag a flight to sketch its approach or pick North or South to reset it. Use R to cycle compatible runways. Drag from a free gate toward the runway to plan the taxi in, then confirm with 1. Drag a parked flight along your preferred taxiways to a runway entry to plan its launch. X restores automatic taxiing. Only compatible free gates appear. Extra seconds reflect the entry direction and downtown detour. Click a free gate to land there. After two minutes, vote on the next shift.</p><p><b>1 · Land</b> at the first available gate. At the gate press 1 for Bags, Fuel, Tug, then Launch. Freighters load pallets instead of bags and use the D stands. With the winter station, jets stop on the pad for a bonus. Shared equipment can be busy. Keep a gate free.</p><p><b>2 · Hold</b> to circle higher and save fuel. On approach, use 2 to go around before touchdown. It frees the gate and uses fuel. The bar above each flight shows fuel remaining. Empty tanks cost a heart.</p><p><b>3 · Divert</b> to send a flight away for 50 points.</p><p>Open <b>Crew</b> to invite up to four friends or pass control of a flight. Space pauses the whole room.</p><button id="ok">Got it</button>',
  )
$('pause').onclick = () => {
  if (session.state?.phase === 'ready')
    show(
      'ready',
      '<h2>Ready for takeoff?</h2><p>The clock is stopped until the first command.</p><button id="ok">Back to tower</button>',
    )
  else send('pause')
}
const commands = ['clear', 'hold', 'divert']
for (const action of commands)
  $(action).onclick = () => {
    const p = flight()
    send(
      action === 'hold' && p?.state === 'Landing'
        ? 'wave'
        : action === 'clear' && p?.state === 'At gate' && jobFor(p)
          ? 'service'
          : action,
    )
  }
document.addEventListener('keydown', (e) => {
  if (!session.state || e.repeat || e.target.tagName === 'INPUT') return
  const panel = openPanel()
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
    session.state.planes.length
  ) {
    e.preventDefault()
    const planes = session.state.planes,
      index = planes.findIndex((p) => p.id === session.selected)
    select(planes[(index + (e.key === 'ArrowRight' ? 1 : -1) + planes.length) % planes.length].id)
  } else if (!panel && commands[e.key - 1]) $(commands[e.key - 1]).click()
})
