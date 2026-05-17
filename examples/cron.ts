import cron from "node-cron"
import { createPanic } from "../src/core/index.js"

const panic = createPanic()

async function syncData() {
  console.log("syncing...")
}

cron.schedule("* * * * *", async () => {
  if (await panic.active()) {
    return
  }

  await syncData()
})