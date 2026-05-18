<!-- <picture>
  <source
    media="(prefers-color-scheme: dark)"
    srcset="https://raw.githubusercontent.com/your-org/pingui-panic/main/assets/logo-dark.svg"
  />
  <img
    alt="pingui-panic — global emergency state for Node.js"
    src="https://raw.githubusercontent.com/your-org/pingui-panic/main/assets/logo-light.svg"
    width="480"
  />
</picture> -->

# pingui-panic

<p align="center">
  <a href="https://www.npmjs.com/package/pingui-panic">
    <img src="https://img.shields.io/npm/v/pingui-panic" alt="npm version">
  </a>
  <a href="https://www.npmjs.com/package/pingui-panic">
    <img src="https://img.shields.io/npm/dm/pingui-panic" alt="npm downloads">
  </a>
  <img src="https://img.shields.io/badge/TypeScript-5.0-blue" alt="TypeScript">
  <a href="https://github.com/juanvidev1/pingui-panic/blob/main/LICENSE">
    <img src="https://img.shields.io/github/license/juanvidev1/pingui-panic" alt="MIT license">
  </a>
  <img src="https://img.shields.io/badge/dependencies-0-brightgreen" alt="0 dependencies">
</p>

**A single function to coordinate emergency behavior across your entire Node.js system.**

One database connection pool exhausted and suddenly every part of your app is
failing in a different way. Workers retry. Cron jobs pile up. Requests hang.
Alerts fire for symptoms, not the cause. The pager keeps screaming.

Teams improvise. They bolt boolean flags onto random modules, scatter ad-hoc
env checks across workers, duct-tape middleware together — and nothing talks to
each other. The result is *more* incident debt while you're trying to put out a fire.

**pingui-panic gives every part of your system one shared question to ask:**
*"Are we in panic mode?"*

Pause queues. Skip cron runs. Block requests. Trigger alerts. Log context.
All from one bit of global state.

---

## Quick start

```sh
pnpm add pingui-panic
```

```sh
npm install pingui-panic
```

```ts
import { createPanic } from 'pingui-panic'

const panic = createPanic()

panic.onActivate(() => {
  console.log('🚨 pausing all workers')
  // queue.pause()
})

await panic.activate('DB connection pool exhausted')
```

Check if the system is in panic from anywhere:

```ts
if (await panic.active()) {
  // skip this operation
  return
}
```

When the incident is resolved:

```ts
await panic.resolve()
```

---

## Real-world examples

### Express — block requests during incidents

```ts
import express from 'express'
import { createPanic } from 'pingui-panic'

const app = express()
const panic = createPanic()

app.use(async (req, res, next) => {
  if (await panic.active()) {
    return res.status(503).json({ error: 'System in panic mode' })
  }
  next()
})
```

### Cron — skip scheduled jobs

```ts
import cron from 'node-cron'
import { createPanic } from 'pingui-panic'

const panic = createPanic()

cron.schedule('*/5 * * * *', async () => {
  if (await panic.active()) return
  await syncData()
})
```

### BullMQ — pause workers on panic, resume on resolve

```ts
import { Worker } from 'bullmq'
import { createPanic } from 'pingui-panic'

const panic = createPanic()

const worker = new Worker('emails', async (job) => {
  console.log('processing', job.id)
})

panic.onActivate(async () => { await worker.pause() })
panic.onResolve(async () => { await worker.resume() })
```

More integrations in [`docs/examples.md`](docs/examples.md).

---

## API

### `createPanic(options?)`

Creates a panic instance.

```ts
const panic = createPanic()
```

Optionally pass a custom store:

```ts
const panic = createPanic({ store: new RedisStore() })
```

### `panic.activate(reason: string)`

Activates global panic mode. Fires all `onActivate` hooks.

```ts
await panic.activate('DB corruption detected')
```

Safe to call multiple times — subsequent calls are no-ops while already active.

### `panic.resolve()`

Resolves panic mode. Fires all `onResolve` hooks. State resets to `{ active: false }`.

```ts
await panic.resolve()
```

### `panic.active()`

Returns `true` if the system is in panic mode.

```ts
if (await panic.active()) { /* skip */ }
```

### `panic.status()`

Returns the full state object.

```ts
const state = await panic.status()
// { active: true, reason: '...', activatedAt: '2026-05-16T...' }
```

### `panic.onActivate(fn)`

Registers a hook that runs when panic activates. Receives the state object.

```ts
panic.onActivate(async (state) => {
  await alert.trigger(state.reason)
})
```

### `panic.onResolve(fn)`

Registers a hook that runs when panic resolves.

```ts
panic.onResolve(() => {
  console.log('All clear')
})
```

---

## Philosophy

**Cooperative shutdown, not forced termination.**

pingui-panic doesn't kill processes or override behavior. It broadcasts a
signal. Each part of your system decides how to respond. That's the
difference between a controlled emergency landing and a crash.

**Keep core minimal, extend via hooks.**

The core is 5 methods and a state interface. Everything else — pausing,
alerting, logging — lives in hooks. Swap the store to persist across
processes. The library stays out of your way.

---

## Roadmap (lightweight)

- **Redis adapter** — share panic state across processes and machines
- **Adapters** — HTTP servers, message queues, scheduled tasks
- **Health-check endpoint middleware** — return 503 when panicking

Open an issue or a PR. This thing is meant to grow with the people who use it.
