import type { IconName } from '@/components/student/ui';

export { commonIcons } from '@/features/teacher/icons';

export const sectionIcons: Record<string, IconName> = {
  dashboard: { ios: 'house.fill', android: 'home' },
  grades: { ios: 'rosette', android: 'grading' },
  attendance: { ios: 'checkmark.circle.fill', android: 'fact_check' },
  assignments: { ios: 'doc.text', android: 'assignment' },
  conduct: { ios: 'hand.raised', android: 'gpp_good' },
  messages: { ios: 'message', android: 'chat' },
  notifications: { ios: 'bell', android: 'notifications' },
  conferences: { ios: 'calendar.badge.clock', android: 'event' },
  support: { ios: 'questionmark.circle', android: 'help' },
  payments: { ios: 'creditcard', android: 'payments' },
  profile: { ios: 'person.crop.circle', android: 'person' },
  'child-association': { ios: 'person.badge.plus', android: 'person_add' },
};
