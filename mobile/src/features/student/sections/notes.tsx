import { useMemo, useState } from 'react';
import { ActivityIndicator, Linking, Modal, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { Image } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';

import { API_BASE } from '@/lib/student-api';
import { v, validateForm, type ValidationRules } from '@/lib/validation';
import {
  Button,
  Card,
  Chips,
  EmptyState,
  Field,
  Icon,
  SectionHeader,
  TText,
  TTextInput,
} from '@/components/student/ui';
import type { IconName } from '@/components/student/ui';
import { useStudentTheme } from '@/components/student/theme';

import type { SectionProps } from '../context';
import { commonIcons } from '../icons';
import { asArray, formatDisplayDate, formatDisplayDateTime, type Row } from '../shared';
import { ListCard } from '@/features/teacher/ui';

type NotesTab = 'materials' | 'notes' | 'books' | 'log';

const tabOptions: { id: NotesTab; label: string }[] = [
  { id: 'materials', label: 'Materials' },
  { id: 'notes', label: 'My Notes' },
  { id: 'books', label: 'AI Books' },
  { id: 'log', label: 'Access Log' },
];

const aiPrompts = [
  'Give me a clear summary of the core chapters',
  'Explain the most difficult concepts with examples',
  'Give me 3 practice quiz questions with answers',
  'What are the key formulas and memory tips?',
];

function resolveUrl(url: unknown) {
  const href = String(url || '');
  if (!href) return '';
  return href.startsWith('http') ? href : `${API_BASE}${href}`;
}

function openExternal(url: string, fallback: () => void, notify: (text: string, tone?: 'success' | 'error' | 'info') => void) {
  const href = resolveUrl(url);
  if (!href) {
    fallback();
    return;
  }
  void Linking.openURL(href).catch(() => notify('Could not open the link.', 'error'));
}

function fileTypeIcon(fileType: unknown): { icon: IconName; color: string } {
  switch (String(fileType || '').toUpperCase()) {
    case 'PDF':
      return { icon: { ios: 'doc.richtext', android: 'picture_as_pdf' }, color: '#DC2626' };
    case 'VIDEO':
      return { icon: { ios: 'play.rectangle', android: 'smart_display' }, color: '#7C3AED' };
    case 'IMAGE':
      return { icon: { ios: 'photo', android: 'image' }, color: '#1D4ED8' };
    case 'DOCX':
      return { icon: { ios: 'doc.text', android: 'article' }, color: '#2563EB' };
    case 'PPTX':
      return { icon: { ios: 'rectangle.on.rectangle', android: 'dashboard' }, color: '#EA580C' };
    default:
      return { icon: commonIcons.file, color: '#64748B' };
  }
}

function wordCount(text: string) {
  const trimmed = text.trim();
  return trimmed ? trimmed.split(/\s+/).length : 0;
}

export function NotesSection({ ctx }: SectionProps) {
  const { colors } = useStudentTheme();
  const [activeTab, setActiveTab] = useState<NotesTab>('materials');

  const [noteTitle, setNoteTitle] = useState('');
  const [noteContent, setNoteContent] = useState('');
  const [noteErrors, setNoteErrors] = useState<Record<string, string>>({});
  const [editingNoteId, setEditingNoteId] = useState<number | null>(null);
  const [noteSearch, setNoteSearch] = useState('');

  const [selectedBookForAI, setSelectedBookForAI] = useState<Row | null>(null);
  const [aiQuery, setAiQuery] = useState('');
  const [aiResponse, setAiResponse] = useState<string | null>(null);
  const [aiLoading, setAiLoading] = useState(false);

  const notes = asArray<Row>(ctx.records);
  const materials = asArray<Row>(ctx.data?.materials);
  const books = asArray<Row>(ctx.data?.books);
  const accessLog = asArray<Row>(ctx.data?.access_log);

  const filteredNotes = useMemo(() => {
    const q = noteSearch.trim().toLowerCase();
    if (!q) return notes;
    return notes.filter(
      (note) =>
        String(note.title || '').toLowerCase().includes(q) ||
        String(note.content || '').toLowerCase().includes(q),
    );
  }, [notes, noteSearch]);

  const resetNoteEditor = () => {
    setEditingNoteId(null);
    setNoteTitle('');
    setNoteContent('');
    setNoteErrors({});
  };

  const noteRules: ValidationRules = {
    title: [v.required('Title'), v.maxLength(200, 'Title')],
    content: [v.required('Content'), v.maxLength(5000, 'Content')],
  };

  const saveNote = () => {
    const { isValid, errors } = validateForm({ title: noteTitle, content: noteContent }, noteRules);
    setNoteErrors(errors);
    if (!isValid) return;
    void ctx.saveAction(async () => {
      if (editingNoteId) {
        await ctx.request(`/student/notes/${editingNoteId}`, 'PUT', {
          title: noteTitle,
          content: noteContent,
        });
      } else {
        await ctx.request('/student/notes', 'POST', {
          title: noteTitle,
          content: noteContent,
        });
      }
      resetNoteEditor();
    }, editingNoteId ? 'Note updated successfully!' : 'Note saved successfully!');
  };

  const editNote = (note: Row) => {
    setEditingNoteId(Number(note.note_id));
    setNoteTitle(String(note.title || ''));
    setNoteContent(String(note.content || ''));
    setNoteErrors({});
  };

  const deleteNote = (noteId: number) => {
    void ctx.saveAction(async () => {
      await ctx.request(`/student/notes/${noteId}`, 'DELETE');
    }, 'Note deleted.');
  };

  const accessBook = (book: Row) => {
    const bookId = book.book_id;
    void (async () => {
      try {
        await ctx.request(`/student/books/${bookId}/access`, 'POST');
        ctx.refresh();
      } catch {
        // The web page still opens the book even if the access log fails.
      }
      if (book.external_url) {
        openExternal(String(book.external_url), () => setSelectedBookForAI(book), ctx.notify);
      } else {
        setSelectedBookForAI(book);
        setAiResponse(null);
      }
    })();
  };

  const openBookAssistant = (book: Row) => {
    setSelectedBookForAI(book);
    setAiQuery('');
    setAiResponse(null);
  };

  const askAI = async (customQuery?: string) => {
    const q = (customQuery || aiQuery).trim();
    if (!q || !selectedBookForAI) return;
    const { isValid, errors } = validateForm(
      { query: q },
      { query: [v.maxLength(2000, 'Question')] },
    );
    if (!isValid) {
      ctx.notify(errors.query ?? 'Invalid question.', 'error');
      return;
    }
    setAiLoading(true);
    try {
      const res = (await ctx.request(`/student/books/${selectedBookForAI.book_id}/ai-query`, 'POST', {
        query: q,
      })) as Row;
      setAiResponse(String(res?.response || 'No response received.'));
      setAiQuery('');
    } catch (error) {
      setAiResponse(`Error: ${error instanceof Error ? error.message : 'Failed to get AI explanation'}`);
    } finally {
      setAiLoading(false);
    }
  };

  const saveAIToNotes = () => {
    if (!aiResponse || !selectedBookForAI) return;
    void ctx.saveAction(async () => {
      await ctx.request('/student/notes', 'POST', {
        title: `${selectedBookForAI.title} - AI Summary`,
        content: aiResponse,
      });
      setSelectedBookForAI(null);
      setActiveTab('notes');
    }, 'AI explanation saved directly to your Notes!');
  };

  return (
    <View>
      <SectionHeader title="Notes & Learning Tools" subtitle="Take notes and access recommended books." />

      <Chips options={tabOptions} selected={activeTab} onSelect={(id) => setActiveTab(id as NotesTab)} />

      {activeTab === 'materials' ? (
        materials.length === 0 ? (
          <ListCard>
            <EmptyState
              icon={{ ios: 'folder', android: 'folder_open' }}
              title="No materials yet"
              message="No materials have been uploaded by your teachers yet."
            />
          </ListCard>
        ) : (
          materials.map((material) => {
            const type = fileTypeIcon(material.file_type);
            return (
              <Card key={material.material_id}>
                <View style={{ flexDirection: 'row', alignItems: 'flex-start', gap: 12 }}>
                  <View
                    style={{
                      width: 40,
                      height: 40,
                      borderRadius: 12,
                      backgroundColor: colors.surfaceAlt,
                      alignItems: 'center',
                      justifyContent: 'center',
                    }}>
                    <Icon {...type.icon} size={18} color={type.color} />
                  </View>
                  <View style={{ flex: 1, minWidth: 0 }}>
                    <TText style={{ color: colors.text, fontSize: 14.5, fontWeight: '800' }} numberOfLines={2}>
                      {String(material.title || 'Material')}
                    </TText>
                    <View style={[styles.rowWrap, { marginTop: 6 }]}>
                      {material.subject_name ? (
                        <View style={[styles.subjectChip, { backgroundColor: colors.infoSoft, borderColor: colors.infoBorder }]}>
                          <TText style={{ color: colors.info, fontSize: 10.5, fontWeight: '700' }}>
                            {String(material.subject_name)}
                          </TText>
                        </View>
                      ) : null}
                      {material.class_name ? (
                        <TText style={{ color: colors.muted, fontSize: 11.5 }}>{String(material.class_name)}</TText>
                      ) : null}
                    </View>
                    {material.description ? (
                      <TText style={{ color: colors.muted, fontSize: 12.5, lineHeight: 18, marginTop: 6 }}>
                        {String(material.description)}
                      </TText>
                    ) : null}
                    <View style={[styles.rowWrap, { marginTop: 8 }]}>
                      <Icon {...commonIcons.calendar} size={12} color={colors.faint} />
                      <TText style={{ color: colors.faint, fontSize: 11 }}>
                        {formatDisplayDate(material.uploaded_at)}
                      </TText>
                    </View>
                  </View>
                </View>
                {material.file_url ? (
                  <Button
                    label="Download"
                    icon={commonIcons.download}
                    onPress={() => openExternal(String(material.file_url), () => ctx.notify('No file available.', 'error'), ctx.notify)}
                    style={{ marginTop: 12, alignSelf: 'flex-start', minHeight: 38, paddingHorizontal: 16 }}
                    labelStyle={{ fontSize: 12.5 }}
                  />
                ) : null}
              </Card>
            );
          })
        )
      ) : null}

      {activeTab === 'notes' ? (
        <View style={{ gap: 12 }}>
          <Card>
            <TText style={{ color: colors.text, fontSize: 15, fontWeight: '800', marginBottom: 12 }}>
              {editingNoteId ? 'Edit Digital Note' : 'Create Digital Note'}
            </TText>
            <Field
              label="Title"
              value={noteTitle}
              onChangeText={(value) => {
                setNoteTitle(value);
                setNoteErrors((current) => {
                  if (!current.title) return current;
                  const next = { ...current };
                  delete next.title;
                  return next;
                });
              }}
              placeholder="Note title (e.g. Physics Chapter 3 Formulas)..."
              error={noteErrors.title}
            />
            <View style={{ marginBottom: 14 }}>
              <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 7 }}>
                <TText style={{ color: colors.text, fontSize: 12.5, fontWeight: '700' }}>Content</TText>
                <TText style={{ color: colors.faint, fontSize: 11 }}>
                  {noteContent.length} chars • {wordCount(noteContent)} words
                </TText>
              </View>
              <TTextInput
                value={noteContent}
                onChangeText={(value) => {
                  setNoteContent(value);
                  setNoteErrors((current) => {
                    if (!current.content) return current;
                    const next = { ...current };
                    delete next.content;
                    return next;
                  });
                }}
                placeholder="Write your study notes, formulas, and observations..."
                placeholderTextColor={colors.faint}
                multiline
                textAlignVertical="top"
                style={{
                  minHeight: 140,
                  borderRadius: 14,
                  borderWidth: 1,
                  borderColor: noteErrors.content ? colors.dangerBorder : colors.border,
                  backgroundColor: colors.surfaceAlt,
                  paddingHorizontal: 14,
                  paddingVertical: 12,
                  color: colors.text,
                  fontSize: 14,
                }}
              />
              {noteErrors.content ? (
                <TText style={{ color: colors.danger, fontSize: 11.5, lineHeight: 16, marginTop: 5 }}>
                  {noteErrors.content}
                </TText>
              ) : null}
            </View>
            <View style={{ flexDirection: 'row', gap: 10 }}>
              <Button
                label={editingNoteId ? 'Update note' : 'Save note'}
                onPress={saveNote}
                disabled={ctx.saving}
                loading={ctx.saving}
                style={{ flex: 1 }}
              />
              {editingNoteId ? (
                <Button label="Cancel" variant="secondary" onPress={resetNoteEditor} style={{ flex: 1 }} />
              ) : null}
            </View>
          </Card>

          <TTextInput
            value={noteSearch}
            onChangeText={setNoteSearch}
            placeholder="Search your notes by keyword or subject..."
            placeholderTextColor={colors.faint}
            style={[styles.searchInput, { backgroundColor: colors.surface, borderColor: colors.border, color: colors.text }]}
          />

          {filteredNotes.length === 0 ? (
            <ListCard>
              <EmptyState
                icon={commonIcons.note}
                title="No notes"
                message={noteSearch ? 'No notes matching your search.' : 'No notes yet. Start writing your first note above!'}
              />
            </ListCard>
          ) : (
            filteredNotes.map((note) => (
              <Card key={note.note_id}>
                <TText style={{ color: colors.text, fontSize: 14.5, fontWeight: '800' }}>
                  {String(note.title || 'Untitled')}
                </TText>
                <TText style={{ color: colors.muted, fontSize: 13, lineHeight: 19, marginTop: 6 }}>
                  {String(note.content || '')}
                </TText>
                <TText style={{ color: colors.faint, fontSize: 11, marginTop: 8 }}>
                  {formatDisplayDateTime(note.updated_at || note.created_at)}
                </TText>
                <View style={[styles.rowWrap, { marginTop: 10, justifyContent: 'flex-end' }]}>
                  <Pressable
                    onPress={() => editNote(note)}
                    style={[styles.noteAction, { backgroundColor: colors.surfaceAlt }]}>
                    <TText style={{ color: colors.muted, fontSize: 11.5, fontWeight: '700' }}>Edit</TText>
                  </Pressable>
                  <Pressable
                    onPress={() => deleteNote(Number(note.note_id))}
                    style={[styles.noteAction, { backgroundColor: colors.dangerSoft }]}>
                    <TText style={{ color: colors.danger, fontSize: 11.5, fontWeight: '700' }}>Delete</TText>
                  </Pressable>
                </View>
              </Card>
            ))
          )}
        </View>
      ) : null}

      {activeTab === 'books' ? (
        <View style={{ gap: 12 }}>
          <LinearGradient
            colors={['#7C3AED', '#4F46E5']}
            start={{ x: 0, y: 0 }}
            end={{ x: 1, y: 1 }}
            style={styles.aiBanner}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 6 }}>
              <Icon {...commonIcons.sparkles} size={18} color="#DDD6FE" />
              <TText style={{ color: '#FFFFFF', fontSize: 15, fontWeight: '800' }}>AI-Supported Interactive Books</TText>
            </View>
            <TText style={{ color: '#EDE9FE', fontSize: 11.5, lineHeight: 16 }}>
              Explore course textbooks with interactive chapter assistance, instant summaries, and study quizzes powered by AI.
            </TText>
          </LinearGradient>

          {books.length === 0 ? (
            <ListCard>
              <EmptyState
                icon={{ ios: 'book.closed', android: 'menu_book' }}
                title="No books available"
                message="No recommended books available at this time."
              />
            </ListCard>
          ) : (
            books.map((book) => (
              <Card key={book.book_id}>
                {book.cover_image_url ? (
                  <Image
                    source={{ uri: String(book.cover_image_url) }}
                    style={styles.bookCover}
                    contentFit="cover"
                    transition={200}
                  />
                ) : null}
                <View style={[styles.rowWrap, { marginBottom: 6 }]}>
                  <View style={[styles.subjectChip, { backgroundColor: colors.infoSoft, borderColor: colors.infoBorder }]}>
                    <TText style={{ color: colors.info, fontSize: 10.5, fontWeight: '700' }}>
                      {String(book.subject_name || 'Textbook')}
                    </TText>
                  </View>
                </View>
                <TText style={{ color: colors.text, fontSize: 15.5, fontWeight: '800' }}>
                  {String(book.title || 'Untitled')}
                </TText>
                <TText style={{ color: colors.muted, fontSize: 11.5, marginTop: 2 }}>
                  by {String(book.author || 'Curriculum Team')}
                </TText>
                {book.description ? (
                  <TText style={{ color: colors.muted, fontSize: 12.5, lineHeight: 18, marginTop: 6 }} numberOfLines={4}>
                    {String(book.description)}
                  </TText>
                ) : null}
                <View style={{ gap: 8, marginTop: 12 }}>
                  <Button
                    label="Study with AI Assistant"
                    icon={commonIcons.sparkles}
                    onPress={() => openBookAssistant(book)}
                    style={{ backgroundColor: '#7C3AED', borderColor: '#7C3AED' }}
                    labelStyle={{ color: '#FFFFFF' }}
                  />
                  <View style={{ flexDirection: 'row', gap: 8 }}>
                    <Button
                      label="Read Online"
                      variant="secondary"
                      onPress={() => accessBook(book)}
                      style={{ flex: 1, minHeight: 38 }}
                      labelStyle={{ fontSize: 12 }}
                    />
                    {book.preview_url ? (
                      <Button
                        label="Preview"
                        variant="secondary"
                        onPress={() => openExternal(String(book.preview_url), () => ctx.notify('No preview available.', 'error'), ctx.notify)}
                        style={{ flex: 1, minHeight: 38 }}
                        labelStyle={{ fontSize: 12 }}
                      />
                    ) : null}
                  </View>
                </View>
              </Card>
            ))
          )}
        </View>
      ) : null}

      {activeTab === 'log' ? (
        accessLog.length === 0 ? (
          <ListCard>
            <EmptyState
              icon={commonIcons.clock}
              title="No books accessed yet"
              message="Books you open will show up here."
            />
          </ListCard>
        ) : (
          accessLog.map((entry) => (
            <Card key={entry.access_id} padded={false}>
              <View style={{ padding: 14, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 10 }}>
                <View style={{ flex: 1, minWidth: 0 }}>
                  <TText style={{ color: colors.text, fontSize: 13.5, fontWeight: '800' }} numberOfLines={1}>
                    {String(entry.book?.title || 'Unknown Book')}
                  </TText>
                  {entry.book?.subject_name ? (
                    <TText style={{ color: colors.muted, fontSize: 11.5, marginTop: 2 }} numberOfLines={1}>
                      {String(entry.book.subject_name)}
                    </TText>
                  ) : null}
                </View>
                <TText style={{ color: colors.faint, fontSize: 11 }}>{formatDisplayDateTime(entry.accessed_at)}</TText>
              </View>
            </Card>
          ))
        )
      ) : null}

      <Modal
        visible={Boolean(selectedBookForAI)}
        transparent
        animationType="fade"
        onRequestClose={() => setSelectedBookForAI(null)}>
        <View style={styles.modalOverlay}>
          <View style={[styles.modalCard, { backgroundColor: colors.surface, borderColor: colors.border }]}>
            <View style={[styles.modalHeader, { borderBottomColor: colors.border }]}>
              <View style={[styles.modalIconWrap, { backgroundColor: colors.primarySoft }]}>
                <Icon {...commonIcons.sparkles} size={18} color={colors.primary} />
              </View>
              <View style={{ flex: 1, minWidth: 0 }}>
                <TText style={{ color: colors.text, fontSize: 15, fontWeight: '800' }} numberOfLines={1}>
                  {String(selectedBookForAI?.title || '')}
                </TText>
                <TText style={{ color: colors.muted, fontSize: 11, marginTop: 2 }}>
                  {String(selectedBookForAI?.subject_name || 'General')} • AI Study Companion
                </TText>
              </View>
              <Pressable onPress={() => setSelectedBookForAI(null)} hitSlop={8}>
                <Icon {...commonIcons.close} size={18} color={colors.muted} />
              </Pressable>
            </View>

            <ScrollView style={{ maxHeight: 340 }} contentContainerStyle={{ paddingVertical: 12, gap: 12 }}>
              <View>
                <TText style={[styles.promptLabel, { color: colors.faint }]}>SUGGESTED INQUIRIES</TText>
                <View style={styles.promptWrap}>
                  {aiPrompts.map((promptText) => (
                    <Pressable
                      key={promptText}
                      onPress={() => void askAI(promptText)}
                      disabled={aiLoading}
                      style={[styles.promptChip, { backgroundColor: colors.primarySoft, borderColor: colors.primaryBorder, opacity: aiLoading ? 0.5 : 1 }]}>
                      <TText style={{ color: colors.mode === 'dark' ? colors.primary : colors.primaryDeep, fontSize: 11.5, fontWeight: '600', lineHeight: 16 }}>
                        💡 {promptText}
                      </TText>
                    </Pressable>
                  ))}
                </View>
              </View>

              {aiLoading ? (
                <View style={[styles.aiLoadingBox, { backgroundColor: colors.surfaceAlt, borderColor: colors.border }]}>
                  <ActivityIndicator size="small" color="#7C3AED" />
                  <TText style={{ color: colors.muted, fontSize: 12.5, fontWeight: '600', flex: 1 }}>
                    AI is reviewing “{String(selectedBookForAI?.title || '')}” and drafting your answer...
                  </TText>
                </View>
              ) : null}

              {aiResponse && !aiLoading ? (
                <View style={[styles.aiResponseBox, { backgroundColor: colors.primarySoft, borderColor: colors.primaryBorder }]}>
                  <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
                    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                      <Icon {...commonIcons.sparkles} size={14} color={colors.primary} />
                      <TText style={{ color: colors.primary, fontSize: 11.5, fontWeight: '800' }}>AI STUDY EXPLANATION</TText>
                    </View>
                    <Pressable
                      onPress={saveAIToNotes}
                      disabled={ctx.saving}
                      style={[styles.saveNoteButton, { opacity: ctx.saving ? 0.5 : 1 }]}>
                      <Icon ios="bookmark.fill" android="bookmark" size={12} color="#FFFFFF" />
                      <TText style={{ color: '#FFFFFF', fontSize: 11, fontWeight: '800' }}>Save to My Notes</TText>
                    </Pressable>
                  </View>
                  <TText style={{ color: colors.text, fontSize: 13, lineHeight: 20, marginTop: 8 }}>
                    {aiResponse}
                  </TText>
                </View>
              ) : null}
            </ScrollView>

            <View style={[styles.modalFooter, { borderTopColor: colors.border }]}>
              <TTextInput
                value={aiQuery}
                onChangeText={setAiQuery}
                onSubmitEditing={() => void askAI()}
                placeholder={`Ask a question about ${String(selectedBookForAI?.title || 'this book')}...`}
                placeholderTextColor={colors.faint}
                maxLength={2000}
                style={[styles.aiInput, { backgroundColor: colors.surfaceAlt, borderColor: colors.border, color: colors.text }]}
              />
              <Pressable
                onPress={() => void askAI()}
                disabled={aiLoading || !aiQuery.trim()}
                style={[styles.askButton, { backgroundColor: '#7C3AED', opacity: aiLoading || !aiQuery.trim() ? 0.5 : 1 }]}>
                <Icon {...commonIcons.send} size={15} color="#FFFFFF" />
              </Pressable>
            </View>
          </View>
        </View>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  aiBanner: {
    borderRadius: 16,
    padding: 18,
    marginBottom: 4,
  },
  bookCover: {
    width: '100%',
    height: 130,
    borderRadius: 12,
    marginBottom: 12,
    backgroundColor: 'rgba(0,0,0,0.05)',
  },
  rowWrap: { flexDirection: 'row', alignItems: 'center', gap: 6, flexWrap: 'wrap' },
  subjectChip: {
    borderRadius: 999,
    borderWidth: 1,
    paddingHorizontal: 8,
    paddingVertical: 3,
    alignSelf: 'flex-start',
  },
  searchInput: {
    borderRadius: 12,
    borderWidth: 1,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 13,
  },
  noteAction: {
    borderRadius: 9,
    paddingHorizontal: 12,
    paddingVertical: 6,
  },
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.55)',
    justifyContent: 'center',
    padding: 16,
  },
  modalCard: {
    borderRadius: 20,
    borderWidth: 1,
    maxHeight: '88%',
    padding: 18,
  },
  modalHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingBottom: 12,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  modalIconWrap: {
    width: 38,
    height: 38,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  promptLabel: { fontSize: 10.5, fontWeight: '800', letterSpacing: 0.6, marginBottom: 8 },
  promptWrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  promptChip: {
    borderRadius: 12,
    borderWidth: 1,
    paddingHorizontal: 10,
    paddingVertical: 7,
    maxWidth: '100%',
  },
  aiLoadingBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    borderRadius: 12,
    borderWidth: 1,
    padding: 14,
  },
  aiResponseBox: {
    borderRadius: 12,
    borderWidth: 1,
    padding: 14,
  },
  saveNoteButton: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: '#059669',
    borderRadius: 9,
    paddingHorizontal: 10,
    paddingVertical: 6,
  },
  modalFooter: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingTop: 12,
    borderTopWidth: StyleSheet.hairlineWidth,
  },
  aiInput: {
    flex: 1,
    borderRadius: 12,
    borderWidth: 1,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 13,
  },
  askButton: {
    width: 42,
    height: 42,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
