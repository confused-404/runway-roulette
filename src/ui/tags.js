import { airborne, jobFor, types } from '../game/game.js'
import { treating } from '../game/movement.js'
import { select } from './connection.js'
import { $ } from './dom.js'
import { beginRoute } from './routes.js'
import { session } from './session.js'

// One label with a fuel or work bar above every aircraft.
const tags = new Map()
export function updateTags(s) {
  for (const [id, el] of tags)
    if (!s.planes.some((a) => a.id === id)) {
      el.remove()
      tags.delete(id)
    }
  for (const a of s.planes) {
    let el = tags.get(a.id)
    if (!el) {
      el = document.createElement('button')
      el.className = 'tag'
      el.innerHTML = '<div><em></em>' + a.id + '<small></small><span><b></b></span></div>'
      el.style.setProperty('--color', types[a.kind][1])
      el.onclick = () => select(a.id)
      el.onpointerdown = (e) => beginRoute(e, a.id)
      $('flights').append(el)
      tags.set(a.id, el)
    }
    el.classList.toggle('selected', a.id === session.selected)
    el.classList.toggle('parked', a.state === 'At gate')
    const bar = el.querySelector('b'),
      f = a.fuel / types[a.kind][2]
    bar.style.width = f * 100 + '%'
    bar.style.background = f < 0.25 ? '#ff5348' : f < 0.55 ? '#ffc22b' : '#61ed86'
    if (a.remaining) {
      bar.style.width = (1 - a.remaining / a.duration) * 100 + '%'
      bar.style.background = '#ffc22b'
    }
    el.querySelector('span').hidden = !a.remaining && !['Inbound', 'Holding'].includes(a.state)
    const urgent = airborne(a) && a.fuel < 27
    el.classList.toggle('urgent', urgent)
    const status = urgent
      ? Math.ceil(a.fuel / (a.state === 'Holding' ? 0.74 : 1)) + 's fuel'
      : treating(a)
        ? 'De-ice'
        : a.state === 'At gate'
          ? jobFor(a) || 'Ready'
          : a.state
    el.querySelector('small').textContent =
      (a.owner ? ' P' + a.owner : '') + (status === 'Inbound' ? '' : ' ' + status)
  }
}
export function placeTag(id, x, y, r) {
  const el = tags.get(id)
  el.style.transform = 'translate(' + x + 'px,' + y + 'px)'
  el.style.setProperty('--r', r + 'px')
}
