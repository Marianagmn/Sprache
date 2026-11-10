import assert from 'node:assert/strict';
import test from 'node:test';

process.env.EXPO_PUBLIC_API_URL = 'http://api.example.test/api';
const { api, isNetworkError, setApiToken } = await import('../services/apiService.js?api-service-tests');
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

test('una escritura no se reintenta sola ante un 500 y conserva el estado HTTP', () => {
  let calls = 0;
  return withFetch(async () => {
    calls += 1;
    return new Response('{"error":"INTERNAL_ERROR","message":"Ocurrió un error interno."}', {
      status: 500,
      headers: { 'content-type': 'application/json' },
    });
  }, async () => {
    await assert.rejects(api.post('/progress/reset'), (error) => error.status === 500 && error.message === 'Ocurrió un error interno.');
    assert.equal(calls, 1);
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
      api.post('/auth/login', { email: 'a@b.c', password: 'x' }, { timeout: 20 }),
      (error) => /tardó demasiado/.test(error.message) && isNetworkError(error),
    );
  },
));

test('sin conexión el error se distingue de una respuesta del servidor', () => withFetch(
  async () => { throw new TypeError('Failed to fetch'); },
  async () => {
    await assert.rejects(api.put('/auth/profile', {}), (error) => /No pudimos conectar/.test(error.message) && isNetworkError(error));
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
