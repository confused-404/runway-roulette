import { connect, leaveRoom, retryNow, send } from './connection.js'
import { $, escape } from './dom.js'
import { closePanel, dialog, show } from './panels.js'
import { openWorkshop } from './planner.js'
import { myName, rememberName, session } from './session.js'
import { lineup, roles } from '../game/roles.js'

// Before a game: the front page, and the room where the crew gathers.
export function workshop() {
  closePanel()
  openWorkshop(lobby, connect)
}
function record() {
  try {
    const { shift, planes } = JSON.parse(localStorage.getItem('runway-best') ?? '{}')
    return shift
      ? '<p>Best so far · Shift ' + shift + (planes ? ' · ' + planes + ' planes' : '') + '</p>'
      : ''
  } catch {
    return ''
  }
}
const nameField = () =>
  '<input id="my-name" aria-label="Your name" placeholder="Your name" maxlength="14" autocomplete="off" value="' +
  escape(myName()) +
  '">'
export function lobby() {
  show(
    'lobby',
    '<h2>Runway Roulette</h2><p>1–5 players · Keep three lives for as many shifts as you can</p>' +
      record() +
      nameField() +
      '<button id="create">Create room</button><button id="workshop-button">Airport workshop</button><p>Plan a custom layout, or join friends with their room code.</p><form><input aria-label="Room code" placeholder="Room code" maxlength="6" pattern="[a-zA-Z0-9]{6}" required><button>Join room</button></form>',
    false,
  )
  const enter = (room) => {
    dialog.querySelectorAll('button').forEach((b) => (b.disabled = true))
    connect(room)
  }
  $('my-name').oninput = (e) => rememberName(e.target.value)
  $('create').onclick = () => enter('new')
  $('workshop-button').onclick = workshop
  dialog.querySelector('form').onsubmit = (e) => {
    e.preventDefault()
    enter(e.target.querySelector('input').value.toUpperCase())
  }
}
export async function copyInvite(button) {
  try {
    await navigator.clipboard.writeText(location.href)
    button.textContent = 'Link copied!'
  } catch {
    const link = document.createElement('input')
    link.readOnly = true
    link.value = location.href
    button.replaceWith(link)
    link.select()
  }
}
// The room before a run: names, who is ready, and what jobs there will be.
export function gather() {
  show(
    'gather',
    '<h2>Room ' +
      session.code +
      '</h2><p>Everybody gets a job at random, and a new one every shift.</p>' +
      nameField() +
      '<div id="seats"></div><p id="jobs"></p><button id="ready"></button><button id="invite">Copy invite link</button>',
    false,
  )
  $('my-name').oninput = (e) => {
    rememberName(e.target.value)
    send('name', null, e.target.value)
  }
  $('ready').onclick = () => send('ready')
  $('invite').onclick = (e) => copyInvite(e.target)
  updateGather()
}
export function updateGather() {
  const seats = Array.from({ length: 5 }, (_, i) => session.crew.find((c) => c.id === i + 1))
  const html = seats
    .map((c, i) =>
      c
        ? '<div class="seat p' +
          c.id +
          (c.ready ? ' ready' : '') +
          '"><b>' +
          escape(c.name) +
          (c.id === session.me ? ' (you)' : '') +
          '</b><small>' +
          (c.ready ? 'Ready' : 'Not ready') +
          '</small></div>'
        : '<div class="seat empty">Seat ' + (i + 1) + '</div>',
    )
    .join('')
  if ($('seats').dataset.shown !== html) $('seats').innerHTML = $('seats').dataset.shown = html
  const jobs = lineup[session.crew.length] ?? []
  $('jobs').innerHTML =
    'Jobs for ' +
    session.crew.length +
    ': ' +
    jobs.map((id) => roles[id].art + ' <b>' + roles[id].name + '</b>').join(' · ')
  const me = session.crew.find((c) => c.id === session.me)
  const others = session.crew.filter((c) => !c.ready && c !== me).length
  $('ready').textContent = me?.ready
    ? 'Waiting for ' + others + (others === 1 ? ' player' : ' players')
    : session.crew.length > 1
      ? 'I’m ready'
      : 'Start alone'
  $('ready').classList.toggle('on', !!me?.ready)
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
