# Dónde viven los datos — Sprache

## Modo normal: base de datos del servidor

La app habla con la API Ktor (`EXPO_PUBLIC_API_URL`, por defecto `http://localhost:8080/api`) y esta guarda cuentas y progreso en la base de datos configurada en el servidor (`SPRACHE_DATABASE_PROVIDER`: `firestore` o `h2`). **El servidor es la única fuente de verdad.**

| Dato | Dónde se guarda | Al cerrar sesión | Al eliminar la cuenta |
|---|---|---|---|
| Cuenta, perfil, ajustes, sesiones, XP, racha, mascota, repasos | Servidor | Se conserva | Se borra definitivamente |
| Token de sesión | SecureStore (móvil) / almacenamiento del navegador (web) | Se borra | Se borra |
| Última copia del usuario | Caché del dispositivo | Se borra | Se borra |
| Lección a medias (borrador) | Servidor y caché del dispositivo | Se conserva en el servidor; se retoma al volver a entrar | Se borra |

- **Sin conexión:** al abrir la app se muestra la última copia guardada con un aviso y un botón para reintentar. Practicar y guardar requiere conexión; no hay cola de escrituras pendientes.
- **Varios dispositivos:** cada escritura lee el estado actual del servidor, lo modifica y lo guarda con control de versión, así que los cambios hechos desde otro dispositivo no se pisan. No existe fusión de cambios hechos sin conexión, porque sin conexión no se escribe.
- **Reintentos:** todas las escrituras son idempotentes (por naturaleza o con `Idempotency-Key`), así que la app las reintenta sola una vez ante un fallo de red sin duplicar sesiones, XP ni contadores. Registro e inicio de sesión no se reintentan solos.
- **Sesión:** el token se renueva en cada arranque. Si el servidor lo rechaza (caducó o la cuenta se eliminó en otro dispositivo), la app borra los datos del dispositivo y vuelve al inicio explicándolo.
- **Fechas y tiempo:** días, rachas y metas se cuentan en la zona horaria del usuario. La duración de una sesión la declara la app, pero el servidor la limita a 2 h y al tiempo real transcurrido desde que empezó la lección.
- **Reiniciar progreso** borra sesiones, XP, palabras y avance de lecturas/teoría; conserva perfil, ajustes, días aprendidos y accesorios.
- **Producción:** la app rechaza una API que no sea `https://`.

## Modo demo: solo en el dispositivo

Con `EXPO_PUBLIC_DATA_MODE=local` la app no usa la API y guarda todo en AsyncStorage. Sirve para pruebas automáticas y demostraciones; no hay copia en el servidor ni paso de datos entre un modo y otro.
