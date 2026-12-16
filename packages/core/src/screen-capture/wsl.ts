export * as ScreenCaptureWsl from "./wsl.js"

import { Effect } from "effect"
import { AppProcess } from "@opencode/util/process"
import { type CaptureError, type CaptureResult, type Input, type ListResult, type WindowsBackend } from "./schema.js"
import { ScreenCaptureWindows } from "./windows.js"

export function list(process: AppProcess.Interface, backend: WindowsBackend): Effect.Effect<ListResult, CaptureError> {
  return ScreenCaptureWindows.list(process, backend)
}

export function capture(
  process: AppProcess.Interface,
  backend: WindowsBackend,
  input: Input,
): Effect.Effect<CaptureResult, CaptureError> {
  return ScreenCaptureWindows.capture(process, backend, input)
}
