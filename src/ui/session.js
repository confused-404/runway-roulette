// What this browser knows about its room. The server owns the truth. Only
// connection.js writes the room fields, and everything else reads them.
export const session = {
  state: undefined,
  selected: undefined,
  me: undefined,
  crew: [],
  code: location.hash.slice(1).toUpperCase(),
}
export const flight = () => session.state?.planes.find((p) => p.id === session.selected)

let message = '',
  until = 0
export function toast(text) {
  message = text
  until = performance.now() + 2200
}
export const currentToast = (now) => (now < until ? message : '')
