import { PostSchema, type FeedPost, type Post } from '../types/post.ts'

export type FeedState = {
  /** Bài mới nhất đứng đầu; có thể lẫn card tạm (`pending: true`). */
  posts: readonly FeedPost[]
  /**
   * Event Pusher của chính tác giả đang có card tạm, giữ lại tới khi card đó được chốt hoặc gỡ.
   * Pusher có thể tới TRƯỚC response của POST /posts: chèn ngay thì feed hiện cả card tạm lẫn card thật.
   */
  heldPosts: readonly Post[]
  /** Số payload realtime bị bỏ vì sai schema (để debug / hiển thị). */
  rejectedCount: number
}

export type FeedAction =
  | { type: 'inserted'; payload: unknown }
  | { type: 'optimistic-added'; post: FeedPost }
  | { type: 'optimistic-confirmed'; tempId: string; post: Post }
  | { type: 'optimistic-failed'; tempId: string }

export type MergeResult = 'added' | 'duplicate' | 'invalid'

/**
 * Hàm thuần: validate payload bằng PostSchema rồi prepend nếu chưa có `_id`.
 * Trả lại đúng mảng cũ (cùng reference) khi bỏ qua để React không render lại.
 */
export function mergeIncomingPost(
  posts: readonly FeedPost[],
  payload: unknown,
): { posts: readonly FeedPost[]; result: MergeResult } {
  const parsed = PostSchema.safeParse(payload)
  if (!parsed.success) return { posts, result: 'invalid' }

  const post = parsed.data
  if (posts.some((existing) => existing._id === post._id)) {
    return { posts, result: 'duplicate' }
  }
  return { posts: [post, ...posts], result: 'added' }
}

export function createFeedState(initialPosts: readonly Post[]): FeedState {
  return { posts: initialPosts, heldPosts: [], rejectedCount: 0 }
}

function hasPendingFrom(posts: readonly FeedPost[], authorUid: string): boolean {
  return posts.some((post) => post.pending && post.authorUid === authorUid)
}

/** Nhả các event đã giữ của những tác giả không còn card tạm; bài đã có trong feed thì bị dedupe theo `_id`. */
function releaseHeldPosts(state: FeedState): FeedState {
  let posts = state.posts
  const stillHeld: Post[] = []
  for (const held of state.heldPosts) {
    if (hasPendingFrom(state.posts, held.authorUid)) stillHeld.push(held)
    else posts = mergeIncomingPost(posts, held).posts
  }
  return { ...state, posts, heldPosts: stillHeld }
}

export function feedReducer(state: FeedState, action: FeedAction): FeedState {
  switch (action.type) {
    case 'inserted': {
      const { posts, result } = mergeIncomingPost(state.posts, action.payload)
      if (result === 'invalid') return { ...state, rejectedCount: state.rejectedCount + 1 }
      const incoming = posts[0]
      if (result === 'duplicate' || !incoming) return state

      if (hasPendingFrom(state.posts, incoming.authorUid)) {
        if (state.heldPosts.some((held) => held._id === incoming._id)) return state
        return { ...state, heldPosts: [...state.heldPosts, incoming] }
      }
      return { ...state, posts }
    }

    case 'optimistic-added':
      return { ...state, posts: [{ ...action.post, pending: true }, ...state.posts] }

    case 'optimistic-confirmed': {
      // Thay tại chỗ để card không nhảy vị trí; filter phòng khi `_id` thật đã có sẵn trong feed.
      const posts = state.posts
        .filter((post) => post._id !== action.post._id)
        .map((post) => (post._id === action.tempId ? action.post : post))
      return releaseHeldPosts({ ...state, posts })
    }

    case 'optimistic-failed':
      return releaseHeldPosts({ ...state, posts: state.posts.filter((post) => post._id !== action.tempId) })
  }
}
