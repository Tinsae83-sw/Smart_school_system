import { useState } from 'react';
import { Linking, StyleSheet, View } from 'react-native';

import {
  Badge,
  Button,
  Card,
  Chips,
  EmptyState,
  ProgressBar,
  SectionHeader,
  StatusBadge,
  TText,
} from '@/components/student/ui';
import { useStudentTheme } from '@/components/student/theme';
import { API_BASE } from '@/lib/student-api';

import type { SectionProps } from '../context';
import { commonIcons } from '../icons';
import { asArray, formatDisplayDateTime, type Row } from '../shared';

type LearningTab = 'classes' | 'materials' | 'books';

function resolveUrl(raw: unknown): string | null {
  const value = String(raw || '').trim();
  if (!value) return null;
  if (/^https?:\/\//i.test(value)) return value;
  const origin = API_BASE.replace(/\/api\/?$/, '');
  return `${origin}${value.startsWith('/') ? '' : '/'}${value}`;
}

export function LearningSection({ ctx }: SectionProps) {
  const { colors } = useStudentTheme();
  const [activeTab, setActiveTab] = useState<LearningTab>('classes');
  const payload = (ctx.data ?? {}) as Row;

  const virtualClasses = asArray<Row>(payload.virtualClasses);
  const liveSessions = asArray<Row>(payload.liveSessions);
  const materials = asArray<Row>(payload.materials);
  const materialProgress = (payload.materialProgress ?? {}) as Record<string, Row>;
  const books = asArray<Row>(payload.books);
  const bookProgress = (payload.bookProgress ?? {}) as Record<string, Row>;

  const openLink = async (raw: unknown) => {
    const url = resolveUrl(raw);
    if (!url) {
      ctx.notify('No link is available for this item.', 'info');
      return;
    }
    try {
      await Linking.openURL(url);
    } catch {
      ctx.notify('Unable to open the link.', 'error');
    }
  };

  return (
    <View>
      <SectionHeader
        title="Online Learning"
        subtitle="Virtual classes, live sessions, course materials, and digital books"
      />

      <Chips
        options={[
          { id: 'classes', label: 'Online Classes' },
          { id: 'materials', label: 'Course Materials' },
          { id: 'books', label: 'AI Books' },
        ]}
        selected={activeTab}
        onSelect={(id) => setActiveTab(id as LearningTab)}
      />

      {activeTab === 'classes' ? (
        <View style={{ gap: 14 }}>
          <Card>
            <TText style={[styles.cardTitle, { color: colors.text }]}>Virtual Classes</TText>
            {virtualClasses.length === 0 ? (
              <EmptyState
                icon={commonIcons.play}
                title="No virtual classes"
                message="Assigned virtual classrooms will appear here."
              />
            ) : (
              virtualClasses.map((vc, idx) => (
                <View
                  key={vc.virtual_class_id ?? idx}
                  style={[styles.itemCard, { backgroundColor: colors.surfaceAlt, borderColor: colors.primaryBorder }]}>
                  <View style={styles.rowBetween}>
                    <View style={{ flex: 1, minWidth: 0 }}>
                      <TText style={{ color: colors.text, fontSize: 14, fontWeight: '700' }}>
                        {vc.title || 'Virtual Class'}
                      </TText>
                      {vc.description ? (
                        <TText style={{ color: colors.muted, fontSize: 12.5, marginTop: 3 }}>
                          {vc.description}
                        </TText>
                      ) : null}
                    </View>
                    {vc.is_active ? <Badge tone="primary">Active</Badge> : null}
                  </View>
                  {vc.meeting_link ? (
                    <Button
                      label="Join Class"
                      icon={commonIcons.play}
                      style={{ marginTop: 10 }}
                      onPress={() => void openLink(vc.meeting_link)}
                    />
                  ) : null}
                </View>
              ))
            )}
          </Card>

          <Card>
            <TText style={[styles.cardTitle, { color: colors.text }]}>Session Schedule</TText>
            {liveSessions.length === 0 ? (
              <EmptyState
                icon={commonIcons.calendar}
                title="No scheduled sessions"
                message="Live and recorded sessions will appear here."
              />
            ) : (
              liveSessions.map((session, idx) => (
                <View
                  key={session.session_id ?? idx}
                  style={[styles.itemCard, { backgroundColor: colors.surfaceAlt, borderColor: colors.border }]}>
                  <View style={styles.rowBetween}>
                    <View style={{ flex: 1, minWidth: 0 }}>
                      <TText style={{ color: colors.text, fontSize: 14, fontWeight: '700' }}>
                        {session.title || 'Live Session'}
                      </TText>
                      <TText style={{ color: colors.muted, fontSize: 12, marginTop: 3 }}>
                        {formatDisplayDateTime(session.scheduled_start)}
                      </TText>
                    </View>
                    <StatusBadge value={session.status} />
                  </View>
                  {session.status === 'ENDED' && session.recording_url ? (
                    <Button
                      label="Watch Recording"
                      variant="secondary"
                      style={{ marginTop: 10 }}
                      onPress={() => void openLink(session.recording_url)}
                    />
                  ) : null}
                </View>
              ))
            )}
          </Card>
        </View>
      ) : null}

      {activeTab === 'materials' ? (
        <Card>
          <TText style={[styles.cardTitle, { color: colors.text }]}>Course Materials</TText>
          {materials.length === 0 ? (
            <EmptyState
              icon={commonIcons.file}
              title="No course materials"
              message="Uploaded PDFs, videos, and study documents will appear here."
            />
          ) : (
            materials.map((material, idx) => {
              const progress = materialProgress[String(material.material_id)] ?? {};
              const pct = Number(progress.completion_percentage ?? 0) || 0;
              return (
                <View
                  key={material.material_id ?? idx}
                  style={[styles.itemCard, { backgroundColor: colors.surfaceAlt, borderColor: colors.border }]}>
                  <View style={styles.rowBetween}>
                    <View style={{ flex: 1, minWidth: 0 }}>
                      <TText style={{ color: colors.text, fontSize: 14, fontWeight: '700' }}>
                        {material.title || 'Course Material'}
                      </TText>
                      {material.description ? (
                        <TText style={{ color: colors.muted, fontSize: 12.5, marginTop: 3 }}>
                          {material.description}
                        </TText>
                      ) : null}
                      <TText style={{ color: colors.faint, fontSize: 11, marginTop: 4 }}>
                        {[material.material_type, material.duration_minutes ? `${material.duration_minutes} min` : '']
                          .filter(Boolean)
                          .join(' · ')}
                      </TText>
                    </View>
                    <Badge tone={progress.completed ? 'success' : 'neutral'}>
                      {progress.completed ? 'Completed' : `${pct}%`}
                    </Badge>
                  </View>
                  {!progress.completed && pct > 0 ? (
                    <View style={{ marginTop: 10 }}>
                      <ProgressBar value={pct} color={colors.primary} height={7} />
                    </View>
                  ) : null}
                  {material.file_url ? (
                    <Button
                      label={progress.completed ? 'Review' : 'Open Material'}
                      variant="secondary"
                      style={{ marginTop: 10 }}
                      onPress={() => void openLink(material.file_url)}
                    />
                  ) : null}
                </View>
              );
            })
          )}
        </Card>
      ) : null}

      {activeTab === 'books' ? (
        <Card>
          <TText style={[styles.cardTitle, { color: colors.text }]}>AI Books</TText>
          {books.length === 0 ? (
            <EmptyState
              icon={commonIcons.book}
              title="No books available"
              message="Recommended digital books will appear here."
            />
          ) : (
            books.map((book, idx) => {
              const progress = bookProgress[String(book.book_id)] ?? {};
              const pct = Number(progress.completion_percentage ?? 0) || 0;
              return (
                <View
                  key={book.book_id ?? idx}
                  style={[styles.itemCard, { backgroundColor: colors.surfaceAlt, borderColor: colors.primaryBorder }]}>
                  <TText style={{ color: colors.text, fontSize: 14, fontWeight: '700' }}>
                    {book.title || 'Book'}
                  </TText>
                  <TText style={{ color: colors.muted, fontSize: 12, marginTop: 2 }}>
                    {[book.subject, book.grade_level ? `Grade ${book.grade_level}` : ''].filter(Boolean).join(' · ')}
                  </TText>
                  <View style={{ marginTop: 10 }}>
                    <View style={[styles.rowBetween, { marginBottom: 6 }]}>
                      <TText style={{ color: colors.muted, fontSize: 11.5 }}>Progress</TText>
                      <TText style={{ color: colors.text, fontSize: 11.5, fontWeight: '700' }}>{pct}%</TText>
                    </View>
                    <ProgressBar value={pct} color={colors.primary} height={7} />
                    <TText style={{ color: colors.faint, fontSize: 11, marginTop: 4 }}>
                      {`Page ${progress.current_page ?? 0} of ${progress.total_pages ?? 0}`}
                    </TText>
                  </View>
                </View>
              );
            })
          )}
        </Card>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  cardTitle: { fontSize: 16, fontWeight: '700', marginBottom: 12 },
  itemCard: { borderRadius: 12, borderWidth: 1, padding: 13, marginBottom: 10 },
  rowBetween: { flexDirection: 'row', alignItems: 'flex-start', justifyContent: 'space-between', gap: 10 },
});
