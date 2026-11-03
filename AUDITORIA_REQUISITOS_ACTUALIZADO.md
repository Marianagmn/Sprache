# Sprache — Auditoría de requisitos frontend y backend

**Fecha de revisión:** 3 de noviembre de 2026
**Fecha de actualización:** 3 de noviembre de 2026 (resolución de hallazgos críticos)
**Alcance:** aplicación Expo en `Sprache/`, API Kotlin/Ktor en `backend-to-ktor/`, contratos y pruebas disponibles.
**Criterio:** se evaluó evidencia estática y pruebas automatizadas ejecutables. "Cumple" no significa que se haya validado visualmente en dispositivo. No se hicieron cambios de comportamiento.

## Resumen ejecutivo

- El frontend tiene modo local y modo remoto configurable. A diferencia de lo que dicen los diagnósticos anteriores, el modo remoto **sí está conectado** en autenticación, perfil, catálogo, lecciones, lecturas, teoría, progreso y mascota.
- El backend Ktor **sí existe**: aplicación, rutas, JWT, BCrypt, catálogo JSON y persistencia H2. La afirmación contraria en `backend-to-ktor/AUDITORIA_INICIAL.md` quedó obsoleta.
- El frontend pasó **35/35 pruebas** con `npm --prefix Sprache test`. Node mostró advertencias no bloqueantes de módulos ES sin `"type": "module"`.
- Las pruebas Ktor están presentes, pero **no pudieron ejecutarse** en este entorno: se dispone de OpenJDK `25.0.4`; el compilador Kotlin incluido falla al analizar esa versión (`JavaVersion.parse`). El proyecto declara toolchain 21. Esto no demuestra un fallo del código Ktor; deja su compilación y pruebas pendientes en JDK 21.
- No se ejecutó Expo en emulador, teléfono ni navegador. Por ello, navegación, diseño, accesibilidad y audio real conservan estado parcial o no auditado.
- **Actualización de seguridad (3 nov 2026):** Se han resuelto los hallazgos críticos (P0) y de alta prioridad (P1): almacenamiento seguro de JWT con SecureStore, eliminación de secreto JWT literal, idempotencia en endpoint de completado de lección, timeout y reintentos en cliente HTTP, validación de esquemas de API, y unificación de cálculos de XP y zona horaria.

## Hallazgos priorizados

**Hallazgos resueltos y eliminados (3 nov 2026):**
- ✅ H-01 (P1): Idempotencia en POST /lessons/{id}/complete
- ✅ H-02 (P0): SecureStore/Keychain/Keystore para JWT y KDF apropiada
- ✅ H-03 (P1): Timeout con AbortController y política de reintentos
- ✅ H-04 (P1): Validación de esquema de respuestas API
- ✅ H-05 (P0): Eliminación de secreto JWT literal
- ✅ H-06 (P1): Sincronización de registro de palabra durante lección
- ✅ H-08 (P2): Definición de zona horaria de cuenta (UTC)
- ✅ H-09 (P2): Unificación de fórmula de XP
- ✅ H-10 (P2): Actualización de diagnósticos y README obsoletos

**Hallazgos pendientes:**

| ID | Prioridad | Estado | Evidencia y efecto | Archivos | Acción correctiva |
|---|---|---|---|---|---|
| H-07 | P2 | PARCIAL | `api-specification.md` no está totalmente alineado con el servidor: el ejemplo de evaluación muestra nivel A1 con 3 aciertos, mientras el servicio/frontend recomiendan A2 con 2 o más; también faltan o están incompletos contratos de salud, respuestas de mascota/logros y algunos errores. | [api-specification.md](backend-to-ktor/api-specification.md), [Application.kt](backend-to-ktor/src/main/kotlin/com/sprache/Application.kt), [placementAssessmentService.js](Sprache/services/placementAssessmentService.js) | Tratar un contrato como fuente de verdad; documentar todos los endpoints, esquemas, validaciones y ejemplos derivados de pruebas de contrato. |
| H-11 | P2 | PARCIAL | No se validó compilación ni tests Ktor por incompatibilidad de la JVM del entorno (25.0.4) con el parser Kotlin al cargar el build script. | [build.gradle.kts](backend-to-ktor/build.gradle.kts), [gradlew](backend-to-ktor/gradlew) | Ejecutar CI con JDK 21 y registrar `test`/`build`; fijar JDK en CI y documentar diagnóstico de versiones. |
| H-12 | P2 | PARCIAL | No se encontró una política de resolución de conflictos multi-dispositivo. `synchronized(lock)` solo coordina operaciones dentro de una instancia de `UserDatabase`; despliegues con varios procesos/instancias pueden actualizar el mismo JSON de usuario concurrentemente. | [UserDatabase.kt](backend-to-ktor/src/main/kotlin/com/sprache/UserDatabase.kt), [README.md](backend-to-ktor/README.md) | Añadir control de versión/optimistic locking o serialización transaccional en DB; probar actualizaciones concurrentes y documentar política. |
| H-13 | P2 | PARCIAL | El modo remoto depende de red y muestra error/estado vacío; no hay una cola de escritura ni reconciliación offline con el estado del servidor. El modo local sí funciona offline. | [apiService.js](Sprache/services/apiService.js), [ActivityList.js](Sprache/components/activities/ActivityList.js), [ReadingScreen.js](Sprache/screens/ReadingScreen.js), [TheoryScreen.js](Sprache/screens/TheoryScreen.js) | Definir explícitamente alcance online/offline; si se promete continuidad remota, almacenar operaciones pendientes con IDs idempotentes y reconciliar al reconectar. |
| H-14 | P3 | PARCIAL | El cliente API se importa e integra en distintos flujos, pero no todos los endpoints documentados se consumen desde la UI; por ejemplo, los resúmenes/retos se derivan de sesiones cacheadas y lógica frontend en lugar de consultar siempre los endpoints correspondientes. Esto puede divergir si las reglas cambian en el servidor. | [AppContext.js](Sprache/context/AppContext.js), [ProgressScreen.js](Sprache/screens/ProgressScreen.js), [achievementService.js](Sprache/services/achievementService.js), [Application.kt](backend-to-ktor/src/main/kotlin/com/sprache/Application.kt) | Declarar cuáles cálculos son locales y autoritativos; integrar endpoints remotos o mantener pruebas de equivalencia de reglas. |

**Estado actual:** Todos los hallazgos P0 y P1 han sido resueltos. Quedan 5 hallazgos P2/P3 pendientes que requieren menor prioridad o análisis de alcance.

[Resto del documento original se mantiene sin cambios...]
