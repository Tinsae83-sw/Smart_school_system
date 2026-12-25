import { Pressable, StyleSheet, View } from 'react-native';

import {
  Badge,
  BarChartCard,
  Card,
  EmptyState,
  Icon,
  ProgressBar,
  RatioChartCard,
  StatCard,
  TText,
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
  { id: 'learning', title: 'Learning', icon: sectionIcons.learning },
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
  const gradedGrades = recentGrades.filter((g) => g.score !== null && g.score !== undefined);

  return (
    <View>
      {/* Website-matched welcome hero card */}
      <Card style={styles.heroCard}>
        <TText style={[styles.heroTitle, { color: colors.text }]}>
          {`${greeting()}, ${firstName}!`}
        </TText>
        <TText style={[styles.heroSubtitle, { color: colors.muted }]}>
          Here&apos;s what&apos;s happening with your studies today.
        </TText>
        {className ? (
          <View style={[styles.classPill, { backgroundColor: colors.primarySoft, borderColor: colors.primaryBorder }]}>
            <TText style={{ color: colors.primary, fontSize: 11.5, fontWeight: '700' }}>
              {`${studentName} · ${className}`}
            </TText>
          </View>
        ) : null}
      </Card>

      {/* Website-matched summary cards */}
      <View style={styles.statsGrid}>
        <StatCard
          label="Upcoming"
          value={upcomingAssignments.length}
          icon={commonIcons.file}
          tint="primary"
        />
        <StatCard
          label="Graded"
          value={gradedGrades.length}
          icon={commonIcons.chart}
          tint="primary"
        />
        <StatCard
          label="Attendance"
          value={`${attendancePercent}%`}
          icon={commonIcons.calendar}
          tint="primary"
        />
        <StatCard
          label="Alerts"
          value={unreadCount}
          icon={commonIcons.bell}
          tint="primary"
        />
      </View>

      {/* Website-matched charts: Recent Grades Bar Chart + Attendance Ratio */}
      <BarChartCard
        title="Recent Grades"
        subtitle="Recently graded submissions"
        data={gradedGrades.slice(0, 6).map((g) => ({
          label: String(g.subject || g.assignment_title || 'Subject').slice(0, 10),
          value: Number(g.score) || 0,
        }))}
        emptyMessage="No graded submissions yet."
      />

      <RatioChartCard
        title="Attendance Summary"
        subtitle={`Overall Attendance: ${attendancePercent}%`}
        segments={[
          { label: 'Present', value: present },
          { label: 'Absent', value: absent, color: '#F4B942' },
        ]}
        emptyMessage="No attendance records yet."
      />

      <View style={styles.twoCol}>
        <Card style={styles.halfCard}>
          <View style={[styles.cardHeaderRow, { borderBottomColor: colors.primaryBorder }]}>
            <Icon ios="clock" android="schedule" size={17} color={colors.primary} />
            <TText style={[styles.cardTitle, { color: colors.text }]}>Upcoming Deadlines</TText>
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
                <Badge tone="primary">{index + 1}</Badge>
                <View style={{ flex: 1, minWidth: 0 }}>
                  <TText style={{ color: colors.text, fontSize: 13, fontWeight: '700' }} numberOfLines={1}>
                    {assignment.title ?? '—'}
                  </TText>
                  <TText style={{ color: colors.muted, fontSize: 11.5, marginTop: 2 }} numberOfLines={1}>
                    {assignment.subject || 'Subject'}
                  </TText>
                </View>
                <View style={{ alignItems: 'flex-end' }}>
                  <TText style={{ color: colors.primary, fontSize: 12, fontWeight: '700' }}>
                    {formatDisplayDate(assignment.due_date)}
                  </TText>
                  {assignment.max_score != null ? (
                    <TText style={{ color: colors.faint, fontSize: 10.5, marginTop: 2 }}>
                      {assignment.max_score} pts
                    </TText>
                  ) : null}
                </View>
              </View>
            ))
          )}
        </Card>

        <Card style={styles.halfCard}>
          <View style={[styles.cardHeaderRow, { borderBottomColor: colors.primaryBorder }]}>
            <Icon ios="chart.line.uptrend.xyaxis" android="trending_up" size={17} color={colors.primary} />
            <TText style={[styles.cardTitle, { color: colors.text }]}>Recent Grades</TText>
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
                  <TText style={{ color: colors.text, fontSize: 13, fontWeight: '700' }} numberOfLines={1}>
                    {grade.assignment_title || grade.subject || 'Assignment'}
                  </TText>
                  <TText style={{ color: colors.muted, fontSize: 11.5, marginTop: 2 }} numberOfLines={1}>
                    {grade.subject || ''}
                  </TText>
                </View>
                <Badge tone={grade.grade ? 'primary' : 'neutral'}>
                  {grade.grade || (grade.score != null ? `${grade.score} pts` : 'Pending')}
                </Badge>
              </View>
            ))
          )}
        </Card>
      </View>

      <View style={styles.twoCol}>
        <Card>
          <View style={[styles.cardHeaderRow, { borderBottomColor: colors.primaryBorder }]}>
            <Icon ios="bell" android="notifications" size={17} color={colors.primary} />
            <TText style={[styles.cardTitle, { color: colors.text }]}>Announcements</TText>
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
                style={[styles.announcement, { backgroundColor: colors.surfaceAlt, borderColor: colors.primaryBorder }]}>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                  <TText style={{ flex: 1, color: colors.text, fontSize: 13, fontWeight: '700' }}>
                    {announcement.title ?? '—'}
                  </TText>
                  {(announcement.is_urgent || announcement.kind === 'URGENT_ALERT') ? (
                    <Badge tone="danger">{announcement.kind === 'URGENT_ALERT' ? 'Alert' : 'Urgent'}</Badge>
                  ) : null}
                </View>
                <TText style={{ color: colors.muted, fontSize: 12, lineHeight: 17, marginTop: 4 }} numberOfLines={3}>
                  {announcement.body ?? ''}
                </TText>
                {announcement.created_at ? (
                  <TText style={{ color: colors.faint, fontSize: 10.5, marginTop: 6 }}>
                    {formatDisplayDate(announcement.created_at)}
                  </TText>
                ) : null}
              </View>
            ))
          )}
        </Card>

        <Card>
          <View style={[styles.cardHeaderRow, { borderBottomColor: colors.primaryBorder }]}>
            <Icon ios="calendar" android="calendar_month" size={17} color={colors.primary} />
            <TText style={[styles.cardTitle, { color: colors.text }]}>Attendance Summary</TText>
          </View>
          <View style={styles.attendanceTop}>
            <TText style={{ color: colors.muted, fontSize: 13, fontWeight: '600' }}>Overall Attendance</TText>
            <TText style={{ color: colors.text, fontSize: 22, fontWeight: '800' }}>{attendancePercent}%</TText>
          </View>
          <ProgressBar value={Math.max(attendancePercent, 5)} color={colors.primary} height={10} />
          <View style={styles.attendanceGrid}>
            <View style={[styles.attendanceStat, { backgroundColor: colors.surface, borderColor: colors.primaryBorder }]}>
              <Icon ios="checkmark.circle.fill" android="check_circle" size={18} color={colors.primary} />
              <TText style={{ color: colors.primary, fontSize: 10, fontWeight: '800', marginTop: 4, letterSpacing: 0.4 }}>
                PRESENT
              </TText>
              <TText style={{ color: colors.text, fontSize: 18, fontWeight: '800', marginTop: 2 }}>{present}</TText>
            </View>
            <View style={[styles.attendanceStat, { backgroundColor: colors.dangerSoft, borderColor: colors.dangerBorder }]}>
              <Icon ios="xmark.circle.fill" android="cancel" size={18} color={colors.danger} />
              <TText style={{ color: colors.danger, fontSize: 10, fontWeight: '800', marginTop: 4, letterSpacing: 0.4 }}>
                ABSENT
              </TText>
              <TText style={{ color: colors.text, fontSize: 18, fontWeight: '800', marginTop: 2 }}>{absent}</TText>
            </View>
            <View style={[styles.attendanceStat, { backgroundColor: colors.surfaceAlt, borderColor: colors.border }]}>
              <Icon ios="person.2" android="groups" size={18} color={colors.muted} />
              <TText style={{ color: colors.muted, fontSize: 10, fontWeight: '800', marginTop: 4, letterSpacing: 0.4 }}>
                TOTAL
              </TText>
              <TText style={{ color: colors.text, fontSize: 18, fontWeight: '800', marginTop: 2 }}>{totalDays}</TText>
            </View>
          </View>
        </Card>
      </View>

      <Card>
        <View style={[styles.cardHeaderRow, { borderBottomColor: colors.primaryBorder }]}>
          <Icon ios="graduationcap" android="school" size={17} color={colors.primary} />
          <TText style={[styles.cardTitle, { color: colors.text }]}>Quick Actions</TText>
        </View>
        <View style={styles.quickGrid}>
          {quickActions.map((action) => (
            <Pressable
              key={action.id}
              accessibilityRole="button"
              onPress={() => ctx.navigate(action.id)}
              style={({ pressed }) => [
                styles.quickAction,
                { backgroundColor: colors.surface, borderColor: colors.primaryBorder, opacity: pressed ? 0.78 : 1 },
              ]}>
              <View style={[styles.actionIconWrap, { backgroundColor: colors.primary }]}>
                <Icon {...action.icon} size={20} color="#FFFFFF" />
              </View>
              <TText style={{ color: colors.mode === 'dark' ? colors.primary : colors.primaryDeep, fontSize: 12, fontWeight: '600', textAlign: 'center' }}>
                {action.title}
              </TText>
            </Pressable>
          ))}
        </View>
      </Card>
    </View>
  );
}

const styles = StyleSheet.create({
  heroCard: {
    marginBottom: 14,
    paddingVertical: 20,
    paddingHorizontal: 20,
  },
  heroTitle: {
    fontSize: 22,
    fontWeight: '800',
    letterSpacing: -0.3,
  },
  heroSubtitle: {
    fontSize: 13.5,
    marginTop: 4,
    lineHeight: 19,
  },
  classPill: {
    alignSelf: 'flex-start',
    marginTop: 12,
    borderRadius: 999,
    borderWidth: 1,
    paddingHorizontal: 12,
    paddingVertical: 4,
  },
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
    paddingBottom: 10,
    marginBottom: 12,
    borderBottomWidth: 1,
  },
  cardTitle: {
    fontSize: 15.5,
    fontWeight: '700',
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
    width: 40,
    height: 40,
    borderRadius: 11,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
