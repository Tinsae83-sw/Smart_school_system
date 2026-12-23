import { useEffect, useMemo, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { useStudentTheme } from '@/components/student/theme';
import { Button, Card, EmptyState, Icon, SectionHeader, TText, TTextInput } from '@/components/student/ui';

import type { StudentSectionContext, SectionProps } from '../context';
import { commonIcons } from '../icons';
import { v, validateForm, type ValidationRules } from '@/lib/validation';
import { asArray, displayValue, formatDate, formatDisplayDate, letterGradeTone, type Row } from '../shared';

function StarRating({ value, size = 18 }: { value: number; size?: number }) {
  const { colors } = useStudentTheme();
  const rating = Number.isFinite(value) ? value : 4;
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 2 }}>
      {[1, 2, 3, 4, 5].map((star) => (
        <Icon
          key={star}
          {...commonIcons.star}
          size={size}
          color={rating >= star ? colors.gold : colors.borderStrong}
        />
      ))}
      <TText style={{ color: colors.text, fontSize: size * 0.75, fontWeight: '700', marginLeft: 6 }}>
        {rating}/5
      </TText>
    </View>
  );
}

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
  const [peerErrors, setPeerErrors] = useState<Record<string, string>>({});

  const peerRules: ValidationRules = {
    score: [v.required('Score'), v.number({ label: 'Score', min: 0, max: 10 })],
    comment: [v.maxLength(1000, 'Comments')],
  };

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
    const { isValid, errors } = validateForm({ score: reviewScore, comment: reviewComment }, peerRules);
    setPeerErrors(errors);
    if (!isValid) return;
    const score = Number(reviewScore);
    void ctx.saveAction(async () => {
      await ctx.request(`/student/peer-evaluations/${selectedEvalId}/submit`, 'POST', {
        reviewee_id: revieweeId,
        score,
        comments: reviewComment,
      });
      setRevieweeId(null);
      setReviewScore('');
      setReviewComment('');
      setPeerErrors({});
      setPeerResults(null);
    }, 'Review submitted successfully!');
  };

  return (
    <View>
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
                <TText style={{ color: colors.text, fontSize: 13.5, fontWeight: '700' }} numberOfLines={1}>
                  {displayValue(evaluation.title)}
                </TText>
                <TText style={{ color: colors.muted, fontSize: 11.5, marginTop: 3 }}>
                  Due {formatDate(evaluation.due_date)} · {displayValue(evaluation.status)}
                </TText>
              </Pressable>
            );
          })}

          {selectedEval ? (
            <Card>
              {questions.length > 0 ? (
                <View style={{ marginBottom: 12 }}>
                  <TText style={[styles.fieldLabel, { color: colors.muted }]}>EVALUATION CRITERIA</TText>
                  {questions.map((q, i) => (
                    <TText key={i} style={{ color: colors.text, fontSize: 12.5, lineHeight: 19, marginBottom: 3 }}>
                      • {q}
                    </TText>
                  ))}
                </View>
              ) : null}

              {displayValue(selectedEval.status).toUpperCase() === 'OPEN' ? (
                <View style={[styles.submissionBox, { borderTopColor: colors.border }]}>
                  <TText style={{ color: colors.text, fontSize: 13.5, fontWeight: '700', marginBottom: 10 }}>Evaluate a peer</TText>

                  <TText style={styles.fieldLabel}>Select peer</TText>
                  {reviewees.length === 0 ? (
                    <TText style={{ color: colors.muted, fontSize: 12, marginBottom: 10 }}>
                      No classmates available to evaluate for this form.
                    </TText>
                  ) : (
                    <View style={styles.chipWrap}>
                      {reviewees.map((peer) => {
                        const active = revieweeId === peer.id;
                        return (
                          <Pressable
                            key={peer.id}
                            onPress={() => setRevieweeId(active ? null : peer.id)}
                            style={[styles.peerChip, active ? { borderColor: colors.primary, backgroundColor: colors.primarySoft } : { borderColor: colors.border, backgroundColor: colors.surfaceAlt }]}>
                            <TText style={{ color: active ? colors.primaryDeep : colors.text, fontSize: 12, fontWeight: '600' }}>{peer.name}</TText>
                          </Pressable>
                        );
                      })}
                    </View>
                  )}

                  <TText style={styles.fieldLabel}>Score (0-10)</TText>
                  <TTextInput
                    value={reviewScore}
                    onChangeText={(value) => {
                      setReviewScore(value);
                      setPeerErrors((current) => {
                        if (!current.score) return current;
                        const next = { ...current };
                        delete next.score;
                        return next;
                      });
                    }}
                    keyboardType="numeric"
                    placeholder="0-10"
                    placeholderTextColor={colors.faint}
                    style={[styles.scoreInput, { color: colors.text, backgroundColor: colors.surfaceAlt, borderColor: peerErrors.score ? colors.dangerBorder : colors.border }]}
                  />
                  {peerErrors.score ? (
                    <TText style={{ color: colors.danger, fontSize: 11, marginTop: 4 }}>{peerErrors.score}</TText>
                  ) : null}

                  <TText style={styles.fieldLabel}>Comments</TText>
                  <TTextInput
                    value={reviewComment}
                    onChangeText={(value) => {
                      setReviewComment(value);
                      setPeerErrors((current) => {
                        if (!current.comment) return current;
                        const next = { ...current };
                        delete next.comment;
                        return next;
                      });
                    }}
                    multiline
                    maxLength={1000}
                    placeholder="Share your evaluation..."
                    placeholderTextColor={colors.faint}
                    style={[styles.commentInput, { color: colors.text, backgroundColor: colors.surfaceAlt, borderColor: peerErrors.comment ? colors.dangerBorder : colors.border }]}
                  />
                  {peerErrors.comment ? (
                    <TText style={{ color: colors.danger, fontSize: 11, marginTop: 4 }}>{peerErrors.comment}</TText>
                  ) : null}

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
                    <TText style={{ color: colors.text, fontSize: 13.5, fontWeight: '700' }}>Results (released)</TText>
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
                          <TText style={{ color: colors.text, fontSize: 13, fontWeight: '700' }}>From {displayValue(result.reviewer_name)}</TText>
                          <TText style={{ color: colors.muted, fontSize: 11.5, marginTop: 2 }}>Score: {displayValue(result.score)}/10</TText>
                          {result.comments ? (
                            <TText style={{ color: colors.text, fontSize: 12.5, marginTop: 6, lineHeight: 18 }}>{String(result.comments)}</TText>
                          ) : null}
                        </View>
                      ))}
                    </View>
                  ) : peerResults ? (
                    <TText style={{ color: colors.muted, fontSize: 12.5 }}>No results available for you yet.</TText>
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

export function ConductSection({ ctx }: SectionProps) {
  const { colors } = useStudentTheme();
  const conduct = asArray<Row>(ctx.records)[0] ?? null;
  const history = asArray<Row>(ctx.data?.history);

  const rating = conduct?.rating != null ? Number(conduct.rating) : 4;

  return (
    <View>
      <SectionHeader
        title="Conduct & Peer Evaluation"
        subtitle="View your conduct grade and participate in peer evaluations."
      />

      {/* Current conduct grade */}
      <Card style={{ marginBottom: 14 }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, marginBottom: 16 }}>
          <Icon ios="rosette" android="workspace_premium" size={22} color={colors.success} />
          <TText style={{ color: colors.text, fontSize: 16, fontWeight: '800' }}>Current Conduct Grade</TText>
        </View>

        {conduct ? (
          <>
            <View style={styles.gradeGrid}>
              <View style={[styles.gradeBox, { backgroundColor: colors.surfaceAlt, borderColor: colors.border }]}>
                <TText style={[styles.boxLabel, { color: colors.muted }]}>GRADE</TText>
                <View style={[styles.gradeCircle, gradeCircleStyle(colors, conduct.conduct)]}>
                  <TText style={{ color: '#FFFFFF', fontSize: 22, fontWeight: '800' }}>
                    {displayValue(conduct.conduct)}
                  </TText>
                </View>
              </View>
              <View style={[styles.gradeBox, { backgroundColor: colors.surfaceAlt, borderColor: colors.border }]}>
                <TText style={[styles.boxLabel, { color: colors.muted }]}>RATING</TText>
                <StarRating value={rating} />
              </View>
              <View style={[styles.gradeBox, { backgroundColor: colors.surfaceAlt, borderColor: colors.border }]}>
                <TText style={[styles.boxLabel, { color: colors.muted }]}>TERM</TText>
                <TText style={{ color: colors.text, fontSize: 15, fontWeight: '700' }}>Term {displayValue(conduct.term)}</TText>
              </View>
              <View style={[styles.gradeBox, { backgroundColor: colors.surfaceAlt, borderColor: colors.border }]}>
                <TText style={[styles.boxLabel, { color: colors.muted }]}>ACADEMIC YEAR</TText>
                <TText style={{ color: colors.text, fontSize: 15, fontWeight: '700' }}>{displayValue(conduct.academic_year)}</TText>
              </View>
            </View>
            {conduct.notes ? (
              <View style={{ marginTop: 12, borderRadius: 12, borderWidth: 1, borderColor: colors.successBorder, backgroundColor: colors.successSoft, padding: 14 }}>
                <TText style={{ color: colors.success, fontSize: 10.5, fontWeight: '800', letterSpacing: 0.8, marginBottom: 4 }}>
                  TEACHER REMARKS
                </TText>
                <TText style={{ color: colors.text, fontSize: 12.5, lineHeight: 18 }}>{String(conduct.notes)}</TText>
              </View>
            ) : null}
          </>
        ) : (
          <View style={{ alignItems: 'center', paddingVertical: 20 }}>
            <Icon ios="rosette" android="workspace_premium" size={40} color={colors.borderStrong} />
            <TText style={{ color: colors.muted, fontSize: 12.5, marginTop: 10, textAlign: 'center' }}>
              No conduct grade has been assigned yet.
            </TText>
          </View>
        )}
      </Card>

      {/* Conduct history */}
      {history.length > 0 ? (
        <Card style={{ marginBottom: 14 }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, marginBottom: 14 }}>
            <Icon ios="chart.line.uptrend.xyaxis" android="trending_up" size={20} color={colors.success} />
            <TText style={{ color: colors.text, fontSize: 16, fontWeight: '800' }}>Conduct History</TText>
          </View>
          <View style={{ gap: 10 }}>
            {history.map((entry, index) => (
              <View
                key={entry.conduct_id ?? index}
                style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 10, borderRadius: 12, backgroundColor: colors.surfaceAlt, borderWidth: 1, borderColor: colors.border, padding: 12 }}>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12, flex: 1, minWidth: 0 }}>
                  <View style={[styles.gradeCircleSmall, gradeCircleStyle(colors, entry.grade)]}>
                    <TText style={{ color: '#FFFFFF', fontSize: 14, fontWeight: '800' }}>{displayValue(entry.grade)}</TText>
                  </View>
                  <View style={{ flex: 1, minWidth: 0 }}>
                    <TText style={{ color: colors.text, fontSize: 13, fontWeight: '700' }} numberOfLines={1}>
                      Term {displayValue(entry.term)} - {displayValue(entry.academic_year)}
                    </TText>
                    <TText style={{ color: colors.muted, fontSize: 11, marginTop: 2 }}>
                      Graded: {formatDisplayDate(entry.graded_at)}
                    </TText>
                  </View>
                </View>
                <StarRating value={entry.rating != null ? Number(entry.rating) : 4} size={13} />
              </View>
            ))}
          </View>
        </Card>
      ) : null}

      {/* Peer evaluations */}
      <Card>
        <TText style={{ color: colors.text, fontSize: 16, fontWeight: '800', marginBottom: 14 }}>Peer Evaluations</TText>
        <PeerEvaluationsBlock ctx={ctx} />
      </Card>
    </View>
  );
}

function gradeCircleStyle(colors: ReturnType<typeof useStudentTheme>['colors'], grade: unknown) {
  switch (letterGradeTone(grade)) {
    case 'success':
      return { backgroundColor: colors.success };
    case 'primary':
      return { backgroundColor: colors.info };
    case 'warning':
      return { backgroundColor: colors.warning };
    case 'danger':
      return { backgroundColor: colors.danger };
    default:
      return { backgroundColor: colors.muted };
  }
}

const styles = StyleSheet.create({
  gradeGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  gradeBox: {
    flex: 1,
    minWidth: '45%',
    borderRadius: 14,
    borderWidth: 1,
    padding: 14,
    alignItems: 'flex-start',
  },
  boxLabel: { fontSize: 10, fontWeight: '800', letterSpacing: 0.8, marginBottom: 8, textTransform: 'uppercase' },
  gradeCircle: {
    width: 64,
    height: 64,
    borderRadius: 32,
    alignItems: 'center',
    justifyContent: 'center',
  },
  gradeCircleSmall: {
    width: 44,
    height: 44,
    borderRadius: 22,
    alignItems: 'center',
    justifyContent: 'center',
  },
  evalOption: {
    borderRadius: 14,
    borderWidth: 1.5,
    paddingHorizontal: 14,
    paddingVertical: 11,
  },
  fieldLabel: { fontSize: 11.5, fontWeight: '700', marginBottom: 6, marginTop: 10 },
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
});
