import { PanicState } from '../core/types.js'

export interface PanicStore {
  getState: () => Promise<PanicState>
  setState: (state: PanicState) => Promise<void>
  clearState: () => Promise<void>
}