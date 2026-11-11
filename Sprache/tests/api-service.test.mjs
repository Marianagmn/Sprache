import assert from 'node:assert/strict';
import test from 'node:test';

process.env.EXPO_PUBLIC_API_URL = 'http://api.example.test/api';
const { api, isNetworkError, setApiToken, setUnauthorizedHandler } = await import('../services/apiService.js?api-service-tests');
const { DEFAULT_API_URL, resolveApiConfig } = await import('../services/apiConfig.js');

test('el cliente agrega el token y serializa el cuerpo JSON', async () => {
  const originalFetch = globalThis.fetch;
  let request;
  setApiToken('test-jwt');
  globalThis.fetch = async (url, options) => {
    request = { url, options };
    return new Response('{"ok":true}', {
      status: 200,
      headers: { 'content-type': 'application/json' },
    });
  };

  try {
    const result = await api.post('/auth/profile', { name: 'Usuario' });
    assert.deepEqual(result, { ok: true });
    assert.equal(request.url, 'http://api.example.test/api/auth/profile');
    assert.equal(request.options.method, 'POST');
    assert.equal(request.options.headers.Authorization, 'Bearer test-jwt');
    assert.equal(request.options.headers['Content-Type'], 'application/json');
    assert.ok(request.options.headers['Idempotency-Key']);
    assert.deepEqual(JSON.parse(request.options.body), { name: 'Usuario' });
  } finally {
    globalThis.fetch = originalFetch;
    setApiToken(null);
  }
});

test('el cliente conserva la clave de idempotencia explícita para reintentos', async () => {
  const originalFetch = globalThis.fetch;
  let request;
  globalThis.fetch = async (url, options) => {
    request = { url, options };
    return new Response('{"ok":true}', {
      status: 200,
      headers: { 'content-type': 'application/json' },
    });
  };

  try {
    await api.post('/lessons/example/complete', { answers: ['Antwort'] }, {
      headers: { 'Idempotency-Key': 'stable-completion-id' },
    });
    assert.equal(request.options.headers['Idempotency-Key'], 'stable-completion-id');
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test('el cliente propaga el estado HTTP y el mensaje de error del backend', async () => {
  const originalFetch = globalThis.fetch;
  globalThis.fetch = async () => new Response('{"error":"UNAUTHORIZED","message":"Token inválido."}', {
    status: 401,
    headers: { 'content-type': 'application/json' },
  });

  try {
    await assert.rejects(api.get('/auth/me'), (error) => (
      error.message === 'Token inválido.' && error.status === 401
    ));
  } finally {
    globalThis.fetch = originalFetch;
  }
});

function withFetch(implementation, run) {
  const originalFetch = globalThis.fetch;
  globalThis.fetch = implementation;
  return run().finally(() => {
    globalThis.fetch = originalFetch;
  });
}

test('una lectura se reintenta ante un 503 y devuelve la respuesta buena', () => {
  let calls = 0;
  return withFetch(async () => {
    calls += 1;
    return calls === 1
      ? new Response('{"error":"UNAVAILABLE"}', { status: 503, headers: { 'content-type': 'application/json' } })
      : new Response('{"ok":true}', { status: 200, headers: { 'content-type': 'application/json' } });
  }, async () => {
    assert.deepEqual(await api.get('/activities'), { ok: true });
    assert.equal(calls, 2);
  });
});

test('una escritura se reintenta una vez con la misma clave de idempotencia y conserva el error final', () => {
  const keys = [];
  return withFetch(async (url, options) => {
    keys.push(options.headers['Idempotency-Key']);
    return new Response('{"error":"INTERNAL_ERROR","message":"Ocurrió un error interno."}', {
      status: 500,
      headers: { 'content-type': 'application/json' },
    });
  }, async () => {
    await assert.rejects(
      api.post('/progress/failed-word', {}, { retryDelayMs: 1 }),
      (error) => error.status === 500 && error.message === 'Ocurrió un error interno.',
    );
    assert.equal(keys.length, 2);
    assert.ok(keys[0] && keys[0] === keys[1], 'El reintento debe reutilizar la clave para no duplicar el cambio.');
    keys.length = 0;
    await assert.rejects(api.post('/auth/register', {}, { maxRetries: 0 }));
    assert.equal(keys.length, 1, 'Las altas no se reintentan solas.');
  });
});

test('un 401 con sesión iniciada avisa a la app una vez; sin sesión no', () => {
  let expired = 0;
  setUnauthorizedHandler(() => { expired += 1; });
  return withFetch(async () => new Response('{"error":"UNAUTHORIZED","message":"El token no es válido o ha expirado."}', {
    status: 401,
    headers: { 'content-type': 'application/json' },
  }), async () => {
    await assert.rejects(api.post('/auth/login', {}, { maxRetries: 0 }), (error) => error.status === 401);
    assert.equal(expired, 0, 'Una contraseña incorrecta no es una sesión caducada.');
    setApiToken('caducado');
    await assert.rejects(api.get('/auth/me'), (error) => error.status === 401);
    assert.equal(expired, 1);
  }).finally(() => {
    setApiToken(null);
    setUnauthorizedHandler(null);
  });
});

test('una petición que no responde se cancela por tiempo y avisa con un mensaje claro', () => withFetch(
  (url, options) => new Promise((resolve, reject) => {
    options.signal.addEventListener('abort', () => {
      const error = new Error('aborted');
      error.name = 'AbortError';
      reject(error);
    });
  }),
  async () => {
    await assert.rejects(
      api.post('/auth/login', { email: 'a@b.c', password: 'x' }, { timeout: 20, maxRetries: 0 }),
      (error) => /tardó demasiado/.test(error.message) && isNetworkError(error),
    );
  },
));

test('sin conexión el error se distingue de una respuesta del servidor', () => withFetch(
  async () => { throw new TypeError('Failed to fetch'); },
  async () => {
    await assert.rejects(api.put('/auth/profile', {}, { retryDelayMs: 1 }), (error) => /No pudimos conectar/.test(error.message) && isNetworkError(error));
    assert.equal(isNetworkError(Object.assign(new Error('x'), { status: 401 })), false);
  },
));

test('una respuesta JSON malformada produce un error controlado', () => withFetch(
  async () => new Response('{no es json', { status: 200, headers: { 'content-type': 'application/json' } }),
  async () => {
    await assert.rejects(api.put('/auth/profile', {}), /no se pudo leer/);
  },
));

test('eliminar la cuenta usa DELETE con la contraseña en el cuerpo', () => {
  let request;
  return withFetch(async (url, options) => {
    request = { url, options };
    return new Response('{"deleted":true}', { status: 200, headers: { 'content-type': 'application/json' } });
  }, async () => {
    assert.deepEqual(await api.delete('/auth/account', { password: 'secreta' }), { deleted: true });
    assert.equal(request.options.method, 'DELETE');
    assert.deepEqual(JSON.parse(request.options.body), { password: 'secreta' });
  });
});

test('recuperación de contraseña solicita token y restablece clave (RF-023)', async () => {
  const requests = [];
  await withFetch(async (url, options) => {
    requests.push({ url, method: options.method, body: JSON.parse(options.body) });
    if (url.endsWith('/auth/forgot-password')) {
      return new Response(JSON.stringify({ resetToken: 'RESET123' }), { status: 200, headers: { 'content-type': 'application/json' } });
    }
    return new Response(JSON.stringify({ message: 'OK' }), { status: 200, headers: { 'content-type': 'application/json' } });
  }, async () => {
    const forgot = await api.post('/auth/forgot-password', { email: 'user@example.com' });
    assert.equal(forgot.resetToken, 'RESET123');
    const reset = await api.post('/auth/reset-password', { email: 'user@example.com', token: 'RESET123', newPassword: 'new-password' });
    assert.deepEqual(reset, { message: 'OK' });
  });
  assert.equal(requests.length, 2);
  assert.equal(requests[0].body.email, 'user@example.com');
  assert.equal(requests[1].body.newPassword, 'new-password');
});

test('la app usa la API por defecto, la demo local es explícita y producción exige HTTPS', () => {
  assert.deepEqual(resolveApiConfig({}), { mode: 'remote', baseUrl: DEFAULT_API_URL, error: null });
  assert.equal(resolveApiConfig({ apiUrl: ' https://api.sprache.app/api/ ' }).baseUrl, 'https://api.sprache.app/api');
  assert.deepEqual(resolveApiConfig({ dataMode: 'LOCAL', apiUrl: 'https://x.test' }), { mode: 'local', baseUrl: '', error: null });
  assert.equal(resolveApiConfig({ apiUrl: 'http://192.168.1.20:8080/api' }).error, null);
  assert.match(resolveApiConfig({ apiUrl: 'http://192.168.1.20:8080/api', production: true }).error, /HTTPS/);
  assert.equal(resolveApiConfig({ apiUrl: 'https://api.sprache.app/api', production: true }).error, null);
  assert.equal(resolveApiConfig({ production: true }).error, null);
  assert.match(resolveApiConfig({ apiUrl: 'api.sprache.app' }).error, /http/);
});
