import { useState, type PropsWithChildren } from 'react';
import {
  Alert,
  Linking,
  Pressable,
  ScrollView,
  Text,
  TextInput,
  View,
} from 'react-native';

import { API_BASE } from '@/lib/teacher-api';
import { displayValue, type Row } from '@/features/teacher/shared';

import { teacherStyles as styles } from './styles';

export function Field({
  label,
  value,
  onChangeText,
  placeholder,
  multiline = false,
  keyboardType = 'default',
  secureTextEntry = false,
}: {
  label: string;
  value: string;
  onChangeText: (value: string) => void;
  placeholder?: string;
  multiline?: boolean;
  keyboardType?: 'default' | 'numeric' | 'decimal-pad' | 'email-address' | 'phone-pad';
  secureTextEntry?: boolean;
}) {
  return (
    <View style={styles.field}>
      <Text style={styles.fieldLabel}>{label}</Text>
      <TextInput
        value={value}
        onChangeText={onChangeText}
        placeholder={placeholder || label}
        placeholderTextColor="#9AA4B8"
        multiline={multiline}
        keyboardType={keyboardType}
        secureTextEntry={secureTextEntry}
        textAlignVertical={multiline ? 'top' : 'center'}
        style={[styles.input, multiline && styles.multilineInput]}
      />
    </View>
  );
}

export function PrimaryButton({
  label,
  onPress,
  disabled = false,
  secondary = false,
}: {
  label: string;
  onPress: () => void;
  disabled?: boolean;
  secondary?: boolean;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      disabled={disabled}
      onPress={onPress}
      style={({ pressed }) => [
        secondary ? styles.secondaryButton : styles.primaryButton,
        disabled && styles.buttonDisabled,
        pressed && !disabled && styles.buttonPressed,
      ]}>
      <Text style={secondary ? styles.secondaryButtonText : styles.primaryButtonText}>{label}</Text>
    </Pressable>
  );
}

export function Panel({ children }: PropsWithChildren) {
  return <View style={styles.panel}>{children}</View>;
}

export function Empty({ text }: { text: string }) {
  return (
    <View style={styles.empty}>
      <Text style={styles.emptyIcon}>▤</Text>
      <Text style={styles.emptyText}>{text}</Text>
    </View>
  );
}

export function PickerChips({
  options,
  selected,
  onSelect,
}: {
  options: { id: string | number; label: string }[];
  selected: string | number;
  onSelect: (id: string | number) => void;
}) {
  return (
    <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chips}>
      {options.map((option) => (
        <Pressable
          key={String(option.id)}
          onPress={() => onSelect(option.id)}
          style={[styles.chip, selected === option.id && styles.chipSelected]}>
          <Text style={[styles.chipText, selected === option.id && styles.chipTextSelected]}>
            {option.label}
          </Text>
        </Pressable>
      ))}
    </ScrollView>
  );
}

export function SubmissionGrade({
  submission,
  maxScore,
  saving,
  onSave,
}: {
  submission: Row;
  maxScore: number;
  saving: boolean;
  onSave: (score: number, feedback: string) => void;
}) {
  const [score, setScore] = useState('');
  const [feedback, setFeedback] = useState('');
  const attachmentUrl = String(submission.file_url || submission.attachment || '');
  return (
    <View style={styles.submission}>
      <Text style={styles.rowTitle}>
        {submission.student?.user?.full_name || submission.student?.full_name || `Student #${submission.student_id}`}
      </Text>
      {submission.content ? <Text style={styles.bodyText}>{displayValue(submission.content)}</Text> : null}
      {attachmentUrl ? (
        <PrimaryButton
          label="Open submission attachment"
          secondary
          onPress={() => {
            const url = /^https?:\/\//i.test(attachmentUrl)
              ? attachmentUrl
              : `${API_BASE.replace(/\/api$/, '')}${attachmentUrl}`;
            void Linking.openURL(url).catch((error: unknown) =>
              Alert.alert('Unable to open attachment', error instanceof Error ? error.message : 'Please try again.'),
            );
          }}
        />
      ) : null}
      <Field label={`Score (0–${maxScore})`} value={score} onChangeText={setScore} keyboardType="decimal-pad" />
      <Field label="Feedback" value={feedback} onChangeText={setFeedback} />
      <PrimaryButton
        label={saving ? 'Saving…' : 'Save grade'}
        secondary
        disabled={saving || score === '' || Number(score) < 0 || Number(score) > maxScore}
        onPress={() => onSave(Number(score), feedback)}
      />
    </View>
  );
}

export function ReportData({ value }: { value: Row }) {
  const entries = Object.entries(value).filter(([key]) => !['students', 'student_marks', 'data'].includes(key));
  return (
    <View style={styles.reportBox}>
      {entries.map(([key, item]) => (
        <View key={key} style={styles.reportRow}>
          <Text style={styles.muted}>{key.replace(/_/g, ' ')}</Text>
          <Text style={styles.rowTitle}>{displayValue(item)}</Text>
        </View>
      ))}
    </View>
  );
}
