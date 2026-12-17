import { DarkTheme, DefaultTheme, Stack, ThemeProvider } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { useEffect } from 'react';
import { useColorScheme } from 'react-native';
import { ParentAuthProvider } from '@/contexts/parent-auth';
import { StudentAuthProvider } from '@/contexts/student-auth';
import { TeacherAuthProvider } from '@/contexts/teacher-auth';
import { LanguageProvider } from '@/contexts/language';
import { StudentThemeProvider } from '@/components/student/theme';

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
            <StudentThemeProvider>
              <LanguageProvider>
                <Stack screenOptions={{ headerShown: false }} />
              </LanguageProvider>
            </StudentThemeProvider>
          </StudentAuthProvider>
        </ParentAuthProvider>
      </TeacherAuthProvider>
    </ThemeProvider>
  );
}
