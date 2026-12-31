---
name: dsh-manage-plugin-changes
description: Use when adding, installing, extracting, upgrading, removing, rolling back, or diagnosing an out-of-tree DeepSeek Harness plugin, including its profile Bundle, Host patches, generated catalogs, browser client, build artifacts, intent package, or managed Web deployment.
---

# Manage DeepSeek Harness Plugin Changes

Carry the requested out-of-tree plugin change through affected planes within the authorized scope. A source-only change does not imply permission or a requirement to rebuild artifacts, mutate the profile, or activate the running client. This skill supplies reminders and investigation order, not a universal installer: the plugin's own repository and intent package own its behavior and package-specific commands.

## Establish authority and scope

1. Read the plugin's `AGENTS.md`, package manifests, setup and uninstall scripts, and `.intent/state` when present. Follow the selected protocol and check which realization lock is active or selected; a candidate lock alone does not establish an accepted installation.
2. Identify the requested operation: add, upgrade, maintain after a Harness change, extract from Harness, remove, rollback, or diagnose. Recover the intended behavior and existing authority from the request and current map. LOG, STATE and LOCK have separate purposes: an implementation repair under unchanged intent needs focused evidence, but no mandatory LOG, STATE revision or LOCK. Preserve a source record when its decision or checked lesson will matter again; improve STATE when meaning or a reusable route changes; retain a realization only for an actual handoff, recovery or acceptance purpose.
3. Inspect both repositories' worktrees and exact revisions. Preserve unrelated changes. Determine which files the plugin owns, which existing Harness files it patches, and which generated files merely project those sources. When the plugin records an ownership receipt, check its patch digest, recorded Host revision, locators, and completion state before deciding that setup or reversal is safe.

## Map the affected planes

Check each plane that the operation can reach; omit a plane only after establishing that it is unaffected.

- **Package and resolution:** package name, `exports`, peer and development dependencies, `dsh.bundle.patch`, `dsh.client`, local `link:` or `file:` specifications, workspace symlinks, and the profile's installed dependency.
- **Host contribution:** patch hunks, ownership receipts, API or slot declarations, Typert Host and Remote descriptions, and extension registrations. An uninstall may reverse only the exact contribution still owned by its receipt; preserve drifted or third-party edits and report the conflict.
- **Generated output:** Cordis API and client catalogs, Typert artifacts, declarations, browser bundles, and package `lib/`. Regenerate from current sources after either adding or removing a contribution.
- **Profile composition:** the installed Bundle list and profile/home patch layers. Read `<harness>/apps/cli/reference/README.md`; later patch layers replace a targeted row's complete `config` rather than deep-merging it. Keep machine-local credentials and overrides outside public plugin repositories.
- **Running client:** browser boot entries, Remote method and namespace ownership, layout or slot registrations, and disposer behavior. A Host source removal does not remove ignored build output, and a Git reset does not prove `lib/` is current.

For Client or Remote changes, follow the Host-before-Client order in `<harness>/docs/development.md`. Read `<harness>/docs/architecture.md` before changing `packages/`, and `<harness>/docs/defensive-patterns.md` before changing registration, teardown, watchers, or process lifecycle.

## Choose the risk tier before mutating the live profile

Before any write to the managed profile or an active linked checkout, classify the operation. Use the same low-risk boundary as `dsh-self-modify`. The tier decides whether a private Home probe is required; it does not replace the cheap post-commit gates below. Respect the user's specified validation scope, including an explicit request not to run tests. Report omitted checks and unresolved risks accurately; a source commit does not clear those risks or justify live-profile mutation or activation.

**High-risk (private Home probe required before touching the live profile):**

- first install, reinstall, or Bundle membership change for a package that the running Host must resolve at boot;
- any edit that can leave `package.json` Bundle/dependency rows without a matching lockfile or `node_modules` entry (hand-edited profile JSON is in this tier until proven otherwise);
- unknown plugins, Host patches that affect boot/composition, or recovery after a mixed-state / restart-loop incident;
- Client changes that affect startup, bundle loading, protocols, or runtime integration.

**Low-risk (no private Home or real-browser probe required; still use atomic profile transactions and cheap gates for profile mutations):**

- rebuild of an already-resolved, already-bundled plugin whose package identity, exports, and Bundle row are unchanged, with no startup, bundle-loading, protocol, or runtime-integration change;
- Client-only CSS / presentation tweaks within that same boundary;
- read-only diagnosis.

Never use the systemd-owned process, nginx 502 recovery, or “restart and see” as the checking strategy. Do not restart, stop, or bounce the managed service unless the user explicitly authorizes activation.

## Prepare the change

1. When profile composition or runtime resolution affects the requested change, inspect the real profile with the configuration dump and `dsh plugin --profile <name> why <package>` to distinguish a declared dependency, a resolved checkout, Bundle membership, and the final composed rows. Reuse still-applicable evidence for confirmed low-risk source-only work. Retain relevant composition evidence as the recovery baseline; a read-only investigation does not authorize setup, removal, rebuild, or restart.
2. Prefer the plugin's owned build / setup / uninstall commands when they themselves call `dsh plugin` (or equivalent) so dependency, lockfile, `node_modules`, and Bundle membership move together. Refuse hand-editing `package.json` then hoping a later `pnpm install` finishes — that is the half-install failure mode (Bundle declared, package unresolved, Host exits, systemd loops).
3. Inspect native Host capabilities before selecting source adaptations. Reuse a compatible existing contribution where appropriate; for an incompatible target, follow the package's clean-reconstruction policy and synthesize from current STATE and target capabilities. An old installer's revision guard remains a limit of that tool until its replacement is verified, not a permanent limit of the desired effect. Keep ownership receipts truthful when their recorded contributions change; this does not require creating or resealing a realization LOCK.
4. Treat a mixed state left by an earlier partial setup or uninstall as an input problem to resolve before any new install. Re-inspect the profile, Host tree, generated outputs, and receipt; reconcile or remove the broken Bundle row before adding again. Do not assume the preceding steps rolled back.
5. Never fix duplicate registrations by weakening uniqueness checks or removing the surviving owner's lifecycle registration. Find every served owner and remove the stale or unintended contribution at its source.

## High-risk preflight (private Home only)

When the tier is high-risk, prove boot composition away from the managed service before mutating the live profile. If the user's validation scope excludes a required preflight check, preserve the isolation boundary and report the unresolved risk; do not treat the omitted check as passing.

1. Build the plugin and any Harness Host patches in candidate checkouts that the running profile does not currently resolve when those writes would be visible to a live linked install. For an already-linked active package, prefer a separate candidate path or accept that Client HMR / the artifact server may observe in-place rebuilds even without a service restart.
2. Create a private temporary `DSH_HOME` and reproduce the target profile's package set, Bundle membership, profile patch, home patch, and other boot inputs needed by the plugin. A fresh stock profile is not compatibility evidence because it omits conflicts with installed plugins. Keep sessions and unrelated runtime data out of the probe; inspect package lifecycle scripts before installation because they are not confined by `DSH_HOME`.
3. In the temporary Home, run `dsh plugin --profile <name> add <absolute-candidate-path>` (or the plugin's owned installer pointed at that Home), then inspect `why`, lockfile, `node_modules`, Bundle membership, and `--dump-config`.
4. Cold-start the exact candidate Harness outside systemd against the temporary Home on loopback with an OS-assigned port (`dsh web --no-open --host 127.0.0.1 --port 0` or the equivalent source launcher). Isolate the invocation directory too when its `.env` or `.agents` content would affect boot. Manage and terminate only this probe process.
5. Load the probe URL when Client behavior is in scope. Require the application to become ready; the candidate entry to appear exactly once in `window.__DSH_BOOT__`; its Client URL to load; and no relevant `pageerror`, failed request, console error, loader failure, pending injection, or visible plugin-failure UI. Exercise STATE-owned acceptance when startup alone cannot prove the change.
6. If any preflight stage fails, leave the real profile and managed service untouched, preserve the first useful failure evidence, report the failed plane, and stop.

Private-Home success proves “this package set can resolve and boot.” It is not semantic acceptance and not permission to skip the live-profile cheap gates.

## Commit to the real profile

> **Live `cordis.patch.yml` & explicit activation boundary:** Under `hmr.confirmBeforeApply: true` on the current engine, writes to profile/home patches and the profile manifest only record drift notifications and do NOT auto-recompose the running tree; Plugin Manager returns `restart-required`/`no-hmr` and Config Editor refuses to hitchhike unrelated drift. However, older engine generations and `confirmBeforeApply: false` dev mode can still recompose immediately, and lazy imports or direct disk reads can still observe writes to live linked artifacts. Always confirm the active engine revision and ensure `package.json`, lockfile, and `node_modules` remain consistent and backed up before mutating live deployment files. Also check `--dump-config` for preset-scoped tools (such as `tool-fs`, which Web App mounts inside `preset-standard`/`preset-ptc`/`preset-cordis` rather than the host plane, while `preset-minimal` and `preset-actor` intentionally omit them).

1. Apply the same `dsh plugin --profile <name> …` operation (or owned installer that wraps it) to the real profile from the validated path. Local-path adds must use the intended absolute checkout.
2. Immediately run the cheap post-commit gates. Any failure means mixed state: stop, reconcile, and do not claim success.
3. Activate explicitly using the right scope (saving, building, previewing, applying, and rolling out are distinct actions; never use `systemctl restart` without explicit user authorization):
   - **Explicit in-place replacement (verified replaceable unit):** for `link:` plugins (or after syncing `file:` plugins via `sync-file-plugins.mjs` / profile `pnpm install`), run `kernel_update(action="probe")` → `preview` → `apply` passing both the observed `planId` and exact nonempty `selectedChangeIds`. Re-probe and re-preview if files drift. Never assume a partial selection silently widens into a rollout.
   - **Explicit whole-generation rollout (profile composition, core, or any change without a safe in-process replacement):** when `kernel_update(action="status")` reports `gateway=on` with `allowRollout=true`, the agent may explicitly invoke zero-disconnect `kernel_update(action="rollout")` after verifying the full deployment (launches a fresh generation while draining the old one cleanly). Otherwise, report the change as installed on disk and pending the next rollout or externally managed restart.

### Cheap post-commit gates (always)

After every profile-mutating operation — high-risk or low-risk — require all of the following for each touched package before reporting success:

1. `dsh plugin --profile <name> why <package>` shows the intended dependency specifier and resolution target.
2. The profile `pnpm-lock.yaml` names the package with that specifier (no Bundle-only ghost).
3. `node_modules` contains the expected install (symlink or package) and resolves to the intended checkout when using `link:` / `file:`.
4. `dsh.profile.bundles` (and `--dump-config` composed rows) contain the package exactly when it should load at boot, and omit it when it should not.
5. Owned Host markers / receipts still match the tree when the operation claimed to apply or reverse a patch.

A `package.json` dependency or Bundle row without lockfile + `node_modules` is a failed install, not a partial success. Prefer removing or reconciling the ghost Bundle row before any restart discussion.

## Verify planes still in scope

Select evidence for the changed planes rather than treating a successful build or `dsh plugin` exit as installation proof.

1. Select checks for the affected surface and respect the user's testing scope. Low-risk Client presentation changes can use cheap static checks, a targeted build, or manual observation. Build when artifacts need regeneration; retain useful external-contract and mechanical-integrity checks without routinely adding or running product-behavior suites. Confirmed intent belongs in the plugin's STATE. For interactions easier to check by hand, give a short manual observation and report it as unverified until actually observed.
2. Inspect newly generated or built artifacts for removed names and stale paths. For a browser Remote, scan the served boot entries and require one intended owner for every direct method or namespace.
3. After an authorized activation, verify the affected running surface at proportionate cost. When checking browser loading, use a cold load and inspect relevant errors; do not require browser automation for every repair. Plugin combo URLs may be immutable-cached by `rev`; a soft reload after rebuilding `lib/client.js` is not proof the new artifact is running.
4. Before a Harness push, use its `dsh-pre-push-checks` workflow to select evidence. Verify external repositories with their own instructions before their pushes.

Report the exact plugin and Harness revisions, intent/realization status, risk tier, whether a private Home probe ran, changed ownership, real-profile operations, cheap-gate results, probe result when applicable, commands run, observed browser result, activation status, and any plane not covered. Do not claim semantic acceptance from build, digest, structural validation, or successful loading alone.
