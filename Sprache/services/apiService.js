const API_BASE_URL = process.env.EXPO_PUBLIC_API_URL || '';
let apiToken = null;

export const isRemoteApiConfigured = Boolean(API_BASE_URL);

export function setApiToken(token) {
  apiToken = token || null;
}

function generateIdempotencyKey() {
  return `${Date.now()}-${Math.random().toString(36).substring(2, 15)}`;
}

const DEFAULT_TIMEOUT_MS = 30000; // 30 seconds
const MAX_RETRIES = 2;
const RETRYABLE_STATUS_CODES = [408, 429, 500, 502, 503, 504];
const RETRYABLE_ERROR_CODES = ['ECONNRESET', 'ETIMEDOUT', 'ENOTFOUND', 'EAI_AGAIN'];


async function parseResponse(response) { 

  const contentType = response.headers.get('content-type') || ''; 

  const body = contentType.includes('application/json') ? await response.json() : await response.text(); 

 

  if (!response.ok) { 

    const message = typeof body === 'object' && body?.message ? body.message : 'No se pudo completar la solicitud.';
    const error = new Error(message);
    error.status = response.status;
    throw error;

  } 

 

  return body; 

} 

 

export async function apiRequest(endpoint, options = {}) {

  if (!API_BASE_URL) {

    throw new Error('Configura EXPO_PUBLIC_API_URL para usar la API remota.');

  }

  const timeoutMs = options.timeout ?? DEFAULT_TIMEOUT_MS;
  const maxRetries = options.maxRetries ?? (options.method === 'GET' ? MAX_RETRIES : 0);
  const headers = {
    Accept: 'application/json',
    'Content-Type': 'application/json',
    ...(apiToken ? { Authorization: `Bearer ${apiToken}` } : {}),
    ...options.headers,
  };

  // Add Idempotency-Key for POST requests
  if (options.method === 'POST' && !headers['Idempotency-Key']) {
    headers['Idempotency-Key'] = generateIdempotencyKey();
  }

  let lastError = null;
  for (let attempt = 0; attempt <= maxRetries; attempt++) {
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), timeoutMs);

    try {
      const response = await fetch(`${API_BASE_URL}${endpoint}`, {
        ...options,
        headers,
        body: options.body && typeof options.body !== 'string' ? JSON.stringify(options.body) : options.body,
        signal: controller.signal,
      });

      clearTimeout(timeoutId);

      // Check if response is retryable
      if (attempt < maxRetries && RETRYABLE_STATUS_CODES.includes(response.status)) {
        lastError = new Error(`HTTP ${response.status}: ${response.statusText}`);
        lastError.status = response.status;
        // Exponential backoff
        await new Promise(resolve => setTimeout(resolve, Math.min(1000 * Math.pow(2, attempt), 10000)));
        continue;
      }

      return parseResponse(response);
    } catch (error) {
      clearTimeout(timeoutId);

      // Check if error is retryable
      const isRetryable = error.name === 'AbortError' ||
        RETRYABLE_ERROR_CODES.some(code => error.message?.includes(code));

      if (attempt < maxRetries && isRetryable) {
        lastError = error;
        // Exponential backoff
        await new Promise(resolve => setTimeout(resolve, Math.min(1000 * Math.pow(2, attempt), 10000)));
        continue;
      }

      throw error;
    }
  }

  throw lastError || new Error('Failed after retries');

} 
export const api = { 

  get: (endpoint, options) => apiRequest(endpoint, { ...options, method: 'GET' }), 

  post: (endpoint, body, options) => apiRequest(endpoint, { ...options, method: 'POST', body }), 

  put: (endpoint, body, options) => apiRequest(endpoint, { ...options, method: 'PUT', body }), 

}; 