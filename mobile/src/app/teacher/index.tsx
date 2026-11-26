import { useEffect } from 'react';
import { useRouter } from 'expo-router';

export default function TeacherIndexScreen() {
  const router = useRouter();

  useEffect(() => {
    router.replace({ pathname: '/teacher/[section]', params: { section: 'dashboard' } });
  }, [router]);

  return null;
}
