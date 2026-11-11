/**
 * Inventario de datos personales de Sprache: qué se guarda, para qué, dónde y hasta cuándo.
 * Es la única fuente de la pantalla "Privacidad y datos" y de PRIVACIDAD.md; un test comprueba
 * que ambos lo reflejan y que cada dato que el servidor guarda del usuario está declarado aquí.
 */
export const PRIVACY_UPDATED_AT = '2026-11-10';

export const DATA_INVENTORY = [
  {
    id: 'account',
    title: 'Cuenta',
    fields: ['name', 'email', 'id', 'createdAt', 'avatar'],
    what: 'Tu nombre, tu correo y la fecha en que creaste la cuenta.',
    purpose: 'Identificarte, iniciar sesión y mostrar tu nombre en la app.',
    stored: 'Servidor de Sprache y copia en este dispositivo mientras tengas la sesión abierta.',
    retention: 'Hasta que elimines la cuenta.',
  },
  {
    id: 'password',
    title: 'Contraseña',
    fields: ['passwordHash'],
    what: 'Solo un resumen cifrado irreversible (BCrypt); la contraseña en sí nunca se guarda ni se muestra.',
    purpose: 'Comprobar que eres tú al iniciar sesión o al eliminar la cuenta.',
    stored: 'Servidor de Sprache. Nunca en el dispositivo.',
    retention: 'Hasta que elimines la cuenta.',
  },
  {
    id: 'profile',
    title: 'Perfil de aprendizaje',
    fields: ['level', 'placementAssessment', 'motivation', 'dailyGoal', 'dailyGoalMinutes', 'timezone', 'preferences'],
    what: 'Nivel, resultado de la evaluación inicial, motivación, meta diaria, zona horaria y ajustes de la app.',
    purpose: 'Adaptar la ruta, las recomendaciones y contar tus días de práctica en tu hora local.',
    stored: 'Servidor de Sprache y copia en este dispositivo.',
    retention: 'Hasta que elimines la cuenta. Puedes cambiarlos en Perfil cuando quieras.',
  },
  {
    id: 'progress',
    title: 'Progreso',
    fields: [
      'sessions', 'wordProgress', 'failedWords', 'learningProgress', 'activeLessonProgress', 'learningDayKeys',
      'totalLearningDays', 'longestStreak', 'mascot', 'lastActiveDate',
    ],
    what: 'Prácticas completadas (fecha, duración y aciertos), palabras y sus repasos, lecturas y teoría, lección a medias, días aprendidos y accesorios del osito.',
    purpose: 'Mostrarte tu avance, programar repasos, calcular rachas, XP y retos, y dejarte retomar donde lo dejaste.',
    stored: 'Servidor de Sprache y copia en este dispositivo.',
    retention: 'Hasta que reinicies el progreso (se conservan días aprendidos y accesorios) o elimines la cuenta.',
  },
  {
    id: 'session',
    title: 'Sesión',
    fields: ['token'],
    what: 'Una credencial temporal que mantiene tu sesión abierta.',
    purpose: 'No pedirte la contraseña cada vez que abres la app.',
    stored: 'Solo en este dispositivo: almacén seguro del sistema en Android/iOS; almacenamiento del navegador en web.',
    retention: 'Se borra al cerrar sesión; caduca sola y se renueva en cada uso.',
  },
];

/** Estadísticas que no se recogen: se calculan a partir del progreso. */
export const DERIVED_FIELDS = [
  'studiedSeconds', 'studiedMinutes', 'todaySeconds', 'todayMinutes', 'todayGoalReached', 'totalSessions',
  'totalQuestions', 'correctAnswers', 'accuracy', 'learnedWords', 'goalDaysReached', 'goalDaysTracked',
  'streak', 'streakDays', 'xp', 'xpLevel', 'schemaVersion', 'version',
];

export const PRIVACY_COMMITMENTS = [
  'No pedimos datos que la app no necesite: ni teléfono, ni ubicación, ni contactos, ni micrófono.',
  'No hay publicidad, ni analítica de terceros, ni venta o cesión de datos.',
  'El audio se genera con las voces de tu propio dispositivo; no se graba ni se envía tu voz.',
  'El tutor responde con reglas del propio servidor de Sprache; tus mensajes no se envían a ningún proveedor externo de IA ni se guardan.',
  'La comunicación con el servidor va cifrada (HTTPS) en la versión publicada.',
];

export const USER_RIGHTS = [
  { action: 'Ver y cambiar tus datos', where: 'Perfil → nombre, meta diaria y ajustes.' },
  { action: 'Llevarte una copia', where: 'Perfil → Descargar mis datos.' },
  { action: 'Borrar tu progreso', where: 'Perfil → Reiniciar progreso.' },
  { action: 'Cerrar sesión', where: 'Perfil → Cerrar sesión. Quita tus datos de este dispositivo; siguen en el servidor.' },
  { action: 'Eliminar la cuenta', where: 'Perfil → Eliminar cuenta. Borra todo de forma definitiva e inmediata, en el servidor y en el dispositivo.' },
];
