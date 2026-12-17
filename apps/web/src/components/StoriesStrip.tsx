import { useId } from 'react'
import type { Story } from '../types/post.ts'

type StoriesStripProps = {
  stories: readonly Story[]
  onOpenStory?: (story: Story) => void
}

export function StoriesStrip({ stories, onOpenStory }: StoriesStripProps) {
  const headingId = useId()

  return (
    <section className="stories" aria-labelledby={headingId}>
      <h2 id={headingId} className="visually-hidden">
        Stories
      </h2>
      {stories.length === 0 ? (
        <p className="muted">Chưa có story nào.</p>
      ) : (
        <ul className="stories-list">
          {stories.map((story) => (
            <li key={story._id}>
              <button
                type="button"
                className={story.seen ? 'story story--seen' : 'story'}
                aria-label={`Xem story của ${story.username}${story.seen ? ' (đã xem)' : ''}`}
                onClick={() => onOpenStory?.(story)}
              >
                <span className="story-avatar" aria-hidden="true">
                  {story.username.charAt(0).toUpperCase()}
                </span>
                <span className="story-name" aria-hidden="true">
                  {story.username}
                </span>
              </button>
            </li>
          ))}
        </ul>
      )}
    </section>
  )
}
