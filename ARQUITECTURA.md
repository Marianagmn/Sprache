# Arquitectura y reglas de Sprache

Documento vivo: describe cómo está hecho el proyecto hoy. Si un cambio lo contradice, se actualiza en el mismo PR. Los tests citados fallan cuando el código deja de cumplir lo que aquí se dice.

## Piezas

| Pieza | Carpeta | Tecnología |
|---|---|---|
| App | `Sprache/` | Expo 58 / React Native 0.88 (Android, iOS y web) |
| API | `backend-to-ktor/` | Kotlin 2.4, Ktor 3.6, JWT; persistencia en Cloud Firestore o H2 |

La app habla solo con la API; la API es la única que toca la base de datos. Detalle de rutas: [api-specification.md](backend-to-ktor/api-specification.md). Dónde vive cada dato y qué pasa sin conexión: [OFFLINE_POLICY.md](OFFLINE_POLICY.md). Datos personales: [PRIVACIDAD.md](PRIVACIDAD.md).

## Capas de la app

De abajo arriba; cada capa solo importa de las inferiores (`tests/architecture.test.mjs` lo comprueba, junto con ciclos e imports sin usar):

1. `theme.js`, `data/` — tokens de diseño y contenido.
2. `services/` — lógica de negocio pura (sin React ni Expo), salvo tres adaptadores de plataforma: `authService` (almacenamiento), `germanVoiceService` (voz) y `hapticFeedback`.
3. `context/` — estado global (`AppContext`: sesión y operaciones; `MotionPreferencesContext`).
4. `components/` — interfaz reutilizable por dominio; `components/navigation` compone las pantallas.
5. `screens/` — pantallas.

Contratos entre capas: las pantallas usan `useApp()` para leer el usuario y ejecutar operaciones, nunca `apiService` para escribir; la corrección de ejercicios pasa por `services/exerciseTypes.js` (registro de tipos); los colores, espaciados y tipografías salen de `theme.js`.

## Backend

| Archivo | Responsabilidad |
|---|---|
| `Application.kt` | Arranque, configuración, JWT, CORS, cabeceras de seguridad, errores |
| `Routes.kt` | Rutas HTTP y validación de entrada |
| `UserAccountService.kt` | Casos de uso de cuenta |
| `UserState.kt` | Documento de usuario: creación, migración de versión y estadísticas derivadas |
| `Gamification.kt` | XP, rachas, insignias, retos, mascota |
| `AnswerEvaluation.kt` | Corrección de respuestas |
| `AiService.kt` | Tutor por reglas (sin proveedor externo) |
| `UserRepository.kt` | Contrato de persistencia; implementaciones `UserDatabase` (H2) y `FirestoreUserRepository` |

## Una sola fuente de verdad

El servidor decide. La app repite algunas reglas para la demo sin servidor y para pintar sin esperar; cada pareja tiene un test que falla si divergen:

| Regla | Servidor | App | Test de paridad |
|---|---|---|---|
| XP y nivel | `Gamification.kt` | `achievementService.js` | `gamification.test.mjs` |
| Retos semanales | `Gamification.kt` | `achievementService.js` | `personalization.test.mjs` |
| Accesorios del osito | `Gamification.kt` | `mascotRewardsService.js` | `gamification.test.mjs` |
| Repaso espaciado | `UserState.kt` | `spacedRepetitionService.js` | `gamification.test.mjs` |
| Corrección de respuestas | `AnswerEvaluation.kt` | `exerciseTypes.js` | `answer-normalization-cases.json` (ambos lados) |
| Evaluación inicial | `Routes.kt` | `placementAssessmentService.js` | `gamification.test.mjs` |
| Catálogo | `data/json/*.json` | `data/*.js` | `progress.test.mjs` |

## Qué significa cada número

Estas cifras miden **uso y práctica, no dominio del idioma**. No permiten afirmar que alguien "sabe" alemán de cierto nivel.

| Cifra | Definición exacta |
|---|---|
| Tiempo practicado | Suma de `durationSeconds` de las sesiones completadas: tiempo con la lección abierta y la app en primer plano. El servidor lo limita a 2 h por sesión y al tiempo real transcurrido. |
| Día | Día natural en la zona horaria del usuario (`timezone`), no en UTC. |
| Semana | De lunes a domingo en esa zona horaria. |
| Racha | Días consecutivos con al menos una sesión; sigue viva si se practicó hoy o ayer. |
| Meta diaria cumplida | Segundos practicados ese día ≥ meta en minutos × 60. |
| Precisión | Aciertos ÷ preguntas de todas las sesiones, redondeado. Es el acierto inmediato, no el recuerdo posterior. |
| Palabras aprendidas | Palabras distintas acertadas al menos una vez. No implica que se recuerden después. |
| XP | Por sesión: 20 + 10 × aciertos + minutos (máx. 20). 100 XP por nivel de XP. |
| Nivel (A1–B2) | Nivel de la ruta elegido o sugerido por la evaluación inicial de 3 preguntas; no es una certificación. |
| Dificultad adaptativa | Últimas 3 prácticas: < 60 % de acierto → reforzar; ≥ 90 % en las tres → se ofrece el reto del nivel. |

## Entornos

| Entorno | App | API |
|---|---|---|
| Desarrollo | `EXPO_PUBLIC_API_URL` (por defecto `http://localhost:8080/api`) | Sin variables: H2 local y clave JWT generada en `data/.dev-jwt-secret` |
| Pruebas | `EXPO_PUBLIC_DATA_MODE=local` (demo sin servidor) o API en memoria (`npm run test:e2e:remote`) | H2 en memoria |
| Producción | `EXPO_PUBLIC_API_URL=https://…` | `SPRACHE_ENV=production` + `JWT_SECRET` + `CORS_ORIGINS` + proveedor de base de datos |

Lo que se valida solo al arrancar en producción (hay tests de cada punto):

- **App:** no arranca con la demo local ni con una API que no sea `https://`.
- **API:** no arranca sin `JWT_SECRET` (≥ 32 caracteres) ni sin `CORS_ORIGINS`; rechaza toda petición que no llegue por HTTPS (cabecera `X-Forwarded-Proto` del proxy), solo admite orígenes web `https` y envía HSTS.

Lista de despliegue (no automatizable desde el repositorio): poner la API detrás de un proxy o plataforma que termine TLS y envíe `X-Forwarded-Proto`; comprobar el certificado; guardar `JWT_SECRET` en el gestor de secretos de la plataforma; en Firestore, usar credenciales de la plataforma (ADC), nunca un JSON de cuenta de servicio en el repositorio.

## Calidad: qué se comprueba y cómo

| Qué | Comando | Dónde corre |
|---|---|---|
| Lógica, paridad con el backend, arquitectura, privacidad, contraste, permisos, rendimiento | `npm test` (en `Sprache/`) | local y CI |
| Cobertura mínima de `services/` (88 % líneas, 72 % ramas) | `npm run test:coverage` | local y CI |
| Flujos web con la demo local y auditoría de accesibilidad (nombre accesible, 44 px, 320 px de ancho, texto al 200 %) | `npm run test:e2e` | local y CI |
| App contra el backend real (registro, 6 formatos de ejercicio, borrador, sesión, repasos, borrado) | `npm run test:e2e:remote` | local y CI |
| API: contrato, seguridad, concurrencia, persistencia, producción, cobertura ≥ 80 % | `./gradlew check` (en `backend-to-ktor/`) | local y CI |
| Secretos en el historial y vulnerabilidades de dependencias | — | CI (`.github/workflows/ci.yml`) |

Presupuestos de rendimiento (mediana, con 2.200 sesiones y 600 palabras): elegir la práctica de Inicio < 40 ms, estadísticas < 25 ms, XP/insignias/retos < 40 ms, agrupar el catálogo < 10 ms, guardar una práctica < 60 ms; en el servidor, recalcular estadísticas < 150 ms.

### Lo que estas pruebas no cubren

Todo lo anterior corre en navegador (Chromium) y en JVM. No hay pruebas en dispositivos Android/iOS reales ni con VoiceOver/TalkBack, ni medidas de arranque, memoria o batería en móviles, ni pruebas con Firestore real. Tampoco sustituyen la revisión lingüística del contenido por un docente ni las pruebas con usuarios.
