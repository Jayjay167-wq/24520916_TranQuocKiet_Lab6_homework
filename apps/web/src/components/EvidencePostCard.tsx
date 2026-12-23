import { useId, useState } from 'react'
import type { FeedPost } from '../types/post.ts'

const timeFormatter = new Intl.DateTimeFormat('vi-VN', {
  dateStyle: 'short',
  timeStyle: 'short',
})

type EvidencePostCardProps = {
  post: FeedPost
}

export function EvidencePostCard({ post }: EvidencePostCardProps) {
  const titleId = useId()
  const [liked, setLiked] = useState(false)
  const [verified, setVerified] = useState(false)
  const [shared, setShared] = useState(false)
  const [announcement, setAnnouncement] = useState('')

  const likeCount = post.likeCount + (liked ? 1 : 0)

  async function handleShare() {
    const nextShared = !shared
    setShared(nextShared)
    if (!nextShared) {
      setAnnouncement('Đã bỏ đánh dấu chia sẻ.')
      return
    }
    const url = `${window.location.origin}/posts/${post._id}`
    try {
      await navigator.clipboard.writeText(url)
      setAnnouncement('Đã sao chép liên kết bài viết.')
    } catch {
      setAnnouncement('Không sao chép được liên kết, hãy thử lại.')
    }
  }

  return (
    // key={post._id} đặt ở chỗ map (PostStream), không phải trong component như code mẫu slide 30:
    // key trong JSX trả về của chính component không có tác dụng với React.
    <article className="card post-card evidence-card" aria-labelledby={titleId} aria-busy={post.pending}>
      <header className="post-header">
        <h3 id={titleId} className="post-author">
          {post.username}
          {post.verified && <span className="badge">Đã xác minh</span>}
          {post.pending && <span className="badge badge--pending">Đang đăng…</span>}
        </h3>
        <time dateTime={post.createdAt} className="muted">
          {timeFormatter.format(new Date(post.createdAt))}
        </time>
      </header>

      {post.mediaUrl && (
        // Contract slide 30: lazy-load, alt là caption. Caption rỗng (chỉ đăng ảnh) thì dùng mô tả thay thế
        // để ảnh không bị coi là trang trí (alt="").
        <img
          className="post-media"
          src={post.mediaUrl}
          alt={post.caption.trim() || `Ảnh bằng chứng do ${post.username} đăng`}
          loading="lazy"
          decoding="async"
        />
      )}

      <p className="post-caption">{post.caption}</p>

      {/* Toggle theo APG: tên cố định, trạng thái do aria-pressed truyền đạt (code mẫu slide 30 đổi chữ
          "Verify Evidence" ↔ "Evidence Verified" khi bấm → screen reader đọc vừa đổi tên vừa đổi trạng thái). */}
      {/* Card tạm chưa có trên server nên các nút bị khóa tới khi có bài thật. */}
      <div className="post-actions">
        <button
          type="button"
          aria-pressed={liked}
          aria-label={`Thích bài của ${post.username}`}
          onClick={() => setLiked((value) => !value)}
          disabled={post.pending}
        >
          <span aria-hidden="true">{liked ? '♥' : '♡'}</span> <span aria-hidden="true">Thích</span>
        </button>
        <button
          type="button"
          className="verify-button"
          aria-pressed={verified}
          aria-label={`Xác minh bằng chứng của ${post.username}`}
          onClick={() => setVerified((value) => !value)}
          disabled={post.pending}
        >
          <span aria-hidden="true">{verified ? '✔' : '✓'}</span> <span aria-hidden="true">Xác minh</span>
        </button>
        <button
          type="button"
          aria-pressed={shared}
          aria-label={`Chia sẻ bài của ${post.username}`}
          onClick={() => void handleShare()}
          disabled={post.pending}
        >
          <span aria-hidden="true">↗</span> <span aria-hidden="true">Chia sẻ</span>
        </button>
      </div>
      <p className="muted like-count">{likeCount} lượt thích</p>

      <p role="status" className="visually-hidden">
        {announcement}
      </p>
    </article>
  )
}
