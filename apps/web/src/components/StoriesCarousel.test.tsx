import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import { MOCK_STORIES } from '../data/mockFeed.ts'
import { StoriesCarousel } from './StoriesCarousel.tsx'

describe('StoriesCarousel', () => {
  const markup = renderToStaticMarkup(<StoriesCarousel stories={MOCK_STORIES} />)

  it('là carousel có aria-roledescription, mỗi story là một slide có nhãn vị trí', () => {
    expect(markup).toContain('aria-roledescription="carousel"')
    expect(markup.match(/aria-roledescription="slide"/g)).toHaveLength(MOCK_STORIES.length)
    expect(markup).toContain(`aria-label="Story 1 / ${MOCK_STORIES.length}"`)
  })

  it('roving tabindex: chỉ story đầu nằm trong thứ tự Tab', () => {
    const tabIndexes = [...markup.matchAll(/class="story[^"]*" tabindex="(-?\d)"/g)].map((match) => match[1])
    expect(tabIndexes).toEqual(['0', ...Array(MOCK_STORIES.length - 1).fill('-1')])
  })

  it('có nút Story trước / Story tiếp theo điều khiển đúng track', () => {
    const track = /<div id="([^"]+)" class="stories-track">/.exec(markup)?.[1]
    expect(track).toBeDefined()
    expect(markup).toContain(`aria-controls="${track}" aria-label="Story trước"`)
    expect(markup).toContain(`aria-controls="${track}" aria-label="Story tiếp theo"`)
  })

  it('danh sách rỗng → thông báo, không có nút điều khiển', () => {
    const empty = renderToStaticMarkup(<StoriesCarousel stories={[]} />)
    expect(empty).toContain('Chưa có story nào.')
    expect(empty).not.toContain('Story trước')
  })
})
