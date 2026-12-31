import { createServer } from 'node:http'
import { randomInt } from 'node:crypto'
import { readFile } from 'node:fs/promises'
import { WebSocketServer } from 'ws'
import { fresh, command } from '../src/game/game.js'
import { advanceRoom, cast, cleanName, seat, release, roomFor, resetRoom, setReady } from './room.js'
import { validateProjects } from '../src/airport/projects.js'
const vite =
  process.argv[2] === 'production'
    ? null
    : await import('vite').then((v) =>
        v.createServer({ server: { middlewareMode: true, hmr: false, ws: false }, appType: 'spa' }),
      )
const server = createServer(
  vite?.middlewares ||
    async function serve(req, res) {
      const path = req.url.split('?')[0]
      if (!/^\/(assets\/[\w.-]+)?$/.test(path)) return res.writeHead(404).end()
      try {
        const data = await readFile('dist' + (path === '/' ? '/index.html' : path))
        res.setHeader(
          'Content-Type',
          path.endsWith('.js')
            ? 'text/javascript'
            : path.endsWith('.css')
              ? 'text/css'
              : path.endsWith('.mp3')
                ? 'audio/mpeg'
                : path.endsWith('.woff2')
                  ? 'font/woff2'
                  : 'text/html',
        )
        res.end(data)
      } catch {
        res.writeHead(404).end()
      }
    },
)
const rooms = new Map()
function send(c, data) {
  if (c.readyState === 1) c.send(JSON.stringify(data))
}
function broadcast(r) {
  const known = (id) => [...r.game.planes, ...r.game.trucks].some((p) => p.id === id)
  for (const c of r.players) if (!known(c.selected)) c.selected = r.game.planes[0]?.id
  const data = {
    game: r.game,
    crew: r.players.map(({ id, name, ready, selected, site, vote }) => ({
      id,
      name,
      ready,
      selected,
      site,
      vote,
    })),
  }
  const packet = JSON.stringify(data)
  for (const c of r.players) if (c.readyState === 1 && c.bufferedAmount < 65536) c.send(packet)
}
new WebSocketServer({ server, path: '/play', maxPayload: 1024 }).on('connection', (c, req) => {
  const query = req.url.split('?')[1] || ''
  let [code, ...parts] = query.split('&')
  const params = new URLSearchParams(parts.join('&'))
  if (code === 'new') {
    const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'
    do {
      code = Array.from({ length: 6 }, () => alphabet[randomInt(alphabet.length)]).join('')
    } while (rooms.has(code))
    const seed = params.has('seed') ? Number(params.get('seed')) : randomInt(1000000)
    const shiftCount = Number(params.get('shifts') ?? 0)
    if (!Number.isInteger(seed) || seed < 0 || seed >= 1000000 || ![0, 2, 4].includes(shiftCount))
      return c.close(4000)
    try {
      const ids = validateProjects(params.get('build')?.split(',') ?? [])
      const game = fresh(seed, ids, shiftCount, randomInt(1e9))
      rooms.set(code, roomFor(game, params.has('seed')))
    } catch {
      return c.close(4000)
    }
  } else if (!rooms.has(code)) return c.close(4004)
  const r = rooms.get(code)
  c.name = params.get('name')
  if (!seat(r, c, params.get('resume'))) return c.close(4001)
  send(c, { id: c.id, code, ticket: c.ticket, selected: c.selected })
  broadcast(r)
  c.on('message', (raw) => {
    let msg
    try {
      msg = JSON.parse(raw)
    } catch {
      return
    }
    if (!msg || typeof msg !== 'object') return
    const { action, id, to } = msg,
      s = r.game,
      p = [...s.planes, ...s.trucks].find((a) => a.id === id)
    if (action === 'cursor') {
      if (!Array.isArray(to) || to.length !== 2 || !to.every((v) => Number.isFinite(v) && Math.abs(v) < 150))
        return
      c.cursor = to
      return
    }
    if (action === 'select' && p) c.selected = id
    else if (action === 'vote') cast(r, c, to)
    else if (action === 'ready') setReady(r, c)
    else if (action === 'name') c.name = cleanName(to) || c.name
    else if (action === 'reset') resetRoom(r, randomInt(1000000), randomInt(1e9))
    else if (action === 'pause' && ['live', 'paused'].includes(s.phase))
      s.phase = s.phase === 'live' ? 'paused' : 'live'
    else {
      const error = command(s, id, action, c.id, to)
      if (error) send(c, { error })
    }
    broadcast(r)
  })
  c.on('close', (status, reason) => {
    release(r, c, status === 1000 && reason.toString() === 'leave')
    if (!r.players.length && !r.held.size) rooms.delete(code)
    else if (r.players.length) broadcast(r)
  })
  c.on('error', () => c.terminate())
})
setInterval(() => {
  const now = Date.now()
  for (const [code, r] of rooms) {
    if (!advanceRoom(r, 0.1, now)) {
      rooms.delete(code)
      continue
    }
    if (!r.players.length) continue
    const pointers = r.players.filter((c) => c.cursor).map((c) => [c.id, ...c.cursor, c.selected])
    if (pointers.length) {
      const packet = JSON.stringify({ pointers })
      for (const c of r.players)
        if (c.lastPointers !== packet && c.readyState === 1 && c.bufferedAmount < 65536) {
          c.send(packet)
          c.lastPointers = packet
        }
    }
    if (['live', 'vote', 'brief'].includes(r.game.phase) || r.last !== r.game.phase) broadcast(r)
    r.last = r.game.phase
  }
}, 100)
server.listen(Number(process.env.PORT ?? 5173), '0.0.0.0', () =>
  console.log('Listening on port ' + server.address().port),
)
