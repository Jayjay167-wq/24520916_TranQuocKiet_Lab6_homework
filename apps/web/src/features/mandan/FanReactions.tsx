import { useState } from 'react'
import { StoriesCarousel } from '../../components/StoriesCarousel.tsx'
import type { FanReaction } from './matchday.ts'

const MOODS: Record<FanReaction['mood'], { emoji: string; label: string }> = {
  angry: { emoji: '😡', label: 'Bức xúc' },
  sad: { emoji: '😢', label: 'Buồn' },
  joking: { emoji: '😂', label: 'Cà khịa' },
  hopeful: { emoji: '🙏', label: 'Hy vọng' },
}

type FanReactionsProps = {
  reactions: readonly FanReaction[]
  onSeen: (id: string) => void
}

export function FanReactions({ reactions, onSeen }: FanReactionsProps) {
  const [openId, setOpenId] = useState<string | null>(null)
  // Trận mới thay cả danh sách nên id cũ có thể không còn: quay về phản ứng đầu tiên.
  const open = reactions.find(({ _id }) => _id === openId) ?? reactions[0]

  return (
    <div className="card">
      <StoriesCarousel
        heading="Phản ứng của fan sau trận"
        stories={reactions}
        onOpenStory={({ _id }) => {
          setOpenId(_id)
          onSeen(_id)
        }}
      />
      {open && (
        <figure className="fan-reaction" aria-live="polite">
          <blockquote>{open.text}</blockquote>
          <figcaption>
            {open.username} · <span aria-hidden="true">{MOODS[open.mood].emoji}</span> {MOODS[open.mood].label}
          </figcaption>
        </figure>
      )}
    </div>
  )
}
