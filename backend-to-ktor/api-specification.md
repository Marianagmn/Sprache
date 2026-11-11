# Especificación de la API REST para Sprache (Backend Ktor)

Esta especificación detalla todos los contratos HTTP (endpoints, métodos, payloads de entrada y respuesta) necesarios para implementar el backend en Ktor y consumirlo desde el frontend de React Native.

---

## Convenciones Generales

En el servidor implementado, las rutas privadas requieren la cabecera `Authorization` con esquema Bearer y JWT firmado. Solo registro, inicio de sesión, evaluación inicial y health check son públicos. Las solicitudes sin token válido reciben HTTP 401.

- **Base URL:** `http://localhost:8080/api` (en desarrollo)
- **Content-Type:** `application/json`
- **Autenticación:** Cabecera `Authorization: Bearer <jwt_token>` (para rutas protegidas)
- **Formato de Errores Estándar:**
  ```json
  {
    "error": "BAD_REQUEST",
    "message": "Descripción legible del error."
  }
  ```

---

## 0. Health Check (`/api/health`)

### 0.1 Verificar Estado del Servidor
- **Método:** `GET`
- **Ruta:** `/api/health`
- **Público:** Sí
- **Response (200 OK):**
  ```json
  {
    "status": "ok"
  }
  ```

---

## 1. Autenticación y Perfil (`/api/auth`)

### 1.1 Registro de Usuario
- **Método:** `POST`
- **Ruta:** `/api/auth/register`
- **Público:** Sí
- **Request Body:**
  ```json
  {
    "name": "Juan Pérez",
    "email": "juan@example.com",
    "password": "Password123",
    "initialLevel": "A1",
    "dailyGoalMinutes": 15
  }
  ```
- **Response (201 Created):**
  ```json
  {
    "token": "eyJhbGciOiJIUzI1NiIs...",
    "user": {
      "id": "usr-1729000000",
      "name": "Juan Pérez",
      "email": "juan@example.com",
      "level": "A1",
      "dailyGoalMinutes": 15,
      "studiedSeconds": 0,
      "streakDays": 1,
      "xp": 0,
      "sessions": [],
      "failedWords": [],
      "wordProgress": {},
      "learningProgress": {
        "readings": {},
        "theory": {},
        "pronunciation": {}
      }
    }
  }
  ```

### 1.2 Inicio de Sesión
- **Método:** `POST`
- **Ruta:** `/api/auth/login`
- **Público:** Sí
- **Request Body:**
  ```json
  {
    "email": "juan@example.com",
    "password": "Password123"
  }
  ```
- **Response (200 OK):**
  ```json
  {
    "token": "eyJhbGciOiJIUzI1NiIs...",
    "user": { ... }
  }
  ```

### 1.3 Obtener Usuario Actual (Validar Sesión)
- **Método:** `GET`
- **Ruta:** `/api/auth/me`
- **Público:** No (Bearer Token)
- **Response (200 OK):**
  ```json
  {
    "user": { ... }
  }
  ```

### 1.6 Renovar Token
- **Método:** `POST` · **Ruta:** `/api/auth/refresh` · **Público:** No (Bearer Token)
- **Response (200 OK):** `{ "token": "...", "user": { ... } }`. La app lo llama en cada arranque y guarda el token nuevo.

### 1.7 Exportar Datos de la Cuenta
- **Método:** `GET` · **Ruta:** `/api/auth/export` · **Público:** No (Bearer Token)
- **Response (200 OK):** Archivo JSON descargable con todos los datos del perfil y sesiones del usuario.

### 1.8 Solicitar Recuperación de Contraseña (RF-023)
- **Método:** `POST`
- **Ruta:** `/api/auth/forgot-password`
- **Público:** Sí
- **Request Body:**
  ```json
  {
    "email": "juan@example.com"
  }
  ```
- **Response (200 OK):**
  ```json
  {
    "message": "Código de recuperación generado.",
    "resetToken": "A1B2C3D4"
  }
  ```

### 1.9 Restablecer Contraseña con Código (RF-023)
- **Método:** `POST`
- **Ruta:** `/api/auth/reset-password`
- **Público:** Sí
- **Request Body:**
  ```json
  {
    "email": "juan@example.com",
    "token": "A1B2C3D4",
    "newPassword": "NuevaPassword123"
  }
  ```
- **Response (200 OK):**
  ```json
  {
    "message": "Contraseña actualizada con éxito."
  }
  ```
- **Response (200 OK):** `{ "exportedAt": "...", "format": "sprache-export-v1", "user": { ... } }` con todo el perfil, sesiones y progreso; nunca incluye la contraseña.

### 1.5 Eliminar Cuenta
- **Método:** `DELETE`
- **Ruta:** `/api/auth/account`
- **Público:** No (Bearer Token)
- **Request Body:** `{ "password": "contraseña actual" }`
- **Response (200 OK):** `{ "deleted": true }`
- **Errores:** `403 INVALID_PASSWORD` si la contraseña no coincide (no se borra nada).
- **Nota:** Borra de forma definitiva la cuenta, sus sesiones y sus claves de idempotencia. El token deja de servir y el correo queda libre.

### 1.4 Actualizar Perfil
- **Método:** `PUT`
- **Ruta:** `/api/auth/profile`
- **Público:** No (Bearer Token)
- **Request Body:**
  ```json
  {
    "name": "Juan Actualizado",
    "dailyGoalMinutes": 20,
    "avatar": "default",
    "timezone": "America/Bogota",
    "preferences": { "hapticsEnabled": true, "reduceMotion": false, "sessionMinutes": 10 }
  }
  ```
- **Response (200 OK):**
  ```json
  {
    "user": { ... }
  }
  ```
- **Notas:** Todos los campos son opcionales. `timezone` es un identificador IANA; el servidor cuenta rachas, metas y retos en esa zona (también se acepta en el registro). `preferences` se fusiona con las guardadas: `hapticsEnabled`, `notificationsEnabled` y `reduceMotion` son booleanos; `sessionMinutes` es 1–120 o `null` (sin límite). Las claves desconocidas se descartan y los valores inválidos devuelven `400`.

---

## 2. Actividades y Lecciones (`/api/activities`, `/api/lessons`)

### 2.1 Listar Actividades
- **Método:** `GET`
- **Ruta:** `/api/activities`
- **Query Params:** `level` (opcional: `A1`, `A2`, `B1`, `B2`, o `Todos`)
- **Response (200 OK):**
  ```json
  [
    {
      "id": "intro-vocabulary",
      "title": "Vocabulario básico",
      "description": "Aprende palabras cotidianas en alemán.",
      "levelCode": "A1",
      "category": "Vocabulario",
      "lessonCount": 1
    }
  ]
  ```

### 2.2 Obtener Lección por ID o Activity ID
- **Método:** `GET`
- **Ruta:** `/api/lessons/{id}`
- **Ruta alternativa:** `/api/lessons/by-activity/{activityId}`
- **Response (200 OK):**
  ```json
  {
    "id": "vocabulary-greetings",
    "title": "Saludos y presentaciones",
    "activityId": "vocabulary-greetings",
    "durationMinutes": 5,
    "questions": [
      {
        "id": "greetings-q1",
        "prompt": "¿Cómo se dice 'hola' en alemán?",
        "word": "hola",
        "options": ["Hallo", "Tschüss", "Danke", "Bitte"],
        "answer": "Hallo",
        "vocabulary": { "term": "Hallo", "translation": "hola" },
        "hint": "Es un saludo informal común."
      }
    ]
  }
  ```

### 2.3 Obtener Lección de Repaso Espaciado
- **Método:** `GET`
- **Ruta:** `/api/lessons/spaced-review`
- **Público:** No (Bearer Token - se basa en `wordProgress` del usuario)
- **Response (200 OK):** Objeto de lección dinámico con las palabras que requieren repaso según el algoritmo de repetición espaciada.

### 2.4 Obtener Lección de Palabras Falladas
- **Método:** `GET`
- **Ruta:** `/api/lessons/failed-words-review`
- **Público:** No (Bearer Token - se basa en `failedWords` del usuario)
- **Response (200 OK):** Objeto de lección generado a partir de las palabras registradas en `failedWords`.

### 2.4.1 Lección en Curso (borrador)
- **Guardar:** `PUT /api/lessons/draft` con el estado de la lección (`activityId` obligatorio, máximo 64 KB). El servidor añade `status: "in_progress"`, `startedAt` (lo fija él la primera vez) y `updatedAt`, y lo devuelve en `activeLessonProgress`, que también viaja dentro de `user`.
- **Descartar:** `DELETE /api/lessons/draft`.
- Completar la lección borra el borrador. Sirve para retomarla tras cerrar sesión o en otro dispositivo.

### 2.5 Completar Lección
- **Método:** `POST`
- **Ruta:** `/api/lessons/{id}/complete`
- **Público:** No (Bearer Token)
- **Headers requeridos:**
  - `Authorization: Bearer <jwt_token>`
  - `Idempotency-Key: <uuid>` (Clave única para evitar duplicados por reintentos)
- **Request Body:**
  ```json
  {
    "activityId": "vocabulary-greetings",
    "durationSeconds": 93,
    "answers": ["Hallo", "Guten Tag", "Auf Wiedersehen"],
    "hintsUsed": [false, false, true],
    "wordResults": [
      {
        "term": "Hallo",
        "translation": "hola",
        "correct": true,
        "hintUsed": false
      }
    ]
  }
  ```
- **Response (200 OK):**
  ```json
  {
    "session": {
      "activityId": "vocabulary-greetings",
      "completedAt": "2026-10-24T12:00:00Z",
      "durationSeconds": 93,
      "correctAnswers": 3,
      "totalQuestions": 3,
      "scorePercentage": 100
    },
    "updatedUser": { ... },
    "xpGained": 51,
    "experience": { "xp": 51, "level": 1, "progressToNextLevel": 51, "nextLevelXp": 100 },
    "unlockedAchievements": [
      { "id": "badge-first-session", "title": "¡Nueva insignia: Primer paso!", "message": "Completaste tu primera práctica.", "icon": "flag" }
    ]
  }
  ```
- **XP (fuente de verdad):** cada sesión suma `20 + 10 × aciertos + minutos dedicados (máximo 20 por sesión)`; 100 XP por nivel. `xpGained` es la diferencia del total antes y después, y `unlockedAchievements` trae las insignias y retos semanales conseguidos con esta sesión, listos para mostrar. La app usa estos valores tal cual en modo remoto.
- **Corrección:** las respuestas escritas (dictado, completar, respuesta libre) ignoran mayúsculas, espacios sobrantes, puntuación final y tipo de apóstrofo, y aceptan ae/oe/ue/ss por ä/ö/ü/ß. Orden de palabras solo ignora espacios sobrantes; opción múltiple y escucha son exactas. Casos de referencia en `src/test/resources/answer-normalization-cases.json`.
- **Duración:** `durationSeconds` se recorta al máximo por sesión (2 h) y al tiempo real transcurrido desde `startedAt` del borrador; si se recorta, `session.durationSource` es `"clamped"`. La sesión guardada lleva `status: "completed"` y `startedAt`.
- **Repaso espaciado:** fallo → 10 min; acierto con pista → 4 h; aciertos seguidos sin pista → 1, 3, 7, 14 y 30 días (`reviewStreak`). Misma regla que `spacedRepetitionService.js`.
- **Nota:** Si se envía el mismo `Idempotency-Key` en múltiples solicitudes, el servidor retorna la respuesta original sin duplicar la sesión. El cliente HTTP genera automáticamente este header.

---

## 3. Módulos de Lectura y Teoría (`/api/readings`, `/api/theory`)

### 3.1 Listar Lecturas
- **Método:** `GET`
- **Ruta:** `/api/readings`
- **Query Params:** `level` (opcional: `A1`, `A2`, `B1`, `B2`)
- **Response (200 OK):** Lista de lecturas con sus pasajes, vocabulario y preguntas de comprensión.

### 3.2 Listar Módulos de Teoría Gramatical
- **Método:** `GET`
- **Ruta:** `/api/theory`
- **Query Params:** `level` (opcional: `A1`, `A2`, `B1`, `B2`)
- **Response (200 OK):** Lista de módulos teóricos con explicaciones, reglas, tablas y ejercicios de repaso.

---

## 4. Progreso, Estadísticas y Gamificación (`/api/progress`)

### 4.1 Registrar intento fallido de vocabulario
- **Método:** `POST`
- **Ruta:** `/api/progress/failed-word`
- **Público:** No; requiere JWT Bearer.
- **Request Body:** `{"question": { ...pregunta con word o vocabulary.term... }, "correct": false}`
- **Response (200 OK):** `{"failedWords": { ... }}`. Un intento correcto elimina esa palabra de la lista de repaso.

- **Idempotencia:** `POST /progress/failed-word` y `POST /progress/learning-module` aceptan `Idempotency-Key`; repetir la petición con la misma clave devuelve la respuesta original sin sumar dos veces. El resto de escrituras (PUT, reinicio, descartar aviso) son idempotentes por naturaleza.

### 4.2 Resumen de Progreso
- **Método:** `GET`
- **Ruta:** `/api/progress`
- **Público:** No (Bearer Token)
- **Response (200 OK):**
  ```json
  {
    "streak": 5,
    "streakDays": 5,
    "longestStreak": 9,
    "totalLearningDays": 21,
    "xp": 420,
    "experience": { "xp": 420, "level": 5, "progressToNextLevel": 20, "nextLevelXp": 100 },
    "studiedSeconds": 2700,
    "studiedMinutes": 45,
    "todaySeconds": 900,
    "todayGoalReached": true,
    "totalSessions": 12,
    "accuracy": 87,
    "learnedWords": 34,
    "dailyGoalMinutes": 15,
    "timezone": "America/Bogota",
    "weeklyActivity": [
      { "date": "2026-10-19", "day": "Lun", "minutes": 15, "seconds": 900, "sessions": 2, "active": true },
      { "date": "2026-10-20", "day": "Mar", "minutes": 0, "seconds": 0, "sessions": 0, "active": false }
    ]
  }
  ```
- **Nota:** `weeklyActivity` siempre trae los 7 días de lunes a domingo. Los días se calculan en la zona horaria del usuario.

### 4.3 Registrar Avance en Lectura / Teoría / Pronunciación
- **Método:** `POST`
- **Ruta:** `/api/progress/learning-module`
- **Público:** No (Bearer Token)
- **Request Body:**
  ```json
  {
    "type": "readings",
    "moduleId": "reading-city",
    "payload": {
      "completed": true,
      "correctQuestionIds": ["city-q1", "city-q2"]
    }
  }
  ```
- **Response (200 OK):**
  ```json
  { "success": true, "learningProgress": { ... } }
  ```

### 4.4 Reiniciar Progreso del Usuario
- **Método:** `POST`
- **Ruta:** `/api/progress/reset`
- **Público:** No (Bearer Token)
- **Response (200 OK):** Usuario con historial de sesiones y palabras reiniciado, preservando credenciales y meta diaria.

### 4.5 Listar Logros y Retos Semanales
- **Método:** `GET`
- **Ruta:** `/api/achievements`
- **Público:** No (Bearer Token)
- **Response (200 OK):**
  ```json
  {
    "achievements": [
      { "id": "first-lesson", "title": "Primer paso", "description": "Completa tu primera lección", "unlocked": true },
      { "id": "streak-3", "title": "Constancia", "description": "Mantén una racha de 3 días", "unlocked": true }
    ],
    "weeklyChallenges": [
      { "id": "study-5-days", "title": "5 días de estudio", "current": 3, "target": 5, "completed": false }
    ]
  }
  ```

---

## 5. Evaluación Inicial (`/api/placement`)

### 5.1 Obtener Preguntas de Evaluación
- **Método:** `GET`
- **Ruta:** `/api/placement/questions`
- **Público:** Sí
- **Response (200 OK):** lista de `{ "id", "prompt", "options" }` (sin la respuesta correcta). Los IDs son `placement-vocabulary`, `placement-articles` y `placement-word-order`.

### 5.2 Evaluar Nivel Inicial
- **Método:** `POST`
- **Ruta:** `/api/placement/evaluate`
- **Público:** Sí
- **Request Body:** `answers` puede ser una lista en el orden de las preguntas o un objeto por ID de pregunta.
  ```json
  {
    "answers": ["Casa", "Der", "Morgen ich gehe zur Uni."]
  }
  ```
- **Response (200 OK):**
  ```json
  {
    "recommendedLevel": "A2",
    "correctAnswers": 2,
    "totalQuestions": 3,
    "score": 2,
    "total": 3,
    "assessedAt": "2026-10-24T12:00:00Z",
    "source": "assessment",
    "version": 1,
    "analysis": "Puedes continuar en A2; ya dominas algunos fundamentos."
  }
  ```
- **Nota:** Con 2 o más aciertos de 3 se recomienda A2; con 0–1, A1. La respuesta tiene la misma forma que `placementAssessment` en el registro. Las preguntas y la regla coinciden con `Sprache/services/placementAssessmentService.js`.

---

## 6. Mascota y Accesorios (`/api/mascot`)

### 6.1 Obtener Estado de la Mascota y Catálogo de Accesorios
- **Método:** `GET`
- **Ruta:** `/api/mascot`
- **Público:** No (Bearer Token)
- **Response (200 OK):**
  ```json
  {
    "unlockedAccessoryIds": ["scarf", "glasses"],
    "selectedAccessories": {
      "neck": "scarf",
      "eyes": "glasses"
    },
    "newlyUnlockedAccessoryIds": [],
    "slots": ["head", "eyes", "neck", "shirt", "back", "charm"],
    "streak": 3,
    "longestStreak": 3,
    "availableAccessories": [
      { "id": "scarf", "slot": "neck", "label": "Pañuelo", "emoji": "🧣", "streakDays": 1 },
      { "id": "glasses", "slot": "eyes", "label": "Gafas", "emoji": "👓", "streakDays": 3 },
      { "id": "bowtie", "slot": "neck", "label": "Pajarita", "emoji": "🎀", "streakDays": 5 },
      { "id": "cap", "slot": "head", "label": "Gorra", "emoji": "🧢", "streakDays": 7 },
      { "id": "sunglasses", "slot": "eyes", "label": "Gafas de sol", "emoji": "🕶️", "streakDays": 10 },
      { "id": "shirt", "slot": "shirt", "label": "Camiseta", "emoji": "👕", "streakDays": 14 },
      { "id": "backpack", "slot": "back", "label": "Mochila", "emoji": "🎒", "streakDays": 30 },
      { "id": "crown", "slot": "head", "label": "Corona", "emoji": "👑", "streakDays": 45 },
      { "id": "star", "slot": "charm", "label": "Estrella", "emoji": "⭐", "streakDays": 60 }
    ]
  }
  ```
- **Nota:** Un accesorio se desbloquea cuando la mejor racha histórica alcanza `streakDays` y nunca se pierde. `newlyUnlockedAccessoryIds` acumula los pendientes de avisar hasta llamar a 6.3.

### 6.2 Equipar / Desequipar Accesorio
- **Método:** `PUT`
- **Ruta:** `/api/mascot/accessories`
- **Público:** No (Bearer Token)
- **Request Body:**
  ```json
  {
    "slot": "neck",
    "accessoryId": "scarf"
  }
  ```
  *(Para desequipar, enviar `"accessoryId": null`)*
- **Response (200 OK):**
  ```json
  {
    "mascot": {
      "unlockedAccessoryIds": ["scarf", "glasses"],
      "selectedAccessories": {
        "neck": "scarf"
      },
      "newlyUnlockedAccessoryIds": []
    }
  }
  ```

### 6.3 Marcar Notificación de Recompensa como Vista
- **Método:** `POST`
- **Ruta:** `/api/mascot/dismiss-reward`
- **Público:** No (Bearer Token)
- **Response (200 OK):** Limpia `newlyUnlockedAccessoryIds` una vez que el usuario cierra la alerta visual en el frontend.
  ```json
  {
    "success": true
  }
  ```

---

## 7. Tutor de Inteligencia Artificial y Ejercicios (`/api/ai`)

### 7.1 Conversación con Tutor IA (RF-137–149)
- **Método:** `POST`
- **Ruta:** `/api/ai/chat`
- **Público:** Sí
- **Request Body:**
  ```json
  {
    "message": "¿Cómo funciona el acusativo?",
    "level": "A1",
    "topic": "gramática"
  }
  ```
- **Response (200 OK):**
  ```json
  {
    "reply": "En alemán, el acusativo (Akkusativ) señala el objeto directo...",
    "suggestions": [
      "¿Me das un ejemplo con femenino?",
      "¿Cuál es la diferencia con el dativo?",
      "Generar ejercicio de acusativo"
    ],
    "grammarTip": "Regla de oro: der -> den en acusativo. Die y das no cambian."
  }
  ```

### 7.2 Generar Ejercicio Interactivo con IA (RF-137–149)
- **Método:** `POST`
- **Ruta:** `/api/ai/generate-exercise`
- **Público:** Sí
- **Request Body:**
  ```json
  {
    "level": "A2",
    "topic": "orden-de-palabras",
    "type": "word-order"
  }
  ```
- **Response (200 OK):**
  ```json
  {
    "exercise": {
      "id": "ai-ex-a2-1712345678",
      "type": "word-order",
      "level": "A2",
      "prompt": "Ordena la frase en presente respetando la regla del verbo en posición 2:",
      "words": ["Heute", "trinke", "ich", "einen", "Kaffee"],
      "answer": "Heute trinke ich einen Kaffee",
      "explanation": "Al iniciar la frase con un complemento temporal..."
    }
  }
  ```
