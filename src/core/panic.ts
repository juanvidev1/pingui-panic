import type { PanicState } from "./types.js"

export interface Panic {
  activate(reason: string): Promise<void>

  resolve(): Promise<void>

  active(): Promise<boolean>

  status(): Promise<PanicState>

  onActivate(fn: (state: PanicState) => void | Promise<void>): void

  onResolve(fn: (state: PanicState) => void | Promise<void>): void
}