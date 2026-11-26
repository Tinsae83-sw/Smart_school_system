import { Text, View } from 'react-native';

import type { SectionProps } from '@/features/teacher/context';
import { classTitle, displayValue } from '@/features/teacher/shared';

import { ClassPicker } from '../ClassPicker';
import { teacherStyles as styles } from '../styles';
import { Empty, Field, Panel, PrimaryButton } from '../ui';

export function LessonPlansSection({ ctx }: SectionProps) {
  return (
    <>
      <ClassPicker ctx={ctx} />
      <Panel>
        <Text style={styles.panelTitle}>New lesson plan</Text>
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
        {ctx.records.length ? ctx.records.map((plan) => (
          <View key={plan.lesson_plan_id} style={styles.listCard}>
            <View style={styles.rowBetween}>
              <Text style={[styles.rowTitle, styles.flex]}>{displayValue(plan.title)}</Text>
              <Text style={styles.badge}>{displayValue(plan.status)}</Text>
            </View>
            <Text style={styles.muted}>
              {classTitle(plan.class_subject || ctx.activeClass || { class_id: 0, class_subject_id: 0 })} · Term {displayValue(plan.term)} · Week {displayValue(plan.week_number)}
            </Text>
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
        )) : <Empty text="No lesson plans yet." />}
      </Panel>
    </>
  );
}
