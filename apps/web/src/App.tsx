import { useState } from 'react'
import { AuthDialog } from './components/AuthDialog.tsx'
import { EvidenceUploadForm } from './components/EvidenceUploadForm.tsx'
import { PostStream } from './components/PostStream.tsx'
import { StoriesCarousel } from './components/StoriesCarousel.tsx'
import { MOCK_POSTS, MOCK_STORIES } from './data/mockFeed.ts'
import { useAuthUser } from './hooks/useAuthUser.ts'
import { useSocialFeed } from './hooks/useSocialFeed.ts'
import { logout } from './lib/firebase.ts'

export default function App() {
  const authState = useAuthUser()
  const [authDialogOpen, setAuthDialogOpen] = useState(false)
  // Dữ liệu mẫu làm trang đầu tới khi có GET /api/v2/posts (EX2).
  const feed = useSocialFeed(MOCK_POSTS)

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
        <StoriesCarousel stories={MOCK_STORIES} />
        <EvidenceUploadForm
          canPost={authState.status === 'signed-in'}
          onPosted={feed.addPost}
          onRequestSignIn={() => setAuthDialogOpen(true)}
        />
        <p className="muted feed-status">
          Realtime: {feed.connection === 'disabled' ? 'chưa cấu hình Pusher' : feed.connection}
        </p>
        <PostStream posts={feed.posts} />
      </main>
      <AuthDialog open={authDialogOpen} onClose={() => setAuthDialogOpen(false)} />
    </>
  )
}
