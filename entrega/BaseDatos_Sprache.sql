-- =====================================================================================
-- Sprache · Base de datos
-- =====================================================================================
-- El backend (Ktor) guarda cuentas y progreso en un almacén intercambiable
-- (interfaz UserRepository), elegido al arrancar con SPRACHE_DATABASE_PROVIDER:
--
--   firestore  Cloud Firestore (Firebase). Base de datos documental (NoSQL): no usa SQL;
--              su modelo está descrito al final de este archivo y se crea sola al escribir.
--   h2         H2 2.3 (SQL), archivo local ./data/sprache. Es el motor SQL de desarrollo y
--              de las pruebas automáticas. ESTE SCRIPT crea sus tablas.
--
-- Las tablas se crean solas la primera vez que arranca el servidor (UserDatabase.initialize);
-- este archivo existe para crearlas a mano, revisarlas o usarlas en otro motor compatible.
--
-- Uso con la consola de H2 (desde backend-to-ktor/, con el servidor detenido):
--   java -cp $(find ~/.gradle -name 'h2-2.3.232.jar' | head -1) org.h2.tools.RunScript \
--        -url "jdbc:h2:file:./data/sprache" -user sa -script database/BaseDatos_Sprache.sql
-- =====================================================================================


-- ---------------------------------------------------------------------------------------
-- 1. Cuentas de usuario
-- ---------------------------------------------------------------------------------------
-- Una fila por cuenta. El perfil y TODO el progreso viven en user_json (documento JSON con
-- las sesiones, palabras, retos, mascota, preferencias...), porque la app los lee y escribe
-- como una unidad y su forma evoluciona (campo schemaVersion dentro del JSON).
CREATE TABLE IF NOT EXISTS users (
    email         VARCHAR(254) PRIMARY KEY,           -- correo en minúsculas; identifica la cuenta
    password_hash VARCHAR(100) NOT NULL,              -- BCrypt (12 rondas); nunca la contraseña
    user_json     CLOB         NOT NULL,              -- documento de usuario (JSON)
    version       BIGINT       NOT NULL DEFAULT 0     -- bloqueo optimista: +1 en cada escritura
);

-- ---------------------------------------------------------------------------------------
-- 2. Finalizaciones de lección (idempotencia)
-- ---------------------------------------------------------------------------------------
-- Guarda la respuesta ya calculada para cada Idempotency-Key. Si la app reintenta la misma
-- petición (red inestable), el servidor devuelve esta respuesta en vez de sumar otra sesión.
CREATE TABLE IF NOT EXISTS lesson_completions (
    idempotency_key VARCHAR(128) PRIMARY KEY,         -- cabecera Idempotency-Key de la petición
    user_email      VARCHAR(254) NOT NULL,
    lesson_id       VARCHAR(128) NOT NULL,
    completed_at    TIMESTAMP    NOT NULL,
    response_json   CLOB         NOT NULL,            -- respuesta original, para repetirla
    request_hash    VARCHAR(64),                      -- SHA-256 del cuerpo: detecta clave reutilizada
    FOREIGN KEY (user_email) REFERENCES users(email) ON DELETE CASCADE   -- borrar cuenta = borrar todo
);

-- Migraciones de bases creadas por versiones anteriores (no hacen nada si la columna existe).
ALTER TABLE lesson_completions ADD COLUMN IF NOT EXISTS request_hash VARCHAR(64);
ALTER TABLE users              ADD COLUMN IF NOT EXISTS version      BIGINT NOT NULL DEFAULT 0;


-- ---------------------------------------------------------------------------------------
-- 3. Consultas de referencia (las mismas operaciones que ejecuta el backend)
-- ---------------------------------------------------------------------------------------
-- Registro (POST /api/auth/register) — INSERT; un correo repetido viola la clave primaria
-- y el servidor responde 409 EMAIL_EXISTS:
--   INSERT INTO users (email, password_hash, user_json) VALUES (?, ?, ?);
--
-- Consulta (login, /api/auth/me, /api/progress...):
--   SELECT email, password_hash, user_json, version FROM users WHERE email = ?;
--
-- Actualización con bloqueo optimista (perfil, lección completada, ajustes...): si otro
-- dispositivo modificó la cuenta entretanto, no se actualiza ninguna fila y el servidor
-- responde 409 CONFLICT:
--   UPDATE users SET user_json = ?, version = ? WHERE email = ? AND version = ?;
--
-- Cambio de contraseña (POST /api/auth/reset-password):
--   UPDATE users SET password_hash = ? WHERE email = ?;
--
-- Eliminación de la cuenta (DELETE /api/auth/account) — las finalizaciones caen en cascada:
--   DELETE FROM users WHERE email = ?;
--
-- Idempotencia:
--   SELECT user_email, lesson_id, request_hash, response_json
--     FROM lesson_completions WHERE idempotency_key = ?;
--
-- Inspección rápida (sin mostrar contraseñas):
--   SELECT email, version, LEFT(password_hash, 7) AS bcrypt, LENGTH(user_json) AS bytes FROM users;


-- =====================================================================================
-- Modelo en Cloud Firestore (SPRACHE_DATABASE_PROVIDER=firestore)
-- =====================================================================================
-- No requiere script: las colecciones se crean al escribir el primer documento. Solo hay que
-- crear la base «(default)» en modo Nativo (Firebase → Firestore Database → Crear base de datos).
-- La app NUNCA habla con Firestore: solo lo hace el backend, con una cuenta de servicio; las
-- reglas (database/firestore.rules) deniegan todo acceso directo de clientes.
--
--   users/{id}                       id = SHA-256 del correo en minúsculas
--       email              string
--       passwordHash       string    BCrypt
--       userJson           string    perfil y progreso, SIN las sesiones ni la versión
--       version            number    bloqueo optimista (transacciones de Firestore)
--       sessionGeneration  string    UUID de la «generación» vigente de sesiones
--
--   users/{id}/sessions/{id}         una práctica completada (se añade sin reescribir las demás)
--       generation         string    solo cuentan las de la generación vigente (reiniciar = nueva)
--       ordinal            number    orden cronológico
--       sessionJson        string    la sesión (actividad, fecha, duración, aciertos, palabras)
--
--   users/{id}/lessonCompletions/{id}   id = SHA-256 de la Idempotency-Key
--       idempotencyKey, userEmail, lessonId, requestHash, responseJson
--
-- Eliminar la cuenta borra el documento y sus dos subcolecciones (recursiveDelete).
-- Las cuentas de una base H2 existente se copian a Firestore con:  ./gradlew migrateToFirestore
