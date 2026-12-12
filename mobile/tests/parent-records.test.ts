import {
  attendanceRemark,
  attendanceRows,
  attendanceTotals,
  profileFormValues,
} from '../src/features/parent/shared.ts';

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

console.log(`\n${passed} passed, ${failed} failed`);
if (failed > 0) {
  throw new Error(`${failed} test(s) failed`);
}
