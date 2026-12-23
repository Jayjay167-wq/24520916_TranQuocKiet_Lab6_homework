// FIXTURE CỐ Ý SAI cho scan_env_secrets (HW2-T1). Mọi key ở đây đều là giả, không dùng được.
export const AWS_KEY_ID = 'AKIAIOSFODNN7EXAMPLE'

// Regex theo dòng không thấy key bị cắt đôi; AST gộp chuỗi lại rồi mới dò.
export const SPLIT_KEY_ID = 'AKIA' + 'IOSFODNN7EXAMPLE'

// Nhìn như đọc từ env, nhưng giá trị dự phòng là secret thật.
export const signingSecret = process.env.SIGNING_SECRET ?? 'q8Zr4Lm2Vx9Tn6'

export async function loadPosts(accessToken: string) {
  console.log('token:', accessToken)
  return fetch('/api/v2/posts', { headers: { Authorization: 'Bearer q8Zr4Lm2Vx9Tn6Kd3' } })
}

// Các dòng dưới đây đúng, không được báo.
export const safeKey = process.env.PUBLIC_API_KEY ?? ''
export const mask = (accessToken: string) => `${accessToken.slice(0, 4)}…`
export const logSafely = (accessToken: string) => console.error('token:', mask(accessToken))
