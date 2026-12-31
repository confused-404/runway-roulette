import { select, send } from './connection.js'
import { crewPanel } from './crew-panel.js'
import { $ } from './dom.js'
import { actions, needsMe } from './duties.js'
import { closePanel, dialog, openPanel, show } from './panels.js'
import { flight, session } from './session.js'

function dismiss(e) {
  e.preventDefault()
  const panel = openPanel()
  if (['help', 'crew'].includes(panel)) closePanel()
  else if (panel === 'paused') send('pause')
}
dialog.oncancel = dismiss
// Browsers let a repeated Escape close any dialog, unless the key itself is
// caught. A vote has to stay until the room closes it.
document.addEventListener('keydown', (e) => {
  if (e.key === 'Escape' && dialog.open) dismiss(e)
})
$('team').onclick = crewPanel
$('help').onclick = () =>
  show(
    'help',
    '<h2>How to play</h2><p>Bring planes down, get them to a gate, and send them off again. Nothing flies or taxis by itself, and nobody stops you from making a mistake.</p><p><b>In the air.</b> Drag a plane to draw its line. A line that ends on a runway lands it. Any other line ends in a circle on its last tile. New planes circle safely at the edge until you move them, but they burn fuel. <b>2</b> makes a plane circle where it is, or go around if it is landing.</p><p><b>On the ground.</b> A plane that has landed waits by the runway. Drag it along the taxiways to a gate, and later from the gate to a runway. A plane that leaves a gate backs out slowly and blocks the taxiway for a moment. <b>2</b> stops it anywhere and starts it again. <b>1</b> launches a plane that has reached its runway.</p><p><b>Crashes.</b> Planes that touch in the air or on a runway are gone, and that costs a life. A red ring shows where two planes will meet if nobody acts. A bump on the taxiways costs no life, but blocks the way for 10 seconds. Running out of fuel costs a life, and so does a plane that is 30 seconds late.</p><p><b>Sizes.</b> A plane only fits gates and runways with its letter or a bigger one: S, M, L. ❄ marks planes that must pass the de-icing pad on their way out. ⏳ marks planes that stay at their gate for longer.</p><p><b>Gates.</b> ⚡ gate jobs are quicker. ⛽ fuel takes 1s, but bags are slow. 🕒 planes may leave later. 🚌 bags are slow, but planes drive straight out.</p><p><b>Jobs.</b> With more players the work is split, and everybody gets a new job each shift. Planes with a yellow outline are waiting for you.</p><p><b>Keys.</b> ← → go through the planes that need you. <b>3</b> diverts an arrival, which uses up a diversion. Scroll to zoom, drag the ground to pan, Space pauses.</p><button id="ok">Got it</button><p><b>Cards.</b> Before each shift something gets worse for good, and from the second shift on a strange event comes too. Then the crew picks a building and a perk for the rest of the run. Taking a perk again makes it stronger. Point at the cards in the corner to read what you have.</p>',
  )
$('pause').onclick = () => send('pause')
const commands = ['clear', 'hold', 'divert']
commands.forEach((id, i) => {
  $(id).onclick = () => {
    const order = session.state && actions(session.state, flight())[i]
    if (order?.action && !order.off) send(order.action, session.selected, order.to)
  }
})
document.addEventListener('keydown', (e) => {
  if (!session.state || e.repeat || e.target.tagName === 'INPUT') return
  const panel = openPanel()
  if (e.code === 'Space' && (!panel || panel === 'paused')) {
    e.preventDefault()
    $('pause').click()
  } else if (
    !panel &&
    !e.altKey &&
    !e.ctrlKey &&
    !e.metaKey &&
    ['ArrowLeft', 'ArrowRight'].includes(e.key) &&
    session.state.planes.length
  ) {
    e.preventDefault()
    // Those that wait for this player come first.
    const s = session.state,
      wanted = s.planes.filter((p) => needsMe(s, p)),
      planes = wanted.length ? wanted : s.planes,
      index = planes.findIndex((p) => p.id === session.selected),
      way = e.key === 'ArrowRight' ? 1 : -1
    select(planes[(Math.max(index, way > 0 ? -1 : 0) + way + planes.length) % planes.length].id)
  } else if (!panel && commands[e.key - 1]) $(commands[e.key - 1]).click()
})
