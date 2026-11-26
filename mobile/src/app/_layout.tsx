import { DarkTheme, DefaultTheme, Stack, ThemeProvider } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { useEffect } from 'react';
import { useColorScheme } from 'react-native';
import { ParentAuthProvider } from '@/contexts/parent-auth';
import { StudentAuthProvider } from '@/contexts/student-auth';
import { TeacherAuthProvider } from '@/contexts/teacher-auth';

void SplashScreen.preventAutoHideAsync();

export default function TabLayout() {
  const colorScheme = useColorScheme();

  useEffect(() => {
    void SplashScreen.hideAsync();
  }, []);

  return (
    <ThemeProvider value={colorScheme === 'dark' ? DarkTheme : DefaultTheme}>
      <TeacherAuthProvider>
        <ParentAuthProvider>
          <StudentAuthProvider>
            <Stack screenOptions={{ headerShown: false }} />
          </StudentAuthProvider>
        </ParentAuthProvider>
      </TeacherAuthProvider>
    </ThemeProvider>
  );
}
