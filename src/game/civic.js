import { has } from '../airport/projects.js'

export function rushWindow(s) {
  if (!has(s, 'convention')) return null
  const start = 70 + ((((s.seed * 11 + s.shift * 7) % 26) + 26) % 26)
  return { start, end: start - 30 }
}
export function rush(s) {
  const window = rushWindow(s)
  if (!window || s.phase !== 'live') return null
  if (window.start >= s.time && s.time > window.end)
    return { state: 'on', seconds: Math.ceil(s.time - window.end) }
  if (s.time > window.start && s.time <= window.start + 15)
    return { state: 'soon', seconds: Math.ceil(s.time - window.start) }
  return null
}
export function paceFactor(s) {
  let factor = has(s, 'boulevard') ? 0.88 : 1
  if (rush(s)?.state === 'on') factor *= 0.55
  return factor
}
export function launchBonus(s) {
  const on = rush(s)?.state === 'on'
  return {
    points: (has(s, 'boulevard') ? 15 : 0) + (on ? 40 : 0),
    label: on ? ' · rush bonus' : '',
  }
}
