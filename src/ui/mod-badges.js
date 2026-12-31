import { blindTo } from '../game/cards/events.js'
import { mostInstant } from '../game/cards/tools.js'
import { cards, power, strain } from '../game/effects.js'
import { perks } from '../game/cards/perks.js'
import { tierOf } from '../game/draft.js'
import { cattle } from '../game/oddities.js'
import { jobsStopped } from '../game/pressure.js'
import { roman } from './diagrams.js'
import { $ } from './dom.js'
import { session } from './session.js'

const bar = document.createElement('div'),
  shelf = document.createElement('div')
bar.id = 'mods'
shelf.id = 'relics'
$('stats').after(bar)
document.body.append(shelf)
function herd(s) {
  const [next] = cattle(s)
  if (!next || next.start > 10) return ''
  return next.start > 0 ? 'cows in ' + Math.ceil(next.start) + 's' : 'on the runway!'
}
// What an event that splits the crew means for this player.
function mine(s) {
  const blind = blindTo(s, session.me)
  return blind ? 'you cannot see ' + blind : ''
}
const badge = (kind, art, about, label = '', now = '', id = '') =>
  '<span class="' +
  kind +
  '" data-card="' +
  id +
  '" data-about="' +
  about.replaceAll('"', '&quot;') +
  '">' +
  art +
  label +
  (now ? '<i>' + now + '</i>' : '') +
  '</span>'
const fill = (el, art) => {
  if (el.dataset.art !== art) el.innerHTML = el.dataset.art = art
}
const step = (n) => (n > 1 ? '<sup>' + roman(n) + '</sup>' : '')
// This shift's event and anything urgent under the clock. Perks and strains
// stay in the corner.
export function updateMods(s) {
  const over = s.phase === 'over' || s.phase === 'lobby',
    event = over ? null : cards[s.event]
  let top = ''
  if (event)
    top += badge(
      'event',
      event.art,
      [event.name, ...(event.bad ?? []), ...(event.good ?? [])].join('. '),
      ' ' + event.name + ' ',
      [mine(s), s.event === 'cattle' ? herd(s) : event.status?.(s)].filter(Boolean).join(' · '),
      s.event,
    )
  if (jobsStopped(s) && !over) top += badge('strain', '✋', 'Gate jobs stand still', ' Gate jobs stopped ')
  if (s.instant && !over)
    top += badge(
      'ready',
      '⚡',
      'The next gate jobs take no time. At most ' + mostInstant,
      ' ' + s.instant + ' instant ',
    )
  fill(bar, top)
  fill(
    shelf,
    Object.keys(s.perks ?? {})
      .map((id) => {
        const perk = perks[id],
          n = power(s, id)
        const about = perk.name + '. ' + perk.text(n) + (perk.bad ? '. ' + perk.bad(n) : '')
        // A bonus that comes and goes glows while it counts.
        const live = perk.status && Object.values(perk.stats?.(n, s) ?? {}).some(Boolean)
        const kind = tierOf(id) + (live ? ' live' : '')
        return badge(kind, perk.art, about, step(s.perks[id]), perk.status?.(s, n) ?? '', id)
      })
      .join('') +
      Object.keys(s.strains ?? {})
        .map((id) =>
          badge(
            'strain',
            cards[id].art,
            cards[id].name + '. ' + cards[id].text(strain(s, id)),
            step(strain(s, id)),
          ),
        )
        .join(''),
  )
  for (const id of ['night', 'disco', 'toys']) document.body.classList.toggle(id, !over && s.event === id)
}
