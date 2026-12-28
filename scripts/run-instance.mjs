#!/usr/bin/env node
/**
 * Start a DSH modpack instance directly (`dsh web`) or behind the dual-generation
 * zero-disconnect gateway (`extensions/gateway/gateway.mjs`).
 *
 * Automatically runs `sync-file-plugins.mjs` before launching so rebuilt `file:`
 * plugins never serve stale hardlinked artifacts.
 */
import { execFileSync, spawn } from 'node:child_process'
import { existsSync, realpathSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const __dirname = dirname(fileURLToPath(import.meta.url))
const INDEX_ROOT = resolve(__dirname, '..')

function printHelp() {
  console.log(`Usage: run-instance.mjs [options]

Options:
  --root <dir>             Modpack root directory (auto-detected if omitted)
  --instance <name>        Instance name under <root>/instances/ (default: current)
  --gateway                Launch via dual-generation gateway.mjs instead of direct dsh web
  --host <ip>              Bind host (default: 127.0.0.1)
  --port <port>            Listen port; direct mode supports 0 for ephemeral (default: 3082)
  --base-gen-port <port>   Gateway internal generation base port (default: port + 10000)
  --trusted-host <host>    Extra trusted host for reverse proxies (repeatable in direct mode)
  --public-url <url>       Advertised public URL
  --no-sync                Skip pre-start sync-file-plugins check
  --dry-run                Print resolved command and environment without launching
  -h, --help               Show this help
`)
}

function parseArgs(argv) {
  const opts = {
    root: undefined,
    instance: 'current',
    gateway: false,
    host: '127.0.0.1',
    port: 3082,
    baseGenPort: undefined,
    trustedHosts: [],
    publicUrl: undefined,
    noSync: false,
    dryRun: false,
    help: false,
  }
  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i]
    if (arg === '-h' || arg === '--help') opts.help = true
    else if (arg === '--gateway') opts.gateway = true
    else if (arg === '--no-sync') opts.noSync = true
    else if (arg === '--dry-run') opts.dryRun = true
    else if (arg === '--root') opts.root = argv[++i]
    else if (arg === '--instance') opts.instance = argv[++i]
    else if (arg === '--host') opts.host = argv[++i]
    else if (arg === '--port') opts.port = Number(argv[++i])
    else if (arg === '--base-gen-port') opts.baseGenPort = Number(argv[++i])
    else if (arg === '--trusted-host') opts.trustedHosts.push(argv[++i])
    else if (arg === '--public-url') opts.publicUrl = argv[++i]
    else throw new Error(`unknown option: ${arg}`)
  }
  if (!Number.isInteger(opts.port) || opts.port < 0) {
    throw new Error(`invalid --port: ${opts.port}`)
  }
  return opts
}

function detectPackRoot(explicitRoot) {
  if (explicitRoot) return resolve(explicitRoot)
  if (process.env.DSH_PACK_ROOT) return resolve(process.env.DSH_PACK_ROOT)
  const parent = resolve(INDEX_ROOT, '..')
  if (existsSync(join(parent, 'instances')) || existsSync(join(parent, 'pack.local.json'))) {
    return parent
  }
  return process.cwd()
}

function main() {
  const opts = parseArgs(process.argv.slice(2))
  if (opts.help) {
    printHelp()
    return
  }

  const packRoot = detectPackRoot(opts.root)
  const rawInstanceDir = join(packRoot, 'instances', opts.instance)
  if (!existsSync(rawInstanceDir)) {
    throw new Error(`instance not found: ${rawInstanceDir}`)
  }
  const instanceDir = realpathSync(rawInstanceDir)
  const engineLink = join(instanceDir, 'engine')
  if (!existsSync(engineLink)) {
    throw new Error(`missing or broken engine link: ${engineLink}`)
  }
  const engineDir = realpathSync(engineLink)
  const homeDir = join(instanceDir, 'home')
  const syncScript = join(__dirname, 'sync-file-plugins.mjs')

  if (!opts.noSync && existsSync(syncScript)) {
    if (opts.dryRun) {
      console.log(`[dry-run] ${process.execPath} ${syncScript} --dsh-home ${homeDir}`)
    } else {
      try {
        execFileSync(process.execPath, [syncScript, '--dsh-home', homeDir], { stdio: 'inherit' })
      } catch (err) {
        console.warn(`[run-instance] sync-file-plugins warning: ${err instanceof Error ? err.message : String(err)}`)
      }
    }
  }

  const baseEnv = {
    ...process.env,
    DSH_HOME: homeDir,
    DSH_CHECKOUT: engineDir,
    DSH_INSTANCE_DIR: instanceDir,
    DSH_SYNC_FILE_PLUGINS_SCRIPT: syncScript,
  }

  let entry
  let args
  let env = baseEnv

  if (opts.gateway) {
    entry = join(engineDir, 'extensions', 'gateway', 'gateway.mjs')
    if (!existsSync(entry)) {
      throw new Error(`dual-generation gateway not found in engine: ${entry}`)
    }
    args = [entry]
    env = {
      ...baseEnv,
      DSH_HOST: opts.host,
      DSH_PORT: String(opts.port),
      DSH_BASE_GEN_PORT: String(opts.baseGenPort ?? (opts.port > 0 ? opts.port + 10000 : 13083)),
      DSH_TRUSTED_HOST: opts.trustedHosts[0] || '',
      DSH_PUBLIC_URL: opts.publicUrl || '',
    }
  } else {
    entry = join(engineDir, 'apps', 'cli', 'lib', 'bin.js')
    if (!existsSync(entry)) {
      throw new Error(`built DSH CLI not found in engine: ${entry}`)
    }
    args = [entry, 'web', '--host', opts.host, '--port', String(opts.port), '--no-open']
    for (const host of opts.trustedHosts) {
      args.push('--trusted-host', host)
    }
    if (opts.publicUrl) {
      args.push('--public-url', opts.publicUrl)
    }
  }

  if (opts.dryRun) {
    console.log(`[dry-run] mode=${opts.gateway ? 'gateway' : 'direct'}`)
    console.log(`[dry-run] cwd=${engineDir}`)
    console.log(`[dry-run] DSH_HOME=${homeDir}`)
    console.log(`[dry-run] ${process.execPath} ${args.join(' ')}`)
    return
  }

  const child = spawn(process.execPath, args, {
    cwd: engineDir,
    env,
    stdio: 'inherit',
  })

  for (const sig of ['SIGINT', 'SIGTERM']) {
    process.on(sig, () => {
      if (!child.killed) child.kill(sig)
    })
  }
  child.on('exit', (code, signal) => {
    if (signal) process.kill(process.pid, signal)
    process.exit(code ?? 0)
  })
}

try {
  main()
} catch (error) {
  console.error(`[run-instance] error: ${error instanceof Error ? error.message : String(error)}`)
  process.exit(1)
}
