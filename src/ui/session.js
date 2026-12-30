// What this browser knows about its room. The server owns the truth. Only
// connection.js writes the room fields, and everything else reads them.
export const session = {
  state: undefined,
  selected: undefined,
  me: undefined,
  crew: [],
  // What a drag in progress would do, shown in place of other messages.
  advice: '',
  code: location.hash.slice(1).toUpperCase(),
}
// The selected plane or truck.
export const flight = () =>
  session.state && [...session.state.planes, ...session.state.trucks].find((p) => p.id === session.selected)

// The name this browser used last.
export function myName() {
  try {
    return localStorage.getItem('runway-name') ?? ''
  } catch {
    return ''
  }
}
export function rememberName(name) {
  try {
    localStorage.setItem('runway-name', name.trim())
  } catch {}
}
let message = '',
  until = 0
export function toast(text) {
  message = text
  until = performance.now() + 2200
}
export const currentToast = (now) => (now < until ? message : '')
