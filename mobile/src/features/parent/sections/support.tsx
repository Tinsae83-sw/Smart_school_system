import { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import {
  Button,
  Card,
  Chips,
  EmptyState,
  Field,
  SectionHeader,
  StatusBadge,
} from '@/components/student/ui';

import type { SectionProps } from '../context';
import { commonIcons } from '../icons';
import { asArray, formatDisplayDateTime, type Row } from '../shared';
import { useStudentTheme } from '../ui';

type SupportTab = 'grievance' | 'feedback' | 'support';

const GRIEVANCE_CATEGORIES = ['ACADEMIC', 'DISCIPLINARY', 'ADMINISTRATIVE', 'SAFETY'];
const FEEDBACK_CATEGORIES = ['GENERAL', 'ACADEMIC', 'FACILITIES', 'STAFF', 'FINANCIAL'];
const SUPPORT_CATEGORIES = ['ACCOUNT_ACCESS', 'TECHNICAL_ISSUE', 'FEES_PAYMENTS', 'OTHER'];
const PRIORITIES = ['LOW', 'MEDIUM', 'HIGH', 'URGENT'];

export function SupportSection({ ctx }: SectionProps) {
  const { colors } = useStudentTheme();
  const grievances = asArray<Row>(ctx.records);

  const [activeTab, setActiveTab] = useState<SupportTab>('grievance');
  const [category, setCategory] = useState('ACADEMIC');
  const [priority, setPriority] = useState('MEDIUM');
  const [subject, setSubject] = useState('');
  const [description, setDescription] = useState('');

  const categories =
    activeTab === 'grievance'
      ? GRIEVANCE_CATEGORIES
      : activeTab === 'feedback'
        ? FEEDBACK_CATEGORIES
        : SUPPORT_CATEGORIES;

  const switchTab = (tab: SupportTab) => {
    setActiveTab(tab);
    setCategory(
      tab === 'grievance'
        ? 'ACADEMIC'
        : tab === 'feedback'
          ? 'GENERAL'
          : 'TECHNICAL_ISSUE',
    );
  };

  const handleSubmit = async () => {
    if (!subject.trim() || !description.trim()) {
      ctx.notify('Please enter both a subject and a description.', 'error');
      return;
    }
    await ctx.saveAction(async () => {
      if (activeTab === 'grievance') {
        await ctx.request('/parent/grievances', 'POST', {
          category,
          priority,
          subject: subject.trim(),
          description: description.trim(),
          student_id: ctx.selectedChildId || undefined,
        });
      } else if (activeTab === 'feedback') {
        await ctx.request('/parent/feedback', 'POST', {
          category,
          subject: subject.trim(),
          description: description.trim(),
          student_id: ctx.selectedChildId || undefined,
        });
      } else {
        await ctx.request('/parent/support/help-request', 'POST', {
          category,
          priority,
          subject: subject.trim(),
          description: description.trim(),
        });
      }
      setSubject('');
      setDescription('');
    }, 'Your request has been submitted.');
  };

  return (
    <View>
      <SectionHeader
        title="Support & Feedback"
        subtitle="Submit grievances, share feedback, or request help"
      />

      <Chips
        options={[
          { id: 'grievance', label: 'Grievance' },
          { id: 'feedback', label: 'Feedback' },
          { id: 'support', label: 'Help Request' },
        ]}
        selected={activeTab}
        onSelect={(id) => switchTab(id as SupportTab)}
      />

      <Card style={{ marginBottom: 14 }}>
        <Text style={[styles.label, { color: colors.muted }]}>Category</Text>
        <Chips
          options={categories.map((c) => ({ id: c, label: c.replace(/_/g, ' ') }))}
          selected={category}
          onSelect={(id) => setCategory(String(id))}
        />

        {activeTab !== 'feedback' ? (
          <>
            <Text style={[styles.label, { color: colors.muted }]}>Priority</Text>
            <Chips
              options={PRIORITIES.map((p) => ({ id: p, label: p }))}
              selected={priority}
              onSelect={(id) => setPriority(String(id))}
            />
          </>
        ) : null}

        <Field
          label="Subject"
          value={subject}
          onChangeText={setSubject}
          placeholder="Brief summary of your request"
          maxLength={200}
        />

        <Field
          label="Description"
          value={description}
          onChangeText={setDescription}
          placeholder="Provide full details so our team can assist you"
          multiline
          maxLength={5000}
        />

        <Button
          label={activeTab === 'grievance' ? 'Submit Grievance' : activeTab === 'feedback' ? 'Submit Feedback' : 'Send Help Request'}
          icon={commonIcons.send}
          loading={ctx.saving}
          onPress={() => void handleSubmit()}
        />
      </Card>

      <Card>
        <Text style={[styles.cardTitle, { color: colors.text }]}>Grievance Status</Text>
        {grievances.length === 0 ? (
          <EmptyState
            icon={commonIcons.file}
            title="No grievances submitted"
            message="Submitted grievances and their resolution status will appear here."
          />
        ) : (
          grievances.slice(0, 10).map((item, idx) => (
            <View
              key={item.grievance_id ?? idx}
              style={[styles.grievanceCard, { backgroundColor: colors.surfaceAlt, borderColor: colors.border }]}>
              <View style={styles.rowBetween}>
                <View style={{ flex: 1, minWidth: 0 }}>
                  <Text style={{ color: colors.text, fontSize: 13.5, fontWeight: '700' }}>
                    {item.subject || 'Grievance'}
                  </Text>
                  <Text style={{ color: colors.muted, fontSize: 11.5, marginTop: 2 }}>
                    {[item.reference_number, formatDisplayDateTime(item.submitted_at)].filter(Boolean).join(' · ')}
                  </Text>
                </View>
                <StatusBadge value={item.status} />
              </View>
              <Text style={{ color: colors.faint, fontSize: 11, marginTop: 6 }}>
                {[item.category, item.priority].filter(Boolean).join(' · ')}
              </Text>
              {item.resolution ? (
                <Text style={{ color: colors.text, fontSize: 12.5, lineHeight: 18, marginTop: 8 }}>
                  {item.resolution}
                </Text>
              ) : null}
            </View>
          ))
        )}
      </Card>
    </View>
  );
}

const styles = StyleSheet.create({
  cardTitle: { fontSize: 16, fontWeight: '700', marginBottom: 12 },
  label: { fontSize: 12, fontWeight: '700', marginBottom: 6, textTransform: 'uppercase', letterSpacing: 0.4 },
  grievanceCard: { borderRadius: 12, borderWidth: 1, padding: 13, marginBottom: 10 },
  rowBetween: { flexDirection: 'row', alignItems: 'flex-start', justifyContent: 'space-between', gap: 10 },
});
