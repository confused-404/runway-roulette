import { spawn, spawnSync } from 'node:child_process'
import { existsSync } from 'node:fs'

// npm run share: build the game, serve it, and open a temporary public address
// through a Cloudflare quick tunnel. No account and no router changes. Closing
// this window closes the address, and the next one will be different.
const port = process.env.PORT ?? '5180'
const program =
  ['C:/Program Files (x86)/cloudflared/cloudflared.exe', 'C:/Program Files/cloudflared/cloudflared.exe'].find(
    existsSync,
  ) ?? 'cloudflared'
if (spawnSync(program, ['--version']).error) {
  console.error('Install cloudflared first: winget install Cloudflare.cloudflared')
  process.exit(1)
}
console.log('Building the game...')
const built = spawnSync(process.execPath, ['node_modules/vite/bin/vite.js', 'build'], { encoding: 'utf8' })
if (built.status) {
  console.error(built.stdout + built.stderr)
  process.exit(1)
}
const children = [
  spawn(process.execPath, ['server/index.js', 'production'], {
    env: { ...process.env, PORT: port },
    stdio: ['ignore', 'ignore', 'inherit'],
  }),
  spawn(program, ['tunnel', '--no-autoupdate', '--url', 'http://localhost:' + port], {
    stdio: ['ignore', 'ignore', 'pipe'],
  }),
]
let stopping = false
function stop(code = 0) {
  if (stopping) return
  stopping = true
  for (const child of children) child.kill()
  process.exitCode = code
}
for (const child of children)
  child.on('exit', (code) => {
    if (!stopping) console.error('The game server or the tunnel stopped (code ' + code + ').')
    stop(1)
  })
for (const signal of ['SIGINT', 'SIGTERM', 'SIGHUP']) process.on(signal, () => stop())
// Cloudflare hands out the address at once but can take minutes to publish its
// name. Ask a public name server over https until it exists: asking this
// computer's own resolver too early makes it remember the name as missing.
const pause = (ms) => new Promise((done) => setTimeout(done, ms))
async function published(host) {
  const reply = await fetch('https://dns.google/resolve?type=A&name=' + host, {
    signal: AbortSignal.timeout(8000),
  })
  return Boolean((await reply.json()).Answer)
}
async function announce(address) {
  const started = Date.now(),
    waited = () => Math.round((Date.now() - started) / 1000)
  console.log('\nYour link will be:\n\n  ' + address + '\n')
  console.log('Waiting for Cloudflare to publish it. Usually under a minute, sometimes ten or more.')
  let told = 0
  while (!stopping) {
    const ready = await published(new URL(address).host)
      .then((exists) => exists && fetch(address, { signal: AbortSignal.timeout(8000) }))
      .then((reply) => reply?.ok)
      .catch(() => false)
    if (ready) break
    if (waited() >= told + 60)
      console.log('Still waiting (' + Math.floor((told = waited()) / 60) + ' min)...')
    await pause(5000)
  }
  if (stopping) return
  console.log('\nReady after ' + waited() + ' seconds. Share this link:\n\n  ' + address + '\n')
  console.log('Open it yourself too, create a room, and send the invite from the Crew button.')
  console.log('Keep this window open while you play. Ctrl+C stops sharing.')
}
let log = '',
  address = ''
children[1].stderr.on('data', (data) => {
  if (address) return
  log += data
  address = log.match(/https:\/\/(?!api\.)[a-z0-9-]+\.trycloudflare\.com/)?.[0] ?? ''
  if (address) announce(address)
})
setTimeout(() => {
  if (address) return
  console.error('No public address after 40 seconds. cloudflared said:\n' + log.slice(-1500))
  stop(1)
}, 40000).unref()
