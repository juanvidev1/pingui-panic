import {createPanic} from "../src/core/index.js"

const panic = createPanic()

panic.onActivate(() => {
  console.log("PANIC MODE ENABLED")
})

await panic.activate("DB corruption")