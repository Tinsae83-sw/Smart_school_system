import { useLocalSearchParams } from 'expo-router';

import { TeacherSectionScreen } from '@/components/teacher/TeacherSectionScreen';

export default function TeacherSectionRoute() {
  const { section: rawSection } = useLocalSearchParams<{ section: string }>();
  const section = Array.isArray(rawSection) ? rawSection[0] : rawSection || 'dashboard';

  return <TeacherSectionScreen section={section} />;
}
