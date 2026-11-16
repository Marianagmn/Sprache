"""Apartados de portada a 6 (backend) del documento final."""
import os
import re
from pathlib import Path

import diagramas as D
from doc_base import *

FECHA = "16 de noviembre de 2026"
COUNTS = {}


def portada():
    return f"""
<div class="cover">
  <div>
    <div class="band"></div>
    <p style="margin-top:26px;font-size:11pt;color:#6b7280;text-align:left">Fundación Universitaria Konrad Lorenz · Ingeniería de Sistemas</p>
    <h1>Sprache</h1>
    <div class="sub">Aplicación móvil para el aprendizaje del alemán, de A1 a B2</div>
    <p style="margin-top:14px;font-size:12pt;color:#374151;text-align:left"><b>Proyecto final · Segunda entrega</b><br>Documento de análisis, diseño, arquitectura, implementación, pruebas y evidencias</p>
  </div>
  <div style="text-align:center"><img src="{img(ROOT / 'Sprache' / 'assets' / 'sprache-logo.png', 520)}" style="width:210px;border:0" alt="Logotipo de Sprache"></div>
  <div>
    <table>
      <tr><td><b>Programa académico</b></td><td>Ingeniería de Sistemas</td></tr>
      <tr><td><b>Asignatura</b></td><td>Desarrollo de Aplicaciones Móviles</td></tr>
      <tr><td><b>Docente</b></td><td>Andrés Camilo Morales Suárez</td></tr>
      <tr><td><b>Nombre del proyecto</b></td><td>Sprache</td></tr>
      <tr><td><b>Integrantes del equipo</b></td><td>Julian David Cristancho Niño<br>Mariana Alejandra Gordillo Meneses</td></tr>
      <tr><td><b>Fecha</b></td><td>{FECHA}</td></tr>
      <tr><td><b>Tecnologías</b></td><td>React Native (Expo) · Kotlin + Ktor · Cloud Firestore / H2</td></tr>
    </table>
  </div>
</div>
<h1 style="page-break-before:avoid" id="indice">Índice de contenido</h1>
<!--TOC-->
"""


def s1():
    return (
        h1("1. Descripción general del proyecto")
        + h3("Nombre de la aplicación")
        + p("<b>Sprache</b> (en alemán, «idioma» o «lengua»): aplicación móvil para aprender alemán desde el nivel A1 hasta el B2 del Marco Común Europeo de Referencia para las lenguas.")
        + h3("Descripción del problema o necesidad")
        + p("Aprender un idioma exige práctica frecuente, contacto con tipos de contenido distintos (vocabulario, gramática, lectura, escritura y escucha) y una forma de ver el propio avance. Cuando el material está disperso y no hay una ruta clara, cuesta mantener la constancia, reconocer los progresos y decidir qué estudiar a continuación. Además, quien dispone de pocos minutos o de poca energía necesita sesiones breves, instrucciones claras y respuesta inmediata a cada acierto o error.")
        + h3("Público objetivo")
        + p("Personas hispanohablantes que empiezan o retoman el alemán (niveles A1–B2) y quieren estudiar en sesiones cortas desde el teléfono, sin depender de un curso presencial. El diseño evita el lenguaje culpabilizador y permite elegir el tiempo disponible, por lo que también resulta cómodo para quienes tienen dificultad para sostener la atención; la aplicación <b>no</b> es una herramienta clínica ni se presenta como tal.")
        + h3("Solución tecnológica propuesta")
        + p("Una aplicación React Native (Expo) que ofrece lecciones interactivas y una ruta de aprendizaje por nivel, conectada por una API REST desarrollada en Ktor (Kotlin). La API corrige los ejercicios, calcula el progreso (tiempo, racha, XP, retos, repasos espaciados) y guarda cuentas y avance en una base de datos: Cloud Firestore (Firebase) como almacén principal y H2 como alternativa SQL local para desarrollo y pruebas. La aplicación nunca habla directamente con la base de datos.")
        + h3("Funcionalidades principales")
        + ul([
            "Cuenta de usuario: registro en 4 pasos con evaluación inicial de nivel, inicio de sesión, recuperación de contraseña, exportación y eliminación de la cuenta.",
            "Catálogo de 152 actividades filtrables por nivel (A1–B2) y categoría (vocabulario, gramática, lectura, escucha, escritura y retos).",
            "Lecciones con seis formatos de ejercicio: opción múltiple, dictado, completar espacios, ordenar palabras, respuesta escrita y comprensión auditiva; con pistas, retroalimentación y resumen de sesión.",
            "Seguimiento del progreso: meta diaria, racha, tiempo practicado, XP con nivel, insignias, retos semanales personalizados y tendencia de las últimas semanas.",
            "Repetición espaciada de palabras, repaso de errores, refuerzo y reto adaptados a los resultados recientes, y recomendación según el tiempo disponible.",
            "Lecturas, módulos de teoría gramatical y práctica de pronunciación con la voz alemana del dispositivo.",
            "Mascota personalizable (accesorios que se desbloquean con la racha) que acompaña al usuario.",
            "Tutor conversacional basado en reglas, que explica gramática y genera ejercicios.",
            "Accesibilidad (reducción de movimiento, controles de 44 puntos, contraste AA) y privacidad (inventario de datos, pantalla de privacidad, exportación y borrado).",
        ])
    )


def s2():
    rf = [
        ("RF-01", "Inicio y acceso", "La pantalla de bienvenida ofrece crear cuenta e iniciar sesión.", "Implementado", ""),
        ("RF-02", "Registro", "Crear cuenta en 4 pasos (datos, evaluación inicial, motivación y meta diaria) con validación en el dispositivo y en el servidor; correo repetido se rechaza.", "Implementado", ""),
        ("RF-03", "Inicio de sesión", "Autenticación contra el servidor con JWT; errores claros ante credenciales incorrectas.", "Implementado", ""),
        ("RF-04", "Restauración de sesión", "Al abrir la app se recupera la sesión (token en almacén seguro, renovado en cada arranque); con la sesión caducada o sin red se explica qué ocurre.", "Implementado", ""),
        ("RF-05", "Cierre de sesión", "Quita el token y la caché del dispositivo sin borrar los datos del servidor.", "Implementado", ""),
        ("RF-06", "Inicio de aprendizaje", "Inicio muestra mascota, meta diaria, racha y la práctica siguiente: retomar, repaso, refuerzo, ruta o reto.", "Implementado", ""),
        ("RF-07", "Navegación principal", "Cuatro pestañas (Inicio, Actividades, Progreso, Perfil) y pantallas apiladas.", "Implementado", ""),
        ("RF-08", "Catálogo de actividades", "Listado desde la API filtrable por nivel y categoría, agrupado por categoría, con completadas y estado vacío.", "Implementado", ""),
        ("RF-09", "Lecciones", "Mostrar la pregunta actual, aceptar la respuesta, avanzar y guardar la sesión al terminar.", "Implementado", ""),
        ("RF-10", "Tipos de ejercicios", "Opción múltiple, dictado, completar espacios, ordenar palabras, respuesta escrita y comprensión auditiva.", "Implementado", "Los seis formatos se completan en las pruebas E2E."),
        ("RF-11", "Retroalimentación", "Indica acierto o error, explica la respuesta y ofrece pistas; el error permite reintentar.", "Implementado", ""),
        ("RF-12", "Progreso de sesión", "Muestra el avance y guarda la lección en curso también en el servidor para retomarla tras cerrar sesión o en otro dispositivo.", "Implementado", ""),
        ("RF-13", "Resumen de sesión", "Porcentaje de aciertos, XP ganado e insignias o retos recién conseguidos.", "Implementado", ""),
        ("RF-14", "Lecturas", "Lecturas A1–B2 con traducción, vocabulario, audio y preguntas de comprensión.", "Implementado", ""),
        ("RF-15", "Teoría", "Módulos de gramática con reglas, ejemplos y ejercicios; desbloqueo progresivo.", "Implementado", ""),
        ("RF-16", "Pronunciación", "Reproducir textos, vocabulario y ejemplos con la voz alemana del dispositivo; si falta la voz se avisa y se ofrece reintentar.", "Parcial", "Reproducción real sin verificar en un dispositivo físico."),
        ("RF-17", "Seguimiento de progreso", "Métricas, actividad semanal, tendencia de 4 semanas, ruta de aprendizaje y contadores de lectura, teoría y audio.", "Implementado", ""),
        ("RF-18", "Registro de actividad", "Cada finalización se guarda una sola vez (clave de idempotencia) con duración, aciertos y palabras.", "Implementado", ""),
        ("RF-19", "Repetición espaciada", "Intervalos según aciertos, errores y pistas (10 min, 4 h, 1–3–7–14–30 días).", "Implementado", ""),
        ("RF-20", "Repaso de errores", "Lección con las palabras falladas; acertar una la retira de la lista.", "Implementado", ""),
        ("RF-21", "Experiencia y logros", "XP y nivel de XP, seis insignias y retos semanales personalizados.", "Implementado", ""),
        ("RF-22", "Perfil", "Datos y estadísticas, editar nombre y meta, mascota, ajustes, reiniciar progreso, exportar datos, eliminar cuenta y cerrar sesión.", "Implementado", ""),
        ("RF-23", "Preferencias", "Tiempo por sesión, orden de repasos, reducir animaciones y respuesta háptica; restablecer ajustes.", "Implementado", "Las notificaciones no se ofrecen (ver RF-39)."),
        ("RF-24", "Persistencia", "Cuentas y progreso se guardan en la base de datos del servidor (Firestore o H2).", "Implementado", ""),
        ("RF-25", "Manejo de errores", "Los fallos de red o del servidor se explican y permiten reintentar sin simular éxito.", "Implementado", ""),
        ("RF-26", "Estados de interfaz", "Carga, vacío, error y finalización en los flujos que lo requieren.", "Implementado", ""),
        ("RF-27", "Movimiento reducido", "Respeta la preferencia del sistema y un ajuste propio.", "Implementado", ""),
        ("RF-28", "Cliente API configurable", "Dirección de la API por variable de entorno; JWT, reintentos seguros y tiempo máximo de espera.", "Implementado", ""),
        ("RF-29", "Evaluación inicial", "Tres preguntas corregidas por el servidor que sugieren el nivel de partida (A1 o A2).", "Implementado", ""),
        ("RF-30", "Ruta de aprendizaje", "Lecciones ordenadas por nivel que se desbloquean al completar las anteriores.", "Implementado", ""),
        ("RF-31", "Mascota", "Nueve accesorios que se desbloquean con la racha y se equipan por categoría.", "Implementado", ""),
        ("RF-32", "Retos semanales personalizados", "Objetivos según la meta diaria y la semana anterior; reto de repaso si hay palabras por reforzar.", "Implementado", ""),
        ("RF-33", "Tiempo por sesión", "El usuario elige 5, 10, 15 min o sin límite y la recomendación se adapta.", "Implementado", ""),
        ("RF-34", "Dificultad adaptativa", "Si las últimas 3 prácticas costaron se propone reforzar; si salieron casi perfectas, el reto del nivel.", "Implementado", ""),
        ("RF-35", "Recuperación de contraseña", "Código de un solo uso (15 min, 5 intentos) para restablecer la contraseña.", "Parcial", "Sin servicio de correo el código se muestra en pantalla solo en modo demostración; en producción la función está desactivada."),
        ("RF-36", "Datos de la cuenta", "Exportar todos los datos (sin contraseña) y eliminar la cuenta con contraseña.", "Implementado", ""),
        ("RF-37", "Tutor conversacional", "Chat que explica gramática y genera ejercicios según el nivel.", "Parcial", "Funciona con reglas del servidor; no usa un modelo de lenguaje."),
        ("RF-38", "Privacidad", "Pantalla con qué datos se guardan, para qué, dónde y hasta cuándo.", "Implementado", ""),
        ("RF-39", "Notificaciones y recordatorios", "Avisos para mantener la rutina.", "Pendiente", "No se alcanzó a implementar."),
        ("RF-40", "Evaluación de pronunciación", "Reconocimiento de voz que valore lo que dice el usuario.", "Pendiente", "Solo se reproduce audio; no hay reconocimiento de voz."),
    ]
    rnf = [
        ("RNF-01", "Usabilidad", "Los flujos principales se completan sin instrucción externa; etiquetas y mensajes claros.", "Parcial", "Recorridos automáticos de las tareas principales; sin pruebas con usuarios."),
        ("RNF-02", "Accesibilidad", "Controles con nombre y rol accesibles y objetivos táctiles de al menos 44 × 44.", "Parcial", "Auditoría automática en pantallas de 412 y 320 px; sin lectores de pantalla en Android/iOS."),
        ("RNF-03", "Accesibilidad (contraste)", "Texto normal 4,5:1 y elementos gráficos 3:1 (WCAG AA).", "Cumple", "22 pares de colores comprobados por prueba automática."),
        ("RNF-04", "Usabilidad (consistencia)", "Todos los colores, tamaños y espaciados salen del tema de diseño.", "Cumple", "Prueba automática que rechaza colores sueltos."),
        ("RNF-05", "Rendimiento", "Pantallas fluidas con historiales grandes.", "Parcial", "Presupuestos medidos con 2.200 sesiones (cumplidos); arranque y memoria en móvil sin medir."),
        ("RNF-06", "Adaptabilidad (plataformas)", "Funciona en Android, iOS y web.", "Parcial", "Verificado en web; Android e iOS configurados pero no ejecutados."),
        ("RNF-07", "Integridad (persistencia)", "Los datos sobreviven a reinicios y a varios dispositivos.", "Cumple", "Prueba de reinicio del servidor y de escrituras concurrentes sin pérdidas."),
        ("RNF-08", "Seguridad (privacidad)", "Informar y permitir controlar los datos personales.", "Cumple", "Política, pantalla, exportación y borrado; falta la revisión legal."),
        ("RNF-09", "Seguridad (credenciales)", "Contraseñas con BCrypt, token en almacén seguro, sin secretos en el código.", "Cumple", ""),
        ("RNF-10", "Mantenibilidad", "Capas separadas, sin ciclos ni código sin usar.", "Cumple", "Pruebas automáticas de arquitectura."),
        ("RNF-11", "Mantenibilidad (pruebas)", "Reglas de negocio comprobables sin interfaz ni red.", "Cumple", "93 pruebas de la app y 30 del servidor."),
        ("RNF-12", "Integridad (tolerancia a fallos)", "Un fallo no deja datos a medias ni simula éxito.", "Cumple", "Pruebas de rollback e idempotencia."),
        ("RNF-13", "Disponibilidad (sin conexión)", "Comportamiento definido sin red.", "Parcial", "Se muestra la última copia guardada; guardar requiere conexión (decisión de diseño)."),
        ("RNF-14", "Seguridad (sesión)", "Sesión coherente entre app y servidor.", "Cumple", "Renovación del token y cierre ordenado ante un 401."),
        ("RNF-15", "Adaptabilidad (configuración)", "Sin direcciones fijas en el código.", "Cumple", "Variables de entorno; HTTPS obligatorio en producción."),
        ("RNF-16", "Mantenibilidad (documentación)", "Instrucciones de instalación y ejecución reproducibles.", "Cumple", "README, ARQUITECTURA y CI."),
        ("RNF-17", "Calidad del contenido", "Identificadores, claves y niveles coherentes.", "Parcial", "Verificado estructuralmente; falta revisión por un docente de alemán."),
        ("RNF-18", "Adaptabilidad (pantallas)", "Contenido legible sin recortes en tamaños distintos.", "Parcial", "320 px y texto al 200 % verificados en web; sin dispositivos reales."),
        ("RNF-19", "Integridad (concurrencia)", "Dos dispositivos no se pisan los cambios.", "Cumple", "Bloqueo optimista con control de versión."),
        ("RNF-20", "Disponibilidad (despliegue)", "Servicio accesible de forma continua.", "Parcial", "El sistema aún no está desplegado en un servidor público."),
        ("RNF-21", "Seguridad (comunicaciones)", "Tráfico cifrado en producción.", "Parcial", "Exigido por código en app y servidor; el certificado real depende del despliegue."),
    ]
    out = (
        h1("2. Análisis y especificación de requerimientos")
        + p("Este apartado consolida y actualiza el análisis de las entregas anteriores. Los códigos RF-01 a RF-28 y RNF-01 a RNF-18 se conservan del informe de la primera entrega; los posteriores corresponden a funciones añadidas durante el desarrollo.")
        + h2("2.1. Problemática identificada")
        + ul([
            "<b>¿Qué problema se identificó?</b> Quien aprende alemán por su cuenta tiene el material disperso (libros, vídeos, aplicaciones genéricas), no sabe por dónde seguir y le cuesta mantener la rutina y ver su avance.",
            "<b>¿A quiénes afecta?</b> A estudiantes autodidactas hispanohablantes de nivel A1–B2, en especial a quienes disponen de pocos minutos al día o tienen dificultad para sostener la atención.",
            "<b>¿Cómo se resuelve actualmente?</b> Con aplicaciones de idiomas de uso general, libros de texto y vídeos, o con cursos presenciales.",
            "<b>¿Qué limitaciones tiene?</b> Las aplicaciones generales no se adaptan al tiempo disponible ni a los errores recientes, muchas funciones están tras suscripciones, el contenido en español para alemán es limitado, y los materiales sueltos no registran el progreso ni programan repasos.",
            "<b>¿Cómo contribuye Sprache?</b> Reúne en una sola aplicación contenido por niveles, práctica interactiva con corrección inmediata, repasos espaciados, metas flexibles y seguimiento del progreso, con un tono motivador y sin culpabilizar.",
        ])
        + callout("La efectividad educativa real no se da por demostrada por la implementación técnica: debe evaluarse con usuarios y con mediciones de aprendizaje (ver 13.2).")
        + h2("2.2. Objetivos del proyecto")
        + h3("Objetivo general")
        + p("Diseñar e implementar una aplicación móvil en React Native y un servicio backend en Ktor que permitan aprender alemán de A1 a B2 con lecciones interactivas, seguimiento del progreso y persistencia de la información en una base de datos, integrados de extremo a extremo.")
        + h3("Objetivos específicos")
        + ul([
            "Implementar la interfaz móvil con navegación coherente, diseño accesible y consistente (RF-01 a RF-17, RF-26, RF-27).",
            "Ofrecer seis formatos de ejercicio con corrección y retroalimentación inmediatas (RF-09 a RF-11).",
            "Desarrollar una API REST en Ktor que autentique usuarios, corrija ejercicios y calcule el progreso (RF-02 a RF-05, RF-18, RF-21).",
            "Persistir cuentas y progreso en Cloud Firestore, con H2 como alternativa SQL local (RF-24).",
            "Integrar app, API y base de datos con operaciones reales y tolerancia a fallos de red (RF-25, RF-28, RNF-12, RNF-14).",
            "Personalizar la práctica con repetición espaciada, retos, mascota y recomendaciones por tiempo y dificultad (RF-19, RF-31 a RF-34).",
            "Proteger los datos personales y las credenciales y dar al usuario control sobre ellos (RF-36, RF-38, RNF-08, RNF-09).",
            "Verificar el sistema con pruebas automáticas de lógica, API, integración y accesibilidad, y documentar su instalación y ejecución (RNF-11, RNF-16).",
        ])
        + h2("2.3. Requerimientos funcionales")
        + table(["Código", "Requerimiento funcional", "Descripción", "Estado"], [(a, b, c + (f" <i>{esc(n)}</i>" if n else ""), badge(d)) if False else (a, b, c + (f" ({n})" if n else ""), badge(d)) for a, b, c, d, n in rf], ["8%", "17%", "58%", "17%"], "Requerimientos funcionales y su estado en la versión entregada")
        + h2("2.4. Requerimientos no funcionales")
        + table(["Código", "Requerimiento", "Descripción", "Cumplimiento"], [(a, b, c, badge(d) + (f"<br><span style='font-size:7.6pt'>{esc(n)}</span>" if n else "")) for a, b, c, d, n in rnf], ["8%", "19%", "37%", "36%"], "Requerimientos no funcionales y su cumplimiento")
    )
    implementados = sum(1 for r in rf if r[3] == "Implementado")
    parciales = sum(1 for r in rf if r[3] == "Parcial")
    pendientes = sum(1 for r in rf if r[3] == "Pendiente")
    COUNTS.update(total=len(rf), impl=implementados, parc=parciales, pend=pendientes)
    out += (
        h2("2.5. Alcance final del proyecto")
        + p(f"De los {len(rf)} requerimientos funcionales, <b>{implementados} quedaron implementados</b>, <b>{parciales} parcialmente</b> y <b>{pendientes} no se alcanzaron</b>.")
        + table(["Estado", "Requerimientos", "Justificación"], [
            (badge("Implementado"), "RF-01 a RF-15, RF-17 a RF-34, RF-36, RF-38", "Funcionan de extremo a extremo y están cubiertos por pruebas automáticas."),
            (badge("Parcial"), "RF-16 Pronunciación", "La reproducción depende de la voz alemana instalada en el dispositivo; se comprobó el aviso y el reintento cuando falta, pero no la reproducción en un teléfono físico."),
            (badge("Parcial"), "RF-35 Recuperación de contraseña", "No hay servicio de correo electrónico. En producción la función se desactiva a propósito: entregar el código a quien lo solicita permitiría tomar cualquier cuenta."),
            (badge("Parcial"), "RF-37 Tutor conversacional", "Responde con reglas y plantillas del servidor, sin modelo de lenguaje; integrar uno exige elegir proveedor, gestionar claves y revisar la privacidad."),
            (badge("Pendiente"), "RF-39 Notificaciones", "Requiere permisos del sistema y programación en segundo plano; se priorizó la integración y la seguridad de la cuenta."),
            (badge("Pendiente"), "RF-40 Evaluación de pronunciación", "Exige reconocimiento de voz (permiso de micrófono y un modelo); queda como mejora futura."),
        ], ["13%", "27%", "60%"], "Alcance final y justificación de lo pendiente")
    )
    return out


def s3(wf_dir):
    screens = [
        ("P-01", "Inicio / bienvenida (StartScreen)", "Presentar la app y dar acceso a la cuenta.", "Crear cuenta · Iniciar sesión · aviso de sesión no recuperada con reintento."),
        ("P-02", "Registro (RegisterScreen)", "Crear la cuenta y el perfil de aprendizaje.", "4 pasos: datos, evaluación inicial, motivación, meta diaria · validaciones · enlace a privacidad."),
        ("P-03", "Inicio de sesión (LoginScreen)", "Entrar a una cuenta existente.", "Correo y contraseña (mostrar/ocultar) · errores · recuperar contraseña (modal)."),
        ("P-04", "Inicio (HomeScreen)", "Decidir qué practicar ahora.", "Mascota · meta diaria · tiempo por sesión · práctica recomendada, retomar, repaso, refuerzo o reto · más formas de aprender · aviso sin conexión."),
        ("P-05", "Actividades (ActivitiesScreen)", "Explorar el catálogo.", "Filtros de nivel y categoría con contadores · secciones por categoría · completadas · plegar listas largas."),
        ("P-06", "Progreso (ProgressScreen)", "Ver el avance.", "Nivel · XP · retos semanales · insignias · lecturas y teoría · actividad de la semana · tendencia · ruta de aprendizaje."),
        ("P-07", "Perfil (ProfileScreen)", "Gestionar la cuenta y los ajustes.", "Datos y estadísticas · meta · mascota · ajustes · editar nombre · reiniciar · exportar · privacidad · eliminar cuenta · cerrar sesión."),
        ("P-08", "Lección (LessonScreen)", "Practicar con ejercicios.", "Seis formatos · pista · audio · retroalimentación · guardado automático · salir sin perder el avance."),
        ("P-09", "Resumen de sesión (SessionSummary)", "Cerrar la práctica con su resultado.", "Porcentaje de aciertos · XP ganado · insignias y retos nuevos · botón Volver. Es un componente de Lesson."),
        ("P-10", "Lecturas (ReadingScreen)", "Leer textos graduados.", "Nivel A1–B2 · traducción · vocabulario · audio · preguntas de comprensión."),
        ("P-11", "Teoría (TheoryScreen)", "Estudiar gramática.", "Módulos con desbloqueo progresivo · reglas · ejemplos · ejercicios."),
        ("P-12", "Pronunciación (PronunciationScreen)", "Escuchar textos, palabras y ejemplos.", "Nivel · reproducir y detener · aviso y reintento si falta la voz."),
        ("P-13", "Privacidad y datos (PrivacyScreen)", "Informar del uso de los datos.", "Qué se guarda, para qué, dónde y hasta cuándo · compromisos · derechos del usuario."),
        ("P-14", "Tutor (AiTutorScreen)", "Resolver dudas y practicar.", "Chat por niveles · sugerencias · ejercicios generados y corregidos."),
    ]
    wf_map = {
        "P-01": "WF-01_StartScreen", "P-02": "WF-02_RegisterScreen", "P-03": "WF-03_LoginScreen", "P-04": "WF-04_HomeScreen",
        "P-05": "WF-05_ActivitiesScreen", "P-06": "WF-06_ProgressScreen", "P-07": "WF-07_ProfileScreen", "P-08": "WF-08_LessonScreen",
        "P-09": "WF-09_SessionSummary", "P-10": "WF-10_ReadingScreen", "P-11": "WF-11_TheoryScreen", "P-12": "WF-12_PronunciationScreen",
    }
    wf_cells = []
    for code_, name, *_ in screens:
        if code_ in wf_map:
            src = img(wf_dir / f"{wf_map[code_]}.png", 330)
        else:
            continue
        wf_cells.append(f'<figure><img src="{src}"><figcaption>WF · {code_} {esc(name.split(" (")[0])}</figcaption></figure>')
    new_wf = (
        f'<figure class="svg">{D.wf_privacidad()}<figcaption>WF · P-13 Privacidad y datos</figcaption></figure>'
        f'<figure class="svg">{D.wf_tutor()}<figcaption>WF · P-14 Tutor</figcaption></figure>'
        f'<figure class="svg">{D.wf_recuperar()}<figcaption>WF · P-03 Recuperar contraseña (modal)</figcaption></figure>'
    )
    tokens = [
        ("black / text", "#000000", "Texto principal, pestaña activa, tarjetas de objetivo"), ("red", "#DD0000", "Acciones destructivas, errores, racha"),
        ("redText", "#B00000", "Texto de error (contraste AA sobre fondos claros)"), ("gold", "#FFCE00", "Botón principal, selección, progreso"),
        ("goldSoft", "#FFF6CC", "Fondo de opción elegida y avisos"), ("background", "#F4F4F5", "Fondo de pantalla"), ("surface", "#FFFFFF", "Tarjetas"),
        ("muted", "#52525B", "Texto secundario"), ("border", "#E4E4E7", "Bordes"), ("success", "#166534", "Acierto, meta cumplida"), ("successSoft", "#DCFCE7", "Fondo de acierto"),
        ("redSoft", "#FEE2E2", "Fondo de error"),
    ]
    sw = "".join(f'<tr><td><span class="sw" style="background:{c}"></span>{n}</td><td class="mono">{c}</td><td>{u}</td></tr>' for n, c, u in tokens)
    out = (
        h1("3. Diseño de la aplicación móvil (UX/UI)")
        + p("Consolida los elementos de diseño de las entregas anteriores y los actualiza según la aplicación implementada. Los wireframes WF-01 a WF-12 son los de la primera entrega; los de las pantallas incorporadas después (P-13, P-14 y el modal de recuperación) se dibujaron siguiendo el mismo criterio de baja fidelidad.")
        + h2("3.1. Inventario de pantallas")
        + table(["Código", "Nombre de la pantalla", "Propósito", "Funcionalidades"], screens, ["8%", "23%", "22%", "47%"], "Inventario de pantallas de la aplicación")
        + h2("3.2. Wireframes")
        + p("Cada wireframe muestra la jerarquía de contenido, la ubicación de las acciones principales y la navegación de la pantalla. Los elementos y acciones de cada una se describen en el inventario (3.1) y se ven en funcionamiento en 3.3.")
        + '<div class="gal" style="--cols:4">' + "".join(wf_cells) + "</div>"
        + '<div class="gal" style="--cols:3">' + new_wf + "</div>"
        + h2("3.3. Mockups")
        + p("Mockups finales: capturas de la versión implementada, ejecutada contra la API real (emulación de un teléfono de 390 × 844 puntos en el navegador).")
        + gallery([
            ("inicio-bienvenida", "P-01 Inicio / bienvenida"), ("registro-datos-validos", "P-02 Registro · paso 1, datos válidos"), ("login", "P-03 Inicio de sesión"),
            ("inicio-principal", "P-04 Inicio"), ("actividades-catalogo", "P-05 Actividades"), ("leccion-multiple-choice", "P-08 Lección · opción múltiple"),
        ], 3, 440)
        + gallery([
            ("leccion-resumen-sesion", "P-09 Resumen de sesión"), ("lecturas", "P-10 Lecturas"), ("teoria", "P-11 Teoría"),
            ("pronunciacion", "P-12 Pronunciación"), ("privacidad", "P-13 Privacidad y datos"), ("tutor-conversacion", "P-14 Tutor"),
        ], 3, 440, 2.0)
        + gallery([("progreso", "P-06 Progreso"), ("perfil", "P-07 Perfil"), ("perfil-mascota-con-accesorio", "P-07 Perfil · mascota")], 3, 440, 2.0)
        + h3("Colores, tipografía, espaciado e iconografía")
        + p("El diseño toma los colores de la bandera alemana (negro, rojo y oro) sobre fondos neutros claros. Todos los valores viven en <code>theme.js</code> y una prueba automática impide usar colores fuera del tema y verifica el contraste.")
        + f'<table><thead><tr><th>Token</th><th>Valor</th><th>Uso</th></tr></thead><tbody>{sw}</tbody></table>'
        + table(["Elemento", "Valores"], [
            ("Tipografía", "Fuente del sistema (Roboto en Android, San Francisco en iOS), que respeta el tamaño de letra del usuario. Escala: 12 (pie) · 14 (pequeño) · 16 (cuerpo) · 20 (subtítulo) · 28 (título) · 36 (display). Pesos 400–800."),
            ("Espaciado y radios", "Espaciado 4 · 8 · 12 · 16 · 24 · 32. Radios 8 · 12 · 16 · 24 y píldora (999)."),
            ("Botones", "Primario: relleno oro, texto negro, esquinas redondeadas, 44 puntos de alto mínimo; secundario: borde; destructivo: relleno rojo. Estados: normal, pulsado, deshabilitado y cargando."),
            ("Formularios", "Campos con etiqueta visible, ayuda bajo el campo, borde que cambia al enfocar, mostrar/ocultar contraseña y mensaje de error asociado."),
            ("Iconografía", "Ionicons (@expo/vector-icons) con nombre accesible; el estado nunca se comunica solo con el color (texto e icono acompañan)."),
            ("Distribución", "Una columna con tarjetas, desplazamiento vertical, barra de pestañas inferior y modales centrados para confirmar."),
        ], ["20%", "80%"], "Elementos del sistema de diseño")
        + h3("Mensajes de confirmación y de error")
        + gallery([
            ("registro-validacion-datos-invalidos", "Error de validación en el registro"), ("leccion-respuesta-incorrecta", "Respuesta incorrecta"), ("leccion-respuesta-correcta", "Respuesta correcta"),
            ("perfil-confirmar-reinicio", "Confirmación de acción destructiva"), ("perfil-eliminar-cuenta-contrasena-incorrecta", "Error al confirmar con contraseña"), ("error-sin-conexion", "Aviso de falta de conexión"),
        ], 3, 440, 2.0)
        + h2("3.4. Diseño UX/UI implementado")
        + ul([
            "<b>Una acción principal por pantalla.</b> Inicio destaca una sola práctica recomendada y deja lo demás en «Más formas de aprender», para reducir la carga de decisión.",
            "<b>El usuario decide su tiempo.</b> El selector «¿Cuánto tiempo tienes ahora?» adapta la recomendación sin tocar la meta diaria.",
            "<b>Tono sin culpa.</b> Los mensajes celebran lo hecho y nunca penalizan una pausa; la racha no se «pierde» a ojos del osito, que solo descansa.",
            "<b>Retroalimentación inmediata y explicada.</b> Acierto o error con explicación, pista opcional y reintento, sin bloquear el avance.",
            "<b>Progreso visible.</b> Barra de objetivo, racha, XP, insignias, retos y tendencia dan señales cercanas y concretas.",
            "<b>Control sobre los datos.</b> Cada ajuste muestra su estado de guardado y su error junto al propio control; la privacidad se explica antes de crear la cuenta.",
            "<b>Accesibilidad por diseño.</b> Objetivos táctiles de 44 puntos, contraste AA, nombres accesibles, reducción de movimiento y texto que escala hasta el 200 % sin recortes.",
            "<b>Errores con salida.</b> Cada fallo de red o de servidor explica qué pasó y ofrece reintentar o seguir con lo guardado.",
        ])
        + h2("3.5. Diagrama de navegación")
        + svgfig(D.navegacion(), "Diagrama de navegación de la aplicación")
    )
    return out


def s4():
    return (
        h1("4. Arquitectura y diseño técnico de la solución")
        + h2("4.1. Arquitectura general del sistema")
        + p("La aplicación React Native se comunica únicamente con la API REST de Ktor mediante HTTPS y JSON; la API es la única que accede a la base de datos. La autenticación usa JWT. El catálogo de contenido se carga desde archivos JSON versionados y la voz alemana proviene del propio dispositivo, por lo que no hay servicios externos de terceros salvo Firebase como proveedor de base de datos.")
        + svgfig(D.arquitectura_general(), "Arquitectura general de Sprache")
        + h2("4.2. Arquitectura del frontend")
        + ul([
            "<b>Organización de pantallas:</b> una pantalla por archivo en <code>screens/</code>; las pantallas componen componentes y delegan la lógica a servicios y al contexto.",
            "<b>Componentes reutilizables:</b> 52 componentes en <code>components/</code> agrupados por dominio (<code>common, home, activities, learning, profile, progress, navigation</code>), por ejemplo <code>AppButton</code>, <code>ExerciseRenderer</code> o <code>MascotAvatar</code>.",
            "<b>Navegación:</b> React Navigation 7. Un <i>Native Stack</i> condicional (invitado / autenticado) contiene las pantallas apiladas; las cuatro pestañas principales son un <i>Bottom Tab Navigator</i>.",
            "<b>Manejo de estado:</b> <code>AppContext</code> guarda el usuario y expone las operaciones (completar actividad, editar perfil, mascota…); <code>MotionPreferencesContext</code> guarda la preferencia de movimiento. No se usa una librería externa de estado.",
            "<b>Servicios:</b> módulos de lógica pura sin React (<code>achievementService, homeService, exerciseTypes…</code>) y adaptadores de plataforma (<code>authService, apiService</code>). Las capas solo dependen de las inferiores y una prueba lo verifica.",
            "<b>Información local:</b> el token de sesión va a <i>SecureStore</i> (Keychain/Keystore) en móvil y a <i>AsyncStorage</i> en web; además se guarda una copia del usuario para mostrarla sin conexión y el borrador de la lección en curso. Todo se borra al cerrar sesión.",
        ])
        + h2("4.3. Arquitectura del backend")
        + ul([
            "<b>Configuración del servidor:</b> <code>Application.kt</code> instala ContentNegotiation (JSON), CORS, CallLogging, StatusPages y un plugin de cabeceras de seguridad; lee la configuración de propiedades, variables de entorno o <code>.env</code>.",
            "<b>Rutas:</b> <code>Routes.kt</code> define los endpoints agrupados por área (<code>/auth, /lessons, /progress, /achievements, /placement, /mascot, /ai</code>) y valida la entrada.",
            "<b>Lógica de negocio:</b> <code>UserAccountService</code> (cuentas), <code>Gamification</code> (XP, rachas, retos, mascota), <code>AnswerEvaluation</code> (corrección), <code>UserState</code> (estadísticas y migración del documento) y <code>AiService</code> (tutor).",
            "<b>Modelos de datos:</b> el usuario es un documento JSON versionado (<code>schemaVersion</code>) con perfil y progreso; <code>UserRecord</code> lo envuelve con el hash de la contraseña y la versión de bloqueo.",
            "<b>Repositorios:</b> la interfaz <code>UserRepository</code> aísla la persistencia; <code>FirestoreUserRepository</code> y <code>UserDatabase</code> (H2/JDBC) la implementan y se elige al arrancar.",
            "<b>Serialización JSON:</b> kotlinx.serialization con <code>ignoreUnknownKeys</code> y sin nulos explícitos.",
            "<b>Errores y respuestas:</b> <code>ApiException</code> lleva el estado HTTP y un código; <code>StatusPages</code> lo convierte en <code>{\"error\":\"…\",\"message\":\"…\"}</code> y oculta los errores internos tras un mensaje genérico.",
        ])
        + h2("4.4. Diagramas técnicos")
        + svgfig(D.componentes(), "Diagrama de componentes")
        + svgfig(D.despliegue(), "Diagrama de despliegue e infraestructura")
        + svgfig(D.modelo_datos(), "Modelo de datos (Firestore y H2)")
        + h3("Diagramas de secuencia")
        + svgfig(D.seq_registro(), "Secuencia de registro de una cuenta")
        + svgfig(D.seq_leccion(), "Secuencia de finalización de una lección")
        + svgfig(D.seq_borrado(), "Secuencia de eliminación de la cuenta")
    )


def _tree(path, comments=None, depth=1, prefix="", skip=()):
    comments = comments or {}
    path = Path(path)
    items = sorted([x for x in path.iterdir() if x.name not in skip and not x.name.startswith(".")], key=lambda x: (x.is_file(), x.name.lower()))
    lines = []
    for i, item in enumerate(items):
        last = i == len(items) - 1
        branch = "└── " if last else "├── "
        note = comments.get(item.name, "")
        if item.is_dir():
            n = sum(1 for _ in item.rglob("*") if _.is_file())
            lines.append(f"{prefix}{branch}{item.name}/" + (f"  # {note}" if note else f"  # {n} archivos"))
            if depth > 1:
                lines += _tree(item, comments, depth - 1, prefix + ("    " if last else "│   "), skip)
        else:
            lines.append(f"{prefix}{branch}{item.name}" + (f"  # {note}" if note else ""))
    return lines


def s5():
    app = ROOT / "Sprache"
    skip = {"node_modules", "dist", "test-results", "playwright-report", "docs", "imagenes", "assets", "package-lock.json", "LICENSE", "Informe_Frontend_Sprache_APA.docx", "AGENTS.md", "CLAUDE.md"}
    tree = "\n".join(["Sprache/"] + _tree(app, {
        "App.js": "raíz: proveedores y navegación", "index.js": "punto de entrada (registerRootComponent)", "theme.js": "tokens de diseño",
        "screens": "13 pantallas", "components": "52 componentes por dominio", "context": "AppContext, MotionPreferencesContext",
        "services": "lógica de negocio y cliente HTTP", "data": "contenido local y política de privacidad", "tests": "93 pruebas unitarias (node:test)",
        "e2e": "E2E web con la demo local + accesibilidad", "e2e-remote": "E2E de la app contra la API real", "app.json": "configuración de Expo y permisos",
        "package.json": "dependencias y scripts", "DESIGN_SYSTEM.md": "guía del sistema de diseño", ".env.example": "dirección de la API",
        "playwright.config.mjs": "E2E con la demo local", "playwright.remote.config.mjs": "E2E contra la API (arranca backend y app)",
    }, 1, skip=skip))
    sub = "\n".join(
        ["screens/  (una por pantalla)"] + _tree(app / "screens", {}, 1)
        + ["", "components/  (por dominio)"] + _tree(app / "components", {}, 1)
        + ["", "services/"] + _tree(app / "services", {}, 1)
    )
    api = [
        ("start", "npm start / npm run web / android / ios", "Arranca Expo en el entorno elegido."),
        ("test", "npm test", "93 pruebas unitarias, de paridad con el backend, arquitectura, privacidad y rendimiento."),
        ("check", "npm run check", "Pruebas + cobertura mínima + validación del catálogo."),
        ("test:e2e", "npm run test:e2e", "E2E web (demo local) y auditoría de accesibilidad."),
        ("test:e2e:remote", "npm run test:e2e:remote", "E2E de la app contra la API real."),
    ]
    out = (
        h1("5. Implementación del frontend – React Native")
        + h2("5.1. Tecnologías utilizadas")
        + table(["Tecnología / Herramienta", "Versión", "Utilización"], [
            ("React Native", "0.88.0", "Desarrollo de la aplicación móvil"), ("React", "19.3.0", "Componentes e interfaz declarativa"),
            ("JavaScript (ES2023, módulos)", "Node 24", "Lenguaje de programación (el proyecto no usa TypeScript)"), ("Expo SDK", "58 (expo ^58.0.19)", "Entorno de desarrollo, compilación y módulos nativos"),
            ("React Navigation (native, native-stack, bottom-tabs)", "7.3 / 7.18 / 7.18", "Navegación entre pantallas y pestañas"), ("react-native-web", "0.21.4", "Ejecución en navegador (pruebas y evidencias)"),
            ("expo-secure-store", "~58.0.2", "Token de sesión en Keychain/Keystore"), ("@react-native-async-storage/async-storage", "2.2.0", "Copia local de datos y almacenamiento en web"),
            ("expo-speech", "~58.0.3", "Síntesis de voz alemana"), ("expo-haptics", "~58.0.7", "Respuesta háptica"), ("expo-crypto", "~58.0.7", "Funciones criptográficas de la demo local"),
            ("@expo/vector-icons", "^15.0.2", "Iconos Ionicons"), ("react-native-safe-area-context / screens", "~5.10.1 / ~4.30.0", "Áreas seguras y pantallas nativas"),
            ("Playwright", "^1.65.0", "Pruebas E2E y capturas de las evidencias"), ("node:test", "Node 24", "Pruebas unitarias sin dependencias adicionales"),
        ], ["38%", "20%", "42%"], "Tecnologías y librerías del frontend")
        + h2("5.2. Estructura de carpetas")
        + p("Árbol de directorios de la aplicación (se omiten dependencias, compilaciones y recursos gráficos):")
        + code(tree, "Sprache/")
        + code(sub, "Detalle de las carpetas principales")
        + table(["Carpeta", "Función"], [
            ("screens/", "Pantallas. Cada archivo es una ruta de navegación."), ("components/", "Piezas de interfaz reutilizables agrupadas por dominio."),
            ("context/", "Estado global: sesión y operaciones del usuario; preferencia de movimiento."), ("services/", "Reglas de negocio puras y adaptadores de plataforma (HTTP, almacenamiento, voz)."),
            ("data/", "Contenido local de la demo y la política de privacidad (fuente de la pantalla de privacidad)."), ("tests/ · e2e/ · e2e-remote/", "Pruebas unitarias, E2E con la demo y E2E contra la API."),
        ], ["26%", "74%"], "Función de las carpetas principales")
        + h2("5.3. Implementación de pantallas")
        + table(["Código", "Pantalla", "Funcionalidad implementada", "Estado"], [
            ("P-01", "StartScreen", "Bienvenida, accesos a registro y login, aviso y reintento si no se pudo recuperar la sesión.", badge("Implementado")),
            ("P-02", "RegisterScreen", "Formulario de 4 pasos con validación progresiva; la evaluación inicial se corrige en el servidor.", badge("Implementado")),
            ("P-03", "LoginScreen", "Inicio de sesión contra la API, errores del servidor, recuperación de contraseña en modal.", badge("Implementado")),
            ("P-04", "HomeScreen", "Mascota con estado de ánimo, meta, selector de tiempo, práctica según contexto, aviso sin conexión.", badge("Implementado")),
            ("P-05", "ActivitiesScreen", "Catálogo desde la API con filtros, contadores, completadas y secciones plegables.", badge("Implementado")),
            ("P-06", "ProgressScreen", "XP, retos, insignias, actividad semanal, tendencia y ruta.", badge("Implementado")),
            ("P-07", "ProfileScreen", "Perfil, mascota, ajustes con estado de guardado, exportar, privacidad, eliminar cuenta.", badge("Implementado")),
            ("P-08", "LessonScreen", "Seis formatos de ejercicio con un registro de tipos, borrador sincronizado y finalización idempotente.", badge("Implementado")),
            ("P-09", "SessionSummary", "Resultado, XP y celebraciones al terminar una lección.", badge("Implementado")),
            ("P-10", "ReadingScreen", "Lecturas por nivel con audio y comprensión.", badge("Implementado")),
            ("P-11", "TheoryScreen", "Módulos de teoría con desbloqueo.", badge("Implementado")),
            ("P-12", "PronunciationScreen", "Audio con la voz del dispositivo; aviso y reintento si falta.", badge("Parcial")),
            ("P-13", "PrivacyScreen", "Inventario de datos generado desde <code>data/privacy.js</code>.", badge("Implementado")),
            ("P-14", "AiTutorScreen", "Chat y ejercicios generados por el servidor, sin modelo de lenguaje.", badge("Parcial")),
        ], ["8%", "20%", "60%", "12%"], "Estado de implementación de cada pantalla")
        + h2("5.4. Navegación")
        + p("<code>App.js</code> decide el grupo de pantallas según haya usuario: sin sesión se registran <code>Start, Register, Login</code> y <code>Privacidad</code>; con sesión, <code>MainApp</code> (las cuatro pestañas) y las pantallas apiladas <code>Lesson, Lecturas, Teoría, Pronunciación, Privacidad</code> y <code>AiTutor</code>. Cambiar de grupo (iniciar o cerrar sesión) reinicia la pila, y un <code>401</code> del servidor cierra la sesión y vuelve a Start. Las animaciones de transición se desactivan con la preferencia de movimiento reducido.")
        + p("Los recorridos principales se demuestran con pruebas E2E que crean una cuenta, recorren las cuatro pestañas, abren lecciones, cierran y reabren la app, y cierran sesión (ver 10.2), y con las capturas de 12.")
        + gallery([("inicio-principal", "Pestaña Inicio"), ("actividades-catalogo", "Pestaña Actividades"), ("progreso", "Pestaña Progreso"), ("perfil", "Pestaña Perfil")], 4, 380, 2.0)
        + h2("5.5. Formularios y validaciones")
        + table(["Validación", "Dónde", "Ejemplo y mensaje"], [
            ("Campos obligatorios", "App y servidor", "Nombre de al menos 2 caracteres: «Escribe al menos 2 caracteres para tu nombre.» El servidor responde 400 <code>BAD_REQUEST</code> si falta un campo."),
            ("Formato de correo", "App y servidor", "«Revisa el correo: debe tener un formato válido.» · servidor: «El correo no tiene un formato válido.»"),
            ("Contraseña", "App y servidor", "Mínimo 8 caracteres con letras y números (app); mínimo 8 y máximo 72 bytes por el límite de BCrypt (servidor)."),
            ("Evaluación inicial", "App", "«Responde las tres preguntas o elige empezar desde A1.»"),
            ("Meta diaria", "App y servidor", "Entre 1 y 240 minutos: «La meta debe estar entre 1 y 240 minutos.»"),
            ("Datos incorrectos", "Servidor", "Nivel que no sea A1–B2, zona horaria inexistente, preferencia fuera de rango → 400."),
            ("Duplicados", "Servidor", "Correo ya registrado → 409 <code>EMAIL_EXISTS</code>: «Ya existe una cuenta con ese correo.»"),
            ("Credenciales", "Servidor", "401: «Correo o contraseña incorrectos.» (sin decir cuál de los dos falla)."),
            ("Confirmaciones", "App", "Reiniciar progreso, restablecer ajustes y eliminar cuenta piden confirmar en un diálogo; eliminar exige además la contraseña."),
            ("Ejercicios", "App y servidor", "No se puede comprobar una respuesta vacía; el servidor corrige de nuevo y no se fía del resultado enviado por la app."),
        ], ["19%", "14%", "67%"], "Validaciones implementadas")
        + gallery([
            ("registro-validacion-datos-invalidos", "Validación con datos inválidos"), ("registro-datos-validos", "Datos válidos"), ("registro-evaluacion-inicial", "Evaluación inicial"),
            ("registro-motivacion", "Motivación"), ("registro-meta-diaria", "Meta diaria"), ("perfil-nombre-actualizado", "Confirmación tras guardar el nombre"),
        ], 3, 400, 2.0)
        + h2("5.6. Consumo de servicios")
        + p("Toda la comunicación pasa por <code>services/apiService.js</code>, un cliente sobre <code>fetch</code> sin dependencias:")
        + ul([
            "<b>URL base:</b> variable <code>EXPO_PUBLIC_API_URL</code> (por defecto <code>http://localhost:8080/api</code>). <code>apiConfig.js</code> la valida: en producción debe ser <code>https://</code> y la demo local queda prohibida.",
            "<b>Métodos:</b> <code>api.get</code>, <code>api.post</code>, <code>api.put</code> y <code>api.delete</code> (JSON en el cuerpo; <code>Authorization: Bearer</code> con el JWT).",
            "<b>Parámetros y datos:</b> filtros en la cadena de consulta (<code>/activities?level=A1&amp;category=Lectura</code>) y objetos JSON en el cuerpo.",
            "<b>Respuestas:</b> se interpreta el JSON; una respuesta ilegible produce un error controlado, y un error HTTP se convierte en un <code>Error</code> con el <code>status</code> y el mensaje del servidor.",
            "<b>Fallos de conexión:</b> tiempo máximo de 30 s con cancelación; reintento automático de las lecturas (hasta 2 veces) y de las escrituras idempotentes (una vez, con la misma <code>Idempotency-Key</code>); mensajes claros («No pudimos conectar con el servidor…»). El alta y el inicio de sesión no se reintentan solos.",
            "<b>Sesión caducada:</b> un 401 con sesión iniciada dispara el cierre de sesión ordenado.",
            "<b>Presentación:</b> las pantallas muestran estados de carga, vacío y error (por ejemplo, la lista de actividades con «Reintentar»).",
        ])
        + table(["Operación de la app", "Llamada a la API"], [
            ("Registrarse / entrar", "POST /auth/register · POST /auth/login · POST /auth/refresh"),
            ("Evaluar el nivel", "POST /placement/evaluate"), ("Cargar el catálogo y las lecciones", "GET /activities · GET /lessons/by-activity/{id}"),
            ("Guardar el borrador y terminar la lección", "PUT /lessons/draft · POST /lessons/{id}/complete"),
            ("Ver el progreso", "GET /progress · GET /achievements"), ("Editar el perfil", "PUT /auth/profile"),
            ("Equipar un accesorio", "PUT /mascot/accessories"), ("Exportar o eliminar la cuenta", "GET /auth/export · DELETE /auth/account"),
        ], ["38%", "62%"], "Relación entre operaciones de la app y endpoints")
    )
    return out


ENDPOINTS = [
    ("GET", "/api/health", r"^/api/health$", "Estado del servidor y de la base de datos en uso", "No"),
    ("POST", "/api/auth/register", r"^/api/auth/register$", "Registrar una cuenta", "No"),
    ("POST", "/api/auth/login", r"^/api/auth/login$", "Iniciar sesión", "No"),
    ("POST", "/api/auth/forgot-password", r"^/api/auth/forgot-password$", "Pedir un código de recuperación", "No"),
    ("POST", "/api/auth/reset-password", r"^/api/auth/reset-password$", "Restablecer la contraseña con el código", "No"),
    ("GET", "/api/auth/me", r"^/api/auth/me$", "Consultar el usuario autenticado", "Sí"),
    ("POST", "/api/auth/refresh", r"^/api/auth/refresh$", "Renovar el token", "Sí"),
    ("GET", "/api/auth/export", r"^/api/auth/export$", "Exportar los datos de la cuenta", "Sí"),
    ("PUT", "/api/auth/profile", r"^/api/auth/profile$", "Actualizar nombre, meta y preferencias", "Sí"),
    ("DELETE", "/api/auth/account", r"^/api/auth/account$", "Eliminar la cuenta y sus datos", "Sí"),
    ("GET", "/api/activities", r"^/api/activities", "Listar actividades (filtros level, category)", "No"),
    ("GET", "/api/readings", r"^/api/readings", "Listar lecturas por nivel", "No"),
    ("GET", "/api/theory", r"^/api/theory", "Listar módulos de teoría", "No"),
    ("GET", "/api/lessons/{id}", r"^/api/lessons/vocabulary-basics$", "Consultar una lección", "No"),
    ("GET", "/api/lessons/by-activity/{id}", r"^/api/lessons/by-activity/", "Consultar la lección de una actividad", "No"),
    ("GET", "/api/lessons/spaced-review", r"^/api/lessons/spaced-review$", "Repaso espaciado de palabras", "Sí"),
    ("GET", "/api/lessons/failed-words-review", r"^/api/lessons/failed-words-review$", "Repaso de palabras falladas", "Sí"),
    ("PUT", "/api/lessons/draft", r"^/api/lessons/draft$", "Guardar la lección en curso", "Sí"),
    ("DELETE", "/api/lessons/draft", r"^/api/lessons/draft$", "Descartar la lección en curso", "Sí"),
    ("POST", "/api/lessons/{id}/complete", r"^/api/lessons/[^/]+/complete$", "Completar una lección (idempotente)", "Sí"),
    ("GET", "/api/progress", r"^/api/progress$", "Resumen de progreso", "Sí"),
    ("POST", "/api/progress/failed-word", r"^/api/progress/failed-word$", "Registrar una palabra fallada o acertada", "Sí"),
    ("POST", "/api/progress/learning-module", r"^/api/progress/learning-module$", "Registrar avance en lectura, teoría o audio", "Sí"),
    ("POST", "/api/progress/reset", r"^/api/progress/reset$", "Reiniciar el progreso", "Sí"),
    ("GET", "/api/achievements", r"^/api/achievements$", "Insignias, XP y retos semanales", "Sí"),
    ("GET", "/api/placement/questions", r"^/api/placement/questions$", "Preguntas de la evaluación inicial", "No"),
    ("POST", "/api/placement/evaluate", r"^/api/placement/evaluate$", "Evaluar el nivel inicial", "No"),
    ("GET", "/api/mascot", r"^/api/mascot$", "Estado de la mascota y catálogo", "Sí"),
    ("PUT", "/api/mascot/accessories", r"^/api/mascot/accessories$", "Equipar o quitar un accesorio", "Sí"),
    ("POST", "/api/mascot/dismiss-reward", r"^/api/mascot/dismiss-reward$", "Descartar el aviso de recompensa", "Sí"),
    ("POST", "/api/ai/chat", r"^/api/ai/chat$", "Conversar con el tutor", "Sí"),
    ("POST", "/api/ai/generate-exercise", r"^/api/ai/generate-exercise$", "Generar un ejercicio", "Sí"),
]


def tests_for(method, pattern, results):
    ids = [r["id"] for r in results if r["metodo"] == method and re.search(pattern, r["ruta"].split("?")[0])]
    return ", ".join(ids) if ids else "—"


def s6(results):
    kt = ROOT / "backend-to-ktor" / "src" / "main" / "kotlin" / "com" / "sprache"
    comments = {
        "Application.kt": "main, módulo Ktor, CORS, JWT, cabeceras, errores, .env", "Routes.kt": "rutas HTTP y validación de entrada", "UserAccountService.kt": "casos de uso de cuenta",
        "UserState.kt": "documento de usuario, migración y estadísticas", "Gamification.kt": "XP, rachas, insignias, retos, mascota", "AnswerEvaluation.kt": "corrección de respuestas",
        "AiService.kt": "tutor por reglas", "UserRepository.kt": "contrato de persistencia", "FirestoreUserRepository.kt": "persistencia en Firestore", "UserDatabase.kt": "persistencia en H2 (JDBC)",
        "ContentCatalog.kt": "carga del catálogo JSON", "JsonSupport.kt": "utilidades sobre JSON", "MigrateUsers.kt": "copia de cuentas H2 → Firestore",
    }
    tree = "\n".join(
        ["backend-to-ktor/"]
        + ["├── build.gradle.kts  # dependencias, toolchain JDK 21, cobertura (Jacoco)", "├── settings.gradle.kts", "├── gradlew · gradle/wrapper/  # Gradle 9.8.0",
           "├── .env.example  # variables de entorno documentadas", "├── firebase.json · database/  # reglas de Firestore y script SQL",
           "├── api-tests.http  # colección de pruebas de la API (IntelliJ)", "├── data/json/  # catálogo: actividades, lecciones, lecturas, teoría",
           "├── src/main/resources/  # application.conf, logback.xml", "├── src/main/kotlin/com/sprache/"]
        + [f"│   ├── {f.name}  # {comments.get(f.name, '')}" for f in sorted(kt.glob("*.kt"))]
        + ["└── src/test/kotlin/com/sprache/  # 30 pruebas: integración, seguridad, concurrencia, rendimiento"]
    )
    rows = [(f"API-{i:02d}", f"<code>{path}</code>", m, desc, "Pública" if pub == "No" else "JWT", badge("Implementado") + f" · {tests_for(m, pat, results)}") for i, (m, path, pat, desc, pub) in enumerate(ENDPOINTS, 1)]
    sample = {r["titulo"]: r for r in results}

    def sample_block(title, label):
        r = sample[title]
        return term(f"{r['metodo']} {r['ruta']}\n> {r['peticion'] or '(sin cuerpo)'}\n\n< HTTP {r['obtenido']}  ({r['ms']} ms)\n< {r['respuesta']}", label)

    return (
        h1("6. Implementación del backend – Ktor")
        + h2("6.1. Tecnologías utilizadas")
        + table(["Tecnología / Herramienta", "Versión", "Utilización"], [
            ("Kotlin (JVM)", "2.4.20 · toolchain JDK 21", "Lenguaje de programación"), ("Ktor (Netty)", "3.6.1", "Servidor HTTP, enrutamiento, CORS, StatusPages, CallLogging"),
            ("kotlinx.serialization", "(plugin de Kotlin 2.4.20)", "Serialización JSON"), ("Gradle (wrapper)", "9.8.0", "Gestión y construcción; arranca con JDK 17–25"),
            ("Cloud Firestore (google-cloud-firestore)", "3.43.1", "Base de datos documental principal"), ("H2 Database", "2.3.232", "Base de datos SQL local (desarrollo y pruebas)"),
            ("java-jwt (Auth0)", "4.5.0", "Firma y verificación de tokens JWT (HS256)"), ("jBCrypt", "0.4", "Hash de contraseñas (12 rondas)"),
            ("Logback", "1.5.18", "Registro de eventos"), ("kotlin.test + ktor-server-test-host", "3.6.1", "Pruebas de integración HTTP"), ("Jacoco", "(Gradle)", "Cobertura mínima del 80 % en <code>./gradlew check</code>"),
        ], ["38%", "24%", "38%"], "Tecnologías del backend")
        + h2("6.2. Estructura de carpetas")
        + code(tree, "backend-to-ktor/")
        + table(["Elemento", "Función"], [
            ("Application.kt", "Configuración del servidor, JWT (TokenService), CORS, cabeceras de seguridad, manejo de errores y selección del repositorio."),
            ("Routes.kt", "Rutas y controladores: reciben, validan y responden."), ("UserAccountService · Gamification · AnswerEvaluation · UserState", "Servicios y reglas de negocio."),
            ("UserRepository · FirestoreUserRepository · UserDatabase", "Repositorios y conexión a la base de datos."), ("JsonSupport.kt", "Utilidades sobre JSON (lectura segura de campos)."),
            ("src/main/resources", "<code>application.conf</code> (puerto y módulo) y <code>logback.xml</code>."), ("database/", "Script SQL de H2 y reglas de seguridad de Firestore."),
        ], ["34%", "66%"], "Función de los principales elementos")
        + h2("6.3. Servicios y endpoints implementados")
        + p(f"La API expone {len(ENDPOINTS)} endpoints REST. La última columna indica las pruebas (ver 10.1 y 10.4) que los ejercitan contra el servidor real.")
        + table(["Código", "Endpoint", "Método", "Descripción", "Acceso", "Estado · pruebas"], rows, ["7%", "26%", "8%", "29%", "8%", "22%"], "Endpoints REST implementados", small=True)
        + h2("6.4. Lógica de negocio")
        + ul([
            "<b>Corrección en el servidor.</b> El servidor recalcula cada respuesta con <code>AnswerEvaluation</code>; no confía en el resultado que envía la app. Las respuestas escritas ignoran mayúsculas, espacios, puntuación final y aceptan <i>ae/oe/ue/ss</i> por <i>ä/ö/ü/ß</i>; ordenar palabras solo ignora espacios sobrantes.",
            "<b>XP.</b> Cada sesión suma 20 + 10 × aciertos + minutos dedicados (máximo 20); 100 XP por nivel.",
            "<b>Racha y metas por día local.</b> Los días se cuentan en la zona horaria del usuario; la racha sigue viva si se practicó hoy o ayer.",
            "<b>Duración verosímil.</b> La app declara la duración, pero el servidor la limita a 2 horas y al tiempo real transcurrido desde que empezó la lección (<code>startedAt</code> lo fija él).",
            "<b>Repetición espaciada.</b> Fallo → repasar en 10 min; acierto con pista → 4 h; aciertos seguidos sin pista → 1, 3, 7, 14 y 30 días.",
            "<b>Retos semanales personalizados.</b> Días y prácticas = semana anterior + 1 (entre 3–5 y 3–7); minutos = 1,5 × la meta diaria (15–90); reto de repaso solo si hay palabras por reforzar.",
            "<b>Mascota.</b> Nueve accesorios se desbloquean por la mejor racha histórica y no se pierden al descansar.",
            "<b>Idempotencia.</b> Completar una lección con la misma <code>Idempotency-Key</code> devuelve la respuesta original sin duplicar sesión ni XP; reutilizar la clave con otro contenido da 409.",
            "<b>Bloqueo optimista.</b> Cada escritura incrementa <code>version</code>; dos dispositivos que escriben a la vez no se pisan (se reintenta sobre el estado más reciente).",
            "<b>Migración del documento.</b> Cada lectura lleva un documento antiguo o dañado a la forma actual (<code>schemaVersion</code>) sin perder datos.",
        ])
        + h3("Ejemplo: qué hace el servidor al completar una lección")
        + ul([
            "Verifica el token y lee el usuario de la base de datos.",
            "Busca la lección, comprueba que haya una respuesta por pregunta y corrige cada una.",
            "Recorta la duración, crea la sesión, actualiza palabras, repasos, XP, racha, retos y accesorios.",
            "Guarda usuario y respuesta en una sola transacción y devuelve <code>session, updatedUser, xpGained, experience, unlockedAchievements</code>.",
        ])
        + h2("6.5. Manejo de solicitudes y respuestas")
        + ul([
            "<b>Recepción:</b> Ktor recibe la solicitud, <code>ContentNegotiation</code> convierte el cuerpo JSON y el servidor valida cada campo (<code>string()</code>, <code>validatePassword()</code>, <code>validateDailyGoal()</code>…).",
            "<b>Procesamiento:</b> las rutas llaman a servicios y repositorios; las reglas viven fuera de las rutas.",
            "<b>Respuestas:</b> siempre JSON. Los errores tienen la forma <code>{\"error\":\"CODIGO\",\"message\":\"Texto para el usuario\"}</code>.",
            "<b>Excepciones:</b> <code>ApiException</code> para errores esperados; cualquier otra excepción se registra y se responde 500 <code>INTERNAL_ERROR</code> sin detalles internos.",
        ])
        + table(["Código HTTP", "Cuándo se devuelve", "Ejemplo"], [
            ("200 OK", "Operación correcta", "Login, consultas, actualizaciones"), ("201 Created", "Recurso creado", "Registro de una cuenta"),
            ("400 Bad Request", "Datos inválidos o JSON mal formado", "<code>BAD_REQUEST</code>, <code>INVALID_TOKEN</code>"), ("401 Unauthorized", "Sin token, token inválido/caducado o credenciales incorrectas", "<code>UNAUTHORIZED</code>"),
            ("403 Forbidden", "Acción no permitida", "<code>ACCESSORY_LOCKED</code>, <code>INVALID_PASSWORD</code>, <code>HTTPS_REQUIRED</code>"), ("404 Not Found", "Recurso inexistente", "<code>NOT_FOUND</code>"),
            ("409 Conflict", "Duplicado o conflicto de versión", "<code>EMAIL_EXISTS</code>, <code>IDEMPOTENCY_KEY_REUSED</code>, <code>CONFLICT</code>"), ("413 Payload Too Large", "Borrador demasiado grande", "<code>DRAFT_TOO_LARGE</code>"),
            ("503 Service Unavailable", "Función desactivada", "<code>RECOVERY_UNAVAILABLE</code> en producción"), ("500 Internal Server Error", "Error inesperado, sin detalles", "<code>INTERNAL_ERROR</code>"),
        ], ["19%", "43%", "38%"], "Códigos de estado HTTP utilizados")
        + h2("6.6. Evidencias del backend")
        + p("Salida real del servidor y de sus pruebas, ejecutados para este documento (API en el puerto 8097 con una base H2 propia de las evidencias).")
        + term(read("servidor-arranque.txt"), "Ejecución del servidor Ktor (arranque)")
        + term(read("servidor-peticiones.txt"), "Registro de las peticiones atendidas (CallLogging)", limit=18)
        + term(read("pruebas-api.txt"), "Pruebas de los endpoints (62 casos contra la API real)")
        + sample_block("Registro válido crea la cuenta y devuelve sesión", "Respuesta del servidor · registro")
        + sample_block("Completar lección: el servidor corrige y calcula el XP", "Respuesta del servidor · finalización de lección")
        + sample_block("Registro con correo repetido", "Respuesta del servidor · error de duplicado")
        + sample_block("Ruta privada sin token", "Respuesta del servidor · acceso no autorizado")
    )
