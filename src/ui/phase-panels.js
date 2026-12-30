import { ballot } from '../game/game.js'
import { send } from './connection.js'
import { roster } from './crew-panel.js'
import { recap, voteCard } from './diagrams.js'
import { $ } from './dom.js'
import { closePanel, openPanel, show } from './panels.js'
import { session } from './session.js'

// Pause, the vote and the final score follow the room's phase.
let last = ''
export const resetPhase = () => {
  last = ''
}
export function updatePhase() {
  const { phase, score, lives } = session.state
  if (openPanel() === 'crew') roster()
  if (phase !== last) {
    last = phase
    if (phase === 'paused') {
      show(
        phase,
        '<h2>Shift paused</h2><p>The whole crew is on break.</p><button id="resume">Resume</button>',
        false,
      )
      $('resume').onclick = () => send('pause')
    } else if (phase === 'vote') {
      const offers = ballot(session.state)
      show(
        phase,
        '<h2>Shift ' +
          session.state.shift +
          ' complete · ' +
          score +
          ' pts</h2><p>Gold marks new construction. Leftmost wins a tie.</p><div class="offers" style="grid-template-columns:repeat(' +
          offers.length +
          ',1fr)">' +
          offers.map((id) => voteCard(session.state, id)).join('') +
          '</div><strong id="votes"></strong>',
        false,
      )
      for (const d of offers) $(d).onclick = () => send('vote', session.selected, d)
    } else if (phase === 'over') {
      show(
        phase,
        '<h2>' +
          (lives > 0 ? 'Shift complete!' : 'Tower grounded!') +
          '</h2><h3>' +
          score +
          ' points</h3>' +
          recap(session.state) +
          '<button id="reset">New run</button>',
        false,
      )
      $('reset').onclick = () => send('reset')
    } else if (['vote', 'paused', 'over', 'ready'].includes(openPanel())) closePanel()
  }
  if (phase === 'vote')
    for (const id of ballot(session.state))
      $(id).setAttribute('aria-pressed', String(session.crew.find((c) => c.id === session.me)?.vote === id))
  if (phase === 'vote')
    $('votes').textContent =
      Math.ceil(session.state.voteTime) +
      's · ' +
      session.crew.map((c) => 'P' + c.id + ' · ' + (c.vote || 'deciding')).join('   ')
}
