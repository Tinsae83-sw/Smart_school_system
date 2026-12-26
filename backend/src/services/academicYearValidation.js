function parseConsecutiveAcademicYearName(value) {
  const match = String(value || '').trim().match(/^(\d{4})-(\d{4})$/);
  if (!match) return null;

  const startYear = Number(match[1]);
  const endYear = Number(match[2]);
  if (endYear !== startYear + 1) return null;
  return { startYear, endYear, canonical: `${match[1]}-${match[2]}` };
}

function canonicalizeStoredYearName(value) {
  const match = String(value || '').trim().match(/^(\d{4})[/-](\d{4})$/);
  return match ? `${match[1]}-${match[2]}` : String(value || '').trim();
}

function findAcademicYearConflict(years, { yearName, startDate, endDate, excludeYearId }) {
  const canonicalName = canonicalizeStoredYearName(yearName);
  const start = new Date(startDate).getTime();
  const end = new Date(endDate).getTime();

  for (const year of years) {
    if (year.year_id === excludeYearId) continue;
    if (canonicalizeStoredYearName(year.year_name) === canonicalName) {
      return { type: 'duplicate', year };
    }
  }

  for (const year of years) {
    if (year.year_id === excludeYearId) continue;
    if (start <= new Date(year.end_date).getTime() && end >= new Date(year.start_date).getTime()) {
      return { type: 'overlap', year };
    }
  }
  return null;
}

async function findAcademicYearConflictInDatabase(client, options) {
  const years = await client.academicYear.findMany({
    select: { year_id: true, year_name: true, start_date: true, end_date: true }
  });
  return findAcademicYearConflict(years, options);
}

module.exports = {
  parseConsecutiveAcademicYearName,
  canonicalizeStoredYearName,
  findAcademicYearConflict,
  findAcademicYearConflictInDatabase
};
