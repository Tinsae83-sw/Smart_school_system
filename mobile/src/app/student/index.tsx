import { useEffect } from 'react';
import { useRouter } from 'expo-router';

export default function StudentIndexScreen() {
  const router = useRouter();

  useEffect(() => {
    router.replace({ pathname: '/student/[section]', params: { section: 'dashboard' } });
  }, [router]);

  return null;
}
