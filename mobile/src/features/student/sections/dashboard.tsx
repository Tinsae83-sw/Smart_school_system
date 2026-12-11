import { Pressable, StyleSheet, Text, View } from 'react-native';

import {
  Badge,
  Card,
  EmptyState,
  Icon,
  ProgressBar,
  SectionHeader,
  StatCard,
} from '@/components/student/ui';
import { useStudentTheme } from '@/components/student/theme';

import type { SectionProps } from '../context';
import { commonIcons, sectionIcons } from '../icons';
import { asArray, formatDisplayDate, type Row } from '../shared';

function greeting() {
  const hour = new Date().getHours();
  if (hour < 12) return 'Good morning';
  if (hour < 18) return 'Good afternoon';
  return 'Good evening';
}

const quickActions = [
  { id: 'lesson-plans', title: 'Lesson Plans', icon: sectionIcons['lesson-plans'] },
  { id: 'assignments', title: 'Assignments', icon: sectionIcons.assignments },
  { id: 'grades', title: 'View Grades', icon: sectionIcons.grades },
  { id: 'exams', title: 'Exams', icon: sectionIcons.exams },
  { id: 'messages', title: 'Messages', icon: sectionIcons.messages },
  { id: 'notes', title: 'Notes & Books', icon: sectionIcons.notes },
];

export function DashboardSection({ ctx }: SectionProps) {
  const { colors } = useStudentTheme();
  const data: Row = ctx.data ?? {};
  const dashboard: Row = (data.dashboard ?? {}) as Row;
  const announcements = asArray<Row>(data.announcements);
  const notifications = ctx.records;

  const studentName = String(ctx.profile?.full_name || ctx.profile?.name || 'Student');
  const firstName = studentName.split(' ')[0];
  const className = ctx.profile?.class_name;

  const upcomingAssignments = asArray<Row>(dashboard.upcoming_assignments);
  const recentGrades = asArray<Row>(dashboard.recent_grades);
  const attendanceSummary = (dashboard.attendance_summary ?? {}) as Row;
  const attendancePercent = Number(attendanceSummary.percentage ?? 0) || 0;
  const present = Number(attendanceSummary.present ?? 0) || 0;
  const totalDays = Number(attendanceSummary.total ?? 0) || 0;
  const absent = Math.max(0, totalDays - present);

  const unreadCount = notifications.filter((n) => !n.read && !n.is_read).length;
  const gradedCount = recentGrades.filter((g) => g.score !== null && g.score !== undefined).length;

  return (
    <View>
      <SectionHeader
        title={`${greeting()}, ${firstName}!`}
        subtitle="Here's what's happening with your studies today."
      />

      <View style={styles.statsGrid}>
        <StatCard
          label="Upcoming Deadlines"
          value={upcomingAssignments.length}
          icon={commonIcons.file}
          tint="warning"
        />
        <StatCard
          label="Recently Graded"
          value={gradedCount}
          icon={commonIcons.chart}
          tint="success"
        />
        <StatCard
          label="Attendance Rate"
          value={`${attendancePercent}%`}
          icon={commonIcons.calendar}
          tint="navy"
        />
        <StatCard
          label="Unread Alerts"
          value={unreadCount}
          icon={commonIcons.bell}
          tint="primary"
        />
      </View>

      <View style={styles.twoCol}>
        <Card style={styles.halfCard}>
          <View style={styles.cardHeaderRow}>
            <Icon ios="clock" android="schedule" size={16} color={colors.warning} />
            <Text style={[styles.cardTitle, { color: colors.text }]}>Upcoming Deadlines</Text>
          </View>
          {upcomingAssignments.length === 0 ? (
            <EmptyState
              icon={{ ios: 'clock', android: 'schedule' }}
              title="No upcoming deadlines"
              message="No assignments due soon."
            />
          ) : (
            upcomingAssignments.slice(0, 5).map((assignment, index) => (
              <View
                key={assignment.assignment_id ?? index}
                style={[styles.listItem, { backgroundColor: colors.surfaceAlt, borderColor: colors.border }]}>
                <Badge tone="warning">{index + 1}</Badge>
                <View style={{ flex: 1, minWidth: 0 }}>
                  <Text style={{ color: colors.text, fontSize: 13, fontWeight: '700' }} numberOfLines={1}>
                    {assignment.title ?? '—'}
                  </Text>
                  <Text style={{ color: colors.muted, fontSize: 11.5, marginTop: 2 }} numberOfLines={1}>
                    {assignment.subject || 'Subject'}
                  </Text>
                </View>
                <View style={{ alignItems: 'flex-end' }}>
                  <Text style={{ color: colors.warning, fontSize: 12, fontWeight: '800' }}>
                    {formatDisplayDate(assignment.due_date)}
                  </Text>
                  {assignment.max_score != null ? (
                    <Text style={{ color: colors.faint, fontSize: 10.5, marginTop: 2 }}>
                      {assignment.max_score} pts
                    </Text>
                  ) : null}
                </View>
              </View>
            ))
          )}
        </Card>

        <Card style={styles.halfCard}>
          <View style={styles.cardHeaderRow}>
            <Icon ios="chart.line.uptrend.xyaxis" android="trending_up" size={16} color={colors.success} />
            <Text style={[styles.cardTitle, { color: colors.text }]}>Recent Grades</Text>
          </View>
          {recentGrades.length === 0 ? (
            <EmptyState
              icon={commonIcons.chart}
              title="No graded submissions yet"
              message="Grades will appear here once teachers post them."
            />
          ) : (
            recentGrades.slice(0, 5).map((grade, index) => (
              <View
                key={grade.submission_id ?? grade.mark_id ?? index}
                style={[styles.listItem, { backgroundColor: colors.surfaceAlt, borderColor: colors.border }]}>
                <View style={{ flex: 1, minWidth: 0 }}>
                  <Text style={{ color: colors.text, fontSize: 13, fontWeight: '700' }} numberOfLines={1}>
                    {grade.assignment_title || grade.subject || 'Assignment'}
                  </Text>
                  <Text style={{ color: colors.muted, fontSize: 11.5, marginTop: 2 }} numberOfLines={1}>
                    {grade.subject || ''}
                  </Text>
                </View>
                <Badge tone={grade.grade ? 'success' : 'neutral'}>
                  {grade.grade || (grade.score != null ? `${grade.score} pts` : 'Pending')}
                </Badge>
              </View>
            ))
          )}
        </Card>
      </View>

      <View style={styles.twoCol}>
        <Card>
          <View style={styles.cardHeaderRow}>
            <Icon ios="bell" android="notifications" size={16} color={colors.info} />
            <Text style={[styles.cardTitle, { color: colors.text }]}>Announcements</Text>
          </View>
          {announcements.length === 0 ? (
            <EmptyState
              icon={commonIcons.bell}
              title="No announcements available"
              message="School announcements will appear here."
            />
          ) : (
            announcements.slice(0, 5).map((announcement, index) => (
              <View
                key={announcement.announcement_id ?? announcement.id ?? index}
                style={[styles.announcement, { backgroundColor: colors.infoSoft, borderColor: colors.infoBorder }]}>
                <Text style={{ color: colors.text, fontSize: 13, fontWeight: '700' }}>
                  {announcement.title ?? '—'}
                </Text>
                <Text style={{ color: colors.muted, fontSize: 12, lineHeight: 17, marginTop: 4 }} numberOfLines={3}>
                  {announcement.body ?? ''}
                </Text>
                {announcement.created_at ? (
                  <Text style={{ color: colors.faint, fontSize: 10.5, marginTop: 6 }}>
                    {formatDisplayDate(announcement.created_at)}
                  </Text>
                ) : null}
              </View>
            ))
          )}
        </Card>

        <Card>
          <View style={styles.cardHeaderRow}>
            <Icon ios="calendar" android="calendar_month" size={16} color={colors.info} />
            <Text style={[styles.cardTitle, { color: colors.text }]}>Attendance Summary</Text>
          </View>
          <View style={styles.attendanceTop}>
            <Text style={{ color: colors.text, fontSize: 13, fontWeight: '600' }}>Overall Attendance</Text>
            <Text style={{ color: colors.text, fontSize: 20, fontWeight: '800' }}>{attendancePercent}%</Text>
          </View>
          <ProgressBar value={Math.max(attendancePercent, 5)} color={colors.primary} height={10} />
          <View style={styles.attendanceGrid}>
            <View style={[styles.attendanceStat, { backgroundColor: colors.successSoft, borderColor: colors.successBorder }]}>
              <Icon ios="checkmark.circle.fill" android="check_circle" size={18} color={colors.success} />
              <Text style={{ color: colors.success, fontSize: 10.5, fontWeight: '800', marginTop: 4, letterSpacing: 0.4 }}>
                PRESENT
              </Text>
              <Text style={{ color: colors.text, fontSize: 18, fontWeight: '800', marginTop: 2 }}>{present}</Text>
            </View>
            <View style={[styles.attendanceStat, { backgroundColor: colors.dangerSoft, borderColor: colors.dangerBorder }]}>
              <Icon ios="xmark.circle.fill" android="cancel" size={18} color={colors.danger} />
              <Text style={{ color: colors.danger, fontSize: 10.5, fontWeight: '800', marginTop: 4, letterSpacing: 0.4 }}>
                ABSENT
              </Text>
              <Text style={{ color: colors.text, fontSize: 18, fontWeight: '800', marginTop: 2 }}>{absent}</Text>
            </View>
            <View style={[styles.attendanceStat, { backgroundColor: colors.infoSoft, borderColor: colors.infoBorder }]}>
              <Icon ios="person.2" android="groups" size={18} color={colors.info} />
              <Text style={{ color: colors.info, fontSize: 10.5, fontWeight: '800', marginTop: 4, letterSpacing: 0.4 }}>
                TOTAL
              </Text>
              <Text style={{ color: colors.text, fontSize: 18, fontWeight: '800', marginTop: 2 }}>{totalDays}</Text>
            </View>
          </View>
        </Card>
      </View>

      <Card>
        <View style={styles.cardHeaderRow}>
          <Icon ios="graduationcap" android="school" size={16} color={colors.gold} />
          <Text style={[styles.cardTitle, { color: colors.text }]}>Quick Actions</Text>
        </View>
        <View style={styles.quickGrid}>
          {quickActions.map((action) => (
            <Pressable
              key={action.id}
              accessibilityRole="button"
              onPress={() => ctx.navigate(action.id)}
              style={({ pressed }) => [
                styles.quickAction,
                { backgroundColor: colors.surfaceAlt, borderColor: colors.border, opacity: pressed ? 0.75 : 1 },
              ]}>
              <View style={[styles.actionIconWrap, { backgroundColor: colors.primarySoft }]}>
                <Icon {...action.icon} size={20} color={colors.primary} />
              </View>
              <Text style={{ color: colors.text, fontSize: 12, fontWeight: '700', textAlign: 'center' }}>
                {action.title}
              </Text>
            </Pressable>
          ))}
        </View>
        {className ? (
          <Text style={{ color: colors.faint, fontSize: 11, marginTop: 10 }}>
            {studentName} · {className}
          </Text>
        ) : null}
      </Card>
    </View>
  );
}

const styles = StyleSheet.create({
  statsGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 10,
    marginBottom: 14,
  },
  twoCol: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 10,
    marginBottom: 14,
  },
  halfCard: {
    flex: 1,
    minWidth: '45%',
  },
  cardHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginBottom: 12,
  },
  cardTitle: {
    fontSize: 15,
    fontWeight: '800',
    letterSpacing: -0.2,
  },
  listItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    borderRadius: 12,
    borderWidth: 1,
    padding: 11,
    marginBottom: 8,
  },
  announcement: {
    borderRadius: 12,
    borderWidth: 1,
    padding: 12,
    marginBottom: 8,
  },
  attendanceTop: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 10,
  },
  attendanceGrid: {
    flexDirection: 'row',
    gap: 8,
    marginTop: 12,
  },
  attendanceStat: {
    flex: 1,
    borderRadius: 12,
    borderWidth: 1,
    alignItems: 'center',
    paddingVertical: 10,
  },
  quickGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 10,
  },
  quickAction: {
    flex: 1,
    minWidth: '28%',
    alignItems: 'center',
    gap: 8,
    borderRadius: 14,
    borderWidth: 1,
    padding: 12,
  },
  actionIconWrap: {
    width: 42,
    height: 42,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
