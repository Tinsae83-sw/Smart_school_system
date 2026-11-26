import { Pressable, Switch, Text, View } from 'react-native';

import type { SectionProps } from '@/features/teacher/context';
import { asArray, attendanceStatuses, displayValue, type Row } from '@/features/teacher/shared';
import { teacherApi } from '@/lib/teacher-api';

import { ClassPicker } from '../ClassPicker';
import { teacherStyles as styles } from '../styles';
import { Empty, Field, Panel, PickerChips, PrimaryButton, ReportData } from '../ui';

export function AttendanceSection({ ctx }: SectionProps) {
  const {
    attendanceDate,
    setAttendanceDate,
    allowStudentMark,
    attendanceLocked,
    giveAttendanceMark,
    attendanceMarkValue,
    attendanceStatusesByStudent,
    setAttendanceStatusesByStudent,
    records,
    setRecords,
    saving,
    saveAction,
    request,
    selectedClassSubjectId,
    classId,
    token,
    handleError,
    historyDate,
    setHistoryDate,
    recordedAttendanceDates,
    setRecordedAttendanceDates,
    attendanceSummary,
    historyStudentFilter,
    setHistoryStudentFilter,
    historyStatusFilter,
    setHistoryStatusFilter,
    historyRecords,
    setHistoryRecords,
    setSaving,
    setAllowStudentMark,
    setAttendanceLocked,
    setGiveAttendanceMark,
  } = ctx;

  return (
    <>
      <ClassPicker ctx={ctx} />
      <Panel>
        <Field
          label="Attendance date (YYYY-MM-DD)"
          value={attendanceDate}
          onChangeText={setAttendanceDate}
          placeholder="2026-09-01"
        />
        <View style={styles.switchRow}>
          <View style={styles.flex}>
            <Text style={styles.rowTitle}>Allow student self-marking</Text>
            <Text style={styles.muted}>Enable attendance check-in for this class and date.</Text>
          </View>
          <Switch
            value={allowStudentMark}
            disabled={attendanceLocked || new Date(`${attendanceDate}T00:00:00`) > new Date()}
            onValueChange={(value) => {
              setAllowStudentMark(value);
              void saveAction(
                () =>
                  request('/teacher/attendance/session/toggle', 'POST', {
                    class_id: selectedClassSubjectId,
                    date: attendanceDate,
                    allow_student_mark: value,
                  }).then(() => undefined),
                'Attendance session updated.',
              );
            }}
            trackColor={{ true: '#0F5257' }}
          />
        </View>
        <View style={styles.switchRow}>
          <View style={styles.flex}>
            <Text style={styles.rowTitle}>Award attendance marks</Text>
            <Text style={styles.muted}>Add the configured mark value for present students.</Text>
          </View>
          <Switch
            value={giveAttendanceMark}
            disabled={attendanceLocked}
            onValueChange={setGiveAttendanceMark}
            trackColor={{ true: '#0F5257' }}
          />
        </View>
        {giveAttendanceMark ? (
          <Field
            label="Mark value"
            value={attendanceMarkValue}
            onChangeText={ctx.setAttendanceMarkValue}
            keyboardType="decimal-pad"
          />
        ) : null}
        {attendanceLocked ? (
          <Text style={styles.muted}>Attendance for this date has been finalized and is read-only.</Text>
        ) : null}
      </Panel>
      <Panel>
        <Text style={styles.panelTitle}>Mark attendance · {records.length} students</Text>
        {records.length ? (
          <View style={styles.buttonRow}>
            {['PRESENT', 'ABSENT'].map((status) => (
              <PrimaryButton
                key={status}
                label={`Mark all ${status.toLowerCase()}`}
                secondary
                disabled={attendanceLocked}
                onPress={() => {
                  setAttendanceStatusesByStudent(
                    Object.fromEntries(records.map((row) => [row.student_id, status])),
                  );
                }}
              />
            ))}
          </View>
        ) : null}
        {records.length ? (
          records.map((entry) => {
            const id = Number(entry.student_id);
            const status = attendanceStatusesByStudent[id] || entry.status || 'PRESENT';
            return (
              <View key={id} style={styles.studentCard}>
                <View style={styles.studentHeader}>
                  <View style={styles.flex}>
                    <Text style={styles.rowTitle}>
                      {entry.student_name || entry.user?.full_name || `Student #${id}`}
                    </Text>
                    <Text style={styles.muted}>{entry.student_number || ''}</Text>
                  </View>
                  {entry.self_marked ? <Text style={styles.badge}>SELF-MARKED</Text> : null}
                </View>
                <PickerChips
                  options={attendanceStatuses.map((value) => ({ id: value, label: value }))}
                  selected={status}
                  onSelect={(value) => {
                    if (!attendanceLocked) {
                      setAttendanceStatusesByStudent((current) => ({ ...current, [id]: String(value) }));
                    }
                  }}
                />
                <Field
                  label="Remarks"
                  value={String(entry.remarks || '')}
                  onChangeText={(value) => {
                    if (!attendanceLocked) {
                      setRecords((current) =>
                        current.map((row) =>
                          Number(row.student_id) === id ? { ...row, remarks: value } : row,
                        ),
                      );
                    }
                  }}
                  placeholder="Optional remarks"
                  multiline
                />
              </View>
            );
          })
        ) : (
          <Empty text="Choose a class to load its students." />
        )}
        <PrimaryButton
          label={saving ? 'Saving attendance…' : 'Save attendance'}
          onPress={() =>
            void saveAction(
              () =>
                (async () => {
                  const dateValue = new Date(`${attendanceDate}T00:00:00`);
                  if (Number.isNaN(dateValue.getTime())) throw new Error('Enter a valid attendance date.');
                  if (dateValue > new Date()) throw new Error('Attendance cannot be marked for a future date.');
                  if (giveAttendanceMark && (!Number.isFinite(Number(attendanceMarkValue)) || Number(attendanceMarkValue) < 1)) {
                    throw new Error('Enter a valid attendance mark value.');
                  }
                  await request('/teacher/attendance', 'POST', {
                    class_id: selectedClassSubjectId,
                    date: attendanceDate,
                    give_mark: giveAttendanceMark,
                    mark_value: Number(attendanceMarkValue),
                    entries: records.map((row) => ({
                      student_id: row.student_id,
                      status: attendanceStatusesByStudent[row.student_id] || row.status || 'PRESENT',
                      remarks: row.remarks || '',
                    })),
                  });
                  setAttendanceLocked(true);
                  setAllowStudentMark(false);
                })(),
              'Attendance saved and finalized.',
            )
          }
          disabled={saving || attendanceLocked || records.length === 0 || !selectedClassSubjectId}
        />
      </Panel>
      <Panel>
        <Text style={styles.panelTitle}>Attendance history</Text>
        <Field
          label="Search date (YYYY-MM-DD)"
          value={historyDate}
          onChangeText={setHistoryDate}
        />
        <View style={styles.buttonRow}>
          <PrimaryButton
            label="Load recorded dates"
            secondary
            disabled={!selectedClassSubjectId}
            onPress={async () => {
              if (!selectedClassSubjectId) return;
              try {
                const result = await teacherApi<Row>(
                  `/teacher/attendance/recorded-dates/${selectedClassSubjectId}`,
                  token!,
                );
                setRecordedAttendanceDates(asArray<string>(result.dates));
              } catch (error) {
                await handleError(error);
              }
            }}
          />
          <PrimaryButton
            label="Load class summary"
            secondary
            disabled={!classId}
            onPress={async () => {
              if (!classId) return;
              try {
                ctx.setAttendanceSummary(await teacherApi<Row>(`/teacher/attendance/summary/${classId}`, token!));
              } catch (error) {
                await handleError(error);
              }
            }}
          />
        </View>
        {recordedAttendanceDates.length ? (
          <View style={styles.chips}>
            {recordedAttendanceDates.map((date) => (
              <Pressable
                key={date}
                onPress={() => setHistoryDate(date)}
                style={[styles.chip, historyDate === date && styles.chipSelected]}>
                <Text style={[styles.chipText, historyDate === date && styles.chipTextSelected]}>{date}</Text>
              </Pressable>
            ))}
          </View>
        ) : null}
        <PrimaryButton
          label="Load this date"
          secondary
          onPress={async () => {
            if (!selectedClassSubjectId) return;
            setSaving(true);
            try {
              const result = await teacherApi<Row>(
                `/teacher/attendance/history-day?classId=${selectedClassSubjectId}&date=${encodeURIComponent(historyDate)}`,
                token!,
              );
              setHistoryRecords(asArray<Row>(result.records));
              setHistoryStudentFilter('');
              setHistoryStatusFilter('ALL');
            } catch (error) {
              await handleError(error);
            } finally {
              setSaving(false);
            }
          }}
        />
        {historyRecords.length ? (
          <>
            <Field
              label="Filter by student"
              value={historyStudentFilter}
              onChangeText={setHistoryStudentFilter}
            />
            <PickerChips
              options={['ALL', ...attendanceStatuses].map((status) => ({ id: status, label: status }))}
              selected={historyStatusFilter}
              onSelect={(status) => setHistoryStatusFilter(String(status))}
            />
          </>
        ) : null}
        {historyRecords.filter((record) => {
          const query = historyStudentFilter.trim().toLowerCase();
          const name = String(record.student_name || '').toLowerCase();
          const studentNumber = String(record.student_number || '').toLowerCase();
          const matchesStudent = !query || name.includes(query) || studentNumber.includes(query);
          const matchesStatus = historyStatusFilter === 'ALL' || record.status === historyStatusFilter;
          return matchesStudent && matchesStatus;
        }).map((record, index) => (
          <View key={String(record.record_id || index)} style={styles.listRow}>
            <View style={styles.flex}>
              <Text style={styles.rowTitle}>{displayValue(record.student_name)}</Text>
              <Text style={styles.muted}>{displayValue(record.student_number)}</Text>
              {record.remarks ? <Text style={styles.muted}>{displayValue(record.remarks)}</Text> : null}
            </View>
            <Text style={styles.badge}>{displayValue(record.status)}</Text>
          </View>
        ))}
        {!historyRecords.length ? <Text style={styles.muted}>Select a date to view recorded attendance.</Text> : null}
        {attendanceSummary ? <ReportData value={attendanceSummary} /> : null}
      </Panel>
    </>
  );
}
