import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import type { Post } from '../types/post.ts'
import { EvidencePostCard } from './EvidencePostCard.tsx'

const post: Post = {
  _id: '6759b2000000000000000004',
  authorUid: 'uid-mod-xacminh',
  username: 'mod.xacminh',
  caption: 'Handcam trận 22/09/2026: chuột và bàn phím khớp từng pha bắn',
  mediaUrl: 'https://res.cloudinary.com/demo/image/upload/evidence-feed/handcam.jpg',
  likeCount: 3,
  verified: false,
  createdAt: '2026-12-11T06:10:00.000Z',
}

const html = (overrides: Partial<Post> = {}) => renderToStaticMarkup(<EvidencePostCard post={{ ...post, ...overrides }} />)

describe('EvidencePostCard (contract slide 30)', () => {
  it('ảnh lazy-load, alt là caption', () => {
    const markup = html()
    expect(markup).toContain('loading="lazy"')
    expect(markup).toContain(`alt="${post.caption}"`)
    expect(markup).toContain(`src="${post.mediaUrl}"`)
  })

  it('caption rỗng → alt mô tả thay thế, không bao giờ alt=""', () => {
    const markup = html({ caption: '' })
    expect(markup).toContain('alt="Ảnh bằng chứng do mod.xacminh đăng"')
    expect(markup).not.toContain('alt=""')
  })

  it('không có mediaUrl → không render <img> hỏng', () => {
    expect(html({ mediaUrl: undefined })).not.toContain('<img')
  })

  it('<time dateTime> là ISO gốc', () => {
    expect(html()).toContain(`<time dateTime="${post.createdAt}"`)
  })

  // Không viết thẻ button dạng chữ trong file test: audit_wcag_buttons quét cả apps/web/src.
  it('nút Verify là button có aria-pressed, ban đầu false, tên cố định', () => {
    expect(html()).toMatch(/type="button" class="verify-button" aria-pressed="false" aria-label="Xác minh bằng chứng của mod.xacminh"/)
  })

  it('không còn div/span bắt click: cả 3 hành động là button type="button"', () => {
    const markup = html()
    expect(markup.match(/type="button"/g)).toHaveLength(3)
    expect(markup).not.toMatch(/(div|span)[^>]*onclick/i)
  })

  it('card tạm (pending): aria-busy, có nhãn "Đang đăng…", khóa cả 3 nút', () => {
    const markup = renderToStaticMarkup(<EvidencePostCard post={{ ...post, _id: 'temp-1', pending: true }} />)
    expect(markup).toContain('aria-busy="true"')
    expect(markup).toContain('Đang đăng…')
    expect(markup.match(/disabled=""/g)).toHaveLength(3)
    expect(html()).not.toContain('disabled')
  })
})
