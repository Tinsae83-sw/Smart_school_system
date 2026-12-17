import { View } from 'react-native';

import { Badge, EmptyState, Icon, SectionHeader, StatusBadge, TText } from '@/components/student/ui';

import type { SectionProps } from '../context';
import { commonIcons } from '../icons';
import { formatDisplayDate, type Row } from '../shared';
import { InfoRow, ListCard, useStudentTheme } from '../ui';

export function ExamsSection({ ctx }: SectionProps) {
  const { colors } = useStudentTheme();
  const exams = ctx.records as Row[];

  return (
    <>
      <SectionHeader title="Exams" subtitle="Exams available to your teacher account." />
      {exams.length === 0 ? (
        <ListCard>
          <EmptyState icon={commonIcons.file} title="No exams found" message="No exams have been assigned or published for your account yet." />
        </ListCard>
      ) : (
        exams.map((exam) => {
          const subject =
            exam.subject?.subject_name ||
            (typeof exam.subject === 'string' ? exam.subject : exam.subject?.name) ||
            'Subject unavailable';
          return (
            <ListCard key={exam.exam_id || exam.id || String(exam.title || 'exam')}>
              <View style={{ flexDirection: 'row', alignItems: 'flex-start', gap: 12 }}>
                <View
                  style={{
                    width: 42,
                    height: 42,
                    borderRadius: 14,
                    backgroundColor: colors.primarySoft,
                    alignItems: 'center',
                    justifyContent: 'center',
                  }}>
                  <Icon {...commonIcons.file} size={19} color={colors.primaryDeep} />
                </View>
                <View style={{ flex: 1, minWidth: 0 }}>
                  <TText style={{ color: colors.text, fontSize: 15, fontWeight: '800' }} numberOfLines={2}>
                    {exam.title ? String(exam.title) : 'Untitled exam'}
                  </TText>
                  <TText style={{ color: colors.muted, fontSize: 12.5, marginTop: 3 }} numberOfLines={1}>
                    {subject}
                  </TText>
                  <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 7, marginTop: 9 }}>
                    <Badge tone="info">{formatDisplayDate(exam.exam_date)}</Badge>
                    <Badge tone="neutral">Max {exam.max_score == null ? '—' : String(exam.max_score)}</Badge>
                    {exam.status ? <StatusBadge value={exam.status} /> : null}
                  </View>
                </View>
              </View>
              <View style={{ marginTop: 10 }}>
                <InfoRow label="Exam date" value={formatDisplayDate(exam.exam_date)} />
                <InfoRow label="Maximum score" value={exam.max_score == null ? '—' : String(exam.max_score)} />
                {exam.description ? <InfoRow label="Description" value={String(exam.description)} /> : null}
              </View>
            </ListCard>
          );
        })
      )}
    </>
  );
}

