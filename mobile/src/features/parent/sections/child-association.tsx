import { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import {
  Button,
  Card,
  Chips,
  Field,
  SectionHeader,
} from '@/components/student/ui';

import type { SectionProps } from '../context';
import { commonIcons } from '../icons';
import { useStudentTheme } from '../ui';

const RELATIONSHIPS = ['Father', 'Mother', 'Guardian'];

export function ChildAssociationSection({ ctx }: SectionProps) {
  const { colors } = useStudentTheme();
  const [studentNumber, setStudentNumber] = useState('');
  const [relationship, setRelationship] = useState('Guardian');
  const [reason, setReason] = useState('');

  const handleSubmit = async () => {
    if (!studentNumber.trim() || !reason.trim()) {
      ctx.notify('Please enter the student number and reason for linking.', 'error');
      return;
    }
    await ctx.saveAction(async () => {
      await ctx.request('/parent/children/request', 'POST', {
        student_number: studentNumber.trim(),
        relationship,
        reason: reason.trim(),
      });
      setStudentNumber('');
      setReason('');
    }, 'Child association request submitted for review.');
  };

  return (
    <View>
      <SectionHeader
        title="Link a Child"
        subtitle="Request to associate another student account with your parent profile"
      />

      <Card>
        <Field
          label="Student Number"
          value={studentNumber}
          onChangeText={setStudentNumber}
          placeholder="e.g. STU-2026-001"
        />

        <Text style={[styles.label, { color: colors.muted }]}>Relationship</Text>
        <Chips
          options={RELATIONSHIPS.map((r) => ({ id: r, label: r }))}
          selected={relationship}
          onSelect={(id) => setRelationship(String(id))}
        />

        <Field
          label="Reason"
          value={reason}
          onChangeText={setReason}
          placeholder="Explain your relationship and reason for requesting access"
          multiline
        />

        <Button
          label="Submit Request"
          icon={commonIcons.send}
          loading={ctx.saving}
          onPress={() => void handleSubmit()}
        />
      </Card>
    </View>
  );
}

const styles = StyleSheet.create({
  label: { fontSize: 12, fontWeight: '700', marginBottom: 6, textTransform: 'uppercase', letterSpacing: 0.4 },
});
