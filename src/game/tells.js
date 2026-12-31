// What the page should make visible for a moment: a card that acted, and what
// it did to whom. Rules never read these.
const lasts = 1.5,
  most = 14
const numbers = (s) => ({ instant: s.instant ?? 0, diversions: s.diversions, lives: s.lives })
export const glance = (s) => ({
  ...numbers(s),
  planes: s.planes.map((p) => [p, p.fuel, p.due, p.remaining]),
})
// `by` is the plane that set it off, `to` lists [plane, text] for everybody it
// reached, and `note` is what the whole crew got.
export function tell(s, art, { card = '', by = '', to = [], note = '' } = {}) {
  s.told = (s.told ?? 0) + 1
  s.tells = [...(s.tells ?? []), { n: s.told, art, card, by, to, note, until: s.clock + lasts }].slice(-most)
}
export function forgetTells(s) {
  if (s.tells?.length) s.tells = s.tells.filter((t) => t.until > s.clock)
}
// The same, with whatever has changed since `before`.
export function tellChange(s, art, before, more) {
  const to = [],
    note = []
  for (const [p, fuel, due, remaining] of before.planes) {
    if (p.fuel - fuel >= 0.5) to.push([p.id, '+' + Math.round(p.fuel - fuel) + 's fuel'])
    else if (p.due - due >= 0.5) to.push([p.id, '+' + Math.round(p.due - due) + 's'])
    else if (remaining > 0 && p.remaining === 0) to.push([p.id, 'Done'])
  }
  const now = numbers(s)
  for (const [key, sign] of [
    ['instant', '⚡'],
    ['diversions', '↪'],
    ['lives', '♥'],
  ])
    if (now[key] > before[key]) note.push('+' + (now[key] - before[key]) + ' ' + sign)
  tell(s, art, { ...more, to, note: note.join(' ') })
}
