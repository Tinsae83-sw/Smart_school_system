import {
  attendanceRemark,
  attendanceRows,
  attendanceTotals,
  conductTone,
  letterGrade,
  percentOf,
  periodLabel,
  profileFormValues,
} from '../src/features/parent/shared.ts';
import { fileNameOf, resolveFileUrl } from '../src/lib/file-url.ts';

let passed = 0;
let failed = 0;

function eq(actual: unknown, expected: unknown, msg: string) {
  const [a, b] = [JSON.stringify(actual), JSON.stringify(expected)];
  if (a !== b) throw new Error(`${msg}: expected ${b}, got ${a}`);
}

function test(name: string, fn: () => void) {
  try {
    fn();
    passed++;
    console.log(`  ok - ${name}`);
  } catch (err) {
    failed++;
    console.error(`  FAIL - ${name}: ${(err as Error).message}`);
  }
}

test('profile form is filled from the three name parts', () => {
  const values = profileFormValues({
    full_name: 'Mary Alemu Bekele',
    first_name: 'Mary',
    middle_name: 'Alemu',
    last_name: 'Bekele',
    phone_number: null,
  });
  eq(values.profile_first_name, 'Mary', 'first name');
  eq(values.profile_middle_name, 'Alemu', 'middle name');
  eq(values.profile_last_name, 'Bekele', 'last name');
  eq(values.profile_phone, '', 'missing phone number');
});

test('profile language accepts codes and names', () => {
  eq(profileFormValues({ preferred_language: 'en' }).profile_language, 'English', 'code en');
  eq(profileFormValues({ preferred_language: 'am' }).profile_language, 'Amharic', 'code am');
  eq(profileFormValues({ preferred_language: 'Oromo' }).profile_language, 'Oromo', 'name');
  eq(profileFormValues({}).profile_language, '', 'not set');
});

test('attendance rows are read from both answer shapes', () => {
  const row = { attendance_id: 1, status: 'PRESENT' };
  eq(attendanceRows({ attendance: [row], pagination: { total: 1 } }), [row], 'object');
  eq(attendanceRows([row]), [row], 'plain list');
  eq(attendanceRows(null), [], 'nothing');
  eq(attendanceRows({ error: 'x' }), [], 'unexpected answer');
});

test('attendance remark ignores empty notes', () => {
  eq(attendanceRemark({ remarks: ' Doctor appointment ' }), 'Doctor appointment', 'remarks');
  eq(attendanceRemark({ remark: 'Sick' }), 'Sick', 'older field name');
  eq(attendanceRemark({ remarks: 'None' }), '', 'none');
  eq(attendanceRemark({ remarks: null }), '', 'missing');
});

test('attendance totals cover every month', () => {
  const months = [
    { period: '2026-12', present: 4, absent: 2, late: 1, excused: 1, total: 8 },
    { period: '2026-11', present: 1, absent: 0, late: 0, excused: 1, total: 2 },
  ];
  eq(attendanceTotals(months), { present: 5, absent: 2, late: 1, excused: 2, rate: 50 }, 'two months');
  eq(attendanceTotals([]).rate, null, 'no records is not 0%');
});

test('conduct levels and letters get the right colour', () => {
  eq(conductTone('EXCELLENT'), 'success', 'EXCELLENT');
  eq(conductTone('GOOD'), 'success', 'GOOD');
  eq(conductTone('SATISFACTORY'), 'primary', 'SATISFACTORY');
  eq(conductTone('NEEDS_IMPROVEMENT'), 'warning', 'NEEDS_IMPROVEMENT');
  eq(conductTone('POOR'), 'danger', 'POOR');
  eq(['A', 'B+', 'c', 'D', 'F'].map(conductTone), ['success', 'primary', 'warning', 'danger', 'danger'], 'letters');
  eq(conductTone(null), 'neutral', 'missing grade');
  eq(conductTone('ABSENT'), 'neutral', 'unknown word');
});

test('period label leaves out a missing term', () => {
  eq(periodLabel('Term 1', '2026/2027'), 'Term 1 · 2026/2027', 'term and year');
  eq(periodLabel('CURRENT', '2026/2027'), '2026/2027', 'sent by students');
  eq(periodLabel(null, undefined), '—', 'nothing');
});

test('uploaded files are opened from the server root with the token', () => {
  const api = 'http://localhost:5000/api';
  eq(resolveFileUrl('/uploads/messages/a.pdf', api, 'a+b'), 'http://localhost:5000/uploads/messages/a.pdf?token=a%2Bb', 'upload');
  eq(resolveFileUrl('/uploads/a.pdf', api, null), 'http://localhost:5000/uploads/a.pdf', 'signed out');
  eq(resolveFileUrl('/api/files/1', api, 'secret'), 'http://localhost:5000/api/files/1', 'API path without token');
  eq(resolveFileUrl('', api, 'secret'), null, 'no file');
});

test('links to other sites never receive the token', () => {
  const link = 'https://example.com/uploads/a.pdf';
  eq(resolveFileUrl(link, 'http://localhost:5000/api', 'secret'), link, 'other site');
});

test('file name is readable', () => {
  eq(fileNameOf('/uploads/a/My%20work.pdf?x=1'), 'My work.pdf', 'encoded');
  eq(fileNameOf('/uploads/100%.pdf'), '100%.pdf', 'broken encoding');
});

test('scores are compared as percentages', () => {
  eq(percentOf({ score: 45, max_score: 50, percent: 90 }), 90, 'from the server');
  eq(percentOf({ score: 45, max_score: 50 }), 90, 'worked out');
  eq(percentOf({ score: 0, max_score: 10 }), 0, 'zero is a score');
  eq(percentOf({ score: null, max_score: 10 }), null, 'not graded');
  eq(percentOf({ score: 8 }), null, 'unknown maximum');
});

test('letter grades follow the scale of the school', () => {
  eq([90, 89, 80, 70, 60, 59].map(letterGrade), ['A', 'B', 'B', 'C', 'D', 'F'], 'limits');
  eq(letterGrade(null), '—', 'no grades');
});

console.log(`\n${passed} passed, ${failed} failed`);
if (failed > 0) {
  throw new Error(`${failed} test(s) failed`);
}
