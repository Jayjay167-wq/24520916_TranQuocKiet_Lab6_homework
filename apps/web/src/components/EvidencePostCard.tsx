import { useId, useState } from 'react'
import type { Post } from '../types/post.ts'

const timeFormatter = new Intl.DateTimeFormat('vi-VN', {
  dateStyle: 'short',
  timeStyle: 'short',
})

type EvidencePostCardProps = {
  post: Post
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
    <article className="card post-card" aria-labelledby={titleId}>
      <header className="post-header">
        <h3 id={titleId} className="post-author">
          {post.username}
          {post.verified && <span className="badge">Đã xác minh</span>}
        </h3>
        <time dateTime={post.createdAt} className="muted">
          {timeFormatter.format(new Date(post.createdAt))}
        </time>
      </header>

      {post.mediaUrl && (
        <img className="post-media" src={post.mediaUrl} alt={`Ảnh bằng chứng của ${post.username}`} loading="lazy" />
      )}

      <p className="post-caption">{post.caption}</p>

      {/* Nhãn cố định, trạng thái bật/tắt do aria-pressed truyền đạt. */}
      <div className="post-actions">
        <button
          type="button"
          aria-pressed={liked}
          aria-label={`Thích bài của ${post.username}`}
          onClick={() => setLiked((value) => !value)}
        >
          <span aria-hidden="true">{liked ? '♥' : '♡'}</span> <span aria-hidden="true">Thích</span>
        </button>
        <button
          type="button"
          aria-pressed={verified}
          aria-label={`Xác minh bằng chứng của ${post.username}`}
          onClick={() => setVerified((value) => !value)}
        >
          <span aria-hidden="true">✓</span> <span aria-hidden="true">Xác minh</span>
        </button>
        <button
          type="button"
          aria-pressed={shared}
          aria-label={`Chia sẻ bài của ${post.username}`}
          onClick={() => void handleShare()}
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
