import { rmSync } from 'node:fs'
import { execFileSync, spawn } from 'node:child_process'
import { config } from '../server/config.js'

if (process.platform !== 'win32') {
  throw new Error('O inicializador dev:all usa netstat/taskkill e foi preparado para Windows.')
}

const portsToClear = new Set([3001, config.port, 5173])
const netstatOutput = execFileSync('netstat.exe', ['-ano', '-p', 'tcp'], { encoding: 'utf8' })
const processIds = new Set()

for (const line of netstatOutput.split(/\r?\n/)) {
  const match = line.match(/^\s*TCP\s+\S+:(\d+)\s+\S+\s+LISTENING\s+(\d+)\s*$/i)
  if (match && portsToClear.has(Number(match[1]))) processIds.add(Number(match[2]))
}

for (const processId of processIds) {
  if (processId === process.pid) continue
  try {
    execFileSync('taskkill.exe', ['/PID', String(processId), '/T', '/F'], { stdio: 'ignore' })
    console.log(`Processo antigo encerrado na porta monitorada (PID ${processId}).`)
  } catch {
    console.warn(`Não foi possível encerrar o PID ${processId}; verifique as portas ${[...portsToClear].join(', ')}.`)
  }
}

rmSync(new URL('../node_modules/.vite/', import.meta.url), { recursive: true, force: true })

const apiHost = config.host === '0.0.0.0' || config.host === '::' ? '127.0.0.1' : config.host
const apiUrl = `http://${apiHost}:${config.port}/api/health`
const commandShell = process.env.ComSpec || 'cmd.exe'
const apiProcess = spawn(commandShell, ['/d', '/s', '/c', 'npm.cmd run dev:api'], { stdio: 'inherit' })
const children = [apiProcess]
let stopping = false

function terminateTree(child) {
  if (!child.pid) return
  try {
    execFileSync('taskkill.exe', ['/PID', String(child.pid), '/T', '/F'], { stdio: 'ignore' })
  } catch {
    child.kill()
  }
}

function shutdown(exitCode) {
  if (stopping) return
  stopping = true
  for (const child of children) terminateTree(child)
  process.exitCode = exitCode
}

for (const signal of ['SIGINT', 'SIGTERM']) {
  process.on(signal, () => shutdown(signal === 'SIGINT' ? 130 : 143))
}

apiProcess.on('error', (error) => {
  console.error(`Não foi possível iniciar a API: ${error.message}`)
  shutdown(1)
})
apiProcess.on('exit', (code) => {
  if (!stopping) shutdown(code || 1)
})

async function waitForApi() {
  const deadline = Date.now() + 30_000
  while (!stopping && Date.now() < deadline) {
    try {
      const response = await fetch(apiUrl)
      if (response.ok) return
    } catch {
      // The API process may need a moment to bind its port.
    }
    await new Promise((resolve) => setTimeout(resolve, 300))
  }
  throw new Error(`A API não ficou pronta em 30 segundos (${apiUrl}).`)
}

try {
  await waitForApi()
  if (stopping) process.exitCode = 1
  else {
    console.log('API pronta; iniciando o Vite em http://localhost:5173.')
    const viteProcess = spawn(commandShell, ['/d', '/s', '/c', 'npm.cmd run dev'], { stdio: 'inherit' })
    children.push(viteProcess)
    viteProcess.on('error', (error) => {
      console.error(`Não foi possível iniciar o Vite: ${error.message}`)
      shutdown(1)
    })
    viteProcess.on('exit', (code) => {
      if (!stopping) shutdown(code || 1)
    })
  }
} catch (error) {
  console.error(error.message)
  shutdown(1)
}