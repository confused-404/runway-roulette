import { send } from './connection.js'
import { roster } from './crew-panel.js'
import { milestone, news, recap, report, trouble, voteCard } from './diagrams.js'
import { $, escape } from './dom.js'
import { closePanel, dialog, openPanel, show } from './panels.js'
import { gather, updateGather } from './lobby.js'
import { roles } from '../game/roles.js'
import { session } from './session.js'
import { cardOf } from '../game/draft.js'
import { maxShifts, voteTime } from '../game/game.js'

// The furthest shift of endless games in this browser, and the planes launched.
function best(s) {
  const reached = s.stats.launched + ' planes sent on their way.'
  if (maxShifts(s) !== Infinity) return reached
  try {
    const old = JSON.parse(localStorage.getItem('runway-best') ?? '{}')
    const record =
      s.shift > (old.shift ?? 0) || (s.shift === old.shift && s.stats.launched > (old.planes ?? 0))
    if (record)
      localStorage.setItem('runway-best', JSON.stringify({ shift: s.shift, planes: s.stats.launched }))
    if (!old.shift) return reached
    return record ? reached + ' <b>New record!</b>' : reached + ' Your best is shift ' + old.shift + '.'
  } catch {
    return reached
  }
}
// Everybody's job for the shift that is about to start.
function brief(s) {
  const card = (c) => {
    const role = roles[s.roles[c.id]]
    if (!role) return ''
    return (
      '<div class="role' +
      (c.id === session.me ? ' me' : '') +
      '"><span class="big" aria-hidden="true">' +
      role.art +
      '</span><b>' +
      role.name +
      '</b><small class="p' +
      c.id +
      '">' +
      escape(c.name) +
      (c.id === session.me ? ' (you)' : '') +
      '</small><p>' +
      role.brief +
      '</p></div>'
    )
  }
  return (
    '<h2>Shift ' +
    s.shift +
    '</h2><div class="cast">' +
    session.crew.map(card).join('') +
    '</div><strong id="starts"></strong>'
  )
}
// The two votes of a break, one after the other. A player may go back.
const votes = [
  { key: 'site', list: 'sites', name: 'Building' },
  { key: 'vote', list: 'offers', name: 'Perk' },
]
const open = () => votes.filter(({ list }) => session.state[list].length)
const myself = () => session.crew.find((c) => c.id === session.me)
function turnTo(key) {
  for (const el of dialog.querySelectorAll('[data-vote]')) el.hidden = el.dataset.vote !== key
  for (const el of dialog.querySelectorAll('[data-turn]'))
    el.setAttribute('aria-pressed', String(el.dataset.turn === key))
}
const ballots = () =>
  '<div class="turns">' +
  open()
    .map(
      ({ key, name }, i) =>
        '<button data-turn="' + key + '">' + (i + 1) + ' · ' + name + '<small></small></button>',
    )
    .join('') +
  '</div>' +
  open()
    .map(
      ({ key, list }) =>
        '<div class="offers" data-vote="' +
        key +
        '" style="grid-template-columns:repeat(' +
        session.state[list].length +
        ',1fr)">' +
        session.state[list].map((id) => voteCard(session.state, id)).join('') +
        '</div>',
    )
    .join('')
function castVote(key, id) {
  send('vote', session.selected, id)
  const next = open().find((v) => v.key !== key && !myself()?.[v.key])
  if (next) turnTo(next.key)
}
function updateVotes() {
  const mine = myself()
  for (const { key, list } of open()) {
    for (const id of session.state[list]) $(id).setAttribute('aria-pressed', String(mine?.[key] === id))
    const tab = dialog.querySelector('[data-turn=' + key + '] small')
    tab.textContent = mine?.[key] ? cardOf(mine[key]).name : 'Choose one'
  }
}
const picks = (c) =>
  open()
    .filter(({ key }) => c[key])
    .map(({ key }) => cardOf(c[key]).name)
    .join(' + ') || 'deciding'
// The waiting room, the jobs, pause, the vote and the final score follow the
// room's phase.
let last = ''
export const resetPhase = () => {
  last = ''
}
// Set before the cards are put in, or they show for a moment and fade out.
const reveal = () =>
  dialog.classList.toggle('reveal', !!session.state.drawn?.strain && session.state.voteTime > voteTime)
export function updatePhase() {
  const { phase, shift, lives } = session.state
  if (openPanel() === 'crew') roster()
  if (phase !== last) {
    last = phase
    if (phase === 'lobby') gather()
    else if (phase === 'brief') show(phase, brief(session.state), false)
    else if (phase === 'paused') {
      show(
        phase,
        '<h2>Shift paused</h2><p>The whole crew is on break.</p><button id="resume">Resume</button>',
        false,
      )
      $('resume').onclick = () => send('pause')
    } else if (phase === 'vote') {
      reveal()
      show(
        phase,
        '<h2>' +
          (shift ? 'Shift ' + shift + ' complete' : 'Before the first shift') +
          '</h2><div id="countdown"><i></i></div>' +
          (shift ? report(session.state) : '') +
          trouble(session.state) +
          news(session.state) +
          ballots() +
          '<p>' +
          milestone(session.state) +
          ' Leftmost wins a tie.</p><strong id="votes"></strong>',
        false,
      )
      for (const { key, list } of open())
        for (const id of session.state[list]) $(id).onclick = () => castVote(key, id)
      for (const el of dialog.querySelectorAll('[data-turn]')) el.onclick = () => turnTo(el.dataset.turn)
      turnTo((open().find(({ key }) => !myself()?.[key]) ?? open()[0])?.key ?? '')
    } else if (phase === 'over') {
      show(
        phase,
        '<h2>' +
          (lives > 0 ? 'Shift complete!' : 'Tower grounded!') +
          '</h2><h3>You reached shift ' +
          shift +
          '</h3><p>' +
          best(session.state) +
          '</p>' +
          recap(session.state) +
          '<button id="reset">New run</button>',
        false,
      )
      $('reset').onclick = () => send('reset')
    } else if (['vote', 'paused', 'over', 'gather', 'brief'].includes(openPanel())) closePanel()
  }
  if (phase === 'lobby' && openPanel() === 'gather') updateGather()
  if (phase === 'brief' && $('starts'))
    $('starts').textContent = 'Starts in ' + Math.ceil(session.state.brief)
  if (phase === 'vote') updateVotes()
  if (phase === 'vote') {
    const bar = $('countdown')
    const left = Math.min(voteTime, session.state.voteTime)
    bar.firstChild.style.width = (left / voteTime) * 100 + '%'
    bar.classList.toggle('soon', left <= 5)
    // The trouble is read out before the choice.
    reveal()
  }
  if (phase === 'vote')
    $('votes').textContent =
      Math.ceil(Math.min(voteTime, session.state.voteTime)) +
      's · ' +
      session.crew.map((c) => c.name + ' · ' + picks(c)).join('   ')
}
