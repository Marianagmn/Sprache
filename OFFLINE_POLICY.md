# Dónde viven los datos — Sprache

## Modo normal: base de datos del servidor

La app habla con la API Ktor (`EXPO_PUBLIC_API_URL`, por defecto `http://localhost:8080/api`) y esta guarda cuentas y progreso en la base de datos configurada en el servidor (`SPRACHE_DATABASE_PROVIDER`: `firestore` o `h2`). **El servidor es la única fuente de verdad.**

| Dato | Dónde se guarda | Al cerrar sesión | Al eliminar la cuenta |
|---|---|---|---|
| Cuenta, perfil, ajustes, sesiones, XP, racha, mascota, repasos | Servidor | Se conserva | Se borra definitivamente |
| Token de sesión | SecureStore (móvil) / almacenamiento del navegador (web) | Se borra | Se borra |
| Última copia del usuario | Caché del dispositivo | Se borra | Se borra |
| Lección a medias (borrador) | Solo caché del dispositivo | Se borra | Se borra |

- **Sin conexión:** al abrir la app se muestra la última copia guardada con un aviso y un botón para reintentar. Practicar y guardar requiere conexión; no hay cola de escrituras pendientes.
- **Varios dispositivos:** cada escritura lee el estado actual del servidor, lo modifica y lo guarda con control de versión, así que los cambios hechos desde otro dispositivo no se pisan. No existe fusión de cambios hechos sin conexión, porque sin conexión no se escribe.
- **Reintentos:** completar una lección es idempotente (`Idempotency-Key`); repetir la petición no duplica la sesión ni el XP. Las lecturas se reintentan solas; las demás escrituras las reintenta el usuario.
- **Reiniciar progreso** borra sesiones, XP, palabras y avance de lecturas/teoría; conserva perfil, ajustes, días aprendidos y accesorios.
- **Producción:** la app rechaza una API que no sea `https://`.

## Modo demo: solo en el dispositivo

Con `EXPO_PUBLIC_DATA_MODE=local` la app no usa la API y guarda todo en AsyncStorage. Sirve para pruebas automáticas y demostraciones; no hay copia en el servidor ni paso de datos entre un modo y otro.
