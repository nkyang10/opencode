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
| 1 | FE-001 login landing page + persistent cookie auth | **SUPERSEDED** | Upstream serves the app shell pre-auth and issues signed `opencode_session_<port>` cookies (30-day TTL) with a client sign-in/pairing flow: `packages/cli/src/services/web-ui.ts`, `packages/server/src/auth.ts`, `packages/server/src/middleware/authorization.ts` |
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
| 18 | FE-026 desktop web-UI autostart | **SUPERSEDED / ADAPT** | Upstream uses server connections + pairing (`/auth/connect/<code>`, `packages/desktop/src/main/service/*`); old `web --autostart` no longer applies |
| 19 | FE-027 window title agent-tab counter | **ADAPT** | `packages/app/src/shell/tabs/*`; no `document.title` counter upstream |
| 20 | FE-028/122 commentary panel, narration, TTS, voice picker | **ADAPT / PARTIAL** | Upstream now has a voice assistant: `packages/app/src/voice/*`, `packages/server/src/handlers/voice.ts`, `packages/core/src/voice`, speech protocols in `packages/ai/src/protocols/*-speech.ts` |
| 21 | FE-030 folder picker create-folder | **SUPERSEDED** | `packages/app/src/new-session/workspace/*`, workspaces selection |
| 22 | FE-031 restart hold + resume cut-off turn | **SUPERSEDED / ADAPT** | `packages/core/src/session/execution/restart.ts`, `packages/app/src/session/handoff.ts`, `packages/server/src/handlers/persistent-pty-handoff.ts`, `packages/cli/src/commands/handlers/service/restart.ts`, migration `inbox_wake_on_restart` |
| 23 | Web-server drain + successor handoff | **SUPERSEDED / ADAPT** | Machine drain/restart: `packages/core/src/machine/driver.ts`; `packages/core/src/codemode/handoff-signal.ts` |
| 24 | Idle web-server restart to reclaim memory | **SUPERSEDED / ADAPT** | Upstream suspends idle workspaces (`packages/core/src/workspace.ts`: `idleThreshold` default 20m, `keepWarm`, `suspendIdle`) — different mechanism; do not restart the server |
| 25 | Screenshot capture tool + capture skill (image read/process is already upstream) | **MIGRATE (capture only)** | No screenshot tool. Image read/process is upstream: `packages/core/src/tool/plugin/read.ts` attaches images/PDFs, `read-filesystem.ts` detects media, `session/runner/to-llm-message.ts` + `packages/ai` send them as context; timeline renders media. `show_image` is redundant with read-tool media rendering |
| 26 | Session identity headers (`x-opencode-session`) | **SUPERSEDED** | `packages/core/src/session/model-request.ts` sends `x-opencode-session-id` / `x-opencode-session` |
| 27 | Context-size alias resolution | **SUPERSEDED / ADAPT** | `packages/core/src/session/model-request.ts`, `packages/core/src/session/usage.ts` |
| 28 | `UPSTREAM_VERSION` wire hack for Zen gate | **DROP** | Base is already v2.4.5; real User-Agent satisfies the gate (`App.useragent`, `Script.version`) |
| 29 | Version stamping / `release.ts` / `OPENCODE_VERSION` | **ADAPT** | `packages/script/src/index.ts` (`Script.version` / `Script.channel`); package layout changed |
| 30 | MarkCode rebrand (READMEs, CLI/TUI art) | **ADAPT** | Branding only, but upstream added a Rust TUI (`packages/cli-rs/crates/tui/*`) with parity fixtures plus `packages/tui/src/logo.ts`; all must change together |
| 31 | Build/deploy scripts (Windows installer, deploy logs, embedded UI) | **ADAPT** | New layout: `packages/cli`, `packages/server`, `packages/app`; `packages/cli/src/services/web-ui.ts` |
| 32 | Cherry-picked upstream commits (15) | **DROP** | Already in upstream |
| 33 | Serper search / dismissible notices / host maintenance | **ADAPT / VERIFY** | `packages/core/src/tool/plugin/websearch.ts`; notice/maintenance surfaces may differ |
| 34 | Home Skills tab | **SUPERSEDED / ADAPT** | `packages/server/src/handlers/skill.ts`, `packages/core/src/plugin/skill.ts`, settings extensions |
| 35 | Home sessions AJAX pagination | **SUPERSEDED** | `packages/app/src/home/*`, session queries |

## Reclassified after upstream review (2026-12-05)

Applying the “obey upstream” rule shrank the original MIGRATE list. These fork features now have a changed upstream implementation and should **not** be ported as-is:

- **FE-001 login/cookie auth → SUPERSEDED** by upstream session cookies + app sign-in/pairing.
- **`show_image` → SUPERSEDED** by upstream's `read` tool attaching media and the timeline rendering it; image **read/process-as-context already works** upstream.
- **Idle server restart → SUPERSEDED/ADAPT** by workspace idle suspension (`packages/core/src/workspace.ts`).
- **Desktop web autostart → SUPERSEDED/ADAPT** by server connections + pairing.
- **MarkCode rebrand → ADAPT** (must also change the Rust TUI + parity fixtures).
- **Commentary/narration → ADAPT** (upstream voice assistant).

Only **two** features remain true MIGRATE:

## Migrate (unique; implement on the draft branch)

> **Implemented** in commit `370ff4b55d` (2026-12-05). Touched packages typecheck clean (`bun run typecheck:tsc` in `core`, `schema`, `protocol`, `server`, `cli`, `app`).
> Screenshot: `packages/core/src/screen-capture/*` (X11/Wayland/Windows/macOS, detect, storage), `packages/core/src/tool/plugin/screenshot.ts`, registered in `plugin/internal.ts`, service nodes in `server/src/routes.ts`, `screenshot` ask permission in `schema/src/agent.ts`, built-in `capture-screenshot` skill with `{{screenshots_dir}}`.
> RSS: `packages/core/src/rss.ts`, `packages/protocol/src/groups/rss.ts`, `packages/server/src/handlers/rss.ts`, route/auth/web-ui exemptions, app row in `packages/app/src/settings/notifications/notifications.tsx` + English i18n keys.

1. **FE-019 RSS feed** (`89f2cf0f05`, `ab47c380d4`) — add the feed route in `packages/server` and the row in `packages/app/src/settings/notifications/notifications.tsx`; keep the request-Host origin fix. No RSS exists upstream.
2. **Screenshot capture** (`5c71ec6e70`, `7825382e38`, `71dff1e9f4`, `6ad905651d`, `d562bd78c3`) — port the fork's `packages/core/src/screen-capture/*` service (X11/Windows/macOS/Wayland + detect/storage) and add a screenshot tool plugin under `packages/core/src/tool/plugin/`, rewritten for upstream's plugin API (`ctx.tool.transform` + `Permission.Service`, not the old `Tool.define`/`ctx.ask`). Add the capture-screenshot skill. `show_image` is not needed (read/media rendering covers display).

### Image pipeline verdict

| Capability | Verdict | Where |
| --- | --- | --- |
| Read an image file | **already upstream** | `packages/core/src/tool/plugin/read.ts`, `read-filesystem.ts` |
| Send images/PDFs to the model as context | **already upstream** | `packages/core/src/session/runner/to-llm-message.ts`, `model-request.ts`, `packages/ai` protocols |
| Render images/PDFs in the timeline | **already upstream** | `packages/session-ui/src/components/file-media-machine.ts`, `packages/app/src/session/timeline/*` |
| Display an arbitrary image to the user (`show_image`) | **SUPERSEDED** | read-tool media results are rendered; no dedicated tool needed |
| Capture the screen/window | **MIGRATE** | no upstream equivalent; port `packages/core/src/screen-capture/*` + tool |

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
2. Screenshot capture: copy `packages/core/src/screen-capture/*`, fix imports (`@opencode/util/process`, `@opencode/util/effect/app-node`), add the tool plugin + skill, register it, typecheck.
3. RSS feed: server route + settings row + i18n.
4. Optional ADAPT items later (rebrand, admin settings, commentary) — not MIGRATE.

## Review hardening (2026-12-16)

Follow-up after a security/correctness review of the port:

- **Screenshot**: resolve the target window before asking permission; ambiguous selectors return candidates instead of picking the first match; permission resource/metadata include the resolved window; `save` is scoped to that resource; screen resource includes the display. Raw captures are normalized via `Image` (bounded) and tool output no longer duplicates base64; the tool registers only when a backend is available.
- **Skill**: `capture-screenshot` now points to `read` (no `show_image` tool on this branch) and documents candidate-returning window selection.
- **RSS**: feed items store `sessionID`; links are built from request origin + `/server/<base64(origin)>/session/<id>` (no base64url project-directory leak, matches upstream routes). Feed token is HMAC-derived from the server password (rotates/revokes when the password changes; same across processes) or a persisted CSPRNG token for an open server. KV-authoritative token/feed reads, lock around appends/token updates, constant-time token comparison. XML-invalid control chars are stripped and `x-content-type-options: nosniff` is set.
- **App**: RSS row resolves the selected settings server via `useSettingsSurface`/`useGlobal`, calls `sdk.api.rss.url()` and builds the URL with `serverRelativeUrl` (multi-server, auth, base-path safe).
- **Codegen**: `rss.feed` omitted from generated clients; `server.rss` mapped to `rss`; client regenerated with `bun run generate`.
- **Misc**: macOS capture uses a private `mkdtemp` directory; retention cleanup runs on write instead of a background timer (keeps workerd zero-timer tests green); `Rss.node` declares its service; skill placeholder replacement uses a function replacer.
- **Verified**: `typecheck:tsc` clean for core, schema, protocol, client, server, cli, app; tests: protocol 17 pass, schema 98 pass, client 300 pass, cli 491 pass, app unit 3153 pass, server auth/process 8 pass, server workerd 14 pass, core plugin/skill 44 pass. Environmental-only suites: core full has 27 failures (offline ripgrep download, git locale, bun 1.4.2 emoji/worktree), server machine-link/browser-tunnel has WebSocket close-code/timeout failures on bun 1.4.2 (repo pins 1.3.14); client generation idempotent.
