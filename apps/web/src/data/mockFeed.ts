import { PostListSchema, StoryListSchema, type Post, type Story } from '../types/post.ts'

// Dữ liệu mẫu chủ đề #JusticeForHimassTanVuu, đi qua schema để chắc chắn đúng type runtime.
// Sẽ được thay bằng GET /api/v2/posts ở EX2.

export const MOCK_STORIES: Story[] = StoryListSchema.parse([
  {
    _id: '6759a1000000000000000001',
    authorUid: 'uid-himass',
    username: 'himass',
    mediaUrl: 'https://res.cloudinary.com/demo/image/upload/justice/himass-handcam.jpg',
    seen: false,
    expiresAt: '2026-12-12T08:00:00.000Z',
  },
  {
    _id: '6759a1000000000000000002',
    authorUid: 'uid-tanvuu',
    username: 'tanvuu',
    mediaUrl: 'https://res.cloudinary.com/demo/image/upload/justice/tanvuu-recoil.jpg',
    seen: false,
    expiresAt: '2026-12-12T09:30:00.000Z',
  },
  {
    _id: '6759a1000000000000000003',
    authorUid: 'uid-mod-xacminh',
    username: 'mod.xacminh',
    mediaUrl: 'https://res.cloudinary.com/demo/image/upload/justice/mod-checklist.jpg',
    seen: true,
    expiresAt: '2026-12-12T10:15:00.000Z',
  },
  {
    _id: '6759a1000000000000000004',
    authorUid: 'uid-congdong',
    username: 'congdong.justice',
    mediaUrl: 'https://res.cloudinary.com/demo/image/upload/justice/timeline.jpg',
    seen: true,
    expiresAt: '2026-12-12T11:00:00.000Z',
  },
])

// Mới nhất đứng đầu (đúng thứ tự PostStream hiển thị và useSocialFeed prepend).
export const MOCK_POSTS: Post[] = PostListSchema.parse([
  {
    _id: '6759b2000000000000000005',
    authorUid: 'uid-mod-xacminh',
    username: 'mod.xacminh',
    caption:
      '[Mod] Đã xác minh clip recoil M416 của TanVuu: đường giật dao động theo nhịp kéo tay, không thẳng tắp kiểu macro; sens và DPI khớp file cấu hình gửi kèm. #JusticeForHimassTanVuu',
    likeCount: 214,
    verified: true,
    createdAt: '2026-12-11T07:30:00.000Z',
  },
  {
    _id: '6759b2000000000000000004',
    authorUid: 'uid-mod-xacminh',
    username: 'mod.xacminh',
    caption:
      '[Mod] Đã xác minh handcam của Himass (trận ngày 22/09/2026): chuyển động chuột, bàn phím khớp từng pha bắn trên màn hình, taskbar không có phần mềm lạ. #JusticeForHimassTanVuu',
    likeCount: 187,
    verified: true,
    createdAt: '2026-12-11T06:10:00.000Z',
  },
  {
    _id: '6759b2000000000000000003',
    authorUid: 'uid-tanvuu',
    username: 'tanvuu',
    caption:
      'Mình gửi thêm clip spray M416 trong training mode, cùng sens, cùng chuột với trận bị report. Anh em so với replay giúp mình nhé. #JusticeForHimassTanVuu',
    likeCount: 342,
    createdAt: '2026-12-10T14:45:00.000Z',
  },
  {
    _id: '6759b2000000000000000002',
    authorUid: 'uid-himass',
    username: 'himass',
    caption:
      'Cảm ơn mọi người đã gửi bằng chứng. Mình giữ nguyên toàn bộ handcam từ trước mốc ban 23/09/2026 để đội hỗ trợ xem lại khi xử lý kháng nghị. #JusticeForHimassTanVuu',
    likeCount: 528,
    createdAt: '2026-12-09T12:00:00.000Z',
  },
  {
    _id: '6759b2000000000000000001',
    authorUid: 'uid-congdong',
    username: 'congdong.justice',
    caption:
      'Tổng hợp mốc thời gian: 23/09/2026 hai tài khoản Himass và TanVuu bị khoá cùng lúc; đơn kháng nghị đã gửi. Ai có VOD, handcam hay replay quanh ngày này thì đăng kèm giờ trận để mod đối chiếu. #JusticeForHimassTanVuu',
    likeCount: 96,
    createdAt: '2026-12-08T09:20:00.000Z',
  },
])
