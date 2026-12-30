import { ground } from '../render/scene.js'
import { send } from './connection.js'
import { placeOverlay } from './dom.js'
import { openPanel } from './panels.js'
import { nameOf } from './duties.js'
import { session } from './session.js'

// Everyone else's cursor on this map, and this cursor on everyone else's.
const peers = new Map()
export function syncPointers(list) {
  for (const [id, x, z, flight] of list) {
    if (id === session.me) continue
    let el = peers.get(id)
    if (!el) {
      el = document.createElement('aside')
      el.className = 'peer'
      el.style.setProperty('--peer', ['', '#ffc44c', '#43edd3', '#ff92ae', '#aab6ff', '#c2f269'][id])
      document.body.append(el)
      peers.set(id, el)
    }
    el.world = [x, z]
    el.textContent = nameOf(id) + (flight ? ' · ' + flight : '')
  }
}
export function dropPointers() {
  for (const [id, el] of peers)
    if (!session.crew.some((c) => c.id === id)) {
      el.remove()
      peers.delete(id)
    }
}
export const placePointers = () => peers.forEach(placeOverlay)
let mouse, lastCursor
window.addEventListener('pointermove', (e) => {
  mouse = [e.clientX, e.clientY]
})
setInterval(() => {
  if (!mouse || !session.state || openPanel()) return
  const coords = ground(...mouse)
  const key = coords.join(',')
  if (key !== lastCursor) {
    send('cursor', null, coords)
    lastCursor = key
  }
}, 80)
