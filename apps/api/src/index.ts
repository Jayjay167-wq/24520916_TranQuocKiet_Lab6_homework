import mongoose from 'mongoose'
import { createApp } from './app.js'
import { watchPostInserts } from './changeStream.js'
import { env } from './config/env.js'

await mongoose.connect(env.MONGODB_URI)
console.log('[api] đã kết nối MongoDB')

const watcher = watchPostInserts()
watcher.done.catch((error: unknown) => {
  console.error('[change-stream] dừng vì lỗi:', error)
  process.exitCode = 1
})

const server = createApp().listen(env.PORT, () => {
  console.log(`[api] chạy tại http://localhost:${env.PORT}`)
})

async function shutdown(signal: string) {
  console.log(`[api] nhận ${signal}, đang tắt...`)
  server.close()
  await watcher.close()
  await mongoose.disconnect()
}

process.once('SIGINT', () => void shutdown('SIGINT'))
process.once('SIGTERM', () => void shutdown('SIGTERM'))
