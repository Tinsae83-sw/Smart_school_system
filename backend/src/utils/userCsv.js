const MAX_IMPORT_ROWS = 500;

const USER_IMPORT_HEADERS = [
  'first_name',
  'middle_name',
  'last_name',
  'email',
  'phone_number',
  'role',
  'employee_id',
  'department',
  'degree_level',
  'grade_levels',
  'age',
  'experience_years',
  'hire_date',
  'gender',
  'student_number',
  'enrollment_date',
  'current_class_name',
  'date_of_birth',
  'relationship',
  'preferred_language',
  'address',
  'access_level',
  'appointment_date',
  'position',
  'sic_role',
  'term_start',
  'term_end',
  'staff_role',
];

function parseCsv(text) {
  if (typeof text !== 'string') {
    throw new TypeError('CSV content must be text.');
  }

  const source = text.charCodeAt(0) === 0xFEFF ? text.slice(1) : text;
  const rows = [];
  let row = [];
  let cell = '';
  let inQuotes = false;
  let afterQuote = false;

  for (let index = 0; index < source.length; index += 1) {
    const character = source[index];
    if (inQuotes) {
      if (character === '"') {
        if (source[index + 1] === '"') {
          cell += '"';
          index += 1;
        } else {
          inQuotes = false;
          afterQuote = true;
        }
      } else {
        cell += character;
      }
      continue;
    }

    if (afterQuote && character !== ',' && character !== '\r' && character !== '\n') {
      throw new Error('Unexpected text after a quoted CSV field.');
    }

    if (character === '"' && cell.length === 0 && !afterQuote) {
      inQuotes = true;
    } else if (character === ',') {
      row.push(cell);
      cell = '';
      afterQuote = false;
    } else if (character === '\n' || character === '\r') {
      if (character === '\r' && source[index + 1] === '\n') index += 1;
      row.push(cell);
      if (row.some((value) => value.trim() !== '')) rows.push(row);
      row = [];
      cell = '';
      afterQuote = false;
    } else {
      cell += character;
    }
  }

  if (inQuotes) throw new Error('CSV contains an unterminated quoted field.');
  if (cell.length > 0 || row.length > 0 || afterQuote) {
    row.push(cell);
    if (row.some((value) => value.trim() !== '')) rows.push(row);
  }

  if (rows.length === 0) throw new Error('CSV must include a header row.');
  const headers = rows[0].map((header) => header.trim());
  if (headers.some((header) => !header)) throw new Error('CSV headers cannot be empty.');
  if (new Set(headers).size !== headers.length) throw new Error('CSV headers must be unique.');
  if (headers.length !== USER_IMPORT_HEADERS.length ||
      USER_IMPORT_HEADERS.some((header) => !headers.includes(header))) {
    throw new Error(`CSV headers must match the user import template.`);
  }
  if (rows.length - 1 > MAX_IMPORT_ROWS) {
    throw new Error(`CSV cannot contain more than ${MAX_IMPORT_ROWS} data rows.`);
  }

  const dataRows = rows.slice(1);
  return dataRows.map((values, index) => {
    if (values.length !== headers.length) {
      return { rowNumber: index + 2, values: null, error: 'Row has a different number of columns than the header.' };
    }

    const record = Object.fromEntries(headers.map((header, column) => [header, values[column].trim()]));
    for (const [header, value] of Object.entries(record)) {
      const formulaPrefix = /^\s*[=+\-@\t]/.test(value);
      const validPhone = header === 'phone_number' && /^\+251[79]\d{8}$/.test(value);
      if (formulaPrefix && !validPhone) {
        return { rowNumber: index + 2, values: null, error: `Cell "${header}" begins with a spreadsheet formula character.` };
      }
    }
    return { rowNumber: index + 2, values: record, error: null };
  });
}

function csvTemplate() {
  return `${USER_IMPORT_HEADERS.join(',')}\r\n`;
}

module.exports = { MAX_IMPORT_ROWS, USER_IMPORT_HEADERS, parseCsv, csvTemplate };
