import { createHash } from 'node:crypto'

/**
 * Ký tham số upload theo chuẩn Cloudinary:
 * sắp xếp key theo alphabet → "k1=v1&k2=v2" → nối API secret → SHA-1 hex.
 * Không đưa file, cloud_name, resource_type, api_key vào chuỗi ký.
 * https://cloudinary.com/documentation/authentication_signatures
 */
export function signCloudinaryParams(params: Record<string, string | number>, apiSecret: string): string {
  const toSign = Object.entries(params)
    .sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0))
    .map(([key, value]) => `${key}=${value}`)
    .join('&')

  return createHash('sha1').update(toSign + apiSecret).digest('hex')
}
