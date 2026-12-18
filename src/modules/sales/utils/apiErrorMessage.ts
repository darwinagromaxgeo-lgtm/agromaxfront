/** Texto legible de un error de la API: el backend devuelve `message` como texto o como lista. */
export function apiErrorMessage(error: unknown, fallback: string): string {
  const message = (error as { response?: { data?: { message?: unknown } } })?.response?.data?.message;
  if (Array.isArray(message)) return message.filter(Boolean).join(' ') || fallback;
  if (typeof message === 'string' && message.trim()) return message;
  return fallback;
}
