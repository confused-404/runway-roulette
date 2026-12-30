import { aircraftSize } from '../airport/airfield.js'

// One letter, shape and color per size, on everything that has a size.
const letters = ['', 'S', 'M', 'L']
const words = ['', 'Light', 'Medium', 'Heavy']
export const badge = (size) =>
  '<i class="size s' + size + '" title="' + words[size] + '">' + letters[size] + '</i>'
export const planeBadge = (p) => badge(aircraftSize(p.kind))
