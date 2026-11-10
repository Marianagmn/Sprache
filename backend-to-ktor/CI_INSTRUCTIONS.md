# Ejecución de tests Ktor - Diagnóstico y Instrucciones CI

## Versiones

- **Gradle Wrapper:** 9.8.0 (arranca con JDK 17 a 25).
- **Kotlin:** 2.4.20 · **Ktor:** 3.6.1.
- **Toolchain:** JDK 21, declarado en `build.gradle.kts`. Si la máquina no lo tiene, el plugin `foojay-resolver` de `settings.gradle.kts` lo descarga automáticamente.

El fallo anterior con JDK 25 (`Failed to parse Java version: 25.0.4`) venía de Gradle 8.14 y Kotlin 2.2; quedó resuelto al actualizar ambos. `./gradlew test` funciona con el JDK 25 del sistema sin configurar `JAVA_HOME`.

## Instrucciones para CI con JDK 21

### GitHub Actions (recomendado)
```yaml
name: Backend Tests

on: [push, pull_request]

jobs:
  test:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      - name: Set up JDK 21
        uses: actions/setup-java@v4
        with:
          java-version: '21'
          distribution: 'temurin'
      - name: Grant execute permission for gradlew
        run: chmod +x backend-to-ktor/gradlew
      - name: Run tests
        run: cd backend-to-ktor && ./gradlew test
      - name: Build
        run: cd backend-to-ktor && ./gradlew build
```

### GitLab CI
```yaml
test:
  image: eclipse-temurin:21-jdk
  script:
    - cd backend-to-ktor
    - chmod +x gradlew
    - ./gradlew test
    - ./gradlew build
```

### Local con SDKMAN (opcional)
```bash
# Instalar JDK 21 con SDKMAN
sdk install java 21.0.1-tem
sdk use java 21.0.1-tem

# Ejecutar tests
cd backend-to-ktor
./gradlew test
./gradlew build
```

### Local con Docker (alternativa)
```bash
docker run -it --rm -v "$PWD":/app -w /app/backend-to-ktor \
  eclipse-temurin:21-jdk \
  bash -c "chmod +x gradlew && ./gradlew test"
```

## Ejecución de Comandos

### Ejecutar Tests
```bash
cd backend-to-ktor
./gradlew test
```

### Ejecutar Build
```bash
cd backend-to-ktor
./gradlew build
```

### Ejecutar Servidor (desarrollo)
```bash
cd backend-to-ktor
./gradlew run
```

### Verificar Dependencias
```bash
cd backend-to-ktor
./gradlew dependencies
```

## Configuración de Variables de Entorno

Para ejecutar el servidor o tests, configura estas variables:

```bash
export JWT_SECRET="tu-secreto-fuerte-aqui-mas-de-32-caracteres"
export SPRACHE_DB_URL="jdbc:h2:file:./data/sprache;DB_CLOSE_ON_EXIT=FALSE"
export SPRACHE_DB_USER="sa"
export SPRACHE_DB_PASSWORD=""
export KTOR_ENV="development"
```

## Notas Importantes

1. **Requisito estricto:** El proyecto debe ejecutarse con JDK 21 para evitar errores de parsing de versión.
2. **Toolchain Gradle:** El build.gradle.kts declara `javaToolchain { languageVersion.set(JavaLanguageVersion.of(21)) }`, pero el entorno actual debe cumplir esto.
3. **Persistencia H2:** La base de datos H2 se guarda en `backend-to-ktor/data/`. Ejecutar `./gradlew clean` elimina solo productos de compilación, no la base de datos.
4. **JWT_SECRET:** Obligatorio en todos los entornos (no hay fallback desde la actualización de seguridad).
