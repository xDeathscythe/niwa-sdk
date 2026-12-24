// Runs after `npm install`. Every project gets its own APP_KEY, which Laravel needs for encryption and sessions.
import { randomBytes } from 'node:crypto'
import { readEnv, saveEnv } from './tool.mjs'

if (!process.env.APP_KEY && !readEnv().APP_KEY) saveEnv({ APP_KEY: `base64:${randomBytes(32).toString('base64')}` })
