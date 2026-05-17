import type { PanicState } from "../core/types.js"
import type { PanicStore } from "./store.js"

export class MemoryStore implements PanicStore {
  private state: PanicState = {
    active: false
  }

  async getState(): Promise<PanicState> {
    return { ...this.state }
  }

  async setState(state: PanicState): Promise<void> {
    this.state = { ...state }
  }

  async clearState(): Promise<void> {
    this.state = {
      active: false
    }
  }
}