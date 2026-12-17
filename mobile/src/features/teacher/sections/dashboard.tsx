import { Pressable, StyleSheet, View } from 'react-native';

import { Card, EmptyState, Icon, SectionHeader, StatCard, TText } from '@/components/student/ui';

import type { SectionProps } from '../context';
import { commonIcons } from '../icons';
import { asArray, formatDisplayDateTime, type Row } from '../shared';
import { useStudentTheme } from '../ui';

const quickActions = [
  {
    id: 'attendance',
    title: 'Take Attendance',
    subtitle: 'Mark student attendance',
    icon: commonIcons.check,
    tint: 'success' as const,
  },
  {
    id: 'assignments',
    title: 'Manage Assignments',
    subtitle: 'Create and grade assignments',
    icon: commonIcons.file,
    tint: 'primary' as const,
  },
  {
    id: 'grades',
    title: 'Enter Grades',
    subtitle: 'Grade student work',
    icon: commonIcons.chart,
    tint: 'warning' as const,
  },
];

function activityIcon(type: unknown) {
  if (type === 'submission') return commonIcons.file;
  if (type === 'attendance') return commonIcons.calendar;
  return commonIcons.pin;
}

export function DashboardSection({ ctx }: SectionProps) {
  const { colors } = useStudentTheme();
  const data: Row = ctx.data ?? {};
  const stats = (data.stats ?? {}) as Row;
  const pendingTasks = (stats.pendingTasks ?? {}) as Row;
  const schedule = asArray<Row>(data.todaySchedule);
  const activity = asArray<Row>(data.recentActivity);

  return (
    <View>
      <SectionHeader title="Dashboard" subtitle="Your teaching overview for today" />

      <View style={styles.statsGrid}>
        <StatCard label="Total Classes" value={stats.totalClasses ?? 0} icon={commonIcons.users} tint="navy" />
        <StatCard label="Total Students" value={stats.totalStudents ?? 0} icon={commonIcons.user} tint="success" />
        <StatCard
          label="Pending Submissions"
          value={pendingTasks.ungradedSubmissions ?? 0}
          icon={commonIcons.file}
          tint="warning"
        />
        <StatCard
          label="Today's Attendance"
          value={`${stats.attendanceRate ?? 0}%`}
          icon={commonIcons.calendar}
          tint="primary"
        />
      </View>

      <Card style={{ marginBottom: 14 }}>
        <TText style={[styles.cardTitle, { color: colors.text }]}>Today’s Schedule</TText>
        {schedule.length === 0 ? (
          <TText style={{ color: colors.muted, fontSize: 13 }}>No classes scheduled for today</TText>
        ) : (
          schedule.map((item, index) => (
            <View
              key={index}
              style={[
                styles.scheduleRow,
                { backgroundColor: colors.surfaceAlt, borderColor: colors.border },
              ]}>
              <View style={{ flex: 1, minWidth: 0 }}>
                <TText numberOfLines={1} style={{ color: colors.text, fontSize: 13.5, fontWeight: '700' }}>
                  {item.subject ?? '—'}
                </TText>
                <TText numberOfLines={1} style={{ color: colors.muted, fontSize: 12, marginTop: 2 }}>
                  Class {item.class ?? '—'}{item.room ? ` · ${item.room}` : ''}
                </TText>
              </View>
              <View style={{ alignItems: 'flex-end' }}>
                <TText style={{ color: colors.text, fontSize: 13.5, fontWeight: '700' }}>{item.time ?? '—'}</TText>
                <TText style={{ color: colors.muted, fontSize: 12, marginTop: 2 }}>
                  Period {item.period ?? '—'}
                </TText>
              </View>
            </View>
          ))
        )}
      </Card>

      <View style={styles.actionsGrid}>
        {quickActions.map((action) => (
          <Pressable
            key={action.id}
            accessibilityRole="button"
            onPress={() => ctx.navigate(action.id)}
            style={({ pressed }) => [
              styles.actionCard,
              { backgroundColor: colors.surface, borderColor: colors.border, opacity: pressed ? 0.75 : 1 },
            ]}>
            <View style={[styles.actionIconWrap, { backgroundColor: colors.primarySoft }]}>
              <Icon {...action.icon} size={20} color={colors.primary} />
            </View>
            <View style={{ flex: 1, minWidth: 0 }}>
              <TText style={{ color: colors.text, fontSize: 13.5, fontWeight: '700' }}>{action.title}</TText>
              <TText style={{ color: colors.muted, fontSize: 11.5, marginTop: 2 }}>{action.subtitle}</TText>
            </View>
            <Icon ios="chevron.right" android="chevron_right" size={15} color={colors.faint} />
          </Pressable>
        ))}
      </View>

      <Card>
        <TText style={[styles.cardTitle, { color: colors.text }]}>Recent Activity</TText>
        {activity.length === 0 ? (
          <EmptyState
            icon={commonIcons.clock}
            title="No recent activity"
            message="Your recent teaching activity will appear here."
          />
        ) : (
          activity.map((item, index) => (
            <View
              key={index}
              style={[
                styles.activityRow,
                index === activity.length - 1 && { borderBottomWidth: 0 },
                { borderBottomColor: colors.border },
              ]}>
              <View style={[styles.activityIconWrap, { backgroundColor: colors.surfaceAlt }]}>
                <Icon {...activityIcon(item.type)} size={15} color={colors.muted} />
              </View>
              <View style={{ flex: 1, minWidth: 0 }}>
                <TText style={{ color: colors.text, fontSize: 12.5, fontWeight: '600' }}>
                  {item.description ?? '—'}
                </TText>
                <TText style={{ color: colors.muted, fontSize: 11, marginTop: 2 }}>
                  {formatDisplayDateTime(item.timestamp)}
                </TText>
              </View>
            </View>
          ))
        )}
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
  cardTitle: {
    fontSize: 16,
    fontWeight: '800',
    marginBottom: 12,
    letterSpacing: -0.2,
  },
  scheduleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
    borderRadius: 14,
    borderWidth: 1,
    padding: 13,
    marginBottom: 8,
  },
  actionsGrid: {
    gap: 10,
    marginBottom: 14,
  },
  actionCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    borderRadius: 16,
    borderWidth: 1,
    padding: 14,
  },
  actionIconWrap: {
    width: 42,
    height: 42,
    borderRadius: 13,
    alignItems: 'center',
    justifyContent: 'center',
  },
  activityRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingVertical: 11,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  activityIconWrap: {
    width: 36,
    height: 36,
    borderRadius: 18,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
