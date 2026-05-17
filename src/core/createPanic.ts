import { PanicEngine } from "./panicEngine.js"
import { MemoryStore } from "../stores/memory-store.js"

import type { PanicStore } from "../stores/store.js"
import type { PanicState } from "./types.js"

type CreatePanicOptions = {
  store?: PanicStore
}

export function createPanic(
  options?: CreatePanicOptions
): PanicEngine {
  const store = options?.store ?? new MemoryStore()

  return new PanicEngine(store)
}