import { useState } from 'react';
import { ScrollView, Text, View } from 'react-native';

import { Badge, EmptyState, SectionHeader } from '@/components/student/ui';

import type { SectionProps } from '../context';
import { commonIcons } from '../icons';
import { useParentT } from '../i18n';
import {
  asArray,
  childName,
  conductTone,
  formatDisplayDate,
  periodLabel,
  type Row,
} from '../shared';
import { ChoiceChip, ListCard, useStudentTheme } from '../ui';

type ConductTab = 'conduct' | 'peer';

function conductLabel(grade: unknown, levels: Record<string, string>) {
  const value = String(grade ?? '').trim();
  return levels[value.toUpperCase()] ?? (value || '—');
}

/** Scores are averages of four criteria, so they can have several decimals. */
function peerScore(score: unknown) {
  return score === null || score === undefined ? '—' : Number(Number(score).toFixed(1));
}

export function ConductSection({ ctx }: SectionProps) {
  const { colors } = useStudentTheme();
  const t = useParentT();
  const co = t.conduct;
  const [activeTab, setActiveTab] = useState<ConductTab>('conduct');

  const conduct = ctx.records;
  const peerEvaluations = asArray<Row>(ctx.data?.peer_evaluations);
  const child = ctx.selectedChild;

  if (!ctx.selectedChildId || !child) {
    return (
      <View>
        <SectionHeader title={co.title} subtitle={co.selectChildSubtitle} />
        <ListCard>
          <EmptyState
            icon={commonIcons.users}
            title={co.noChildSelected}
            message={co.noLinkedChildren}
          />
        </ListCard>
      </View>
    );
  }

  return (
    <View>
      <SectionHeader
        title={co.title}
        subtitle={`${childName(child)} · ${child.class_name || ''}`}
      />

      {/* Tab toggle */}
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={{ gap: 8, paddingRight: 8, marginBottom: 14 }}>
        <ChoiceChip
          label={co.conductGrade}
          selected={activeTab === 'conduct'}
          onPress={() => setActiveTab('conduct')}
          icon={commonIcons.check}
        />
        <ChoiceChip
          label={co.peerEvaluations}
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
              <ListCard key={record.conduct_id}>
                <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12, marginBottom: record.notes ? 10 : 0 }}>
                  <View style={{ flex: 1, minWidth: 0 }}>
                    <Text style={{ color: colors.text, fontSize: 14.5, fontWeight: '800' }} numberOfLines={1}>
                      {periodLabel(record.term, record.academic_year)}
                    </Text>
                    {record.graded_at ? (
                      <Text style={{ color: colors.muted, fontSize: 12, marginTop: 2 }}>
                        {co.gradedOn.replace('{date}', formatDisplayDate(record.graded_at))}
                      </Text>
                    ) : null}
                  </View>
                  <Badge tone={conductTone(record.conduct)}>{conductLabel(record.conduct, co.levels)}</Badge>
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
                      {co.teacherNotes}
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
                title={co.noConductRecords}
                message={co.noConductRecordsMsg}
              />
            </ListCard>
          )}
        </View>
      )}

      {/* Peer evaluations */}
      {activeTab === 'peer' && (
        <View>
          {peerEvaluations.length > 0 ? (
            <>
              <Text style={{ color: colors.muted, fontSize: 12.5, lineHeight: 18, marginBottom: 12 }}>{co.peerIntro}</Text>
              {peerEvaluations.map((evaluation) => (
                <ListCard key={evaluation.evaluation_id}>
                  <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 10 }}>
                    <Text style={{ flex: 1, color: colors.text, fontSize: 14.5, fontWeight: '800' }} numberOfLines={2}>
                      {periodLabel(evaluation.term, evaluation.academic_year)}
                    </Text>
                    <Text style={{ color: colors.muted, fontSize: 12 }}>
                      {co.averagePeerScore}{' '}
                      <Text style={{ color: colors.success, fontSize: 16, fontWeight: '800' }}>
                        {peerScore(evaluation.average_score)}/10
                      </Text>
                    </Text>
                  </View>
                  <View style={{ gap: 8, marginTop: 12 }}>
                    {asArray<Row>(evaluation.results).map((result, index) => (
                      <View
                        key={index}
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
                            {result.is_anonymous ? co.anonymousClassmate : result.reviewer_name}
                          </Text>
                          {result.comments ? (
                            <Text style={{ color: colors.muted, fontSize: 12, marginTop: 3, lineHeight: 17 }}>
                              {result.comments}
                            </Text>
                          ) : null}
                        </View>
                        <Text style={{ color: colors.text, fontSize: 13, fontWeight: '800' }}>
                          {peerScore(result.score)}/10
                        </Text>
                      </View>
                    ))}
                  </View>
                </ListCard>
              ))}
            </>
          ) : (
            <ListCard>
              <EmptyState
                icon={commonIcons.users}
                title={co.noPeerEvaluations}
                message={co.noPeerEvaluationsMsg}
              />
            </ListCard>
          )}
        </View>
      )}
    </View>
  );
}
