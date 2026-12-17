// FIXTURE CỐ Ý SAI — dùng để chứng minh audit_wcag_buttons bắt được.
type LikeBadgeProps = {
  count: number
  onLike: () => void
}

export function LikeBadge({ count, onLike }: LikeBadgeProps) {
  return (
    <div className="like-badge">
      <div className="like-badge__icon" onClick={() => onLike()}>♥</div>
      <button type="button" onClick={onLike}>
        <span aria-hidden="true">♥</span>
      </button>
      <button type="button" aria-label={`Thích, ${count} lượt`} onClick={onLike}>
        <span aria-hidden="true">♥</span> {count}
      </button>
      <button type="button" onClick={onLike}>
        Thích
      </button>
    </div>
  )
}
