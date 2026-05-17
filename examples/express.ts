import express from 'express'
import { createPanic } from '../src/core/createPanic.js'

const app = express()
const PORT = 3012
const panic = createPanic()

app.use(async (req: Request, res: any, next: any) => {
  if (await panic.active()) {
    return res.status(503).json({
      error: "System in panic mode"
    })
  }

  next()
})

app.get('/', (req: any, res: any) => {
  res.status(200).json({
    message: "Everythin's working"
  })
})

app.listen(PORT, () => {
  console.log(`Servidor escuchando en http://localhost:${PORT}`);
});

