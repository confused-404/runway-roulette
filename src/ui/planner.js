import { available, projects, projectIds, validateProjects } from '../airport/projects.js'
import { blueprint, blueprints } from '../airport/blueprints.js'
import { masterPlan, difference } from '../airport/planning.js'
import { configureView, render } from '../render/scene.js'
import { drawAtlas, layers, legend } from './atlas.js'
import {
  createIcons,
  ArrowLeft,
  Shuffle,
  Undo2,
  Copy,
  Plus,
  Check,
  ArrowRight,
  ChevronDown,
  Trash2,
  MapPinned,
  X,
} from 'lucide'
import './planner.css'

const $ = (id) => document.getElementById(id)
const root = document.createElement('section')
root.id = 'workshop'
root.hidden = true
document.body.append(root)
const icon = (name) => '<i data-lucide="' + name + '"></i>'
const icons = { ArrowLeft, Shuffle, Undo2, Copy, Plus, Check, ArrowRight, ChevronDown, Trash2, MapPinned, X }
const tabs = ['Terminals', 'Runways', 'Taxiways', 'Services', 'City']
const options = (map) =>
  Object.entries(map)
    .map(([k, v]) => '<option value="' + k + '">' + v.title + '</option>')
    .join('')
const hash = () => Math.floor(Math.random() * 1000000)
const params = () => new URLSearchParams(location.search)
function updateAddress(mode, ids, seed, shifts) {
  const q = params()
  q.set('planner', mode)
  q.set('seed', seed)
  q.set('shifts', shifts)
  q.delete('build')
  if (ids.length) q.set('build', ids.join(','))
  history.replaceState(null, '', '?' + q.toString())
}
export function clearAddress() {
  const q = params()
  for (const key of ['planner', 'seed', 'shifts', 'build']) q.delete(key)
  history.replaceState(null, '', location.pathname + (q.size ? '?' + q.toString() : ''))
}
function filtered(ids, key) {
  const retained = []
  for (const id of ids) if (id !== key && available(retained, id)) retained.push(id)
  return retained
}
const markers = (val, singular, plural = singular + 's') => val + ' ' + (val === 1 ? singular : plural)
function siteSummary(master) {
  const d = master.plan.district
  return (d.sign > 0 ? 'South' : 'North') + ' site · ' + (d.alternatives + 1) + ' sites compared.'
}
function impact(change) {
  const a = []
  if (change.area) a.push('+' + change.area + ' land units')
  if (change.parcels.length) a.push(markers(change.parcels.length, 'block') + ' affected')
  if (change.detours) a.push(markers(change.detours, 'main road') + ' realigned')
  if (change.tunnels) a.push('+' + markers(change.tunnels, 'underpass', 'underpasses'))
  if (change.acquired.length)
    a.push(
      markers(change.acquired.length, 'building') +
        ' displaced' +
        (change.homes.length ? ' (' + change.homes.length + ' residential)' : ''),
    )
  if (change.exposedHomes.length)
    a.push('+' + markers(change.exposedHomes.length, 'residential lot') + ' under flight paths')
  if (change.reduced.length) a.push('+' + markers(change.reduced.length, 'roof limit'))
  return a.length ? a.join(' · ') : 'Within the existing airport boundary'
}
let draft
export function workshopFrame(now) {
  if (!draft) return false
  render([], null, now, () => {}, draft.state)
  drawAtlas(draft.state, draft.layer, draft.previous)
  return true
}
export function openWorkshop(back, launch) {
  const q = params()
  let mode = Object.hasOwn(blueprints, q.get('planner')) ? q.get('planner') : 'hub'
  let seed = /^\d{1,6}$/.test(q.get('seed')) ? Number(q.get('seed')) : hash()
  let shifts = [2, 4].includes(Number(q.get('shifts'))) ? Number(q.get('shifts')) : 0
  if (q.get('planner') === 'edited') mode = 'edited'
  let ids = mode === 'edited' ? [] : blueprint(seed, mode)
  if (q.has('build')) {
    try {
      ids = validateProjects(q.get('build').split(','))
    } catch {
      /* Ignore malformed shared links. */
    }
  }
  const changes = []
  let layer = 'field',
    tab = 'Terminals',
    key = null
  document.body.classList.add('planning')
  root.hidden = false
  root.innerHTML = `
 <div id="catalog">
 <div class="plan-top">
 <div class="plan-bar"><button id="back-lobby" title="Back to lobby">${icon('arrow-left')} Lobby</button><button id="copy-plan" title="Copy a link to this airport">${icon('copy')} Copy plan</button></div>
 <h1>Airport workshop</h1>
 <div class="plan-subtitle">Choose a starting layout for your crew.</div>
 <div class="plan-row">
 <label>Layout<select id="preset">${options(blueprints)}<option value="edited" disabled>Modified layout</option></select></label>
 <label>City seed<input id="seed" type="number" min="0" max="999999" step="1"></label>
 </div>
 <button id="generate">${icon('shuffle')} Generate airport & city</button>
 </div>
 <div class="plan-catalog">
 <div class="plan-bar"><h2>Expansion projects</h2><button id="undo" title="Undo last edit">${icon('undo-2')} Undo</button></div>
 <div id="project-tabs">${tabs.map((name) => '<button data-tab="' + name + '">' + name + '</button>').join('')}</div>
 <div id="project-list"></div>
 </div>
 <div class="plan-bottom">
 <div class="plan-bar">Game length <div id="rounds"><button data-shifts="0">Endless</button><button data-shifts="2">2 shifts</button><button data-shifts="4">4 shifts</button></div></div>
 <button id="open-room">Create room ${icon('arrow-right')}</button>
 <small>1–5 online · 2 minutes per shift</small>
 </div>
 </div>
 <div id="plan-map">
 <div id="map-bar">
 <div id="count-plan"></div>
 <div id="map-layers">${Object.entries(layers)
   .map(([key, label]) => '<button data-layer="' + key + '">' + label + '</button>')
   .join('')}</div>
 </div>
 <div id="map-base">
 <div id="detail-plan" hidden></div>
 <div class="plan-bar">
 <div id="map-key"></div>
 <div class="zoom-hint">Scroll to zoom · Drag to pan · Double-click to reset</div>
 </div>
 </div>
 </div>`
  const fit = () => ({
    left: $('catalog').offsetWidth,
    top: 66,
    bottom: key ? 174 : 60,
    height: ids.includes('district') || key === 'district' ? 32.5 : 28,
    span: layer === 'field' ? 38 : layer === 'land' ? 46 : 58,
  })
  configureView(fit)
  function remember() {
    changes.push({ ids, mode, seed })
    if (changes.length > 50) changes.shift()
  }
  function publish() {
    const base = { seed, projects: ids }
    const remove = ids.includes(key)
    const preview = !key ? ids : remove ? filtered(ids, key) : [...ids, key]
    const state = { seed, projects: preview }
    const before = masterPlan(base),
      view = masterPlan(state)
    draft = { state, layer, previous: key ? before : null }
    $('copy-plan').innerHTML = icon('copy') + ' Copy plan'
    $('seed').value = seed
    $('preset').value = mode
    $('undo').disabled = !changes.length
    $('open-room').disabled = !!key
    $('copy-plan').disabled = !!key
    $('count-plan').innerHTML =
      (key ? '<b>Preview</b> ' : '') +
      markers(view.plan.runways.length, 'runway') +
      '<i></i>' +
      markers(view.plan.terminals.length, 'terminal') +
      '<i></i>' +
      markers(view.plan.stands.length, 'gate')
    $('map-key').innerHTML = legend(view, layer)
    const active = (attr, value) =>
      root
        .querySelectorAll('[data-' + attr + ']')
        .forEach((b) => b.setAttribute('aria-pressed', String(b.dataset[attr] === String(value))))
    active('layer', layer)
    active('tab', tab)
    active('shifts', shifts)
    const list = $('project-list'),
      offset = list.scrollTop
    list.innerHTML = projectIds
      .filter((id) => projects[id].group === tab)
      .map((id) => {
        const p = projects[id],
          built = ids.includes(id),
          locked = !built && !available(ids, id)
        const conflict = p.excludes?.find((k) => ids.includes(k))
        const reason = locked
          ? conflict
            ? 'Conflicts with ' + projects[conflict].name
            : 'Needs ' + projects[p.needs.find((k) => !ids.includes(k))].name
          : ''
        return (
          '<button data-work="' +
          id +
          '" ' +
          (locked ? 'disabled' : '') +
          ' aria-pressed="' +
          (key === id) +
          '" class="' +
          (built ? 'added' : '') +
          '"><span>' +
          p.name +
          (reason ? '<small>' + reason + '</small>' : '') +
          '</span>' +
          (built ? icon('check') : locked ? '' : icon('plus')) +
          '</button>'
        )
      })
      .join('')
    list.scrollTop = offset
    const detail = $('detail-plan')
    detail.hidden = !key
    if (key) {
      const p = projects[key],
        deps = ids.filter((id) => id !== key && !preview.includes(id)).map((id) => projects[id].name)
      detail.innerHTML = `<div><strong>${remove ? 'Remove ' : ''}${p.name}</strong>
   <p>${key === 'district' && !remove ? siteSummary(view) + ' ' : ''}${p.benefit} <em>${p.cost}</em></p>
   <small>${remove ? (deps.length ? 'Also removes ' + deps.join(', ') : 'Previewing this layout without the project') : impact(difference(before, view))}</small></div>
   <div><button id="apply-project">${icon(remove ? 'trash-2' : 'plus')} ${remove ? 'Remove' : 'Add to plan'}</button><button id="cancel-project">Cancel</button></div>`
    } else detail.innerHTML = ''
    createIcons({ icons, root })
    updateAddress(mode, ids, seed, shifts)
  }
  function select(id) {
    const first = !key
    key = id === key ? null : id
    if (key && projects[key].group === 'City') layer = 'air'
    if (first === !!key || key === 'district' || draft.state.projects.includes('district')) configureView(fit)
    publish()
  }
  function close() {
    root.hidden = true
    root.innerHTML = ''
    draft = null
    document.body.classList.remove('planning')
    document.removeEventListener('keydown', hotkey)
    configureView()
    drawAtlas(null, null)
    clearAddress()
  }
  function hotkey(e) {
    if (e.key === 'Escape') {
      if (key) select(null)
      else {
        close()
        back()
      }
    }
  }
  document.addEventListener('keydown', hotkey)
  $('preset').onchange = (e) => {
    remember()
    mode = e.target.value
    ids = blueprint(seed, mode)
    key = null
    configureView(fit)
    publish()
  }
  $('seed').onchange = (e) => {
    if (!e.target.value || !e.target.validity.valid) {
      e.target.value = seed
      return
    }
    remember()
    seed = Number(e.target.value)
    if (mode === 'custom') ids = blueprint(seed, mode)
    key = null
    configureView(fit)
    publish()
  }
  root.onclick = async (e) => {
    const b = e.target.closest('button')
    if (!b || b.disabled) return
    const d = b.dataset
    if (d.layer) {
      layer = d.layer
      configureView(fit)
      publish()
      return
    }
    if (d.tab) {
      tab = d.tab
      select(null)
      $('project-list').scrollTop = 0
      return
    }
    if (d.work) {
      select(d.work)
      return
    }
    if (d.shifts) {
      shifts = Number(d.shifts)
      publish()
      return
    }
    switch (b.id) {
      case 'generate':
        remember()
        mode = 'custom'
        seed = hash()
        ids = blueprint(seed, mode)
        break
      case 'undo':
        ;({ mode, seed, ids } = changes.pop())
        break
      case 'apply-project':
        remember()
        mode = 'edited'
        ids = draft.state.projects
        break
      case 'cancel-project':
        select(null)
        return
      case 'copy-plan':
        try {
          await navigator.clipboard.writeText(location.href)
          b.textContent = 'Link copied'
        } catch {
          const field = document.createElement('input')
          field.value = location.href
          field.readOnly = true
          b.after(field)
          field.select()
          field.onblur = () => field.remove()
        }
        return
      case 'back-lobby':
        close()
        back()
        return
      case 'open-room':
        close()
        launch('new&seed=' + seed + '&shifts=' + shifts + (ids.length ? '&build=' + ids.join(',') : ''))
        return
      default:
        return
    }
    key = null
    configureView(fit)
    publish()
  }
  publish()
}
