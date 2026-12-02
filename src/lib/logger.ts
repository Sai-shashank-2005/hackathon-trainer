export interface RequestLogPayload {
  request_id: string;
  method: string;
  path: string;
  status_code: number;
  duration_ms: number;
  user_id?: string;
}

/**
 * Emits structured JSON logs without exposing sensitive headers, tokens, or PII.
 */
export function logRequest(payload: RequestLogPayload): void {
  const entry = {
    timestamp: new Date().toISOString(),
    level: payload.status_code >= 500 ? "error" : "info",
    ...payload,
  };
  console.info(JSON.stringify(entry));
}
