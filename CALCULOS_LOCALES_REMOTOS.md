# Cálculos Locales vs Autoritativos - Arquitectura de Datos

## Principio de Diseño

En modo remoto, el servidor es la **fuente de verdad** para los datos. El frontend puede calcular valores derivados para UI inmediata, pero siempre debe confiar en los valores del servidor para consistencia.

## Cálculos: Locales vs Autoritativos

### Autoritativos (Servidor)
Estos valores deben venir del servidor en modo remoto:

| Cálculo | Fuente Local | Fuente Remota | Comentarios |
|---------|-------------|--------------|-------------|
| XP de sesión | Calculado por frontend | `xpGained` del servidor | Frontend usa valor del servidor en modo remoto |
| Progreso del usuario | Derivado de sesiones locales | `updatedUser` del servidor | Sesiones cacheadas vs sesiones del servidor |
| Rachas (streak) | Calculado con fecha local | `user.streak` del servidor | Zona horaria UTC unificada |
| Palabras fallidas | Guardado en AsyncStorage | `user.failedWords` del servidor | Sincronización en tiempo real durante lección |
| Progreso de palabras | Calculado localmente | `user.wordProgress` del servidor | Algoritmo de repetición espaciada |
| Logros desbloqueados | Calculado desde sesiones | `user.mascot.newlyUnlockedAccessoryIds` | Requisitos pueden cambiar en servidor |
| Metas semanales | Calculado desde sesiones | (no implementado endpoint) | Pendiente si se requiere |

### Derivados Locales (Frontend)
Estos valores pueden calcularse localmente para UI rápida:

| Cálculo | Propósito | Depende de |
|---------|----------|-----------|
| Categorías de nivel | Filtrado UI | Nivel del usuario |
| Progreso por actividad | Resumen visual | Sesiones del usuario |
| Tiempo hoy | Estadísticas del día | `user.sessions` filtrado por fecha |
| Porcentaje de aciertos | Gráficos | `totalQuestions` / `correctAnswers` |
| Recomendación de lección | Home screen | Progreso y preferencias |

## Integración de Endpoints

### Endpoints Actualmente Consumidos

| Endpoint | Usado en | Cálculo |
|----------|----------|---------|
| `POST /auth/register` | RegisterScreen | Creación de usuario |
| `POST /auth/login` | LoginScreen | Autenticación |
| `GET /auth/me` | AppContext (restauración) | Validación de sesión |
| `PUT /auth/profile` | ProfileScreen | Actualización de perfil |
| `GET /activities` | ActivityList | Catálogo de actividades |
| `GET /lessons/by-activity/{id}` | LessonScreen | Obtener lección |
| `POST /lessons/{id}/complete` | LessonScreen | Completar sesión |
| `POST /progress/failed-word` | LessonScreen | Guardar palabra fallida |
| `POST /progress/learning-module` | ReadingScreen, TheoryScreen | Progreso de lectura/teoría |
| `PUT /mascot/accessories` | ProfileScreen | Accesorios de mascota |
| `POST /mascot/dismiss-reward` | AppContext | Descartar recompensa |
| `POST /progress/reset` | ProfileScreen | Reset de progreso |
| `POST /placement/evaluate` | RegisterScreen | Evaluación de nivel |

### Endpoints No Consumidos (derivados localmente)

| Endpoint | Razón | Impacto |
|----------|-------|---------|
| `GET /progress` | ProgressScreen calcula desde sesiones cacheadas | Divergencia si reglas de cálculo cambian en servidor |
| `GET /achievements` | achievementService.js calcula logros localmente | Nuevos logros en servidor no aparecerían |
| `GET /mascot` | Mascota se deriva de usuario completo | Inconsistencia si catálogo de accesorios cambia |

## Riesgos de Cálculos Locales

### Escenario: Cambio de Reglas en Servidor
Si el servidor cambia cómo calcula logros o XP:
- Frontend continuaría mostrando valores antiguos
- Usuario podría ver inconsistencias entre pantallas
- Solución: Usar endpoints del servidor para cálculos críticos

### Escenario: Divergencia de Datos
Si el usuario tiene datos cacheados que no reflejan el estado actual:
- ProgressScreen mostraría estadísticas desactualizadas
- HomeScreen recomendaría lecciones incorrectas
- Solución: Recargar datos del servidor periódicamente o al navegar

## Recomendaciones

### Corto Plazo
1. **Documentar explícitamente** qué cálculos son locales vs autoritativos (este documento)
2. **Usar valores del servidor** en modo remoto para XP, logros y rachas
3. **Añadir etiquetas** en UI para indicar origen de datos (opcional)

### Medio Plazo
1. **Integrar `/progress` endpoint** para obtener estadísticas del servidor
2. **Integrar `/achievements` endpoint** para logros del servidor
3. **Integrar `/mascot` endpoint** para estado completo de mascota
4. **Añadir invalidación de cache** cuando reglas cambian

### Largo Plazo
1. **Implementar WebSockets** para actualizaciones en tiempo real
2. **Añadir versionado de esquemas** para detectar incompatibilidades
3. **Considerar arquitectura server-first** donde UI es vista de datos del servidor

## Estado Actual

El proyecto actualmente:
- ✅ Usa XP del servidor en modo remoto (implementado en H-09)
- ✅ Sincroniza palabras fallidas en tiempo real (implementado en H-06)
- ✅ Usa zona horaria UTC unificada (implementado en H-08)
- ⚠️ Calcula logros localmente (riesgo de divergencia)
- ⚠️ Calcula progreso desde sesiones cacheadas (riesgo de datos desactualizados)
- ⚠️ No consume endpoints de progreso/achievements/mascota

Esta arquitectura es funcional pero tiene limitaciones documentadas.
