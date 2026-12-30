import { $ } from './dom.js'

// One dialog, one panel at a time. Each panel's contents live with its feature.
export const dialog = document.querySelector('dialog')
let panel = ''
export const openPanel = () => panel
export function show(name, html, closable = true) {
  panel = name
  dialog.innerHTML = (closable ? '<button id="close" aria-label="Close">×</button>' : '') + html
  if (!dialog.open) dialog.showModal()
  if (closable) $('close').onclick = closePanel
}
export function closePanel() {
  panel = ''
  dialog.close()
}
dialog.addEventListener('click', (e) => {
  if (e.target.id === 'ok') closePanel()
})
