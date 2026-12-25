import type { StudentSectionContext } from '../context';
import { AssignmentsSection } from './assignments';
import { AttendanceSection } from './attendance';
import { ConductSection } from './conduct';
import { DashboardSection } from './dashboard';
import { EvaluationsSection } from './evaluations';
import { ExamsSection } from './exams';
import { GradesSection } from './grades';
import { IdCardSection } from './id-card';
import { LearningSection } from './learning';
import { LessonPlansSection } from './lesson-plans';
import { MessagesSection } from './messages';
import { NotesSection } from './notes';
import { NotificationsSection } from './notifications';
import { ProfileSection } from './profile';

export function SectionBody({ ctx }: { ctx: StudentSectionContext }) {
  switch (ctx.section) {
    case 'dashboard': return <DashboardSection ctx={ctx} />;
    case 'assignments': return <AssignmentsSection ctx={ctx} />;
    case 'grades': return <GradesSection ctx={ctx} />;
    case 'exams': return <ExamsSection ctx={ctx} />;
    case 'lesson-plans': return <LessonPlansSection ctx={ctx} />;
    case 'evaluations': return <EvaluationsSection ctx={ctx} />;
    case 'attendance': return <AttendanceSection ctx={ctx} />;
    case 'conduct': return <ConductSection ctx={ctx} />;
    case 'messages': return <MessagesSection ctx={ctx} />;
    case 'notifications': return <NotificationsSection ctx={ctx} />;
    case 'notes': return <NotesSection ctx={ctx} />;
    case 'learning': return <LearningSection ctx={ctx} />;
    case 'id-card': return <IdCardSection ctx={ctx} />;
    case 'profile': return <ProfileSection ctx={ctx} />;
    default: return <DashboardSection ctx={ctx} />;
  }
}
