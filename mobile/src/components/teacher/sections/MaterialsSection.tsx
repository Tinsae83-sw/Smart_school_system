import { Alert, Linking, Pressable, Text, View } from 'react-native';

import type { SectionProps } from '@/features/teacher/context';
import { displayValue } from '@/features/teacher/shared';
import { API_BASE, teacherApi } from '@/lib/teacher-api';

import { ClassPicker } from '../ClassPicker';
import { teacherStyles as styles } from '../styles';
import { Empty, Field, Panel, PickerChips, PrimaryButton } from '../ui';

export function MaterialsSection({ ctx }: SectionProps) {
  return (
    <>
      <ClassPicker ctx={ctx} />
      <Panel>
        <Text style={styles.panelTitle}>Upload course material</Text>
        <Pressable onPress={() => void ctx.selectDocument()} style={styles.filePicker}>
          <Text style={styles.filePickerIcon}>↑</Text>
          <Text style={styles.rowTitle}>{ctx.fileAsset?.name || 'Choose a document or video'}</Text>
          <Text style={styles.muted}>PDF, Word, slides, images, or video</Text>
        </Pressable>
        <Field label="Title" value={ctx.form.material_title || ctx.fileAsset?.name?.replace(/\.[^.]+$/, '') || ''} onChangeText={(value) => ctx.setField('material_title', value)} />
        <Field label="Description" value={ctx.form.material_description || ''} onChangeText={(value) => ctx.setField('material_description', value)} multiline />
        <PickerChips
          options={['NOTES', 'TEXTBOOK', 'REFERENCE', 'ASSIGNMENT', 'EXAM'].map((item) => ({ id: item, label: item }))}
          selected={ctx.form.material_category || 'NOTES'}
          onSelect={(value) => ctx.setField('material_category', String(value))}
        />
        <PrimaryButton
          label={ctx.saving ? 'Uploading…' : 'Upload material'}
          disabled={ctx.saving || !ctx.fileAsset || !ctx.selectedClassSubjectId}
          onPress={() =>
            void ctx.saveAction(async () => {
              if (!ctx.fileAsset) throw new Error('Choose a file to upload.');
              const body = ctx.uploadAsset(ctx.fileAsset, 'file');
              body.append('title', ctx.form.material_title || ctx.fileAsset.name);
              body.append('description', ctx.form.material_description || '');
              body.append('category', ctx.form.material_category || 'NOTES');
              body.append('file_type', ctx.fileAsset.name.split('.').pop()?.toUpperCase() || 'FILE');
              body.append('class_id', String(ctx.classId || ''));
              await teacherApi('/teacher/materials', ctx.token!, { method: 'POST', body });
              ctx.setFileAsset(null);
              ctx.setForm((current) => ({ ...current, material_title: '', material_description: '' }));
            }, 'Course material uploaded.')
          }
        />
      </Panel>
      <Panel>
        <Text style={styles.panelTitle}>Uploaded materials</Text>
        {ctx.records.length ? ctx.records.map((material) => (
          <View key={material.material_id} style={styles.listCard}>
            <Text style={styles.rowTitle}>{displayValue(material.title)}</Text>
            <Text style={styles.muted}>{displayValue(material.category)} · {displayValue(material.file_type)}</Text>
            {material.description ? <Text style={styles.bodyText}>{displayValue(material.description)}</Text> : null}
            <View style={styles.buttonRow}>
              <PrimaryButton
                label="Open"
                secondary
                onPress={() => {
                  const url = String(material.file_url || material.url || '');
                  if (url) {
                    const absoluteUrl = /^https?:\/\//i.test(url) ? url : `${API_BASE.replace(/\/api$/, '')}${url}`;
                    void Linking.openURL(absoluteUrl).catch((error: unknown) => ctx.handleError(error));
                  }
                }}
              />
              <PrimaryButton
                label="Delete"
                secondary
                onPress={() =>
                  Alert.alert('Delete material?', 'This cannot be undone.', [
                    { text: 'Cancel', style: 'cancel' },
                    { text: 'Delete', style: 'destructive', onPress: () =>
                      void ctx.saveAction(
                        () => ctx.request(`/teacher/materials/${material.material_id}`, 'DELETE').then(() => undefined),
                        'Material deleted.',
                      ),
                    },
                  ])
                }
              />
            </View>
          </View>
        )) : <Empty text="No course materials uploaded yet." />}
      </Panel>
    </>
  );
}
