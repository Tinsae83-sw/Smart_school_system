import { Pressable, Text } from 'react-native';

import type { SectionProps } from '@/features/teacher/context';
import { studentName, type Row } from '@/features/teacher/shared';
import { teacherApi } from '@/lib/teacher-api';

import { ClassPicker } from '../ClassPicker';
import { teacherStyles as styles } from '../styles';
import { Panel, PrimaryButton, ReportData } from '../ui';

export function ReportsSection({ ctx }: SectionProps) {
  return (
    <>
      <ClassPicker ctx={ctx} />
      <Panel>
        <Text style={styles.panelTitle}>Class report</Text>
        <PrimaryButton
          label={ctx.saving ? 'Generating…' : 'Generate class report'}
          disabled={ctx.saving || !ctx.classId}
          onPress={() =>
            void ctx.saveAction(async () => {
              ctx.setData(await teacherApi<Row>(`/teacher/reports/class/${ctx.classId}`, ctx.token!));
            }, 'Class report ready.')
          }
        />
        {ctx.data ? <ReportData value={ctx.data} /> : null}
      </Panel>
      <Panel>
        <Text style={styles.panelTitle}>Student report</Text>
        {ctx.students.map((student) => (
          <Pressable
            key={student.student_id}
            onPress={() => ctx.setSelectedContactId(student.student_id)}
            style={[styles.listRow, ctx.selectedContactId === student.student_id && styles.selectedRow]}>
            <Text style={[styles.rowTitle, styles.flex]}>{studentName(student)}</Text>
            <Text style={styles.tealText}>View</Text>
          </Pressable>
        ))}
        {ctx.selectedContactId ? (
          <PrimaryButton
            label={ctx.saving ? 'Generating…' : 'Generate selected student report'}
            disabled={ctx.saving}
            onPress={() =>
              void ctx.saveAction(async () => {
                ctx.setData(await teacherApi<Row>(`/teacher/reports/student/${ctx.selectedContactId}`, ctx.token!));
              }, 'Student report ready.')
            }
          />
        ) : <Text style={styles.muted}>Select a student to generate an individual report.</Text>}
        {ctx.data ? <ReportData value={ctx.data} /> : null}
      </Panel>
    </>
  );
}
