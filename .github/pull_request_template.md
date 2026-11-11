## Qué cambia

<!-- Una o dos frases. -->

## Comprobaciones

- [ ] `npm run check` y `npm run test:e2e` en `Sprache/` (si toca la app)
- [ ] `./gradlew check` en `backend-to-ktor/` (si toca la API)
- [ ] `npm run test:e2e:remote` (si cambia el contrato entre app y API)

## Documentación

Marca lo que aplique; si el cambio contradice un documento, actualízalo en este mismo PR.

- [ ] Cambia una regla compartida (XP, retos, repasos, corrección) → app, backend y su test de paridad ([ARQUITECTURA.md](../ARQUITECTURA.md))
- [ ] Cambia rutas o respuestas → [api-specification.md](../backend-to-ktor/api-specification.md)
- [ ] Guarda un dato nuevo del usuario → `Sprache/data/privacy.js` y [PRIVACIDAD.md](../PRIVACIDAD.md)
- [ ] Cambia dónde viven los datos o el comportamiento sin conexión → [OFFLINE_POLICY.md](../OFFLINE_POLICY.md)
- [ ] Cierra un requisito → se quita su fila de [AUDITORIA_REQUISITOS.md](../AUDITORIA_REQUISITOS.md)
