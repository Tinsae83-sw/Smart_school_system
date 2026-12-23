import { useState } from 'react';
import { Modal, Pressable, ScrollView, StyleSheet, View } from 'react-native';

import { Badge, Button, EmptyState, Field, Icon, SectionHeader, TText } from '@/components/student/ui';

import type { SectionProps } from '../context';
import { commonIcons } from '../icons';
import { v, validateForm as validateFormValues, type ValidationRules } from '@/lib/validation';
import { asArray, classTitle, type Row } from '../shared';
import { ChoiceChip, ListCard, useStudentTheme } from '../ui';

function statusBadge(status: unknown) {
  const value = String(status || 'PENDING');
  if (value === 'APPROVED') return <Badge tone="success">✓ Approved</Badge>;
  if (value === 'REJECTED') return <Badge tone="danger">✕ Needs Revision</Badge>;
  return <Badge tone="info">◷ Pending Approval</Badge>;
}

function planClassSubject(plan: Row) {
  const cs = plan.class_subject || {};
  return `${cs.school_class?.class_name || 'Class'} — ${cs.subject?.subject_name || 'Subject'}`;
}

function asLines(value: unknown): string[] {
  if (Array.isArray(value)) return value.map(String).filter(Boolean);
  if (value === null || value === undefined || value === '') return [];
  return [String(value)];
}

function previewLines(value: unknown) {
  const items = asLines(value);
  return items.slice(0, 2).join('; ') + (items.length > 2 ? '...' : '');
}

export function LessonPlansSection({ ctx }: SectionProps) {
  const { colors } = useStudentTheme();
  const [formOpen, setFormOpen] = useState(false);
  const [editingPlan, setEditingPlan] = useState<Row | null>(null);
  const [viewingPlan, setViewingPlan] = useState<Row | null>(null);
  const [formErrors, setFormErrors] = useState<string[]>([]);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [submittingApprovalId, setSubmittingApprovalId] = useState<number | null>(null);

  const plans = asArray<Row>(ctx.records);

  function openCreate() {
    setEditingPlan(null);
    ctx.setEditingLessonPlanId(null);
    ctx.setForm({
      class_subject_id: ctx.classes[0]?.class_subject_id ? String(ctx.classes[0].class_subject_id) : '',
      title: '',
      term: '1',
      week_number: '1',
      objectives: '',
      materials: '',
      activities: '',
      assessment: '',
    });
    setFormErrors([]);
    setFieldErrors({});
    setFormOpen(true);
  }

  function openEdit(plan: Row) {
    if (plan.status === 'APPROVED') {
      ctx.notify('Approved lesson plans cannot be edited.', 'error');
      return;
    }
    setEditingPlan(plan);
    ctx.setEditingLessonPlanId(plan.lesson_plan_id ?? null);
    ctx.setForm({
      class_subject_id: String(plan.class_subject?.class_subject_id || ''),
      title: String(plan.title || ''),
      term: String(plan.term || '1'),
      week_number: plan.week_number ? String(plan.week_number) : '1',
      objectives: asLines(plan.objectives).join('\n'),
      materials: asLines(plan.materials).join('\n'),
      activities: asLines(plan.activities).join('\n'),
      assessment: String(plan.assessment || ''),
    });
    setFormErrors([]);
    setFieldErrors({});
    setFormOpen(true);
  }

  function closeForm() {
    setFormOpen(false);
    setEditingPlan(null);
    ctx.setEditingLessonPlanId(null);
  }

  const clearFieldError = (key: string) =>
    setFieldErrors((current) => {
      if (!current[key]) return current;
      const next = { ...current };
      delete next[key];
      return next;
    });

  const lessonPlanRules: ValidationRules = {
    title: [v.required('Lesson plan title'), v.minLength(3, 'Lesson plan title'), v.maxLength(200, 'Lesson plan title')],
    class_subject_id: [v.required('Class/subject')],
    term: [v.enum(['1', '2', '3'], 'Term')],
    week_number: [v.number({ label: 'Week number', min: 1, max: 52, integer: true })],
    objectives: [v.required('Learning objectives'), v.maxLength(5000, 'Learning objectives')],
    materials: [v.required('Teaching materials/resources'), v.maxLength(5000, 'Teaching materials/resources')],
    activities: [v.required('Teaching activities'), v.maxLength(5000, 'Teaching activities')],
    assessment: [v.required('Assessment method'), v.maxLength(2000, 'Assessment method')],
  };

  function validateForm() {
    const { isValid, errors } = validateFormValues(ctx.form, lessonPlanRules);
    setFieldErrors(errors);
    setFormErrors(Object.values(errors));
    return isValid;
  }

  async function handleSave() {
    if (!validateForm()) return;
    const form = ctx.form;
    const payload = {
      class_subject_id: parseInt(form.class_subject_id, 10),
      title: String(form.title || '').trim(),
      term: form.term,
      week_number: parseInt(form.week_number, 10) || 1,
      objectives: String(form.objectives || '').split('\n').map((s) => s.trim()).filter(Boolean),
      materials: String(form.materials || '').split('\n').map((s) => s.trim()).filter(Boolean),
      activities: String(form.activities || '').split('\n').map((s) => s.trim()).filter(Boolean),
      assessment: String(form.assessment || '').trim(),
    };
    await ctx.saveAction(async () => {
      if (editingPlan?.lesson_plan_id) {
        await ctx.request(`/teacher/lesson-plans/${editingPlan.lesson_plan_id}`, 'PUT', payload);
      } else {
        await ctx.request('/teacher/lesson-plans', 'POST', payload);
      }
      closeForm();
    }, editingPlan ? 'Lesson plan updated successfully!' : 'Lesson plan created successfully!');
  }

  async function handleSubmitForApproval(plan: Row) {
    const planId = plan.lesson_plan_id;
    setSubmittingApprovalId(planId);
    try {
      await ctx.request(`/teacher/lesson-plans/${planId}/submit`, 'POST');
      ctx.notify('Lesson plan submitted to Department Head for review!', 'success');
      ctx.setRecords((current) =>
        current.map((item) => (item.lesson_plan_id === planId ? { ...item, status: 'PENDING' } : item)),
      );
    } catch (error) {
      await ctx.handleError(error);
    } finally {
      setSubmittingApprovalId(null);
    }
  }

  return (
    <View>
      <SectionHeader
        title="Lesson Plans"
        subtitle="Curriculum tracking, pedagogical preparation, and departmental reviews"
        right={
          <Button
            label="Create Plan"
            icon={commonIcons.plus}
            onPress={openCreate}
            style={{ minHeight: 38, paddingHorizontal: 14 }}
            labelStyle={{ fontSize: 12.5 }}
          />
        }
      />

      {plans.length === 0 ? (
        <ListCard>
          <EmptyState
            icon={commonIcons.book}
            title="No Lesson Plans Submitted"
            message="Prepare and submit your weekly lesson plans for Department Head evaluation."
          />
          <Button
            label="Create First Plan"
            icon={commonIcons.plus}
            onPress={openCreate}
            style={{ marginHorizontal: 16, marginBottom: 16 }}
          />
        </ListCard>
      ) : (
        plans.map((plan) => (
          <ListCard key={plan.lesson_plan_id}>
            <View style={{ flexDirection: 'row', alignItems: 'flex-start', justifyContent: 'space-between', gap: 8, marginBottom: 8 }}>
              <View
                style={{
                  flex: 1,
                  borderRadius: 999,
                  borderWidth: 1,
                  borderColor: colors.primaryBorder,
                  backgroundColor: colors.primarySoft,
                  paddingHorizontal: 10,
                  paddingVertical: 4,
                  alignSelf: 'flex-start',
                }}>
                <TText style={{ color: colors.mode === 'dark' ? colors.primary : colors.primaryDeep, fontSize: 10.5, fontWeight: '800' }}>
                  {planClassSubject(plan)}
                </TText>
              </View>
              {statusBadge(plan.status)}
            </View>

            <TText style={{ color: colors.text, fontSize: 16, fontWeight: '800' }}>{plan.title}</TText>
            <TText style={{ color: colors.muted, fontSize: 11.5, marginTop: 3 }}>
              Term: {plan.term || '1'} · Week: {plan.week_number || '1'}
            </TText>

            {plan.status === 'REJECTED' && plan.review_comments ? (
              <View
                style={{
                  marginTop: 10,
                  borderRadius: 12,
                  borderWidth: 1,
                  borderColor: colors.dangerBorder,
                  backgroundColor: colors.dangerSoft,
                  padding: 11,
                }}>
                <TText style={{ color: colors.danger, fontSize: 11.5, fontWeight: '700', marginBottom: 3 }}>
                  Department Head Feedback:
                </TText>
                <TText style={{ color: colors.danger, fontSize: 11.5, lineHeight: 17 }}>{plan.review_comments}</TText>
              </View>
            ) : null}

            <View style={{ marginTop: 12, gap: 6 }}>
              <TText style={{ color: colors.text, fontSize: 11.5, lineHeight: 17 }}>
                <TText style={{ fontWeight: '800' }}>Objectives: </TText>
                {previewLines(plan.objectives) || '—'}
              </TText>
              <TText style={{ color: colors.text, fontSize: 11.5, lineHeight: 17 }}>
                <TText style={{ fontWeight: '800' }}>Activities: </TText>
                {previewLines(plan.activities) || '—'}
              </TText>
            </View>

            <View
              style={{
                flexDirection: 'row',
                alignItems: 'center',
                justifyContent: 'space-between',
                marginTop: 14,
                paddingTop: 12,
                borderTopWidth: StyleSheet.hairlineWidth,
                borderTopColor: colors.border,
                gap: 8,
              }}>
              <Pressable onPress={() => setViewingPlan(plan)} hitSlop={6}>
                <TText style={{ color: colors.muted, fontSize: 12, fontWeight: '700' }}>View Details →</TText>
              </Pressable>
              <View style={{ flexDirection: 'row', gap: 8 }}>
                {plan.status !== 'APPROVED' ? (
                  <Button
                    label="Edit"
                    variant="secondary"
                    icon={commonIcons.edit}
                    onPress={() => openEdit(plan)}
                    style={{ minHeight: 34, paddingHorizontal: 12 }}
                    labelStyle={{ fontSize: 11.5 }}
                  />
                ) : null}
                {plan.status === 'REJECTED' ? (
                  <Button
                    label={submittingApprovalId === plan.lesson_plan_id ? 'Resubmitting...' : 'Resubmit'}
                    loading={submittingApprovalId === plan.lesson_plan_id}
                    disabled={ctx.saving}
                    onPress={() => void handleSubmitForApproval(plan)}
                    style={{ minHeight: 34, paddingHorizontal: 12 }}
                    labelStyle={{ fontSize: 11.5 }}
                  />
                ) : null}
              </View>
            </View>
          </ListCard>
        ))
      )}

      {/* Create / Edit modal */}
      <Modal visible={formOpen} transparent animationType="slide" onRequestClose={closeForm}>
        <View style={modalStyles.overlay}>
          <View style={[modalStyles.sheet, { backgroundColor: colors.surface, borderColor: colors.border }]}>
            <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: colors.border, paddingBottom: 12, marginBottom: 14 }}>
              <TText style={{ color: colors.text, fontSize: 17, fontWeight: '800' }}>
                {editingPlan ? 'Edit Lesson Plan' : 'Create New Lesson Plan'}
              </TText>
              <Pressable onPress={closeForm} hitSlop={8} accessibilityLabel="Close form">
                <Icon {...commonIcons.close} size={18} color={colors.muted} />
              </Pressable>
            </View>

            <ScrollView showsVerticalScrollIndicator={false} keyboardShouldPersistTaps="handled">
              {formErrors.length > 0 ? (
                <View
                  style={{
                    borderRadius: 12,
                    borderWidth: 1,
                    borderColor: colors.dangerBorder,
                    backgroundColor: colors.dangerSoft,
                    padding: 12,
                    marginBottom: 12,
                  }}>
                  {formErrors.map((error, index) => (
                    <TText key={index} style={{ color: colors.danger, fontSize: 12, fontWeight: '600', lineHeight: 18 }}>
                      • {error}
                    </TText>
                  ))}
                </View>
              ) : null}

              <Field
                label="Lesson Title *"
                value={ctx.form.title || ''}
                onChangeText={(value) => {
                  ctx.setField('title', value);
                  clearFieldError('title');
                }}
                placeholder="e.g., Photosynthesis and Cellular Respiration Lab"
                maxLength={200}
                error={fieldErrors.title}
              />

              <TText style={{ color: colors.text, fontSize: 12.5, fontWeight: '700', marginBottom: 7 }}>Class & Subject *</TText>
              <ScrollView
                horizontal
                showsHorizontalScrollIndicator={false}
                contentContainerStyle={{ gap: 8, paddingBottom: 12, paddingRight: 8 }}>
                {ctx.classes.map((cls) => (
                  <ChoiceChip
                    key={cls.class_subject_id}
                    label={classTitle(cls)}
                    selected={String(ctx.form.class_subject_id || '') === String(cls.class_subject_id)}
                    onPress={() => {
                      ctx.setField('class_subject_id', String(cls.class_subject_id));
                      clearFieldError('class_subject_id');
                    }}
                    icon={commonIcons.gradCap}
                  />
                ))}
              </ScrollView>
              {fieldErrors.class_subject_id ? (
                <TText style={{ color: colors.danger, fontSize: 11.5, marginTop: -6, marginBottom: 10 }}>
                  {fieldErrors.class_subject_id}
                </TText>
              ) : null}

              <TText style={{ color: colors.text, fontSize: 12.5, fontWeight: '700', marginBottom: 7 }}>Term</TText>
              <View style={{ flexDirection: 'row', gap: 8, marginBottom: 14 }}>
                {['1', '2', '3'].map((term) => (
                  <ChoiceChip
                    key={term}
                    label={`Term ${term}`}
                    selected={(ctx.form.term || '1') === term}
                    onPress={() => {
                      ctx.setField('term', term);
                      clearFieldError('term');
                    }}
                  />
                ))}
              </View>

              <Field
                label="Week Number"
                value={ctx.form.week_number || ''}
                onChangeText={(value) => {
                  ctx.setField('week_number', value);
                  clearFieldError('week_number');
                }}
                placeholder="1"
                keyboardType="numeric"
                error={fieldErrors.week_number}
              />

              <Field
                label="Learning Objectives (one per line) *"
                value={ctx.form.objectives || ''}
                onChangeText={(value) => {
                  ctx.setField('objectives', value);
                  clearFieldError('objectives');
                }}
                placeholder={'- Understand the chemical equation of photosynthesis\n- Identify the role of chlorophyll'}
                multiline
                maxLength={5000}
                error={fieldErrors.objectives}
              />
              <Field
                label="Materials & Resources (one per line) *"
                value={ctx.form.materials || ''}
                onChangeText={(value) => {
                  ctx.setField('materials', value);
                  clearFieldError('materials');
                }}
                placeholder={'- Biology Textbook Chapter 4\n- Microscope slides and leaf samples'}
                multiline
                maxLength={5000}
                error={fieldErrors.materials}
              />
              <Field
                label="Teaching Activities & Procedures *"
                value={ctx.form.activities || ''}
                onChangeText={(value) => {
                  ctx.setField('activities', value);
                  clearFieldError('activities');
                }}
                placeholder={'1. Introduction lecture (15 mins)\n2. Group lab experiment (25 mins)\n3. Class discussion & Q&A (10 mins)'}
                multiline
                maxLength={5000}
                error={fieldErrors.activities}
              />
              <Field
                label="Assessment & Evaluation Method *"
                value={ctx.form.assessment || ''}
                onChangeText={(value) => {
                  ctx.setField('assessment', value);
                  clearFieldError('assessment');
                }}
                placeholder="e.g., Short quiz at end of period and lab worksheet evaluation"
                maxLength={2000}
                error={fieldErrors.assessment}
              />
            </ScrollView>

            <View style={{ flexDirection: 'row', justifyContent: 'flex-end', gap: 10, marginTop: 8, paddingTop: 12, borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.border }}>
              <Button label="Cancel" variant="ghost" onPress={closeForm} style={{ minHeight: 40, paddingHorizontal: 14 }} />
              <Button
                label={ctx.saving ? 'Saving...' : editingPlan ? 'Update Plan' : 'Create & Submit Plan'}
                loading={ctx.saving}
                onPress={() => void handleSave()}
                style={{ minHeight: 40, paddingHorizontal: 16 }}
              />
            </View>
          </View>
        </View>
      </Modal>

      {/* Details modal */}
      <Modal visible={!!viewingPlan} transparent animationType="fade" onRequestClose={() => setViewingPlan(null)}>
        <View style={modalStyles.overlay}>
          {viewingPlan ? (
            <View style={[modalStyles.sheet, { backgroundColor: colors.surface, borderColor: colors.border }]}>
              <View style={{ flexDirection: 'row', alignItems: 'flex-start', justifyContent: 'space-between', gap: 10, marginBottom: 12 }}>
                <View style={{ flex: 1 }}>
                  <TText style={{ color: colors.text, fontSize: 17, fontWeight: '800' }}>{viewingPlan.title}</TText>
                  <TText style={{ color: colors.muted, fontSize: 11.5, marginTop: 3 }}>
                    {viewingPlan.class_subject?.school_class?.class_name || 'Class'} · Term {viewingPlan.term || '1'} · Week{' '}
                    {viewingPlan.week_number || '1'}
                  </TText>
                </View>
                {statusBadge(viewingPlan.status)}
              </View>

              <ScrollView style={{ maxHeight: 420 }} showsVerticalScrollIndicator={false}>
                {[
                  { label: 'Objectives', items: asLines(viewingPlan.objectives) },
                  { label: 'Resources & Materials', items: asLines(viewingPlan.materials) },
                  { label: 'Activities & Procedure', items: asLines(viewingPlan.activities) },
                ].map((section) => (
                  <View key={section.label} style={{ marginBottom: 12 }}>
                    <TText style={{ color: colors.text, fontSize: 11, fontWeight: '800', letterSpacing: 0.6, marginBottom: 5 }}>
                      {section.label.toUpperCase()}
                    </TText>
                    {section.items.length === 0 ? (
                      <TText style={{ color: colors.faint, fontSize: 12 }}>—</TText>
                    ) : (
                      section.items.map((item, index) => (
                        <TText key={index} style={{ color: colors.text, fontSize: 12.5, lineHeight: 19 }}>
                          • {item}
                        </TText>
                      ))
                    )}
                  </View>
                ))}
                {viewingPlan.assessment ? (
                  <View style={{ marginBottom: 8 }}>
                    <TText style={{ color: colors.text, fontSize: 11, fontWeight: '800', letterSpacing: 0.6, marginBottom: 5 }}>
                      ASSESSMENT
                    </TText>
                    <TText style={{ color: colors.text, fontSize: 12.5, lineHeight: 19 }}>{viewingPlan.assessment}</TText>
                  </View>
                ) : null}
              </ScrollView>

              <View style={{ flexDirection: 'row', justifyContent: 'flex-end', paddingTop: 12, borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.border }}>
                <Button label="Close" variant="secondary" onPress={() => setViewingPlan(null)} style={{ minHeight: 38, paddingHorizontal: 18 }} />
              </View>
            </View>
          ) : null}
        </View>
      </Modal>
    </View>
  );
}

const modalStyles = StyleSheet.create({
  overlay: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.5)',
    alignItems: 'center',
    justifyContent: 'center',
    padding: 16,
  },
  sheet: {
    width: '100%',
    maxWidth: 560,
    maxHeight: '88%',
    borderRadius: 20,
    borderWidth: 1,
    padding: 20,
  },
});
