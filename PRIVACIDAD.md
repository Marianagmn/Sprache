# Privacidad y datos — Sprache

**Actualizado:** 2026-11-10 · La misma información se muestra en la app en *Perfil → Privacidad y datos* y antes de crear la cuenta. La fuente es [`Sprache/data/privacy.js`](Sprache/data/privacy.js); un test comprueba que este documento y la pantalla coinciden con ella.

## Qué guardamos, para qué, dónde y hasta cuándo

| Dato | Qué es | Para qué | Dónde | Hasta cuándo |
|---|---|---|---|---|
| Cuenta | Tu nombre, tu correo y la fecha en que creaste la cuenta. | Identificarte, iniciar sesión y mostrar tu nombre en la app. | Servidor de Sprache y copia en este dispositivo mientras tengas la sesión abierta. | Hasta que elimines la cuenta. |
| Contraseña | Solo un resumen cifrado irreversible (BCrypt); la contraseña en sí nunca se guarda ni se muestra. | Comprobar que eres tú al iniciar sesión o al eliminar la cuenta. | Servidor de Sprache. Nunca en el dispositivo. | Hasta que elimines la cuenta. |
| Perfil de aprendizaje | Nivel, resultado de la evaluación inicial, motivación, meta diaria, zona horaria y ajustes de la app. | Adaptar la ruta, las recomendaciones y contar tus días de práctica en tu hora local. | Servidor de Sprache y copia en este dispositivo. | Hasta que elimines la cuenta. Puedes cambiarlos en Perfil cuando quieras. |
| Progreso | Prácticas completadas (fecha, duración y aciertos), palabras y sus repasos, lecturas y teoría, lección a medias, días aprendidos y accesorios del osito. | Mostrarte tu avance, programar repasos, calcular rachas, XP y retos, y dejarte retomar donde lo dejaste. | Servidor de Sprache y copia en este dispositivo. | Hasta que reinicies el progreso (se conservan días aprendidos y accesorios) o elimines la cuenta. |
| Sesión | Una credencial temporal que mantiene tu sesión abierta. | No pedirte la contraseña cada vez que abres la app. | Solo en este dispositivo: almacén seguro del sistema en Android/iOS; almacenamiento del navegador en web. | Se borra al cerrar sesión; caduca sola y se renueva en cada uso. |

Las estadísticas (tiempo, precisión, racha, XP, nivel de XP) no se recogen aparte: se calculan a partir del progreso.

## Lo que no hacemos

- No pedimos datos que la app no necesite: ni teléfono, ni ubicación, ni contactos, ni micrófono.
- No hay publicidad, ni analítica de terceros, ni venta o cesión de datos.
- El audio se genera con las voces de tu propio dispositivo; no se graba ni se envía tu voz.
- El tutor responde con reglas del propio servidor de Sprache; tus mensajes no se envían a ningún proveedor externo de IA ni se guardan.
- La comunicación con el servidor va cifrada (HTTPS) en la versión publicada.

## Tú decides

- **Ver y cambiar tus datos:** Perfil → nombre, meta diaria y ajustes.
- **Llevarte una copia:** Perfil → Descargar mis datos.
- **Borrar tu progreso:** Perfil → Reiniciar progreso.
- **Cerrar sesión:** Perfil → Cerrar sesión. Quita tus datos de este dispositivo; siguen en el servidor.
- **Eliminar la cuenta:** Perfil → Eliminar cuenta. Borra todo de forma definitiva e inmediata, en el servidor y en el dispositivo.

## Dónde está el servidor

La base de datos es la que configure quien despliegue el backend (`SPRACHE_DATABASE_PROVIDER`): Cloud Firestore (Google Cloud, en la región del proyecto de Firebase) o H2 en el propio servidor. No hay copias de seguridad ni registros con datos personales fuera de esa base: los registros del servidor solo anotan método, ruta y estado de cada petición.

## Pendiente de decidir por el responsable del proyecto

Este documento describe lo que el software hace. No sustituye la revisión legal: falta fijar la jurisdicción aplicable, el responsable del tratamiento y su contacto, y la base legal según esa jurisdicción (RNF-058).
