import { StyleSheet, Text, View } from 'react-native';

import type { SectionProps } from '@/features/teacher/context';
import { asArray, classTitle, displayValue } from '@/features/teacher/shared';

import { ClassPicker } from '../ClassPicker';
import { teacherStyles as styles } from '../styles';
import { Empty, Field, Panel, PrimaryButton } from '../ui';

const lp = StyleSheet.create({
  formHeader: { flexDirection: 'row', alignItems: 'center', gap: 10, marginBottom: 14 },
  formIcon: { width: 36, height: 36, borderRadius: 11, backgroundColor: '#E6F0F0', alignItems: 'center', justifyContent: 'center' },
  formIconText: { color: '#0F5257', fontSize: 16, fontWeight: '800' },
  chipRow: { flexDirection: 'row', gap: 8, marginBottom: 12, flexWrap: 'wrap' },
  chip: { backgroundColor: '#E6F0F0', borderRadius: 999, paddingHorizontal: 11, paddingVertical: 5 },
  chipText: { color: '#0F5257', fontSize: 11, fontWeight: '800' },
  planCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 14,
    borderWidth: 1,
    borderColor: '#E3E7EE',
    padding: 13,
    marginBottom: 10,
  },
  statusBadge: { borderRadius: 999, paddingHorizontal: 10, paddingVertical: 4, overflow: 'hidden' },
  statusText: { fontSize: 10, fontWeight: '800', letterSpacing: 0.3 },
  metaRow: { flexDirection: 'row', gap: 12, marginTop: 8, flexWrap: 'wrap' },
  metaItem: { flexDirection: 'row', alignItems: 'center', gap: 5 },
  metaText: { color: '#5B6781', fontSize: 11.5, fontWeight: '600' },
  sectionLabel: { color: '#0F5257', fontSize: 11, fontWeight: '800', letterSpacing: 0.5, textTransform: 'uppercase', marginTop: 10, marginBottom: 5 },
  bulletRow: { flexDirection: 'row', gap: 8, marginTop: 4 },
  bullet: { color: '#0F5257', fontWeight: '800' },
  bulletText: { color: '#46536E', fontSize: 12.5, lineHeight: 19, flex: 1 },
});

function statusColors(status: unknown) {
  const value = String(status || '').toUpperCase();
  if (value === 'APPROVED') return { bg: '#E8F6EC', fg: '#1E7A3C' };
  if (value === 'REJECTED') return { bg: '#FDECEC', fg: '#B42318' };
  if (value === 'PENDING' || value === 'SUBMITTED') return { bg: '#FEF6E0', fg: '#926F28' };
  return { bg: '#E6F0F0', fg: '#0F5257' };
}

export function LessonPlansSection({ ctx }: SectionProps) {
  return (
    <>
      <ClassPicker ctx={ctx} />
      <Panel>
        <View style={lp.formHeader}>
          <View style={lp.formIcon}>
            <Text style={lp.formIconText}>▣</Text>
          </View>
          <View style={styles.flex}>
            <Text style={styles.panelTitle}>{ctx.editingLessonPlanId ? 'Edit lesson plan' : 'New lesson plan'}</Text>
            <Text style={styles.muted}>{ctx.activeClass ? classTitle(ctx.activeClass) : 'Select a class first'}</Text>
          </View>
        </View>
        <Field label="Title" value={ctx.form.lesson_title || ''} onChangeText={(value) => ctx.setField('lesson_title', value)} />
        <View style={styles.inlineFields}>
          <View style={styles.flex}>
            <Field label="Term" value={ctx.form.lesson_term || '1'} onChangeText={(value) => ctx.setField('lesson_term', value)} keyboardType="numeric" />
          </View>
          <View style={styles.flex}>
            <Field label="Week" value={ctx.form.lesson_week || '1'} onChangeText={(value) => ctx.setField('lesson_week', value)} keyboardType="numeric" />
          </View>
        </View>
        <Field label="Learning objectives (one per line)" value={ctx.form.lesson_objectives || ''} onChangeText={(value) => ctx.setField('lesson_objectives', value)} multiline />
        <Field label="Materials and resources" value={ctx.form.lesson_materials || ''} onChangeText={(value) => ctx.setField('lesson_materials', value)} multiline />
        <Field label="Teaching activities" value={ctx.form.lesson_activities || ''} onChangeText={(value) => ctx.setField('lesson_activities', value)} multiline />
        <Field label="Assessment method" value={ctx.form.lesson_assessment || ''} onChangeText={(value) => ctx.setField('lesson_assessment', value)} multiline />
        <PrimaryButton
          label={ctx.saving ? 'Saving…' : ctx.editingLessonPlanId ? 'Update lesson plan' : 'Create lesson plan'}
          disabled={ctx.saving || !ctx.form.lesson_title?.trim() || !ctx.selectedClassSubjectId}
          onPress={() =>
            void ctx.saveAction(async () => {
              if (!ctx.form.lesson_objectives?.trim() || !ctx.form.lesson_materials?.trim() || !ctx.form.lesson_activities?.trim() || !ctx.form.lesson_assessment?.trim()) {
                throw new Error('Complete the objectives, materials, activities, and assessment fields.');
              }
              const payload = {
                class_subject_id: ctx.selectedClassSubjectId,
                title: ctx.form.lesson_title.trim(),
                term: ctx.form.lesson_term || '1',
                week_number: Number(ctx.form.lesson_week) || 1,
                objectives: ctx.form.lesson_objectives.split('\n').map((line) => line.trim()).filter(Boolean),
                materials: ctx.form.lesson_materials.split('\n').map((line) => line.trim()).filter(Boolean),
                activities: ctx.form.lesson_activities.split('\n').map((line) => line.trim()).filter(Boolean),
                assessment: ctx.form.lesson_assessment.trim(),
              };
              await ctx.request(
                ctx.editingLessonPlanId
                  ? `/teacher/lesson-plans/${ctx.editingLessonPlanId}`
                  : '/teacher/lesson-plans',
                ctx.editingLessonPlanId ? 'PUT' : 'POST',
                payload,
              );
              ctx.setForm((current) => ({
                ...current,
                lesson_title: '',
                lesson_objectives: '',
                lesson_materials: '',
                lesson_activities: '',
                lesson_assessment: '',
              }));
              ctx.setEditingLessonPlanId(null);
            }, ctx.editingLessonPlanId ? 'Lesson plan updated.' : 'Lesson plan created.')
          }
        />
      </Panel>
      <Panel>
        <Text style={styles.panelTitle}>Lesson plans</Text>
        {ctx.records.length ? ctx.records.map((plan) => {
          const status = statusColors(plan.status);
          const objectives = asArray<string>(plan.objectives);
          const materials = asArray<string>(plan.materials);
          const activities = asArray<string>(plan.activities);
          return (
            <View key={plan.lesson_plan_id} style={lp.planCard}>
              <View style={styles.rowBetween}>
                <Text style={[styles.rowTitle, styles.flex]}>{displayValue(plan.title)}</Text>
                <View style={[lp.statusBadge, { backgroundColor: status.bg }]}>
                  <Text style={[lp.statusText, { color: status.fg }]}>{displayValue(plan.status)}</Text>
                </View>
              </View>
              <View style={lp.metaRow}>
                <View style={lp.metaItem}>
                  <Text style={lp.metaText}>Term {displayValue(plan.term)}</Text>
                </View>
                <View style={lp.metaItem}>
                  <Text style={lp.metaText}>Week {displayValue(plan.week_number)}</Text>
                </View>
                <View style={lp.metaItem}>
                  <Text style={lp.metaText} numberOfLines={1}>{classTitle(plan.class_subject || ctx.activeClass || { class_id: 0, class_subject_id: 0 })}</Text>
                </View>
              </View>
              {objectives.length ? (
                <>
                  <Text style={lp.sectionLabel}>Objectives</Text>
                  {objectives.slice(0, 3).map((line, i) => (
                    <View key={i} style={lp.bulletRow}>
                      <Text style={lp.bullet}>•</Text>
                      <Text style={lp.bulletText}>{displayValue(line)}</Text>
                    </View>
                  ))}
                  {objectives.length > 3 ? <Text style={styles.muted}>+{objectives.length - 3} more</Text> : null}
                </>
              ) : null}
              {materials.length ? (
                <Text style={styles.muted}>Materials: {materials.slice(0, 2).map(displayValue).join(', ')}{materials.length > 2 ? '…' : ''}</Text>
              ) : null}
              {activities.length ? (
                <Text style={styles.muted}>Activities: {activities.slice(0, 2).map(displayValue).join(', ')}{activities.length > 2 ? '…' : ''}</Text>
              ) : null}
              {plan.review_comments ? <Text style={styles.bodyText}>{displayValue(plan.review_comments)}</Text> : null}
              <View style={styles.buttonRow}>
                {plan.status !== 'APPROVED' ? (
                  <PrimaryButton
                    label="Edit"
                    secondary
                    onPress={() => {
                      ctx.setEditingLessonPlanId(Number(plan.lesson_plan_id));
                      const classSubjectId = Number(plan.class_subject_id || plan.class_subject?.class_subject_id);
                      if (classSubjectId) ctx.setSelectedClassSubjectId(classSubjectId);
                      ctx.setForm((current) => ({
                        ...current,
                        lesson_title: String(plan.title || ''),
                        lesson_term: String(plan.term || '1'),
                        lesson_week: String(plan.week_number || '1'),
                        lesson_objectives: Array.isArray(plan.objectives) ? plan.objectives.join('\n') : String(plan.objectives || ''),
                        lesson_materials: Array.isArray(plan.materials) ? plan.materials.join('\n') : String(plan.materials || ''),
                        lesson_activities: Array.isArray(plan.activities) ? plan.activities.join('\n') : String(plan.activities || ''),
                        lesson_assessment: String(plan.assessment || ''),
                      }));
                    }}
                  />
                ) : null}
              {plan.status === 'REJECTED' ? (
                <PrimaryButton
                  label="Resubmit for approval"
                  secondary
                  onPress={() =>
                    void ctx.saveAction(
                      () => ctx.request(`/teacher/lesson-plans/${plan.lesson_plan_id}/submit`, 'POST').then(() => undefined),
                      'Lesson plan submitted for review.',
                    )
                  }
                />
              ) : null}
              </View>
            </View>
          );
        }) : <Empty text="No lesson plans yet." />}
      </Panel>
    </>
  );
}
