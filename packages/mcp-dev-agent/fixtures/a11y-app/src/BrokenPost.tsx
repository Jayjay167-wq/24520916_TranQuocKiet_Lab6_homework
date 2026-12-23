// FIXTURE CỐ Ý SAI cho propose_a11y_patch (HW2-T3): 4 lỗi, 3 lỗi thấy được từ accessibility tree.
import { useState } from 'react'

export function BrokenPost() {
  const [liked, setLiked] = useState(false)
  const [open, setOpen] = useState(false)

  return (
    <main>
      <h1>Bài viết</h1>
      <button
        type="button"
        className="like"
        aria-pressed={liked}
        onClick={() => setLiked(!liked)}
      >
        <span aria-hidden="true">♥</span>
      </button>
      <form>
        <input id="email" type="email" name="email" />
        <input type="text" name="fullName" placeholder="Họ tên" />
      </form>
      <div className="more" role="button" tabIndex={0} onClick={() => setOpen(!open)}>
        Xem thêm
      </div>
      {open && <p>Nội dung đầy đủ</p>}
    </main>
  )
}
