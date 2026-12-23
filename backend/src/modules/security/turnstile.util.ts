const TURNSTILE_VERIFY_URL =
  'https://challenges.cloudflare.com/turnstile/v0/siteverify'

export type TurnstileVerifyResult = {
  success: boolean
  errorCodes: string[]
}

export async function verifyTurnstileToken(params: {
  secretKey: string
  token: string
  ipAddress?: string | null
}): Promise<TurnstileVerifyResult> {
  const formData = new URLSearchParams()
  formData.set('secret', params.secretKey)
  formData.set('response', params.token)
  if (
    params.ipAddress &&
    params.ipAddress !== '127.0.0.1' &&
    params.ipAddress !== '::1'
  ) {
    formData.set('remoteip', params.ipAddress)
  }

  const response = await fetch(TURNSTILE_VERIFY_URL, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/x-www-form-urlencoded',
    },
    body: formData.toString(),
    signal: AbortSignal.timeout(8000),
  })

  if (!response.ok) {
    return { success: false, errorCodes: [`http_${response.status}`] }
  }

  const payload = (await response.json()) as {
    success?: boolean
    'error-codes'?: string[]
  }

  return {
    success: Boolean(payload?.success),
    errorCodes: Array.isArray(payload?.['error-codes'])
      ? payload['error-codes']
      : [],
  }
}
