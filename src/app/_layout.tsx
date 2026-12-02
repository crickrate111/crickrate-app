import {
  Inter_400Regular,
  Inter_500Medium,
  Inter_600SemiBold,
  Inter_700Bold,
  Inter_800ExtraBold,
} from '@expo-google-fonts/inter';
import { Merriweather_800ExtraBold } from '@expo-google-fonts/merriweather';
import { QueryClientProvider } from '@tanstack/react-query';
import { useFonts } from 'expo-font';
import { DarkTheme, DefaultTheme, Stack, ThemeProvider } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { SQLiteProvider } from 'expo-sqlite';
import { StatusBar } from 'expo-status-bar';
import { useEffect } from 'react';
import { useColorScheme } from 'react-native';

import { AuthProvider } from '@/features/auth/auth-provider';
import { DATABASE_NAME, migrate } from '@/features/scoring/db';
import { queryClient } from '@/lib/query-client';
import { brandBar, fonts, palette } from '@/theme';

SplashScreen.preventAutoHideAsync();

export default function RootLayout() {
  const scheme = useColorScheme() === 'dark' ? 'dark' : 'light';
  const [fontsLoaded, fontError] = useFonts({
    Inter_400Regular,
    Inter_500Medium,
    Inter_600SemiBold,
    Inter_700Bold,
    Inter_800ExtraBold,
    Merriweather_800ExtraBold,
  });
  const ready = fontsLoaded || !!fontError; // On a font error, fall back to system fonts rather than hang.

  useEffect(() => {
    if (ready) SplashScreen.hideAsync();
  }, [ready]);

  if (!ready) return null;

  const c = palette[scheme];
  const base = scheme === 'dark' ? DarkTheme : DefaultTheme;
  const navTheme = {
    ...base,
    colors: { ...base.colors, primary: c.primary, background: c.background, card: c.surface, text: c.text, border: c.border },
  };

  return (
    <QueryClientProvider client={queryClient}>
      <SQLiteProvider databaseName={DATABASE_NAME} onInit={migrate}>
      <AuthProvider>
        <ThemeProvider value={navTheme}>
          {/* Headers are always the dark brand bar, so status bar icons are always light. */}
          <StatusBar style="light" />
          <Stack
            screenOptions={{
              headerStyle: { backgroundColor: brandBar },
              headerTintColor: '#ffffff',
              headerTitleStyle: { fontFamily: fonts.heading },
              headerShadowVisible: false,
            }}>
            <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
            <Stack.Screen name="sign-in" options={{ title: 'Sign in' }} />
            <Stack.Screen name="complete-profile" options={{ title: 'Your profile' }} />
            <Stack.Screen name="match/new" options={{ title: 'New match' }} />
            <Stack.Screen name="match/[id]/index" options={{ title: 'Match' }} />
            <Stack.Screen name="match/[id]/scorecard" options={{ title: 'Scorecard' }} />
            <Stack.Screen name="teams/index" options={{ title: 'My teams' }} />
            <Stack.Screen name="teams/[id]" options={{ title: 'Team' }} />
            <Stack.Screen name="players/[id]" options={{ title: 'Player' }} />
            <Stack.Screen name="grounds/[id]" options={{ title: 'Ground' }} />
            <Stack.Screen name="tournaments/index" options={{ title: 'Tournaments' }} />
            <Stack.Screen name="tournaments/new" options={{ title: 'New tournament' }} />
            <Stack.Screen name="tournaments/[id]" options={{ title: 'Tournament' }} />
            <Stack.Screen name="pro/[id]" options={{ title: 'Match' }} />
            <Stack.Screen name="venues/index" options={{ title: 'Book a ground' }} />
            <Stack.Screen name="venues/[id]" options={{ title: 'Venue' }} />
            <Stack.Screen name="bookings/index" options={{ title: 'My bookings' }} />
            <Stack.Screen name="bookings/[id]" options={{ title: 'Booking' }} />
            <Stack.Screen name="complaints/index" options={{ title: 'Help & complaints' }} />
            <Stack.Screen name="complaints/new" options={{ title: 'Raise a complaint' }} />
            <Stack.Screen name="complaints/[id]" options={{ title: 'Complaint' }} />
            <Stack.Screen name="live/[code]" options={{ title: 'Live score' }} />
          </Stack>
        </ThemeProvider>
      </AuthProvider>
      </SQLiteProvider>
    </QueryClientProvider>
  );
}
