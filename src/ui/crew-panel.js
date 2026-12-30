import { changeRoom } from './connection.js'
import { $, escape } from './dom.js'
import { copyInvite } from './lobby.js'
import { closePanel, dialog, show } from './panels.js'
import { session } from './session.js'
import { roleOf } from '../game/roles.js'

export function crewPanel() {
  show(
    'crew',
    '<h2>Flight crew · ' +
      session.crew.length +
      '/5</h2><p>Invite friends using this room code or link. Whoever joins during a shift gets a job at the next one.</p><h3>' +
      session.code +
      '</h3><button id="copy">Copy invite link</button><p id="roster"></p><form><input maxlength="6" placeholder="Room code" aria-label="Room code" required pattern="[a-zA-Z0-9]{6}"><button>Join room</button></form>',
  )
  $('copy').onclick = (e) => copyInvite(e.target)
  dialog.querySelector('form').onsubmit = (e) => {
    e.preventDefault()
    const dest = e.target.querySelector('input').value.toUpperCase()
    if (dest === session.code) {
      closePanel()
      return
    }
    changeRoom(dest)
  }
  const leave = document.createElement('button')
  leave.textContent = 'Leave room'
  leave.id = 'new'
  dialog.append(leave)
  roster()
}
export function roster() {
  const out = $('roster')
  if (!out) return
  const html = session.crew
    .map((c) => {
      const role = roleOf(session.state, c.id)
      return (
        '<span class="p' +
        c.id +
        '">' +
        escape(c.name) +
        (c.id === session.me ? ' (you)' : '') +
        ' · ' +
        (role ? role.art + ' ' + role.name : 'Next shift') +
        '</span>'
      )
    })
    .join('')
  if (out.dataset.shown !== html) out.innerHTML = out.dataset.shown = html
}
