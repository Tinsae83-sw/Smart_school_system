import { Pressable, StyleSheet, Text, View } from 'react-native';

import {
  Badge,
  BarChartCard,
  Card,
  EmptyState,
  Icon,
  RatioChartCard,
  SectionHeader,
  StatCard,
} from '@/components/student/ui';

import type { SectionProps } from '../context';
import { commonIcons, sectionIcons } from '../icons';
import { useParentT } from '../i18n';
import { asArray, childName, formatDisplayDate, type Row } from '../shared';
import { useStudentTheme } from '../ui';

function alertTone(type: unknown): 'danger' | 'warning' | 'info' {
  if (type === 'ABSENCE') return 'danger';
  if (type === 'LOW_GRADE') return 'warning';
  return 'info';
}

function alertLabel(type: unknown, t: ReturnType<typeof useParentT>) {
  if (type === 'ABSENCE') return t.dashboard.absence;
  if (type === 'LOW_GRADE') return t.dashboard.lowGrade;
  return t.dashboard.deadline;
}

export function DashboardSection({ ctx }: SectionProps) {
  const { colors } = useStudentTheme();
  const t = useParentT();
  const d = t.dashboard;
  const quickActions = [
    { id: 'grades', title: d.viewGrades, icon: sectionIcons.grades },
    { id: 'attendance', title: d.attendance, icon: sectionIcons.attendance },
    { id: 'assignments', title: t.nav?.assignments || 'Assignments', icon: sectionIcons.assignments },
    { id: 'conduct', title: t.nav?.conduct || 'Conduct', icon: sectionIcons.conduct },
    { id: 'messages', title: d.messageTeacher, icon: sectionIcons.messages },
    { id: 'conferences', title: 'Conferences', icon: sectionIcons.conferences },
    { id: 'support', title: 'Support', icon: sectionIcons.support },
  ];
  const data: Row = ctx.data ?? {};
  const summary = (data.summary ?? {}) as Row;
  const alerts = asArray<Row>(data.alerts);
  const trend = asArray<Row>(data.performance_trend);
  const announcements = asArray<Row>(data.announcements);
  const notifications = ctx.records;
  const unreadCount = notifications.filter((n) => !n.read && !n.is_read).length;

  const submittedCount = Number(summary.assignments_submitted ?? 0) || 0;
  const totalAssignments = Number(summary.total_assignments ?? 0) || 0;
  const remainingAssignments = Math.max(0, totalAssignments - submittedCount);

  if (!ctx.selectedChild) {
    return (
      <EmptyState
        icon={{ ios: 'person.2', android: 'groups' }}
        title={d.noChildSelected}
        message={d.linkChildDashboard}
      />
    );
  }

  return (
    <View>
      <SectionHeader
        title={d.title}
        subtitle={d.overviewFor.replace('{name}', childName(ctx.selectedChild)) + (ctx.selectedChild.class_name ? ` · ${ctx.selectedChild.class_name}` : '')}
      />

      {/* Website-matched summary KPI cards */}
      <View style={styles.statsGrid}>
        <StatCard
          label={d.avgGrade}
          value={summary.average_grade ?? '—'}
          icon={commonIcons.chart}
          tint="primary"
        />
        <StatCard
          label={d.attendance}
          value={summary.attendance_rate != null ? `${summary.attendance_rate}%` : '—'}
          icon={commonIcons.calendar}
          tint="primary"
        />
        <StatCard
          label={d.submitted}
          value={`${submittedCount}/${totalAssignments}`}
          icon={commonIcons.file}
          tint="primary"
        />
        <StatCard label={d.alerts} value={unreadCount} icon={commonIcons.bell} tint="primary" />
      </View>

      {alerts.length > 0 ? (
        <Card style={{ marginBottom: 14 }}>
          <Text style={[styles.cardTitle, { color: colors.text }]}>{d.recentAlerts}</Text>
          {alerts.map((alert, index) => {
            const tone = alertTone(alert.type);
            const palette =
              tone === 'danger'
                ? { bg: colors.dangerSoft, border: colors.dangerBorder }
                : tone === 'warning'
                  ? { bg: colors.warningSoft, border: colors.warningBorder }
                  : { bg: colors.infoSoft, border: colors.infoBorder };
            return (
              <View
                key={index}
                style={[
                  styles.alertCard,
                  { backgroundColor: palette.bg, borderColor: palette.border },
                ]}>
                <Badge tone={tone}>{alertLabel(alert.type, t)}</Badge>
                <Text style={{ color: colors.text, fontSize: 13, lineHeight: 18, marginTop: 8 }}>
                  {alert.message ?? '—'}
                </Text>
              </View>
            );
          })}
        </Card>
      ) : null}

      {/* Website-matched charts: Performance Trend + Assignment Progress */}
      <BarChartCard
        title={d.performanceTrend}
        subtitle={`${d.avgGrade}: ${summary.average_grade ?? '—'}`}
        data={trend.map((point) => ({
          label: String(point.month ?? '—'),
          value: Number(point.score) || 0,
        }))}
        emptyMessage={d.noPerformanceData}
      />

      <RatioChartCard
        title={d.submitted}
        subtitle={`${submittedCount}/${totalAssignments}`}
        segments={[
          { label: d.submitted, value: submittedCount },
          { label: d.deadline, value: remainingAssignments, color: '#F4B942' },
        ]}
        emptyMessage={d.noPerformanceData}
      />

      <Card style={{ marginBottom: 14 }}>
        <Text style={[styles.cardTitle, { color: colors.text }]}>{d.recentAnnouncements}</Text>
        {announcements.length === 0 ? (
          <Text style={{ color: colors.muted, fontSize: 13 }}>{d.noAnnouncements}</Text>
        ) : (
          announcements.map((announcement) => (
            <View
              key={announcement.announcement_id ?? announcement.id ?? announcement.title}
              style={[styles.announcement, { backgroundColor: colors.surfaceAlt, borderColor: colors.border }]}>
              <Text style={{ color: colors.text, fontSize: 13.5, fontWeight: '700' }}>
                {announcement.title ?? '—'}
              </Text>
              <Text style={{ color: colors.muted, fontSize: 12.5, lineHeight: 17, marginTop: 4 }}>
                {announcement.body ?? ''}
              </Text>
              {announcement.created_at ? (
                <Text style={{ color: colors.faint, fontSize: 11, marginTop: 6 }}>
                  {formatDisplayDate(announcement.created_at)}
                </Text>
              ) : null}
            </View>
          ))
        )}
      </Card>

      {/* Website-matched Quick Links grid */}
      <Card>
        <Text style={[styles.cardTitle, { color: colors.text }]}>{d.quickActions}</Text>
        <View style={styles.quickGrid}>
          {quickActions.map((action) => (
            <Pressable
              key={action.id}
              accessibilityRole="button"
              onPress={() => ctx.navigate(action.id)}
              style={({ pressed }) => [
                styles.quickTile,
                {
                  backgroundColor: colors.primarySoft,
                  borderColor: colors.primaryBorder,
                  opacity: pressed ? 0.78 : 1,
                },
              ]}>
              <Icon {...action.icon} size={22} color={colors.primary} />
              <Text style={{ color: colors.mode === 'dark' ? colors.primary : colors.primaryDeep, fontSize: 12.5, fontWeight: '600', textAlign: 'center' }}>
                {action.title}
              </Text>
            </Pressable>
          ))}
        </View>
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
    fontWeight: '700',
    marginBottom: 12,
    letterSpacing: -0.2,
  },
  alertCard: {
    borderRadius: 12,
    borderWidth: 1,
    padding: 13,
    marginBottom: 8,
  },
  announcement: {
    borderRadius: 12,
    borderWidth: 1,
    padding: 13,
    marginBottom: 8,
  },
  quickGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 10,
  },
  quickTile: {
    flex: 1,
    minWidth: '30%',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    borderRadius: 12,
    borderWidth: 1,
    paddingVertical: 14,
    paddingHorizontal: 10,
  },
});
