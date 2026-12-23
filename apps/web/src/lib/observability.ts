import * as Sentry from '@sentry/react'
import { onCLS, onINP, onLCP, type CLSMetric, type INPMetric, type LCPMetric } from 'web-vitals'

type CoreWebVital = Pick<LCPMetric | INPMetric | CLSMetric, 'name' | 'value' | 'rating'>

/**
 * Lệch slide 32: gọi thẳng setMeasurement trong callback thì Sentry không nhận được gì. Hàm này chỉ gắn số
 * vào span đang chạy, mà LCP/CLS chốt lúc rời trang, INP sau thao tác, khi span pageload đã đóng từ lâu.
 * Vì vậy mỗi chỉ số có một transaction ngắn riêng.
 */
export function trackCoreWebVitals({ name, value, rating }: CoreWebVital): void {
  Sentry.startSpan(
    { name: `web-vital ${name}`, op: 'web-vital', forceTransaction: true, attributes: { 'web_vital.rating': rating } },
    // CLS là tỉ lệ, không có đơn vị; slide ghi 'millisecond' cho cả ba.
    () => Sentry.setMeasurement(name, value, name === 'CLS' ? 'none' : 'millisecond'),
  )
}

/** Gọi trước khi render. Không có DSN thì không làm gì, app chạy như thường. Trả về true nếu đã bật Sentry. */
export function initObservability(
  dsn: string | undefined = import.meta.env.VITE_SENTRY_DSN,
  apiUrl: string | undefined = import.meta.env.VITE_API_URL,
): boolean {
  if (!dsn?.trim()) return false

  Sentry.init({
    dsn: dsn.trim(),
    environment: import.meta.env.MODE,
    integrations: [Sentry.browserTracingIntegration()],
    tracesSampleRate: 1.0,
    // Sentry 11 mặc định 'stream', chế độ này bỏ qua setMeasurement mà không báo lỗi.
    traceLifecycle: 'static',
    // Chỉ gắn header trace vào request tới API của mình; Cloudinary và Firebase sẽ chặn CORS nếu có header lạ.
    tracePropagationTargets: apiUrl ? [apiUrl] : [],
    // Sentry 11 mặc định thu cả body, cookie và header. App gửi token và bằng chứng của người dùng nên tắt.
    dataCollection: { userInfo: false, cookies: false, httpHeaders: false, httpBodies: [], urlQueryParams: false },
  })

  onLCP(trackCoreWebVitals)
  onINP(trackCoreWebVitals)
  onCLS(trackCoreWebVitals)
  return true
}
