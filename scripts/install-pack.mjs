#!/usr/bin/env node
/**
 * Assemble a DeepSeek Harness modpack instance from `manifest.json` + optional
 * local developer overrides (`pack.local.json`).
 *
 * Works identically for:
 * - End users (pure runtime): clones core + tier plugins into <root>/engines & <root>/plugins
 * - Developers (dev overlay): points selected engine/plugins at existing local git repos via
 *   `pack.local.json` or `--override id=/path/to/repo`, without touching their git working trees
 */
import { execFileSync } from 'node:child_process'
import { existsSync, lstatSync, mkdirSync, readFileSync, symlinkSync, unlinkSync } from 'node:fs'
import { dirname, isAbsolute, join, relative, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const __dirname = dirname(fileURLToPath(import.meta.url))
const INDEX_ROOT = resolve(__dirname, '..')
const PNPM = process.env.DSH_PNPM_BIN || (process.platform === 'win32' ? 'pnpm.cmd' : 'pnpm')
const TIER_ORDER = { L1: 1, L2: 2, L3: 3, all: 3 }

function printHelp() {
  console.log(`Usage: install-pack.mjs [options]

Assemble or update a DSH modpack instance from manifest.json + optional pack.local.json.

Options:
  --root <dir>            Modpack root (default: parent of dsh-index if structured, else cwd)
  --manifest <file>       Path to manifest.json (default: <dsh-index>/manifest.json)
  --local-config <file>   Path to pack.local.json (default: <root>/pack.local.json if present)
  --instance <name>       Target instance name under <root>/instances/ (default: main)
  --profile <name>        DSH profile name (default: web)
  --tier <L1|L2|L3|all>   Install plugins up to this tier (default: L1)
  --plugins <id1,id2>     Explicit comma-separated plugin IDs (overrides --tier)
  --exclude <id1,id2>     Comma-separated plugin IDs to exclude
  --engine <path|name>    Engine checkout path or directory name under <root>/engines/
  --override <id=path>    Override a plugin's local source directory (repeatable)
  --set-current           Point <root>/instances/current to this instance
  --pull                  Fast-forward pull existing managed git repos when clean
  --no-build              Skip pnpm install / build steps (reuse existing build artifacts)
  --sync-skills           Link DSH host & bundled plugin skills into <instance>/home/skills
  --dry-run               Print planned actions without cloning, building, or modifying files
  -h, --help              Show this help
`)
}

function parseArgs(argv) {
  const opts = {
    root: undefined,
    manifest: join(INDEX_ROOT, 'manifest.json'),
    localConfig: undefined,
    instance: 'main',
    profile: 'web',
    tier: undefined,
    plugins: undefined,
    exclude: [],
    engine: undefined,
    overrides: {},
    setCurrent: false,
    pull: false,
    noBuild: false,
    syncSkills: false,
    dryRun: false,
    help: false,
  }
  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i]
    if (arg === '-h' || arg === '--help') opts.help = true
    else if (arg === '--set-current') opts.setCurrent = true
    else if (arg === '--pull') opts.pull = true
    else if (arg === '--no-build') opts.noBuild = true
    else if (arg === '--sync-skills') opts.syncSkills = true
    else if (arg === '--dry-run') opts.dryRun = true
    else if (arg === '--root') opts.root = argv[++i]
    else if (arg === '--manifest') opts.manifest = argv[++i]
    else if (arg === '--local-config') opts.localConfig = argv[++i]
    else if (arg === '--instance') opts.instance = argv[++i]
    else if (arg === '--profile') opts.profile = argv[++i]
    else if (arg === '--tier') opts.tier = argv[++i]
    else if (arg === '--plugins') opts.plugins = argv[++i].split(',').map((s) => s.trim()).filter(Boolean)
    else if (arg === '--exclude') opts.exclude.push(...argv[++i].split(',').map((s) => s.trim()).filter(Boolean))
    else if (arg === '--engine') opts.engine = argv[++i]
    else if (arg === '--override') {
      const pair = argv[++i]
      const eq = pair.indexOf('=')
      if (eq <= 0) throw new Error(`invalid --override value (expected id=path): ${pair}`)
      opts.overrides[pair.slice(0, eq).trim()] = pair.slice(eq + 1).trim()
    } else {
      throw new Error(`unknown option: ${arg}`)
    }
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

function run(cmd, args, { cwd, env, dryRun, label } = {}) {
  const shown = `${cmd} ${args.join(' ')}`
  if (dryRun) {
    console.log(`[dry-run] ${label ? `${label}: ` : ''}(cwd=${cwd || process.cwd()}) ${shown}`)
    return
  }
  execFileSync(cmd, args, {
    cwd,
    env: { ...process.env, COREPACK_ENABLE_DOWNLOAD_PROMPT: '0', ...env },
    stdio: 'inherit',
  })
}

function ensureSymlink(linkPath, targetPath, { dryRun }) {
  if (dryRun) {
    console.log(`[dry-run] symlink ${linkPath} -> ${targetPath}`)
    return
  }
  mkdirSync(dirname(linkPath), { recursive: true })
  try {
    const stat = lstatSync(linkPath)
    if (stat.isSymbolicLink() || stat.isFile()) unlinkSync(linkPath)
    else throw new Error(`cannot replace existing non-symlink directory at ${linkPath}`)
  } catch (err) {
    if (err?.code !== 'ENOENT') throw err
  }
  symlinkSync(targetPath, linkPath)
}

function resolvePathFrom(baseDir, target) {
  return isAbsolute(target) ? target : resolve(baseDir, target)
}

function isBuiltPackage(pkgDir) {
  const pkgPath = join(pkgDir, 'package.json')
  if (!existsSync(pkgPath)) return false
  const pkg = JSON.parse(readFileSync(pkgPath, 'utf8'))
  const checks = []
  if (typeof pkg.main === 'string') checks.push(pkg.main)
  const clientExp = pkg.exports?.['./client']
  const clientEntry = typeof clientExp === 'string' ? clientExp : clientExp?.default
  if (typeof clientEntry === 'string') checks.push(clientEntry)
  if (checks.length === 0) return true
  return checks.every((rel) => existsSync(join(pkgDir, rel)))
}

function hasBuildScript(dir) {
  const pkgPath = join(dir, 'package.json')
  if (!existsSync(pkgPath)) return false
  const pkg = JSON.parse(readFileSync(pkgPath, 'utf8'))
  return typeof pkg?.scripts?.build === 'string' && pkg.scripts.build.trim().length > 0
}

function ensureGitRepo(repoDir, repoUrl, branch, { pull, dryRun }) {
  if (!existsSync(repoDir)) {
    mkdirSync(dirname(repoDir), { recursive: true })
    const args = ['clone']
    if (branch) args.push('--branch', branch)
    args.push(repoUrl, repoDir)
    run('git', args, { dryRun, label: `clone ${repoUrl}` })
    return { cloned: true }
  }
  if (pull && existsSync(join(repoDir, '.git'))) {
    if (dryRun) {
      console.log(`[dry-run] git pull --ff-only in ${repoDir}`)
    } else {
      const status = execFileSync('git', ['status', '--porcelain'], { cwd: repoDir, encoding: 'utf8' }).trim()
      if (status.length === 0) {
        run('git', ['pull', '--ff-only'], { cwd: repoDir, dryRun })
      } else {
        console.log(`[install-pack] skip git pull (dirty working tree): ${repoDir}`)
      }
    }
  }
  return { cloned: false }
}

function ensureBuilt(repoDir, packageSubdirs, { noBuild, dryRun, isOverride }) {
  if (noBuild) return
  if (dryRun && !existsSync(repoDir)) {
    console.log(`[dry-run] install & build (if scripts.build exists) in ${repoDir}`)
    return
  }
  const allBuilt = packageSubdirs.every((sub) => isBuiltPackage(resolve(repoDir, sub)))
  if (allBuilt && isOverride) return

  if (hasBuildScript(repoDir)) {
    if (!existsSync(join(repoDir, 'node_modules'))) {
      run(PNPM, ['install'], { cwd: repoDir, dryRun, label: `pnpm install (${repoDir})` })
    }
    if (!allBuilt) {
      run(PNPM, ['build'], { cwd: repoDir, dryRun, label: `pnpm build (${repoDir})` })
    }
    return
  }

  for (const sub of packageSubdirs) {
    const pkgDir = resolve(repoDir, sub)
    if (!hasBuildScript(pkgDir) || isBuiltPackage(pkgDir)) continue
    if (!existsSync(join(pkgDir, 'node_modules'))) {
      run(PNPM, ['install'], { cwd: pkgDir, dryRun, label: `pnpm install (${pkgDir})` })
    }
    run(PNPM, ['build'], { cwd: pkgDir, dryRun, label: `pnpm build (${pkgDir})` })
  }
}

function selectPlugins(manifest, opts, localConfig) {
  const excludeSet = new Set([...(localConfig?.defaults?.exclude || []), ...opts.exclude])
  const explicit = opts.plugins ?? (opts.tier ? undefined : localConfig?.defaults?.plugins)
  if (explicit && explicit.length > 0) {
    const byId = new Map(manifest.plugins.map((p) => [p.id, p]))
    return explicit
      .filter((id) => !excludeSet.has(id))
      .map((id) => {
        const found = byId.get(id)
        if (!found) throw new Error(`unknown plugin id in --plugins: ${id}`)
        return found
      })
  }
  const tierName = opts.tier || localConfig?.defaults?.tier || 'L1'
  const maxTier = TIER_ORDER[tierName]
  if (!maxTier) throw new Error(`invalid --tier "${tierName}" (expected L1, L2, L3, or all)`)
  return manifest.plugins.filter((p) => (TIER_ORDER[p.tier] || 99) <= maxTier && !excludeSet.has(p.id))
}

function main() {
  const opts = parseArgs(process.argv.slice(2))
  if (opts.help) {
    printHelp()
    return
  }

  const packRoot = detectPackRoot(opts.root)
  const manifest = JSON.parse(readFileSync(resolve(opts.manifest), 'utf8'))

  const localConfigPath = opts.localConfig
    ? resolve(opts.localConfig)
    : join(packRoot, 'pack.local.json')
  const localConfig = existsSync(localConfigPath)
    ? JSON.parse(readFileSync(localConfigPath, 'utf8'))
    : null

  if (localConfig) {
    console.log(`[install-pack] loaded local dev overlay: ${localConfigPath}`)
  }

  const mergedOverrides = {
    ...(localConfig?.overrides || {}),
    ...opts.overrides,
  }

  // 1. Resolve and prepare engine
  const engineOverride = opts.engine || localConfig?.engine
  let engineDir
  let engineIsOverride = false
  if (engineOverride) {
    const asPath = resolvePathFrom(packRoot, engineOverride)
    const underEngines = join(packRoot, 'engines', engineOverride)
    engineDir = existsSync(asPath) ? asPath : existsSync(underEngines) ? underEngines : asPath
    engineIsOverride = true
  } else {
    engineDir = join(packRoot, 'engines', 'main')
    ensureGitRepo(engineDir, manifest.core.repo, manifest.core.branch, {
      pull: opts.pull,
      dryRun: opts.dryRun,
    })
  }

  const cliBin = join(engineDir, 'apps', 'cli', 'lib', 'bin.js')
  if (!opts.noBuild && !existsSync(cliBin)) {
    if (!existsSync(join(engineDir, 'node_modules'))) {
      run(PNPM, ['install'], { cwd: engineDir, dryRun: opts.dryRun, label: 'install engine deps' })
    }
    run(PNPM, ['build'], { cwd: engineDir, dryRun: opts.dryRun, label: 'build engine' })
  } else if (engineIsOverride && !opts.dryRun && !existsSync(cliBin)) {
    throw new Error(`engine CLI entry missing at ${cliBin}; build the engine or remove --no-build`)
  }

  // 2. Prepare instance layout
  const instanceDir = join(packRoot, 'instances', opts.instance)
  const homeDir = join(instanceDir, 'home')
  if (opts.dryRun) {
    console.log(`[dry-run] mkdir -p ${homeDir}`)
  } else {
    mkdirSync(homeDir, { recursive: true })
  }
  const engineLinkTarget = engineDir.startsWith(packRoot + '/')
    ? relative(instanceDir, engineDir)
    : engineDir
  ensureSymlink(join(instanceDir, 'engine'), engineLinkTarget, { dryRun: opts.dryRun })

  const currentLink = join(packRoot, 'instances', 'current')
  if (opts.setCurrent || !existsSync(currentLink)) {
    ensureSymlink(currentLink, opts.instance, { dryRun: opts.dryRun })
  }

  // 3. Resolve & prepare selected plugins
  const selected = selectPlugins(manifest, opts, localConfig)
  const specs = []
  const bundledSkillDirs = []
  let hasFileDeps = false

  for (const plugin of selected) {
    if (plugin.install === 'npm') {
      const spec = plugin.version ? `${plugin.package}@${plugin.version}` : plugin.package
      specs.push(spec)
      continue
    }

    const overrideRaw = mergedOverrides[plugin.id]
    const isCoreExtension = !overrideRaw && plugin.repo === manifest.core.repo
    let repoDir
    let isOverride = false

    if (overrideRaw) {
      repoDir = resolvePathFrom(packRoot, overrideRaw)
      isOverride = true
      if (!opts.dryRun && !existsSync(repoDir)) {
        throw new Error(`override directory not found for "${plugin.id}": ${repoDir}`)
      }
    } else if (isCoreExtension) {
      repoDir = engineDir
      isOverride = true
    } else {
      repoDir = join(packRoot, 'plugins', plugin.id)
      ensureGitRepo(repoDir, plugin.repo, plugin.branch, {
        pull: opts.pull,
        dryRun: opts.dryRun,
      })
    }

    const pkgSubdirs = plugin.packages || ['.']
    // If an override already points directly at the package dir (contains package.json with dsh field),
    // avoid double-appending subpaths like `packages/<name>`.
    const resolvedPkgDirs = pkgSubdirs.map((sub) => {
      const joined = resolve(repoDir, sub)
      if (existsSync(join(joined, 'package.json'))) return joined
      if (isOverride && pkgSubdirs.length === 1 && existsSync(join(repoDir, 'package.json'))) {
        return repoDir
      }
      return joined
    })

    if (!isCoreExtension) {
      ensureBuilt(repoDir, resolvedPkgDirs.map((d) => relative(repoDir, d) || '.'), {
        noBuild: opts.noBuild,
        dryRun: opts.dryRun,
        isOverride,
      })
    }

    const prefix = plugin.install === 'file' ? 'file:' : 'link:'
    if (plugin.install === 'file') hasFileDeps = true
    for (const pkgDir of resolvedPkgDirs) {
      specs.push(`${prefix}${pkgDir}`)
    }

    if (plugin.bundledSkill && !plugin.bundledSkill.startsWith('runtime')) {
      const skillPath = resolve(repoDir, plugin.bundledSkill)
      bundledSkillDirs.push({ name: skillPath.split('/').pop(), path: skillPath })
    }
  }

  // 4. Mount plugins into instance profile via DSH CLI
  console.log(
    `[install-pack] mounting ${specs.length} package(s) into instance "${opts.instance}" (${homeDir})`,
  )
  if (specs.length > 0) {
    run(
      process.execPath,
      [cliBin, 'plugin', '--profile', opts.profile, 'add', ...specs],
      {
        cwd: engineDir,
        env: { DSH_HOME: homeDir },
        dryRun: opts.dryRun,
        label: 'dsh plugin add',
      },
    )
  }

  if (hasFileDeps) {
    run(
      process.execPath,
      [join(__dirname, 'sync-file-plugins.mjs'), '--dsh-home', homeDir, '--profile', opts.profile],
      { dryRun: opts.dryRun, label: 'sync file: plugins' },
    )
  }

  // 5. Optional skills linking into instance home/skills
  if (opts.syncSkills) {
    const skillsDir = join(homeDir, 'skills')
    if (!opts.dryRun) mkdirSync(skillsDir, { recursive: true })
    for (const skill of manifest.dshHostSkills || []) {
      const src = resolve(INDEX_ROOT, skill.path)
      ensureSymlink(join(skillsDir, skill.name), src, { dryRun: opts.dryRun })
    }
    for (const skill of bundledSkillDirs) {
      if (opts.dryRun || existsSync(skill.path)) {
        ensureSymlink(join(skillsDir, skill.name), skill.path, { dryRun: opts.dryRun })
      }
    }
  }

  console.log(`\n[install-pack] ready!
  Instance : ${instanceDir}
  Engine   : ${engineDir}
  DSH_HOME : ${homeDir}

Next step — start this instance:
  node ${join(__dirname, 'run-instance.mjs')} --root ${packRoot} --instance ${opts.instance} --port 3083
`)
}

try {
  main()
} catch (error) {
  console.error(`[install-pack] error: ${error instanceof Error ? error.message : String(error)}`)
  process.exit(1)
}
