import { useId } from 'react'
import type { FeedPost } from '../types/post.ts'
import { EvidencePostCard } from './EvidencePostCard.tsx'

type PostStreamProps = {
  posts: readonly FeedPost[]
}

export function PostStream({ posts }: PostStreamProps) {
  const headingId = useId()

  return (
    <section className="post-stream" aria-labelledby={headingId}>
      <h2 id={headingId}>Bằng chứng mới nhất</h2>
      {posts.length === 0 ? (
        <p className="muted">Chưa có bài đăng nào.</p>
      ) : (
        <ul className="post-list">
          {posts.map((post) => (
            // key theo _id (ổn định) để giữ state Like/Verify khi có bài mới prepend.
            <li key={post._id}>
              <EvidencePostCard post={post} />
            </li>
          ))}
        </ul>
      )}
    </section>
  )
}
