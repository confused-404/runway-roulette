import { changeRoom, send } from './connection.js'
import { $ } from './dom.js'
import { closePanel, dialog, show } from './panels.js'
import { session } from './session.js'

export function crewPanel() {
  show(
    'crew',
    '<h2>Flight crew · ' +
      session.crew.length +
      '/5</h2><p>Invite controllers using this room code or link.</p><h3>' +
      session.code +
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
    .map(
      (c) =>
        '<span>P' +
        c.id +
        (c.id === session.me ? ' (you)' : '') +
        ' · ' +
        (c.selected || 'Standby') +
        (c.id !== session.me && session.selected
          ? ' <button data-pass="' + c.id + '">Pass ' + session.selected + '</button>'
          : '') +
        '</span>',
    )
    .join('')
  if (out.innerHTML !== html) out.innerHTML = html
  out.onclick = (e) => {
    if (e.target.dataset.pass) {
      send('pass', session.selected, Number(e.target.dataset.pass))
      closePanel()
    }
  }
}
