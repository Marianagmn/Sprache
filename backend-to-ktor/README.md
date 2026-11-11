# Backend Sprache — Kotlin y Ktor

Backend REST ejecutable de Sprache, desarrollado con Kotlin, Ktor 3, H2 (desarrollo) o Cloud Firestore (configurable) y JWT propio. Lee el catálogo existente de `data/json/` y expone las rutas descritas en [api-specification.md](./api-specification.md). La app Expo sigue hablando únicamente con Ktor; las credenciales de servicio Firebase nunca se distribuyen en el cliente.

## Requisitos

- Cualquier JDK 17 o superior para arrancar Gradle (probado con JDK 25). El código se compila y ejecuta con JDK 21; si no lo tienes, Gradle lo descarga solo la primera vez.
- Gradle Wrapper incluido (Gradle 9.8).
- Acceso a Maven Central la primera vez para resolver dependencias.

## Abrir y ejecutar en IntelliJ IDEA

1. **File → Open** y elige la carpeta `backend-to-ktor` (no la raíz del repositorio). IntelliJ importa el proyecto Gradle.
2. Ejecuta la configuración **Sprache API** (arriba a la derecha), o abre `src/main/kotlin/com/sprache/Application.kt` y pulsa la flecha verde junto a `fun main`.
3. El servidor queda en `http://localhost:8080`; comprueba `http://localhost:8080/api/health`.

No hace falta configurar nada para desarrollo: sin `JWT_SECRET` el servidor genera una clave local en `data/.dev-jwt-secret` (ignorada por git) y lo avisa en el log.

## Compilar, probar y ejecutar desde la terminal

Desde `backend-to-ktor/`:

```bash
./gradlew test
./gradlew build
./gradlew run
```

La aplicación Expo usa esta API por defecto (`http://localhost:8080/api`). Para apuntar a otra dirección copia `Sprache/.env.example` como `Sprache/.env`:

```env
EXPO_PUBLIC_API_URL=http://localhost:8080/api
```

En un teléfono físico, reemplaza `localhost` por la dirección IP accesible de la máquina que ejecuta Ktor. Reinicia Expo después de modificar la variable.

## Usar Firebase (Cloud Firestore)

1. Copia `.env.example` como `.env` y pon `FIREBASE_PROJECT_ID=<id de tu proyecto>`.
2. Da credenciales al servidor: variable de entorno `GOOGLE_APPLICATION_CREDENTIALS` con la ruta al JSON de la cuenta de servicio (guardado fuera del repositorio), o `gcloud auth application-default login`.
3. Arranca el servidor. Si no puede conectar, se detiene con un mensaje claro. Comprueba el almacén en uso:

   ```bash
   curl http://localhost:8080/api/health
   ```

   Debe responder `"database":"firestore"`. Con `"database":"h2"` las cuentas se están guardando en este equipo.
4. Para llevar a Firestore las cuentas que ya existan en la base H2 local (se puede repetir; no pisa las que ya estén):

   ```bash
   ./gradlew migrateToFirestore
   ```

## Configuración

| Variable | Predeterminado | Uso |
|---|---|---|
| `PORT` | `8080` | Puerto HTTP |
| `SPRACHE_DATABASE_PROVIDER` | `firestore` si hay `FIREBASE_PROJECT_ID`; si no, `h2` | Fuerza el almacén: `h2` o `firestore` |
| `SPRACHE_DB_URL` | `jdbc:h2:file:./data/sprache;DB_CLOSE_ON_EXIT=FALSE` | URL JDBC; H2 mantiene los datos en `backend-to-ktor/data/` al ejecutar desde el proyecto |
| `SPRACHE_DB_USER` | `sa` | Usuario de la base |
| `SPRACHE_DB_PASSWORD` | vacío | Contraseña de la base local |
| `FIREBASE_PROJECT_ID` | — | Proyecto de Google Cloud/Firebase; obligatorio con `SPRACHE_DATABASE_PROVIDER=firestore` |
| `FIRESTORE_EMULATOR_HOST` | — | Opcional, por ejemplo `127.0.0.1:8085`; habilita el emulador local y credenciales sin autenticación |
| `JWT_SECRET` | Clave local generada en desarrollo | Clave de firma JWT (mínimo 32 caracteres). **Obligatoria con `SPRACHE_ENV=production`** |
| `SPRACHE_ENV` | vacío | Con `production` el servidor no arranca sin `JWT_SECRET` |
| `JWT_ISSUER` | `sprache-api` | Emisor JWT |
| `JWT_TTL_SECONDS` | `86400` | Vigencia del token (60–2592000 segundos) |
| `CORS_ORIGINS` | `localhost:8081`, `127.0.0.1:8081`, `localhost:19006` (Expo web local) | Lista de hosts permitidos separada por comas |

Al desplegar define `SPRACHE_ENV=production`, `JWT_SECRET` y `CORS_ORIGINS`. Configura TLS y secretos mediante el entorno de despliegue. CORS no reemplaza autenticación ni es un control de acceso para clientes móviles.

## H2 y Firebase Firestore

H2 sigue siendo el predeterminado para desarrollo y tests. Para habilitar Firestore:

1. Crea un proyecto Firebase/Google Cloud, habilita **Cloud Firestore** y crea su base de datos en la ubicación elegida.
2. Concede a la identidad del servidor el rol IAM mínimo necesario para leer/escribir Firestore. En Google Cloud usa una service account asociada al servicio o Workload Identity; localmente usa Application Default Credentials (`gcloud auth application-default login`) o el emulador.
3. Configura `SPRACHE_DATABASE_PROVIDER=firestore` y `FIREBASE_PROJECT_ID`. Para pruebas locales, inicia Firebase Emulator Suite y establece `FIRESTORE_EMULATOR_HOST=127.0.0.1:8085`.
4. No guardes service-account JSON en el repo ni en `Sprache/`, no lo publiques como secreto Expo y no deshabilites Firestore Security Rules como sustituto de autorización. El SDK Admin/servidor tiene acceso privilegiado y las reglas de Firestore no autorizan esas peticiones: Ktor valida JWT y permisos.
5. Inicia el mismo backend Ktor; el cliente Expo continúa usando `EXPO_PUBLIC_API_URL=http://<host>:8080/api`.

La implementación conserva temporalmente BCrypt y el JWT de Sprache: **Firebase Authentication no está activado ni sustituye el login existente**. El repositorio separa el documento de perfil/estado actual de una subcolección `sessions`, y guarda claves de idempotencia como documentos de finalización. Actualizaciones de perfil y finalización usan transacciones Firestore. Al reiniciar progreso se cambia la generación activa de sesiones para que las lecturas futuras no la incluyan; las generaciones previas requieren política de retención/limpieza independiente. El historial deja de inflar el documento principal, que está limitado por Firestore.

La selección de Firestore no migra automáticamente cuentas existentes de H2 ni cuentas locales de AsyncStorage. Exportación, importación/migración, borrado de cuenta y pruebas contra un proyecto cloud deben planificarse antes de producción. Para mantener los tests seguros y sin facturación, usa H2 en CI y emulator para integración Firestore.

## Rutas

Incluye salud, autenticación/perfil, actividades, lecciones (incluidos repasos y completado), lecturas, teoría, progreso, logros/retos semanales, evaluación inicial y personalización de mascota. Las rutas privadas requieren la cabecera `Authorization` con esquema Bearer y JWT.

Las respuestas de error usan JSON `{ "error": "...", "message": "..." }`. Consulta el contrato y sus payloads en [api-specification.md](./api-specification.md).

## Estructura del código

| Archivo | Contenido |
|---|---|
| `Application.kt` | Composition root, configuración, JWT, selección del repositorio, CORS y manejo de errores |
| `Routes.kt` | Controllers HTTP: parseo/validación de transporte y llamadas a modelos/casos de uso |
| `UserRepository.kt` | Contrato de persistencia entre controladores/casos de uso y adaptadores |
| `UserAccountService.kt` | Casos de uso de registro/login (modelo/servicio) |
| `UserDatabase.kt` | Adaptador H2, transacciones y pruebas locales |
| `FirestoreUserRepository.kt` | Adaptador Firestore server-side, ADC/emulador e idempotencia transaccional |
| `Gamification.kt` | XP, nivel, rachas, insignias, retos y mascota (fuente de verdad en modo remoto) |
| `UserState.kt` | Creación del usuario y estadísticas derivadas de sus sesiones |
| `UserDatabase.kt` | Persistencia H2, bloqueo optimista e idempotencia |
| `ContentCatalog.kt` | Carga del catálogo desde `data/json/` |

Las rachas, metas y retos se cuentan en la zona horaria del usuario (`timezone`, enviada por la app). Las estadísticas derivadas se recalculan al leer, así que la racha no queda congelada si el usuario deja de practicar.

## Persistencia y pruebas

- Las contraseñas se almacenan con BCrypt; el backend nunca devuelve hashes.
- El adaptador H2 guarda el agregado de usuario en una fila JSON y las finalizaciones idempotentes en su propia tabla, dentro de transacciones JDBC.
- El adaptador Firestore guarda perfil/estado separado del historial de sesiones; las sesiones activas se alojan en la subcolección `sessions` y la clave idempotente hace replay de la respuesta en la transacción correspondiente.
- Los datos de actividades, lecciones, lecturas y teoría se cargan de los JSON versionados en `data/json/`.
- `src/test/kotlin/` incluye pruebas HTTP con una base H2 en memoria.
- `./gradlew clean` elimina solo productos de compilación; no elimina la base H2 guardada en `data/`.
- **Control de concurrencia:** La tabla `users` incluye un campo `version` para optimistic locking. Las actualizaciones concurrentes generan error 409 Conflict si el registro fue modificado por otra operación. Ver `CI_INSTRUCTIONS.md` para la configuración de CI.
