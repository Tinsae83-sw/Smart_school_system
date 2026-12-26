import { StyleSheet, Text, View } from 'react-native';
import { Image } from 'expo-image';

import {
  Avatar,
  Badge,
  Card,
  EmptyState,
  SectionHeader,
  TText,
} from '@/components/student/ui';
import { useStudentTheme } from '@/components/student/theme';

import type { SectionProps } from '../context';
import { commonIcons } from '../icons';
import { asArray, type Row } from '../shared';

export function IdCardSection({ ctx }: SectionProps) {
  const { colors } = useStudentTheme();
  const payload = (ctx.data ?? {}) as Row;
  const student = (payload.student ?? ctx.profile ?? null) as Row | null;
  const className = payload.className || ctx.profile?.class_name || '—';
  const academicYear = payload.academicYear || '—';
  const missingFields = asArray<string>(payload.missingFields);

  if (!student) {
    return (
      <EmptyState
        icon={commonIcons.user}
        title="ID Card Unavailable"
        message="Unable to load your student ID card right now."
      />
    );
  }

  const fullName = String(
    student.full_name ||
      [student.first_name, student.middle_name, student.last_name].filter(Boolean).join(' ') ||
      ctx.profile?.full_name ||
      'Student',
  );
  const studentNumber = String(student.student_number || ctx.profile?.student_number || '—');
  const gender = student.gender ? String(student.gender) : null;
  const phone = student.phone_number || student.emergency_contact_phone || null;

  return (
    <View>
      <SectionHeader
        title="My ID Card"
        subtitle="Official digital student identification card"
      />

      {missingFields.length > 0 ? (
        <View
          style={[
            styles.warningBox,
            { backgroundColor: colors.warningSoft, borderColor: colors.warningBorder },
          ]}>
          <TText style={{ color: colors.warning, fontSize: 13, fontWeight: '700', marginBottom: 4 }}>
            Some information is missing from your card:
          </TText>
          {missingFields.map((field) => (
            <TText key={field} style={{ color: colors.text, fontSize: 12.5, lineHeight: 18 }}>
              {`• ${field}`}
            </TText>
          ))}
          <TText style={{ color: colors.muted, fontSize: 12, marginTop: 6 }}>
            Please contact the registrar to update these details.
          </TText>
        </View>
      ) : null}

      <Card padded={false} style={styles.idCard}>
        {/* Navy + Gold School Header */}
        <View style={styles.idHeader}>
          <View style={styles.logoWrap}>
            <Image
              source={require('../../../../assets/images/school-logo.jpg')}
              contentFit="cover"
              style={styles.logo}
            />
          </View>
          <View style={{ flex: 1 }}>
            <Text style={styles.schoolTitle}>YEKATIT 25/67 SECONDARY SCHOOL</Text>
            <Text style={styles.schoolSub}>STUDENT IDENTITY CARD</Text>
          </View>
        </View>

        <View style={styles.goldStripe} />

        {/* Body */}
        <View style={styles.idBody}>
          <View style={styles.identityRow}>
            <Avatar name={fullName} size={68} />
            <View style={{ flex: 1, minWidth: 0 }}>
              <Text style={[styles.studentName, { color: colors.text }]} numberOfLines={2}>
                {fullName}
              </Text>
              <Text style={[styles.studentNumber, { color: colors.primary }]}>
                {studentNumber}
              </Text>
              <View style={{ marginTop: 6 }}>
                <Badge tone="primary">ACTIVE STUDENT</Badge>
              </View>
            </View>
          </View>

          <View style={[styles.detailsGrid, { borderTopColor: colors.border }]}>
            <View style={styles.detailCell}>
              <Text style={[styles.detailLabel, { color: colors.muted }]}>CLASS</Text>
              <Text style={[styles.detailValue, { color: colors.text }]}>{String(className)}</Text>
            </View>
            <View style={styles.detailCell}>
              <Text style={[styles.detailLabel, { color: colors.muted }]}>ACADEMIC YEAR</Text>
              <Text style={[styles.detailValue, { color: colors.text }]}>{String(academicYear)}</Text>
            </View>
            {gender ? (
              <View style={styles.detailCell}>
                <Text style={[styles.detailLabel, { color: colors.muted }]}>GENDER</Text>
                <Text style={[styles.detailValue, { color: colors.text }]}>{gender}</Text>
              </View>
            ) : null}
            {phone ? (
              <View style={styles.detailCell}>
                <Text style={[styles.detailLabel, { color: colors.muted }]}>CONTACT</Text>
                <Text style={[styles.detailValue, { color: colors.text }]}>{String(phone)}</Text>
              </View>
            ) : null}
          </View>
        </View>

        <View style={styles.idFooter}>
          <Text style={styles.footerText}>
            If found, please return to Yekatit 25/67 Secondary School Registrar Office.
          </Text>
        </View>
      </Card>
    </View>
  );
}

const styles = StyleSheet.create({
  warningBox: {
    borderRadius: 12,
    borderWidth: 1,
    padding: 14,
    marginBottom: 14,
  },
  idCard: {
    overflow: 'hidden',
    borderRadius: 18,
  },
  idHeader: {
    backgroundColor: '#1B2A4A',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingHorizontal: 18,
    paddingVertical: 16,
  },
  logoWrap: {
    width: 44,
    height: 44,
    borderRadius: 12,
    overflow: 'hidden',
    backgroundColor: '#FFFFFF',
  },
  logo: { width: '100%', height: '100%' },
  schoolTitle: { color: '#FFFFFF', fontSize: 13.5, fontWeight: '800', letterSpacing: 0.4 },
  schoolSub: { color: '#F4B942', fontSize: 10.5, fontWeight: '700', letterSpacing: 1.1, marginTop: 2 },
  goldStripe: { height: 4, backgroundColor: '#F4B942' },
  idBody: { padding: 18 },
  identityRow: { flexDirection: 'row', alignItems: 'center', gap: 16 },
  studentName: { fontSize: 19, fontWeight: '800', letterSpacing: -0.2 },
  studentNumber: { fontSize: 13.5, fontWeight: '700', marginTop: 3 },
  detailsGrid: {
    marginTop: 18,
    paddingTop: 14,
    borderTopWidth: 1,
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 14,
  },
  detailCell: { width: '46%' },
  detailLabel: { fontSize: 10, fontWeight: '700', letterSpacing: 0.6 },
  detailValue: { fontSize: 13.5, fontWeight: '700', marginTop: 2 },
  idFooter: {
    backgroundColor: '#0F5257',
    paddingHorizontal: 16,
    paddingVertical: 10,
  },
  footerText: {
    color: '#CFE3E4',
    fontSize: 11,
    textAlign: 'center',
    fontWeight: '500',
  },
});
