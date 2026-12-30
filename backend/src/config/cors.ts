import { env } from './env.js'

/**
 * Shared origin check used by both Express CORS and Socket.IO CORS.
 */
export function isAllowedCorsOrigin(origin?: string): boolean {
  if (!origin) return true

  const normalizedFrontendUrl = env.FRONTEND_URL.replace(/\/+$/, '')
  if (origin.replace(/\/+$/, '') === normalizedFrontendUrl) return true

  if (
    /^http:\/\/localhost(:\d+)?$/.test(origin) ||
    /^http:\/\/127\.0\.0\.1(:\d+)?$/.test(origin)
  ) {
    return true
  }

  return false
}
