import { PanicStore } from '../stores/store.js'
import { PanicState } from './types.js'
import { Panic } from './panic.js'

export class PanicEngine implements Panic {
  private store: PanicStore
  private onActivateHooks: Array<(state: PanicState) => void | Promise<void>> = []
  private onResolveHooks: Array<(state: PanicState) => void | Promise<void>> = []

  constructor(store: PanicStore) {
    this.store = store
  }

  private async validateCurrent() {
    const current = await this.store.getState()

    return current.active
  }

  async activate(reason: string): Promise<void> {
    const avoidDuplicates = await this.validateCurrent()
    
    if (avoidDuplicates) {
      return
    }

    const state: PanicState = {
      active: true,
      reason,
      activatedAt: new Date().toISOString()
    }

    await this.store.setState(state)


    for (const hook of this.onActivateHooks) {
      try {
        await hook(state)
      } catch (error) {
        console.error('Error acivaying hook', error)
      }
    }
  }

  async resolve(): Promise<void> {
    const state: PanicState = {
      active: false
    }

    await this.store.clearState()

    for (const hook of this.onResolveHooks) {
      try {
        await hook(state)
      } catch (err) {
        console.error("There was an error executing the resolve hook", err)
      }
    }
  }

  async active(): Promise<boolean> {
    const state = await this.store.getState()
    return state.active
  }

  async status(): Promise<PanicState> {
    return this.store.getState()
  }

  onActivate(fn: (state: PanicState) => void | Promise<void>): void {
    this.onActivateHooks.push(fn)
  }

  onResolve(fn: (state: PanicState) => void | Promise<void>): void {
    this.onResolveHooks.push(fn)
  }
}