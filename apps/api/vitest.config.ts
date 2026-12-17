import { defineConfig } from 'vitest/config'

export default defineConfig({
  test: {
    environment: 'node',
    include: ['src/**/*.test.ts'],
    setupFiles: ['./src/test/setup.ts'],
    // Env giả cho test: không đọc apps/api/.env, không kết nối Mongo / Firebase / Cloudinary thật.
    env: {
      PORT: '4000',
      CORS_ORIGIN: 'http://localhost:5173',
      MONGODB_URI: 'mongodb://127.0.0.1:27017/lab6-test',
      FIREBASE_PROJECT_ID: 'test-project',
      FIREBASE_CLIENT_EMAIL: 'test@test-project.iam.gserviceaccount.com',
      FIREBASE_PRIVATE_KEY: 'test-private-key',
      PUSHER_APP_ID: 'test-app',
      PUSHER_KEY: 'test-key',
      PUSHER_SECRET: 'test-pusher-secret',
      PUSHER_CLUSTER: 'ap1',
      CLOUDINARY_CLOUD_NAME: 'test-cloud',
      CLOUDINARY_API_KEY: 'test-cloudinary-key',
      CLOUDINARY_API_SECRET: 'test-cloudinary-secret',
      CLOUDINARY_UPLOAD_FOLDER: 'lab6/evidence',
    },
  },
})
