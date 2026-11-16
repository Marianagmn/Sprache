# Sprache — aplicación móvil para aprender alemán (A1–B2)

Proyecto final de *Desarrollo de Aplicaciones Móviles* · Fundación Universitaria Konrad Lorenz.
Integrantes: Julian David Cristancho Niño · Mariana Alejandra Gordillo Meneses.

Dos piezas que se comunican por HTTPS + JSON:

| Pieza | Carpeta | Tecnología |
|---|---|---|
| **App móvil** | `Sprache/` | React Native 0.88 con Expo SDK 58 (Android, iOS y web) |
| **API REST** | `backend-to-ktor/` | Kotlin 2.4 + Ktor 3.6 (JDK 21), JWT, BCrypt |
| **Base de datos** | — | Cloud Firestore (Firebase) o H2 (SQL local, por defecto) |

El documento completo del proyecto (análisis, diseño, arquitectura, pruebas y evidencias) está en `ProyectoFinal_Sprache.pdf`.

## Contenido de la entrega

```
ProyectoFinal_Sprache.pdf    documento final
Frontend_Sprache.zip         código de la app React Native
Backend_Sprache.zip          código del backend Ktor (+ reglas de Firestore)
BaseDatos_Sprache.sql        script SQL de las tablas (H2) y descripción del modelo de Firestore
README.md                    este archivo
evidencias/                  capturas y salidas de consola de las pruebas
```

## Requisitos previos

| Herramienta | Versión | Para qué |
|---|---|---|
| Node.js + npm | Node 24 | App Expo |
| JDK | 17 o superior (probado con 25) | Ejecuta Gradle; el código se compila con JDK 21, que Gradle descarga solo |
| IntelliJ IDEA | opcional | Abrir y ejecutar el backend |
| Chrome / Chromium | reciente | App web y pruebas E2E |
| Android Studio o Expo Go | opcional | Emulador o teléfono |
| Proyecto de Firebase | opcional | Solo para usar Firestore en vez de H2 |

## Instalación y ejecución

### 1. Base de datos

**H2 (por defecto):** no requiere nada. Las tablas se crean solas al arrancar el servidor; `BaseDatos_Sprache.sql` permite crearlas a mano.

**Cloud Firestore:**

1. En <https://console.firebase.google.com> crea un proyecto y, en *Build → Firestore Database*, crea la base **(default)** en modo Nativo.
2. En *Configuración del proyecto → Cuentas de servicio* genera una clave privada y guárdala **fuera del repositorio**.
3. Copia `backend-to-ktor/.env.example` como `backend-to-ktor/.env` y define `FIREBASE_PROJECT_ID=<id del proyecto>`.
4. Define `GOOGLE_APPLICATION_CREDENTIALS=/ruta/fuera/del/repo/clave.json` en el entorno o en la configuración de ejecución de IntelliJ.
5. Despliega las reglas (deniegan el acceso directo de clientes): `firebase deploy --only firestore:rules`.
6. Opcional, para llevar las cuentas de H2 a Firestore: `./gradlew migrateToFirestore`.

### 2. Backend (Ktor)

```bash
cd backend-to-ktor
./gradlew run
```

En IntelliJ: *File → Open* sobre `backend-to-ktor` y ejecutar la configuración **Sprache API**. Queda en `http://localhost:8080`.
Comprueba que responde y qué base usa:

```bash
curl http://localhost:8080/api/health
```

Debe devolver `{"status":"ok","database":"h2"}` (o `"firestore"`).

### 3. Frontend (React Native)

```bash
cd Sprache
npm install
npm run web          # navegador
npm run android      # emulador o dispositivo Android
npm run ios          # simulador o dispositivo iOS
```

### 4. Conectar la app con el backend

Copia `Sprache/.env.example` como `Sprache/.env` y ajusta `EXPO_PUBLIC_API_URL` (reinicia Expo después):

| Dónde corre la app | `EXPO_PUBLIC_API_URL` |
|---|---|
| Navegador o simulador iOS en el mismo equipo | `http://localhost:8080/api` |
| Emulador Android | `http://10.0.2.2:8080/api` |
| Teléfono físico (misma red wifi) | `http://<IP del equipo>:8080/api` |
| Producción | `https://…` (HTTPS obligatorio) |

Si la app web corre en otro origen, añádelo a `CORS_ORIGINS` en el backend.

### 5. Probar las funcionalidades principales

Crear cuenta → completar una lección → ver el progreso → editar el perfil → cerrar sesión y volver a entrar → eliminar la cuenta. Cada operación debe aparecer en el log del servidor.

## Pruebas

| Qué | Comando | Dónde |
|---|---|---|
| Lógica, paridad con el backend, arquitectura, privacidad, contraste, rendimiento (93) + cobertura | `npm run check` | `Sprache/` |
| E2E web con la demo local y accesibilidad (5) | `npm run test:e2e` | `Sprache/` |
| App contra el backend real (6) | `npm run test:e2e:remote` | `Sprache/` |
| Backend: integración, seguridad, concurrencia, persistencia (30) + cobertura ≥ 80 % | `./gradlew check` | `backend-to-ktor/` |
| Los 32 endpoints, con casos de error (62) | `node entrega/herramientas/probar-api.mjs` | raíz del repositorio |

`backend-to-ktor/api-tests.http` contiene las mismas peticiones para el cliente HTTP de IntelliJ.

## Configuración (variables del backend)

| Variable | Uso |
|---|---|
| `PORT` | Puerto (8080) |
| `FIREBASE_PROJECT_ID` | Con valor, usa Firestore; sin él, H2 |
| `GOOGLE_APPLICATION_CREDENTIALS` | Ruta a la clave de la cuenta de servicio |
| `SPRACHE_DATABASE_PROVIDER` | Fuerza `h2` o `firestore` |
| `JWT_SECRET` | Firma de tokens (≥ 32 caracteres). Obligatoria con `SPRACHE_ENV=production`; en desarrollo se genera sola |
| `SPRACHE_ENV` | `production` activa HTTPS obligatorio, CORS explícito y secretos obligatorios |
| `CORS_ORIGINS` | Orígenes web permitidos (obligatorio en producción) |

**No incluyas contraseñas, tokens ni claves en el repositorio ni en la documentación.** `.env` y las claves de cuenta de servicio están en `.gitignore`.

## Regenerar las evidencias y el documento

Con la API en el puerto 8097 y la app exportada (`EXPO_PUBLIC_API_URL=http://localhost:8097/api npx expo export --platform web`) servida en el 8093:

```bash
node entrega/herramientas/capturar-evidencias.mjs
node entrega/herramientas/probar-api.mjs
bash entrega/herramientas/ejecutar-pruebas.sh
python3 entrega/herramientas/generar_documento.py
```

Si añades capturas de la consola de Firebase en `entrega/evidencias/firebase/*.png`, el documento las incluye en el apartado 7.4.

## Limitaciones conocidas

- Las evidencias se obtuvieron en un navegador Chromium con la pantalla de un teléfono; la app no se ejecutó en emulador ni dispositivo físico.
- Las evidencias automáticas usan H2; la conexión con Firestore debe verificarse con el proyecto de Firebase del equipo.
- La recuperación de contraseña funciona en modo demostración (sin envío de correo) y está desactivada en producción.
- El tutor funciona con reglas del servidor, no con un modelo de lenguaje.
