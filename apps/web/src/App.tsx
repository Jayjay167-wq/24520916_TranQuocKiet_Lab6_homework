import { lazy, Suspense, useEffect, useState } from 'react'
import { AuthDialog } from './components/AuthDialog.tsx'
import { EvidenceUploadForm, type EvidenceDraft } from './components/EvidenceUploadForm.tsx'
import { PostStream } from './components/PostStream.tsx'
import { StoriesCarousel } from './components/StoriesCarousel.tsx'
import { panelId, TabList, tabId } from './components/TabList.tsx'
import { MOCK_POSTS, MOCK_STORIES } from './data/mockFeed.ts'
import { useAuthUser } from './hooks/useAuthUser.ts'
import { useHashTab } from './hooks/useHashTab.ts'
import { useSocialFeed } from './hooks/useSocialFeed.ts'
import { logout } from './lib/firebase.ts'
import { createOptimisticPost, publishEvidence } from './lib/publishEvidence.ts'

const ManDanTracker = lazy(() => import('./features/mandan/ManDanTracker.tsx'))

const TABS = [
  { id: 'feed', label: 'Evidence Feed' },
  { id: 'mandan', label: 'Man Dan FC Tracker' },
] as const

export default function App() {
  const [tab, selectTab] = useHashTab(['feed', 'mandan'])
  // Mở tracker lần đầu mới tải code và nối Pusher; sau đó giữ mounted để không mất cập nhật realtime.
  const [trackerOpened, setTrackerOpened] = useState(tab === 'mandan')
  if (tab === 'mandan' && !trackerOpened) setTrackerOpened(true)

  useEffect(() => {
    document.title = `${TABS.find(({ id }) => id === tab)?.label} — Lab 6`
  }, [tab])

  const authState = useAuthUser()
  const [authDialogOpen, setAuthDialogOpen] = useState(false)
  // Dữ liệu mẫu làm trang đầu tới khi có GET /api/v2/posts (EX2).
  const feed = useSocialFeed(MOCK_POSTS)

  async function handlePublish({ previewUrl, ...draft }: EvidenceDraft) {
    if (authState.status !== 'signed-in') throw new Error('Bạn cần đăng nhập để đăng bằng chứng.')
    const optimistic = createOptimisticPost(authState.user, { caption: draft.caption, previewUrl })
    await feed.publishPost(optimistic, () => publishEvidence(draft))
  }

  return (
    <>
      <header className="app-header">
        <div className="app-header-inner">
          <h1>Evidence Feed</h1>
          <div className="auth-status">
            {authState.status === 'loading' && <span aria-live="polite">Đang kiểm tra đăng nhập…</span>}
            {authState.status === 'unavailable' && (
              <span className="muted" role="status">
                Đăng nhập chưa được cấu hình
              </span>
            )}
            {authState.status === 'signed-out' && (
              <button type="button" className="btn-primary" onClick={() => setAuthDialogOpen(true)}>
                Đăng nhập
              </button>
            )}
            {authState.status === 'signed-in' && (
              <>
                <span className="auth-greeting">Xin chào, {authState.user.displayName ?? authState.user.email}</span>
                <button type="button" onClick={() => void logout()}>
                  Đăng xuất
                </button>
              </>
            )}
          </div>
        </div>
      </header>
      <main className="app-main">
        <TabList label="Nội dung" tabs={TABS} selected={tab} onSelect={selectTab} />
        {/* Ẩn chứ không unmount: giữ nội dung đang soạn và upload đang chạy khi đổi tab. */}
        <div role="tabpanel" id={panelId('feed')} aria-labelledby={tabId('feed')} hidden={tab !== 'feed'}>
          <StoriesCarousel stories={MOCK_STORIES} />
          <EvidenceUploadForm
            canPost={authState.status === 'signed-in'}
            onPublish={handlePublish}
            onRequestSignIn={() => setAuthDialogOpen(true)}
          />
          <p className="muted feed-status">
            Realtime: {feed.connection === 'disabled' ? 'chưa cấu hình Pusher' : feed.connection}
          </p>
          <PostStream posts={feed.posts} />
        </div>
        <div role="tabpanel" id={panelId('mandan')} aria-labelledby={tabId('mandan')} hidden={tab !== 'mandan'}>
          {trackerOpened && (
            <Suspense fallback={<p role="status">Đang tải tracker…</p>}>
              <ManDanTracker />
            </Suspense>
          )}
        </div>
      </main>
      <AuthDialog open={authDialogOpen} onClose={() => setAuthDialogOpen(false)} />
    </>
  )
}
