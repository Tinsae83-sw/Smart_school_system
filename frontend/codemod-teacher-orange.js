const fs = require('fs');
const path = require('path');

const dir = path.join(__dirname, 'src', 'app', 'teacher');
const files = [
  'activity-log/page.tsx',
  'assignment/page.tsx',
  'attendance/page.tsx',
  'conduct/page.tsx',
  'exams/page.tsx',
  'grade/page.tsx',
  'material/page.tsx',
  'message/page.tsx',
  'notification/page.tsx',
  'online-class/page.tsx',
  'performance/page.tsx',
  'profile/page.tsx',
  'report/page.tsx',
  'setting/page.tsx',
  'settings/page.tsx',
];

const TOAST_SUCCESS_ORANGE = '"bg-orange-50 dark:bg-orange-900/40 border-orange-200 dark:border-orange-700 text-orange-800 dark:text-orange-300"';
const TOAST_SUCCESS_EMERALD = '"bg-emerald-50 dark:bg-emerald-900/40 border-emerald-200 border-emerald-700 text-emerald-800 dark:text-emerald-300"';
// fix: keep exact original emerald toast string
const TOAST_SUCCESS_EMERALD_ORIG = '"bg-emerald-50 dark:bg-emerald-900/40 border-emerald-200 dark:border-emerald-700 text-emerald-800 dark:text-emerald-300"';

for (const rel of files) {
  const fp = path.join(dir, rel);
  if (!fs.existsSync(fp)) continue;
  let s = fs.readFileSync(fp, 'utf8');
  const orig = s;

  // 1) emerald -> orange (accent color swap)
  s = s.replace(/emerald/g, 'orange');

  // 2) flatten card/button shadows
  s = s.replace(/ shadow-sm\b/g, ' shadow-none');
  s = s.replace(/ shadow-md\b/g, ' shadow-none');
  s = s.replace(/\s?hover:shadow-(xs|sm|md|lg|xl|2xl)/g, '');

  // 3) restore semantic greens: success toast
  s = s.split(TOAST_SUCCESS_ORANGE).join(TOAST_SUCCESS_EMERALD_ORIG);

  // 4) avatar gradients orange->teal look bad; make them orange->amber
  s = s.replace(/from-orange-(400|500|600) to-teal-\d+/g, (m) => m.replace(/to-teal-\d+/, 'to-amber-500'));

  if (s !== orig) {
    fs.writeFileSync(fp, s);
    console.log('updated', rel);
  } else {
    console.log('unchanged', rel);
  }
}
