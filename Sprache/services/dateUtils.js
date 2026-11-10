/**
 * Los días de práctica (racha, meta diaria, retos semanales) se cuentan en la hora local
 * del dispositivo. El backend usa la misma regla con la zona horaria guardada del usuario.
 */
export function localDateKey(value) {
  const date = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(date.getTime())) return null;
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export function sessionDateKey(session) {
  return localDateKey(session?.completedAt);
}

/** Racha más larga de días consecutivos a partir de claves YYYY-MM-DD. */
export function longestRun(dateKeys) {
  const dates = [...new Set(dateKeys.filter(Boolean))].sort();
  let longest = 0;
  let current = 0;
  let previous = null;
  dates.forEach((key) => {
    const [year, month, day] = key.split('-').map(Number);
    const date = new Date(year, month - 1, day);
    const expected = previous ? new Date(previous.getFullYear(), previous.getMonth(), previous.getDate() + 1) : null;
    current = expected && expected.getTime() === date.getTime() ? current + 1 : 1;
    longest = Math.max(longest, current);
    previous = date;
  });
  return longest;
}

export function getDeviceTimezone() {
  try {
    return Intl.DateTimeFormat().resolvedOptions().timeZone || null;
  } catch {
    return null;
  }
}
