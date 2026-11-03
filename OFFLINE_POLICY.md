# Política Online/Offline - Sprache

## Alcance Actual

### Modo Local
- **Funcionalidad completa sin red:** Todas las operaciones (registro, login, lecciones, progreso) funcionan completamente offline usando AsyncStorage.
- **Persistencia:** Todos los datos se guardan localmente en el dispositivo.
- **No requiere conexión:** La aplicación no necesita conexión a internet para funcionar.

### Modo Remoto
- **Requiere conexión:** Todas las operaciones dependen de la conexión al servidor backend.
- **Sin cola de escritura:** Las operaciones fallidas si hay error de red no se guardan para sincronización posterior.
- **Error visible:** Cuando la red falla, las pantallas muestran error/estado vacío.
- **JWT seguro:** El token JWT se guarda en SecureStore para mayor seguridad.

## Transición Modos

### Local → Remoto
1. Usuario configura `EXPO_PUBLIC_API_URL`
2. La aplicación comienza a usar el cliente HTTP para todas las operaciones
3. El modo local sigue disponible como fallback si la variable se elimina

### Remoto → Local
1. Usuario elimina `EXPO_PUBLIC_API_URL`
2. La aplicación vuelve a usar servicios locales
3. **Nota:** No hay migración automática de datos remotos a local

## Limitaciones Actuales

### Sin Sincronización Offline
- No hay cola de operaciones pendientes
- No hay reconciliación de conflictos entre estados local y remoto
- Si una operación falla por red, el usuario debe reintentar manualmente
- Los borradores locales (ej. lección en progreso) no se sincronizan al servidor

### Sin Merge de Datos
- El modo local y remoto son "silos" separados
- Cambiar entre modos no migra datos automáticamente
- El usuario puede tener progreso diferente en cada modo

## Recomendaciones para Futura Implementación

Si se requiere sincronización offline:

### 1. Cola de Operaciones Pendientes
```javascript
// Almacenar operaciones con idempotency-key
const pendingOperations = [
  { idempotencyKey: 'uuid', operation: 'completeActivity', payload: {...}, timestamp: ... }
]
```

### 2. Detección de Conectividad
```javascript
// Usar NetInfo para detectar cambios de red
import NetInfo from '@react-native-community/netinfo';
```

### 3. Reconciliación al Reconectar
- Reintentar operaciones pendientes automáticamente
- Manejar conflictos con estrategia "last-write-wins" o merge manual
- Notificar al usuario sobre operaciones fallidas

### 4. Banderas de Origen de Datos
```javascript
// Indicar si el dato viene del servidor o es local
user = { ...user, _source: 'server' | 'local' }
```

## Estado Actual del Proyecto

**Decisión de diseño:** El proyecto actualmente define explícitamente que:
- El modo local es para uso completamente offline sin dependencia de servidor
- El modo remoto requiere conexión continua
- No hay promesa de sincronización offline o continuidad entre modos
- Esta arquitectura está documentada y es consistente con la implementación actual

Esta política es adecuada para:
- Usuario que usa la app solo localmente
- Usuario que usa la app solo con conexión
- Escenarios donde la sincronización offline no es un requisito crítico

No es adecuada para:
- Usuarios que necesitan continuar trabajando offline y sincronizar después
- Escenarios donde la conectividad es intermitente
- Casos de uso donde se requiere continuidad de datos entre modos
