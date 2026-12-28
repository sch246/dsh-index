#!/usr/bin/env node
/**
 * Sync local `file:` dependencies in a DSH profile when source repos rebuild.
 *
 * Why: `file:` deps (such as `@zaimokuza/dsh-acp-adapter`) are hardlinked into
 * `profiles/<profile>/node_modules/` by pnpm to avoid pulling devDependencies
 * (which can cause duplicate Cordis instances). When a source repo rebuilds
 * (`rm -rf lib && tsc && tsdown`), new inodes are created in `lib/`, leaving
 * `node_modules/` pointing at deleted inodes until `pnpm install` refreshes them.
 *
 * Fast path: compares (ino, size, mtimeMs) of tracked build outputs (~20-40ms).
 * Sync path: runs `pnpm install --offline` (fallback `pnpm install`) only when stale.
 */
import { execFileSync } from 'node:child_process'
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs'
import os from 'node:os'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const __dirname = dirname(fileURLToPath(import.meta.url))
const INDEX_ROOT = resolve(__dirname, '..')

function printHelp() {
  console.log(`Usage: sync-file-plugins.mjs [options]

Options:
  --root <dir>        Modpack root directory (auto-detected if omitted)
  --instance <name>   Instance name under <root>/instances/ (default: current)
  --dsh-home <dir>    Explicit DSH_HOME path (overrides --instance / DSH_HOME)
  --profile <name>    Profile name (default: web)
  --pnpm <bin>        Path to pnpm binary (default: DSH_PNPM_BIN or pnpm on PATH)
  --dry-run           Report stale file: dependencies without running pnpm install
  --strict            Exit non-zero on unexpected errors
  -h, --help          Show this help
`)
}

function parseArgs(argv) {
  const opts = {
    root: undefined,
    instance: undefined,
    dshHome: undefined,
    profile: 'web',
    pnpm: undefined,
    dryRun: false,
    strict: false,
    help: false,
  }
  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i]
    if (arg === '--dry-run') opts.dryRun = true
    else if (arg === '--strict') opts.strict = true
    else if (arg === '-h' || arg === '--help') opts.help = true
    else if (arg === '--root') opts.root = argv[++i]
    else if (arg === '--instance') opts.instance = argv[++i]
    else if (arg === '--dsh-home') opts.dshHome = argv[++i]
    else if (arg === '--profile') opts.profile = argv[++i]
    else if (arg === '--pnpm') opts.pnpm = argv[++i]
    else throw new Error(`unknown option: ${arg}`)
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

function resolveDshHome(opts) {
  if (opts.dshHome) return resolve(opts.dshHome)
  if (opts.instance) {
    const root = detectPackRoot(opts.root)
    return join(root, 'instances', opts.instance, 'home')
  }
  if (process.env.DSH_HOME) return resolve(process.env.DSH_HOME)
  if (process.env.DSH_INSTANCE_DIR) return join(resolve(process.env.DSH_INSTANCE_DIR), 'home')
  const packRoot = detectPackRoot(opts.root)
  const currentHome = join(packRoot, 'instances', 'current', 'home')
  if (existsSync(currentHome)) return currentHome
  return join(os.homedir(), '.dsh')
}

function collectTrackedRelPaths(srcDir, pkg) {
  const rels = []
  for (const top of ['package.json', 'cordis.patch.yml']) {
    if (existsSync(join(srcDir, top))) rels.push(top)
  }
  const localeDir = join(srcDir, 'locale')
  if (existsSync(localeDir)) {
    for (const entry of readdirSync(localeDir, { withFileTypes: true })) {
      if (entry.isFile() && entry.name.endsWith('.json')) {
        rels.push(join('locale', entry.name))
      }
    }
  }
  const filesList = Array.isArray(pkg?.files) ? pkg.files.filter((x) => typeof x === 'string') : null
  const libSubdirAllowed = (subdir) => {
    if (subdir === 'types') return false
    if (!filesList) return true
    return filesList.some((pat) => {
      const clean = pat.replace(/^\.\//, '')
      return (
        clean === 'lib' ||
        clean === 'lib/' ||
        clean.startsWith('lib/*') ||
        clean === `lib/${subdir}` ||
        clean.startsWith(`lib/${subdir}/`)
      )
    })
  }
  const libDir = join(srcDir, 'lib')
  if (existsSync(libDir)) {
    const walk = (absDir, relPrefix) => {
      for (const entry of readdirSync(absDir, { withFileTypes: true })) {
        if (entry.isDirectory() && relPrefix === 'lib' && !libSubdirAllowed(entry.name)) continue
        const abs = join(absDir, entry.name)
        const rel = join(relPrefix, entry.name)
        if (entry.isDirectory()) {
          walk(abs, rel)
        } else if (entry.isFile() && (entry.name.endsWith('.js') || entry.name.endsWith('.mjs'))) {
          rels.push(rel)
        }
      }
    }
    walk(libDir, 'lib')
  }
  return rels
}

function checkBuildComplete(srcDir) {
  const pkgPath = join(srcDir, 'package.json')
  if (!existsSync(pkgPath)) return 'missing package.json'
  const pkg = JSON.parse(readFileSync(pkgPath, 'utf8'))
  const required = []
  if (typeof pkg.main === 'string') required.push(pkg.main)
  const clientExport = pkg.exports?.['./client']
  const clientEntry = typeof clientExport === 'string' ? clientExport : clientExport?.default
  if (typeof clientEntry === 'string') required.push(clientEntry)
  for (const rel of required) {
    if (!existsSync(join(srcDir, rel))) {
      return `incomplete build (missing ${rel})`
    }
  }
  return null
}

function detectStaleReason(srcDir, installedDir) {
  if (!existsSync(installedDir)) return 'not installed yet'
  const pkg = JSON.parse(readFileSync(join(srcDir, 'package.json'), 'utf8'))
  const tracked = collectTrackedRelPaths(srcDir, pkg)
  for (const rel of tracked) {
    const srcPath = join(srcDir, rel)
    const dstPath = join(installedDir, rel)
    if (!existsSync(dstPath)) return `new file ${rel}`
    const s = statSync(srcPath)
    const d = statSync(dstPath)
    if (s.ino !== d.ino && (s.size !== d.size || Math.trunc(s.mtimeMs) !== Math.trunc(d.mtimeMs))) {
      return `changed ${rel}`
    }
    if (s.ino !== d.ino) {
      return `rebuilt inode ${rel}`
    }
  }
  return null
}

function main() {
  const opts = parseArgs(process.argv.slice(2))
  if (opts.help) {
    printHelp()
    return
  }

  const dshHome = resolveDshHome(opts)
  const profileDir = join(dshHome, 'profiles', opts.profile)
  const profilePkgPath = join(profileDir, 'package.json')
  const pnpmBin = opts.pnpm || process.env.DSH_PNPM_BIN || (process.platform === 'win32' ? 'pnpm.cmd' : 'pnpm')

  if (!existsSync(profilePkgPath)) {
    if (opts.dryRun) console.log(`[sync-file-plugins] profile not initialized yet (${profilePkgPath})`)
    return
  }

  const profilePkg = JSON.parse(readFileSync(profilePkgPath, 'utf8'))
  const deps = profilePkg.dependencies || {}

  const stale = []
  for (const [pkgName, spec] of Object.entries(deps)) {
    if (typeof spec !== 'string' || !spec.startsWith('file:')) continue
    const rawTarget = spec.slice('file:'.length)
    const srcDir = resolve(profileDir, rawTarget)
    if (!existsSync(srcDir)) {
      console.warn(`[sync-file-plugins] skip ${pkgName}: source dir not found (${srcDir})`)
      continue
    }
    const incomplete = checkBuildComplete(srcDir)
    if (incomplete) {
      console.warn(`[sync-file-plugins] skip ${pkgName}: ${incomplete}`)
      continue
    }
    const installedDir = join(profileDir, 'node_modules', ...pkgName.split('/'))
    const reason = detectStaleReason(srcDir, installedDir)
    if (reason) stale.push({ pkgName, reason })
  }

  if (stale.length === 0) {
    if (opts.dryRun) console.log(`[sync-file-plugins] all file: deps up to date (${profileDir})`)
    return
  }

  const summary = stale.map((item) => `${item.pkgName} (${item.reason})`).join(', ')
  console.log(`[sync-file-plugins] syncing stale file: deps: ${summary}`)
  if (opts.dryRun) return

  const env = { ...process.env, COREPACK_ENABLE_DOWNLOAD_PROMPT: '0' }
  try {
    execFileSync(pnpmBin, ['install', '--offline'], {
      cwd: profileDir,
      env,
      stdio: 'inherit',
    })
  } catch {
    console.warn('[sync-file-plugins] offline install failed, retrying online pnpm install...')
    execFileSync(pnpmBin, ['install'], {
      cwd: profileDir,
      env,
      stdio: 'inherit',
    })
  }
  console.log('[sync-file-plugins] sync complete')
}

try {
  main()
} catch (error) {
  console.error(`[sync-file-plugins] warning: ${error instanceof Error ? error.message : String(error)}`)
  if (process.argv.includes('--strict')) process.exit(1)
}
