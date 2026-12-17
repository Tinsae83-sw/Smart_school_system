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
    { id: 'messages', title: d.messageTeacher, icon: sectionIcons.messages },
  ];
  const data: Row = ctx.data ?? {};
  const summary = (data.summary ?? {}) as Row;
  const alerts = asArray<Row>(data.alerts);
  const trend = asArray<Row>(data.performance_trend);
  const announcements = asArray<Row>(data.announcements);
  const notifications = ctx.records;
  const unreadCount = notifications.filter((n) => !n.read && !n.is_read).length;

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

      <View style={styles.statsGrid}>
        <StatCard
          label={d.avgGrade}
          value={summary.average_grade ?? '—'}
          icon={commonIcons.chart}
          tint="success"
        />
        <StatCard
          label={d.attendance}
          value={summary.attendance_rate != null ? `${summary.attendance_rate}%` : '—'}
          icon={commonIcons.calendar}
          tint="navy"
        />
        <StatCard
          label={d.submitted}
          value={`${summary.assignments_submitted ?? 0}/${summary.total_assignments ?? 0}`}
          icon={commonIcons.file}
          tint="warning"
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
                ? { bg: colors.dangerSoft, border: colors.dangerBorder, fg: colors.danger }
                : tone === 'warning'
                  ? { bg: colors.warningSoft, border: colors.warningBorder, fg: colors.warning }
                  : { bg: colors.infoSoft, border: colors.infoBorder, fg: colors.info };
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

      <Card style={{ marginBottom: 14 }}>
        <Text style={[styles.cardTitle, { color: colors.text }]}>{d.performanceTrend}</Text>
        {trend.length === 0 ? (
          <Text style={{ color: colors.muted, fontSize: 13 }}>{d.noPerformanceData}</Text>
        ) : (
          trend.map((point) => (
            <View key={point.month} style={styles.trendRow}>
              <Text style={[styles.trendMonth, { color: colors.muted }]}>{point.month ?? '—'}</Text>
              <View style={{ flex: 1 }}>
                <ProgressBar value={Number(point.score) || 0} color={colors.success} height={10} />
              </View>
              <Text style={{ color: colors.text, fontSize: 12.5, fontWeight: '700', width: 44, textAlign: 'right' }}>
                {point.score ?? '—'}%
              </Text>
            </View>
          ))
        )}
      </Card>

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

      <Card>
        <Text style={[styles.cardTitle, { color: colors.text }]}>{d.quickActions}</Text>
        {quickActions.map((action) => (
          <Pressable
            key={action.id}
            accessibilityRole="button"
            onPress={() => ctx.navigate(action.id)}
            style={({ pressed }) => [
              styles.actionRow,
              { backgroundColor: colors.surfaceAlt, borderColor: colors.border, opacity: pressed ? 0.75 : 1 },
            ]}>
            <View style={[styles.actionIconWrap, { backgroundColor: colors.primarySoft }]}>
              <Icon {...action.icon} size={18} color={colors.primary} />
            </View>
            <Text style={{ flex: 1, color: colors.text, fontSize: 13.5, fontWeight: '700' }}>
              {action.title}
            </Text>
            <Icon ios="chevron.right" android="chevron_right" size={16} color={colors.faint} />
          </Pressable>
        ))}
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
  alertCard: {
    borderRadius: 14,
    borderWidth: 1,
    padding: 13,
    marginBottom: 8,
  },
  trendRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    marginBottom: 10,
  },
  trendMonth: {
    width: 52,
    fontSize: 12,
    fontWeight: '600',
  },
  announcement: {
    borderRadius: 14,
    borderWidth: 1,
    padding: 13,
    marginBottom: 8,
  },
  actionRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    borderRadius: 14,
    borderWidth: 1,
    padding: 13,
    marginBottom: 8,
  },
  actionIconWrap: {
    width: 40,
    height: 40,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
