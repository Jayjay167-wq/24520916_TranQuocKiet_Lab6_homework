import { PostSchema, type Post } from '../types/post.ts'

export type FeedState = {
  /** Bài mới nhất đứng đầu. */
  posts: readonly Post[]
  /** Số payload realtime bị bỏ vì sai schema (để debug / hiển thị). */
  rejectedCount: number
}

export type FeedAction = { type: 'inserted'; payload: unknown }

export type MergeResult = 'added' | 'duplicate' | 'invalid'

/**
 * Hàm thuần: validate payload bằng PostSchema rồi prepend nếu chưa có `_id`.
 * Trả lại đúng mảng cũ (cùng reference) khi bỏ qua để React không render lại.
 */
export function mergeIncomingPost(
  posts: readonly Post[],
  payload: unknown,
): { posts: readonly Post[]; result: MergeResult } {
  const parsed = PostSchema.safeParse(payload)
  if (!parsed.success) return { posts, result: 'invalid' }

  const post = parsed.data
  if (posts.some((existing) => existing._id === post._id)) {
    return { posts, result: 'duplicate' }
  }
  return { posts: [post, ...posts], result: 'added' }
}

export function createFeedState(initialPosts: readonly Post[]): FeedState {
  return { posts: initialPosts, rejectedCount: 0 }
}

export function feedReducer(state: FeedState, action: FeedAction): FeedState {
  switch (action.type) {
    case 'inserted': {
      const { posts, result } = mergeIncomingPost(state.posts, action.payload)
      if (result === 'added') return { ...state, posts }
      if (result === 'invalid') return { ...state, rejectedCount: state.rejectedCount + 1 }
      return state
    }
  }
}
