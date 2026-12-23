import { useId, useRef, useState, type KeyboardEvent } from 'react'
import type { Story } from '../types/post.ts'

type StoryItem = Pick<Story, '_id' | 'username' | 'seen'>

type StoriesCarouselProps<T extends StoryItem> = {
  stories: readonly T[]
  heading?: string
  onOpenStory?: (story: T) => void
}

function prefersReducedMotion(): boolean {
  return typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches === true
}

/**
 * Carousel stories theo mẫu WAI-ARIA APG:
 * - section aria-roledescription="carousel", mỗi story là group aria-roledescription="slide" ("Story 2 / 4").
 * - Roving tabindex: Tab vào carousel chỉ dừng ở 1 story; ←/→ chuyển story (vòng lại), Home/End về đầu/cuối.
 * - Nút "Story trước/sau" giữ focus tại chỗ và báo story hiện tại qua role="status".
 * Track cuộn ngang bằng CSS scroll-snap, không tự chạy (không cần nút tạm dừng theo WCAG 2.2.2).
 */
export function StoriesCarousel<T extends StoryItem>({
  stories,
  heading = 'Stories',
  onOpenStory,
}: StoriesCarouselProps<T>) {
  const baseId = useId()
  const ids = { heading: `${baseId}-heading`, track: `${baseId}-track`, hint: `${baseId}-hint` }
  const [activeIndex, setActiveIndex] = useState(0)
  const [announcement, setAnnouncement] = useState('')
  const buttonRefs = useRef<Array<HTMLButtonElement | null>>([])

  const count = stories.length
  // Danh sách co lại (story hết hạn) thì kẹp index lại cho hợp lệ.
  const current = count === 0 ? 0 : Math.min(activeIndex, count - 1)

  function goTo(index: number, { moveFocus }: { moveFocus: boolean }) {
    if (count === 0) return
    const next = ((index % count) + count) % count
    setActiveIndex(next)
    const button = buttonRefs.current[next]
    if (!button) return
    if (moveFocus) button.focus({ preventScroll: true })
    button.scrollIntoView({ behavior: prefersReducedMotion() ? 'auto' : 'smooth', block: 'nearest', inline: 'nearest' })
  }

  function handleStoryKeyDown(event: KeyboardEvent<HTMLButtonElement>, index: number) {
    const target = {
      ArrowRight: index + 1,
      ArrowLeft: index - 1,
      Home: 0,
      End: count - 1,
    }[event.key]
    if (target === undefined) return
    event.preventDefault() // chặn trang cuộn ngang/dọc theo phím
    goTo(target, { moveFocus: true })
  }

  function step(delta: number) {
    const next = ((current + delta) % count + count) % count
    goTo(next, { moveFocus: false })
    const story = stories[next]
    if (story) setAnnouncement(`Story ${next + 1} / ${count}: ${story.username}`)
  }

  return (
    <section className="stories" aria-roledescription="carousel" aria-labelledby={ids.heading}>
      <div className="stories-header">
        <h2 id={ids.heading}>{heading}</h2>
        {count > 1 && (
          <div className="stories-controls">
            <button type="button" aria-controls={ids.track} aria-label="Story trước" onClick={() => step(-1)}>
              <span aria-hidden="true">‹</span>
            </button>
            <button type="button" aria-controls={ids.track} aria-label="Story tiếp theo" onClick={() => step(1)}>
              <span aria-hidden="true">›</span>
            </button>
          </div>
        )}
      </div>

      {count === 0 ? (
        <p className="muted">Chưa có story nào.</p>
      ) : (
        <>
          <p id={ids.hint} className="visually-hidden">
            Dùng phím mũi tên trái phải để chuyển story, Home và End để về story đầu hoặc cuối.
          </p>
          <div id={ids.track} className="stories-track">
            {stories.map((story, index) => (
              <div
                key={story._id}
                className="story-slide"
                role="group"
                aria-roledescription="slide"
                aria-label={`Story ${index + 1} / ${count}`}
              >
                <button
                  ref={(element) => {
                    buttonRefs.current[index] = element
                  }}
                  type="button"
                  className={story.seen ? 'story story--seen' : 'story'}
                  tabIndex={index === current ? 0 : -1}
                  aria-label={`Xem story của ${story.username}${story.seen ? ' (đã xem)' : ''}`}
                  aria-describedby={ids.hint}
                  onKeyDown={(event) => handleStoryKeyDown(event, index)}
                  onFocus={() => setActiveIndex(index)}
                  onClick={() => onOpenStory?.(story)}
                >
                  <span className="story-avatar" aria-hidden="true">
                    {story.username.charAt(0).toUpperCase()}
                  </span>
                  <span className="story-name" aria-hidden="true">
                    {story.username}
                  </span>
                </button>
              </div>
            ))}
          </div>
          <p role="status" className="visually-hidden">
            {announcement}
          </p>
        </>
      )}
    </section>
  )
}
