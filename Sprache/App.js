import React from 'react';
import { StyleSheet, View } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { NavigationContainer } from '@react-navigation/native';
import { DefaultTheme } from '@react-navigation/native';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import { StatusBar } from 'expo-status-bar';
import { AppProvider } from './context/AppContext';
import { useApp } from './context/AppContext';
import { MotionPreferencesProvider, useReduceMotion } from './context/MotionPreferencesContext';
import Loading from './components/common/Loading';
import { colors } from './theme';

// Importación de pantallas
import StartScreen from './screens/StartScreen';
import RegisterScreen from './screens/RegisterScreen';
import LoginScreen from './screens/LoginScreen';
import LessonScreen from './screens/LessonScreen';
import MainTabs from './components/navigation/MainTabs';
import ReadingScreen from './screens/ReadingScreen';
import TheoryScreen from './screens/TheoryScreen';
import PronunciationScreen from './screens/PronunciationScreen';
import PrivacyScreen from './screens/PrivacyScreen';
import EmptyState from './components/common/EmptyState';
import { apiConfigurationError } from './services/apiService';
import AiTutorScreen from './screens/AiTutorScreen';

const Stack = createNativeStackNavigator();
const navigationTheme = {
  ...DefaultTheme,
  colors: {
    ...DefaultTheme.colors,
    background: colors.background,
    card: colors.surface,
    text: colors.text,
    border: colors.border,
    primary: colors.gold,
  },
};

function RootNavigation() {
  const { user, isLoading } = useApp();

  return (
    <MotionPreferencesProvider userPreference={user?.preferences?.reduceMotion}>
      <Navigation user={user} isLoading={isLoading} />
    </MotionPreferencesProvider>
  );
}

function Navigation({ user, isLoading }) {
  const reduceMotion = useReduceMotion();

  if (isLoading) {
    return (
      <View style={styles.loading}>
        <StatusBar style="dark" backgroundColor={colors.background} />
        <Loading message="Cargando tu cuenta..." />
      </View>
    );
  }

  return (
    <NavigationContainer theme={navigationTheme}>
      <StatusBar style="dark" backgroundColor={colors.background} />
      <Stack.Navigator
        key={user ? 'authenticated' : 'guest'}
        initialRouteName={user ? 'MainApp' : 'Start'}
        screenOptions={{
          headerShown: false,
          animation: reduceMotion ? 'none' : 'fade',
          animationDuration: 180,
        }}
      >
        {user ? (
          <Stack.Group>
            <Stack.Screen name="MainApp" component={MainTabs} />
            <Stack.Screen name="Lesson" component={LessonScreen} />
            <Stack.Screen name="Lecturas" component={ReadingScreen} />
            <Stack.Screen name="Teoría" component={TheoryScreen} />
            <Stack.Screen name="Pronunciación" component={PronunciationScreen} />
            <Stack.Screen name="Privacidad" component={PrivacyScreen} />
            <Stack.Screen name="AiTutor" component={AiTutorScreen} />
          </Stack.Group>
        ) : (
          <Stack.Group>
            <Stack.Screen name="Start" component={StartScreen} />
            <Stack.Screen name="Register" component={RegisterScreen} />
            <Stack.Screen name="Login" component={LoginScreen} />
            <Stack.Screen name="Privacidad" component={PrivacyScreen} />
          </Stack.Group>
        )}
      </Stack.Navigator>
    </NavigationContainer>
  );
}

export default function App() {
  // Configuración insegura (demo local o API sin HTTPS en una versión publicada): la app no arranca.
  if (apiConfigurationError) {
    return (
      <SafeAreaProvider>
        <View style={styles.loading}>
          <EmptyState title="Sprache no está bien configurada" message={apiConfigurationError} />
        </View>
      </SafeAreaProvider>
    );
  }

  return (
    <SafeAreaProvider>
      <AppProvider>
        <RootNavigation />
      </AppProvider>
    </SafeAreaProvider>
  );
}

const styles = StyleSheet.create({
  loading: { flex: 1, justifyContent: 'center', backgroundColor: colors.background },
});