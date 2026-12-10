import { Pressable, StyleSheet, Text, View } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';

import type { SectionProps } from '@/features/teacher/context';
import { asArray, displayValue, formatDateTime, type Row } from '@/features/teacher/shared';

import { teacherStyles as styles } from '../styles';
import { Empty, Panel } from '../ui';

const dash = StyleSheet.create({
  hero: { borderRadius: 22, overflow: 'hidden', borderWidth: 1, borderColor: 'rgba(255,255,255,0.16)', marginBottom: 14 },
  orbTop: { position: 'absolute', top: -50, right: -40, width: 170, height: 170, borderRadius: 85, backgroundColor: 'rgba(255,255,255,0.07)' },
  orbBottom: { position: 'absolute', bottom: -60, left: -40, width: 190, height: 190, borderRadius: 95, backgroundColor: 'rgba(244,185,66,0.08)' },
  heroContent: { padding: 18 },
  heroEyebrow: { color: 'rgba(255,255,255,0.7)', fontSize: 10.5, fontWeight: '800', letterSpacing: 1.3, marginBottom: 6 },
  heroTitle: { color: '#FFFFFF', fontSize: 22, fontWeight: '800', letterSpacing: -0.4 },
  heroSub: { color: 'rgba(255,255,255,0.75)', fontSize: 12.5, marginTop: 4 },
  heroChips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 16 },
  heroChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
    backgroundColor: 'rgba(255,255,255,0.13)',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.18)',
    borderRadius: 14,
    paddingHorizontal: 12,
    paddingVertical: 9,
    minWidth: '46%',
    flexGrow: 1,
  },
  heroChipValue: { color: '#FFFFFF', fontSize: 15, fontWeight: '800' },
  heroChipLabel: { color: 'rgba(255,255,255,0.72)', fontSize: 10.5, fontWeight: '700', letterSpacing: 0.3 },
  sectionLabel: { color: '#16233E', fontSize: 15, fontWeight: '800', marginBottom: 10, marginTop: 4 },
  tileGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  tile: {
    width: '47.5%',
    backgroundColor: '#FFFFFF',
    borderRadius: 16,
    borderWidth: 1,
    borderColor: '#E3E7EE',
    padding: 13,
    shadowColor: '#1B2A4A',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.05,
    shadowRadius: 3,
    elevation: 1,
  },
  tileIconWrap: { width: 38, height: 38, borderRadius: 11, alignItems: 'center', justifyContent: 'center', marginBottom: 10 },
  tileIcon: { fontSize: 16 },
  tileLabel: { color: '#1B2A4A', fontSize: 13, fontWeight: '800' },
  tileSub: { color: '#5B6781', fontSize: 11, marginTop: 2 },
  scheduleCard: { flexDirection: 'row', alignItems: 'center', gap: 12, backgroundColor: '#F7F8FA', borderRadius: 14, borderWidth: 1, borderColor: '#E3E7EE', padding: 12, marginBottom: 10 },
  periodBlock: { width: 52, alignItems: 'center', backgroundColor: '#E6F0F0', borderRadius: 12, paddingVertical: 9 },
  periodNum: { color: '#0F5257', fontSize: 14, fontWeight: '800' },
  periodTime: { color: '#5B6781', fontSize: 9.5, fontWeight: '700', marginTop: 2 },
  activityRow: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 11, borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: '#F0F2F6' },
  activityAvatar: { width: 36, height: 36, borderRadius: 18, backgroundColor: '#E6F0F0', alignItems: 'center', justifyContent: 'center' },
  activityAvatarText: { color: '#0F5257', fontSize: 14, fontWeight: '800' },
});

export function DashboardSection({ ctx }: SectionProps) {
  const stats = ctx.data?.stats || {};
  const recentActivity = asArray<Row>(ctx.data?.recentActivity);
  const schedule = asArray<Row>(ctx.data?.todaySchedule);
  const hour = new Date().getHours();
  const greeting = hour < 12 ? 'Good morning' : hour < 17 ? 'Good afternoon' : 'Good evening';
  const teacherName = String(ctx.profile?.full_name || 'Teacher');
  const pending = stats.pendingTasks?.ungradedSubmissions ?? 0;
  const chips = [
    { label: 'Classes', value: stats.totalClasses ?? 0 },
    { label: 'Students', value: stats.totalStudents ?? 0 },
    { label: 'To grade', value: pending },
    { label: 'Attendance', value: `${stats.attendanceRate ?? 0}%` },
  ];
  const quickActions = [
    { id: 'attendance', title: 'Take Attendance', subtitle: 'Mark student attendance', icon: '✓', backgroundColor: '#E6F0F0', color: '#0F5257' },
    { id: 'assignments', title: 'Assignments', subtitle: 'Create and grade work', icon: '▧', backgroundColor: '#E8ECF5', color: '#1B2A4A' },
    { id: 'grades', title: 'Enter Grades', subtitle: 'Grade student work', icon: '▥', backgroundColor: '#FEF9E8', color: '#926F28' },
    { id: 'lesson-plans', title: 'Lesson Plans', subtitle: 'Plan upcoming lessons', icon: '▣', backgroundColor: '#EAF3EA', color: '#2E6B3E' },
  ];

  return (
    <>
      <LinearGradient colors={['#0A1A2F', '#0F2E44', '#0F5257']} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={dash.hero}>
        <View style={dash.orbTop} />
        <View style={dash.orbBottom} />
        <View style={dash.heroContent}>
          <Text style={dash.heroEyebrow}>{new Date().toLocaleDateString(undefined, { weekday: 'long', month: 'long', day: 'numeric' })}</Text>
          <Text style={dash.heroTitle}>{greeting}, {teacherName.split(' ')[0]}</Text>
          <Text style={dash.heroSub}>Here&apos;s what&apos;s happening in your classes today.</Text>
          <View style={dash.heroChips}>
            {chips.map((chip) => (
              <View key={chip.label} style={dash.heroChip}>
                <Text style={dash.heroChipValue}>{chip.value}</Text>
                <Text style={dash.heroChipLabel}>{chip.label}</Text>
              </View>
            ))}
          </View>
        </View>
      </LinearGradient>

      <Text style={dash.sectionLabel}>Quick actions</Text>
      <View style={dash.tileGrid}>
        {quickActions.map((item) => (
          <Pressable key={item.id} onPress={() => ctx.navigate(item.id)} style={({ pressed }) => [dash.tile, pressed && { opacity: 0.85 }]}>
            <View style={[dash.tileIconWrap, { backgroundColor: item.backgroundColor }]}>
              <Text style={[dash.tileIcon, { color: item.color }]}>{item.icon}</Text>
            </View>
            <Text style={dash.tileLabel}>{item.title}</Text>
            <Text style={dash.tileSub}>{item.subtitle}</Text>
          </Pressable>
        ))}
      </View>

      <Panel>
        <Text style={styles.panelTitle}>Today&apos;s Schedule</Text>
        {schedule.length ? (
          schedule.map((item, index) => (
            <View key={`${item.schedule_id || item.period || index}`} style={dash.scheduleCard}>
              <View style={dash.periodBlock}>
                <Text style={dash.periodNum}>P{displayValue(item.period)}</Text>
                <Text style={dash.periodTime} numberOfLines={1}>{displayValue(item.time)}</Text>
              </View>
              <View style={styles.flex}>
                <Text style={styles.rowTitle}>{displayValue(item.subject)}</Text>
                <Text style={styles.muted}>Class {displayValue(item.class)}{item.room ? ` · Room ${displayValue(item.room)}` : ''}</Text>
              </View>
            </View>
          ))
        ) : (
          <Empty text="No classes scheduled for today." />
        )}
      </Panel>

      <Panel>
        <Text style={styles.panelTitle}>Recent Activity</Text>
        {recentActivity.length ? (
          recentActivity.map((activity, index) => {
            const student =
              activity.student?.user?.full_name ||
              activity.student?.full_name ||
              activity.student_name ||
              'Student';
            const assignment = activity.assignment?.title || activity.assignment_title || 'Assignment';
            const submittedAt = activity.submitted_at || activity.created_at || activity.timestamp;
            const description =
              typeof activity.description === 'string' && activity.description.trim()
                ? activity.description
                : `${student} submitted ${assignment}`;
            return (
              <View key={String(activity.submission_id || activity.activity_id || index)} style={dash.activityRow}>
                <View style={dash.activityAvatar}>
                  <Text style={dash.activityAvatarText}>
                    {activity.type === 'attendance' ? '✓' : '✎'}
                  </Text>
                </View>
                <View style={styles.flex}>
                  <Text style={styles.rowTitle}>{description}</Text>
                  {activity.content ? (
                    <Text numberOfLines={2} style={styles.muted}>{displayValue(activity.content)}</Text>
                  ) : null}
                  <Text style={styles.muted}>{formatDateTime(submittedAt)}</Text>
                </View>
              </View>
            );
          })
        ) : (
          <Empty text="No recent activity" />
        )}
      </Panel>
    </>
  );
}
