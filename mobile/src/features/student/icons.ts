import type { IconName } from '@/components/student/ui';

export { commonIcons } from '@/features/teacher/icons';

export const sectionIcons: Record<string, IconName> = {
  dashboard: { ios: 'square.grid.2x2', android: 'dashboard' },
  assignments: { ios: 'doc.text', android: 'assignment' },
  grades: { ios: 'rosette', android: 'grading' },
  exams: { ios: 'calendar', android: 'event_note' },
  'lesson-plans': { ios: 'book.closed', android: 'menu_book' },
  evaluations: { ios: 'checkmark.seal', android: 'verified' },
  attendance: { ios: 'checkmark.circle.fill', android: 'fact_check' },
  conduct: { ios: 'hand.raised', android: 'gpp_good' },
  messages: { ios: 'message', android: 'chat' },
  notifications: { ios: 'bell', android: 'notifications' },
  notes: { ios: 'note.text', android: 'sticky_note_2' },
  learning: { ios: 'play.rectangle', android: 'smart_display' },
  profile: { ios: 'person.crop.circle', android: 'person' },
  'id-card': { ios: 'person.text.rectangle', android: 'badge' },
};
