import { airfield } from '../airport/airfield.js'
import { masterPlan } from '../airport/planning.js'
import { drawAtlas, layers, legend } from './atlas.js'
import { $ } from './dom.js'

// The City map button cycles the planning overlays during play.
const inspect = $('inspect'),
  keyPanel = $('live-key')
let activeLayer = '',
  keyStamp = ''
inspect.onclick = () => {
  activeLayer = activeLayer === 'land' ? 'air' : activeLayer ? '' : 'land'
  inspect.setAttribute('aria-pressed', String(!!activeLayer))
  inspect.textContent = activeLayer
    ? layers[activeLayer] + (activeLayer === 'land' ? ' · Next' : ' · Close')
    : 'City map'
  keyStamp = ''
}
export function updateLayers(s) {
  drawAtlas(s, activeLayer, null, true)
  const stamp = activeLayer + '|' + airfield(s).key
  if (keyStamp === stamp) return
  keyStamp = stamp
  keyPanel.hidden = !activeLayer
  if (activeLayer) keyPanel.innerHTML = legend(masterPlan(s), activeLayer)
}
