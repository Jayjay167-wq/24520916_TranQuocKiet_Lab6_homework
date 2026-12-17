import { useEffect, useId, useRef, useState, type ChangeEvent } from 'react'
import { requestUploadSignature } from '../lib/api.ts'
import { UploadAbortedError, uploadToCloudinary } from '../lib/cloudinaryUpload.ts'
import { ALLOWED_UPLOAD_TYPES, validateUploadFile } from '../lib/uploadRules.ts'

type UploadState =
  | { status: 'idle' }
  | { status: 'uploading'; progress: number }
  | { status: 'done'; url: string }
  | { status: 'error'; message: string }

type MediaUploadProps = {
  /** Nhận secure_url sau khi upload xong, hoặc null khi bỏ / đổi file. */
  onUploaded: (url: string | null) => void
  onUploadingChange: (uploading: boolean) => void
}

/**
 * Chọn ảnh → check MIME + 5MB ở client → xin chữ ký /api/v2/media/sign
 * → upload thẳng Cloudinary (XHR, có tiến độ) → báo secure_url cho form cha.
 */
export function MediaUpload({ onUploaded, onUploadingChange }: MediaUploadProps) {
  const baseId = useId()
  const ids = {
    input: `${baseId}-input`,
    hint: `${baseId}-hint`,
    error: `${baseId}-error`,
  }
  const [state, setState] = useState<UploadState>({ status: 'idle' })
  const controllerRef = useRef<AbortController | null>(null)

  // Rời trang / form reset giữa chừng → hủy request đang chạy.
  useEffect(() => () => controllerRef.current?.abort(), [])

  async function handleChange(event: ChangeEvent<HTMLInputElement>) {
    const input = event.currentTarget
    const file = input.files?.[0]

    controllerRef.current?.abort()
    controllerRef.current = null
    onUploaded(null)

    if (!file) {
      setState({ status: 'idle' })
      return
    }

    const invalid = validateUploadFile(file)
    if (invalid) {
      input.value = ''
      setState({ status: 'error', message: invalid })
      return
    }

    const controller = new AbortController()
    controllerRef.current = controller
    setState({ status: 'uploading', progress: 0 })
    onUploadingChange(true)

    try {
      const signature = await requestUploadSignature(file)
      const result = await uploadToCloudinary(file, signature, {
        signal: controller.signal,
        onProgress: (progress) => {
          if (controllerRef.current === controller) setState({ status: 'uploading', progress })
        },
      })
      if (controllerRef.current !== controller) return
      setState({ status: 'done', url: result.secureUrl })
      onUploaded(result.secureUrl)
    } catch (error) {
      // Lượt upload cũ bị thay bằng file mới: bỏ qua kết quả của nó.
      if (controllerRef.current !== controller) return
      input.value = ''
      setState(
        error instanceof UploadAbortedError
          ? { status: 'idle' }
          : { status: 'error', message: error instanceof Error ? error.message : 'Tải ảnh lên thất bại.' },
      )
    } finally {
      if (controllerRef.current === controller) {
        controllerRef.current = null
        onUploadingChange(false)
      }
    }
  }

  function cancelUpload() {
    controllerRef.current?.abort()
  }

  const describedBy = state.status === 'error' ? `${ids.hint} ${ids.error}` : ids.hint

  return (
    <div className="field media-upload">
      <label htmlFor={ids.input}>Ảnh bằng chứng</label>
      <input
        id={ids.input}
        name="media"
        type="file"
        accept={ALLOWED_UPLOAD_TYPES.join(',')}
        aria-describedby={describedBy}
        aria-invalid={state.status === 'error' ? true : undefined}
        onChange={(event) => void handleChange(event)}
      />
      <p id={ids.hint} className="muted">
        JPEG, PNG hoặc WebP, tối đa 5MB. Ảnh được tải lên ngay khi chọn.
      </p>

      {state.status === 'error' && (
        <p id={ids.error} className="field-error" role="alert">
          {state.message}
        </p>
      )}

      {state.status === 'uploading' && (
        <div className="upload-progress">
          <div
            className="progress-track"
            role="progressbar"
            aria-label="Tiến độ tải ảnh lên"
            aria-valuemin={0}
            aria-valuemax={100}
            aria-valuenow={state.progress}
            aria-valuetext={`${state.progress}%`}
          >
            <div className="progress-fill" style={{ width: `${state.progress}%` }} />
          </div>
          <span className="progress-label" aria-hidden="true">
            {state.progress}%
          </span>
          <button type="button" onClick={cancelUpload}>
            Hủy tải lên
          </button>
        </div>
      )}

      <p role="status" className="muted">
        {state.status === 'uploading' && 'Đang tải ảnh lên…'}
        {state.status === 'done' && 'Đã tải ảnh lên, bấm "Đăng" để chia sẻ.'}
      </p>

      {state.status === 'done' && (
        <img className="upload-preview" src={state.url} alt="Xem trước ảnh bằng chứng vừa tải lên" />
      )}
    </div>
  )
}
