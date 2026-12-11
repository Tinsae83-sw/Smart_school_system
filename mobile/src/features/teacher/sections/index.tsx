import type { TeacherSectionContext } from '../context';
import { ActivityLogSection } from './activity-log';
import { AssignmentsSection } from './assignments';
import { AttendanceSection } from './attendance';
import { ClassesSection } from './classes';
import { ConductSection } from './conduct';
import { DashboardSection } from './dashboard';
import { ExamsSection } from './exams';
import { GradesSection } from './grades';
import { LessonPlansSection } from './lesson-plans';
import { MaterialsSection } from './materials';
import { MessagesSection } from './messages';
import { NotificationsSection } from './notifications';
import { OnlineClassesSection } from './online-classes';
import { PerformanceSection } from './performance';
import { ReportsSection } from './reports';
import { SettingsSection } from './settings';

export function SectionBody({ ctx }: { ctx: TeacherSectionContext }) {
  switch (ctx.section) {
    case 'dashboard': return <DashboardSection ctx={ctx} />;
    case 'classes': return <ClassesSection ctx={ctx} />;
    case 'lesson-plans': return <LessonPlansSection ctx={ctx} />;
    case 'attendance': return <AttendanceSection ctx={ctx} />;
    case 'assignments': return <AssignmentsSection ctx={ctx} />;
    case 'grades': return <GradesSection ctx={ctx} />;
    case 'performance': return <PerformanceSection ctx={ctx} />;
    case 'conduct': return <ConductSection ctx={ctx} />;
    case 'materials': return <MaterialsSection ctx={ctx} />;
    case 'online-classes': return <OnlineClassesSection ctx={ctx} />;
    case 'reports': return <ReportsSection ctx={ctx} />;
    case 'messages': return <MessagesSection ctx={ctx} />;
    case 'notifications': return <NotificationsSection ctx={ctx} />;
    case 'activity-log': return <ActivityLogSection ctx={ctx} />;
    case 'settings': return <SettingsSection ctx={ctx} />;
    case 'exams': return <ExamsSection ctx={ctx} />;
    default: return <DashboardSection ctx={ctx} />;
  }
}
