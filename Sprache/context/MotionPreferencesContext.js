import React, { createContext, useContext, useEffect, useState } from 'react';
import { AccessibilityInfo } from 'react-native';

const MotionPreferencesContext = createContext(true);

/**
 * El movimiento se reduce si lo pide el sistema operativo o si el usuario lo activa en su
 * perfil (`userPreference`). Hasta conocer la preferencia del sistema se asume reducido.
 */
export function MotionPreferencesProvider({ children, userPreference = false }) {
  const [systemReduceMotion, setSystemReduceMotion] = useState(true);

  useEffect(() => {
    let isMounted = true;
    let preferenceChanged = false;

    const subscription = AccessibilityInfo.addEventListener('reduceMotionChanged', (enabled) => {
      preferenceChanged = true;
      setSystemReduceMotion(enabled);
    });

    AccessibilityInfo.isReduceMotionEnabled()
      .then((enabled) => {
        if (isMounted && !preferenceChanged) {
          setSystemReduceMotion(enabled);
        }
      })
      .catch((error) => {
        if (isMounted) {
          console.error('No se pudo consultar la preferencia de movimiento reducido.', error);
        }
      });

    return () => {
      isMounted = false;
      subscription.remove();
    };
  }, []);

  return (
    <MotionPreferencesContext.Provider value={systemReduceMotion || Boolean(userPreference)}>
      {children}
    </MotionPreferencesContext.Provider>
  );
}

export function useReduceMotion() {
  return useContext(MotionPreferencesContext);
}
