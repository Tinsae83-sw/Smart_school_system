import { useEffect } from 'react';
import { useRouter } from 'expo-router';

export default function ParentIndexScreen() {
  const router = useRouter();

  useEffect(() => {
    router.replace({ pathname: '/parent/[section]', params: { section: 'dashboard' } });
  }, [router]);

  return null;
}
