const { Pool } = require('pg');
require('dotenv').config();
const p = new Pool({ connectionString: process.env.DATABASE_URL });
(async () => {
  const r = await p.query(`
    UPDATE school_classes SET
      grade_level = COALESCE(grade_level, (regexp_match(class_name, '(?:grade\\s*)?(\\d{1,2})', 'i'))[1]::int),
      stream = CASE
        WHEN class_name ILIKE '%natural%' THEN 'NATURAL_SCIENCE'
        WHEN class_name ILIKE '%social%' THEN 'SOCIAL_SCIENCE'
        ELSE stream END
    RETURNING class_id, class_name, grade_level, stream`);
  console.log(r.rows);
  await p.end();
  process.exit(0);
})().catch(e => { console.log(e.message); process.exit(1); });
