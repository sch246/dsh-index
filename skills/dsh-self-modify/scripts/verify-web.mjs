#!/usr/bin/env node
/**
 * Real-browser acceptance check for a running DeepSeek Harness Web instance.
 *
 * Loads the URL in headless Chromium and requires: the shell to render, every
 * expected client plugin to appear exactly once in `window.__DSH_BOOT__` with a
 * loadable bundle, and no page error, console error or failed request. Optional
 * CSS selectors assert feature-specific DOM.
 *
 * @example
 * node verify-web.mjs --url http://127.0.0.1:33001/ \
 *   --expect @dsh-external/dsh-file-viewer --select '.dsh-resource-markdown'
 */

import { existsSync, readdirSync } from 'node:fs'
import { createRequire } from 'node:module'
import { join } from 'node:path'

const require = createRequire(import.meta.url)

/** @returns Playwright module from `DSH_PLAYWRIGHT`, the harness pnpm store, or a plain install. */
function loadPlaywright() {
  const candidates = []
  if (process.env.DSH_PLAYWRIGHT !== undefined) candidates.push(process.env.DSH_PLAYWRIGHT)
  const moduleRoots = [
    process.env.DSH_HARNESS_MODULES,
    join(process.cwd(), 'node_modules'),
  ].filter(Boolean)
  for (const harnessModules of moduleRoots) {
    const store = join(harnessModules, '.pnpm')
    if (existsSync(store)) {
      for (const entry of readdirSync(store).filter(name => name.startsWith('playwright@'))) {
        candidates.push(join(store, entry, 'node_modules', 'playwright'))
      }
    }
    candidates.push(join(harnessModules, 'playwright'))
  }
  candidates.push('playwright', 'playwright-core')
  for (const candidate of candidates) {
    // A missing candidate is expected while probing; the next one is tried.
    try { return require(candidate) } catch { /* keep looking */ }
  }
  throw new Error('verify-web: playwright not found; set DSH_PLAYWRIGHT or DSH_HARNESS_MODULES')
}

const argv = process.argv.slice(2)
function take(flag) {
  const index = argv.indexOf(flag)
  return index === -1 ? undefined : argv.splice(index, 2)[1]
}
function takeAll(flag) {
  const values = []
  for (;;) {
    const value = take(flag)
    if (value === undefined) return values
    values.push(value)
  }
}

const url = take('--url')
const expected = takeAll('--expect')
const selectors = takeAll('--select')
const screenshot = take('--screenshot')
const timeout = Number(take('--timeout') ?? 60_000)
const strictHttp = argv.includes('--strict-http')
const dumpBoot = argv.includes('--dump-boot')

if (url === undefined || argv.some(token => token.startsWith('--') && !['--strict-http', '--dump-boot'].includes(token))) {
  console.error('usage: verify-web.mjs --url <url> [--expect <plugin-id>]... [--select <css>]... [--screenshot <png>] [--timeout <ms>] [--strict-http] [--dump-boot]')
  process.exit(2)
}

const problems = []
const warnings = []
const { chromium } = loadPlaywright()
const browser = await chromium.launch({ headless: true })
const page = await browser.newPage()

page.on('pageerror', error => { problems.push(`pageerror: ${error.message}`) })
page.on('console', message => {
  if (message.type() === 'error') problems.push(`console error: ${message.text()}`)
})
page.on('requestfailed', request => {
  const text = `requestfailed: ${request.url()} ${request.failure()?.errorText ?? ''}`
  if (request.failure()?.errorText === 'net::ERR_ABORTED') warnings.push(text)
  else problems.push(text)
})
page.on('response', response => {
  const status = response.status()
  if (status < 400) return
  if (new URL(response.url()).origin !== new URL(url).origin) return
  const text = `http ${status}: ${response.url()}`
  if (strictHttp) problems.push(text)
  else warnings.push(text)
})

let boot
try {
  await page.goto(url, { waitUntil: 'load', timeout })
  await page.waitForFunction(
    () => Array.isArray(globalThis.__DSH_BOOT__?.entries) && globalThis.__DSH_BOOT__.entries.length > 0,
    undefined,
    { timeout },
  )
  await page.waitForFunction(
    () => (document.querySelector('#root')?.childElementCount ?? 0) > 0,
    undefined,
    { timeout },
  )
  boot = await page.evaluate(() => globalThis.__DSH_BOOT__)

  const ids = boot.entries.map(entry => entry.id)
  for (const id of expected) {
    const matches = boot.entries.filter(entry => entry.id === id)
    if (matches.length !== 1) {
      problems.push(`boot entry ${id}: expected exactly 1, found ${matches.length}`)
      continue
    }
    const entry = matches[0]
    const absolute = new URL(entry.url, url).toString()
    const response = await page.request.get(absolute)
    const body = response.ok() ? await response.text() : ''
    if (!response.ok() || body.length === 0) {
      problems.push(`client bundle ${id}: ${response.status()} ${body.length} bytes from ${absolute}`)
    }
    for (const dependency of entry.inject ?? []) {
      if (!ids.includes(dependency)) warnings.push(`boot entry ${id} injects missing ${dependency}`)
    }
  }

  for (const selector of selectors) {
    // The selector may appear after first paint; wait instead of sampling once.
    try { await page.waitForSelector(selector, { state: 'attached', timeout }) } catch { problems.push(`selector missing: ${selector}`) }
  }

  if (screenshot !== undefined) await page.screenshot({ path: screenshot, fullPage: false })
} finally {
  await browser.close()
}

if (dumpBoot && boot !== undefined) {
  console.log(JSON.stringify({ rev: boot.rev, entries: boot.entries.map(entry => ({ id: entry.id, url: entry.url })) }, null, 2))
}
for (const warning of warnings) console.log(`WARN ${warning}`)
for (const problem of problems) console.error(`FAIL ${problem}`)
console.log(JSON.stringify({
  url,
  bootRev: boot?.rev,
  entries: boot?.entries.length ?? 0,
  expected: expected.length,
  selectors: selectors.length,
  warnings: warnings.length,
  problems: problems.length,
}))
if (problems.length > 0) process.exit(1)
console.log('verify-web: OK')
