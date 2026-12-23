import { useEffect, useId, useRef, useState, type FormEvent } from 'react'
import { UploadAbortedError } from '../lib/cloudinaryUpload.ts'
import type { PublishEvidenceInput } from '../lib/publishEvidence.ts'
import { MediaUpload } from './MediaUpload.tsx'

export type EvidenceDraft = PublishEvidenceInput & {
  /** blob: URL để card tạm hiện ảnh ngay khi chưa tải lên xong. */
  previewUrl?: string
}

type EvidenceUploadFormProps = {
  canPost: boolean
  /** Resolve khi bài đã lưu; reject khi lỗi (card tạm đã được gỡ khỏi feed). */
  onPublish: (draft: EvidenceDraft) => Promise<void>
  onRequestSignIn: () => void
}

type SelectedMedia = { file: File; previewUrl: string }

export function EvidenceUploadForm({ canPost, onPublish, onRequestSignIn }: EvidenceUploadFormProps) {
  const headingId = useId()

  return (
    <section className="card upload-form" aria-labelledby={headingId}>
      <h2 id={headingId}>Đăng bằng chứng</h2>
      {canPost ? (
        <PublishForm onPublish={onPublish} />
      ) : (
        <div className="upload-signin">
          <p className="muted">Đăng nhập để đăng bằng chứng.</p>
          <button type="button" className="btn-primary" onClick={onRequestSignIn}>
            Đăng nhập để đăng
          </button>
        </div>
      )}
    </section>
  )
}

/** Tách riêng để đăng xuất giữa chừng → unmount → hủy upload và thu hồi blob: URL. */
function PublishForm({ onPublish }: Pick<EvidenceUploadFormProps, 'onPublish'>) {
  const captionId = useId()
  const [media, setMedia] = useState<SelectedMedia | null>(null)
  const [submitting, setSubmitting] = useState(false)
  const [progress, setProgress] = useState<number | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [status, setStatus] = useState('')
  const controllerRef = useRef<AbortController | null>(null)
  const previewUrlRef = useRef<string | null>(null)

  function selectMedia(file: File | null) {
    if (previewUrlRef.current) URL.revokeObjectURL(previewUrlRef.current)
    const previewUrl = file ? URL.createObjectURL(file) : null
    previewUrlRef.current = previewUrl
    setMedia(file && previewUrl ? { file, previewUrl } : null)
  }

  useEffect(
    () => () => {
      controllerRef.current?.abort()
      if (previewUrlRef.current) URL.revokeObjectURL(previewUrlRef.current)
    },
    [],
  )

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (submitting) return
    const form = event.currentTarget
    const caption = String(new FormData(form).get('caption') ?? '').trim()
    setError(null)
    setStatus('')

    if (caption === '' && !media) {
      setError('Cần mô tả hoặc ảnh bằng chứng.')
      return
    }

    const controller = new AbortController()
    controllerRef.current = controller
    setSubmitting(true)
    setStatus('Đang đăng bài…')
    if (media) setProgress(0)

    try {
      await onPublish({
        caption,
        signal: controller.signal,
        ...(media ? { file: media.file, previewUrl: media.previewUrl, onProgress: setProgress } : {}),
      })
      form.reset()
      selectMedia(null)
      setStatus('Đã đăng bằng chứng.')
    } catch (publishError) {
      // Giữ nguyên mô tả và ảnh trong form để bấm Đăng lại được ngay.
      if (publishError instanceof UploadAbortedError) {
        setStatus('Đã hủy đăng, nội dung vẫn còn trong form.')
      } else {
        const reason = publishError instanceof Error ? publishError.message : 'Lỗi không xác định.'
        setStatus('')
        setError(`Đăng bài thất bại, đã gỡ bài tạm khỏi feed. ${reason}`)
      }
    } finally {
      controllerRef.current = null
      setSubmitting(false)
      setProgress(null)
    }
  }

  return (
    <form onSubmit={(event) => void handleSubmit(event)} noValidate aria-busy={submitting}>
      <div className="field">
        <label htmlFor={captionId}>Mô tả</label>
        <textarea id={captionId} name="caption" rows={3} maxLength={2200} readOnly={submitting} />
      </div>

      <MediaUpload
        previewUrl={media?.previewUrl}
        progress={progress}
        disabled={submitting}
        onSelect={selectMedia}
        onCancel={() => controllerRef.current?.abort()}
      />

      {error && (
        <p role="alert" className="form-error">
          {error}
        </p>
      )}

      <button type="submit" className="btn-primary" disabled={submitting}>
        {submitting ? 'Đang đăng…' : 'Đăng'}
      </button>
      <p role="status" className="muted">
        {status}
      </p>
    </form>
  )
}
