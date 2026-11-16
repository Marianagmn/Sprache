"""Apartados 7 a 17 del documento final."""
import re

import diagramas as D
from doc_base import *
from doc_parte1 import COUNTS, ENDPOINTS, FECHA

CAPTIONS = {
    "inicio-bienvenida": "Pantalla de inicio", "registro-validacion-datos-invalidos": "Registro: validación de datos inválidos", "registro-datos-validos": "Registro: datos válidos",
    "registro-evaluacion-inicial": "Registro: evaluación inicial de nivel", "registro-motivacion": "Registro: motivación", "registro-meta-diaria": "Registro: meta diaria",
    "inicio-principal": "Pantalla principal (Inicio) con datos de la cuenta", "inicio-tiempo-por-sesion": "Selección del tiempo por sesión (se guarda en el servidor)",
    "actividades-catalogo": "Catálogo cargado desde la API", "actividades-filtro-gramatica": "Filtro por categoría (consulta con parámetros)",
    "leccion-multiple-choice": "Lección: opción múltiple", "leccion-respuesta-incorrecta": "Lección: respuesta incorrecta", "leccion-respuesta-correcta": "Lección: respuesta correcta",
    "leccion-resumen-sesion": "Resumen de la sesión (resultado calculado por el servidor)", "leccion-dictation": "Lección: dictado", "leccion-dictado-correcto": "Dictado: acierto con otra forma de escribir",
    "leccion-fill-blanks": "Lección: completar espacios", "leccion-word-order": "Lección: ordenar palabras", "leccion-write-response": "Lección: respuesta escrita", "leccion-listening": "Lección: comprensión auditiva",
    "progreso": "Progreso: XP, retos, insignias, tendencia y ruta", "perfil": "Perfil y ajustes", "perfil-mascota-con-accesorio": "Perfil: mascota con accesorio desbloqueado",
    "perfil-editar-nombre": "Formulario de edición del nombre", "perfil-nombre-actualizado": "Actualización de datos: nombre actualizado", "privacidad": "Privacidad y datos",
    "inicio-mas-formas-de-aprender": "Más formas de aprender", "lecturas": "Lecturas", "teoria": "Teoría", "pronunciacion": "Pronunciación (sin voz alemana en el navegador de pruebas)",
    "tutor-conversacion": "Tutor conversacional", "perfil-confirmar-reinicio": "Confirmación antes de reiniciar el progreso", "perfil-eliminar-cuenta-contrasena-incorrecta": "Manejo de error: contraseña incorrecta al eliminar",
    "login": "Inicio de sesión", "login-credenciales-incorrectas": "Manejo de error: credenciales incorrectas", "login-recuperar-contrasena": "Recuperación de contraseña (modo demostración)",
    "login-correcto-datos-del-servidor": "Inicio de sesión correcto: datos leídos del servidor", "error-sin-conexion": "Manejo de error: sin conexión con el servidor",
    "perfil-eliminar-cuenta-confirmacion": "Eliminación de datos: confirmación con contraseña", "cuenta-eliminada-vuelta-al-inicio": "Cuenta eliminada: vuelta al inicio",
}


def traffic():
    return load_json("trafico-api.json")


def find_call(method, route_prefix, status=None, nth=0):
    hits = [t for t in traffic() if t["metodo"] == method and t["ruta"].split("?")[0].startswith(route_prefix) and (status is None or t["estado"] == status)]
    return hits[nth] if len(hits) > nth else None


def call_block(method, route_prefix, status=None, nth=0, label=None):
    t = find_call(method, route_prefix, status, nth)
    if not t:
        return ""
    body = t["cuerpoPeticion"] or "(sin cuerpo)"
    return term(f"{t['metodo']} /api{t['ruta']}\n> {body}\n\n< HTTP {t['estado']}\n< {t['cuerpoRespuesta']}", label or f"Llamada real n.º {t['n']}")


def flow(title, rows, shots, calls=""):
    labels = ["Acción del usuario", "Pantalla que genera la solicitud", "Solicitud enviada al backend", "Procesamiento en Ktor", "Operación en la base de datos", "Respuesta al frontend", "Resultado visual"]
    return h3(title) + table(["Paso", "Descripción"], list(zip(labels, rows)), ["24%", "76%"]) + gallery(shots, len(shots), 420, 2.0) + calls


def _resumen_bd():
    t = read("bd-usuarios-tras-lecciones.txt")
    s = re.search(r"totalSessions\":(\d+)", t)
    x = re.search(r"xp\":(\d+)", t)
    return f"{s.group(1)} sesiones y {x.group(1)} XP" if s and x else "sus sesiones y su XP"


def s7():
    firebase = sorted((EV / "firebase").glob("*.png")) if (EV / "firebase").exists() else []
    fb_fig = "".join(fig(img(f, 900), "Consola de Firebase: " + f.stem.replace("-", " ")) for f in firebase)
    return (
        h1("7. Base de datos y persistencia de información")
        + h2("7.1. Motor de base de datos")
        + p("El backend define un contrato de persistencia (<code>UserRepository</code>) con dos implementaciones, elegidas al arrancar con <code>SPRACHE_DATABASE_PROVIDER</code> (o automáticamente: con <code>FIREBASE_PROJECT_ID</code> se usa Firestore).")
        + table(["Motor", "Uso", "Justificación"], [
            ("<b>Cloud Firestore</b> (Firebase)", "Almacén principal y de producción", "Base documental gestionada: sin servidores que administrar, escala sola, tiene transacciones (necesarias para el bloqueo optimista y la idempotencia), SDK oficial para Java/Kotlin y plan gratuito suficiente para el proyecto. El usuario se guarda como un documento, que es justo como la app lo lee y escribe."),
            ("<b>H2</b> 2.3 (SQL)", "Desarrollo local y pruebas automáticas", "Motor SQL embebido en archivo: no requiere instalar nada, hace las pruebas rápidas y reproducibles y demuestra el modelo relacional equivalente (<code>database/BaseDatos_Sprache.sql</code>)."),
        ], ["21%", "21%", "58%"], "Motores de base de datos")
        + callout("Las evidencias automáticas de este documento se obtuvieron con H2, porque pueden reproducirse en cualquier equipo sin credenciales. Firestore comparte el mismo contrato, el mismo modelo de datos y las mismas pruebas de lógica; su verificación de extremo a extremo requiere el proyecto de Firebase del equipo (instrucciones en 11.4)." + (" Las capturas de la consola de Firebase se incluyen más abajo." if firebase else ""), "warn" if not firebase else "ok")
        + h2("7.2. Modelo de datos")
        + svgfig(D.modelo_datos(), "Modelo de datos: colecciones de Firestore y tablas de H2")
        + p("La relación es 1:N entre la cuenta y sus finalizaciones de lección (y, en Firestore, sus sesiones). En H2 la clave foránea es <code>ON DELETE CASCADE</code>; en Firestore, eliminar la cuenta usa <code>recursiveDelete</code> sobre el documento y sus subcolecciones.")
        + h2("7.3. Diccionario de datos")
        + table(["Tabla / Colección", "Campo", "Tipo de dato", "Descripción", "Restricciones"], [
            ("H2 · users", "email", "VARCHAR(254)", "Correo normalizado en minúsculas", "Clave primaria"),
            ("H2 · users", "password_hash", "VARCHAR(100)", "Hash BCrypt de la contraseña", "No nulo; nunca se devuelve"),
            ("H2 · users", "user_json", "CLOB", "Documento de usuario (perfil y progreso)", "No nulo"),
            ("H2 · users", "version", "BIGINT", "Versión para el bloqueo optimista", "No nulo, por defecto 0"),
            ("H2 · lesson_completions", "idempotency_key", "VARCHAR(128)", "Clave de idempotencia de la petición", "Clave primaria"),
            ("H2 · lesson_completions", "user_email", "VARCHAR(254)", "Cuenta propietaria", "No nulo; FK → users(email) ON DELETE CASCADE"),
            ("H2 · lesson_completions", "lesson_id", "VARCHAR(128)", "Lección completada", "No nulo"),
            ("H2 · lesson_completions", "completed_at", "TIMESTAMP", "Momento de la finalización", "No nulo"),
            ("H2 · lesson_completions", "response_json", "CLOB", "Respuesta original que se repite en los reintentos", "No nulo"),
            ("H2 · lesson_completions", "request_hash", "VARCHAR(64)", "SHA-256 del cuerpo, detecta claves reutilizadas", "Opcional"),
            ("Firestore · users/{id}", "email, passwordHash", "string", "Correo y hash BCrypt", "id = SHA-256 del correo"),
            ("Firestore · users/{id}", "userJson", "string (JSON)", "Perfil y progreso sin sesiones", "≤ 900 KiB (límite de 1 MiB por documento)"),
            ("Firestore · users/{id}", "version, sessionGeneration", "number, string", "Bloqueo optimista; generación vigente de sesiones", "—"),
            ("Firestore · …/sessions/{id}", "generation, ordinal, sessionJson", "string, number, string", "Una práctica completada", "Solo cuentan las de la generación vigente"),
            ("Firestore · …/lessonCompletions/{id}", "idempotencyKey, userEmail, lessonId, requestHash, responseJson", "string", "Igual que en H2", "id = SHA-256 de la clave"),
        ], ["19%", "20%", "13%", "28%", "20%"], "Diccionario de datos", small=True)
        + h3("Contenido del documento de usuario (userJson)")
        + table(["Campo", "Tipo", "Descripción"], [
            ("name, email, level, avatar", "string", "Datos de la cuenta y nivel A1–B2"), ("dailyGoal / dailyGoalMinutes", "number (1–240)", "Meta diaria en minutos"),
            ("timezone", "string (IANA)", "Zona horaria para contar días y semanas"), ("placementAssessment", "objeto", "Resultado de la evaluación inicial"),
            ("preferences", "objeto", "hapticsEnabled, notificationsEnabled, reduceMotion, sessionMinutes, reviewOrder"), ("sessions[]", "lista", "Prácticas: actividad, fechas, duración, aciertos, palabras (en Firestore, subcolección)"),
            ("wordProgress{}", "mapa", "Por palabra: aciertos, errores, pistas, intervalo y próximo repaso"), ("failedWords{}", "mapa", "Palabras falladas con su pregunta"),
            ("learningProgress", "objeto", "Avance en lecturas, teoría y pronunciación"), ("mascot", "objeto", "Accesorios desbloqueados, equipados y avisos pendientes"),
            ("activeLessonProgress", "objeto | null", "Lección en curso (estado, inicio fijado por el servidor)"), ("learningDayKeys, totalLearningDays, longestStreak", "lista, number", "Días aprendidos y mejor racha (no se pierden al reiniciar)"),
            ("xp, streak, accuracy, learnedWords, todaySeconds…", "number", "Estadísticas derivadas que el servidor recalcula en cada lectura"), ("schemaVersion, createdAt", "number, string", "Versión del documento y fecha de alta"),
        ], ["33%", "17%", "50%"], "Campos principales del documento de usuario", small=True)
        + h2("7.4. Implementación de persistencia")
        + table(["Operación", "Endpoint", "Firestore", "SQL (H2)"], [
            ("<b>Registro</b> de información", "POST /api/auth/register · POST /lessons/{id}/complete", "<code>transaction.create(users/{id})</code> (falla si existe)", "<code>INSERT INTO users …</code> · <code>INSERT INTO lesson_completions …</code>"),
            ("<b>Consulta</b> de información", "GET /auth/me · /progress · /achievements · /mascot", "<code>get(users/{id})</code> + consulta de <code>sessions</code> de la generación vigente", "<code>SELECT … FROM users WHERE email = ?</code>"),
            ("<b>Actualización</b> de información", "PUT /auth/profile · POST /lessons/{id}/complete · …", "Transacción: leer, transformar, <code>set</code> con <code>version + 1</code>", "<code>UPDATE users SET user_json = ?, version = ? WHERE email = ? AND version = ?</code>"),
            ("<b>Eliminación</b> de información", "DELETE /auth/account", "<code>recursiveDelete(users/{id})</code>", "<code>DELETE FROM users WHERE email = ?</code> (cascada)"),
        ], ["16%", "27%", "29%", "28%"], "Operaciones de persistencia", small=True)
        + p("Evidencia: estado real de la base de datos (consultas SQL sobre el archivo H2 de las evidencias) en cada fase de la prueba. La contraseña solo aparece como el prefijo del hash BCrypt.")
        + term(read("bd-usuarios-tras-lecciones.txt"), "Registro y consulta: la cuenta creada, con " + _resumen_bd() + " tras completar 6 lecciones")
        + term(read("bd-completados-tras-lecciones.txt"), "Registro: claves de idempotencia guardadas (una por lección completada)")
        + term(read("bd-usuarios-tras-actualizar.txt"), "Actualización: el nombre cambió y la versión del registro aumentó")
        + term(read("bd-usuarios-tras-eliminar.txt"), "Eliminación: sin cuentas ni claves de idempotencia")
        + (h3("Consola de Firebase") + fb_fig if firebase else "")
    )


def s8():
    results = load_json("pruebas-api.json")
    t = traffic()
    by_status = {}
    for r in t:
        by_status[r["estado"]] = by_status.get(r["estado"], 0) + 1
    routes = sorted({(r["metodo"], re.sub(r"/[A-Za-z0-9-]{12,}", "/{id}", r["ruta"].split("?")[0])) for r in t})
    rows = [(r["n"], r["metodo"], "/api" + r["ruta"], r["estado"]) for r in t[:34]]
    return (
        h1("8. Integración frontend y backend")
        + h2("8.1. Descripción de la integración")
        + table(["Aspecto", "Valor"], [
            ("Dirección de la API", "<code>EXPO_PUBLIC_API_URL</code>; en las evidencias <code>http://localhost:8097/api</code>; por defecto <code>http://localhost:8080/api</code>; en producción <code>https://…</code>."),
            ("Configuración de la conexión", "La app y el servidor son procesos distintos. El servidor permite por CORS el origen de la app web (<code>CORS_ORIGINS</code>) y la cabecera <code>Idempotency-Key</code>."),
            ("Formato de intercambio", "JSON en ambos sentidos (<code>Content-Type: application/json</code>); errores como <code>{error, message}</code>."),
            ("Métodos HTTP", "GET (consultas), POST (altas, acciones), PUT (actualizaciones) y DELETE (eliminación)."),
            ("Autenticación", "JWT en <code>Authorization: Bearer</code>, emitido al registrarse o iniciar sesión (24 h) y renovado al abrir la app."),
            ("Procesamiento de respuestas", "<code>apiService</code> interpreta el JSON, convierte los errores HTTP en errores con mensaje y <code>status</code>, reintenta lo seguro y avisa si no hay red; las pantallas pintan los datos recibidos."),
        ], ["26%", "74%"], "Resumen de la integración")
        + h2("8.2. Flujos de comunicación")
        + p("Cinco flujos completos. Las solicitudes y respuestas mostradas son las <b>reales</b> registradas durante la ejecución de las evidencias (las contraseñas y los tokens aparecen redactados).")
        + flow("Flujo 1 · Registro con evaluación inicial", [
            "Completa nombre, correo y contraseña, responde tres preguntas y elige su meta; pulsa «Crear perfil».", "Registro (RegisterScreen), pasos 1 a 4.",
            "<code>POST /api/placement/evaluate</code> y después <code>POST /api/auth/register</code> con nombre, correo, contraseña, nivel, meta y zona horaria.",
            "Corrige la evaluación; valida los campos, comprueba que el correo no exista, calcula el hash BCrypt, crea el documento de usuario y emite el JWT.",
            "<code>INSERT</code> en <code>users</code> (Firestore: <code>create</code> en una transacción).", "<code>201 Created</code> con <code>{token, user}</code> (sin hash).",
            "Inicio muestra «Hola, Estudiante Demo», el nivel recomendado (A2) y su meta de 10 minutos.",
        ], [("registro-evaluacion-inicial", "Evaluación"), ("registro-meta-diaria", "Meta diaria"), ("inicio-principal", "Resultado")],
            call_block("POST", "/placement/evaluate", label="Solicitud y respuesta reales · evaluación") + call_block("POST", "/auth/register", 201, label="Solicitud y respuesta reales · registro"))
        + flow("Flujo 2 · Completar una lección", [
            "Responde las preguntas de «Vocabulario básico» y pulsa «Ver resumen».", "Lección (LessonScreen).",
            "<code>PUT /api/lessons/draft</code> tras cada respuesta y <code>POST /api/lessons/vocabulary-basics/complete</code> con respuestas, pistas, duración y <code>Idempotency-Key</code>.",
            "Corrige cada respuesta, recorta la duración al tiempo real, suma la sesión y recalcula XP, racha, repasos, insignias y accesorios.",
            "Una transacción actualiza el usuario (versión + 1) y guarda la respuesta bajo la clave de idempotencia.", "<code>200 OK</code> con <code>session, updatedUser, xpGained, unlockedAchievements</code>.",
            "Resumen: 100 %, +50 XP y las insignias «Primer paso» y «Todo correcto».",
        ], [("leccion-respuesta-incorrecta", "Error"), ("leccion-respuesta-correcta", "Acierto"), ("leccion-resumen-sesion", "Resumen")],
            call_block("POST", "/lessons/vocabulary-basics/complete", 200, label="Solicitud y respuesta reales · finalización"))
        + flow("Flujo 3 · Actualizar el perfil", [
            "Toca «Editar nombre», escribe un nombre nuevo y pulsa «Guardar».", "Perfil (ProfileScreen) → modal de edición.", "<code>PUT /api/auth/profile</code> con <code>{name}</code>.",
            "Valida el nombre (1–80 caracteres), aplica el cambio dentro de una transacción con control de versión y recalcula los datos derivados.",
            "<code>UPDATE users … WHERE version = ?</code> (Firestore: transacción con <code>set</code>).", "<code>200 OK</code> con el usuario actualizado.", "El nombre cambia al instante en Perfil e Inicio («Hola, Estudiante Demo (editado)»).",
        ], [("perfil-editar-nombre", "Formulario"), ("perfil-nombre-actualizado", "Actualizado"), ("login-correcto-datos-del-servidor", "En otra sesión")],
            call_block("PUT", "/auth/profile", 200, label="Solicitud y respuesta reales · perfil"))
        + flow("Flujo 4 · Recuperar la contraseña (modo demostración)", [
            "En Login pulsa «¿Olvidaste tu contraseña?», pide el código y escribe una contraseña nueva.", "Login → modal de recuperación.", "<code>POST /api/auth/forgot-password</code> y <code>POST /api/auth/reset-password</code>.",
            "Genera un código de 15 minutos y 5 intentos (la respuesta es igual exista o no la cuenta) y, con el código correcto, cambia el hash.", "<code>UPDATE users SET password_hash = ?</code> (Firestore: actualización de <code>passwordHash</code>).",
            "<code>200 OK</code> en ambos pasos.", "La contraseña anterior deja de servir y la nueva permite entrar.",
        ], [("login-credenciales-incorrectas", "Contraseña errónea"), ("login-recuperar-contrasena", "Recuperación"), ("login-correcto-datos-del-servidor", "Entrada correcta")],
            call_block("POST", "/auth/reset-password", 200, label="Solicitud y respuesta reales · restablecer"))
        + flow("Flujo 5 · Eliminar la cuenta", [
            "En Perfil pulsa «Eliminar cuenta», escribe su contraseña y confirma.", "Perfil → diálogo de confirmación.", "<code>DELETE /api/auth/account</code> con <code>{password}</code>.",
            "Comprueba la contraseña (BCrypt); si es correcta borra la cuenta y todo lo asociado, y si no responde 403 sin borrar nada.", "<code>DELETE FROM users</code> con cascada (Firestore: <code>recursiveDelete</code>).",
            "<code>200 OK</code> con <code>{deleted:true}</code>.", "La app borra su token y su caché y vuelve a la pantalla de inicio.",
        ], [("perfil-eliminar-cuenta-contrasena-incorrecta", "Contraseña errónea (403)"), ("perfil-eliminar-cuenta-confirmacion", "Confirmación"), ("cuenta-eliminada-vuelta-al-inicio", "Resultado")],
            call_block("DELETE", "/auth/account", 403, label="Respuesta real · contraseña incorrecta") + call_block("DELETE", "/auth/account", 200, label="Respuesta real · eliminación correcta"))
        + h2("8.3. Evidencias de integración")
        + p(f"Para identificar que la información <b>no es simulada ni local</b>: (1) el servidor registra cada petición que recibe de la app (log del servidor, abajo); (2) la base de datos muestra los registros que esas peticiones crearon, cambiaron y borraron (7.4); (3) la app se ejecutó <i>sin</i> el modo de demostración local (<code>EXPO_PUBLIC_DATA_MODE</code> vacío), de modo que cada pantalla dependía de la API. Durante el recorrido de la app se registraron <b>{len(t)} peticiones HTTP</b> a <b>{len(routes)} rutas distintas</b>.")
        + table(["Estado HTTP", "Peticiones", "Significado"], [(k, v, {200: "Correctas", 201: "Recurso creado", 400: "Entrada inválida (casos de prueba)", 401: "Credenciales incorrectas", 403: "Acción rechazada", 409: "Duplicado"}.get(k, "")) for k, v in sorted(by_status.items())], ["18%", "18%", "64%"], "Peticiones de la app a la API durante el recorrido")
        + table(["N.º", "Método", "Ruta", "Estado"], rows, ["8%", "14%", "62%", "16%"], "Primeras 34 peticiones reales registradas entre la app y la API", small=True)
        + term(read("servidor-peticiones.txt"), "Log del servidor Ktor: las mismas peticiones vistas desde el backend", limit=26)
        + gallery([("login-correcto-datos-del-servidor", "Datos leídos del servidor tras iniciar sesión"), ("error-sin-conexion", "Sin conexión con la API"), ("progreso", "Progreso calculado por el servidor")], 3, 420, 2.0)
    )


def s9():
    return (
        h1("9. Seguridad de la aplicación")
        + table(["Medida", "Estado", "Cómo se implementó y cómo se comprueba"], [
            ("Validación de la información recibida", badge("Implementado"), "El servidor valida cada campo (formato, rangos, longitudes, nivel, zona horaria, tamaño del borrador) y no confía en la app: recalcula respuestas, XP y duración. Pruebas de datos inválidos y mal formados."),
            ("Protección de credenciales", badge("Implementado"), "Sin secretos en el código: <code>JWT_SECRET</code> (≥ 32 caracteres) obligatorio en producción, <code>.env</code> y credenciales de Google fuera del repositorio. El token de sesión va al almacén seguro del sistema en móvil."),
            ("Manejo seguro de contraseñas", badge("Implementado"), "BCrypt con 12 rondas y sal; nunca se guarda, se devuelve ni se registra en logs la contraseña (prueba que busca secretos en los logs)."),
            ("Control de acceso", badge("Implementado"), "Todas las rutas privadas exigen un JWT válido (firma, emisor y caducidad); la cuenta se toma del token, nunca de un parámetro. Prueba que recorre todas las rutas privadas sin token."),
            ("Validación de solicitudes en el backend", badge("Implementado"), "Idempotencia (<code>Idempotency-Key</code>), bloqueo optimista, tope de duración y de tamaño, y transacciones que no dejan estados a medias."),
            ("Protección de datos personales", badge("Implementado"), "Inventario de datos, pantalla y documento de privacidad, exportación y eliminación definitiva de la cuenta. La demo local con contraseñas en el dispositivo está prohibida en producción."),
            ("Errores sin información sensible", badge("Implementado"), "<code>StatusPages</code> devuelve un mensaje genérico en errores inesperados; los mensajes de login no distinguen entre correo y contraseña."),
            ("Comunicaciones seguras", badge("Parcial"), "En producción la app solo acepta <code>https://</code> y el servidor rechaza peticiones sin <code>X-Forwarded-Proto: https</code>, envía HSTS y solo admite orígenes <code>https</code> por CORS (hay pruebas). Falta verificar el certificado en un despliegue real."),
            ("Recuperación de contraseña", badge("Parcial"), "No revela qué cuentas existen, el código caduca a los 15 minutos y se anula tras 5 fallos. En producción está desactivada (503) hasta contar con envío de correo."),
            ("Acceso directo a la base de datos", badge("Implementado"), "Solo el backend accede a Firestore con una cuenta de servicio; <code>firestore.rules</code> deniega todo acceso directo desde clientes (debe desplegarse con <code>firebase deploy --only firestore:rules</code>)."),
        ], ["24%", "11%", "65%"], "Medidas de seguridad implementadas")
        + h2("Mejoras futuras de seguridad")
        + ul([
            "Limitar los intentos de inicio de sesión por cuenta y por dirección (<i>rate limiting</i>) y bloquear temporalmente.",
            "Revocar los tokens al cambiar o restablecer la contraseña o al eliminar la cuenta (hoy un token ya emitido sigue siendo válido hasta caducar, aunque una cuenta eliminada no permite operar).",
            "Enviar el código de recuperación por correo electrónico y registrar los intentos.",
            "Rotación periódica de <code>JWT_SECRET</code>, autenticación en dos pasos y verificación del correo en el registro.",
            "Guardar el token en una cookie <i>HttpOnly</i> en la versión web (hoy usa el almacenamiento del navegador).",
            "Resolver los avisos de <code>npm audit</code> de dependencias transitivas de Expo y activar el escaneo de secretos del repositorio en CI.",
        ])
    )


def _kotlin_tests():
    names = []
    base = ROOT / "backend-to-ktor" / "src" / "test" / "kotlin" / "com" / "sprache"
    for f in sorted(base.glob("*.kt")):
        for m in re.finditer(r"fun `([^`]+)`", f.read_text()):
            names.append((f.stem, m.group(1)))
    return names


def _js_tests(file):
    path = ROOT / "Sprache" / "tests" / file
    return re.findall(r"^test\('([^']+)'", path.read_text(), flags=re.M)


def s10():
    data = load_json("pruebas-api.json")
    results = data["resultados"]
    ok = [r for r in results if r["esperado"] < 400]
    err = [r for r in results if r["esperado"] >= 400]

    def row(r):
        entrada = r["peticion"] or "(sin cuerpo)"
        if len(entrada) > 64:
            entrada = entrada[:61] + "…"
        return (r["id"], f"{r['titulo']}<br><span style='color:#6b7280'>{r['metodo']} {r['ruta']}</span>", f"<code>{esc(entrada)}</code>", f"HTTP {r['esperado']}" + (f"<br><i>{esc(r['nota'])}</i>" if r["nota"] else ""), f"HTTP {r['obtenido']} · {r['ms']} ms", badge("Aprobada" if r["aprobada"] else "Fallida"))

    kt = _kotlin_tests()
    e2e_remote = [
        ("Cuenta en el servidor: registro, lección, ajustes, otra sesión y borrado", "Alta de cuenta, catálogo desde la API, lección completa con XP e insignias, ajustes guardados en el servidor, cerrar y volver a iniciar sesión, y eliminación con contraseña."),
        ("Sin conexión con el servidor", "La app avisa que no puede conectar con el servidor."),
        ("Los seis formatos de ejercicio", "Cada formato se resuelve en pantalla y el servidor los corrige como correctos; dictado y orden no enseñan la respuesta."),
        ("Lección a medias tras cerrar sesión", "El borrador viaja al servidor y se retoma tras volver a entrar; Inicio, Progreso y Perfil muestran los mismos datos que guarda el servidor; descarga de los datos."),
        ("Sesión: recarga, sin conexión y rechazo del servidor", "Renovación del token al recargar, aviso de datos guardados sin red y cierre ordenado cuando el servidor rechaza el token."),
        ("Repaso de palabras falladas", "El servidor corrige el repaso tal como se mostró, completa el reto semanal y la app lo refleja."),
    ]
    e2e_local = [
        ("Registro, pestañas, rutas, reanudación y cierre de sesión", "Recorrido completo de navegación con la demo local."), ("Filtros de actividades", "Combinación de nivel y categoría, y categoría sin lecciones."),
        ("Accesibilidad a 412 px y a 320 px", "Todos los controles tienen nombre accesible y al menos 44 px en 6 pantallas."), ("Texto al 200 %", "Sin recortes ni desbordamiento horizontal."),
    ]
    api_unit = _js_tests("api-service.test.mjs")
    perf = [
        ("Inicio: elegir la práctica recomendada", "40 ms"), ("Estadísticas derivadas del historial", "25 ms"), ("Progreso: XP, insignias y retos", "40 ms"),
        ("Progreso: semana y tendencia", "25 ms"), ("Actividades: filtrar y agrupar el catálogo", "10 ms"), ("Guardar una práctica nueva", "60 ms"), ("Servidor: recalcular estadísticas (2.200 sesiones)", "150 ms"),
    ]
    app_txt = "\n".join(l for l in read("pruebas-app.txt").splitlines() if l.startswith(("==", "ℹ", "✅", "Frontend", "Backend")))
    cov = re.search(r"all files\s*\|\s*([\d.]+)\s*\|\s*([\d.]+)\s*\|\s*([\d.]+)", app_txt)
    cov_txt = f"líneas {cov.group(1)} %, ramas {cov.group(2)} %, funciones {cov.group(3)} %" if cov else ""
    return (
        h1("10. Pruebas y validación del sistema")
        + p(f"Resumen de las pruebas ejecutadas para este documento: <b>{data['aprobadas']} de {data['total']}</b> pruebas de la API contra el servidor real, <b>93</b> pruebas unitarias de la app ({cov_txt} en la lógica), <b>30</b> pruebas de integración del backend (cobertura ≥ 80 %), <b>5</b> pruebas E2E web y <b>6</b> pruebas E2E de la app contra la API.")
        + h2("10.1. Pruebas funcionales")
        + p("Pruebas de las funcionalidades principales, ejecutadas con <code>entrega/herramientas/probar-api.mjs</code> contra la API real (la misma colección está en <code>api-tests.http</code>). Resultado esperado: estado HTTP y comprobación del contenido de la respuesta.")
        + table(["ID", "Funcionalidad", "Datos de entrada", "Resultado esperado", "Resultado obtenido", "Estado"], [row(r) for r in ok], ["7%", "27%", "26%", "16%", "13%", "11%"], "Pruebas funcionales de la API (casos correctos)", small=True)
        + h2("10.2. Pruebas de integración")
        + p("Pruebas de extremo a extremo que arrancan el backend real (H2 en memoria) y la app, y usan la interfaz como lo haría una persona:")
        + table(["Prueba", "Qué demuestra"], e2e_remote, ["38%", "62%"], "E2E de la app contra la API (6 pruebas, todas aprobadas)")
        + table(["Prueba", "Qué demuestra"], e2e_local, ["38%", "62%"], "E2E web con la demo local y auditoría de accesibilidad (5 pruebas, todas aprobadas)")
        + term(read("pruebas-e2e-remoto.txt"), "Salida de las pruebas E2E contra la API")
        + term(read("pruebas-e2e-local.txt"), "Salida de las pruebas E2E con la demo local")
        + h2("10.3. Pruebas de base de datos")
        + p("Verifican que los registros se crean, consultan, actualizan y eliminan, y que la información se conserva. Las pruebas del backend usan H2 en memoria nueva por caso y, para la persistencia, un archivo temporal.")
        + table(["Clase de prueba", "Prueba", "Operación"], [(c, n, "Registro, consulta, actualización o eliminación" if re.search(r"persist|account|delete|migrate|concurrent|draft|retried|rollback", n) else "Reglas y validación") for c, n in kt if re.search(r"persist|account|delete|migrate|concurrent|draft|retried|rollback|restart", n)], ["26%", "54%", "20%"], "Pruebas de persistencia, concurrencia y borrado del backend", small=True)
        + ul([
            "<b>Creación y consulta:</b> el registro y el inicio de sesión leen la cuenta recién creada (PT de registro y login); el volcado de 7.4 muestra la fila y su documento.",
            "<b>Actualización:</b> el perfil y la finalización de lecciones suben la versión del registro; 12 escrituras concurrentes desde dos «dispositivos» se aplican todas sin perder ninguna.",
            "<b>Eliminación:</b> eliminar la cuenta borra usuario, sesiones y claves de idempotencia; el correo queda libre y la cuenta nueva empieza vacía.",
            "<b>Persistencia:</b> cuentas y progreso sobreviven a reiniciar el servidor (archivo H2 real).",
            "<b>Migración:</b> las cuentas de una base H2 se copian intactas a otro almacén sin pisar las existentes.",
        ])
        + h2("10.4. Pruebas de validación y errores")
        + p("Campos vacíos, datos incorrectos, duplicados, solicitudes inválidas, falta de autenticación y respuestas inesperadas:")
        + table(["ID", "Funcionalidad", "Datos de entrada", "Resultado esperado", "Resultado obtenido", "Estado"], [row(r) for r in err], ["7%", "27%", "26%", "16%", "13%", "11%"], "Pruebas de validación y errores de la API", small=True)
        + h3("Errores de conexión y respuestas inesperadas en la app")
        + ul([f"<code>tests/api-service.test.mjs</code> · {esc(n)}" for n in api_unit])
        + ul([
            "E2E «Sin conexión con el servidor»: con la API inaccesible la app muestra «No pudimos conectar con el servidor».",
            "E2E «Sesión»: con el servidor caído al abrir, se muestran los datos guardados con aviso y «Reintentar»; al rechazar el servidor el token, la app vuelve al inicio.",
        ])
        + h3("Rendimiento")
        + table(["Operación (2.200 sesiones y 600 palabras)", "Presupuesto (mediana)"], perf, ["70%", "30%"], "Presupuestos de rendimiento verificados por prueba automática")
        + h2("10.5. Evidencias de pruebas")
        + term(app_txt, "Salida de <code>npm run check</code>: pruebas unitarias, cobertura y validación del catálogo".replace("<code>", "").replace("</code>", ""), limit=None if len(app_txt.splitlines()) < 40 else None)
        + term(read("pruebas-backend.txt"), "Salida de ./gradlew check: pruebas del backend y verificación de cobertura")
        + gallery([("leccion-respuesta-incorrecta", "Resultado observado: respuesta incorrecta"), ("leccion-resumen-sesion", "Resultado observado: resumen"), ("perfil-eliminar-cuenta-contrasena-incorrecta", "Resultado observado: error 403")], 3, 420, 2.0)
    )


def s11():
    return (
        h1("11. Instalación, configuración y ejecución")
        + h2("11.1. Requisitos previos")
        + table(["Herramienta", "Versión", "Para qué"], [
            ("Git", "cualquiera reciente", "Obtener el código"), ("Node.js y npm", "Node 24", "Aplicación React Native / Expo"), ("JDK", "17 o superior (probado con 25)", "Ejecuta Gradle; el código se compila con JDK 21, que Gradle descarga solo"),
            ("IntelliJ IDEA", "2025 o posterior (opcional)", "Abrir y ejecutar el backend"), ("Navegador Chromium/Chrome", "reciente", "Probar la app web y las pruebas E2E (Playwright)"),
            ("Android Studio o Expo Go", "opcional", "Emulador o teléfono para Android/iOS"), ("Cuenta de Firebase", "opcional", "Solo si se usa Firestore en lugar de H2"),
        ], ["26%", "30%", "44%"], "Requisitos previos")
        + h2("11.2. Instalación del frontend")
        + code("cd Sprache\nnpm install", "Dependencias")
        + p("Crea <code>Sprache/.env</code> a partir de <code>Sprache/.env.example</code> si la API no está en <code>http://localhost:8080/api</code>. Después:")
        + code("npm run web        # navegador\nnpm run android    # emulador o dispositivo Android\nnpm run ios        # simulador o dispositivo iOS", "Ejecución")
        + h2("11.3. Instalación del backend")
        + p("Con IntelliJ IDEA: <b>File → Open</b> sobre la carpeta <code>backend-to-ktor</code> y ejecutar la configuración <b>Sprache API</b> (o la flecha verde junto a <code>fun main</code> en <code>Application.kt</code>). Desde la terminal:")
        + code("cd backend-to-ktor\n./gradlew run", "Ejecución")
        + p("Sin configurar nada, el servidor arranca en <code>http://localhost:8080</code> con la base H2 local y genera una clave JWT de desarrollo. Comprobación: <code>curl http://localhost:8080/api/health</code> → <code>{\"status\":\"ok\",\"database\":\"h2\"}</code>.")
        + h2("11.4. Configuración de la base de datos")
        + h3("Opción A · H2 (por defecto, sin configuración)")
        + p("Las tablas se crean solas al arrancar el servidor (<code>UserDatabase.initialize</code>). Para crearlas a mano o revisarlas se incluye <code>database/BaseDatos_Sprache.sql</code> (ver Anexo B).")
        + h3("Opción B · Cloud Firestore (Firebase)")
        + ul([
            "En <i>console.firebase.google.com</i> crea un proyecto y, en <b>Build → Firestore Database</b>, crea la base <b>(default)</b> en modo Nativo.",
            "En <b>Configuración del proyecto → Cuentas de servicio</b> genera una clave privada y guárdala <b>fuera del repositorio</b>.",
            "Copia <code>backend-to-ktor/.env.example</code> como <code>.env</code> y define <code>FIREBASE_PROJECT_ID=&lt;id del proyecto&gt;</code>.",
            "En la configuración de ejecución de IntelliJ (o en el entorno) define <code>GOOGLE_APPLICATION_CREDENTIALS=/ruta/fuera/del/repo/clave.json</code>.",
            "Arranca el servidor: el log debe decir «Base de datos: Cloud Firestore» y <code>/api/health</code> debe responder <code>\"database\":\"firestore\"</code>.",
            "Despliega las reglas de seguridad: <code>firebase deploy --only firestore:rules</code> (usa <code>firebase.json</code> y <code>database/firestore.rules</code>).",
            "Para llevar las cuentas de H2 a Firestore: <code>./gradlew migrateToFirestore</code> (con las mismas variables).",
        ], ordered=True)
        + h2("11.5. Configuración de conexión")
        + table(["Dónde corre la app", "EXPO_PUBLIC_API_URL"], [
            ("Navegador o simulador de iOS en el mismo equipo", "<code>http://localhost:8080/api</code>"), ("Emulador de Android", "<code>http://10.0.2.2:8080/api</code>"),
            ("Teléfono físico (misma red wifi)", "<code>http://&lt;IP del equipo&gt;:8080/api</code> (en Linux/macOS: <code>ip addr</code> / <code>ifconfig</code>)"), ("Producción", "<code>https://api.su-dominio.com/api</code> (obligatorio HTTPS)"),
        ], ["44%", "56%"], "Dirección de la API según el entorno")
        + p("Reinicia Expo tras cambiar la variable. Para usar la app web desde otro origen, añade ese host a <code>CORS_ORIGINS</code> en el backend. No incluya contraseñas, tokens ni claves en la documentación ni en el repositorio.")
        + h2("11.6. Ejecución completa")
        + ul([
            "<b>Base de datos:</b> H2 no requiere pasos; para Firestore, crea la base y define las credenciales (11.4).",
            "<b>Backend Ktor:</b> <code>cd backend-to-ktor &amp;&amp; ./gradlew run</code> y espera «Responding at http://0.0.0.0:8080».",
            "<b>Frontend:</b> <code>cd Sprache &amp;&amp; npm install &amp;&amp; npm run web</code> (o <code>android</code> / <code>ios</code>).",
            "<b>Verificar la conexión:</b> <code>curl http://localhost:8080/api/health</code> debe responder <code>ok</code>; en la app, la pantalla de login indica que el progreso se guarda en la cuenta.",
            "<b>Probar las funcionalidades:</b> crear cuenta, completar una lección, ver el progreso, editar el perfil, cerrar sesión y volver a entrar; todas las operaciones deben verse en el log del servidor.",
            "<b>Pruebas automáticas:</b> <code>npm run check</code> y <code>npm run test:e2e</code> (en <code>Sprache/</code>), <code>npm run test:e2e:remote</code> y <code>./gradlew check</code> (en <code>backend-to-ktor/</code>).",
        ], ordered=True)
    )


def s12():
    def g(items, cols=4, ratio=2.0):
        return gallery([(n, CAPTIONS[n]) for n in items], cols, 400, ratio)

    return (
        h1("12. Evidencias del funcionamiento final")
        + callout("<b>Cómo se obtuvieron.</b> Capturas de la versión final: la aplicación React Native (exportada con Expo para web) ejecutándose en un navegador Chromium con la pantalla de un teléfono de 390 × 844 puntos (densidad 2×), conectada al backend Ktor real y a su base de datos (H2). No se ejecutó en un emulador Android/iOS ni en un dispositivo físico; el código y la configuración son los mismos que usarían esas plataformas, pero no se verificó en ellas (ver 13.2).")
        + h2("12.1. Inicio, registro e inicio de sesión")
        + g(["inicio-bienvenida", "registro-validacion-datos-invalidos", "registro-datos-validos", "registro-evaluacion-inicial", "registro-motivacion", "registro-meta-diaria", "login", "login-credenciales-incorrectas"])
        + h2("12.2. Pantalla principal y consultas de información")
        + g(["inicio-principal", "inicio-tiempo-por-sesion", "actividades-catalogo", "actividades-filtro-gramatica", "progreso", "perfil", "inicio-mas-formas-de-aprender", "lecturas", "teoria", "pronunciacion", "privacidad", "tutor-conversacion"], 4)
        + h2("12.3. Formularios y registro de información")
        + g(["leccion-multiple-choice", "leccion-respuesta-incorrecta", "leccion-respuesta-correcta", "leccion-resumen-sesion", "leccion-dictation", "leccion-dictado-correcto", "leccion-fill-blanks", "leccion-word-order", "leccion-write-response", "leccion-listening", "perfil-mascota-con-accesorio", "perfil-editar-nombre"], 4)
        + h2("12.4. Actualización y eliminación de datos, y mensajes de confirmación")
        + g(["perfil-nombre-actualizado", "perfil-confirmar-reinicio", "perfil-eliminar-cuenta-confirmacion", "cuenta-eliminada-vuelta-al-inicio"], 4)
        + h2("12.5. Manejo de errores")
        + g(["registro-validacion-datos-invalidos", "login-credenciales-incorrectas", "perfil-eliminar-cuenta-contrasena-incorrecta", "error-sin-conexion"], 4)
        + h2("12.6. Comunicación con el backend y resultados de las operaciones")
        + g(["login-recuperar-contrasena", "login-correcto-datos-del-servidor"], 4)
        + term(read("servidor-arranque.txt"), "Backend en ejecución")
        + term(read("servidor-peticiones.txt"), "Las operaciones anteriores vistas en el log del servidor", limit=12)
        + term(read("bd-usuarios-antes-de-eliminar.txt"), "Resultado en la base de datos antes de eliminar la cuenta")
    )


def s13():
    firebase = (EV / "firebase").exists() and any((EV / "firebase").glob("*.png"))
    return (
        h1("13. Conclusiones y trabajo futuro")
        + h2("13.1. Conclusiones")
        + ul([
            "<b>Cumplimiento de los objetivos.</b> Se construyó una aplicación React Native y una API Ktor integradas con persistencia en base de datos. De " + str(COUNTS["total"]) + " requerimientos funcionales, " + str(COUNTS["impl"]) + " quedaron implementados, " + str(COUNTS["parc"]) + " parcialmente y " + str(COUNTS["pend"]) + " no se alcanzaron (notificaciones y evaluación de pronunciación).",
            "<b>Resultados.</b> 152 actividades con seis formatos de ejercicio, ruta de aprendizaje, repasos espaciados, retos personalizados, mascota, privacidad y control de la cuenta; 32 endpoints probados; 93 pruebas de la app, 30 del servidor, 62 casos contra la API real y 11 recorridos E2E.",
            "<b>Tecnologías.</b> Expo permitió ejecutar la misma base de código en móvil y web y automatizar las evidencias; Ktor y Kotlin dieron una API compacta y tipada; aislar la persistencia tras una interfaz permitió cambiar de H2 a Firestore sin tocar las reglas de negocio.",
            "<b>Aprendizajes.</b> Dejar que el servidor sea la fuente de verdad (corrección, XP, duración) evita incoherencias; la idempotencia y el bloqueo optimista hacen seguras las redes inestables y los varios dispositivos; las pruebas de extremo a extremo descubren errores que las pruebas de lógica no ven.",
            "<b>Dificultades y soluciones.</b> (1) El backend no compilaba con el JDK 25 instalado: se actualizó a Gradle 9.8 y Kotlin 2.4 con un <i>toolchain</i> JDK 21. (2) Pasar de datos locales a servidor obligó a unificar las reglas en dos lenguajes: se añadieron pruebas de paridad que fallan si divergen. (3) Las pruebas E2E detectaron que dictado y orden de palabras mostraban la respuesta en pantalla, que el resumen de lección no aparecía por un error oculto y que la recuperación de contraseña entregaba el código a cualquiera; los tres se corrigieron. (4) Las pruebas del backend podían tocar Firestore si existía un <code>.env</code> con el proyecto: ahora fuerzan H2.",
        ])
        + h2("13.2. Limitaciones")
        + ul([
            "<b>Plataformas.</b> Las evidencias y las pruebas se ejecutaron en un navegador (Chromium); la aplicación no se ejecutó en emulador ni en un dispositivo Android/iOS, de modo que la voz alemana, los hápticos, el almacén seguro y el comportamiento táctil real no están verificados.",
            "<b>Firestore.</b> " + ("La conexión se verificó con las capturas de la consola de Firebase del apartado 7.4." if firebase else "El código de Firestore compila y comparte contrato y modelo con H2, pero las evidencias automáticas se obtuvieron con H2; falta repetir el recorrido con el proyecto de Firebase del equipo (11.4)."),
            "<b>Despliegue.</b> El sistema no está desplegado en un servidor público: HTTPS, disponibilidad y certificado solo están exigidos por código y verificados con pruebas.",
            "<b>Contenido.</b> Las claves y la estructura se verificaron automáticamente, pero el contenido en alemán no fue revisado por un docente; la cantidad de lecturas y teoría es reducida.",
            "<b>Usuarios.</b> No se realizaron pruebas de usabilidad con personas ni se midió el aprendizaje, por lo que la efectividad educativa no está demostrada.",
            "<b>Funciones pendientes.</b> Recuperación de contraseña por correo, notificaciones, reconocimiento de voz y un tutor con modelo de lenguaje.",
            "<b>Lectura sin conexión.</b> Sin red solo se muestran los datos guardados; practicar y guardar requieren conexión.",
        ])
        + h2("13.3. Mejoras futuras")
        + ul([
            "Ejecutar y probar la app en dispositivos reales (Android e iOS) y con lectores de pantalla (TalkBack, VoiceOver).",
            "Desplegar el backend con HTTPS y un proyecto de Firebase propio; automatizar el despliegue desde CI.",
            "Cola de operaciones pendientes para practicar sin conexión y sincronizar después.",
            "Recordatorios y notificaciones configurables; recuperación de contraseña por correo y verificación del correo.",
            "Reconocimiento de voz para evaluar la pronunciación y un tutor basado en un modelo de lenguaje, con revisión de privacidad.",
            "Más contenido revisado por docentes de alemán, niveles C1–C2 y tarjetas de repaso independientes.",
            "Estudio con usuarios para medir usabilidad, constancia y aprendizaje real.",
        ])
    )


def s14():
    refs = [
        "Cepeda, N. J., Pashler, H., Vul, E., Wixted, J. T., & Rohrer, D. (2006). Distributed practice in verbal recall tasks: A review and quantitative synthesis. <i>Psychological Bulletin, 132</i>(3), 354–380. https://doi.org/10.1037/0033-2909.132.3.354",
        "Council of Europe. (2020). <i>Common European Framework of Reference for Languages: Learning, teaching, assessment – Companion volume</i>. Council of Europe Publishing. https://www.coe.int/lang-cefr",
        "Expo. (s. f.). <i>Expo documentation</i>. https://docs.expo.dev/",
        "Fielding, R. T. (2000). <i>Architectural styles and the design of network-based software architectures</i> [Tesis doctoral, University of California, Irvine].",
        "Fowler, M. (2002). <i>Patterns of enterprise application architecture</i>. Addison-Wesley.",
        "Google. (s. f.). <i>Cloud Firestore documentation</i>. Firebase. https://firebase.google.com/docs/firestore",
        "H2 Database Engine. (s. f.). <i>H2 database engine</i>. https://h2database.com/html/main.html",
        "Jones, M., Bradley, J., & Sakimura, N. (2015). <i>JSON Web Token (JWT)</i> (RFC 7519). Internet Engineering Task Force. https://www.rfc-editor.org/rfc/rfc7519",
        "JetBrains. (s. f.). <i>Kotlin documentation</i>. https://kotlinlang.org/docs/home.html",
        "JetBrains. (s. f.). <i>Ktor documentation</i>. https://ktor.io/docs/",
        "Meta Platforms, Inc. (s. f.). <i>React Native documentation</i>. https://reactnative.dev/docs/getting-started",
        "Microsoft. (s. f.). <i>Playwright documentation</i>. https://playwright.dev/docs/intro",
        "OWASP Foundation. (2021). <i>OWASP Top 10:2021</i>. https://owasp.org/Top10/",
        "OWASP Foundation. (s. f.). <i>OWASP cheat sheet series</i>. https://cheatsheetseries.owasp.org/",
        "Provos, N., & Mazières, D. (1999). A future-adaptable password scheme. En <i>Proceedings of the 1999 USENIX Annual Technical Conference</i> (pp. 81–91). USENIX Association.",
        "React Navigation. (s. f.). <i>React Navigation documentation</i>. https://reactnavigation.org/docs/getting-started",
        "World Wide Web Consortium. (2023). <i>Web Content Accessibility Guidelines (WCAG) 2.2</i>. https://www.w3.org/TR/WCAG22/",
    ]
    return h1("14. Referencias bibliográficas") + "".join(f'<p style="padding-left:22px;text-indent:-22px;text-align:left">{r}</p>' for r in refs)


def s15():
    sql = (ROOT / "backend-to-ktor" / "database" / "BaseDatos_Sprache.sql").read_text()
    env_api = (ROOT / "backend-to-ktor" / ".env.example").read_text()
    env_app = (ROOT / "Sprache" / ".env.example").read_text()
    rules = (ROOT / "backend-to-ktor" / "database" / "firestore.rules").read_text()
    fb = (ROOT / "backend-to-ktor" / "firebase.json").read_text()
    files = sorted(CON.glob("*"))
    return (
        h1("15. Anexos")
        + h2("Anexo A. Colección de pruebas de la API")
        + p("<code>backend-to-ktor/api-tests.http</code> contiene las peticiones de los 32 endpoints para el cliente HTTP de IntelliJ (Ctrl+Enter sobre cada una); <code>entrega/herramientas/probar-api.mjs</code> las ejecuta todas con sus comprobaciones y genera el resultado de 10.1 y 10.4. Los endpoints se listan en 6.3.")
        + h2("Anexo B. Script de base de datos (BaseDatos_Sprache.sql)")
        + code(sql)
        + h2("Anexo C. Manual de usuario")
        + table(["Quiero…", "Cómo"], [
            ("Crear mi cuenta", "En la bienvenida pulsa «Crear cuenta». Escribe tu nombre, correo y una contraseña de 8 o más caracteres con letras y números; responde las tres preguntas (o elige «Empezar desde lo básico»), indica por qué aprendes y tu meta diaria, y pulsa «Crear perfil»."),
            ("Practicar", "En Inicio elige el tiempo que tienes y pulsa la práctica sugerida, o ve a Actividades y filtra por nivel y categoría. Responde, pulsa «Comprobar» y «Siguiente»; al final verás tu resumen."),
            ("Dejar una lección a medias", "Pulsa la X de la lección: se guarda donde ibas y Inicio te ofrece «Retoma tu lección», incluso si cierras sesión."),
            ("Ver mi avance", "En Progreso verás tu XP, los retos de la semana, tus insignias, la actividad semanal y tu ruta."),
            ("Repasar", "Inicio te avisa cuando hay palabras para repasar o errores para practicar."),
            ("Personalizar al osito", "En Perfil → Tu osito elige una categoría y toca un accesorio desbloqueado; se desbloquean con tu racha."),
            ("Cambiar mi meta o mis ajustes", "En Perfil elige otra meta diaria y ajusta el tiempo por sesión, el orden de repasos, las animaciones y la respuesta háptica."),
            ("Llevarme mis datos o borrarlos", "Perfil → «Descargar mis datos» o «Eliminar cuenta» (pide tu contraseña y es definitivo)."),
            ("Recuperar mi contraseña", "En el login pulsa «¿Olvidaste tu contraseña?», pide el código y escribe una contraseña nueva (disponible en modo demostración)."),
        ], ["26%", "74%"], "Guía rápida de uso")
        + h2("Anexo D. Manual técnico")
        + p("<code>readme.md</code> (inicio rápido), <code>ARQUITECTURA.md</code> (capas, fuentes de verdad, definición de cada cifra, entornos y calidad), <code>OFFLINE_POLICY.md</code> (dónde vive cada dato y qué pasa sin conexión), <code>PRIVACIDAD.md</code>, <code>backend-to-ktor/README.md</code> y <code>backend-to-ktor/api-specification.md</code> (contrato de la API). Integración continua en <code>.github/workflows/ci.yml</code>.")
        + h2("Anexo E. Configuraciones relevantes")
        + code(env_app, "Sprache/.env.example")
        + code(env_api, "backend-to-ktor/.env.example")
        + code(rules, "backend-to-ktor/database/firestore.rules")
        + code(fb, "backend-to-ktor/firebase.json")
        + h2("Anexo F. Evidencias complementarias")
        + table(["Archivo", "Contenido"], [
            ("evidencias/capturas/*.png (40)", "Capturas de la aplicación en funcionamiento, numeradas en el orden del recorrido."),
        ] + [(f"evidencias/consola/{f.name}", {
            "trafico-api.json": "Las peticiones HTTP reales entre la app y la API (secretos redactados).", "pruebas-api.json": "Resultado de las 62 pruebas de la API (estructura completa).", "pruebas-api.txt": "Resumen de las pruebas de la API.",
            "servidor-arranque.txt": "Arranque del servidor.", "servidor-peticiones.txt": "Peticiones atendidas por el servidor.", "pruebas-app.txt": "Salida de las pruebas de la app y de la cobertura.", "pruebas-backend.txt": "Salida de las pruebas del backend.",
            "pruebas-e2e-local.txt": "Salida de las pruebas E2E con la demo local.", "pruebas-e2e-remoto.txt": "Salida de las pruebas E2E contra la API.", "exportacion-datos.json": "Ejemplo de los datos exportados por la app (sin contraseña).",
            "resumen-captura.txt": "Resumen de la captura de pantallas.",
        }.get(f.name, "Consulta SQL sobre la base de datos en una fase de la prueba.")) for f in files if not f.name.startswith(".")], ["38%", "62%"], "Archivos de evidencia", small=True)
        + h2("Anexo G. Cómo regenerar las evidencias y este documento")
        + code("# con la API en :8097 y la app exportada en :8093 (ver entrega/README.md)\nnode entrega/herramientas/capturar-evidencias.mjs\nnode entrega/herramientas/probar-api.mjs\nbash entrega/herramientas/ejecutar-pruebas.sh\npython3 entrega/herramientas/generar_documento.py", "Comandos")
    )


def s16(sizes):
    rows = [(n, d, sizes.get(n, "—")) for n, d in [
        ("ProyectoFinal_Sprache.pdf", "Este documento."),
        ("Frontend_Sprache.zip", "Código fuente de la aplicación React Native (sin dependencias ni compilaciones)."),
        ("Backend_Sprache.zip", "Código fuente del backend Kotlin/Ktor, catálogo, reglas y script de base de datos."),
        ("BaseDatos_Sprache.sql", "Script SQL de las tablas (H2); el modelo de Firestore está descrito en el mismo archivo."),
        ("README.md", "Instalación, configuración y ejecución."),
        ("evidencias/", "Capturas (evidencias/capturas) y salidas de consola (evidencias/consola)."),
    ]]
    return (
        h1("16. Entregables obligatorios")
        + table(["Entregable", "Contenido", "Tamaño"], rows, ["30%", "56%", "14%"], "Archivos que componen la entrega")
        + p("Nombre sugerido por el formato: <code>ProyectoFinal_Sprache.pdf</code>, <code>Frontend_Sprache.zip</code>, <code>Backend_Sprache.zip</code>, <code>BaseDatos_Sprache.sql</code>.")
    )


def s17():
    return (
        h1("17. Criterios generales de entrega")
        + table(["Criterio", "Cumplimiento", "Dónde se verifica"], [
            ("Corresponde a la temática seleccionada y trabajada durante el semestre", badge("Cumple"), "Sprache, la misma aplicación de las entregas anteriores (ver 1 y 2)."),
            ("Coherencia entre requerimientos, diseños y funcionalidades", badge("Cumple"), "Los RF-01 a RF-28 y las pantallas P-01 a P-12 se conservan de la primera entrega; las nuevas se justifican en 2.5 y 3.1."),
            ("Frontend en React Native", badge("Cumple"), "Apartado 5 y Frontend_Sprache.zip."), ("Backend en Ktor", badge("Cumple"), "Apartado 6 y Backend_Sprache.zip."),
            ("Comunicación funcional entre frontend y backend", badge("Cumple"), "Apartado 8: 142 peticiones reales y 6 pruebas E2E contra la API."),
            ("Información almacenada y consultada mediante el mecanismo de persistencia", badge("Cumple"), "Apartado 7.4 y 10.3 (consultas SQL sobre la base de datos)."),
            ("Endpoints que responden correctamente", badge("Cumple"), "62 de 62 pruebas aprobadas (10.1 y 10.4)."),
            ("Evidencias reales de funcionamiento", badge("Cumple"), "Apartado 12 y carpeta evidencias/. Obtenidas en navegador; no en emulador ni dispositivo (ver 13.2)."),
            ("Código organizado y con los archivos necesarios para ejecutarse", badge("Cumple"), "Apartados 5.2 y 6.2; README.md."),
            ("Todos los integrantes conocen la arquitectura y los componentes", badge("Cumple"), "Apartados 4 a 6 describen la arquitectura y los componentes principales."),
            ("No solo documentación o prototipos: implementación funcional", badge("Cumple"), "Todo lo descrito se ejecutó y se probó; ver apartados 10 y 12."),
            ("Evolución del proyecto desde el diseño inicial hasta la integración", badge("Cumple"), "Se conservan los wireframes, requerimientos y numeración de la primera entrega y se muestran los cambios (apartado 2.5 y 3)."),
        ], ["38%", "13%", "49%"], "Criterios de la entrega y su cumplimiento")
    )
