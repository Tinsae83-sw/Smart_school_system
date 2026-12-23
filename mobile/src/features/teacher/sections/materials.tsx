import { useEffect, useState } from 'react';
import { Alert, Pressable, StyleSheet, View } from 'react-native';

import { teacherApi } from '@/lib/teacher-api';
import { useMobileT } from '@/lib/use-mobile-translate';
import {
  Badge,
  Button,
  EmptyState,
  Field,
  Icon,
  SectionHeader,
  type IconName,
  TText,
} from '@/components/student/ui';

import type { SectionProps } from '../context';
import { commonIcons } from '../icons';
import { v, validateForm, type ValidationRules } from '@/lib/validation';
import { asArray, formatDisplayDate, type Row, type TeacherClass } from '../shared';
import { ChoiceChip, ListCard, useStudentTheme } from '../ui';

const CATEGORIES = [
  { id: 'NOTES', label: 'Notes' },
  { id: 'TEXTBOOK', label: 'Textbook' },
  { id: 'REFERENCE', label: 'Reference' },
  { id: 'ASSIGNMENT', label: 'Assignment' },
  { id: 'EXAM', label: 'Exam Paper' },
];

function targetClassId(item: TeacherClass) {
  return item.class_id || item.school_class?.class_id || item.class_subject_id;
}

function classDisplayName(item: TeacherClass) {
  return item.school_class?.class_name || `Class ${item.class_id}`;
}

function classSubjectName(item: TeacherClass) {
  return item.subject?.subject_name || '';
}

function getGradeLevel(className = '') {
  const match = className.match(/Grade\s*(\d+)/i) || className.match(/(\d+)/);
  return match ? match[1] : className;
}

function fileIconFor(fileType?: string): IconName {
  switch ((fileType || '').toUpperCase()) {
    case 'PDF':
      return { ios: 'doc.richtext', android: 'picture_as_pdf' };
    case 'VIDEO':
      return { ios: 'video', android: 'videocam' };
    case 'IMAGE':
      return { ios: 'photo', android: 'image' };
    case 'DOCX':
      return { ios: 'doc.text', android: 'article' };
    case 'PPTX':
      return { ios: 'rectangle.on.rectangle', android: 'slideshow' };
    default:
      return commonIcons.file;
  }
}

function fileIconColor(fileType: string | undefined, fallback: string) {
  switch ((fileType || '').toUpperCase()) {
    case 'PDF':
      return '#DC2626';
    case 'VIDEO':
      return '#7C3AED';
    case 'IMAGE':
      return '#2563EB';
    case 'DOCX':
      return '#1D4ED8';
    case 'PPTX':
      return '#EA580C';
    default:
      return fallback;
  }
}

function formatFileSize(bytes?: number) {
  const size = Number(bytes) || 0;
  if (size === 0) return '0 Bytes';
  const k = 1024;
  const sizes = ['Bytes', 'KB', 'MB', 'GB'];
  const i = Math.floor(Math.log(size) / Math.log(k));
  return `${Math.round((size / Math.pow(k, i)) * 100) / 100} ${sizes[i]}`;
}

function FileTypeBadge({ fileType }: { fileType?: string }) {
  const { colors } = useStudentTheme();
  return (
    <View
      style={{
        width: 44,
        height: 44,
        borderRadius: 12,
        backgroundColor: colors.surfaceAlt,
        alignItems: 'center',
        justifyContent: 'center',
      }}>
      <Icon {...fileIconFor(fileType)} size={20} color={fileIconColor(fileType, colors.muted)} />
    </View>
  );
}

export function MaterialsSection({ ctx }: SectionProps) {
  const { colors } = useStudentTheme();
  const t = useMobileT();
  const [selectedClasses, setSelectedClasses] = useState<number[] | null>(null);
  const [materials, setMaterials] = useState<Row[]>([]);
  const [materialsLoading, setMaterialsLoading] = useState(false);
  const [version, setVersion] = useState(0);
  const [showForm, setShowForm] = useState(false);
  const [form, setForm] = useState({
    title: '',
    description: '',
    category: 'NOTES',
    file_type: 'PDF',
  });
  const [uploadErrors, setUploadErrors] = useState<Record<string, string>>({});

  // Mirror the web page: default to the first class once classes load.
  useEffect(() => {
    queueMicrotask(() => {
      if (selectedClasses === null && ctx.classes.length > 0) {
        const first = targetClassId(ctx.classes[0]);
        setSelectedClasses(first ? [first] : []);
      }
    });
  }, [ctx.classes, selectedClasses]);

  // Drop selections that no longer exist after a classes reload.
  useEffect(() => {
    if (!selectedClasses) return;
    const valid = new Set(ctx.classes.map(targetClassId));
    const pruned = selectedClasses.filter((id) => valid.has(id));
    if (pruned.length !== selectedClasses.length) queueMicrotask(() => setSelectedClasses(pruned));
  }, [ctx.classes, selectedClasses]);

  const selectionKey = (selectedClasses ?? []).join(',');

  // Load materials per selected class, exactly like the web page.
  useEffect(() => {
    const ids = selectionKey ? selectionKey.split(',').map(Number) : [];
    if (!ctx.token || ids.length === 0) {
      queueMicrotask(() => {
        setMaterials([]);
        setMaterialsLoading(false);
      });
      return;
    }
    let active = true;
    queueMicrotask(() => {
      if (active) setMaterialsLoading(true);
    });
    Promise.all(ids.map((id) => ctx.request(`/teacher/materials?classId=${id}`, 'GET')))
      .then((results) => {
        if (active) setMaterials(results.flatMap((result) => asArray<Row>(result)));
      })
      .catch((error) => {
        if (active) void ctx.handleError(error);
      })
      .finally(() => {
        if (active) setMaterialsLoading(false);
      });
    return () => {
      active = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectionKey, ctx.token, version]);

  // When a document is picked, infer file_type and a default title from its name.
  useEffect(() => {
    const asset = ctx.fileAsset;
    if (!asset) return;
    const name = asset.name || '';
    const ext = name.split('.').pop()?.toUpperCase() || 'PDF';
    queueMicrotask(() =>
      setForm((current) => ({
        ...current,
        file_type: ext,
        title: current.title || name.split('.')[0] || '',
      })),
    );
  }, [ctx.fileAsset]);

  // Selecting a class auto-groups every class with the same grade level and subject.
  function matchingClassIds(target: TeacherClass) {
    const targetName = target.school_class?.class_name || (target as Row).class_name || '';
    const targetGrade = getGradeLevel(targetName);
    const targetSubject = (classSubjectName(target) || String((target as Row).subject || '')).toLowerCase().trim();
    const targetSubjectId = (target as Row).subject_id || (target.subject as Row | undefined)?.subject_id;

    return ctx.classes
      .filter((item) => {
        const name = item.school_class?.class_name || (item as Row).class_name || '';
        const grade = getGradeLevel(name);
        const subject = (classSubjectName(item) || String((item as Row).subject || '')).toLowerCase().trim();
        const subjectId = (item as Row).subject_id || (item.subject as Row | undefined)?.subject_id;
        const sameGrade = targetGrade && grade ? targetGrade === grade : targetName === name;
        const sameSubject = targetSubjectId && subjectId ? targetSubjectId === subjectId : targetSubject === subject;
        return sameGrade && sameSubject;
      })
      .map(targetClassId);
  }

  function toggleClass(target: TeacherClass, checked: boolean) {
    const ids = matchingClassIds(target);
    setSelectedClasses((current) => {
      const base = current ?? [];
      return checked
        ? Array.from(new Set([...base, ...ids]))
        : base.filter((id) => !ids.includes(id));
    });
  }

  const uploadRules: ValidationRules = {
    title: [v.required('Material title'), v.minLength(3, 'Material title'), v.maxLength(200, 'Material title')],
    description: [v.maxLength(2000, 'Description')],
  };

  function submitUpload() {
    if (!ctx.fileAsset) {
      ctx.notify('Please select a file to upload', 'error');
      return;
    }
    const { isValid, errors } = validateForm(
      { title: form.title, description: form.description },
      uploadRules,
    );
    setUploadErrors(errors);
    if (!isValid) {
      ctx.notify(Object.values(errors)[0], 'error');
      return;
    }
    const ids = selectedClasses ?? [];
    if (ids.length === 0) {
      ctx.notify('Please select at least one target class', 'error');
      return;
    }
    const asset = ctx.fileAsset;
    void ctx.saveAction(async () => {
      await Promise.all(
        ids.map(async (classId) => {
          const body = ctx.uploadAsset(asset, 'file');
          body.append('title', form.title.trim());
          body.append('description', form.description);
          body.append('category', form.category);
          body.append('file_type', form.file_type);
          body.append('class_id', String(classId));
          await teacherApi('/teacher/materials', ctx.token as string, { method: 'POST', body });
        }),
      );
      setShowForm(false);
      setForm({ title: '', description: '', category: 'NOTES', file_type: 'PDF' });
      setUploadErrors({});
      ctx.setFileAsset(null);
      setVersion((value) => value + 1);
    }, `Material uploaded successfully across ${ids.length} class(es)!`);
  }

  function removeMaterial(materialId: unknown) {
    Alert.alert(t('Delete material'), t('Are you sure you want to delete this material?'), [
      { text: t('Cancel'), style: 'cancel' },
      {
        text: t('Delete'),
        style: 'destructive',
        onPress: () => {
          void ctx.saveAction(async () => {
            await ctx.request(`/teacher/materials/${materialId}`, 'DELETE');
            setVersion((value) => value + 1);
          }, 'Material deleted successfully!');
        },
      },
    ]);
  }

  return (
    <View>
      {/* Target class selection — auto-groups same grade & subject like the web page */}
      <ListCard>
        <SectionHeader
          title="Target Classes"
          subtitle="Auto-selects all sections for the same grade & subject"
        />
        {ctx.classes.map((item) => {
          const id = targetClassId(item);
          const selected = (selectedClasses ?? []).includes(id);
          const name = classDisplayName(item);
          const subject = classSubjectName(item);
          const grade = getGradeLevel(name);
          return (
            <Pressable
              key={id}
              onPress={() => toggleClass(item, !selected)}
              style={({ pressed }) => [
                styles.classRow,
                {
                  borderColor: selected ? colors.primary : colors.border,
                  backgroundColor: selected ? colors.primarySoft : colors.surface,
                  opacity: pressed ? 0.8 : 1,
                },
              ]}>
              <View
                style={[
                  styles.checkbox,
                  {
                    borderColor: selected ? colors.primary : colors.borderStrong,
                    backgroundColor: selected ? colors.primary : 'transparent',
                  },
                ]}>
                {selected ? <Icon ios="checkmark" android="check" size={13} color={colors.onPrimary} /> : null}
              </View>
              <View style={{ flex: 1 }}>
                <TText style={{ color: colors.text, fontSize: 13.5, fontWeight: '700' }}>
                  {name}
                  {subject ? ` — ${subject}` : ''}
                </TText>
                <TText style={{ color: colors.muted, fontSize: 11.5, marginTop: 2 }}>
                  Grade {grade}
                  {subject ? ` · ${subject}` : ''}
                </TText>
              </View>
            </Pressable>
          );
        })}
      </ListCard>

      {/* Upload toggle */}
      <Button
        label={showForm ? 'Cancel' : 'Upload New Material'}
        icon={showForm ? commonIcons.close : { ios: 'arrow.up.doc', android: 'upload' }}
        variant={showForm ? 'secondary' : 'primary'}
        onPress={() => setShowForm((value) => !value)}
        style={{ marginBottom: 12 }}
      />

      {/* Upload form */}
      {showForm ? (
        <ListCard>
          <SectionHeader title="Upload Material" />

          <Pressable
            onPress={() => void ctx.selectDocument()}
            style={({ pressed }) => [
              styles.dropZone,
              {
                borderColor: colors.borderStrong,
                backgroundColor: colors.surface,
                opacity: pressed ? 0.8 : 1,
              },
            ]}>
            {ctx.fileAsset ? (
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
                <FileTypeBadge fileType={form.file_type} />
                <View style={{ flex: 1 }}>
                  <TText numberOfLines={1} style={{ color: colors.text, fontSize: 13.5, fontWeight: '700' }}>
                    {ctx.fileAsset.name}
                  </TText>
                  <TText style={{ color: colors.muted, fontSize: 11.5, marginTop: 2 }}>
                    {formatFileSize(ctx.fileAsset.size)}
                  </TText>
                </View>
                <Pressable
                  onPress={() => ctx.setFileAsset(null)}
                  hitSlop={8}
                  accessibilityLabel="Remove file">
                  <Icon {...commonIcons.close} size={16} color={colors.danger} />
                </Pressable>
              </View>
            ) : (
              <View style={{ alignItems: 'center', paddingVertical: 14 }}>
                <Icon ios="arrow.up.doc" android="upload" size={26} color={colors.faint} />
                <TText style={{ color: colors.muted, fontSize: 12.5, fontWeight: '600', marginTop: 8, textAlign: 'center' }}>
                  Tap to choose a file
                </TText>
                <TText style={{ color: colors.faint, fontSize: 11, marginTop: 3, textAlign: 'center' }}>
                  Supports PDF, DOCX, PPTX, Images, and Videos
                </TText>
              </View>
            )}
          </Pressable>

          <Field
            label="Title"
            value={form.title}
            onChangeText={(value) => {
              setForm((current) => ({ ...current, title: value }));
              setUploadErrors((current) => {
                if (!current.title) return current;
                const next = { ...current };
                delete next.title;
                return next;
              });
            }}
            placeholder="Enter material title"
            maxLength={200}
            error={uploadErrors.title}
          />

          <TText style={{ color: colors.text, fontSize: 12.5, fontWeight: '700', marginBottom: 7 }}>Category</TText>
          <View style={styles.chipWrap}>
            {CATEGORIES.map((category) => (
              <ChoiceChip
                key={category.id}
                label={category.label}
                selected={form.category === category.id}
                onPress={() => setForm((current) => ({ ...current, category: category.id }))}
              />
            ))}
          </View>

          <Field
            label="Description"
            value={form.description}
            onChangeText={(value) => {
              setForm((current) => ({ ...current, description: value }));
              setUploadErrors((current) => {
                if (!current.description) return current;
                const next = { ...current };
                delete next.description;
                return next;
              });
            }}
            placeholder="Add a description for this material"
            multiline
            maxLength={2000}
            error={uploadErrors.description}
          />

          <Button
            label={ctx.saving ? 'Uploading...' : 'Upload Material'}
            icon={{ ios: 'arrow.up.doc', android: 'upload' }}
            onPress={submitUpload}
            disabled={ctx.saving || !ctx.fileAsset}
            loading={ctx.saving}
          />
        </ListCard>
      ) : null}

      {/* Materials list */}
      {materialsLoading ? (
        <TText style={{ color: colors.muted, fontSize: 13, textAlign: 'center', paddingVertical: 20 }}>
          Loading materials...
        </TText>
      ) : materials.length === 0 ? (
        <ListCard padded={false}>
          <EmptyState
            icon={commonIcons.folder}
            title="No materials yet"
            message="Upload your first study material to get started"
          />
        </ListCard>
      ) : (
        materials.map((material) => (
          <ListCard key={material.material_id}>
            <View style={{ flexDirection: 'row', gap: 12 }}>
              <FileTypeBadge fileType={material.file_type} />
              <View style={{ flex: 1, minWidth: 0 }}>
                <TText style={{ color: colors.text, fontSize: 15, fontWeight: '700' }} numberOfLines={2}>
                  {material.title}
                </TText>
                <TText style={{ color: colors.muted, fontSize: 12.5, marginTop: 3, lineHeight: 17 }} numberOfLines={2}>
                  {material.description || 'No description'}
                </TText>
                <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginTop: 8 }}>
                  {material.category ? <Badge tone="success">{material.category}</Badge> : null}
                  {material.file_type ? <Badge>{material.file_type}</Badge> : null}
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
                    <Icon {...commonIcons.calendar} size={11} color={colors.faint} />
                    <TText style={{ color: colors.muted, fontSize: 11, fontWeight: '600' }}>
                      {formatDisplayDate(material.uploaded_at)}
                    </TText>
                  </View>
                </View>
              </View>
            </View>
            <View style={{ flexDirection: 'row', justifyContent: 'flex-end', marginTop: 10 }}>
              <Button
                label="Delete"
                variant="danger"
                icon={commonIcons.trash}
                onPress={() => removeMaterial(material.material_id)}
                disabled={ctx.saving}
                style={styles.deleteButton}
                labelStyle={{ fontSize: 12 }}
              />
            </View>
          </ListCard>
        ))
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  classRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    borderWidth: 1.5,
    borderRadius: 12,
    padding: 10,
    marginBottom: 8,
  },
  checkbox: {
    width: 20,
    height: 20,
    borderRadius: 6,
    borderWidth: 1.5,
    alignItems: 'center',
    justifyContent: 'center',
  },
  chipWrap: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    marginBottom: 14,
  },
  dropZone: {
    borderWidth: 1.5,
    borderStyle: 'dashed',
    borderRadius: 14,
    padding: 14,
    marginBottom: 14,
  },
  deleteButton: {
    minHeight: 36,
    paddingHorizontal: 14,
    borderRadius: 10,
  },
});
