/** Readable Spanish message for an API or network failure. */
export function apiErrorMessage(error: unknown, fallback = 'No se pudo completar la operación. Intenta nuevamente.'): string {
  const failure = error as { response?: { status?: number; data?: { message?: unknown } }; code?: string; message?: string } | null | undefined;
  if (!failure?.response) {
    if (failure?.code === 'ERR_NETWORK' || failure?.message === 'Network Error') return 'No se pudo conectar con el servidor. Revisa tu conexión e intenta nuevamente.';
    return fallback;
  }
  const message = failure.response.data?.message;
  if (Array.isArray(message)) return message.filter((value): value is string => typeof value === 'string' && value.trim() !== '').join('. ') || fallback;
  return typeof message === 'string' && message.trim() ? message : fallback;
}
