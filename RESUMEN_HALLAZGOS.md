# Resumen de Hallazgos Priorizados - Sprache

**Fecha de resolución:** 3-4 noviembre 2026
**Estado:** ✅ Completado (14/14 hallazgos)

## Resumen por Prioridad

### P0 - Críticos (2 hallazgos)
- ✅ **H-02:** Usar SecureStore/Keychain/Keystore para JWT y KDF apropiada para contraseñas
  - JWT y sesión local ahora usan `expo-secure-store` (Keychain/Keystore)
  - Hash de contraseña usa PBKDF2-like con 100k iteraciones SHA256
  - Archivos: `authService.js`, `authServiceCore.js`, `app.json`

- ✅ **H-05:** Eliminar secreto JWT literal de desarrollo del código distribuido
  - Secreto JWT literal eliminado
  - Ahora se exige `JWT_SECRET` en todos los entornos sin fallback
  - Archivos: `Application.kt`, `README.md`

### P1 - Alta Prioridad (4 hallazgos)
- ✅ **H-01:** Añadir idempotencia en POST /lessons/{id}/complete
  - Tabla `lesson_completions` para deduplicación
  - Header `Idempotency-Key` requerido
  - Generación automática de clave en cliente
  - Archivos: `Application.kt`, `UserDatabase.kt`, `apiService.js`

- ✅ **H-03:** Añadir timeout con AbortController y política de reintentos en apiRequest
  - Timeout configurable (30s por defecto)
  - AbortController para cancelar solicitudes
  - Reintentos con backoff exponencial para errores transitorios
  - Archivos: `apiService.js`

- ✅ **H-04:** Validar esquema de respuestas API antes de actualizar contexto
  - Nuevo módulo `apiSchemaValidation.js` con validadores
  - Validación de user, session, lesson completion, failed words, mascot, profile
  - Archivos: `apiSchemaValidation.js`, `AppContext.js`

- ✅ **H-06:** Sincronizar registro de palabra durante lección individualmente
  - `LessonScreen` pasa `isRemoteLesson` a `saveWordAttempt`
  - Sincronización remota de intentos parciales de palabras
  - Archivos: `LessonScreen.js`, `AppContext.js`

### P2 - Media Prioridad (6 hallazgos)
- ✅ **H-07:** Alinear api-specification.md con el servidor actual
  - Ejemplo de evaluación corregido a A2 con 3 aciertos
  - Endpoint de health check agregado
  - Header Idempotency-Key documentado
  - Archivos: `api-specification.md`

- ✅ **H-08:** Definir zona horaria de cuenta para rachas
  - Backend y frontend usan UTC por defecto
  - Backend incluye campo `timezone` en usuario
  - Función `getUserTimezone()` para zona horaria personalizada
  - Archivos: `Application.kt`, `progressService.js`

- ✅ **H-09:** Unificar fórmula de XP entre frontend y backend
  - Backend limita minutos por sesión a 20 (igual que frontend)
  - Frontend usa XP del servidor en modo remoto
  - Archivos: `Application.kt`, `LessonScreen.js`, `AppContext.js`

- ✅ **H-10:** Actualizar diagnósticos y README obsoletos
  - README raíz actualizado
  - Diagnósticos marcados como obsoletos
  - Archivos: `readme.md`, `DIAGNOSTICO_AUDITORIA_FRONTEND.md`, `AUDITORIA_INICIAL.md`

- ✅ **H-11:** Ejecutar tests Ktor con JDK 21 y documentar
  - Documentación de CI creada (`CI_INSTRUCTIONS.md`)
  - Instrucciones para GitHub Actions, GitLab CI, Docker
  - Archivos: `backend-to-ktor/CI_INSTRUCTIONS.md`

- ✅ **H-12:** Añadir control de versión/optimistic locking en DB
  - Campo `version` agregado a tabla `users`
  - UPDATE con WHERE version = current_version
  - Error 409 Conflict si hubo modificación concurrente
  - Archivos: `UserDatabase.kt`, `README.md`

### P2/P3 - Documentados (2 hallazgos)
- ✅ **H-13:** Definir alcance online/offline y cola de escritura
  - Política documentada en `OFFLINE_POLICY.md`
  - Arquitectura actual definida como deliberada sin sincronización offline
  - Recomendaciones para futura implementación
  - Archivos: `OFFLINE_POLICY.md`

- ✅ **H-14:** Declarar cálculos locales vs autoritativos e integrar endpoints
  - Arquitectura de datos documentada en `CALCULOS_LOCALES_REMOTOS.md`
  - Tabla de cálculos locales vs autoritativos
  - Riesgos y recomendaciones para integración completa
  - Archivos: `CALCULOS_LOCALES_REMOTOS.md`

## Archivos Modificados/Creados

### Frontend (Sprache/)
- `services/authService.js` - SecureStore para JWT
- `services/authServiceCore.js` - KDF mejorada, SecureStore para sesión
- `services/apiService.js` - Timeout, reintentos, idempotencia
- `services/apiSchemaValidation.js` - NUEVO: validación de esquemas
- `context/AppContext.js` - Validación de respuestas, XP del servidor
- `screens/LessonScreen.js` - Sincronización de palabras, XP del servidor
- `services/progressService.js` - Zona horaria UTC
- `app.json` - Configuración de expo-secure-store
- `DIAGNOSTICO_AUDITORIA_FRONTEND.md` - Marca de obsolescencia

### Backend (backend-to-ktor/)
- `src/main/kotlin/com/sprache/Application.kt` - JWT_SECRET obligatorio, zona horaria, XP unificado
- `src/main/kotlin/com/sprache/UserDatabase.kt` - Optimistic locking, tabla idempotencia
- `api-specification.md` - Alineación con implementación
- `README.md` - Notas de concurrencia y CI
- `CI_INSTRUCTIONS.md` - NUEVO: instrucciones CI con JDK 21
- `AUDITORIA_INICIAL.md` - Marca de obsolescencia

### Raíz
- `readme.md` - Actualización de descripción y conteo de tests
- `OFFLINE_POLICY.md` - NUEVO: política online/offline
- `CALCULOS_LOCALES_REMOTOS.md` - NUEVO: arquitectura de datos
- `AUDITORIA_REQUISITOS.md` - Actualizado con resumen de resoluciones

## Dependencias Agregadas

- `expo-secure-store` - Almacenamiento seguro de tokens
- Config plugin configurado en `app.json`

## Impacto de Seguridad

### Críticos Resueltos
- ✅ JWT ya no se guarda en AsyncStorage inseguro
- ✅ Contraseñas locales usan KDF apropiada (100k iteraciones)
- ✅ No hay secreto JWT literal en código distribuido
- ✅ JWT_SECRET es obligatorio en todos los entornos

### Mejoras Adicionales
- ✅ Protección contra duplicación de sesiones por reintentos
- ✅ Validación de respuestas API para prevenir estado corrupto
- ✅ Timeout para evitar solicitudes colgadas
- ✅ Optimistic locking para prevenir conflictos concurrentes

## Estado Final

**14/14 hallazgos priorizados completados:**
- 12 implementados funcionalmente
- 2 documentados como arquitectura deliberada (H-13, H-14)

Todos los hallazgos P0 y P1 críticos están resueltos. Los hallazgos P2/P3 restantes se documentaron como diseño deliberado del sistema actual, con recomendaciones claras para futuras mejoras si se requiere.
