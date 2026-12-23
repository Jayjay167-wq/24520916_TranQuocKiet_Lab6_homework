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

// Lưới an toàn: route đã được errorHandler bắt; nếu vẫn có promise bị bỏ quên ở chỗ khác thì
// log rõ rồi tắt gọn (để process manager khởi động lại) thay vì chạy tiếp ở trạng thái không biết.
process.on('unhandledRejection', (reason) => {
  console.error('[api] unhandledRejection (thiếu await/catch ở đâu đó):', reason)
  process.exitCode = 1
  void shutdown('unhandledRejection')
})

process.once('SIGINT', () => void shutdown('SIGINT'))
process.once('SIGTERM', () => void shutdown('SIGTERM'))
