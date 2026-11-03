/**
 * Validación de esquemas para respuestas de la API
 * Esta validación garantiza que las respuestas remotas tengan la estructura esperada
 * antes de actualizar el estado del contexto.
 */

export function validateUserSchema(data) {
  if (!data || typeof data !== 'object') {
    throw new Error('Respuesta de usuario inválida: no es un objeto');
  }

  const requiredFields = ['email', 'name', 'level', 'dailyGoal'];
  for (const field of requiredFields) {
    if (!(field in data)) {
      throw new Error(`Respuesta de usuario inválida: falta campo requerido "${field}"`);
    }
  }

  if (typeof data.email !== 'string' || !data.email.includes('@')) {
    throw new Error('Respuesta de usuario inválida: email no válido');
  }

  if (typeof data.name !== 'string' || data.name.trim().length === 0) {
    throw new Error('Respuesta de usuario inválida: nombre no válido');
  }

  if (typeof data.dailyGoal !== 'number' || data.dailyGoal < 1 || data.dailyGoal > 240) {
    throw new Error('Respuesta de usuario inválida: meta diaria no válida');
  }

  // Validar arrays opcionales
  if (data.sessions !== undefined && !Array.isArray(data.sessions)) {
    throw new Error('Respuesta de usuario inválida: sessions debe ser un array');
  }

  if (data.wordProgress !== undefined && typeof data.wordProgress !== 'object') {
    throw new Error('Respuesta de usuario inválida: wordProgress debe ser un objeto');
  }

  if (data.failedWords !== undefined && typeof data.failedWords !== 'object') {
    throw new Error('Respuesta de usuario inválida: failedWords debe ser un objeto');
  }

  return data;
}

export function validateSessionSchema(data) {
  if (!data || typeof data !== 'object') {
    throw new Error('Respuesta de sesión inválida: no es un objeto');
  }

  const requiredFields = ['activityId', 'completedAt', 'durationSeconds', 'correctAnswers', 'totalQuestions'];
  for (const field of requiredFields) {
    if (!(field in data)) {
      throw new Error(`Respuesta de sesión inválida: falta campo requerido "${field}"`);
    }
  }

  if (typeof data.activityId !== 'string' || data.activityId.trim().length === 0) {
    throw new Error('Respuesta de sesión inválida: activityId no válido');
  }

  if (typeof data.durationSeconds !== 'number' || data.durationSeconds < 0) {
    throw new Error('Respuesta de sesión inválida: durationSeconds no válido');
  }

  if (typeof data.correctAnswers !== 'number' || data.correctAnswers < 0) {
    throw new Error('Respuesta de sesión inválida: correctAnswers no válido');
  }

  if (typeof data.totalQuestions !== 'number' || data.totalQuestions < 0) {
    throw new Error('Respuesta de sesión inválida: totalQuestions no válido');
  }

  return data;
}

export function validateLessonCompletionResponse(data) {
  if (!data || typeof data !== 'object') {
    throw new Error('Respuesta de completado de lección inválida: no es un objeto');
  }

  if (!('session' in data)) {
    throw new Error('Respuesta de completado de lección inválida: falta campo "session"');
  }

  if (!('updatedUser' in data)) {
    throw new Error('Respuesta de completado de lección inválida: falta campo "updatedUser"');
  }

  // Validar session
  validateSessionSchema(data.session);

  // Validar updatedUser
  validateUserSchema(data.updatedUser);

  if (typeof data.xpGained !== 'number' || data.xpGained < 0) {
    throw new Error('Respuesta de completado de lección inválida: xpGained no válido');
  }

  if (data.unlockedAchievements !== undefined && !Array.isArray(data.unlockedAchievements)) {
    throw new Error('Respuesta de completado de lección inválida: unlockedAchievements debe ser un array');
  }

  return data;
}

export function validateFailedWordsResponse(data) {
  if (!data || typeof data !== 'object') {
    throw new Error('Respuesta de palabras fallidas inválida: no es un objeto');
  }

  if (!('failedWords' in data)) {
    throw new Error('Respuesta de palabras fallidas inválida: falta campo "failedWords"');
  }

  if (typeof data.failedWords !== 'object') {
    throw new Error('Respuesta de palabras fallidas inválida: failedWords debe ser un objeto');
  }

  return data;
}

export function validateMascotResponse(data) {
  if (!data || typeof data !== 'object') {
    throw new Error('Respuesta de mascota inválida: no es un objeto');
  }

  if (!('mascot' in data)) {
    throw new Error('Respuesta de mascota inválida: falta campo "mascot"');
  }

  if (typeof data.mascot !== 'object') {
    throw new Error('Respuesta de mascota inválida: mascot debe ser un objeto');
  }

  return data;
}

export function validateProfileUpdateResponse(data) {
  if (!data || typeof data !== 'object') {
    throw new Error('Respuesta de actualización de perfil inválida: no es un objeto');
  }

  if (!('user' in data)) {
    throw new Error('Respuesta de actualización de perfil inválida: falta campo "user"');
  }

  validateUserSchema(data.user);

  return data;
}
