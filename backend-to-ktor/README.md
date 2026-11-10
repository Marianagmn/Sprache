# Backend Sprache — Kotlin y Ktor

Backend REST ejecutable de Sprache, desarrollado con Kotlin, Ktor 3, H2 y JWT. Lee el catálogo existente de `data/json/`, conserva cuentas y progreso en una base H2 local y expone las rutas descritas en [api-specification.md](./api-specification.md).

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

La aplicación Expo permanece en modo local por defecto. Para habilitar las operaciones remotas, define en `Sprache/.env`:

```env
EXPO_PUBLIC_API_URL=http://localhost:8080/api
```

En un teléfono físico, reemplaza `localhost` por la dirección IP accesible de la máquina que ejecuta Ktor. Reinicia Expo después de modificar la variable.

## Configuración

| Variable | Predeterminado | Uso |
|---|---|---|
| `PORT` | `8080` | Puerto HTTP |
| `SPRACHE_DB_URL` | `jdbc:h2:file:./data/sprache;DB_CLOSE_ON_EXIT=FALSE` | URL JDBC; H2 mantiene los datos en `backend-to-ktor/data/` al ejecutar desde el proyecto |
| `SPRACHE_DB_USER` | `sa` | Usuario de la base |
| `SPRACHE_DB_PASSWORD` | vacío | Contraseña de la base local |
| `JWT_SECRET` | Clave local generada en desarrollo | Clave de firma JWT (mínimo 32 caracteres). **Obligatoria con `SPRACHE_ENV=production`** |
| `SPRACHE_ENV` | vacío | Con `production` el servidor no arranca sin `JWT_SECRET` |
| `JWT_ISSUER` | `sprache-api` | Emisor JWT |
| `JWT_TTL_SECONDS` | `86400` | Vigencia del token (60–2592000 segundos) |
| `CORS_ORIGINS` | `localhost:8081`, `127.0.0.1:8081`, `localhost:19006` (Expo web local) | Lista de hosts permitidos separada por comas |

Al desplegar define `SPRACHE_ENV=production`, `JWT_SECRET` y `CORS_ORIGINS`. Configura TLS y secretos mediante el entorno de despliegue. CORS no reemplaza autenticación ni es un control de acceso para clientes móviles.

## Rutas

Incluye salud, autenticación/perfil, actividades, lecciones (incluidos repasos y completado), lecturas, teoría, progreso, logros/retos semanales, evaluación inicial y personalización de mascota. Las rutas privadas requieren la cabecera `Authorization` con esquema Bearer y JWT.

Las respuestas de error usan JSON `{ "error": "...", "message": "..." }`. Consulta el contrato y sus payloads en [api-specification.md](./api-specification.md).

## Estructura del código

| Archivo | Contenido |
|---|---|
| `Application.kt` | `main`, configuración, JWT, CORS, manejo de errores |
| `Routes.kt` | Rutas HTTP agrupadas por área |
| `Gamification.kt` | XP, nivel, rachas, insignias, retos y mascota (fuente de verdad en modo remoto) |
| `UserState.kt` | Creación del usuario y estadísticas derivadas de sus sesiones |
| `UserDatabase.kt` | Persistencia H2, bloqueo optimista e idempotencia |
| `ContentCatalog.kt` | Carga del catálogo desde `data/json/` |

Las rachas, metas y retos se cuentan en la zona horaria del usuario (`timezone`, enviada por la app). Las estadísticas derivadas se recalculan al leer, así que la racha no queda congelada si el usuario deja de practicar.

## Persistencia y pruebas

- Las contraseñas se almacenan con BCrypt; el backend nunca devuelve hashes.
- H2 guarda cuentas, perfil, sesiones, palabras, progreso y estado de mascota en la fila JSON de cada usuario; las actualizaciones de usuario se realizan dentro de una transacción JDBC.
- Los datos de actividades, lecciones, lecturas y teoría se cargan de los JSON versionados en `data/json/`.
- `src/test/kotlin/` incluye pruebas HTTP con una base H2 en memoria.
- `./gradlew clean` elimina solo productos de compilación; no elimina la base H2 guardada en `data/`.
- **Control de concurrencia:** La tabla `users` incluye un campo `version` para optimistic locking. Las actualizaciones concurrentes generan error 409 Conflict si el registro fue modificado por otra operación. Ver `CI_INSTRUCTIONS.md` para la configuración de CI.
