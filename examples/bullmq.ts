import { Queue, Worker } from "bullmq"
import { createPanic } from "../src/core/index.js"

const panic = createPanic()

const queue = new Queue("emails", {
  connection: {
    host: "localhost",
    port: 6379
  }
})

const worker = new Worker(
  "emails",
  async (job) => {
    console.log("processing", job.id)
  },
  {
    connection: {
      host: "localhost",
      port: 6379
    }
  }
)

panic.onActivate(async () => {
  console.log("pausing queue...")
  await worker.pause()
})

panic.onResolve(async () => {
  console.log("resuming queue...")
  await worker.resume()
})

await panic.activate("DB corruption detected")