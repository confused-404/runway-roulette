import { hasEvent } from './effects.js'
import { has } from '../airport/projects.js'

export const rushTime = 25
export function rushWindow(s) {
  if (!has(s, 'convention') && !hasEvent(s, 'rush')) return null
  const start = 38 + ((((s.seed * 11 + s.shift * 7) % 18) + 18) % 18)
  return { start, end: start - rushTime }
}
export function rush(s) {
  const window = rushWindow(s)
  if (!window || s.phase !== 'live') return null
  if (window.start >= s.time && s.time > window.end)
    return { state: 'on', seconds: Math.ceil(s.time - window.end) }
  if (s.time > window.start && s.time <= window.start + 12)
    return { state: 'soon', seconds: Math.ceil(s.time - window.start) }
  return null
}
export function paceFactor(s) {
  let factor = has(s, 'boulevard') ? 0.88 : 1
  if (rush(s)?.state === 'on') factor *= 0.55
  return factor
}
