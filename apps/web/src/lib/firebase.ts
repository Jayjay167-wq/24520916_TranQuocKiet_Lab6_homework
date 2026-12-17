import { getApp, getApps, initializeApp, type FirebaseApp } from 'firebase/app'
import {
  createUserWithEmailAndPassword,
  getAuth,
  signInWithEmailAndPassword,
  signOut,
  updateProfile,
  type Auth,
  type User,
} from 'firebase/auth'
import { z } from 'zod'

// Validate env lúc khởi động. KHÔNG throw ở module level: một throw ở đây chạy trước khi React render
// nên cả trang trắng (lỗi đã ghi trong AI_FAILURE_AUDIT.md). Thiếu env → auth = null, UI báo "chưa cấu hình".
const FirebaseEnvSchema = z.object({
  VITE_FIREBASE_API_KEY: z.string().min(1),
  VITE_FIREBASE_AUTH_DOMAIN: z.string().min(1),
  VITE_FIREBASE_PROJECT_ID: z.string().min(1),
  VITE_FIREBASE_APP_ID: z.string().min(1),
})

export class FirebaseConfigError extends Error {
  constructor(message: string) {
    super(message)
    this.name = 'FirebaseConfigError'
  }
}

const envResult = FirebaseEnvSchema.safeParse(import.meta.env)

/** null nếu cấu hình đủ; ngược lại là thông báo liệt kê tên biến còn thiếu (không có giá trị). */
export const firebaseConfigError: string | null = envResult.success
  ? null
  : `Thiếu cấu hình Firebase trong apps/web/.env.local: ${envResult.error.issues.map((issue) => issue.path.join('.')).join(', ')}`

function createAuth(): Auth | null {
  if (!envResult.success) {
    console.error(`[firebase] ${firebaseConfigError} — đăng nhập bị tắt, feed vẫn hiển thị.`)
    return null
  }
  const env = envResult.data
  // getApps() tránh lỗi "duplicate-app" khi Vite HMR chạy lại module này.
  const app: FirebaseApp =
    getApps().length > 0
      ? getApp()
      : initializeApp({
          apiKey: env.VITE_FIREBASE_API_KEY,
          authDomain: env.VITE_FIREBASE_AUTH_DOMAIN,
          projectId: env.VITE_FIREBASE_PROJECT_ID,
          appId: env.VITE_FIREBASE_APP_ID,
        })
  return getAuth(app)
}

export const auth: Auth | null = createAuth()

function requireAuth(): Auth {
  if (!auth) throw new FirebaseConfigError(firebaseConfigError ?? 'Firebase chưa được cấu hình')
  return auth
}

export async function loginWithEmail(email: string, password: string): Promise<User> {
  const credential = await signInWithEmailAndPassword(requireAuth(), email, password)
  return credential.user
}

export async function registerWithEmail(email: string, password: string, username: string): Promise<User> {
  const credential = await createUserWithEmailAndPassword(requireAuth(), email, password)
  await updateProfile(credential.user, { displayName: username })
  return credential.user
}

export async function logout(): Promise<void> {
  if (auth) await signOut(auth)
}
