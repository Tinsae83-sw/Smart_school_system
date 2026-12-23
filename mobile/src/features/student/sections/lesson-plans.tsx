import { useMemo, useState } from 'react';
import { Modal, Pressable, ScrollView, StyleSheet, View } from 'react-native';

import { useStudentTheme } from '@/components/student/theme';
import {
  Badge,
  Button,
  Card,
  Chips,
  EmptyState,
  Icon,
  SectionHeader,
  TText,
  TTextInput,
} from '@/components/student/ui';

import type { SectionProps } from '../context';
import { commonIcons } from '../icons';
import { asArray, displayValue, type Row } from '../shared';

function stringList(value: unknown): string[] {
  return asArray<unknown>(value).map((item) => String(item)).filter((item) => item.trim() !== '');
}

export function LessonPlansSection({ ctx }: SectionProps) {
  const { colors } = useStudentTheme();
  const plans = asArray<Row>(ctx.records);

  const [searchQuery, setSearchQuery] = useState('');
  const [selectedSubject, setSelectedSubject] = useState('ALL');
  const [selectedTerm, setSelectedTerm] = useState('ALL');
  const [viewingPlan, setViewingPlan] = useState<Row | null>(null);

  const subjects = useMemo(
    () => Array.from(new Set(plans.map((p) => String(p.subject_name ?? '')).filter(Boolean))),
    [plans],
  );
  const terms = useMemo(
    () => Array.from(new Set(plans.map((p) => String(p.term ?? '')).filter(Boolean))),
    [plans],
  );

  const filteredPlans = useMemo(() => {
    const query = searchQuery.trim().toLowerCase();
    return plans.filter((p) => {
      const matchesSubject = selectedSubject === 'ALL' || String(p.subject_name ?? '') === selectedSubject;
      const matchesTerm = selectedTerm === 'ALL' || String(p.term ?? '') === selectedTerm;
      const objectives = stringList(p.objectives);
      const matchesSearch =
        !query ||
        String(p.title ?? '').toLowerCase().includes(query) ||
        String(p.subject_name ?? '').toLowerCase().includes(query) ||
        String(p.teacher_name ?? '').toLowerCase().includes(query) ||
        objectives.some((obj) => obj.toLowerCase().includes(query)) ||
        (p.assessment ? String(p.assessment).toLowerCase().includes(query) : false);
      return matchesSubject && matchesTerm && matchesSearch;
    });
  }, [plans, searchQuery, selectedSubject, selectedTerm]);

  return (
    <View>
      <SectionHeader
        title="Class Lesson Plans"
        subtitle="Review weekly curriculum objectives, lesson activities, and assessments prepared by your teachers."
      />

      {/* Filter & Search */}
      <Card style={{ marginBottom: 14 }}>
        <View style={styles.searchWrap}>
          <Icon {...commonIcons.search} size={15} color={colors.faint} style={styles.searchIcon} />
          <TTextInput
            value={searchQuery}
            onChangeText={setSearchQuery}
            placeholder="Search topics, objectives, teachers..."
            placeholderTextColor={colors.faint}
            maxLength={200}
            style={[styles.searchInput, { color: colors.text, backgroundColor: colors.surfaceAlt, borderColor: colors.border }]}
          />
        </View>
        <Chips
          options={[{ id: 'ALL', label: 'All Subjects' }, ...subjects.map((s) => ({ id: s, label: s }))]}
          selected={selectedSubject}
          onSelect={(id) => setSelectedSubject(String(id))}
        />
        <Chips
          options={[{ id: 'ALL', label: 'All Terms' }, ...terms.map((t) => ({ id: t, label: `Term ${t}` }))]}
          selected={selectedTerm}
          onSelect={(id) => setSelectedTerm(String(id))}
        />
        <Button label="Refresh" variant="secondary" icon={commonIcons.refresh} onPress={ctx.refresh} style={{ alignSelf: 'flex-start' }} />
      </Card>

      {/* Content */}
      {filteredPlans.length === 0 ? (
        <Card>
          <EmptyState
            icon={commonIcons.book}
            title="No Lesson Plans Found"
            message={
              plans.length === 0
                ? "Your teachers haven't uploaded lesson plans for your class yet."
                : 'No lesson plans matched your filter criteria.'
            }
          />
        </Card>
      ) : (
        filteredPlans.map((plan) => {
          const objectives = stringList(plan.objectives);
          const teacherInitial = String(plan.teacher_name ?? '?').charAt(0).toUpperCase();
          return (
            <Card key={plan.lesson_plan_id ?? plan.title} style={{ marginBottom: 12 }}>
              <View style={styles.cardTopRow}>
                <Badge tone="primary">{displayValue(plan.subject_name)}</Badge>
                <TText style={{ color: colors.muted, fontSize: 11.5, fontWeight: '600' }}>
                  {plan.week_number ? `Week ${plan.week_number} · ` : ''}Term {displayValue(plan.term)}
                </TText>
              </View>

              <TText style={[styles.planTitle, { color: colors.text }]} numberOfLines={2}>
                {displayValue(plan.title)}
              </TText>

              <View style={styles.teacherRow}>
                <View style={[styles.teacherAvatar, { backgroundColor: colors.surfaceAlt }]}>
                  <TText style={{ color: colors.muted, fontSize: 10, fontWeight: '800' }}>{teacherInitial}</TText>
                </View>
                <TText style={{ color: colors.muted, fontSize: 12 }}>{displayValue(plan.teacher_name)}</TText>
              </View>

              {objectives.length > 0 ? (
                <View style={{ marginBottom: 12 }}>
                  <TText style={[styles.sectionLabel, { color: colors.faint }]}>KEY OBJECTIVES</TText>
                  {objectives.slice(0, 2).map((obj, i) => (
                    <View key={i} style={styles.bulletRow}>
                      <TText style={{ color: colors.primary, fontSize: 12, marginTop: 1 }}>•</TText>
                      <TText style={{ color: colors.text, fontSize: 12, flex: 1 }} numberOfLines={1}>
                        {obj}
                      </TText>
                    </View>
                  ))}
                  {objectives.length > 2 ? (
                    <TText style={{ color: colors.faint, fontSize: 11, fontStyle: 'italic', marginTop: 2 }}>
                      +{objectives.length - 2} more objectives
                    </TText>
                  ) : null}
                </View>
              ) : null}

              <View style={[styles.cardFooter, { borderTopColor: colors.border }]}>
                <TText style={{ color: colors.faint, fontSize: 11 }}>Class {displayValue(plan.class_name)}</TText>
                <Pressable
                  onPress={() => setViewingPlan(plan)}
                  style={({ pressed }) => [
                    styles.detailButton,
                    { backgroundColor: colors.primarySoft, opacity: pressed ? 0.8 : 1 },
                  ]}>
                  <TText style={{ color: colors.mode === 'dark' ? colors.primary : colors.primaryDeep, fontSize: 12, fontWeight: '700' }}>
                    View Details →
                  </TText>
                </Pressable>
              </View>
            </Card>
          );
        })
      )}

      {/* Detail Modal */}
      <Modal visible={viewingPlan !== null} transparent animationType="fade" onRequestClose={() => setViewingPlan(null)}>
        <View style={styles.modalOverlay}>
          <View style={[styles.modalCard, { backgroundColor: colors.surface, borderColor: colors.border }]}>
            <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={{ padding: 20, gap: 16 }}>
              {viewingPlan ? (
                <>
                  <View style={[styles.modalHeader, { borderBottomColor: colors.border }]}>
                    <View style={{ flex: 1, minWidth: 0 }}>
                      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 8, flexWrap: 'wrap' }}>
                        <Badge tone="primary">{displayValue(viewingPlan.subject_name)}</Badge>
                        <TText style={{ color: colors.muted, fontSize: 11.5, fontWeight: '600' }}>
                          {viewingPlan.week_number ? `Week ${viewingPlan.week_number} · ` : ''}Term {displayValue(viewingPlan.term)}
                        </TText>
                      </View>
                      <TText style={{ color: colors.text, fontSize: 19, fontWeight: '800' }} numberOfLines={3}>
                        {displayValue(viewingPlan.title)}
                      </TText>
                      <TText style={{ color: colors.muted, fontSize: 12, marginTop: 4 }}>
                        Teacher: {displayValue(viewingPlan.teacher_name)} · Class: {displayValue(viewingPlan.class_name)}
                      </TText>
                    </View>
                    <Pressable onPress={() => setViewingPlan(null)} hitSlop={8} accessibilityLabel="Close">
                      <Icon {...commonIcons.close} size={20} color={colors.muted} />
                    </Pressable>
                  </View>

                  <View>
                    <TText style={[styles.sectionLabel, { color: colors.faint }]}>LEARNING OBJECTIVES</TText>
                    <View style={[styles.bulletBox, { backgroundColor: colors.surfaceAlt }]}>
                      {stringList(viewingPlan.objectives).length > 0 ? (
                        stringList(viewingPlan.objectives).map((obj, i) => (
                          <View key={i} style={styles.bulletRow}>
                            <TText style={{ color: colors.primary, fontSize: 12, fontWeight: '700', marginTop: 1 }}>•</TText>
                            <TText style={{ color: colors.text, fontSize: 12, flex: 1, lineHeight: 18 }}>{obj}</TText>
                          </View>
                        ))
                      ) : (
                        <TText style={{ color: colors.faint, fontSize: 12, fontStyle: 'italic' }}>No specific objectives listed</TText>
                      )}
                    </View>
                  </View>

                  <View>
                    <TText style={[styles.sectionLabel, { color: colors.faint }]}>PLANNED CLASS ACTIVITIES</TText>
                    <View style={[styles.bulletBox, { backgroundColor: colors.surfaceAlt }]}>
                      {stringList(viewingPlan.activities).length > 0 ? (
                        stringList(viewingPlan.activities).map((act, i) => (
                          <View key={i} style={styles.bulletRow}>
                            <TText style={{ color: colors.success, fontSize: 12, fontWeight: '700', marginTop: 1 }}>{i + 1}.</TText>
                            <TText style={{ color: colors.text, fontSize: 12, flex: 1, lineHeight: 18 }}>{act}</TText>
                          </View>
                        ))
                      ) : (
                        <TText style={{ color: colors.faint, fontSize: 12, fontStyle: 'italic' }}>No activities listed</TText>
                      )}
                    </View>
                  </View>

                  {stringList(viewingPlan.materials).length > 0 ? (
                    <View>
                      <TText style={[styles.sectionLabel, { color: colors.faint }]}>MATERIALS & READINGS</TText>
                      <View style={styles.chipWrap}>
                        {stringList(viewingPlan.materials).map((mat, i) => (
                          <View
                            key={i}
                            style={{
                              borderRadius: 8,
                              backgroundColor: colors.surfaceAlt,
                              borderWidth: 1,
                              borderColor: colors.border,
                              paddingHorizontal: 10,
                              paddingVertical: 5,
                            }}>
                            <TText style={{ color: colors.text, fontSize: 12 }}>📖 {mat}</TText>
                          </View>
                        ))}
                      </View>
                    </View>
                  ) : null}

                  {viewingPlan.assessment ? (
                    <View>
                      <TText style={[styles.sectionLabel, { color: colors.faint }]}>ASSESSMENT & TASKS</TText>
                      <View
                        style={{
                          borderRadius: 12,
                          borderWidth: 1,
                          borderColor: colors.warningBorder,
                          backgroundColor: colors.warningSoft,
                          padding: 14,
                        }}>
                        <TText style={{ color: colors.text, fontSize: 12, lineHeight: 18 }}>{String(viewingPlan.assessment)}</TText>
                      </View>
                    </View>
                  ) : null}

                  <View style={[styles.modalFooter, { borderTopColor: colors.border }]}>
                    <Button label="Close" variant="secondary" onPress={() => setViewingPlan(null)} style={{ minHeight: 42 }} />
                  </View>
                </>
              ) : null}
            </ScrollView>
          </View>
        </View>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  searchWrap: { flexDirection: 'row', alignItems: 'center', marginBottom: 12 },
  searchIcon: { position: 'absolute', left: 12, zIndex: 1 },
  searchInput: {
    flex: 1,
    borderRadius: 12,
    borderWidth: 1,
    paddingLeft: 34,
    paddingRight: 12,
    paddingVertical: 10,
    fontSize: 12,
  },
  cardTopRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8, marginBottom: 10 },
  planTitle: { fontSize: 15.5, fontWeight: '800', marginBottom: 8, letterSpacing: -0.2 },
  teacherRow: { flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 12 },
  teacherAvatar: {
    width: 22,
    height: 22,
    borderRadius: 11,
    alignItems: 'center',
    justifyContent: 'center',
  },
  sectionLabel: {
    color: '#8A97B0',
    fontSize: 10.5,
    fontWeight: '800',
    letterSpacing: 0.8,
    marginBottom: 6,
  },
  bulletRow: { flexDirection: 'row', alignItems: 'flex-start', gap: 6, marginBottom: 3 },
  bulletBox: { borderRadius: 12, padding: 12, gap: 2 },
  chipWrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  cardFooter: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    borderTopWidth: StyleSheet.hairlineWidth,
    paddingTop: 12,
    marginTop: 4,
  },
  detailButton: { borderRadius: 12, paddingHorizontal: 14, paddingVertical: 7 },
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(11,20,38,0.6)',
    alignItems: 'center',
    justifyContent: 'center',
    padding: 16,
  },
  modalCard: {
    width: '100%',
    maxWidth: 560,
    maxHeight: '88%',
    borderRadius: 24,
    borderWidth: 1,
    overflow: 'hidden',
  },
  modalHeader: { flexDirection: 'row', alignItems: 'flex-start', gap: 12, paddingBottom: 14, borderBottomWidth: StyleSheet.hairlineWidth },
  modalFooter: { borderTopWidth: StyleSheet.hairlineWidth, paddingTop: 14 },
});
