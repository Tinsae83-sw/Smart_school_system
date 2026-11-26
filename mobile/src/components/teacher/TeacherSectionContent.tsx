import type { ComponentType } from 'react';

import type { SectionProps, TeacherSectionContext } from '@/features/teacher/context';

import { Empty, Panel } from './ui';
import { ActivityLogSection } from './sections/ActivityLogSection';
import { AssignmentsSection } from './sections/AssignmentsSection';
import { AttendanceSection } from './sections/AttendanceSection';
import { ClassesSection } from './sections/ClassesSection';
import { ConductSection } from './sections/ConductSection';
import { DashboardSection } from './sections/DashboardSection';
import { ExamsSection } from './sections/ExamsSection';
import { GradesSection } from './sections/GradesSection';
import { LessonPlansSection } from './sections/LessonPlansSection';
import { MaterialsSection } from './sections/MaterialsSection';
import { MessagesSection } from './sections/MessagesSection';
import { NotificationsSection } from './sections/NotificationsSection';
import { OnlineClassesSection } from './sections/OnlineClassesSection';
import { PerformanceSection } from './sections/PerformanceSection';
import { ProfileSection } from './sections/ProfileSection';
import { ReportsSection } from './sections/ReportsSection';
import { SettingsSection } from './sections/SettingsSection';

const sectionComponents: Record<string, ComponentType<SectionProps>> = {
  dashboard: DashboardSection,
  classes: ClassesSection,
  attendance: AttendanceSection,
  assignments: AssignmentsSection,
  grades: GradesSection,
  'lesson-plans': LessonPlansSection,
  conduct: ConductSection,
  materials: MaterialsSection,
  'online-classes': OnlineClassesSection,
  performance: PerformanceSection,
  reports: ReportsSection,
  messages: MessagesSection,
  notifications: NotificationsSection,
  'activity-log': ActivityLogSection,
  exams: ExamsSection,
  settings: SettingsSection,
  profile: ProfileSection,
};

export function TeacherSectionContent({ ctx }: { ctx: TeacherSectionContext }) {
  const Section = sectionComponents[ctx.section];
  if (!Section) {
    return (
      <Panel>
        <Empty text="Choose a teacher portal section from the menu." />
      </Panel>
    );
  }
  return <Section ctx={ctx} />;
}
