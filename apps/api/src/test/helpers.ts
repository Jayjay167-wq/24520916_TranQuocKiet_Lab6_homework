export const TEST_TOKEN = 'test-valid-id-token'
export const TEST_USER = { uid: 'test-uid-123', email: 'tester@example.com', name: 'tester' }
export const AUTH_HEADER = { Authorization: `Bearer ${TEST_TOKEN}` }

/** 16 byte đầu của một file PNG thật (signature + IHDR). */
export const PNG_BYTES = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00, 0x00, 0x00, 0x0d, 0x49, 0x48, 0x44, 0x52])
/** Đầu file JPEG (SOI + APP0 JFIF). */
export const JPEG_BYTES = Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10, 0x4a, 0x46, 0x49, 0x46, 0x00])
/** Header "MZ" của file .exe Windows. */
export const EXE_BYTES = Buffer.from('4d5a90000300000004000000ffff0000', 'hex')
