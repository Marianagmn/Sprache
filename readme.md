# Sprache

App para aprender alemán de A1 a B2 con lecciones cortas, repasos espaciados, retos y una mascota. Dos piezas: la **app** (Expo / React Native, en `Sprache/`) y la **API** (Kotlin / Ktor, en `backend-to-ktor/`), que guarda cuentas y progreso en Cloud Firestore o H2.

## Arrancar en local

Necesitas Node 24 y un JDK 17 o superior (Gradle descarga solo el JDK 21 con el que se compila).

1. API — en `backend-to-ktor/`:

   ```bash
   ./gradlew run
   ```

   Queda en `http://localhost:8080` sin configurar nada (base H2 local). En IntelliJ: abre la carpeta `backend-to-ktor` y ejecuta **Sprache API**. Para Firestore y el resto de variables, ver [backend-to-ktor/README.md](backend-to-ktor/README.md).

2. App — en `Sprache/`:

   ```bash
   npm install
   ```

   ```bash
   npm run web
   ```

   Usa la API de `http://localhost:8080/api`. Para un emulador Android, un teléfono u otra dirección, copia `.env.example` como `.env`. `npm run android` y `npm run ios` abren la app en emulador o dispositivo.

## Pruebas

En `Sprache/`: `npm test` (lógica), `npm run test:coverage`, `npm run test:e2e` (web, demo sin servidor) y `npm run test:e2e:remote` (app contra la API real). En `backend-to-ktor/`: `./gradlew check`. Todo ello corre también en cada push (`.github/workflows/ci.yml`).

## Documentación

| Documento | Contenido |
|---|---|
| [ARQUITECTURA.md](ARQUITECTURA.md) | Capas, fuentes de verdad, definición de cada cifra, entornos, calidad |
| [OFFLINE_POLICY.md](OFFLINE_POLICY.md) | Dónde vive cada dato, sin conexión, varios dispositivos |
| [PRIVACIDAD.md](PRIVACIDAD.md) | Qué datos personales se guardan y cómo controlarlos |
| [backend-to-ktor/api-specification.md](backend-to-ktor/api-specification.md) | Contrato de la API |
| [Sprache/DESIGN_SYSTEM.md](Sprache/DESIGN_SYSTEM.md) | Sistema de diseño y tono |
| [AUDITORIA_REQUISITOS.md](AUDITORIA_REQUISITOS.md) | Requisitos que siguen abiertos |
