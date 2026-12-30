import {
  createIcons,
  Star,
  Timer,
  Heart,
  CircleHelp,
  Pause,
  UsersRound,
  Plus,
  Plane,
  PlaneLanding,
  RotateCw,
  CornerUpRight,
  Volume2,
  VolumeX,
  Fuel,
  PlaneTakeoff,
} from 'lucide'
import { screen } from '../render/scene.js'

const icons = {
  Star,
  Timer,
  Heart,
  CircleHelp,
  Pause,
  UsersRound,
  Plus,
  Plane,
  PlaneLanding,
  RotateCw,
  CornerUpRight,
  Volume2,
  VolumeX,
  Fuel,
  PlaneTakeoff,
}
export const $ = (id) => document.getElementById(id)
// Text that somebody typed, made safe to put into HTML.
export const escape = (text) => String(text).replace(/[&<>"']/g, (c) => '&#' + c.charCodeAt(0) + ';')
export const icon = (n) => '<i data-lucide="' + n + '"></i>'
export const refreshIcons = () => createIcons({ icons })
// Keep an element over its place on the map.
export function placeOverlay(el) {
  if (el.hidden) return
  const [x, y] = screen(...el.world)
  el.style.transform = 'translate(' + x + 'px,' + y + 'px)'
}
