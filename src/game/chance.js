// Repeatable randomness. The same room and question always give the same
// answer, so every browser and every test agrees without sharing a dice roll.
export function roll(...parts) {
  let h = 0x811c9dc5
  for (const c of parts.join('|')) h = Math.imul(h ^ c.charCodeAt(0), 0x01000193)
  h = Math.imul(h ^ (h >>> 16), 0x85ebca6b)
  h = Math.imul(h ^ (h >>> 13), 0xc2b2ae35)
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296
}
export function shuffled(list, ...parts) {
  const out = [...list]
  for (let i = out.length - 1; i > 0; i--) {
    const k = Math.floor(roll(...parts, i) * (i + 1))
    ;[out[i], out[k]] = [out[k], out[i]]
  }
  return out
}
// What makes two games on the same map different.
export const luck = (s) => s.seed + ':' + (s.salt ?? 0)
