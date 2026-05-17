import { dirname } from 'node:path'
import fs from 'node:fs'


export class Logger {
  private logName: string

  constructor(logName: string) {
    this.logName = logName

    if (!fs.existsSync(dirname(this.logName))) {
      try {
        fs.writeFileSync(this.logName, '')
      } catch (error) {
        console.error("Error creating log file", error)
      }
    }
  }

  writeLog(logName: string, logLine: string) {
    fs.appendFile(logName, logLine, (err) => {
      if (err) console.error(`Error writing ${logName}`, err)
    })
  }

  info(infoMessage: string) {
    const date = new Date().toISOString()
    const logLine = `${date} - ${infoMessage}\n`

    this.writeLog(this.logName, logLine)
  }

  warn(warnMessage: string) {
    const date = new Date().toISOString()
    const logLine = `${date} - ${warnMessage}\n`

    this.writeLog(this.logName, logLine)
  }

  error(errorMessage: string) {
    const date = new Date().toISOString()
    const logLine = `${date} - ${errorMessage}\n`

    this.writeLog(this.logName, logLine)
  }
}