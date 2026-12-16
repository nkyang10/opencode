export * as ScreenshotTool from "./screenshot.js"

import type { Context } from "@opencode/plugin/effect/plugin"
import { ToolFailure } from "@opencode/ai/effect"
import { Effect } from "effect"
import { imageDimensions } from "../../image/dimensions.js"
import { Image } from "../../image.js"
import { Permission } from "../../permission.js"
import { ScreenCapture } from "../../screen-capture/index.js"
import { ScreenCaptureBlank } from "../../screen-capture/blank.js"
import { ScreenCaptureSchema } from "../../screen-capture/schema.js"
import { resolveWindow } from "../../screen-capture/select.js"
import { ScreenshotStorage } from "../../screen-capture/storage.js"
import { MAX_MEDIA_INGEST_BYTES } from "../read-filesystem.js"

export const name = "screenshot"

export const Input = ScreenCaptureSchema.Input
export type Input = typeof Input.Type

export const Output = ScreenCaptureSchema.Output
type Output = typeof Output.Type

const DESCRIPTION = [
  "Capture the current screen or one application window on Linux (X11/Wayland), Windows, WSL, or macOS.",
  "Use action list to discover displays and window ids/app names/titles before selecting an ambiguous window.",
  "Use target window with a window id, exact app name, or case-insensitive title substring.",
  "Minimized windows are temporarily restored and re-minimized by default.",
  "Captures are saved as PNG outside the project and shown to the user as an image attachment.",
  "If there is no backend, no interactive desktop, or a blank protected capture, report the stable error instead of retrying blindly.",
].join(" ")

export const Plugin = {
  id: "opencode.tool.screenshot",
  effect: Effect.fn("ScreenshotTool.Plugin")(function* (ctx: Context) {
    const capture = yield* ScreenCapture.Service
    if (!(yield* capture.available())) return
    const storage = yield* ScreenshotStorage.Service
    const permission = yield* Permission.Service
    const image = yield* Image.Service
    yield* ctx.tool
      .transform((editor) =>
        editor.add({
          name,
          options: { codemode: false, permission: name },
          description: DESCRIPTION,
          input: Input,
          output: Output,
          execute: (input, context) =>
            Effect.gen(function* () {
              const selector = input.window?.trim()
              if (selector !== undefined && selector.length > 512)
                return yield* new ToolFailure({ message: "window selector must be at most 512 characters." })
              if (input.target === "window" && !selector)
                return yield* new ToolFailure({
                  message: "window_not_found: target window requires a window id, app name, or title substring.",
                })
              if (!Number.isInteger(input.delay_ms) || input.delay_ms < 0 || input.delay_ms > 10_000)
                return yield* new ToolFailure({ message: "delay_ms must be an integer between 0 and 10000." })

              const matched =
                input.action === "capture" && input.target === "window"
                  ? yield* capture
                      .list({ x_display: input.x_display })
                      .pipe(Effect.map((listed) => resolveWindow(listed.windows, selector ?? "")))
                  : undefined
              if (matched !== undefined && !matched.ok)
                return yield* new ToolFailure({
                  message: `window_not_found: no unique window matched "${selector}". Candidates: ${matched.candidates.join("; ") || "none"}`,
                })

              const selected = matched?.ok ? matched.selected : undefined
              const effective: Input = selected ? { ...input, window: selected.id } : input
              const resource = permissionResource(effective)
              yield* permission.assert({
                action: name,
                resources: [resource],
                save: [resource],
                metadata: {
                  action: input.action,
                  target: input.target,
                  display: input.display,
                  ...(selector === undefined ? {} : { selector }),
                  ...(selected
                    ? {
                        windowId: selected.id,
                        ...(selected.app ? { windowApp: selected.app } : {}),
                        ...(selected.pid === undefined ? {} : { windowPid: selected.pid }),
                        ...(selected.title ? { windowTitle: selected.title } : {}),
                      }
                    : {}),
                  ...(selected === undefined && input.window !== undefined ? { window: input.window } : {}),
                },
                ...Permission.invocation(context),
              })

              if (effective.action === "list") {
                const result = yield* capture.list({ x_display: effective.x_display })
                const metadata = {
                  action: "list" as const,
                  text: result.text,
                  displays: result.displays,
                  windows: result.windows,
                  truncated: result.truncated,
                  shown: false as const,
                }
                return {
                  output: { action: "list" as const, text: result.text, metadata } satisfies Output,
                  content: [{ type: "text" as const, text: result.text }],
                  metadata,
                }
              }

              const result = yield* capture.capture(effective)
              if (isLikelyBlank(result.data))
                return yield* new ToolFailure({
                  message:
                    "blank_capture: uniform frame: this can happen on a locked screen, disconnected RDP session, protected window, or when the capture backend lacks permission",
                })

              const saved = yield* storage.write({ data: result.data, slug: screenshotSlug(input) })
              const source = {
                uri: `screenshot:${input.target}`,
                name: saved.name,
                content: Buffer.from(result.data).toString("base64"),
                encoding: "base64" as const,
                mime: result.mime,
              }
              const normalized = yield* image.normalize("screenshot", source).pipe(
                Effect.catchTag("Image.ResizerUnavailableError", () => Effect.succeed(source)),
                Effect.catchTag("Image.DecodeError", () => Effect.succeed(source)),
                Effect.catchTag("Image.SizeError", (error) => Effect.fail(new ToolFailure({ message: error.message }))),
              )
              const shownBytes = Buffer.from(normalized.content, "base64")
              if (shownBytes.byteLength > MAX_MEDIA_INGEST_BYTES)
                return yield* new ToolFailure({
                  message: `screenshot is larger than the ${MAX_MEDIA_INGEST_BYTES} byte limit`,
                })
              const parsed = imageDimensions(new Uint8Array(shownBytes))
              const shown = {
                width: parsed?.width ?? result.width,
                height: parsed?.height ?? result.height,
                bytes: shownBytes.byteLength,
                mime: normalized.mime,
              }
              const metadata = {
                action: "capture" as const,
                path: saved.path,
                name: saved.name,
                mime: shown.mime,
                target: result.target,
                ...(result.display === undefined ? {} : { display: result.display }),
                ...(result.window === undefined ? {} : { window: result.window }),
                width: shown.width,
                height: shown.height,
                bytes: shown.bytes,
                savedBytes: saved.bytes,
                ...(shown.width !== result.width || shown.height !== result.height || shown.bytes !== saved.bytes
                  ? { capturedFrom: { width: result.width, height: result.height, bytes: saved.bytes } }
                  : {}),
                restored: result.restored,
                focusChanged: result.focusChanged,
                backend: result.backend,
                platform: result.platform,
                ...(input.caption === undefined ? {} : { caption: input.caption }),
                ...(result.others === undefined ? {} : { others: result.others }),
                shown: true as const,
                truncated: false as const,
              }
              const text = captureText(saved, result, shown)
              const extension =
                normalized.mime === "image/jpeg"
                  ? ".jpg"
                  : normalized.mime === "image/webp"
                    ? ".webp"
                    : normalized.mime === "image/gif"
                      ? ".gif"
                      : ".png"
              const shownName = saved.name.replace(/\.png$/, extension)
              return {
                output: { action: "capture" as const, text, metadata } satisfies Output,
                content: [
                  { type: "text" as const, text },
                  {
                    type: "file" as const,
                    uri: `data:${shown.mime};base64,${normalized.content}`,
                    mime: shown.mime,
                    name: shownName,
                  },
                ],
                metadata,
              }
            }).pipe(Effect.mapError(toToolFailure)),
        }),
      )
      .pipe(Effect.orDie)
  }),
}

export function permissionResource(input: Input) {
  if (input.action === "list") return "list"
  if (input.target === "window") return `window:${input.window?.trim().toLowerCase() ?? ""}`
  return `screen:${String(input.display)}`
}

export function screenshotSlug(input: Input) {
  const parts: string[] = [input.target]
  if (input.target === "window" && input.window) parts.push(input.window)
  if (input.target === "screen") parts.push(String(input.display))
  return parts.join("-")
}

export function isLikelyBlank(data: Uint8Array) {
  return ScreenCaptureBlank.isLikelyBlankPng(data)
}

export function captureText(
  saved: ScreenshotStorage.Saved,
  result: ScreenCaptureSchema.CaptureResult,
  shown: { readonly width: number; readonly height: number; readonly bytes: number; readonly mime: string },
) {
  const lines = [
    `Saved screenshot: ${saved.path} (${result.width}x${result.height}, ${humanSize(saved.bytes)}).`,
    `Shown to the user: ${mimeLabel(shown.mime)}, ${shown.width}x${shown.height}, ${humanSize(shown.bytes)}.`,
    result.target === "window"
      ? `Window: ${result.window?.id ?? "unknown"}${result.window?.app ? ` (${result.window.app})` : ""}${
          result.window?.title ? ` "${result.window.title}"` : ""
        }${result.display === undefined ? "" : ` on display ${result.display}`}.`
      : `Screen: display ${result.display ?? "primary"}.`,
  ]
  if (result.restored)
    lines.push(
      `Restored minimized window for capture and re-minimized it${result.focusChanged ? " after changing focus" : ""}.`,
    )
  if (result.others?.length) lines.push(`Other matches: ${result.others.join(", ")}.`)
  return lines.join("\n")
}

function mimeLabel(mime: string) {
  if (mime === "image/png") return "PNG"
  if (mime === "image/jpeg") return "JPEG"
  if (mime === "image/gif") return "GIF"
  if (mime === "image/webp") return "WEBP"
  return mime
}

function humanSize(bytes: number) {
  if (bytes < 1024) return `${bytes} B`
  if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} KB`
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`
}

function toToolFailure(error: unknown) {
  if (error instanceof ToolFailure) return error
  if (error instanceof Permission.BlockedError)
    return new ToolFailure({ message: "permission_required: screenshot capture is denied by the current permissions." })
  if (error instanceof ScreenCaptureSchema.CaptureError) return new ToolFailure({ message: error.message })
  if (error instanceof ScreenshotStorage.StorageError) return new ToolFailure({ message: error.message })
  return new ToolFailure({ message: `Unable to capture the screen${error instanceof Error ? `: ${error.message}` : ""}` })
}

