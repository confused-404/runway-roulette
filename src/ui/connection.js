import { clearAddress } from './planner.js'
import { session, toast } from './session.js'

// Announces what happened on the wire. main.js decides what each one shows.
let on
export const listen = (handlers) => {
  on = handlers
}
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
export function leaveRoom() {
  leaving = true
  clearTimeout(retryTimer)
  try {
    sessionStorage.removeItem(resumeKey(session.code))
  } catch {}
  if (ws?.readyState === WebSocket.OPEN) ws.close(1000, 'leave')
  history.replaceState(null, '', location.pathname + location.search)
  location.reload()
}
export function connect(room) {
  session.code = room
  const resume = /^[A-Z0-9]{6}$/.test(room) && ticketFor(room)
  const socket = (ws = new WebSocket(
    (location.protocol === 'https:' ? 'wss://' : 'ws://') +
      location.host +
      '/play?' +
      session.code +
      (resume ? '&resume=' + encodeURIComponent(resume) : ''),
  ))
  ws.onclose = (e) => {
    if (leaving || ws !== socket) return
    const retry = e.code < 4000 && /^[A-Z0-9]{6}$/.test(session.code) && retries < 6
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
    on.lost(reason, retry)
    if (retry) retryTimer = setTimeout(() => connect(session.code), Math.min(6000, 800 * 2 ** retries++))
  }
  ws.onmessage = (e) => {
    const data = JSON.parse(e.data)
    if (data.pointers) {
      on.pointers(data.pointers)
      return
    }
    if (data.id) {
      session.me = data.id
      session.code = data.code
      retries = 0
      if (data.ticket)
        try {
          sessionStorage.setItem(resumeKey(session.code), data.ticket)
        } catch {}
      if (data.selected) session.selected = data.selected
      on.rejoined()
      clearAddress()
      history.replaceState(null, '', '#' + session.code)
      on.entered()
    }
    if (data.focus) {
      session.selected = data.focus
      toast('Your flight • ' + session.selected)
    }
    if (data.error) toast(data.error)
    if (!data.game) return
    session.state = data.game
    session.crew = data.crew
    if (!session.state.planes.some((p) => p.id === session.selected)) {
      session.selected = session.state.planes[0]?.id
      if (session.selected) send('select')
    }
    on.game()
  }
}
export const send = (action, id = session.selected, to) =>
  ws?.readyState === 1 && ws.send(JSON.stringify({ action, id, to }))
export function select(id) {
  session.selected = id
  send('select')
  on.game()
}
export function changeRoom(room) {
  leaving = true
  try {
    sessionStorage.removeItem(resumeKey(session.code))
  } catch {}
  ws.close(1000, 'leave')
  location.hash = room
  location.reload()
}
export function retryNow() {
  clearTimeout(retryTimer)
  location.reload()
}
