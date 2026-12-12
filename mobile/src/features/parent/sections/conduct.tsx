import { useState } from 'react';
import { ScrollView, Text, View } from 'react-native';

import { Badge, EmptyState, SectionHeader } from '@/components/student/ui';

import type { SectionProps } from '../context';
import { commonIcons } from '../icons';
import { asArray, childName, formatDate, type Row } from '../shared';
import { ChoiceChip, ListCard, useStudentTheme } from '../ui';

type ConductTab = 'conduct' | 'peer';

function conductTone(grade: unknown) {
  const value = String(grade || '').trim().toUpperCase();
  if (value.startsWith('A')) return 'success' as const;
  if (value.startsWith('B')) return 'primary' as const;
  if (value.startsWith('C')) return 'warning' as const;
  return 'danger' as const;
}

function peerEvaluationsOf(data: Row | null): Row[] {
  if (!data) return [];
  const payload = (data.peer_evaluations ?? data.evaluations ?? data) as Row | Row[];
  return asArray<Row>(payload);
}

export function ConductSection({ ctx }: SectionProps) {
  const { colors } = useStudentTheme();
  const [activeTab, setActiveTab] = useState<ConductTab>('conduct');

  const conduct = ctx.records;
  const peerEvaluations = peerEvaluationsOf(ctx.data);
  const child = ctx.selectedChild;

  if (!ctx.selectedChildId || !child) {
    return (
      <View>
        <SectionHeader title="Conduct & Peer Evaluations" subtitle="Select a linked child to view records" />
        <ListCard>
          <EmptyState
            icon={commonIcons.users}
            title="No child selected"
            message="No linked children found. Ask your school administrator to link your account to a student."
          />
        </ListCard>
      </View>
    );
  }

  return (
    <View>
      <SectionHeader
        title="Conduct & Peer Evaluations"
        subtitle={`${childName(child)} · ${child.class_name || ''}`}
      />

      {/* Tab toggle */}
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={{ gap: 8, paddingRight: 8, marginBottom: 14 }}>
        <ChoiceChip
          label="Conduct Grade"
          selected={activeTab === 'conduct'}
          onPress={() => setActiveTab('conduct')}
          icon={commonIcons.check}
        />
        <ChoiceChip
          label="Peer Evaluations"
          selected={activeTab === 'peer'}
          onPress={() => setActiveTab('peer')}
          icon={commonIcons.users}
        />
      </ScrollView>

      {/* Conduct grade */}
      {activeTab === 'conduct' && (
        <View>
          {conduct.length > 0 ? (
            conduct.map((record) => (
              <ListCard key={`${record.student_id}-${record.class_id}`}>
                <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12, marginBottom: record.notes ? 10 : 0 }}>
                  <View style={{ flex: 1, minWidth: 0 }}>
                    <Text style={{ color: colors.text, fontSize: 14.5, fontWeight: '800' }} numberOfLines={1}>
                      {record.student_name}
                    </Text>
                    <Text style={{ color: colors.muted, fontSize: 12, marginTop: 2 }}>
                      Class ID: {record.class_id}
                    </Text>
                  </View>
                  <Badge tone={conductTone(record.conduct)}>{record.conduct ?? '—'}</Badge>
                </View>
                {record.notes ? (
                  <View
                    style={{
                      borderRadius: 12,
                      backgroundColor: colors.surfaceAlt,
                      padding: 12,
                      marginTop: 4,
                    }}>
                    <Text style={{ color: colors.muted, fontSize: 10, fontWeight: '800', letterSpacing: 0.6, marginBottom: 4 }}>
                      TEACHER NOTES
                    </Text>
                    <Text style={{ color: colors.text, fontSize: 12.5, lineHeight: 18 }}>{record.notes}</Text>
                  </View>
                ) : null}
              </ListCard>
            ))
          ) : (
            <ListCard>
              <EmptyState
                icon={commonIcons.check}
                title="No conduct records"
                message="No conduct records available."
              />
            </ListCard>
          )}
        </View>
      )}

      {/* Peer evaluations */}
      {activeTab === 'peer' && (
        <View>
          {peerEvaluations.length > 0 ? (
            peerEvaluations.map((evaluation) => {
              const results = asArray<Row>(evaluation.results);
              const questions = asArray<string>(evaluation.questions);
              const released = Boolean(evaluation.released);
              const average = results.length
                ? (results.reduce((sum, r) => sum + Number(r.score || 0), 0) / results.length).toFixed(1)
                : null;
              return (
                <ListCard key={evaluation.evaluation_id ?? evaluation.title}>
                  <View style={{ flexDirection: 'row', alignItems: 'flex-start', justifyContent: 'space-between', gap: 10, marginBottom: 10 }}>
                    <View style={{ flex: 1, minWidth: 0 }}>
                      <Text style={{ color: colors.text, fontSize: 14.5, fontWeight: '800' }} numberOfLines={2}>
                        {evaluation.title}
                      </Text>
                      <View style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 8, marginTop: 6 }}>
                        {evaluation.due_date ? (
                          <Text style={{ color: colors.muted, fontSize: 12 }}>Due: {formatDate(evaluation.due_date)}</Text>
                        ) : null}
                        <Badge tone={evaluation.status === 'OPEN' ? 'info' : 'neutral'}>{evaluation.status ?? '—'}</Badge>
                      </View>
                    </View>
                    {released ? (
                      <Badge tone="success">Results Released</Badge>
                    ) : (
                      <Badge tone="warning">Pending Release</Badge>
                    )}
                  </View>

                  {questions.length > 0 ? (
                    <View style={{ marginBottom: 10 }}>
                      <Text style={{ color: colors.muted, fontSize: 10, fontWeight: '800', letterSpacing: 0.6, marginBottom: 6 }}>
                        EVALUATION CRITERIA
                      </Text>
                      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
                        {questions.map((question, i) => (
                          <View
                            key={i}
                            style={{
                              borderRadius: 8,
                              backgroundColor: colors.surfaceAlt,
                              paddingHorizontal: 10,
                              paddingVertical: 5,
                            }}>
                            <Text style={{ color: colors.muted, fontSize: 11.5 }}>{question}</Text>
                          </View>
                        ))}
                      </View>
                    </View>
                  ) : null}

                  {/* Results only when released */}
                  {released && results.length > 0 ? (
                    <View>
                      <Text style={{ color: colors.muted, fontSize: 10, fontWeight: '800', letterSpacing: 0.6, marginBottom: 8 }}>
                        PEER FEEDBACK
                      </Text>
                      <View style={{ gap: 8 }}>
                        {results.map((result, i) => (
                          <View
                            key={i}
                            style={{
                              borderRadius: 12,
                              backgroundColor: colors.surfaceAlt,
                              padding: 12,
                              flexDirection: 'row',
                              alignItems: 'center',
                              gap: 10,
                            }}>
                            <View style={{ flex: 1, minWidth: 0 }}>
                              <Text style={{ color: colors.text, fontSize: 12.5, fontWeight: '700' }} numberOfLines={2}>
                                Review by <Text style={{ color: colors.success }}>{result.reviewer_name}</Text>
                              </Text>
                              {result.comments ? (
                                <Text style={{ color: colors.muted, fontSize: 12, marginTop: 3, lineHeight: 17 }}>
                                  “{result.comments}”
                                </Text>
                              ) : null}
                            </View>
                            <View
                              style={{
                                minWidth: 52,
                                alignItems: 'center',
                                borderRadius: 12,
                                backgroundColor: colors.successSoft,
                                paddingVertical: 8,
                              }}>
                              <Text style={{ color: colors.success, fontSize: 16, fontWeight: '800' }}>{result.score}</Text>
                              <Text style={{ color: colors.success, fontSize: 10, fontWeight: '700' }}>/10</Text>
                            </View>
                          </View>
                        ))}
                      </View>

                      <View
                        style={{
                          marginTop: 10,
                          borderRadius: 12,
                          borderWidth: 1,
                          borderColor: colors.successBorder,
                          backgroundColor: colors.successSoft,
                          padding: 12,
                          flexDirection: 'row',
                          alignItems: 'center',
                          justifyContent: 'space-between',
                        }}>
                        <Text style={{ color: colors.success, fontSize: 12.5, fontWeight: '700' }}>Average Peer Score</Text>
                        <Text style={{ color: colors.success, fontSize: 18, fontWeight: '800' }}>{average}/10</Text>
                      </View>
                    </View>
                  ) : !released ? (
                    <View
                      style={{
                        marginTop: 10,
                        borderRadius: 12,
                        borderWidth: 1,
                        borderColor: colors.warningBorder,
                        backgroundColor: colors.warningSoft,
                        padding: 12,
                      }}>
                      <Text style={{ color: colors.warning, fontSize: 12.5, textAlign: 'center' }}>
                        Peer evaluation results have not been released by the teacher yet.
                      </Text>
                    </View>
                  ) : null}
                </ListCard>
              );
            })
          ) : (
            <ListCard>
              <EmptyState
                icon={commonIcons.users}
                title="No peer evaluations"
                message="No peer evaluations available."
              />
            </ListCard>
          )}
        </View>
      )}
    </View>
  );
}
