import { z } from 'zod'

const EnvSchema = z.object({
  PORT: z.coerce.number().int().positive().default(4000),
  CORS_ORIGIN: z.url().default('http://localhost:5173'),
  MONGODB_URI: z.string().regex(/^mongodb(\+srv)?:\/\//, { error: 'MONGODB_URI phải bắt đầu bằng mongodb:// hoặc mongodb+srv://' }),

  FIREBASE_PROJECT_ID: z.string().min(1),
  FIREBASE_CLIENT_EMAIL: z.email(),
  // Trong .env private key có "\n" dạng chữ → đổi lại thành xuống dòng thật.
  FIREBASE_PRIVATE_KEY: z
    .string()
    .min(1)
    .transform((key) => key.replace(/\\n/g, '\n')),

  PUSHER_APP_ID: z.string().min(1),
  PUSHER_KEY: z.string().min(1),
  PUSHER_SECRET: z.string().min(1),
  PUSHER_CLUSTER: z.string().min(1),

  CLOUDINARY_CLOUD_NAME: z.string().min(1),
  CLOUDINARY_API_KEY: z.string().min(1),
  CLOUDINARY_API_SECRET: z.string().min(1),
  CLOUDINARY_UPLOAD_FOLDER: z
    .string()
    .regex(/^[\w-]+(\/[\w-]+)*$/, { error: 'Folder chỉ gồm chữ, số, _, - và dấu /' })
    .default('lab6/evidence'),
})

// Tên cũ từng xuất hiện trong hướng dẫn nhưng code KHÔNG đọc. Vì CORS_ORIGIN có default nên nếu chỉ
// đặt tên cũ, server sẽ lặng lẽ bỏ qua giá trị đó → báo lỗi rõ thay vì im lặng (xem AI_FAILURE_AUDIT.md).
const LEGACY_NAMES: Readonly<Record<string, string>> = {
  CLIENT_ORIGIN: 'CORS_ORIGIN',
  FIREBASE_SERVICE_ACCOUNT: 'FIREBASE_PROJECT_ID + FIREBASE_CLIENT_EMAIL + FIREBASE_PRIVATE_KEY',
  FIREBASE_SERVICE_ACCOUNT_PATH: 'FIREBASE_PROJECT_ID + FIREBASE_CLIENT_EMAIL + FIREBASE_PRIVATE_KEY',
  GOOGLE_APPLICATION_CREDENTIALS: 'FIREBASE_PROJECT_ID + FIREBASE_CLIENT_EMAIL + FIREBASE_PRIVATE_KEY',
}

/** Parse + validate env server. Lỗi chỉ liệt kê TÊN biến, không bao giờ in giá trị. */
export function parseServerEnv(source: NodeJS.ProcessEnv) {
  const problems: string[] = []

  for (const [legacy, current] of Object.entries(LEGACY_NAMES)) {
    if (source[legacy] !== undefined) problems.push(`  - ${legacy}: tên cũ, code không đọc biến này → đổi thành ${current}`)
  }

  const result = EnvSchema.safeParse(source)
  if (!result.success) {
    problems.push(...result.error.issues.map((issue) => `  - ${issue.path.join('.')}: ${issue.message}`))
  }

  if (problems.length > 0 || !result.success) {
    throw new Error(`Cấu hình env của apps/api không hợp lệ:\n${problems.join('\n')}`)
  }
  return result.data
}

export const env = parseServerEnv(process.env)
export type Env = typeof env
