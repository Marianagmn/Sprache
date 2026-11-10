import { resolveApiConfig } from './apiConfig.js';

const apiConfig = resolveApiConfig({
  apiUrl: process.env.EXPO_PUBLIC_API_URL,
  dataMode: process.env.EXPO_PUBLIC_DATA_MODE,
  production: process.env.NODE_ENV === 'production',
});
const API_BASE_URL = apiConfig.baseUrl;
let apiToken = null;

/** true salvo en la demo local (`EXPO_PUBLIC_DATA_MODE=local`): los datos viven en la base de datos del servidor. */
export const isRemoteApiConfigured = apiConfig.mode === 'remote';

/** Errores de transporte (sin conexión, servidor caído, tiempo agotado), distintos de una respuesta HTTP de error. */
export function isNetworkError(error) {
  return Boolean(error) && error.status === undefined;
}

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

  let body;
  try {
    body = contentType.includes('application/json') ? await response.json() : await response.text();
  } catch {
    const error = new Error('El servidor envió una respuesta que no se pudo leer. Inténtalo de nuevo.');
    error.status = response.status;
    throw error;
  }

 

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
    throw new Error('La demo local no usa la API. Quita EXPO_PUBLIC_DATA_MODE=local para conectar con el servidor.');
  }
  if (apiConfig.error) {
    throw new Error(apiConfig.error);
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

      if (error.name === 'AbortError') {
        throw new Error('El servidor tardó demasiado en responder. Revisa tu conexión e inténtalo de nuevo.');
      }
      if (error.status === undefined && error instanceof TypeError) {
        throw new Error('No pudimos conectar con el servidor. Revisa tu conexión e inténtalo de nuevo.');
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

  delete: (endpoint, body, options) => apiRequest(endpoint, { ...options, method: 'DELETE', body }),

}; 