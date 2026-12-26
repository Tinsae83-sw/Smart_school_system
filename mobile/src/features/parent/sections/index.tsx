import type { ParentSectionContext } from '../context';
import { AssignmentsSection } from './assignments';
import { AttendanceSection } from './attendance';
import { ChildAssociationSection } from './child-association';
import { ConductSection } from './conduct';
import { ConferencesSection } from './conferences';
import { DashboardSection } from './dashboard';
import { GradesSection } from './grades';
import { MessagesSection } from './messages';
import { NotificationsSection } from './notifications';
import { ProfileSection } from './profile';
import { SupportSection } from './support';

export function SectionBody({ ctx }: { ctx: ParentSectionContext }) {
  switch (ctx.section) {
    case 'dashboard': return <DashboardSection ctx={ctx} />;
    case 'grades': return <GradesSection ctx={ctx} />;
    case 'attendance': return <AttendanceSection ctx={ctx} />;
    case 'assignments': return <AssignmentsSection ctx={ctx} />;
    case 'conduct': return <ConductSection ctx={ctx} />;
    case 'messages': return <MessagesSection ctx={ctx} />;
    case 'notifications': return <NotificationsSection ctx={ctx} />;
    case 'conferences': return <ConferencesSection ctx={ctx} />;
    case 'support': return <SupportSection ctx={ctx} />;
    case 'profile': return <ProfileSection ctx={ctx} />;
    case 'child-association': return <ChildAssociationSection ctx={ctx} />;
    default: return <DashboardSection ctx={ctx} />;
  }
}
