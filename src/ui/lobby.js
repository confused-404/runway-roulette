import { connect, leaveRoom, retryNow } from './connection.js'
import { $ } from './dom.js'
import { closePanel, dialog, show } from './panels.js'
import { openWorkshop } from './planner.js'

export function workshop() {
  closePanel()
  openWorkshop(lobby, connect)
}
export function lobby() {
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
export const lost = (reason, retry) =>
  show(
    'lost',
    '<h2>' +
      reason +
      '</h2>' +
      (retry ? '<p>Your seat is held for up to 45 seconds.</p>' : '<button id="retry">Reconnect</button>') +
      '<button id="new">Back to lobby</button>',
    false,
  )
dialog.addEventListener('click', (e) => {
  if (e.target.id === 'new') leaveRoom()
  if (e.target.id === 'retry') retryNow()
})
