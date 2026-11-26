import { Text } from 'react-native';

import type { SectionProps } from '@/features/teacher/context';
import { classTitle } from '@/features/teacher/shared';

import { teacherStyles as styles } from './styles';
import { Empty, Panel, PickerChips } from './ui';

export function ClassPicker({ ctx }: SectionProps) {
  return (
    <Panel>
      <Text style={styles.fieldLabel}>Select class and subject</Text>
      {ctx.classes.length ? (
        <PickerChips
          options={ctx.classes.map((item) => ({ id: item.class_subject_id, label: classTitle(item) }))}
          selected={ctx.selectedClassSubjectId || ''}
          onSelect={(id) => ctx.setSelectedClassSubjectId(Number(id))}
        />
      ) : (
        <Empty text="No classes are assigned to your account." />
      )}
    </Panel>
  );
}
