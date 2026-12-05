# MarkCode → upstream port triage

- **Draft branch:** `markcode-port-draft` in `nkyang10/opencode`
- **Base:** `upstream/dev` @ `5b2875caf8` (2026-12-05, v2.4.5 line)
- **Fork source:** `dev` @ `e556cb28ce` (fork diverged from upstream at `9a53565790`, 2026-09-19)
- **Fork commits to review:** 180 (162 replayable; 15 already upstream)
- **Key upstream restructure:** `packages/opencode` was deleted and split into `packages/cli` + `packages/server`; web UI serving moved to `packages/cli/src/services/web-ui.ts`; `packages/app` was redesigned. A per-commit rebase is therefore a port, not a merge.

## Verdict legend

| Verdict | Meaning |
| --- | --- |
| **MIGRATE** | Unique fork feature; port it onto upstream. |
| **ADAPT** | Feature still wanted, but upstream's architecture/implementation changed; re-implement on top of upstream. |
| **SUPERSEDED** | Upstream now ships an equivalent; drop the fork code and use upstream. |
| **DROP** | Obsolete or redundant on the new base; do not port. |
| **VERIFY** | Looks superseded but needs a runtime/UX check before dropping. |

## Summary

| # | Feature (fork) | Verdict | Upstream implementation now |
| --- | --- | --- | --- |
| 1 | FE-001 login landing page + persistent cookie auth | **MIGRATE** | None. Basic auth only: `packages/server/src/auth.ts`, `packages/server/src/middleware/authorization.ts` |
| 2 | FE-002 `/file` + `/find/file` 500 guard | **DROP / VERIFY** | `packages/server/src/handlers/fs.ts` now maps `FileSystem.*` errors; old handler deleted |
| 3 | FE-003 foreground re-sync, stale busy status, SSE watchdog | **ADAPT / VERIFY** | `packages/app/src/runtime/server/*`, session stream/state machines |
| 4 | FE-004 `@pierre/trees` folder explorer | **SUPERSEDED** | `packages/app/src/workspaces/selection/tree-machine.ts`, `packages/app/src/new-session/workspace/selector.tsx`, `packages/gui-plugins/src/file/list.tsx` |
| 5 | FE-005 web push notifications | **SUPERSEDED** | `packages/core/src/push/{crypto,list,sender,watcher}.ts`, `packages/server/src/handlers/push.ts` |
| 6 | FE-006 session-list subtitle | **SUPERSEDED** | `packages/app/src/home/*`, `packages/app/src/sessions/*` |
| 7 | FE-007 mobile multi-line Home session row | **SUPERSEDED** | `packages/app/src/home/machine.ts`, `home/model.ts` |
| 8 | FE-009 drag-down tab action menu | **SUPERSEDED** | `packages/app/src/shell/tabs/*` |
| 9 | FE-012 right-click Rename / Close Tab | **SUPERSEDED** | `packages/app/src/shell/tabs/*` |
| 10 | FE-014 DEV titlebar dropdown / debug tools | **ADAPT** | `packages/app/src/shell/titlebar/*`; debug/config surfaces moved |
| 11 | FE-017 compact + new-session tab lifecycle | **SUPERSEDED** | `packages/app/src/shell/tabs/tabs`, `DraftTab`, `packages/app/src/new-session/*` |
| 12 | FE-018 touch Enter = newline | **SUPERSEDED** | `packages/app/src/composer/composer-touch.lab.tsx`, composer editor |
| 13 | FE-019 per-user RSS notification feed | **MIGRATE** | None (no RSS in upstream) |
| 14 | FE-020 every opened folder is a project | **SUPERSEDED** | `packages/app/src/home/projects/*`, `project.add` + directories, `project_directories` migration |
| 15 | FE-021/022 turn progress + Thinking counters | **ADAPT / VERIFY** | `packages/app/src/session/timeline/*`, `settings.timeline.category.thinking` |
| 16 | FE-023/024 Admin settings (global config writes) | **ADAPT** | New settings tree `packages/app/src/settings/*`; global config write path in core/server |
| 17 | FE-025 diff-summary collapse | **ADAPT / VERIFY** | `packages/session-ui/*`, `packages/app/src/session/timeline/*` |
| 18 | FE-026 desktop web-UI autostart | **MIGRATE / ADAPT** | Desktop sidecar exists (`packages/desktop/src/main/service/sidecar-*`) but no web autostart |
| 19 | FE-027 window title agent-tab counter | **ADAPT** | `packages/app/src/shell/tabs/*`; no `document.title` counter upstream |
| 20 | FE-028/122 commentary panel, narration, TTS, voice picker | **ADAPT / PARTIAL** | Upstream now has a voice assistant: `packages/app/src/voice/*`, `packages/server/src/handlers/voice.ts`, `packages/core/src/voice`, speech protocols in `packages/ai/src/protocols/*-speech.ts` |
| 21 | FE-030 folder picker create-folder | **SUPERSEDED** | `packages/app/src/new-session/workspace/*`, workspaces selection |
| 22 | FE-031 restart hold + resume cut-off turn | **SUPERSEDED / ADAPT** | `packages/core/src/session/execution/restart.ts`, `packages/app/src/session/handoff.ts`, `packages/server/src/handlers/persistent-pty-handoff.ts`, `packages/cli/src/commands/handlers/service/restart.ts`, migration `inbox_wake_on_restart` |
| 23 | Web-server drain + successor handoff | **SUPERSEDED / ADAPT** | Machine drain/restart: `packages/core/src/machine/driver.ts`; `packages/core/src/codemode/handoff-signal.ts` |
| 24 | Idle web-server restart to reclaim memory | **MIGRATE** | None |
| 25 | `show_image` tool + screenshot tool + capture skill + image viewer | **MIGRATE** | No `show_image`/`screenshot` tool; upstream has `image-generate`/`video-generate` only (`packages/core/src/tool/plugin/*`) |
| 26 | Session identity headers (`x-opencode-session`) | **SUPERSEDED** | `packages/core/src/session/model-request.ts` sends `x-opencode-session-id` / `x-opencode-session` |
| 27 | Context-size alias resolution | **SUPERSEDED / ADAPT** | `packages/core/src/session/model-request.ts`, `packages/core/src/session/usage.ts` |
| 28 | `UPSTREAM_VERSION` wire hack for Zen gate | **DROP** | Base is already v2.4.5; real User-Agent satisfies the gate (`App.useragent`, `Script.version`) |
| 29 | Version stamping / `release.ts` / `OPENCODE_VERSION` | **ADAPT** | `packages/script/src/index.ts` (`Script.version` / `Script.channel`); package layout changed |
| 30 | MarkCode rebrand (READMEs, CLI/TUI art) | **MIGRATE** | Upstream is “opencode”; branding only |
| 31 | Build/deploy scripts (Windows installer, deploy logs, embedded UI) | **ADAPT** | New layout: `packages/cli`, `packages/server`, `packages/app`; `packages/cli/src/services/web-ui.ts` |
| 32 | Cherry-picked upstream commits (15) | **DROP** | Already in upstream |
| 33 | Serper search / dismissible notices / host maintenance | **ADAPT / VERIFY** | `packages/core/src/tool/plugin/websearch.ts`; notice/maintenance surfaces may differ |
| 34 | Home Skills tab | **SUPERSEDED / ADAPT** | `packages/server/src/handlers/skill.ts`, `packages/core/src/plugin/skill.ts`, settings extensions |
| 35 | Home sessions AJAX pagination | **SUPERSEDED** | `packages/app/src/home/*`, session queries |

## Migrate first (unique value, lowest conflict)

These are the features upstream does **not** have. Port them onto the draft branch in this order:

1. **FE-001 login + cookie auth** (`f03f8857c2`) — port `loginPageHTML`/`loginSubmit`/`logout` and the `oc_creds` cookie helpers into `packages/server/src/login.ts` + `packages/server/src/middleware/authorization.ts`; wire `/login` + `/logout` into the web UI router in `packages/cli/src/services/web-ui.ts`. Upstream auth remains `packages/server/src/auth.ts`.
2. **FE-019 RSS feed** (`89f2cf0f05`, `ab47c380d4`) — add the feed route to `packages/server` and the row to `packages/app/src/settings/notifications/notifications.tsx`. Keep the `HttpServerRequest.toURL` origin fix.
3. **`show_image` + screenshot tools** (`25c352af56`, `7ee8fdb499`, `4071397bd8`, `d48df384e0`, `d562bd78c3`, `5c71ec6e70`, `7825382e38`, `71dff1e9f4`, `6ad905651d`, `71df05d4b1`, `1a351a75fc`) — add tools under `packages/core/src/tool/plugin/` and the image viewer in the timeline; follow upstream's `image-generate`/media conventions.
4. **Idle web-server restart** (`8a62be2d98`) — add `server.webui.idleRestartSeconds` + `packages/cli/src/cli/web-idle.ts` equivalent on top of upstream's `ServerMaintenance`/machine restart.
5. **Desktop web-UI autostart** (`a9029ff69e`, `75e5c772a4`) — adapt to `packages/desktop/src/main/service/sidecar-*` (no `webuiAutoStart` upstream).
6. **Admin settings** (`d78e8f42e4`) — re-implement the global-config rows inside upstream's new `packages/app/src/settings/*` tree; keep “patch only the changed leaf” and “save disposes instances”.
7. **MarkCode rebrand** (`f0942795d8`, `cbfc738196`, `f2fe4cd00a`) — branding only; do last so it does not fight upstream text.
8. **Commentary/narration** (`412984d1b8`…`99ae79490c`) — only the unique TTS narration panel + voice picker; **obey upstream's voice assistant** (`packages/app/src/voice/*`, `packages/server/src/handlers/voice.ts`) where they overlap.

## Cannot migrate as-is (re-implement or drop)

- **Settings v1/v2 + responsive nav** (`fa41da0c96`, `71c73a0d05`, `f3db84084a`) — upstream replaced the settings architecture (`packages/app/src/settings/*`). Drop the old components; re-implement Admin/RSS rows there.
- **Old HTTP API route files** (`f03f8857c2` parts, FE-002) — `packages/opencode/src/server/routes/instance/httpapi/*` no longer exists; use `packages/server/src/handlers/*` and `packages/server/src/routes.ts`.
- **Old app home/session/tab views** (FE-004/006/007/009/012/017/018/020/030) — upstream rewrote `packages/app` (`home/*`, `shell/tabs/*`, `new-session/*`, `workspaces/*`). Re-implement only the UX deltas that survive the redesign.
- **Drain/successor/restart/resume** (FE-031) — upstream has its own machine drain/restart, session execution restart, PTY handoff, and inbox wake-on-restart. Drop `successor.ts`; adapt the “restart window” UX only if upstream lacks it.
- **Session identity headers** (`d0ad34bdfe`, `e556cb28ce`) — already implemented upstream in `model-request.ts`.
- **`UPSTREAM_VERSION`** (`b05e57b22a`) — unnecessary on a v2.4.5 base.
- **Cherry-picked upstream commits** — already present.

## Superseded by upstream (drop fork code, keep upstream)

- Web push (`packages/core/src/push/*`), skills (`skill.ts` handler/plugin), folder explorer/workspace selector, project folders, draft tabs, home pagination, touch composer, session identity, turn progress (verify), version-gate hack, and all 15 upstream cherry-picks.

## Notes / verification needed

- **FE-002**: confirm the `/file` + `/find/file` 500 no longer reproduces on upstream's `fs.ts` before porting the guard.
- **FE-003 / FE-021 / FE-025**: verify against upstream's new timeline/stream state machines; port only the missing UX.
- **Commentary**: upstream's `voice` is a live voice assistant with spoken session commentary; the fork's panel narrates agent activity via TTS. Treat as partial overlap; do not duplicate upstream's voice transport.
- **Serper**: upstream has a `websearch` tool; confirm whether Serper is still a supported provider before porting the fork's config.
- **Build/versioning**: the fork's scripts assume `packages/opencode`; update to `packages/cli`/`packages/server` and upstream's `Script.version`/`Script.channel` before packaging.

## Suggested migration order

1. Branch baseline builds (`bun install`, `bun typecheck`).
2. Core/server unique features: login → RSS → idle restart → show_image/screenshot.
3. App unique features: image viewer → Admin settings → commentary/narration (on upstream voice).
4. Desktop autostart + build/deploy scripts.
5. Rebrand last.
6. Per-feature verification: typecheck + targeted tests + live web UI check.
