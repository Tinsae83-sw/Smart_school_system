import { useState } from 'react';
import { Linking, ScrollView, StyleSheet, Text, View } from 'react-native';

import {
  Avatar,
  Badge,
  Button,
  EmptyState,
  Icon,
  ProgressBar,
  SectionHeader,
} from '@/components/student/ui';

import type { SectionProps } from '../context';
import { commonIcons } from '../icons';
import { useParentT } from '../i18n';
import { asArray, childName, letterGradeTone, type Row } from '../shared';
import { ChoiceChip, ListCard, useStudentTheme } from '../ui';

type GradesTab = 'grades' | 'marks' | 'analysis' | 'predictions' | 'transcript';

function gradeTabs(t: ReturnType<typeof useParentT>): { key: GradesTab; label: string }[] {
  return [
    { key: 'grades', label: t.grades.tabs.gradesBySubject },
    { key: 'marks', label: t.grades.tabs.studentMarks },
    { key: 'analysis', label: t.grades.tabs.academicAnalysis },
    { key: 'predictions', label: t.grades.tabs.aiPredictions },
    { key: 'transcript', label: t.grades.tabs.transcript },
  ];
}

function getLetterGrade(score: number | null | undefined): string {
  if (score === null || score === undefined) return '—';
  if (score >= 90) return 'A';
  if (score >= 85) return 'A-';
  if (score >= 80) return 'B+';
  if (score >= 75) return 'B';
  if (score >= 70) return 'B-';
  if (score >= 65) return 'C+';
  if (score >= 60) return 'C';
  if (score >= 55) return 'C-';
  if (score >= 50) return 'D';
  return 'F';
}

function scoreTone(score: number | null | undefined) {
  if (score === null || score === undefined) return 'neutral' as const;
  if (score >= 80) return 'success' as const;
  if (score >= 65) return 'warning' as const;
  return 'danger' as const;
}

function riskTone(level: unknown) {
  const value = String(level || '').toUpperCase();
  if (value === 'LOW') return 'success' as const;
  if (value === 'MEDIUM') return 'warning' as const;
  if (value === 'HIGH') return 'danger' as const;
  return 'neutral' as const;
}

function gradeBarColor(letter: string, colors: ReturnType<typeof useStudentTheme>['colors']) {
  if (letter === 'A') return colors.success;
  if (letter === 'B') return colors.info;
  if (letter === 'C') return colors.warning;
  return colors.danger;
}

export function GradesSection({ ctx }: SectionProps) {
  const { colors } = useStudentTheme();
  const t = useParentT();
  const g = t.grades;
  const c = t.common;
  const [activeSection, setActiveSection] = useState<GradesTab>('grades');

  const child = ctx.selectedChild;

  // The /grades endpoint returns either an array or { assignment_grades, student_marks }.
  const gradesPayload = ctx.data?.grades as Row | Row[] | undefined;
  const grades: Row[] = Array.isArray(gradesPayload)
    ? gradesPayload
    : asArray<Row>((gradesPayload as Row | undefined)?.assignment_grades);
  const studentMarks: Row[] = Array.isArray(gradesPayload)
    ? []
    : asArray<Row>((gradesPayload as Row | undefined)?.student_marks);
  const performance = (ctx.data?.grade_distribution ?? null) as Row | null;
  const transcript = (ctx.data?.transcript ?? null) as Row | null;

  const gradedAssignments = grades.filter((g) => g.score !== null && g.score !== undefined);
  const averageScore = gradedAssignments.length
    ? Math.round(gradedAssignments.reduce((sum, g) => sum + Number(g.score), 0) / gradedAssignments.length)
    : 0;

  const markColumns: { key: string; label: string }[] = [
    { key: 'test', label: g.colTest },
    { key: 'mid', label: g.colMid },
    { key: 'final', label: g.colFinal },
    { key: 'assignment', label: g.colAssignment },
    { key: 'other', label: g.colOther },
  ];

  if (!ctx.selectedChildId || !child) {
    return (
      <View>
        <SectionHeader title={g.title} subtitle={g.selectChildSubtitle} />
        <ListCard>
          <EmptyState
            icon={commonIcons.users}
            title={g.noChildSelected}
            message={g.noLinkedChildren}
          />
        </ListCard>
      </View>
    );
  }

  return (
    <View>
      {/* Student information card */}
      <ListCard>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
          <Avatar name={childName(child)} size={52} />
          <View style={{ flex: 1, minWidth: 0 }}>
            <Text style={{ color: colors.text, fontSize: 17, fontWeight: '800' }} numberOfLines={1}>
              {childName(child)}
            </Text>
            <Text style={{ color: colors.muted, fontSize: 12, marginTop: 2 }}>
              {c.studentId} {String(child.student_number ?? child.student_id ?? 'N/A')}
            </Text>
            <Text style={{ color: colors.muted, fontSize: 12 }} numberOfLines={1}>
              {child.class_name || c.classNotAssigned}
              {child.school_name ? ` · ${child.school_name}` : ''}
            </Text>
          </View>
          <Badge tone="success">{c.registered}</Badge>
        </View>
      </ListCard>

      <SectionHeader
        title={g.title}
        subtitle={`${childName(child)} · ${child.class_name || ''}`}
      />

      {/* Section tabs */}
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={{ gap: 8, paddingRight: 8, marginBottom: 14 }}>
        {gradeTabs(t).map((tab) => (
          <ChoiceChip
            key={tab.key}
            label={tab.label}
            selected={activeSection === tab.key}
            onPress={() => setActiveSection(tab.key)}
            icon={commonIcons.chart}
          />
        ))}
      </ScrollView>

      {/* Student Marks */}
      {activeSection === 'marks' && (
        <ListCard>
          <View style={{ marginBottom: 12 }}>
            <Text style={{ color: colors.text, fontSize: 15, fontWeight: '800' }}>{g.tabs.studentMarks}</Text>
            <Text style={{ color: colors.muted, fontSize: 11.5, marginTop: 2 }}>
              {g.studentMarksDesc}
            </Text>
          </View>
          {studentMarks.length > 0 ? (
            studentMarks.map((mark, index) => {
              const total = mark.total ?? markColumns.reduce((sum, col) => sum + Number(mark[col.key] || 0), 0);
              const average = Number(total) / 5;
              const letterGrade = mark.letter_grade || getLetterGrade(average);
              return (
                <View
                  key={mark.subject_id ?? mark.subject ?? index}
                  style={{
                    borderTopWidth: index === 0 ? 0 : StyleSheet.hairlineWidth,
                    borderTopColor: colors.border,
                    paddingVertical: 12,
                  }}>
                  <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 10 }}>
                    <View style={{ flex: 1, minWidth: 0 }}>
                      <Text style={{ color: colors.text, fontSize: 13.5, fontWeight: '700' }} numberOfLines={1}>
                        {mark.subject}
                      </Text>
                      <Text style={{ color: colors.faint, fontSize: 11 }} numberOfLines={1}>
                        {mark.class_name}
                      </Text>
                    </View>
                    {Number(total) > 0 ? (
                      <Badge tone={letterGradeTone(letterGrade)}>{letterGrade}</Badge>
                    ) : null}
                  </View>
                  <View style={{ flexDirection: 'row', marginTop: 10, gap: 6 }}>
                    {markColumns.map((col) => {
                      const value = Number(mark[col.key] || 0);
                      return (
                        <View
                          key={col.key}
                          style={{
                            flex: 1,
                            alignItems: 'center',
                            borderRadius: 10,
                            borderWidth: 1,
                            borderColor: colors.border,
                            backgroundColor: colors.surface,
                            paddingVertical: 7,
                          }}>
                          <Text style={{ color: colors.faint, fontSize: 9.5, fontWeight: '700' }}>{col.label}</Text>
                          <Text style={{ color: value > 0 ? colors.text : colors.faint, fontSize: 13, fontWeight: '800', marginTop: 2 }}>
                            {value > 0 ? value : '-'}
                          </Text>
                        </View>
                      );
                    })}
                  </View>
                  <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: 10 }}>
                    <Text style={{ color: colors.muted, fontSize: 11.5, fontWeight: '600' }}>{c.total}</Text>
                    <Text style={{ color: Number(total) > 0 ? colors.text : colors.faint, fontSize: 14, fontWeight: '800' }}>
                      {Number(total) > 0 ? Number(total).toFixed(1) : '-'}
                    </Text>
                  </View>
                </View>
              );
            })
          ) : (
            <EmptyState
              icon={commonIcons.chart}
              title={g.noStudentMarks}
              message={g.noStudentMarksMsg}
            />
          )}
        </ListCard>
      )}

      {/* Grades by Subject */}
      {activeSection === 'grades' && (
        <View>
          {/* Overall average */}
          <ListCard>
            <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 10 }}>
              <Text style={{ color: colors.text, fontSize: 14.5, fontWeight: '800', flex: 1 }}>{g.overallAverage}</Text>
              <Badge tone={scoreTone(averageScore)}>{averageScore}% ({getLetterGrade(averageScore)})</Badge>
            </View>
          </ListCard>

          {grades.length > 0 ? (
            grades.map((grade) => (
              <ListCard key={grade.submission_id ?? grade.assignment_title}>
                <View style={{ flexDirection: 'row', alignItems: 'flex-start', gap: 12 }}>
                  <View style={{ flex: 1, minWidth: 0 }}>
                    <Text style={{ color: colors.text, fontSize: 14.5, fontWeight: '800' }} numberOfLines={2}>
                      {grade.assignment_title}
                    </Text>
                    <View style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 8, marginTop: 8 }}>
                      {grade.score !== null && grade.score !== undefined ? (
                        <Text style={{ color: colors.muted, fontSize: 12 }}>
                          {g.score} <Text style={{ color: colors.text, fontWeight: '800' }}>{grade.score}</Text>
                        </Text>
                      ) : null}
                      {grade.grade ? <Badge tone={letterGradeTone(grade.grade)}>{grade.grade}</Badge> : null}
                      {grade.is_late ? <Badge tone="danger">{g.late}</Badge> : null}
                      {grade.status ? <Text style={{ color: colors.faint, fontSize: 11.5 }}>{grade.status}</Text> : null}
                    </View>
                  </View>
                  <View
                    style={{
                      minWidth: 64,
                      alignItems: 'center',
                      borderRadius: 14,
                      borderWidth: 1,
                      borderColor: colors.border,
                      backgroundColor: colors.surfaceAlt,
                      paddingVertical: 8,
                      paddingHorizontal: 10,
                    }}>
                    <Text style={{ color: colors.text, fontSize: 20, fontWeight: '800' }}>
                      {grade.score ?? '—'}
                    </Text>
                    <Text style={{ color: colors.muted, fontSize: 10.5, fontWeight: '700' }}>
                      {getLetterGrade(grade.score)}
                    </Text>
                  </View>
                </View>

                {/* Teacher feedback */}
                {grade.feedback ? (
                  <View
                    style={{
                      marginTop: 12,
                      borderRadius: 12,
                      borderWidth: 1,
                      borderColor: colors.infoBorder,
                      backgroundColor: colors.infoSoft,
                      padding: 12,
                      flexDirection: 'row',
                      gap: 8,
                    }}>
                    <Icon ios="bubble.left" android="chat" size={16} color={colors.info} />
                    <View style={{ flex: 1 }}>
                      <Text style={{ color: colors.info, fontSize: 10.5, fontWeight: '800', letterSpacing: 0.6 }}>
                        {g.teacherFeedback}
                      </Text>
                      <Text style={{ color: colors.text, fontSize: 12.5, lineHeight: 18, marginTop: 3 }}>
                        {grade.feedback}
                      </Text>
                    </View>
                  </View>
                ) : null}
              </ListCard>
            ))
          ) : (
            <ListCard>
              <EmptyState
                icon={commonIcons.chart}
                title={g.noGradeRecords}
                message={g.noGradeRecordsMsg}
              />
            </ListCard>
          )}
        </View>
      )}

      {/* Academic Analysis */}
      {activeSection === 'analysis' && (
        <View>
          <ListCard>
            <Text style={{ color: colors.text, fontSize: 14.5, fontWeight: '800', marginBottom: 10 }}>
              {g.performanceTrends}
            </Text>

            {/* Strengths */}
            <View
              style={{
                borderRadius: 14,
                borderWidth: 1,
                borderColor: colors.successBorder,
                backgroundColor: colors.successSoft,
                padding: 14,
                marginBottom: 10,
              }}>
              <Text style={{ color: colors.success, fontSize: 13.5, fontWeight: '800', marginBottom: 8 }}>
                {g.strengths}
              </Text>
              {gradedAssignments.filter((g) => Number(g.score) >= 80).length > 0 ? (
                gradedAssignments
                  .filter((g) => Number(g.score) >= 80)
                  .map((g) => (
                    <View key={g.submission_id} style={{ flexDirection: 'row', justifyContent: 'space-between', paddingVertical: 3 }}>
                      <Text style={{ color: colors.text, fontSize: 12.5, flex: 1 }} numberOfLines={1}>
                        {g.assignment_title}
                      </Text>
                      <Text style={{ color: colors.success, fontSize: 12.5, fontWeight: '800' }}>{g.score}%</Text>
                    </View>
                  ))
              ) : (
                <Text style={{ color: colors.muted, fontSize: 12.5 }}>{g.noHighScores}</Text>
              )}
            </View>

            {/* Weaknesses */}
            <View
              style={{
                borderRadius: 14,
                borderWidth: 1,
                borderColor: colors.warningBorder,
                backgroundColor: colors.warningSoft,
                padding: 14,
              }}>
              <Text style={{ color: colors.warning, fontSize: 13.5, fontWeight: '800', marginBottom: 8 }}>
                {g.areasForImprovement}
              </Text>
              {gradedAssignments.filter((g) => Number(g.score) < 70).length > 0 ? (
                gradedAssignments
                  .filter((g) => Number(g.score) < 70)
                  .map((g) => (
                    <View key={g.submission_id} style={{ flexDirection: 'row', justifyContent: 'space-between', paddingVertical: 3 }}>
                      <Text style={{ color: colors.text, fontSize: 12.5, flex: 1 }} numberOfLines={1}>
                        {g.assignment_title}
                      </Text>
                      <Text style={{ color: colors.warning, fontSize: 12.5, fontWeight: '800' }}>{g.score}%</Text>
                    </View>
                  ))
              ) : (
                <Text style={{ color: colors.muted, fontSize: 12.5 }}>{g.noLowScores}</Text>
              )}
            </View>
          </ListCard>

          {/* Grade distribution */}
          <ListCard>
            <Text style={{ color: colors.text, fontSize: 14.5, fontWeight: '800', marginBottom: 12 }}>
              {g.gradeDistribution}
            </Text>
            {['A', 'B', 'C', 'D', 'F'].map((letter) => {
              const count = gradedAssignments.filter((g) => getLetterGrade(g.score).startsWith(letter)).length;
              const percentage = gradedAssignments.length ? (count / gradedAssignments.length) * 100 : 0;
              return (
                <View key={letter} style={{ flexDirection: 'row', alignItems: 'center', gap: 10, marginBottom: 8 }}>
                  <Text style={{ color: colors.text, fontSize: 13, fontWeight: '800', width: 18 }}>{letter}</Text>
                  <View style={{ flex: 1 }}>
                    <ProgressBar value={Math.max(percentage, 2)} color={gradeBarColor(letter, colors)} height={12} />
                  </View>
                  <Text style={{ color: colors.muted, fontSize: 12, fontWeight: '700', width: 22, textAlign: 'right' }}>
                    {count}
                  </Text>
                </View>
              );
            })}
          </ListCard>
        </View>
      )}

      {/* AI Performance Predictions */}
      {activeSection === 'predictions' && (
        <View>
          {performance ? (
            <View>
              <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 10 }}>
                <View style={[cardStatStyle, { backgroundColor: colors.surface, borderColor: colors.border }]}>
                  <Text style={[cardStatLabel, { color: colors.muted }]}>{g.predictedFinalGrade}</Text>
                  <Text style={{ color: colors.text, fontSize: 30, fontWeight: '800', marginTop: 6 }} numberOfLines={1}>
                    {performance.predicted_grade ?? '—'}
                  </Text>
                </View>
                <View style={[cardStatStyle, { backgroundColor: colors.surface, borderColor: colors.border }]}>
                  <Text style={[cardStatLabel, { color: colors.muted }]}>{g.riskLevel}</Text>
                  <View style={{ marginTop: 8 }}>
                    <Badge tone={riskTone(performance.risk_level)}>{performance.risk_level ?? '—'}</Badge>
                  </View>
                </View>
                <View style={[cardStatStyle, { backgroundColor: colors.surface, borderColor: colors.border }]}>
                  <Text style={[cardStatLabel, { color: colors.muted }]}>{g.averageScore}</Text>
                  <Text style={{ color: colors.text, fontSize: 30, fontWeight: '800', marginTop: 6 }}>
                    {performance.average_score ?? '—'}%
                  </Text>
                </View>
              </View>

              <ListCard>
                <View style={{ flexDirection: 'row', gap: 10 }}>
                  <View
                    style={{
                      width: 38,
                      height: 38,
                      borderRadius: 12,
                      backgroundColor: colors.primarySoft,
                      alignItems: 'center',
                      justifyContent: 'center',
                    }}>
                    <Icon ios="lightbulb" android="lightbulb" size={18} color={colors.primary} />
                  </View>
                  <View style={{ flex: 1 }}>
                    <Text style={{ color: colors.text, fontSize: 14, fontWeight: '800' }}>{g.aiRecommendation}</Text>
                    <Text style={{ color: colors.muted, fontSize: 12.5, lineHeight: 18, marginTop: 4 }}>
                      {performance.recommendation}
                    </Text>
                  </View>
                </View>
              </ListCard>

              <ListCard>
                <Text style={{ color: colors.text, fontSize: 14, fontWeight: '800', marginBottom: 10 }}>
                  {g.attendanceImpact}
                </Text>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
                  <View style={{ flex: 1 }}>
                    <ProgressBar
                      value={Number(performance.attendance_rate) || 0}
                      color={
                        Number(performance.attendance_rate) >= 90
                          ? colors.success
                          : Number(performance.attendance_rate) >= 75
                            ? colors.warning
                            : colors.danger
                      }
                      height={10}
                    />
                  </View>
                  <Text style={{ color: colors.text, fontSize: 13, fontWeight: '800' }}>
                    {performance.attendance_rate ?? '—'}%
                  </Text>
                </View>
                <Text style={{ color: colors.faint, fontSize: 11, marginTop: 8 }}>
                  {g.attendanceImpactDesc}
                </Text>
              </ListCard>
            </View>
          ) : (
            <ListCard>
              <EmptyState
                icon={commonIcons.sparkles}
                title={g.noPredictions}
                message={g.noPredictionMsg}
              />
            </ListCard>
          )}
        </View>
      )}

      {/* Official Transcript */}
      {activeSection === 'transcript' && (
        <ListCard>
          <View style={{ flexDirection: 'row', alignItems: 'flex-start', justifyContent: 'space-between', gap: 10, marginBottom: 14 }}>
            <View style={{ flex: 1 }}>
              <Text style={{ color: colors.text, fontSize: 15, fontWeight: '800' }}>{g.officialTranscript}</Text>
              <Text style={{ color: colors.muted, fontSize: 12, marginTop: 3, lineHeight: 17 }}>
                {g.transcriptDesc.replace('{name}', childName(child))}
              </Text>
            </View>
            {transcript?.pdf_url ? (
              <Button
                label={g.downloadPdf}
                icon={commonIcons.download}
                onPress={() => void Linking.openURL(String(transcript.pdf_url))}
                style={{ minHeight: 42, paddingHorizontal: 14 }}
              />
            ) : null}
          </View>

          <View
            style={{
              borderRadius: 14,
              borderWidth: 1.5,
              borderStyle: 'dashed',
              borderColor: colors.borderStrong,
              backgroundColor: colors.surfaceAlt,
              paddingVertical: 28,
              alignItems: 'center',
            }}>
            <Icon ios="doc.text" android="description" size={40} color={colors.faint} />
            <Text style={{ color: colors.muted, fontSize: 13.5, fontWeight: '700', marginTop: 10 }}>
              {g.transcriptDocument}
            </Text>
            <Text style={{ color: colors.faint, fontSize: 12, marginTop: 2 }}>
              {childName(child)} · {child.class_name || ''}
            </Text>
            <Text style={{ color: transcript?.pdf_url ? colors.success : colors.faint, fontSize: 12, marginTop: 8 }}>
              {transcript?.pdf_url
                ? g.clickDownload
                : g.transcriptNotGenerated}
            </Text>
          </View>
        </ListCard>
      )}
    </View>
  );
}

const cardStatStyle = {
  flex: 1,
  minWidth: '30%',
  borderRadius: 16,
  borderWidth: 1,
  padding: 14,
  alignItems: 'center' as const,
};

const cardStatLabel = {
  fontSize: 9.5,
  fontWeight: '800' as const,
  letterSpacing: 0.6,
  textAlign: 'center' as const,
};
