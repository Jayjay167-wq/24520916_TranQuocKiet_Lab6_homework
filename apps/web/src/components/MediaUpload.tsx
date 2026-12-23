import { useId, useState, type ChangeEvent } from 'react'
import { ALLOWED_UPLOAD_TYPES, validateUploadFile } from '../lib/uploadRules.ts'

type MediaUploadProps = {
  /** blob: URL của ảnh đã chọn, do form cha tạo và thu hồi. */
  previewUrl?: string
  /** 0–100 khi đang tải lên, null khi không tải. */
  progress: number | null
  disabled: boolean
  /** File đã qua kiểm tra MIME + 5MB, hoặc null khi bỏ chọn / file không hợp lệ. */
  onSelect: (file: File | null) => void
  onCancel: () => void
}

/** Ô chọn ảnh + xem trước + progress bar. Việc tải lên chạy khi bấm Đăng (lib/publishEvidence.ts). */
export function MediaUpload({ previewUrl, progress, disabled, onSelect, onCancel }: MediaUploadProps) {
  const baseId = useId()
  const ids = {
    input: `${baseId}-input`,
    hint: `${baseId}-hint`,
    error: `${baseId}-error`,
  }
  const [error, setError] = useState<string | null>(null)

  function handleChange(event: ChangeEvent<HTMLInputElement>) {
    const input = event.currentTarget
    const file = input.files?.[0] ?? null
    const invalid = file ? validateUploadFile(file) : null
    if (invalid) input.value = ''
    setError(invalid)
    onSelect(invalid ? null : file)
  }

  return (
    <div className="field media-upload">
      <label htmlFor={ids.input}>Ảnh bằng chứng</label>
      <input
        id={ids.input}
        name="media"
        type="file"
        accept={ALLOWED_UPLOAD_TYPES.join(',')}
        aria-describedby={error ? `${ids.hint} ${ids.error}` : ids.hint}
        aria-invalid={error ? true : undefined}
        disabled={disabled}
        onChange={handleChange}
      />
      <p id={ids.hint} className="muted">
        JPEG, PNG hoặc WebP, tối đa 5MB. Ảnh được tải lên khi bấm Đăng.
      </p>

      {error && (
        <p id={ids.error} className="field-error" role="alert">
          {error}
        </p>
      )}

      {progress !== null && (
        <div className="upload-progress">
          <div
            className="progress-track"
            role="progressbar"
            aria-label="Tiến độ tải ảnh lên"
            aria-valuemin={0}
            aria-valuemax={100}
            aria-valuenow={progress}
            aria-valuetext={`${progress}%`}
          >
            <div className="progress-fill" style={{ width: `${progress}%` }} />
          </div>
          <span className="progress-label" aria-hidden="true">
            {progress}%
          </span>
          {/* Ảnh lên xong (100%) thì bài đang được lưu trên server, không còn hủy được. */}
          {progress < 100 && (
            <button type="button" onClick={onCancel}>
              Hủy tải lên
            </button>
          )}
        </div>
      )}

      {previewUrl && <img className="upload-preview" src={previewUrl} alt="Xem trước ảnh bằng chứng đã chọn" />}
    </div>
  )
}
