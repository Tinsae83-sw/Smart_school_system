import { useEffect, useMemo, useState } from 'react';
import { Modal, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';

import { useStudentTheme } from '@/components/student/theme';
import {
  Badge,
  Button,
  Card,
  EmptyState,
  Icon,
  SectionHeader,
} from '@/components/student/ui';

import type { StudentSectionContext, SectionProps } from '../context';
import { commonIcons } from '../icons';
import { asArray, displayValue, formatDate, formatDisplayDateTime, type Row } from '../shared';

type EvaluationLink = {
  link_id: number;
  token: string;
  teacher_name: string;
  form_title: string;
  form_type: string;
  expires_at: string;
  used: boolean;
  used_at?: string;
  created_at: string;
};

function linkStatus(e: EvaluationLink): { label: string; tone: 'success' | 'neutral' | 'warning' } {
  if (e.used) return { label: 'Submitted', tone: 'success' };
  if (new Date(e.expires_at).getTime() < Date.now()) return { label: 'Expired', tone: 'neutral' };
  return { label: 'Pending', tone: 'warning' };
}

function isOpen(e: EvaluationLink) {
  return !e.used && new Date(e.expires_at).getTime() >= Date.now();
}

const SIMPLIFIED_CRITERIA = [
  { id: 'subject_matter_expertise', name: 'Subject Matter Expertise' },
  { id: 'curriculum_understanding', name: 'Curriculum Understanding' },
  { id: 'lesson_planning', name: 'Lesson Planning' },
  { id: 'teaching_methodology', name: 'Teaching Methodology' },
  { id: 'technology_integration', name: 'Technology Integration' },
  { id: 'classroom_discipline', name: 'Classroom Discipline' },
  { id: 'student_engagement', name: 'Student Engagement' },
  { id: 'communication_skills', name: 'Communication Skills' },
  { id: 'assessment_grading', name: 'Assessment & Grading' },
  { id: 'professional_conduct', name: 'Professional Conduct' },
  { id: 'attendance_punctuality', name: 'Attendance & Punctuality' },
  { id: 'parent_communication', name: 'Parent Communication' },
  { id: 'teamwork_collaboration', name: 'Teamwork & Collaboration' },
  { id: 'student_support_mentoring', name: 'Student Support & Mentoring' },
  { id: 'school_activity_participation', name: 'School Activity Participation' },
];

const RECOMMENDATIONS = ['Excellent', 'Very Good', 'Good', 'Needs Improvement', 'Unsatisfactory'];

/* ---------------- Teacher evaluation form modal ---------------- */

function EvaluationFormModal({
  token,
  ctx,
  onClose,
}: {
  token: string | null;
  ctx: StudentSectionContext;
  onClose: () => void;
}) {
  const { colors } = useStudentTheme();
  const request = ctx.request;
  const [link, setLink] = useState<Row | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [submitted, setSubmitted] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [scores, setScores] = useState<Record<string, number>>({});
  const [additionalFields, setAdditionalFields] = useState<Record<string, string>>({});
  const [simplified, setSimplified] = useState({
    employee_id: '',
    department: '',
    evaluation_date: '',
    strengths: '',
    areas_for_improvement: '',
    evaluator_comments: '',
    overall_recommendation: 'Good',
  });
  const [simplifiedRatings, setSimplifiedRatings] = useState<Record<string, number>>({});

  useEffect(() => {
    if (!token) return;
    let active = true;
    const load = async () => {
      setLoading(true);
      setError('');
      setSubmitted(false);
      setLink(null);
      try {
        const data = (await request(`/student/evaluation/${token}`, 'GET')) as Row;
        const evaluation = (data?.evaluation ?? data) as Row;
        if (!active) return;
        setLink(evaluation);
        const form = (evaluation?.form ?? {}) as Row;
        const criteria = (form.criteria ?? {}) as Row;
        const sections = asArray<Row>(criteria.sections);
        const initialScores: Record<string, number> = {};
        sections.forEach((section) => {
          asArray<Row>(section.criteria).forEach((criterion) => {
            initialScores[String(criterion.id)] = 3;
          });
        });
        const initialFields: Record<string, string> = {};
        asArray<unknown>(criteria.additionalFields).forEach((field) => {
          initialFields[String(field)] = '';
        });
        const initialRatings: Record<string, number> = {};
        SIMPLIFIED_CRITERIA.forEach((c) => {
          initialRatings[c.id] = 3;
        });
        queueMicrotask(() => {
          setScores(initialScores);
          setAdditionalFields(initialFields);
          setSimplifiedRatings(initialRatings);
        });
      } catch (e) {
        if (active) setError(e instanceof Error ? e.message : 'Failed to load evaluation');
      } finally {
        if (active) setLoading(false);
      }
    };
    void load();
    return () => {
      active = false;
    };
  }, [token, request]);

  const form = (link?.form ?? {}) as Row;
  const criteria = (form.criteria ?? {}) as Row;
  const ratingScale = asArray<Row>(criteria.ratingScale);
  const sections = asArray<Row>(criteria.sections);
  const additionalFieldNames = asArray<unknown>(criteria.additionalFields).map(String);
  const evaluationSources = asArray<Row>(criteria.evaluationSources);
  const isSimplified = link?.form_type === 'simplified';
  const teacherUser = (link?.teacher as Row | undefined)?.user as Row | undefined;
  const teacherName = teacherUser?.full_name != null ? String(teacherUser.full_name) : '';

  const handleSubmit = async () => {
    if (!token || submitting) return;
    setSubmitting(true);
    try {
      const payload = isSimplified
        ? {
            scores: simplifiedRatings,
            comments: [
              simplified.evaluator_comments,
              simplified.strengths && `Strengths: ${simplified.strengths}`,
              simplified.areas_for_improvement && `Areas for improvement: ${simplified.areas_for_improvement}`,
            ]
              .filter(Boolean)
              .join('\n\n'),
            additional_data: {
              teacher_name: teacherName,
              employee_id: simplified.employee_id,
              department: simplified.department,
              evaluation_date: simplified.evaluation_date,
              overall_recommendation: simplified.overall_recommendation,
            },
          }
        : {
            scores,
            comments: additionalFields.comments || '',
            additional_data: additionalFields,
          };
      await request(`/student/evaluation/${token}`, 'POST', payload);
      setSubmitted(true);
    } catch (e) {
      ctx.notify(e instanceof Error ? e.message : 'Failed to submit evaluation', 'error');
    } finally {
      setSubmitting(false);
    }
  };

  const inputStyle = [
    styles.fieldInput,
    { color: colors.text, backgroundColor: colors.surfaceAlt, borderColor: colors.border },
  ];

  return (
    <Modal visible={token !== null} transparent animationType="slide" onRequestClose={onClose}>
      <View style={styles.modalOverlay}>
        <View style={[styles.modalCard, { backgroundColor: colors.surface, borderColor: colors.border }]}>
          <View style={[styles.modalHeader, { borderBottomColor: colors.border }]}>
            <Text style={{ color: colors.text, fontSize: 16, fontWeight: '800', flex: 1 }} numberOfLines={1}>
              {isSimplified ? 'Teacher Evaluation Form' : displayValue(form.title)}
            </Text>
            <Pressable onPress={onClose} hitSlop={8} accessibilityLabel="Close">
              <Icon {...commonIcons.close} size={20} color={colors.muted} />
            </Pressable>
          </View>

          <ScrollView style={{ flexShrink: 1 }} contentContainerStyle={{ padding: 16, gap: 14 }} keyboardShouldPersistTaps="handled">
            {loading ? (
              <Text style={{ color: colors.muted, textAlign: 'center', paddingVertical: 30 }}>Loading evaluation…</Text>
            ) : error ? (
              <Card>
                <Text style={{ color: colors.danger, fontSize: 13.5, fontWeight: '700', marginBottom: 10 }}>Error</Text>
                <Text style={{ color: colors.text, fontSize: 13 }}>{error}</Text>
              </Card>
            ) : submitted ? (
              <Card>
                <View style={{ alignItems: 'center', paddingVertical: 14 }}>
                  <View style={[styles.successBubble, { backgroundColor: colors.successSoft }]}>
                    <Icon ios="checkmark.circle.fill" android="check_circle" size={34} color={colors.success} />
                  </View>
                  <Text style={{ color: colors.text, fontSize: 17, fontWeight: '800', marginTop: 10 }}>Evaluation Submitted</Text>
                  <Text style={{ color: colors.muted, fontSize: 12.5, marginTop: 4, textAlign: 'center' }}>
                    Thank you! Your evaluation has been recorded.
                  </Text>
                  <Button label="Back to Evaluations" onPress={() => { onClose(); ctx.refresh(); }} style={{ marginTop: 16, alignSelf: 'stretch' }} />
                </View>
              </Card>
            ) : !link ? null : link.used ? (
              <Card>
                <Text style={{ color: colors.text, fontSize: 17, fontWeight: '800', textAlign: 'center' }}>Already Submitted</Text>
                <Text style={{ color: colors.muted, fontSize: 12.5, marginTop: 4, textAlign: 'center' }}>
                  This evaluation has already been submitted.
                </Text>
              </Card>
            ) : (
              <>
                <Card>
                  {!isSimplified && form.description ? (
                    <Text style={{ color: colors.muted, fontSize: 12.5, marginBottom: 8 }}>{String(form.description)}</Text>
                  ) : null}
                  <Text style={{ color: colors.text, fontSize: 12.5 }}>
                    <Text style={{ fontWeight: '700' }}>Teacher:</Text> {teacherName || '—'}
                  </Text>
                  <Text style={{ color: colors.muted, fontSize: 12, marginTop: 4 }}>
                    Expires: {formatDisplayDateTime(link.expires_at)}
                  </Text>
                </Card>

                {isSimplified ? (
                  <Card>
                    <Text style={[styles.cardTitle, { color: colors.text, marginBottom: 12 }]}>Teacher Information</Text>
                    <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 10, marginBottom: 14 }}>
                      <View style={{ flex: 1, minWidth: '45%' }}>
                        <Text style={styles.fieldLabel}>Teacher Name</Text>
                        <View style={[styles.readOnlyBox, { backgroundColor: colors.surfaceAlt, borderColor: colors.border }]}>
                          <Text style={{ color: colors.muted, fontSize: 12.5 }} numberOfLines={1}>{teacherName || '—'}</Text>
                        </View>
                      </View>
                      <View style={{ flex: 1, minWidth: '45%' }}>
                        <Text style={styles.fieldLabel}>Employee ID</Text>
                        <TextInput value={simplified.employee_id} onChangeText={(v) => setSimplified((s) => ({ ...s, employee_id: v }))} style={inputStyle} placeholder="Employee ID" placeholderTextColor={colors.faint} />
                      </View>
                      <View style={{ flex: 1, minWidth: '45%' }}>
                        <Text style={styles.fieldLabel}>Department</Text>
                        <TextInput value={simplified.department} onChangeText={(v) => setSimplified((s) => ({ ...s, department: v }))} style={inputStyle} placeholder="Department" placeholderTextColor={colors.faint} />
                      </View>
                      <View style={{ flex: 1, minWidth: '45%' }}>
                        <Text style={styles.fieldLabel}>Evaluation Date</Text>
                        <TextInput value={simplified.evaluation_date} onChangeText={(v) => setSimplified((s) => ({ ...s, evaluation_date: v }))} style={inputStyle} placeholder="YYYY-MM-DD" placeholderTextColor={colors.faint} />
                      </View>
                    </View>

                    <Text style={[styles.cardTitle, { color: colors.text, marginBottom: 10 }]}>Evaluation Criteria</Text>
                    {SIMPLIFIED_CRITERIA.map((criterion, index) => (
                      <View key={criterion.id} style={[styles.criterionBox, { backgroundColor: colors.surfaceAlt, borderColor: colors.border }]}>
                        <Text style={{ color: colors.text, fontSize: 12.5, fontWeight: '600', marginBottom: 8 }}>
                          {index + 1}. {criterion.name}
                        </Text>
                        <View style={styles.ratingRow}>
                          {[1, 2, 3, 4, 5].map((value) => {
                            const active = simplifiedRatings[criterion.id] === value;
                            return (
                              <Pressable
                                key={value}
                                onPress={() => setSimplifiedRatings((prev) => ({ ...prev, [criterion.id]: value }))}
                                style={[styles.ratingChip, active ? { backgroundColor: colors.infoSoft, borderColor: colors.infoBorder } : { backgroundColor: colors.surface, borderColor: colors.border }]}>
                                <Text style={{ color: active ? colors.info : colors.muted, fontSize: 11.5, fontWeight: '700' }}>{value}</Text>
                              </Pressable>
                            );
                          })}
                        </View>
                      </View>
                    ))}

                    <Text style={styles.fieldLabel}>Strengths</Text>
                    <TextInput value={simplified.strengths} onChangeText={(v) => setSimplified((s) => ({ ...s, strengths: v }))} style={[inputStyle, { minHeight: 76 }]} multiline placeholder="What are the teacher's strengths?" placeholderTextColor={colors.faint} />
                    <Text style={styles.fieldLabel}>Areas for Improvement</Text>
                    <TextInput value={simplified.areas_for_improvement} onChangeText={(v) => setSimplified((s) => ({ ...s, areas_for_improvement: v }))} style={[inputStyle, { minHeight: 76 }]} multiline placeholder="What areas could the teacher improve?" placeholderTextColor={colors.faint} />
                    <Text style={styles.fieldLabel}>Evaluator Comments</Text>
                    <TextInput value={simplified.evaluator_comments} onChangeText={(v) => setSimplified((s) => ({ ...s, evaluator_comments: v }))} style={[inputStyle, { minHeight: 90 }]} multiline placeholder="Overall comments…" placeholderTextColor={colors.faint} />
                    <Text style={styles.fieldLabel}>Overall Recommendation</Text>
                    <View style={styles.ratingRow}>
                      {RECOMMENDATIONS.map((rec) => {
                        const active = simplified.overall_recommendation === rec;
                        return (
                          <Pressable
                            key={rec}
                            onPress={() => setSimplified((s) => ({ ...s, overall_recommendation: rec }))}
                            style={[styles.ratingChip, active ? { backgroundColor: colors.infoSoft, borderColor: colors.infoBorder } : { backgroundColor: colors.surface, borderColor: colors.border }]}>
                            <Text style={{ color: active ? colors.info : colors.muted, fontSize: 11, fontWeight: '700' }} numberOfLines={1}>{rec}</Text>
                          </Pressable>
                        );
                      })}
                    </View>
                  </Card>
                ) : (
                  <>
                    {sections.map((section, sectionIndex) => (
                      <Card key={sectionIndex}>
                        <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 10 }}>
                          <Text style={{ color: colors.text, fontSize: 14.5, fontWeight: '800', flex: 1 }}>{displayValue(section.name)}</Text>
                          <Badge tone="primary">{displayValue(section.weight)}%</Badge>
                        </View>
                        {asArray<Row>(section.criteria).map((criterion) => (
                          <View key={String(criterion.id)} style={[styles.criterionBox, { backgroundColor: colors.surfaceAlt, borderColor: colors.border }]}>
                            <Text style={{ color: colors.text, fontSize: 12.5, fontWeight: '600', marginBottom: 8 }} numberOfLines={2}>
                              {displayValue(criterion.name)}
                            </Text>
                            <View style={{ gap: 6 }}>
                              {ratingScale.map((rating) => {
                                const active = scores[String(criterion.id)] === Number(rating.value);
                                return (
                                  <Pressable
                                    key={String(rating.value)}
                                    onPress={() => setScores((prev) => ({ ...prev, [String(criterion.id)]: Number(rating.value) }))}
                                    style={[styles.ratingOption, active ? { borderColor: colors.infoBorder, backgroundColor: colors.infoSoft } : { borderColor: colors.border, backgroundColor: colors.surface }]}>
                                    <Text style={{ color: active ? colors.info : colors.text, fontSize: 12, fontWeight: '600' }}>
                                      {displayValue(rating.value)} - {displayValue(rating.description)}
                                    </Text>
                                  </Pressable>
                                );
                              })}
                            </View>
                          </View>
                        ))}
                      </Card>
                    ))}

                    <Card>
                      <Text style={[styles.cardTitle, { color: colors.text, marginBottom: 10 }]}>Additional Comments</Text>
                      <Text style={styles.fieldLabel}>Comments</Text>
                      <TextInput
                        value={additionalFields.comments || ''}
                        onChangeText={(v) => setAdditionalFields((prev) => ({ ...prev, comments: v }))}
                        style={[inputStyle, { minHeight: 80 }]}
                        multiline
                        placeholder="Add any additional comments about the teacher..."
                        placeholderTextColor={colors.faint}
                      />
                      {additionalFieldNames.includes('strengths') ? (
                        <>
                          <Text style={styles.fieldLabel}>Strengths</Text>
                          <TextInput
                            value={additionalFields.strengths || ''}
                            onChangeText={(v) => setAdditionalFields((prev) => ({ ...prev, strengths: v }))}
                            style={[inputStyle, { minHeight: 70 }]}
                            multiline
                            placeholder="What are the teacher's strengths?"
                            placeholderTextColor={colors.faint}
                          />
                        </>
                      ) : null}
                      {additionalFieldNames.includes('areas_for_improvement') ? (
                        <>
                          <Text style={styles.fieldLabel}>Areas for Improvement</Text>
                          <TextInput
                            value={additionalFields.areas_for_improvement || ''}
                            onChangeText={(v) => setAdditionalFields((prev) => ({ ...prev, areas_for_improvement: v }))}
                            style={[inputStyle, { minHeight: 70 }]}
                            multiline
                            placeholder="What areas could the teacher improve?"
                            placeholderTextColor={colors.faint}
                          />
                        </>
                      ) : null}
                    </Card>

                    {ratingScale.length > 0 ? (
                      <Card>
                        <Text style={[styles.cardTitle, { color: colors.text, marginBottom: 10 }]}>Rating Scale</Text>
                        <View style={styles.ratingRow}>
                          {ratingScale.map((rating) => (
                            <View key={String(rating.value)} style={[styles.scaleBox, { backgroundColor: colors.surfaceAlt }]}>
                              <Text style={{ color: colors.info, fontSize: 16, fontWeight: '800' }}>{displayValue(rating.value)}</Text>
                              <Text style={{ color: colors.muted, fontSize: 10, textAlign: 'center', marginTop: 2 }} numberOfLines={2}>
                                {displayValue(rating.description)}
                              </Text>
                            </View>
                          ))}
                        </View>
                      </Card>
                    ) : null}

                    {evaluationSources.length > 0 ? (
                      <Card>
                        <Text style={[styles.cardTitle, { color: colors.text, marginBottom: 10 }]}>Evaluation Sources</Text>
                        {evaluationSources.map((source, index) => (
                          <View key={index} style={[styles.sourceRow, { borderTopColor: colors.border }]}>
                            <Text style={{ color: colors.text, fontSize: 12.5, fontWeight: '600', flex: 1 }}>{displayValue(source.source)}</Text>
                            <Badge tone="primary">{displayValue(source.weight)}%</Badge>
                          </View>
                        ))}
                      </Card>
                    ) : null}
                  </>
                )}

                <Button
                  label={submitting ? 'Submitting...' : 'Submit Evaluation'}
                  onPress={() => void handleSubmit()}
                  loading={submitting}
                  style={{ alignSelf: 'stretch' }}
                />
              </>
            )}
          </ScrollView>
        </View>
      </View>
    </Modal>
  );
}

/* ---------------- Peer evaluations block ---------------- */

function peerEvaluationsOf(data: Row | null): Row[] {
  if (!data) return [];
  return asArray<Row>(data.peer_evaluations ?? data.evaluations);
}

function revieweeOptions(evaluation: Row): { id: number; name: string }[] {
  const options: { id: number; name: string }[] = [];
  const seen = new Set<number>();
  const push = (id: unknown, name: unknown) => {
    const numeric = Number(id);
    if (!Number.isFinite(numeric) || numeric <= 0 || seen.has(numeric)) return;
    seen.add(numeric);
    options.push({ id: numeric, name: String(name || `Student ${numeric}`) });
  };
  asArray<Row>(evaluation.results).forEach((r) => push(r.reviewee_id ?? r.id ?? r.student_id, r.reviewee_name ?? r.name ?? r.student_name));
  ['classmates', 'reviewees', 'peers', 'students'].forEach((key) => {
    asArray<Row>(evaluation[key]).forEach((c) => push(c.id ?? c.student_id ?? c.reviewee_id, c.name ?? c.full_name ?? c.student_name));
  });
  return options;
}

function PeerEvaluationsBlock({ ctx }: { ctx: StudentSectionContext }) {
  const { colors } = useStudentTheme();
  const peerEvaluations = useMemo(() => peerEvaluationsOf(ctx.data), [ctx.data]);
  const [selectedEvalId, setSelectedEvalId] = useState<number | null>(null);
  const [peerResults, setPeerResults] = useState<Row | null>(null);
  const [revieweeId, setRevieweeId] = useState<number | null>(null);
  const [reviewScore, setReviewScore] = useState('');
  const [reviewComment, setReviewComment] = useState('');

  useEffect(() => {
    if (peerEvaluations.length > 0 && selectedEvalId === null) {
      const first = peerEvaluations[0];
      const id = Number(first.evaluation_id);
      if (Number.isFinite(id)) queueMicrotask(() => setSelectedEvalId(id));
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [peerEvaluations]);

  const selectedEval = peerEvaluations.find((e) => Number(e.evaluation_id) === selectedEvalId) ?? null;
  const reviewees = selectedEval ? revieweeOptions(selectedEval) : [];
  const questions = selectedEval ? asArray<string>(selectedEval.questions) : [];

  const loadResults = async (evaluationId: number) => {
    try {
      const data = (await ctx.request(`/student/peer-evaluations/${evaluationId}/results`, 'GET')) as Row;
      setPeerResults(data);
    } catch (e) {
      setPeerResults(null);
      ctx.notify(e instanceof Error ? e.message : 'Failed to load results', 'error');
    }
  };

  const submitReview = () => {
    if (!selectedEvalId || !revieweeId) return;
    const score = Number(reviewScore);
    if (!Number.isFinite(score) || score < 0 || score > 10) {
      ctx.notify('Score must be a number between 0 and 10.', 'error');
      return;
    }
    void ctx.saveAction(async () => {
      await ctx.request(`/student/peer-evaluations/${selectedEvalId}/submit`, 'POST', {
        reviewee_id: revieweeId,
        score,
        comments: reviewComment,
      });
      setRevieweeId(null);
      setReviewScore('');
      setReviewComment('');
      setPeerResults(null);
    }, 'Review submitted successfully!');
  };

  return (
    <View>
      <SectionHeader title="Peer Evaluations" subtitle="Evaluate your classmates and view released results." />
      {peerEvaluations.length === 0 ? (
        <Card>
          <EmptyState icon={commonIcons.users} title="No peer evaluations" message="No peer evaluations are assigned right now." />
        </Card>
      ) : (
        <View style={{ gap: 10 }}>
          {peerEvaluations.map((evaluation) => {
            const active = Number(evaluation.evaluation_id) === selectedEvalId;
            return (
              <Pressable
                key={evaluation.evaluation_id ?? evaluation.title}
                onPress={() => {
                  const id = Number(evaluation.evaluation_id);
                  setSelectedEvalId(id);
                  setPeerResults(null);
                }}
                style={({ pressed }) => [
                  styles.evalOption,
                  {
                    borderColor: active ? colors.primary : colors.border,
                    backgroundColor: active ? colors.primarySoft : colors.surface,
                    opacity: pressed ? 0.85 : 1,
                  },
                ]}>
                <Text style={{ color: colors.text, fontSize: 13.5, fontWeight: '700' }} numberOfLines={1}>
                  {displayValue(evaluation.title)}
                </Text>
                <Text style={{ color: colors.muted, fontSize: 11.5, marginTop: 3 }}>
                  Due {formatDate(evaluation.due_date)} · {displayValue(evaluation.status)}
                </Text>
              </Pressable>
            );
          })}

          {selectedEval ? (
            <Card>
              {questions.length > 0 ? (
                <View style={{ marginBottom: 12 }}>
                  <Text style={[styles.fieldLabel, { color: colors.muted }]}>EVALUATION CRITERIA</Text>
                  {questions.map((q, i) => (
                    <Text key={i} style={{ color: colors.text, fontSize: 12.5, lineHeight: 19, marginBottom: 3 }}>
                      • {q}
                    </Text>
                  ))}
                </View>
              ) : null}

              {displayValue(selectedEval.status).toUpperCase() === 'OPEN' ? (
                <View style={[styles.submissionBox, { borderTopColor: colors.border }]}>
                  <Text style={{ color: colors.text, fontSize: 13.5, fontWeight: '700', marginBottom: 10 }}>Evaluate a peer</Text>

                  <Text style={styles.fieldLabel}>Select peer</Text>
                  {reviewees.length === 0 ? (
                    <Text style={{ color: colors.muted, fontSize: 12, marginBottom: 10 }}>
                      No classmates available to evaluate for this form.
                    </Text>
                  ) : (
                    <View style={styles.chipWrap}>
                      {reviewees.map((peer) => {
                        const active = revieweeId === peer.id;
                        return (
                          <Pressable
                            key={peer.id}
                            onPress={() => setRevieweeId(active ? null : peer.id)}
                            style={[styles.peerChip, active ? { borderColor: colors.primary, backgroundColor: colors.primarySoft } : { borderColor: colors.border, backgroundColor: colors.surfaceAlt }]}>
                            <Text style={{ color: active ? colors.primaryDeep : colors.text, fontSize: 12, fontWeight: '600' }}>{peer.name}</Text>
                          </Pressable>
                        );
                      })}
                    </View>
                  )}

                  <Text style={styles.fieldLabel}>Score (0-10)</Text>
                  <TextInput
                    value={reviewScore}
                    onChangeText={setReviewScore}
                    keyboardType="numeric"
                    placeholder="0-10"
                    placeholderTextColor={colors.faint}
                    style={[styles.scoreInput, { color: colors.text, backgroundColor: colors.surfaceAlt, borderColor: colors.border }]}
                  />

                  <Text style={styles.fieldLabel}>Comments</Text>
                  <TextInput
                    value={reviewComment}
                    onChangeText={setReviewComment}
                    multiline
                    placeholder="Share your evaluation..."
                    placeholderTextColor={colors.faint}
                    style={[styles.commentInput, { color: colors.text, backgroundColor: colors.surfaceAlt, borderColor: colors.border }]}
                  />

                  <Button
                    label="Submit review"
                    onPress={submitReview}
                    disabled={!revieweeId}
                    loading={ctx.saving}
                    style={{ alignSelf: 'flex-start', marginTop: 6 }}
                  />
                </View>
              ) : null}

              {selectedEval.released ? (
                <View style={[styles.submissionBox, { borderTopColor: colors.border }]}>
                  <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 10 }}>
                    <Text style={{ color: colors.text, fontSize: 13.5, fontWeight: '700' }}>Results (released)</Text>
                    <Button
                      label={peerResults ? 'Refresh results' : 'View my results'}
                      variant="secondary"
                      onPress={() => void loadResults(Number(selectedEval.evaluation_id))}
                      style={{ minHeight: 36, paddingHorizontal: 12 }}
                      labelStyle={{ fontSize: 12 }}
                    />
                  </View>
                  {asArray<Row>(peerResults?.my_results).length > 0 ? (
                    <View style={{ gap: 8 }}>
                      {asArray<Row>(peerResults?.my_results).map((result, i) => (
                        <View key={i} style={[styles.resultCard, { backgroundColor: colors.surfaceAlt, borderColor: colors.border }]}>
                          <Text style={{ color: colors.text, fontSize: 13, fontWeight: '700' }}>From {displayValue(result.reviewer_name)}</Text>
                          <Text style={{ color: colors.muted, fontSize: 11.5, marginTop: 2 }}>Score: {displayValue(result.score)}/10</Text>
                          {result.comments ? (
                            <Text style={{ color: colors.text, fontSize: 12.5, marginTop: 6, lineHeight: 18 }}>{String(result.comments)}</Text>
                          ) : null}
                        </View>
                      ))}
                    </View>
                  ) : peerResults ? (
                    <Text style={{ color: colors.muted, fontSize: 12.5 }}>No results available for you yet.</Text>
                  ) : null}
                </View>
              ) : null}
            </Card>
          ) : null}
        </View>
      )}
    </View>
  );
}

/* ---------------- Section ---------------- */

export function EvaluationsSection({ ctx }: SectionProps) {
  const { colors } = useStudentTheme();
  const evaluations = asArray<EvaluationLink>(ctx.records);
  const [formToken, setFormToken] = useState<string | null>(null);

  const pending = useMemo(() => evaluations.filter((e) => isOpen(e)), [evaluations]);
  const others = useMemo(() => evaluations.filter((e) => !isOpen(e)), [evaluations]);

  const renderLinkCard = (e: EvaluationLink) => {
    const status = linkStatus(e);
    const canOpen = isOpen(e);
    return (
      <Card key={e.link_id} style={{ marginBottom: 10 }}>
        <View style={styles.linkCardRow}>
          <View style={[styles.linkIconWrap, { backgroundColor: colors.warningSoft }]}>
            <Icon ios="pencil" android="edit" size={22} color={colors.warning} />
          </View>
          <View style={{ flex: 1, minWidth: 0 }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
              <Text style={{ color: colors.text, fontSize: 14, fontWeight: '700', flexShrink: 1 }} numberOfLines={2}>
                {e.form_title}
              </Text>
              <Badge tone={status.tone}>{status.label}</Badge>
            </View>
            <Text style={{ color: colors.text, fontSize: 12.5, marginTop: 6 }}>
              Teacher: <Text style={{ fontWeight: '700' }}>{e.teacher_name}</Text>
            </Text>
            <Text style={{ color: colors.faint, fontSize: 11.5, marginTop: 3 }}>
              Assigned {formatDate(e.created_at)}
              {canOpen ? ` · Expires ${formatDate(e.expires_at)}` : ''}
              {e.used && e.used_at ? ` · Submitted ${formatDate(e.used_at)}` : ''}
            </Text>
          </View>
        </View>
        {canOpen ? (
          <Button
            label="Open Form"
            icon={{ ios: 'arrow.right', android: 'arrow_forward' }}
            onPress={() => setFormToken(e.token)}
            style={{ alignSelf: 'flex-start', marginTop: 12, minHeight: 42 }}
            labelStyle={{ fontSize: 13 }}
          />
        ) : null}
      </Card>
    );
  };

  return (
    <View>
      <SectionHeader
        title="Teacher Evaluations"
        subtitle="Evaluation forms assigned to you by your department head."
      />

      {evaluations.length === 0 ? (
        <Card>
          <EmptyState
            icon={commonIcons.check}
            title="No evaluations yet"
            message="When your department head assigns an evaluation, it will appear here."
          />
        </Card>
      ) : (
        <View>
          {pending.length > 0 ? (
            <View style={{ marginBottom: 14 }}>
              <Text style={[styles.groupLabel, { color: colors.faint }]}>PENDING ({pending.length})</Text>
              {pending.map(renderLinkCard)}
            </View>
          ) : null}
          {others.length > 0 ? (
            <View>
              <Text style={[styles.groupLabel, { color: colors.faint }]}>HISTORY ({others.length})</Text>
              {others.map(renderLinkCard)}
            </View>
          ) : null}
        </View>
      )}

      <View style={{ marginTop: 18 }}>
        <PeerEvaluationsBlock ctx={ctx} />
      </View>

      <EvaluationFormModal token={formToken} ctx={ctx} onClose={() => setFormToken(null)} />
    </View>
  );
}

const styles = StyleSheet.create({
  groupLabel: {
    color: '#8A97B0',
    fontSize: 11,
    fontWeight: '800',
    letterSpacing: 0.8,
    marginBottom: 8,
  },
  linkCardRow: { flexDirection: 'row', alignItems: 'flex-start', gap: 12 },
  linkIconWrap: {
    width: 44,
    height: 44,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  cardTitle: { fontSize: 15, fontWeight: '800', letterSpacing: -0.2 },
  fieldLabel: { fontSize: 11.5, fontWeight: '700', marginBottom: 6, marginTop: 10 },
  fieldInput: {
    borderRadius: 12,
    borderWidth: 1,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 13,
  },
  readOnlyBox: {
    borderRadius: 10,
    borderWidth: 1,
    paddingHorizontal: 12,
    paddingVertical: 10,
  },
  criterionBox: {
    borderRadius: 12,
    borderWidth: 1,
    padding: 12,
    marginBottom: 10,
  },
  ratingRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  ratingChip: {
    borderRadius: 999,
    borderWidth: 1,
    paddingHorizontal: 12,
    paddingVertical: 7,
    minWidth: 40,
    alignItems: 'center',
  },
  ratingOption: {
    borderRadius: 10,
    borderWidth: 1,
    paddingHorizontal: 10,
    paddingVertical: 8,
  },
  scaleBox: {
    flex: 1,
    minWidth: '30%',
    borderRadius: 10,
    padding: 10,
    alignItems: 'center',
  },
  sourceRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingVertical: 8,
    borderTopWidth: StyleSheet.hairlineWidth,
  },
  successBubble: {
    width: 60,
    height: 60,
    borderRadius: 30,
    alignItems: 'center',
    justifyContent: 'center',
  },
  evalOption: {
    borderRadius: 14,
    borderWidth: 1.5,
    paddingHorizontal: 14,
    paddingVertical: 11,
  },
  submissionBox: { borderTopWidth: StyleSheet.hairlineWidth, paddingTop: 14, marginTop: 4 },
  chipWrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginBottom: 4 },
  peerChip: {
    borderRadius: 999,
    borderWidth: 1,
    paddingHorizontal: 12,
    paddingVertical: 7,
  },
  scoreInput: {
    borderRadius: 12,
    borderWidth: 1,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 13,
    maxWidth: 110,
  },
  commentInput: {
    borderRadius: 12,
    borderWidth: 1,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 13,
    minHeight: 76,
    textAlignVertical: 'top',
  },
  resultCard: {
    borderRadius: 12,
    borderWidth: 1,
    padding: 12,
  },
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(11,20,38,0.6)',
    justifyContent: 'flex-end',
  },
  modalCard: {
    width: '100%',
    maxWidth: 640,
    maxHeight: '92%',
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    borderWidth: 1,
    borderBottomWidth: 0,
    overflow: 'hidden',
  },
  modalHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingHorizontal: 16,
    paddingVertical: 14,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
});
