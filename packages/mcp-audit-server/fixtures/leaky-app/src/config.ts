// FIXTURE CỐ Ý SAI — dùng để chứng minh check_env_leaks bắt được. Không phải secret thật.
// Access key dưới đây là key mẫu trong tài liệu chính thức của AWS, không dùng được.
export const AWS_ACCESS_KEY_ID = 'AKIAIOSFODNN7EXAMPLE'
export const ADMIN_PASSWORD = 'Lab6-Hardcoded-P@ssw0rd!'
export const API_BASE_URL = 'https://lab6-legacy-demo.herokuapp.com/api'

// Cách đúng (không bị báo): đọc từ env.
export const SAFE_API_URL = process.env.VITE_API_URL ?? 'http://localhost:5000'
