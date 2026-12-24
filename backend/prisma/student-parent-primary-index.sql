CREATE UNIQUE INDEX "student_parent_one_primary_per_student_idx"
ON "student_parent" ("student_id")
WHERE "is_primary_contact" = true;
