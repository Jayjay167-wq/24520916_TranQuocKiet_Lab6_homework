import { useEffect, useId, useRef, useState, type FormEvent } from 'react'
import { FirebaseError } from 'firebase/app'
import { z } from 'zod'
import { FirebaseConfigError, loginWithEmail, registerWithEmail } from '../lib/firebase.ts'

const LoginSchema = z.object({
  email: z.email({ error: 'Email không hợp lệ' }),
  password: z.string().min(6, { error: 'Mật khẩu tối thiểu 6 ký tự' }),
})

const RegisterSchema = LoginSchema.extend({
  username: z
    .string()
    .trim()
    .min(3, { error: 'Username tối thiểu 3 ký tự' })
    .max(30, { error: 'Username tối đa 30 ký tự' })
    .regex(/^[a-zA-Z0-9_.]+$/, { error: 'Chỉ dùng chữ, số, dấu _ hoặc .' }),
})

type Mode = 'login' | 'register'
type FieldName = 'email' | 'password' | 'username'
type FieldErrors = Partial<Record<FieldName, string>>

const FIREBASE_ERROR_MESSAGES: Record<string, string> = {
  'auth/invalid-credential': 'Email hoặc mật khẩu không đúng.',
  'auth/email-already-in-use': 'Email này đã được đăng ký.',
  'auth/weak-password': 'Mật khẩu quá yếu.',
  'auth/too-many-requests': 'Thử quá nhiều lần, vui lòng đợi một lúc.',
  'auth/network-request-failed': 'Lỗi mạng, kiểm tra kết nối.',
}

function toMessage(error: unknown): string {
  if (error instanceof FirebaseConfigError) return error.message
  if (error instanceof FirebaseError) {
    return FIREBASE_ERROR_MESSAGES[error.code] ?? `Lỗi Firebase (${error.code}).`
  }
  return 'Có lỗi không xác định, vui lòng thử lại.'
}

function isFieldName(key: PropertyKey | undefined): key is FieldName {
  return key === 'email' || key === 'password' || key === 'username'
}

/** Lấy lỗi đầu tiên của mỗi field từ ZodError. */
function collectFieldErrors(error: z.ZodError): FieldErrors {
  const errors: FieldErrors = {}
  for (const issue of error.issues) {
    const key = issue.path[0]
    if (isFieldName(key) && errors[key] === undefined) errors[key] = issue.message
  }
  return errors
}

type AuthDialogProps = {
  open: boolean
  onClose: () => void
}

export function AuthDialog({ open, onClose }: AuthDialogProps) {
  const dialogRef = useRef<HTMLDialogElement>(null)
  const formRef = useRef<HTMLFormElement>(null)
  const [mode, setMode] = useState<Mode>('login')
  const [fieldErrors, setFieldErrors] = useState<FieldErrors>({})
  const [submitError, setSubmitError] = useState<string | null>(null)
  const [pending, setPending] = useState(false)

  const baseId = useId()
  const ids = {
    title: `${baseId}-title`,
    email: `${baseId}-email`,
    password: `${baseId}-password`,
    username: `${baseId}-username`,
    emailError: `${baseId}-email-error`,
    passwordError: `${baseId}-password-error`,
    usernameError: `${baseId}-username-error`,
  }

  // Đồng bộ prop `open` với API native của <dialog> (showModal: có backdrop, bẫy focus, Esc để đóng).
  useEffect(() => {
    const dialog = dialogRef.current
    if (!dialog) return
    if (open && !dialog.open) dialog.showModal()
    if (!open && dialog.open) dialog.close()
  }, [open])

  function resetState() {
    setFieldErrors({})
    setSubmitError(null)
    formRef.current?.reset()
  }

  function switchMode() {
    setMode((current) => (current === 'login' ? 'register' : 'login'))
    setFieldErrors({})
    setSubmitError(null)
  }

  async function runAuth(action: () => Promise<unknown>) {
    setFieldErrors({})
    setPending(true)
    try {
      await action()
      resetState()
      onClose()
    } catch (error) {
      setSubmitError(toMessage(error))
    } finally {
      setPending(false)
    }
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setSubmitError(null)

    // Input không controlled: đọc 1 lần lúc submit, gõ phím không gây re-render.
    const raw = Object.fromEntries(new FormData(event.currentTarget))

    if (mode === 'login') {
      const result = LoginSchema.safeParse(raw)
      if (!result.success) {
        setFieldErrors(collectFieldErrors(result.error))
        return
      }
      const { email, password } = result.data
      await runAuth(() => loginWithEmail(email, password))
      return
    }

    const result = RegisterSchema.safeParse(raw)
    if (!result.success) {
      setFieldErrors(collectFieldErrors(result.error))
      return
    }
    const { email, password, username } = result.data
    await runAuth(() => registerWithEmail(email, password, username))
  }

  const isLogin = mode === 'login'

  return (
    <dialog
      ref={dialogRef}
      className="auth-dialog"
      aria-labelledby={ids.title}
      onClose={() => {
        resetState()
        onClose()
      }}
    >
      <form ref={formRef} noValidate onSubmit={handleSubmit} aria-busy={pending}>
        <h2 id={ids.title}>{isLogin ? 'Đăng nhập' : 'Tạo tài khoản'}</h2>

        {!isLogin && (
          <div className="field">
            <label htmlFor={ids.username}>Username</label>
            <input
              id={ids.username}
              name="username"
              type="text"
              autoComplete="username"
              aria-invalid={fieldErrors.username ? true : undefined}
              aria-describedby={fieldErrors.username ? ids.usernameError : undefined}
            />
            {fieldErrors.username && (
              <p id={ids.usernameError} className="field-error">
                {fieldErrors.username}
              </p>
            )}
          </div>
        )}

        <div className="field">
          <label htmlFor={ids.email}>Email</label>
          <input
            id={ids.email}
            name="email"
            type="email"
            autoComplete="email"
            aria-invalid={fieldErrors.email ? true : undefined}
            aria-describedby={fieldErrors.email ? ids.emailError : undefined}
          />
          {fieldErrors.email && (
            <p id={ids.emailError} className="field-error">
              {fieldErrors.email}
            </p>
          )}
        </div>

        <div className="field">
          <label htmlFor={ids.password}>Mật khẩu</label>
          <input
            id={ids.password}
            name="password"
            type="password"
            autoComplete={isLogin ? 'current-password' : 'new-password'}
            aria-invalid={fieldErrors.password ? true : undefined}
            aria-describedby={fieldErrors.password ? ids.passwordError : undefined}
          />
          {fieldErrors.password && (
            <p id={ids.passwordError} className="field-error">
              {fieldErrors.password}
            </p>
          )}
        </div>

        {submitError && (
          <p role="alert" className="form-error">
            {submitError}
          </p>
        )}

        <div className="dialog-actions">
          <button type="submit" disabled={pending}>
            {pending ? 'Đang xử lý…' : isLogin ? 'Đăng nhập' : 'Đăng ký'}
          </button>
          <button type="button" onClick={() => dialogRef.current?.close()}>
            Hủy
          </button>
        </div>

        <p className="dialog-switch">
          {isLogin ? 'Chưa có tài khoản?' : 'Đã có tài khoản?'}{' '}
          <button type="button" className="link-button" onClick={switchMode}>
            {isLogin ? 'Đăng ký' : 'Đăng nhập'}
          </button>
        </p>
      </form>
    </dialog>
  )
}
