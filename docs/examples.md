# Examples

## Express — block all requests during panic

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

app.get('/health', (req, res) => {
  res.json({ status: 'ok' })
})

app.listen(3000)
```

## Cron — skip scheduled runs

```ts
import cron from 'node-cron'
import { createPanic } from 'pingui-panic'

const panic = createPanic()

cron.schedule('*/5 * * * *', async () => {
  if (await panic.active()) return
  await syncData()
})

cron.schedule('0 * * * *', async () => {
  if (await panic.active()) return
  await generateReport()
})
```

## BullMQ — pause/resume workers

```ts
import { Queue, Worker } from 'bullmq'
import { createPanic } from 'pingui-panic'

const panic = createPanic()

const worker = new Worker('email', async (job) => {
  await sendEmail(job.data)
})

panic.onActivate(async () => {
  console.log('pausing email queue…')
  await worker.pause()
})

panic.onResolve(async () => {
  console.log('resuming email queue…')
  await worker.resume()
})

await panic.activate('Redis connection degraded')
```

## Alerting — notify ops when panic fires

```ts
import { createPanic } from 'pingui-panic'

const panic = createPanic()

panic.onActivate(async (state) => {
  await fetch('https://hooks.slack.com/…', {
    method: 'POST',
    body: JSON.stringify({
      text: `🚨 Panic: ${state.reason}`
    })
  })
})
```

## Logging — write incident context to a file

```ts
import { createPanic } from 'pingui-panic'
import { appendFile } from 'node:fs/promises'

const panic = createPanic()
const logFile = '/var/log/panic.log'

panic.onActivate(async (state) => {
  await appendFile(logFile, `${state.activatedAt} | ${state.reason}\n`)
})

panic.onResolve(async () => {
  await appendFile(logFile, `${new Date().toISOString()} | resolved\n`)
})
```

## Custom store — Redis-backed panic state

```ts
import { createPanic } from 'pingui-panic'
import { createClient } from 'redis'

class RedisPanicStore {
  private client

  constructor() {
    this.client = createClient()
  }

  async getState() {
    const raw = await this.client.get('panic:state')
    return raw ? JSON.parse(raw) : { active: false }
  }

  async setState(state) {
    await this.client.set('panic:state', JSON.stringify(state))
  }

  async clearState() {
    await this.client.del('panic:state')
  }
}

const panic = createPanic({ store: new RedisPanicStore() })
```

Now panic state is shared across all processes connected to the same Redis.
