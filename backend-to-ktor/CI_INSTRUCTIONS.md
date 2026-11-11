# CI del backend

La integración continua está en [`.github/workflows/ci.yml`](../.github/workflows/ci.yml): el trabajo **backend** ejecuta `./gradlew check` con JDK 21 (tests + cobertura mínima del 80 %) y sube los informes de `build/reports`.

Para reproducirlo en local, desde `backend-to-ktor/`:

```bash
./gradlew check
```

Versiones: Gradle 9.8 (arranca con JDK 17 a 25), Kotlin 2.4.20, Ktor 3.6.1, toolchain JDK 21 (se descarga solo si falta). Los tests usan una base H2 en memoria nueva por caso, así que se pueden repetir y ejecutar en paralelo con otras suites.
