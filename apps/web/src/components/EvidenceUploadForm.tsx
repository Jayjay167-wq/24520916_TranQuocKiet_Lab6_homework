import { useId, useState, type FormEvent } from 'react'
import { createPost } from '../lib/api.ts'
import type { Post } from '../types/post.ts'
import { MediaUpload } from './MediaUpload.tsx'

type EvidenceUploadFormProps = {
  canPost: boolean
  /** Bài vừa tạo — đưa vào feed ngay, Pusher bắn về sau sẽ bị dedupe theo _id. */
  onPosted: (post: Post) => void
  onRequestSignIn: () => void
}

export function EvidenceUploadForm({ canPost, onPosted, onRequestSignIn }: EvidenceUploadFormProps) {
  const baseId = useId()
  const ids = {
    heading: `${baseId}-heading`,
    caption: `${baseId}-caption`,
  }
  const [mediaUrl, setMediaUrl] = useState<string | null>(null)
  const [uploading, setUploading] = useState(false)
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [status, setStatus] = useState('')
  // Đổi key để remount MediaUpload (xóa file đã chọn, thanh tiến độ) sau khi đăng xong.
  const [uploadKey, setUploadKey] = useState(0)

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const form = event.currentTarget
    const caption = String(new FormData(form).get('caption') ?? '').trim()
    setError(null)
    setStatus('')

    if (uploading) {
      setError('Ảnh đang tải lên, đợi xong rồi đăng.')
      return
    }
    if (caption === '' && !mediaUrl) {
      setError('Cần mô tả hoặc ảnh bằng chứng.')
      return
    }

    setSubmitting(true)
    try {
      const post = await createPost({ caption, ...(mediaUrl ? { mediaUrl } : {}) })
      onPosted(post)
      form.reset()
      setMediaUrl(null)
      setUploadKey((key) => key + 1)
      setStatus('Đã đăng bằng chứng.')
    } catch (submitError) {
      setError(submitError instanceof Error ? submitError.message : 'Đăng bài thất bại.')
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <section className="card upload-form" aria-labelledby={ids.heading}>
      <h2 id={ids.heading}>Đăng bằng chứng</h2>
      {canPost ? (
        <form onSubmit={(event) => void handleSubmit(event)} noValidate aria-busy={submitting}>
          <div className="field">
            <label htmlFor={ids.caption}>Mô tả</label>
            <textarea id={ids.caption} name="caption" rows={3} maxLength={2200} />
          </div>

          <MediaUpload key={uploadKey} onUploaded={setMediaUrl} onUploadingChange={setUploading} />

          {error && (
            <p role="alert" className="form-error">
              {error}
            </p>
          )}

          <button type="submit" className="btn-primary" disabled={submitting || uploading}>
            {submitting ? 'Đang đăng…' : 'Đăng'}
          </button>
          <p role="status" className="muted">
            {status}
          </p>
        </form>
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
