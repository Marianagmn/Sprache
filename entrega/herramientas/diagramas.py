"""Generador de diagramas SVG del documento final (arquitectura, componentes, despliegue, datos, navegación,
secuencias y wireframes). Todo se dibuja con estas funciones para que los diagramas se puedan regenerar."""
from html import escape

INK = "#1f2937"
MUTED = "#6b7280"
FONT = "font-family:'DejaVu Sans',Arial,Helvetica,sans-serif"

PALETTE = {
    "app": ("#e8f0fe", "#2f5d9e"),       # aplicación / presentación
    "state": ("#f1e8fb", "#7a4fa3"),     # estado
    "svc": ("#fff3d6", "#b7791f"),       # servicios / negocio
    "api": ("#e3f4ea", "#2f855a"),       # backend
    "data": ("#fde8e8", "#c05656"),      # datos
    "ext": ("#eceff3", "#64748b"),       # externo
    "plain": ("#ffffff", "#64748b"),
}


def _wrap(text, width):
    words, lines, line = str(text).split(), [], ""
    for word in words:
        if len(line) + len(word) + 1 > width and line:
            lines.append(line)
            line = word
        else:
            line = f"{line} {word}".strip()
    if line:
        lines.append(line)
    return lines


class Svg:
    def __init__(self, width, height, title=""):
        self.w, self.h, self.parts, self.title = width, height, [], title
        self.parts.append(
            "<defs>"
            f'<marker id="ah" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path d="M0,0 L10,5 L0,10 z" fill="{INK}"/></marker>'
            f'<marker id="ahm" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path d="M0,0 L10,5 L0,10 z" fill="{MUTED}"/></marker>'
            "</defs>"
        )

    def text(self, x, y, s, size=12, weight="normal", fill=INK, anchor="start", italic=False):
        style = f"{FONT};font-size:{size}px;font-weight:{weight};{'font-style:italic;' if italic else ''}"
        self.parts.append(f'<text x="{x}" y="{y}" fill="{fill}" text-anchor="{anchor}" style="{style}">{escape(str(s))}</text>')

    def rect(self, x, y, w, h, kind="plain", radius=10, dashed=False, fill=None, stroke=None, sw=1.6):
        f, s = PALETTE[kind]
        self.parts.append(
            f'<rect x="{x}" y="{y}" width="{w}" height="{h}" rx="{radius}" fill="{fill or f}" stroke="{stroke or s}" '
            f'stroke-width="{sw}"{" stroke-dasharray=\"6 4\"" if dashed else ""}/>'
        )

    def box(self, x, y, w, h, title, lines=(), kind="plain", dashed=False, size=12, wrap=None):
        self.rect(x, y, w, h, kind, dashed=dashed)
        wrap = wrap or max(10, int(w / (size * 0.58)))
        ty = y + 8 + size
        self.text(x + w / 2, ty, title, size=size + 1, weight="bold", anchor="middle")
        ty += 4
        for line in lines:
            for piece in _wrap(line, wrap):
                ty += size + 3
                self.text(x + w / 2, ty, piece, size=size - 1, fill="#374151", anchor="middle")

    def group(self, x, y, w, h, title, kind="plain"):
        f, s = PALETTE[kind]
        self.parts.append(f'<rect x="{x}" y="{y}" width="{w}" height="{h}" rx="14" fill="{f}" fill-opacity="0.35" stroke="{s}" stroke-width="1.4" stroke-dasharray="3 3"/>')
        self.text(x + 12, y + 20, title, size=13, weight="bold", fill=s)

    def arrow(self, x1, y1, x2, y2, label=None, dashed=False, both=False, lx=None, ly=None, color=None):
        col = color or (MUTED if dashed else INK)
        marker = "ahm" if dashed else "ah"
        start = f' marker-start="url(#{marker})"' if both else ""
        self.parts.append(
            f'<line x1="{x1}" y1="{y1}" x2="{x2}" y2="{y2}" stroke="{col}" stroke-width="1.8"'
            f'{" stroke-dasharray=\"6 4\"" if dashed else ""} marker-end="url(#{marker})"{start}/>'
        )
        if label:
            mx, my = (x1 + x2) / 2 if lx is None else lx, (y1 + y2) / 2 - 6 if ly is None else ly
            width = len(label) * 6.6 + 10
            self.parts.append(f'<rect x="{mx - width / 2}" y="{my - 12}" width="{width}" height="17" rx="4" fill="white" fill-opacity="0.92"/>')
            self.text(mx, my, label, size=11, fill="#374151", anchor="middle")

    def poly(self, points, label=None, dashed=False, lx=None, ly=None):
        d = " ".join(f"{x},{y}" for x, y in points)
        self.parts.append(
            f'<polyline points="{d}" fill="none" stroke="{MUTED if dashed else INK}" stroke-width="1.8"'
            f'{" stroke-dasharray=\"6 4\"" if dashed else ""} marker-end="url(#{"ahm" if dashed else "ah"})"/>'
        )
        if label and lx is not None:
            width = len(label) * 6.6 + 10
            self.parts.append(f'<rect x="{lx - width / 2}" y="{ly - 12}" width="{width}" height="17" rx="4" fill="white" fill-opacity="0.92"/>')
            self.text(lx, ly, label, size=11, fill="#374151", anchor="middle")

    def render(self):
        return (
            f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {self.w} {self.h}" width="100%" role="img" aria-label="{escape(self.title)}">'
            + "".join(self.parts)
            + "</svg>"
        )


# ------------------------------------------------------------------------------------------------ arquitectura
def arquitectura_general():
    s = Svg(1000, 640, "Arquitectura general de Sprache")
    s.text(500, 28, "Arquitectura general de Sprache", 18, "bold", anchor="middle")
    # Dispositivo
    s.group(20, 50, 400, 560, "Dispositivo del usuario · React Native (Expo)", "app")
    s.box(40, 86, 360, 62, "Pantallas y componentes", ["13 pantallas · 52 componentes reutilizables"], "app")
    s.box(40, 164, 360, 50, "Navegación (React Navigation 7)", ["Pila + 4 pestañas"], "app")
    s.box(40, 230, 360, 62, "Estado global (Context)", ["AppContext: usuario y operaciones · MotionPreferences"], "state")
    s.box(40, 308, 360, 100, "Servicios de la aplicación", ["Lógica pura: progreso, XP, retos, repaso espaciado,", "corrección de ejercicios, recomendación", "apiService: cliente HTTP (fetch, JWT, reintentos)"], "svc")
    s.box(40, 424, 175, 72, "Almacén seguro", ["SecureStore: token", "caché de usuario"], "data")
    s.box(225, 424, 175, 72, "Capacidades Expo", ["Speech (voz)", "Haptics · Accesibilidad"], "ext")
    s.box(40, 512, 360, 78, "Demo sin servidor (solo pruebas)", ["EXPO_PUBLIC_DATA_MODE=local · AsyncStorage", "deshabilitada en producción"], "plain", dashed=True)
    # API
    s.group(520, 50, 460, 440, "Servidor · API REST Ktor (Kotlin, JVM 21)", "api")
    s.box(540, 86, 420, 62, "Plugins", ["ContentNegotiation (JSON) · CORS · StatusPages", "CallLogging · cabeceras de seguridad"], "api")
    s.box(540, 164, 420, 62, "Rutas (controladores)", ["/auth · /lessons · /progress · /achievements", "/placement · /mascot · /ai · catálogo"], "api")
    s.box(540, 242, 270, 80, "Lógica de negocio", ["UserAccountService · Gamification", "AnswerEvaluation · UserState", "AiService"], "svc")
    s.box(822, 242, 138, 80, "Catálogo", ["JSON versionado", "(actividades,", "lecciones…)"], "plain", size=11)
    s.box(540, 338, 420, 62, "Repositorios", ["Interfaz UserRepository"], "data")
    s.box(540, 414, 200, 60, "FirestoreUserRepository", [], "data", size=11)
    s.box(760, 414, 200, 60, "UserDatabase (H2/JDBC)", [], "data", size=11)
    # Nube
    s.group(520, 556, 460, 70, "Persistencia", "data")
    s.box(540, 580, 200, 40, "Cloud Firestore", [], "data", size=12)
    s.box(760, 580, 200, 40, "H2 (archivo local)", [], "data", size=12)
    s.arrow(420, 350, 520, 350, "HTTPS · JSON", both=True, lx=470, ly=340)
    s.text(470, 372, "JWT en Authorization", 10, fill=MUTED, anchor="middle")
    s.arrow(640, 474, 640, 580, "gRPC", both=True, lx=662, ly=530)
    s.arrow(860, 474, 860, 580, "JDBC", both=True, lx=884, ly=530)
    return s.render()


def componentes():
    s = Svg(1000, 560, "Diagrama de componentes")
    s.text(500, 26, "Diagrama de componentes", 18, "bold", anchor="middle")
    s.group(15, 44, 470, 500, "App (Sprache/)", "app")
    s.box(35, 78, 430, 54, "screens/", ["Start · Register · Login · Home · Activities · Progress", "Profile · Lesson · Reading · Theory · Pronunciation · Privacy · AiTutor"], "app", size=10, wrap=90)
    s.box(35, 148, 205, 54, "components/", ["common · home · activities", "learning · profile · progress"], "app", size=11)
    s.box(260, 148, 205, 54, "components/navigation", ["MainTabs (4 pestañas)"], "app", size=11)
    s.box(35, 220, 430, 50, "context/", ["AppContext (sesión, operaciones) · MotionPreferencesContext"], "state", size=11)
    s.box(35, 288, 205, 78, "services/ (lógica pura)", ["achievement · activity · home", "lesson · progress · mascot", "exerciseTypes · spacedRepetition"], "svc", size=11)
    s.box(260, 288, 205, 78, "services/ (plataforma)", ["authService · apiService", "apiConfig · germanVoice", "hapticFeedback · aiService"], "svc", size=11)
    s.box(35, 384, 205, 50, "data/", ["contenido local · privacy.js"], "plain", size=11)
    s.box(260, 384, 205, 50, "theme.js", ["tokens de diseño"], "plain", size=11)
    s.box(35, 452, 430, 70, "Pruebas de la app", ["93 unitarias (tests/) · 5 E2E web (e2e/) · 6 E2E contra la API (e2e-remote/)"], "plain", dashed=True, size=11)
    s.group(515, 44, 470, 500, "API (backend-to-ktor/)", "api")
    s.box(535, 78, 430, 54, "Application.kt", ["módulo Ktor · CORS · JWT (TokenService) · errores · .env"], "api", size=11)
    s.box(535, 148, 430, 54, "Routes.kt", ["rutas HTTP, validación de entrada, respuestas JSON"], "api", size=11)
    s.box(535, 220, 205, 78, "Servicios de negocio", ["UserAccountService", "AnswerEvaluation", "AiService"], "svc", size=11)
    s.box(760, 220, 205, 78, "Reglas del dominio", ["Gamification.kt", "UserState.kt", "ContentCatalog.kt"], "svc", size=11)
    s.box(535, 316, 430, 54, "UserRepository (interfaz)", ["findByEmail · create · update · delete · idempotencia"], "data", size=11)
    s.box(535, 386, 205, 54, "FirestoreUserRepository", ["transacciones · sesiones aparte"], "data", size=11)
    s.box(760, 386, 205, 54, "UserDatabase", ["JDBC · bloqueo optimista"], "data", size=11)
    s.box(535, 458, 430, 66, "Pruebas del backend", ["30 pruebas: integración HTTP, seguridad, concurrencia,", "persistencia, migración, rendimiento · cobertura ≥ 80 %"], "plain", dashed=True, size=11)
    s.arrow(485, 330, 515, 330, "HTTP/JSON", both=True, lx=500, ly=316)
    return s.render()


def despliegue():
    s = Svg(1000, 540, "Diagrama de despliegue")
    s.text(500, 26, "Diagrama de despliegue e infraestructura", 18, "bold", anchor="middle")
    s.group(15, 44, 250, 470, "Dispositivo del usuario", "app")
    s.box(35, 80, 210, 80, "App Sprache", ["Android · iOS (Expo)", "o navegador (web)"], "app")
    s.box(35, 180, 210, 60, "Almacén seguro", ["token de sesión"], "data")
    s.box(35, 260, 210, 60, "Voz del sistema", ["síntesis de voz alemana"], "ext")
    s.text(40, 360, "Configuración:", 12, "bold")
    s.text(40, 380, "EXPO_PUBLIC_API_URL", 11, fill="#374151")
    s.text(40, 398, "(https:// en producción)", 11, fill=MUTED)
    s.group(300, 44, 330, 470, "Servidor de aplicación", "api")
    s.box(320, 80, 290, 70, "Proxy / plataforma", ["termina TLS (HTTPS)", "envía X-Forwarded-Proto"], "ext")
    s.box(320, 170, 290, 110, "API Ktor (Netty, :8080)", ["JVM 21 · Kotlin 2.4 · Ktor 3.6", "SPRACHE_ENV=production", "JWT_SECRET · CORS_ORIGINS", "(variables de entorno)"], "api")
    s.box(320, 300, 290, 70, "Archivos del servidor", ["catálogo JSON (classpath)", ".env (solo desarrollo)"], "plain")
    s.box(320, 390, 290, 100, "Desarrollo local", ["./gradlew run · IntelliJ IDEA", "H2: data/sprache.mv.db", "o Firestore con credenciales ADC"], "plain", dashed=True)
    s.group(665, 44, 320, 470, "Google Cloud · Firebase", "data")
    s.box(685, 80, 280, 110, "Cloud Firestore", ["base «(default)» · modo Nativo", "ubicación nam5", "colección users (+ sesiones)"], "data")
    s.box(685, 210, 280, 70, "Cuenta de servicio", ["GOOGLE_APPLICATION_CREDENTIALS", "rol Cloud Datastore User"], "ext")
    s.box(685, 300, 280, 70, "Reglas de seguridad", ["firestore.rules: denegar todo", "a clientes directos"], "ext")
    s.box(685, 390, 280, 100, "Consola Firebase", ["administración y consulta", "de datos (solo el equipo)"], "ext", dashed=True)
    s.arrow(265, 115, 320, 115, "HTTPS", both=True, lx=292, ly=104)
    s.arrow(610, 205, 685, 135, "gRPC (TLS)", both=True, lx=632, ly=160)
    s.arrow(610, 255, 685, 245, "credenciales", dashed=True, lx=635, ly=278)
    return s.render()


def modelo_datos():
    s = Svg(1000, 600, "Modelo de datos")
    s.text(500, 26, "Modelo de datos", 18, "bold", anchor="middle")
    s.group(15, 44, 640, 540, "Cloud Firestore (almacén principal)", "data")

    def entity(x, y, w, title, rows, kind="data"):
        h = 34 + 19 * len(rows)
        s.rect(x, y, w, h, kind, radius=6)
        s.rect(x, y, w, 28, kind, radius=6, fill=PALETTE[kind][1], stroke=PALETTE[kind][1])
        s.text(x + w / 2, y + 19, title, 13, "bold", fill="#ffffff", anchor="middle")
        for i, (name, typ) in enumerate(rows):
            s.text(x + 10, y + 46 + i * 19, name, 11.5, "bold" if name.startswith("▸") else "normal")
            s.text(x + w - 10, y + 46 + i * 19, typ, 11, fill=MUTED, anchor="end")
        return y + h

    entity(35, 80, 290, "users/{id}", [("▸ id = SHA-256(correo)", "ID del documento"), ("email", "string"), ("passwordHash", "string · BCrypt"), ("userJson", "string · perfil y progreso"), ("version", "number · bloqueo"), ("sessionGeneration", "string · UUID")])
    entity(345, 80, 290, "users/{id}/sessions/{id}", [("▸ id = SHA-256(sesión)", "ID del documento"), ("generation", "string · UUID"), ("ordinal", "number · orden"), ("sessionJson", "string · una práctica")])
    entity(35, 290, 290, "users/{id}/lessonCompletions/{id}", [("▸ id = SHA-256(clave)", "ID del documento"), ("idempotencyKey", "string"), ("userEmail", "string"), ("lessonId", "string"), ("requestHash", "string · SHA-256"), ("responseJson", "string")])
    s.box(345, 290, 290, 140, "Contenido de userJson", ["name · level · dailyGoal · timezone · preferences", "wordProgress · failedWords · learningProgress", "mascot · activeLessonProgress · learningDayKeys", "estadísticas derivadas (xp, racha, precisión…)"], "plain", dashed=True, size=11)
    s.arrow(180, 245, 180, 290, "1 : N", lx=204, ly=272)
    s.arrow(325, 160, 345, 160, "1 : N", lx=335, ly=148)
    s.group(670, 44, 315, 540, "H2 (SQL, desarrollo y pruebas)", "app")
    entity(690, 80, 275, "users", [("▸ email  PK", "VARCHAR(254)"), ("password_hash", "VARCHAR(100)"), ("user_json", "CLOB"), ("version", "BIGINT")], "app")
    entity(690, 230, 275, "lesson_completions", [("▸ idempotency_key  PK", "VARCHAR(128)"), ("user_email  FK", "VARCHAR(254)"), ("lesson_id", "VARCHAR(128)"), ("completed_at", "TIMESTAMP"), ("response_json", "CLOB"), ("request_hash", "VARCHAR(64)")], "app")
    s.arrow(827, 195, 827, 230, "1 : N", lx=850, ly=218)
    s.text(690, 400, "ON DELETE CASCADE:", 11.5, "bold")
    s.text(690, 418, "eliminar la cuenta borra sus", 11.5, fill="#374151")
    s.text(690, 436, "finalizaciones de lección.", 11.5, fill="#374151")
    s.text(690, 470, "Las sesiones de H2 viven dentro", 11.5, fill="#374151")
    s.text(690, 488, "de user_json; Firestore las separa", 11.5, fill="#374151")
    s.text(690, 506, "para no superar 1 MiB por documento.", 11.5, fill="#374151")
    return s.render()


def navegacion():
    s = Svg(1000, 600, "Diagrama de navegación")
    s.text(500, 26, "Diagrama de navegación", 18, "bold", anchor="middle")
    s.group(15, 44, 300, 520, "Sin sesión (Stack invitado)", "plain")
    s.box(85, 84, 160, 50, "Start", ["bienvenida"], "app")
    s.box(35, 214, 120, 50, "Register", ["4 pasos"], "app")
    s.box(175, 214, 120, 50, "Login", ["+ recuperar"], "app")
    s.box(85, 344, 160, 50, "Privacidad", ["qué datos guardamos"], "app")
    s.arrow(135, 134, 95, 214, "Crear cuenta", lx=82, ly=176)
    s.arrow(195, 134, 235, 214, "Iniciar sesión", lx=252, ly=176)
    s.arrow(95, 264, 135, 344, "enlace", lx=96, ly=310)
    s.text(30, 440, "Recuperar contraseña se abre como", 11, fill=MUTED)
    s.text(30, 456, "ventana modal dentro de Login.", 11, fill=MUTED)
    s.group(365, 44, 620, 520, "Con sesión (Stack autenticado)", "plain")
    s.group(385, 74, 580, 130, "MainTabs · barra inferior (se alternan en cualquier momento)", "app")
    for i, (name, sub) in enumerate([("Inicio", "meta · práctica"), ("Actividades", "catálogo"), ("Progreso", "XP · retos"), ("Perfil", "ajustes · mascota")]):
        s.box(400 + i * 142, 112, 130, 62, name, [sub], "app", size=12)
    s.group(385, 262, 580, 170, "Pantallas apiladas (botón Volver regresa a la pestaña)", "state")
    for i, (name, sub) in enumerate([("Lesson", "6 formatos"), ("Lecturas", "A1–B2"), ("Teoría", "módulos"), ("Pronunciación", "audio")]):
        s.box(400 + i * 142, 296, 130, 56, name, [sub], "state", size=12, wrap=17)
    s.box(400, 366, 130, 52, "AiTutor", ["conversación"], "state", size=12)
    s.box(542, 366, 130, 52, "Privacidad", ["datos"], "state", size=12)
    s.arrow(675, 204, 675, 262, "navigate('Lesson' · 'Lecturas' · …)", lx=675, ly=240)
    s.text(690, 394, "Desde Perfil: Privacidad, editar nombre,", 11, fill="#374151")
    s.text(690, 410, "exportar datos y confirmaciones (modales).", 11, fill="#374151")
    s.text(385, 470, "Cierre de sesión, eliminar cuenta o un 401 del servidor → vuelve a Start", 12, "bold", fill="#9b1c1c")
    s.arrow(315, 150, 365, 150, "sesión", both=False, lx=340, ly=138)
    s.poly([(560, 560), (560, 580), (165, 580), (165, 564)], None, dashed=True)
    s.text(360, 574, "sesión cerrada / caducada", 11, fill="#9b1c1c", anchor="middle")
    return s.render()


# ------------------------------------------------------------------------------------------------ secuencias
def secuencia(title, participants, steps, width=1000):
    """steps: ('msg', origen, destino, texto, discontinua?) | ('note', participante, texto) | ('sep', texto)"""
    n = len(participants)
    col = width / n
    xs = [col / 2 + i * col for i in range(n)]
    rows = sum(1 if st[0] != "note" else 1.15 for st in steps)
    height = int(70 + rows * 40 + 30)
    s = Svg(width, height, title)
    s.text(width / 2, 24, title, 16, "bold", anchor="middle")
    for x, name in zip(xs, participants):
        s.rect(x - 70, 38, 140, 30, "app", radius=6)
        s.text(x, 58, name, 12, "bold", anchor="middle")
        s.parts.append(f'<line x1="{x}" y1="68" x2="{x}" y2="{height - 10}" stroke="#9ca3af" stroke-width="1.2" stroke-dasharray="4 4"/>')
    y = 96
    for st in steps:
        if st[0] == "msg":
            _, a, b, label, *rest = st
            dashed = bool(rest and rest[0])
            x1, x2 = xs[participants.index(a)], xs[participants.index(b)]
            if a == b:
                s.poly([(x1, y), (x1 + 38, y), (x1 + 38, y + 16), (x1 + 2, y + 16)], None)
                s.text(x1 + 46, y + 8, label, 11.5, fill="#111827")
                y += 40
                continue
            s.arrow(x1, y + 8, x2, y + 8, None, dashed=dashed)
            s.text((x1 + x2) / 2, y - 2, label, 11.5, fill="#111827", anchor="middle")
            y += 40
        elif st[0] == "note":
            _, who, text = st
            x = xs[participants.index(who)]
            w = min(380, 8 + len(text) * 6.3)
            s.rect(x - w / 2, y - 8, w, 28, "svc", radius=5)
            s.text(x, y + 10, text, 11, anchor="middle")
            y += 46
    s.h = y + 14
    return s.render().replace(f'viewBox="0 0 {width} {height}"', f'viewBox="0 0 {width} {int(y + 14)}"')


def seq_registro():
    return secuencia(
        "Secuencia · Registro de una cuenta",
        ["Usuario", "App (Register)", "API Ktor", "Repositorio", "Base de datos"],
        [
            ("msg", "Usuario", "App (Register)", "Completa nombre, correo, contraseña"),
            ("note", "App (Register)", "Valida formato y longitud en el dispositivo"),
            ("msg", "App (Register)", "API Ktor", "POST /placement/evaluate (3 respuestas)"),
            ("msg", "API Ktor", "App (Register)", "200 {recommendedLevel: A2}", True),
            ("msg", "App (Register)", "API Ktor", "POST /auth/register {datos, nivel, zona horaria}"),
            ("note", "API Ktor", "Valida nombre, correo, contraseña ≥ 8, nivel, meta"),
            ("msg", "API Ktor", "Repositorio", "findByEmail(correo)"),
            ("msg", "Repositorio", "Base de datos", "SELECT / get(users/{hash})"),
            ("msg", "API Ktor", "API Ktor", "BCrypt.hashpw (12 rondas) + newUser()"),
            ("msg", "API Ktor", "Repositorio", "create(correo, hash, usuario)"),
            ("msg", "Repositorio", "Base de datos", "INSERT / create (transacción)"),
            ("msg", "API Ktor", "App (Register)", "201 {token JWT, user}", True),
            ("note", "App (Register)", "Guarda el token en SecureStore y muestra Inicio"),
            ("msg", "App (Register)", "Usuario", "Pantalla Home con su nombre y meta", True),
        ],
    )


def seq_leccion():
    return secuencia(
        "Secuencia · Completar una lección (idempotente)",
        ["Usuario", "App (Lesson)", "API Ktor", "Repositorio", "Base de datos"],
        [
            ("msg", "Usuario", "App (Lesson)", "Responde la última pregunta → «Ver resumen»"),
            ("msg", "App (Lesson)", "API Ktor", "PUT /lessons/draft (progreso guardado)"),
            ("msg", "App (Lesson)", "API Ktor", "POST /lessons/{id}/complete + Idempotency-Key"),
            ("note", "API Ktor", "Verifica JWT; calcula respuestas correctas con AnswerEvaluation"),
            ("msg", "API Ktor", "Repositorio", "getOrCreateIdempotentResponse(clave, …)"),
            ("msg", "Repositorio", "Base de datos", "transacción: ¿existe la clave? → no"),
            ("note", "API Ktor", "Recorta la duración al tiempo real; suma sesión, XP, racha, repasos"),
            ("msg", "Repositorio", "Base de datos", "UPDATE usuario (version+1) + guarda la respuesta"),
            ("msg", "API Ktor", "App (Lesson)", "200 {session, updatedUser, xpGained, logros}", True),
            ("msg", "App (Lesson)", "Usuario", "Resumen: % de aciertos, XP, insignias", True),
            ("note", "App (Lesson)", "Si la red falla, reintenta con la MISMA clave: no se duplica"),
        ],
    )


def seq_borrado():
    return secuencia(
        "Secuencia · Eliminar la cuenta",
        ["Usuario", "App (Perfil)", "API Ktor", "Repositorio", "Base de datos"],
        [
            ("msg", "Usuario", "App (Perfil)", "Eliminar cuenta → escribe su contraseña"),
            ("msg", "App (Perfil)", "API Ktor", "DELETE /auth/account {password}"),
            ("msg", "API Ktor", "Repositorio", "findByEmail → BCrypt.checkpw(contraseña)"),
            ("note", "API Ktor", "Contraseña incorrecta → 403 y no se borra nada"),
            ("msg", "API Ktor", "Repositorio", "delete(correo)"),
            ("msg", "Repositorio", "Base de datos", "DELETE users (cascada) / recursiveDelete"),
            ("msg", "API Ktor", "App (Perfil)", "200 {deleted: true}", True),
            ("msg", "App (Perfil)", "App (Perfil)", "Borra token y caché del dispositivo"),
            ("msg", "App (Perfil)", "Usuario", "Vuelve a la pantalla de inicio", True),
        ],
    )


# ------------------------------------------------------------------------------------------------ wireframes
def wireframe(title, blocks, width=360, height=700):
    """blocks: ('h', texto) | ('p', texto, alto) | ('card', titulo, [líneas]) | ('btn', texto) | ('input', texto) |
    ('tabs', [nombres]) | ('chips', [..]) | ('bubble', texto) | ('modal', titulo, [líneas])"""
    s = Svg(width, height, f"Wireframe · {title}")
    s.rect(4, 4, width - 8, height - 8, "plain", radius=34, fill="#ffffff", stroke="#222", sw=3)
    s.text(28, 34, "9:41", 13, "bold")
    y = 58
    for b in blocks:
        kind = b[0]
        if kind == "h":
            s.text(24, y + 16, b[1], 20, "bold")
            y += 34
        elif kind == "p":
            for line in _wrap(b[1], 44):
                s.text(24, y + 12, line, 11.5, fill=MUTED)
                y += 15
            y += 8
        elif kind == "card":
            lines = b[2]
            h = 40 + 16 * len(lines)
            s.rect(20, y, width - 40, h, "plain", radius=10, stroke="#555", sw=1.4)
            s.text(34, y + 22, b[1], 12.5, "bold")
            for i, ln in enumerate(lines):
                s.text(34, y + 42 + i * 16, ln, 11, fill="#555")
            y += h + 10
        elif kind == "btn":
            s.rect(20, y, width - 40, 38, "plain", radius=19, fill="#e5e7eb", stroke="#555", sw=1.4)
            s.text(width / 2, y + 24, b[1], 12.5, "bold", anchor="middle")
            y += 48
        elif kind == "input":
            s.rect(20, y, width - 40, 36, "plain", radius=8, stroke="#555", sw=1.4)
            s.text(32, y + 23, b[1], 11.5, fill="#888", italic=True)
            y += 46
        elif kind == "chips":
            x = 20
            for name in b[1]:
                w = 14 + len(name) * 6.6
                s.rect(x, y, w, 26, "plain", radius=13, stroke="#555", sw=1.2)
                s.text(x + w / 2, y + 17, name, 11, anchor="middle")
                x += w + 8
            y += 38
        elif kind == "bubble":
            right = len(b) > 2 and b[2] == "right"
            w = 250
            x = width - 20 - w if right else 20
            lines = _wrap(b[1], 38)
            h = 14 + 15 * len(lines)
            s.rect(x, y, w, h, "plain", radius=12, fill="#f3f4f6", stroke="#777", sw=1.2)
            for i, ln in enumerate(lines):
                s.text(x + 12, y + 18 + i * 15, ln, 11)
            y += h + 10
        elif kind == "modal":
            s.rect(0, 4, width, height - 8, "plain", radius=34, fill="#000", stroke="#222", sw=3)
            s.parts[-1] = s.parts[-1].replace('fill="#000"', 'fill="#000" fill-opacity="0.35"')
            lines = b[2]
            h = 80 + 18 * len(lines)
            top = height / 2 - h / 2
            s.rect(26, top, width - 52, h, "plain", radius=16, fill="#ffffff", stroke="#222", sw=2)
            s.text(44, top + 30, b[1], 15, "bold")
            for i, ln in enumerate(lines):
                s.text(44, top + 54 + i * 18, ln, 11.5, fill="#444")
            y = top + h
        elif kind == "tabs":
            s.rect(4, height - 74, width - 8, 70, "plain", radius=0, fill="#fff", stroke="#222", sw=1)
            step = (width - 8) / len(b[1])
            for i, name in enumerate(b[1]):
                cx = 4 + step * i + step / 2
                s.parts.append(f'<circle cx="{cx}" cy="{height - 50}" r="7" fill="{"#222" if i == b[2] else "none"}" stroke="#222" stroke-width="1.5"/>')
                s.text(cx, height - 26, name, 10.5, "bold" if i == b[2] else "normal", anchor="middle")
    return s.render()


def wf_privacidad():
    return wireframe("Privacidad y datos", [
        ("h", "Privacidad y datos"), ("p", "Qué guardamos y para qué. Actualizado el 2026-11-10."),
        ("card", "Cuenta", ["Qué es · Para qué", "Dónde · Hasta cuándo"]),
        ("card", "Contraseña", ["Solo un resumen cifrado", "Nunca en el dispositivo"]),
        ("card", "Perfil de aprendizaje", ["Nivel, meta, ajustes…"]),
        ("card", "Progreso", ["Prácticas, repasos, mascota…"]),
        ("h", "Lo que no hacemos"), ("card", "", ["• Sin publicidad ni analítica", "• Sin micrófono ni ubicación"]),
        ("btn", "Volver"),
    ])


def wf_tutor():
    return wireframe("Tutor conversacional", [
        ("h", "Sprache KI-Tutor"), ("chips", ["A1", "A2", "B1", "B2"]),
        ("bubble", "¡Hallo! Soy tu tutor de alemán. Pregúntame sobre gramática o pide un ejercicio."),
        ("chips", ["Salúdame", "Acusativo", "Ejercicio"]),
        ("bubble", "Explícame el acusativo", "right"),
        ("bubble", "Der Akkusativ marca el objeto directo. Solo el masculino cambia: der → den."),
        ("input", "Escribe en alemán o español…"),
    ])


def wf_recuperar():
    return wireframe("Recuperar contraseña", [
        ("h", "Qué bueno verte"), ("p", "Tu progreso se guarda en tu cuenta."), ("input", "Correo electrónico"), ("input", "Contraseña"),
        ("btn", "Iniciar sesión"),
        ("modal", "Recuperar contraseña", ["1. Escribe tu correo → Generar código", "2. Escribe el código y una nueva", "    contraseña (mínimo 8) → Restablecer"]),
    ])
