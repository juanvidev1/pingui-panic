# Architecture

pingui-panic is a state machine with hooks. That's it.

```
┌─────────────┐     onActivate hooks
│  createPanic │──────→ [pause queue, alert, log …]
│              │
│   PanicEngine│     onResolve hooks
│              │──────→ [resume queue, clear alert …]
└──────┬───────┘
       │
       ▼
   ┌────────┐
   │  Store  │  ← PanicState { active, reason?, activatedAt? }
   └────────┘
```

## Store

The store holds a single `PanicState` object. The default is `MemoryStore` — an
in-process object. Pass a custom store to share state across workers or
processes:

```ts
interface PanicStore {
  getState: () => Promise<PanicState>
  setState: (state: PanicState) => Promise<void>
  clearState: () => Promise<void>
}
```

## Hooks

`onActivate` and `onResolve` are arrays of functions. They fire sequentially
when state changes. If a hook throws, the error is logged and execution
continues — one failing hook won't silence the rest.

## State

```ts
type PanicState = {
  active: boolean
  reason?: string
  activatedAt?: string
}
```

That's the entire data model. Active is `true` or `false`. The rest is
optional context for hooks and consumers.
