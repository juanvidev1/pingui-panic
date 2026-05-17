# pingui-panic — Project Specification

> Source of truth. Long-term memory. Architecture guide.
>
> Read this before contributing, extending, or asking an AI to modify the codebase.

---

## 1. Project Overview

**pingui-panic** is a minimal Node.js library for coordinating emergency behavior across production systems.

### Problem

When a production incident occurs (DB pool exhaustion, upstream outage, resource leak), every part of the system reacts independently and inconsistently — workers retry, cron jobs pile up, requests hang, alerts fire for symptoms. Teams improvise ad-hoc boolean flags scattered across modules. There is no shared vocabulary for "we are in trouble."

### Solution

A single, global panic state that any component can query. When activated, every part of the system gets the same signal and can respond cooperatively — pause workers, skip jobs, block requests, trigger alerts — all coordinated through a shared bit of state.

### Why a library?

The pattern (a global boolean + hooks) is trivial to implement ad-hoc, but production needs:
- a well-defined interface
- injectable storage for multi-process sharing
- async-safe hooks with error isolation
- predictable semantics (no-op on duplicate activation)
- a single import instead of bespoke glue code

pingui-panic packages this pattern so teams don't have to reinvent it under pressure.

---

## 2. Core Mental Model

### Panic = global emergency state

Panic is a boolean flag with optional metadata (reason, timestamp). It lives in a `PanicStore` that is injectable and swappable. The state is the single source of truth for "is the system in trouble?"

- **`active: true`** — emergency mode. Components should reduce load, stop work, or block traffic.
- **`active: false`** — normal operations. Everything proceeds as usual.

### Cooperative shutdown, not forced kill switch

pingui-panic does **not** kill processes, throw errors, or override behavior. It broadcasts a signal. Each component decides how to respond. This is the difference between a controlled emergency landing and a crash.

Workers can pause. Cron jobs can skip. HTTP middleware can return 503. The library enables coordination, not enforcement.

### Hooks as reaction system

Hooks (`onActivate`, `onResolve`) are side-effect functions that fire when state changes. They allow components to react without coupling to each other.

- A hook receives the state object at the time of the event.
- Hooks are stored as arrays, registered via `onActivate(fn)` and `onResolve(fn)`.
- Each hook runs sequentially in registration order.
- Hook failures are caught and logged individually — one broken hook never blocks others or the state transition itself.

---

## 3. Public API

### `createPanic(options?)`

Factory function. Creates a `PanicEngine` instance.

```ts
const panic = createPanic()
const panic = createPanic({ store: new RedisStore() })
```

| Option | Type | Default | Description |
|--------|------|---------|-------------|
| `store` | `PanicStore` | `MemoryStore` | Persistent state backend |

### `panic.activate(reason: string): Promise<void>`

Activates global panic mode with a descriptive reason.

```ts
await panic.activate('DB connection pool exhausted')
```

- Sets state to `{ active: true, reason, activatedAt: <ISO string> }`
- Fires all `onActivate` hooks
- **Idempotent**: safe to call multiple times. Subsequent calls while already active are no-ops.
- Throws if `reason` is empty or not a string (exact behavior TBD — currently no validation).

### `panic.resolve(): Promise<void>`

Resolves panic mode. Returns to normal operations.

```ts
await panic.resolve()
```

- Clears state (store's `clearState()`)
- Fires all `onResolve` hooks
- **Safe to call when not active** — no-op on the state side, hooks still fire

### `panic.active(): Promise<boolean>`

Returns whether the system is currently in panic mode.

```ts
if (await panic.active()) { /* skip */ }
```

Pure query. No side effects.

### `panic.status(): Promise<PanicState>`

Returns the full state object.

```ts
const state = await panic.status()
// { active: true, reason: '...', activatedAt: '2026-05-16T...' }
```

### `panic.onActivate(fn): void`

Registers a hook that runs when panic activates.

```ts
panic.onActivate(async (state) => {
  await pager.trigger(state.reason)
})
```

- `fn` receives the current `PanicState`
- Supports sync and async functions
- Hook errors are caught and logged; they never prevent other hooks from running
- Hooks run in registration order

### `panic.onResolve(fn): void`

Registers a hook that runs when panic resolves.

```ts
panic.onResolve(() => {
  logger.info('All clear')
})
```

- Same semantics as `onActivate`

### Types

```ts
type PanicState = {
  active: boolean
  reason?: string
  activatedAt?: string
}

interface Panic {
  activate(reason: string): Promise<void>
  resolve(): Promise<void>
  active(): Promise<boolean>
  status(): Promise<PanicState>
  onActivate(fn: (state: PanicState) => void | Promise<void>): void
  onResolve(fn: (state: PanicState) => void | Promise<void>): void
}

interface PanicStore {
  getState: () => Promise<PanicState>
  setState: (state: PanicState) => Promise<void>
  clearState: () => Promise<void>
}
```

---

## 4. Architecture Rules

These rules are **not negotiable**. Violations must be discussed as a project decision.

### R1 — Zero runtime dependencies in core

The `src/core/` directory must never import from an external npm package. The core depends only on:
- Node.js built-ins (if necessary — currently none are used)
- Local modules (`./types.js`, `./panic.js`, etc.)

**Rationale**: Core should be installable with no risk of dependency conflict or supply-chain attack. External integrations (Express, BullMQ, Redis) belong in adapters and examples, not core.

### R2 — Store abstraction must be injectable

Persistence is always abstracted behind `PanicStore`. The core never imports concrete store implementations like `RedisStore` or `MemoryStore` directly — only the `createPanic` factory does, using `MemoryStore` as the default.

**Rationale**: Users must be able to swap storage without modifying core code. This is the extension mechanism for multi-process sharing.

### R3 — Hooks must be async-safe

- Hooks can be sync or async (`void | Promise<void>`)
- The engine must `await` each hook before moving to the next
- Hook errors must be caught per-hook and must not propagate
- One failing hook never blocks other hooks or the state transition

### R4 — No middleware complexity in core

The core exposes no middleware, no request/response abstractions, no Express-style `next()` chains. Hooks are the only reaction mechanism.

**Rationale**: Middleware is application-layer concern. Pingui-panic provides state; users build middleware around it.

### R5 — No EventEmitter abstraction

The core does not use `EventEmitter` or any pub/sub system. Hooks are stored as flat arrays and iterated directly.

**Rationale**: EventEmitter adds overhead, ordering ambiguity, and memory-leak risk (forgetting to `off()`). Arrays are explicit, deterministic, and trivially debuggable.

### R6 — State transitions are synchronous from the caller's perspective

`await panic.activate()` does not return until:
1. The store has persisted the new state
2. All hooks have completed (or errored)

No fire-and-forget. The caller can know that when `activate` resolves, the world has been notified.

### R7 — Default store is MemoryStore

The default `MemoryStore` stores state in a plain JavaScript variable. It is:
- Suitable for single-process deployments
- Not shared across processes or machines
- Lost on process restart

Users who need persistence or sharing must provide their own store.

---

## 5. Execution Flow

### `activate(reason)`

```
1. Read current state from store
2. If state.active === true → return (no-op)
3. Construct new state:
     { active: true, reason, activatedAt: new Date().toISOString() }
4. Write new state to store (store.setState)
5. Iterate onActivateHooks in registration order:
     for each hook:
       try { await hook(state) }
       catch { console.error(...) }  // never throws
6. Return
```

### `resolve()`

```
1. Clear state in store (store.clearState)
2. Iterate onResolveHooks in registration order:
     for each hook:
       try { await hook({ active: false }) }
       catch { console.error(...) }  // never throws
3. Return
```

### `active()`

```
1. Read current state from store
2. Return state.active
```

### `status()`

```
1. Read current state from store
2. Return state (the full PanicState object)
```

### Error semantics

- Store failures (e.g., Redis is down) **do** propagate. The core cannot proceed without a working store.
- Hook failures **do not** propagate. They are caught and logged per-hook.
- The no-op path in `activate` (already active) returns normally — it does not throw.

---

## 6. Design Philosophy

### Keep core minimal

The core should never grow beyond ~100 lines of meaningful code. Every feature added to core is a feature that cannot be removed. Prefer hooks and adapters over core complexity.

### Avoid framework complexity

pingui-panic is not a framework. It does not manage your application lifecycle, configure your DI container, or provide CLI tools. It is a library you call when you need it.

### Prioritize predictability over abstraction

Explicit arrays of hooks are better than event emitters. Sequential execution is better than parallel fire-and-forget. A simple `if (await panic.active())` is better than a middleware wrapper that invisibly intercepts requests.

### Failure of hooks must not break the system

A buggy Slack notification hook must not prevent workers from pausing. Individual hook failure is caught, logged, and isolated.

### OSS simplicity over enterprise design

The library targets the common case: a Node.js service that needs coordinated emergency behavior. Enterprise features (distributed locking, multi-region state, audit trails) belong in adapters or separate layers.

---

## 7. Anti-patterns (DO NOT DO)

### ❌ Event bus / pub-sub in core

No EventEmitter, no event names, no `.emit()`, no `.on('panic')`. Hooks are arrays of functions, not string-keyed events.

**Why**: Event buses introduce coupling to event names, make it harder to trace registration sites, and add API surface that can be misused.

### ❌ Plugin / middleware framework

No `use()`, `.pipe()`, `.extend()`, plugin registries, or middleware chains.

**Why**: Plugins are preemptive abstraction. We don't know what people need yet. Keep it flat until patterns emerge.

### ❌ Distributed locking in core

No mutexes, leases, or consensus protocols in the core panic engine.

**Why**: The core sets state and fires hooks. If two processes both call `activate()`, the second is a no-op (by current design). Distributed coordination is a store-level concern.

### ❌ Abstractions for Abstractions' Sake

No `PanicConfig`, no `PanicOptionsBuilder`, no factory factory patterns. Flat functions and plain objects are sufficient.

**Why**: Every abstraction layer is a tax on comprehension. Add layers only when the concrete need is proven.

### ❌ Automatic middleware / request interception

The library must not automatically hook into HTTP servers, queue systems, or any runtime. That is always the user's choice.

**Why**: Autoconfiguration violates the principle of least surprise. Users must explicitly wire things together.

### ❌ Callback-style APIs

Everything is `Promise`-based or `async/await`. No callbacks.

**Why**: Callbacks create inconsistent error-handling patterns and don't compose well with modern Node.js.

### ❌ Silent failures on state transitions

Store operations that fail must throw. Hook failures are the only case where errors are silently caught (and logged).

**Why**: If the store is unreachable, the caller needs to know. Silent failure of state transitions defeats the purpose of the library.

---

## 8. Extension Model (future vision)

This section describes *potential* extensions. Nothing here is committed or scheduled.

### Custom stores

The primary extension mechanism. Anything implementing `PanicStore` can be used as the backend:

- **RedisStore** — share panic state across processes and machines
- **SQLStore** — persist to Postgres, SQLite, etc.
- **K8s ConfigMap store** — for Kubernetes-native coordination (experimental idea)

### Adapters / integrations

Pre-built helpers that wrap common tools:

- **Express middleware** — return 503 when panicking (`if (await panic.active())`)
- **Fastify plugin** — analogous to Express
- **BullMQ worker wrapper** — auto-pause on activate, resume on resolve
- **node-cron wrapper** — skip execution when panicking
- **Health-check endpoint** — expose panic state via `/health`

### Integration hooks

Thin helper functions that wire panic hooks to external services:

- `slackNotify(panic, webhookUrl)` — sends alerts to Slack
- `pagerDuty(panic, config)` — triggers PagerDuty incidents
- `logger(panic, logger)` — logs state transitions

### Non-binding design notes

- Adapters should be importable separately (e.g., `pingui-panic/express`, `pingui-panic/redis`)
- Adapters should have zero or minimal dependencies on the core (just the `Panic` interface)
- No adapter should modify core behavior or require changes to core types

---

## 9. Memory Rules for AI Assistants

These rules guide any AI agent modifying or extending this codebase. They are the distilled wisdom of the project's design decisions.

### Simplicity First

- Always prefer the simplest implementation that satisfies the requirement
- When in doubt, leave it out. Features are easier to add than remove.
- A 5-line function is better than a 30-line class. A class is better than a framework.

### No Premature Abstraction

- Do not introduce interfaces, generics, or factories "because we might need them later"
- Wait for three concrete use cases before extracting a shared abstraction
- Flat arrays of functions are the default. Event emitters, plugin systems, and middleware chains require explicit justification.

### API Surface Is Precious

- Every public export is a commitment. It must be documented, tested, and maintained.
- Prefer private/internal implementation until a clear need for public access emerges.
- Adding is easy. Removing is political. Think before exporting.

### Backward Compatibility Is Sacred

- Do not change the public API signatures unless there is an overwhelming reason
- Additive changes (new optional parameters, new methods) are preferred over breaking changes
- Changing behavior of existing methods (e.g., making `activate` throw instead of no-op) requires a major version bump and explicit justification

### Mental Model Is Not Negotiable

- Panic = global emergency state (boolean + metadata). This will not change.
- Hook semantics (sequential, error-isolated, registration-order) will not change.
- Cooperative shutdown (signal, not enforcement) will not change.
- `createPanic` as a factory function (not a class-export or singleton) will not change.

### Store Abstraction Is the Right Level

- The `PanicStore` interface is the boundary between core and infrastructure
- New features that require changing the store interface need careful consideration
- Store implementations belong outside core (in adapters or user code)

### Validate Before Asking

- Before suggesting a change, read `docs/specs.md`
- Before adding a dependency, check that it doesn't violate the zero-dependency core rule
- Before adding a feature, check if it's listed in the anti-patterns section

### Why Matters

- Every PR and every change should explain the *problem* being solved, not just the *solution*
- If you can't explain why a change is needed in one sentence, reconsider it

---

## Appendix: File Map

| Path | Purpose |
|------|---------|
| `src/core/index.ts` | Public entry — re-exports types, Panic, PanicEngine, createPanic, PanicStore |
| `src/core/types.ts` | `PanicState` type definition |
| `src/core/panic.ts` | `Panic` interface |
| `src/core/panicEngine.ts` | `PanicEngine` implementation |
| `src/core/createPanic.ts` | `createPanic` factory |
| `src/stores/store.ts` | `PanicStore` interface |
| `src/stores/memory-store.ts` | `MemoryStore` default implementation |
| `tests/` | Vitest test files |
| `examples/` | Usage examples (basic, express, bullmq, cron) |
| `docs/specs.md` | This file — project specification and memory |
| `docs/architecture.md` | Architecture overview |
| `docs/examples.md` | Extended examples |

---

*This file is the project's source of truth. Keep it updated. Keep it honest.*
