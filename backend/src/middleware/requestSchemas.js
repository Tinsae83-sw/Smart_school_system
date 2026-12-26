/**
 * Declarative request-validation schemas for the role-based route files
 * (teacher, admin, department-head, principal, PTSA, SIC, VP Academic, VP Admin).
 *
 * Each export is a ready-to-use middleware produced by schemaValidator.validate().
 * Schemas marked "strict" whitelist every writable field — this doubles as
 * mass-assignment protection for controllers that pass req.body to Prisma.
 */

const { validate } = require('./schemaValidator');
const { containsUnicodeNumber } = require('../utils/registrationRules');

// ---------------------------------------------------------------------------
// Field-spec helpers
// ---------------------------------------------------------------------------

const s = (opts = {}) => ({ type: 'string', ...opts });
const reqStr = (label, opts = {}) => s({ required: true, label, ...opts });
const optStr = (label, opts = {}) => s({ label, ...opts });
const num = (opts = {}) => ({ type: 'number', ...opts });
const int = (opts = {}) => ({ type: 'integer', ...opts });
const intId = (opts = {}) => int({ min: 1, ...opts });
const bool = (opts = {}) => ({ type: 'boolean', ...opts });
const date = (opts = {}) => ({ type: 'date', ...opts });
const optDate = (label) => date({ label });
const email = (opts = {}) => ({ type: 'email', ...opts });
const phone = (opts = {}) => ({ type: 'phone', ...opts });
const arrStr = (opts = {}) => ({ type: 'array', each: s({ maxLength: 500 }), ...opts });
const HHMM = /^([01]\d|2[0-3]):[0-5]\d$/;
const timeStr = (label, opts = {}) => s({ label, pattern: HHMM, ...opts });

/**
 * Case-insensitive enum: normalizes input to UPPERCASE (written back to the
 * request) and accepts any casing of the allowed values.
 */
const ciEnum = (allowed, opts = {}) => ({
  type: 'string',
  normalize: 'upper',
  ...opts,
  custom: (v) =>
    v === undefined || v === null || v === '' || allowed.includes(String(v).toUpperCase())
      ? null
      : `must be one of: ${allowed.join(', ')}`
});

const DAYS = ['MONDAY', 'TUESDAY', 'WEDNESDAY', 'THURSDAY', 'FRIDAY', 'SATURDAY', 'SUNDAY'];

// Common reusable sub-specs -------------------------------------------------

const approvalBody = {
  approval: bool({ label: 'Approval flag' }),
  note: optStr('Note', { maxLength: 1000 }),
  reason: optStr('Reason', { maxLength: 1000 }),
};

const nameFields = {
  full_name: reqStr('Full name', { minLength: 2, maxLength: 120, pattern: /[\p{L}]/u }),
  email: email({ required: true, label: 'Email', maxLength: 150 }),
  phone_number: phone({ label: 'Phone number' }),
};

// ==========================================================================
// TEACHER (teacherRoutes.js)
// ==========================================================================

const teacher = {
  updateProfile: validate({
    body: {
      fields: {
        full_name: optStr('Full name', { minLength: 2, maxLength: 120 }),
        phone_number: phone({ label: 'Phone number' }),
        email: email({ label: 'Email', maxLength: 150 }),
        qualification: optStr('Qualification', { maxLength: 120 }),
        profile_picture_url: optStr('Profile picture URL', { maxLength: 500 }),
      },
    },
  }),

  toggleAttendanceSession: validate({
    body: {
      fields: {
        class_id: intId({ required: true, label: 'Class subject ID' }),
        date: date({ required: true, label: 'Date' }),
        allow_student_mark: bool({ label: 'Allow student self-marking' }),
      },
    },
  }),

  saveAttendanceExtra: validate({
    body: {
      fields: {
        // validateAttendance (teacherValidators) already covers entries/records;
        // this guards the session-level fields it may not check.
        class_id: intId({ label: 'Class subject ID' }),
        date: date({ label: 'Date' }),
        give_mark: { type: 'any', label: 'Give mark' }, // truthy flag handled in controller
        mark_value: num({ label: 'Mark value', min: 0, max: 100 }),
      },
    },
  }),

  examGrades: validate({
    body: {
      fields: {
        exam_id: intId({ required: true, label: 'Exam ID' }),
        grades: {
          type: 'array', required: true, minLength: 1, maxLength: 500,
          label: 'Grades',
          each: {
            type: 'object',
            fields: {
              student_id: intId({ required: true, label: 'Student ID' }),
              score: num({ required: true, min: 0, max: 100, label: 'Score' }),
              letter_grade: optStr('Letter grade', { maxLength: 5 }),
              remarks: optStr('Remarks', { maxLength: 500 }),
            },
          },
        },
      },
    },
  }),

  bulkMarks: validate({
    body: {
      fields: {
        class_id: intId({ required: true, label: 'Class ID' }),
        subject_id: intId({ required: true, label: 'Subject ID' }),
        semester: int({ required: true, min: 1, max: 2, label: 'Semester' }),
        submit_for_approval: bool({ label: 'Submit for approval' }),
        grades: {
          type: 'array', required: true, minLength: 1, maxLength: 500,
          label: 'Grades',
          each: {
            type: 'object',
            fields: {
              student_id: intId({ required: true, label: 'Student ID' }),
              type: ciEnum(['QUIZ', 'TEST', 'ASSIGNMENT', 'MID', 'FINAL', 'ATTENDANCE', 'OTHER'], { required: true, label: 'Assessment type' }),
              score: num({ required: true, min: 0, max: 100, label: 'Score' }),
              class_id: intId({ label: 'Class ID' }),
            },
          },
        },
      },
    },
  }),

  submitFinalGrades: validate({
    body: {
      fields: {
        class_subject_id: intId({ required: true, label: 'Class subject ID' }),
        semester: int({ required: true, min: 1, max: 2, label: 'Semester' }),
      },
      strict: true,
    },
  }),

  bulkConduct: validate({
    body: {
      fields: {
        grades: {
          type: 'array', required: true, minLength: 1, maxLength: 500,
          label: 'Conduct grades',
          each: {
            type: 'object',
            fields: {
              student_id: intId({ required: true, label: 'Student ID' }),
              term: reqStr('Term', { maxLength: 20 }),
              academic_year: reqStr('Academic year', { maxLength: 20 }),
              grade: ciEnum(['A', 'B', 'C', 'D', 'F'], { required: true, label: 'Grade' }),
              rating: num({ required: true, min: 1, max: 5, label: 'Rating' }),
              comments: optStr('Comments', { maxLength: 500 }),
            },
          },
        },
      },
    },
  }),

  conductComment: validate({
    body: {
      fields: {
        comment: reqStr('Comment', { minLength: 1, maxLength: 500 }),
        subject: optStr('Subject', { maxLength: 100 }),
      },
    },
  }),

  updateLessonPlan: validate({
    body: {
      fields: {
        title: optStr('Title', { minLength: 3, maxLength: 200 }),
        objectives: arrStr({ label: 'Objectives', maxLength: 100 }),
        materials: arrStr({ label: 'Materials', maxLength: 100 }),
        activities: arrStr({ label: 'Activities', maxLength: 100 }),
        assessment: optStr('Assessment', { maxLength: 2000 }),
        week_number: int({ min: 1, max: 52, label: 'Week number' }),
        term: optStr('Term', { maxLength: 20 }),
      },
    },
  }),

  createMaterial: validate({
    body: {
      fields: {
        title: reqStr('Title', { minLength: 2, maxLength: 200 }),
        description: optStr('Description', { maxLength: 2000 }),
        file_type: optStr('File type', { maxLength: 50 }),
        class_id: intId({ label: 'Class ID' }),
      },
    },
  }),

  startOnlineClass: validate({
    body: {
      fields: {
        meeting_link: optStr('Meeting link', { maxLength: 500 }),
        meeting_password: optStr('Meeting password', { maxLength: 100 }),
      },
    },
  }),

  endOnlineClass: validate({
    body: {
      fields: {
        recording_url: optStr('Recording URL', { maxLength: 500 }),
      },
    },
  }),

  createExam: validate({
    body: {
      fields: {
        class_subject_id: intId({ required: true, label: 'Class subject ID' }),
        title: reqStr('Title', { minLength: 3, maxLength: 200 }),
        exam_type: reqStr('Exam type', { maxLength: 50 }),
        exam_date: date({ required: true, label: 'Exam date' }),
        duration_minutes: int({ required: true, min: 5, max: 600, label: 'Duration (minutes)' }),
        total_marks: num({ required: true, min: 1, max: 500, label: 'Total marks' }),
      },
    },
  }),

  peerEvaluationForm: validate({
    body: {
      fields: {
        title: reqStr('Title', { minLength: 3, maxLength: 200 }),
        description: optStr('Description', { maxLength: 2000 }),
        criteria: { type: 'any', label: 'Criteria' }, // Json column — shape varies
      },
    },
  }),

  assignPeerEvaluation: validate({
    body: {
      fields: {
        class_id: intId({ required: true, label: 'Class ID' }),
        term: reqStr('Term', { maxLength: 20 }),
      },
    },
  }),

  sendMessage: validate({
    body: {
      fields: {
        receiver_id: intId({ required: true, label: 'Receiver ID' }),
        content: reqStr('Message', { minLength: 1, maxLength: 2000 }),
        attachment: optStr('Attachment URL', { maxLength: 500 }),
      },
    },
  }),

  updateSettings: validate({
    body: {
      fields: {
        grading_rubric: { type: 'any', label: 'Grading rubric' },
        assignment_defaults: { type: 'any', label: 'Assignment defaults' },
        notification_preferences: { type: 'any', label: 'Notification preferences' },
        teaching_preferences: { type: 'any', label: 'Teaching preferences' },
        timezone: optStr('Timezone', { maxLength: 60 }),
        language: optStr('Language', { maxLength: 20 }),
        theme: optStr('Theme', { maxLength: 20 }),
      },
    },
  }),

  changePassword: validate({
    body: {
      fields: {
        current_password: reqStr('Current password', { minLength: 1, maxLength: 200 }),
        new_password: s({ required: true, label: 'New password', minLength: 6, maxLength: 100 }),
      },
    },
  }),
};

// ==========================================================================
// DEPARTMENT HEAD (departmentHeadRoutes.js)
// ==========================================================================

const deptHead = {
  addTA: validate({
    body: {
      fields: {
        full_name: reqStr('Full name', { minLength: 2, maxLength: 120 }),
        email: email({ required: true, label: 'Email', maxLength: 150 }),
        phone_number: phone({ label: 'Phone number' }),
        password: s({ required: true, label: 'Password', minLength: 8, maxLength: 100 }),
        subjects: arrStr({ label: 'Subjects', maxLength: 50 }),
        grade_levels: { type: 'array', label: 'Grade levels', each: int({ min: 1, max: 12 }) },
      },
    },
  }),

  assignCourse: validate({
    body: {
      fields: {
        teacher_id: intId({ required: true, label: 'Teacher ID' }),
        class_id: intId({ required: true, label: 'Class ID' }),
        subject_id: intId({ required: true, label: 'Subject ID' }),
        credit_hour: num({ required: true, min: 0.5, max: 10, label: 'Credit hours' }),
      },
    },
  }),

  reviewLessonPlan: validate({
    body: {
      fields: {
        status: ciEnum(['APPROVED', 'REJECTED'], { required: true, label: 'Status' }),
        review_comments: optStr('Review comments', { maxLength: 2000 }),
      },
    },
  }),

  reviewGradeApproval: validate({
    body: {
      fields: {
        status: ciEnum(['APPROVED', 'REJECTED'], { required: true, label: 'Status' }),
        review_comments: optStr('Review comments', { maxLength: 2000 }),
      },
    },
  }),

  addResource: validate({
    body: {
      fields: {
        name: reqStr('Name', { minLength: 2, maxLength: 200 }),
        type: ciEnum(['TEXTBOOK', 'LAB_EQUIPMENT', 'SOFTWARE', 'MATERIAL'], { required: true, label: 'Type' }),
        description: optStr('Description', { maxLength: 2000 }),
        quantity: int({ min: 1, max: 100000, label: 'Quantity' }),
      },
    },
  }),

  allocateResource: validate({
    body: {
      fields: {
        resource_id: intId({ required: true, label: 'Resource ID' }),
        teacher_id: intId({ required: true, label: 'Teacher ID' }),
        quantity: int({ min: 1, max: 100000, label: 'Quantity' }),
        notes: optStr('Notes', { maxLength: 1000 }),
      },
    },
  }),

  requestResource: validate({
    body: {
      fields: {
        name: reqStr('Name', { minLength: 2, maxLength: 200 }),
        type: ciEnum(['TEXTBOOK', 'LAB_EQUIPMENT', 'SOFTWARE', 'MATERIAL'], { required: true, label: 'Type' }),
        quantity: int({ required: true, min: 1, max: 100000, label: 'Quantity' }),
        reason: reqStr('Reason', { minLength: 3, maxLength: 2000 }),
      },
    },
  }),

  createExam: validate({
    body: {
      fields: {
        title: reqStr('Title', { minLength: 3, maxLength: 200 }),
        exam_type: optStr('Exam type', { maxLength: 50 }),
        grade: int({ required: true, min: 1, max: 12, label: 'Grade' }),
        selected_subjects: { type: 'array', required: true, minLength: 1, maxLength: 100, label: 'Subjects', each: intId({ label: 'Subject ID' }) },
        exam_date: date({ required: true, label: 'Exam date' }),
        duration_minutes: int({ required: true, min: 5, max: 600, label: 'Duration (minutes)' }),
        total_marks: num({ required: true, min: 1, max: 1000, label: 'Total marks' }),
      },
    },
  }),

  assignInvigilator: validate({
    body: {
      fields: {
        teacher_id: intId({ required: true, label: 'Teacher ID' }),
      },
    },
  }),

  updateExam: validate({
    body: {
      fields: {
        title: optStr('Title', { minLength: 3, maxLength: 200 }),
        exam_type: optStr('Exam type', { maxLength: 50 }),
        exam_date: optDate('Exam date'),
        duration_minutes: int({ min: 5, max: 600, label: 'Duration (minutes)' }),
        total_marks: num({ min: 1, max: 1000, label: 'Total marks' }),
      },
    },
  }),

  createEvaluationForm: validate({
    body: {
      fields: {
        title: reqStr('Title', { minLength: 3, maxLength: 200 }),
        description: optStr('Description', { maxLength: 2000 }),
        criteria: { type: 'any', label: 'Criteria' }, // Json column — shape varies
      },
    },
  }),

  submitEvaluationForm: validate({
    body: {
      fields: {
        evaluation_id: intId({ required: true, label: 'Evaluation ID' }),
        scores: { type: 'any', label: 'Scores' }, // Json — shape varies
        comments: optStr('Comments', { maxLength: 2000 }),
      },
    },
  }),

  directEvaluation: validate({
    body: {
      fields: {
        teacher_id: intId({ required: true, label: 'Teacher ID' }),
        evaluation_date: date({ required: true, label: 'Evaluation date' }),
        ratings: { type: 'any', label: 'Ratings' }, // Json — shape varies
        strengths: optStr('Strengths', { maxLength: 2000 }),
        areas_for_improvement: optStr('Areas for improvement', { maxLength: 2000 }),
        evaluator_comments: optStr('Evaluator comments', { maxLength: 2000 }),
        overall_recommendation: optStr('Recommendation', { maxLength: 50 }),
      },
    },
  }),

  sendEvaluationToStudent: validate({
    body: {
      fields: {
        teacher_id: intId({ required: true, label: 'Teacher ID' }),
        student_id: intId({ label: 'Student ID' }),
        evaluation_form_id: intId({ label: 'Evaluation form ID' }),
        message: optStr('Message', { maxLength: 1000 }),
        form_type: optStr('Form type', { maxLength: 20 }),
        send_to_all: bool({ label: 'Send to all' }),
      },
    },
  }),

  createMeeting: validate({
    body: {
      fields: {
        title: reqStr('Title', { minLength: 3, maxLength: 200 }),
        description: optStr('Description', { maxLength: 2000 }),
        scheduled_date: date({ required: true, label: 'Scheduled date' }),
        scheduled_time: date({ required: true, label: 'Scheduled time' }), // passed through new Date() in controller
        location: optStr('Location', { maxLength: 100 }),
        attendee_ids: { type: 'array', label: 'Attendees', maxLength: 200, each: intId({ label: 'User ID' }) },
      },
    },
  }),

  sendAnnouncement: validate({
    body: {
      fields: {
        title: reqStr('Title', { minLength: 3, maxLength: 200 }),
        message: reqStr('Message', { minLength: 3, maxLength: 5000 }),
        target_class_id: intId({ label: 'Target class ID' }),
      },
    },
  }),

  createIntervention: validate({
    body: {
      fields: {
        student_id: intId({ required: true, label: 'Student ID' }),
        type: ciEnum(['ACADEMIC', 'BEHAVIORAL', 'ATTENDANCE'], { required: true, label: 'Type' }),
        description: reqStr('Description', { minLength: 3, maxLength: 2000 }),
        actions: { type: 'any', label: 'Actions' }, // Json — shape varies
        start_date: date({ required: true, label: 'Start date' }),
        end_date: optDate('End date'),
      },
    },
  }),

  updateSettings: validate({
    body: {
      fields: {
        goals: { type: 'any', label: 'Goals' }, // Json — shape varies
        grading_scale: { type: 'any', label: 'Grading scale' },
        academic_calendar: { type: 'any', label: 'Academic calendar' },
        notification_preferences: { type: 'any', label: 'Notification preferences' },
      },
    },
  }),

  createCurriculumMap: validate({
    body: {
      fields: {
        subject_id: intId({ required: true, label: 'Subject ID' }),
        grade_level: int({ required: true, min: 1, max: 12, label: 'Grade level' }),
        term: reqStr('Term', { maxLength: 20 }),
        topics: { type: 'any', label: 'Topics' }, // Json — shape varies
        learning_objectives: { type: 'any', label: 'Learning objectives' },
        alignment_standards: { type: 'any', label: 'Alignment standards' },
      },
    },
  }),
};

// ==========================================================================
// PRINCIPAL (principalRoutes.js)
// ==========================================================================

const principal = {
  registerSeniorStaff: validate({
    body: {
      fields: {
        full_name: reqStr('Full name', { minLength: 2, maxLength: 120 }),
        email: email({ required: true, label: 'Email', maxLength: 150 }),
        phone_number: phone({ label: 'Phone number' }),
        // Optional: the controller auto-generates and emails a temporary
        // password when none is supplied.
        password: { type: 'password', label: 'Password', minLength: 8, maxLength: 100 },
        role: optStr('Role', { maxLength: 40 }), // role whitelist enforced in controller (PRINCIPAL_STAFF_ROLES)
        department: optStr('Department', { maxLength: 100 }),
        appointment_date: optDate('Appointment date'),
        age: int({ min: 18, max: 100, label: 'Age' }),
        gender: ciEnum(['MALE', 'FEMALE'], { label: 'Gender' }),
      },
    },
  }),

  updateSeniorStaff: validate({
    body: {
      fields: {
        full_name: optStr('Full name', { minLength: 2, maxLength: 120 }),
        email: email({ label: 'Email', maxLength: 150 }),
        phone_number: phone({ label: 'Phone number' }),
        department: optStr('Department', { maxLength: 100 }),
      },
    },
  }),

  terminateSeniorStaff: validate({
    query: {
      fields: {
        permanent: s({ label: 'Permanent flag', maxLength: 10 }),
      },
    },
    body: {
      fields: {
        reason: optStr('Reason', { maxLength: 1000 }),
        transfer_to: optStr('Transfer to', { maxLength: 200 }),
      },
    },
  }),

  createTeacher: validate({
    body: {
      fields: {
        full_name: reqStr('Full name', { minLength: 2, maxLength: 120 }),
        email: email({ required: true, label: 'Email', maxLength: 150 }),
        phone_number: phone({ label: 'Phone number' }),
        // Optional: the controller auto-generates and emails a temporary
        // password when none is supplied.
        password: { type: 'password', label: 'Password', minLength: 8, maxLength: 100 },
        department: optStr('Department', { maxLength: 100 }),
        qualification: ciEnum(['BACHELOR', 'MASTER', 'PHD', 'DIPLOMA', 'OTHER'], { label: 'Qualification' }),
        years_of_experience: int({ min: 0, max: 60, label: 'Years of experience' }),
        gender: ciEnum(['MALE', 'FEMALE'], { label: 'Gender' }),
        age: int({ min: 21, max: 100, label: 'Age' }),
        hire_date: optDate('Hire date'),
      },
    },
  }),

  updateTeacher: validate({
    body: {
      fields: {
        full_name: optStr('Full name', { minLength: 2, maxLength: 120 }),
        email: email({ label: 'Email', maxLength: 150 }),
        phone_number: phone({ label: 'Phone number' }),
        department: optStr('Department', { maxLength: 100 }),
        qualification: ciEnum(['BACHELOR', 'MASTER', 'PHD', 'DIPLOMA', 'OTHER'], { label: 'Qualification' }),
        years_of_experience: int({ min: 0, max: 60, label: 'Years of experience' }),
        gender: ciEnum(['MALE', 'FEMALE'], { label: 'Gender' }),
        age: int({ min: 21, max: 100, label: 'Age' }),
      },
    },
  }),

  deleteTeacherPermanent: validate({
    query: { fields: { permanent: s({ label: 'Permanent flag', maxLength: 10 }) } },
  }),

  staffStatus: validate({ body: { fields: { is_active: bool({ required: true, label: 'Active status' }) }, strict: true } }),

  departmentWrite: validate({
    body: {
      fields: {
        name: reqStr('Name', {
          minLength: 2, maxLength: 120,
          custom: (value) => containsUnicodeNumber(value) ? 'must not contain numbers' : null
        }),
        code: optStr('Code', { maxLength: 20 }),
        description: optStr('Description', { maxLength: 1000 }),
        head_of_department_id: intId({ label: 'Department head ID' }),
        is_active: bool({ label: 'Active' }),
      },
    },
  }),

  departmentUpdate: validate({
    body: {
      fields: {
        name: optStr('Name', {
          minLength: 2, maxLength: 120,
          custom: (value) => containsUnicodeNumber(value) ? 'must not contain numbers' : null
        }),
        code: optStr('Code', { maxLength: 20 }),
        description: optStr('Description', { maxLength: 1000 }),
        head_of_department_id: intId({ label: 'Department head ID' }),
        is_active: bool({ label: 'Active' }),
      },
    },
  }),

  schoolProfile: validate({
    body: {
      fields: {
        school_name: optStr('School name', { minLength: 2, maxLength: 150 }),
        address: optStr('Address', { minLength: 3, maxLength: 255 }),
        phone_number: phone({ label: 'Phone number' }),
        email: email({ label: 'Email', maxLength: 100 }),
        logo_url: optStr('Logo URL', { maxLength: 500 }),
        motto: optStr('Motto', { maxLength: 500 }),
        principal_name: optStr('Principal name', { minLength: 2, maxLength: 100 }),
      },
    },
  }),

  schoolSettings: validate({
    body: {
      fields: {
        school_name: optStr('School name', { minLength: 2, maxLength: 150 }),
        address: optStr('Address', { minLength: 3, maxLength: 255 }),
        phone: phone({ label: 'Phone' }),
        email: email({ label: 'Email', maxLength: 100 }),
        principal_name: optStr('Principal name', { minLength: 2, maxLength: 100 }),
        academic_year: optStr('Academic year', { maxLength: 20 }),
        current_term: optStr('Current term', { maxLength: 50 }),
        school_type: optStr('School type', { maxLength: 50 }),
        grades_offered: optStr('Grades offered', { maxLength: 20 }),
        established_year: int({ min: 1900, max: 2100, label: 'Established year' }),
        student_capacity: int({ min: 1, max: 100000, label: 'Student capacity' }),
        mission_statement: optStr('Mission statement', { maxLength: 1000 }),
        vision_statement: optStr('Vision statement', { maxLength: 1000 }),
      },
    },
  }),

  academicCalendar: validate({
    body: {
      fields: {
        academic_year: reqStr('Academic year', { minLength: 4, maxLength: 20 }),
        term_start_date: date({ required: true, label: 'Term start date' }),
        term_end_date: date({ required: true, label: 'Term end date' }),
        exam_period_start: optDate('Exam period start'),
        exam_period_end: optDate('Exam period end'),
        break_periods: optStr('Break periods', { maxLength: 2000 }),
        terms: { type: 'array', label: 'Terms', maxLength: 10 },
      },
    },
  }),

  academicYear: validate({
    body: {
      fields: {
        year_name: reqStr('Year name', { minLength: 4, maxLength: 20 }),
        start_date: date({ required: true, label: 'Start date' }),
        end_date: date({ required: true, label: 'End date' }),
        terms: { type: 'array', label: 'Terms', maxLength: 10 },
        breaks: { type: 'array', label: 'Breaks', maxLength: 10 },
      },
    },
  }),

  gradingScale: validate({
    body: {
      fields: {
        scale_name: reqStr('Scale name', { minLength: 2, maxLength: 50 }),
        grade_level: int({ required: true, min: 0, max: 12, label: 'Grade level' }),
        min_pass_score: num({ required: true, min: 0, max: 100, label: 'Minimum pass score' }),
        grading_criteria: { type: 'array', required: true, minLength: 1, label: 'Grading criteria', each: { type: 'any', label: 'Criterion' } },
      },
    },
  }),

  schoolFee: validate({
    body: {
      fields: {
        fee_name: reqStr('Fee name', { minLength: 2, maxLength: 100 }),
        fee_type: ciEnum(['TUITION', 'LAB', 'LIBRARY', 'EXTRACURRICULAR'], { required: true, label: 'Fee type' }),
        grade_level: int({ required: true, min: 0, max: 12, label: 'Grade level' }),
        amount: num({ required: true, min: 0, max: 1000000, label: 'Amount' }),
        description: optStr('Description', { maxLength: 1000 }),
        academic_year: reqStr('Academic year', { minLength: 4, maxLength: 20 }),
      },
    },
  }),

  academicPolicy: validate({
    body: {
      fields: {
        policy_name: reqStr('Policy name', { minLength: 3, maxLength: 200 }),
        policy_type: ciEnum(['ATTENDANCE', 'DISCIPLINE', 'DRESS_CODE', 'ACADEMIC'], { required: true, label: 'Policy type' }),
        content: reqStr('Content', { minLength: 5, maxLength: 20000 }),
        effective_date: date({ required: true, label: 'Effective date' }),
      },
    },
  }),

  academicPolicyUpdate: validate({
    body: {
      fields: {
        policy_name: optStr('Policy name', { minLength: 3, maxLength: 200 }),
        policy_type: ciEnum(['ATTENDANCE', 'DISCIPLINE', 'DRESS_CODE', 'ACADEMIC'], { label: 'Policy type' }),
        content: optStr('Content', { minLength: 5, maxLength: 20000 }),
        effective_date: optDate('Effective date'),
      },
    },
  }),

  budget: validate({
    body: {
      fields: {
        budget_name: optStr('Budget name', { maxLength: 200 }),
        academic_year: reqStr('Academic year', { minLength: 4, maxLength: 20 }),
        total_amount: num({ required: true, min: 0.01, max: 1000000000, label: 'Total amount' }),
        allocations: {
          type: 'array', label: 'Allocations', maxLength: 50,
          each: {
            type: 'object',
            fields: {
              category: ciEnum(['SALARIES', 'MATERIALS', 'INFRASTRUCTURE', 'MAINTENANCE', 'EXTRACURRICULAR', 'EQUIPMENT', 'UTILITIES', 'OTHER'], { required: true, label: 'Category' }),
              allocated_amount: num({ required: true, min: 0.01, label: 'Allocated amount' }),
              status: optStr('Status', { maxLength: 20 }), // controller normalizes invalid values to APPROVED
              proposed_by: optStr('Proposed by', { maxLength: 100 }),
              note: optStr('Note', { maxLength: 1000 }),
            },
          },
        },
      },
    },
  }),

  budgetAllocationApproval: validate({ body: { fields: approvalBody } }),
  expenditureApproval: validate({ body: { fields: approvalBody } }),
  purchaseRequestApproval: validate({ body: { fields: approvalBody } }),
  facilityApproval: validate({ body: { fields: approvalBody } }),
  disciplinaryApproval: validate({ body: { fields: approvalBody } }),

  recognizePTSAExecutive: validate({
    body: {
      fields: {
        user_id: intId({ required: true, label: 'User ID' }),
        position: ciEnum(['PRESIDENT', 'VICE_PRESIDENT', 'SECRETARY', 'TREASURER'], { required: true, label: 'Position' }),
        term_start: date({ required: true, label: 'Term start' }),
        term_end: date({ required: true, label: 'Term end' }),
      },
    },
  }),

  respondPTSAFeedback: validate({
    body: {
      fields: {
        response: reqStr('Response', { minLength: 3, maxLength: 5000 }),
      },
    },
  }),

  resolveGrievance: validate({
    body: {
      fields: {
        resolution: reqStr('Resolution', { minLength: 5, maxLength: 5000 }),
      },
    },
  }),

  approveStaffLeave: validate({
    body: {
      fields: {
        approval: bool({ required: true, label: 'Approval' }),
        rejection_reason: optStr('Rejection reason', { minLength: 3, maxLength: 1000 }),
      },
    },
  }),

  approveStaffTransfer: validate({
    body: {
      fields: {
        approval: bool({ label: 'Approval' }),
        note: optStr('Note', { maxLength: 1000 }),
        reason: optStr('Reason', { maxLength: 1000 }),
      },
    },
  }),

  createAnnouncement: validate({
    body: {
      fields: {
        title: reqStr('Title', { minLength: 3, maxLength: 200 }),
        content: reqStr('Content', { minLength: 5, maxLength: 5000 }),
        announcement_type: ciEnum(['GENERAL', 'URGENT', 'ACADEMIC', 'ADMINISTRATIVE'], { label: 'Announcement type' }),
        target_audience: ciEnum(['ALL', 'TEACHERS', 'STUDENTS', 'PARENTS', 'STAFF'], { label: 'Target audience' }),
        is_urgent: bool({ label: 'Urgent' }),
        attachment_url: optStr('Attachment URL', { maxLength: 500 }),
        expire_date: optDate('Expire date'),
      },
    },
  }),

  sendUrgentAlert: validate({
    body: {
      fields: {
        alert_type: ciEnum(['SCHOOL_CLOSURE', 'SECURITY', 'WEATHER', 'HEALTH'], { required: true, label: 'Alert type' }),
        title: reqStr('Title', { minLength: 3, maxLength: 200 }),
        message: reqStr('Message', { minLength: 3, maxLength: 5000 }),
        severity: ciEnum(['LOW', 'MEDIUM', 'HIGH', 'CRITICAL'], { label: 'Severity' }),
        target_audience: ciEnum(['ALL', 'TEACHERS', 'STUDENTS', 'PARENTS', 'STAFF'], { label: 'Target audience' }),
        delivery_method: ciEnum(['SMS', 'EMAIL', 'SMS_EMAIL', 'IN_APP'], { label: 'Delivery method' }),
      },
    },
  }),

  generateReport: validate({
    body: {
      fields: {
        report_type: optStr('Report type', { maxLength: 50 }),
      },
    },
  }),

  generateAnnualReport: validate({
    body: {
      fields: {
        academic_year: reqStr('Academic year', { minLength: 4, maxLength: 20 }),
      },
    },
  }),

  submitReportToWoreda: validate({
    body: {
      fields: {
        academic_year: optStr('Academic year', { maxLength: 20 }),
      },
    },
  }),

  auditLogQuery: validate({
    query: {
      fields: {
        user_id: intId({ label: 'User ID' }),
        action: optStr('Action', { maxLength: 100 }),
        start_date: optDate('Start date'),
        end_date: optDate('End date'),
      },
    },
  }),

  createSchoolEvent: validate({
    body: {
      fields: {
        event_name: reqStr('Event name', { minLength: 3, maxLength: 200 }),
        event_type: ciEnum(['OPEN_DAY', 'SPORTS', 'CULTURAL', 'EXAM', 'PARENT_TEACHER'], { required: true, label: 'Event type' }),
        description: optStr('Description', { maxLength: 2000 }),
        event_date: date({ required: true, label: 'Event date' }),
        start_time: s({ required: true, label: 'Start time', maxLength: 20 }),
        end_time: s({ required: true, label: 'End time', maxLength: 20 }),
        location: optStr('Location', { maxLength: 100 }),
      },
    },
  }),

  createPartnership: validate({
    body: {
      fields: {
        partner_name: reqStr('Partner name', { minLength: 2, maxLength: 200 }),
        partner_type: ciEnum(['NGO', 'UNIVERSITY', 'GOVERNMENT', 'PRIVATE_COMPANY'], { required: true, label: 'Partner type' }),
        partnership_type: ciEnum(['ACADEMIC', 'FINANCIAL', 'TECHNICAL', 'COMMUNITY'], { required: true, label: 'Partnership type' }),
        description: reqStr('Description', { minLength: 5, maxLength: 5000 }),
        start_date: date({ required: true, label: 'Start date' }),
        contact_person: optStr('Contact person', { maxLength: 100 }),
        contact_email: email({ label: 'Contact email', maxLength: 100 }),
        contact_phone: phone({ label: 'Contact phone' }),
      },
    },
  }),
};

// ==========================================================================
// PTSA (ptsaRoutes.js)
// ==========================================================================

const ptsa = {
  settingsProfile: validate({
    body: {
      fields: {
        full_name: reqStr('Full name', { minLength: 2, maxLength: 120 }),
        email: email({ required: true, label: 'Email', maxLength: 150 }),
        phone_number: optStr('Phone number', { maxLength: 30 }), // controller does its own loose check
        preferred_language: optStr('Preferred language', { maxLength: 20 }),
      },
    },
  }),

  ptsaProfile: validate({
    body: {
      fields: {
        position: optStr('Position', { maxLength: 60 }),
        term_start: optStr('Term start', { maxLength: 20 }), // YYYY-MM-DD enforced in controller
        term_end: optStr('Term end', { maxLength: 20 }),
        notification_preferences: { type: 'object', label: 'Notification preferences' },
      },
    },
  }),

  budgetAdvisory: validate({
    body: {
      fields: {
        advisory: reqStr('Advisory', { minLength: 5, maxLength: 5000 }),
      },
    },
  }),

  sipFeedback: validate({
    body: {
      fields: {
        feedback: reqStr('Feedback', { minLength: 3, maxLength: 5000 }),
      },
    },
  }),

  createMeeting: validate({
    body: {
      fields: {
        title: reqStr('Title', { minLength: 3, maxLength: 200 }),
        description: optStr('Description', { maxLength: 5000 }),
        date: reqStr('Date', { minLength: 4, maxLength: 30 }), // parseable date — controller validates
        time: reqStr('Time', { minLength: 1, maxLength: 20 }), // controller formats via toTimeValue
        location: optStr('Location', { maxLength: 200 }),
        agenda: { type: 'any', label: 'Agenda' }, // encoded into description by controller — shape varies
        meeting_type: ciEnum(['ONLINE', 'IN_PERSON'], { label: 'Meeting type' }),
        meeting_link: optStr('Meeting link', { maxLength: 500 }),
      },
    },
  }),

  updateMeetingStatus: validate({
    body: {
      fields: {
        status: ciEnum(['SCHEDULED', 'COMPLETED', 'CANCELLED'], { required: true, label: 'Status' }),
      },
    },
  }),

  uploadMeetingMinutes: validate({
    body: {
      fields: {
        meeting_id: intId({ required: true, label: 'Meeting ID' }),
        content: reqStr('Content', { minLength: 3, maxLength: 50000 }),
        action_items: { type: 'array', label: 'Action items', maxLength: 200 },
      },
    },
  }),

  submitFeedbackItem: validate({
    body: {
      fields: {
        recipient: optStr('Recipient', { maxLength: 50 }),
        subject: reqStr('Subject', { minLength: 3, maxLength: 200 }),
        message: reqStr('Message', { minLength: 3, maxLength: 5000 }),
        category: optStr('Category', { maxLength: 50 }), // free-form in controller
      },
    },
  }),

  updateFeedbackItem: validate({
    body: {
      fields: {
        subject: optStr('Subject', { minLength: 3, maxLength: 200 }),
        message: optStr('Message', { minLength: 3, maxLength: 5000 }),
        category: optStr('Category', { maxLength: 50 }),
      },
    },
  }),

  postAnnouncement: validate({
    body: {
      fields: {
        title: reqStr('Title', { minLength: 3, maxLength: 200 }),
        message: reqStr('Message', { minLength: 3, maxLength: 5000 }),
      },
    },
  }),

  updateAnnouncement: validate({
    body: {
      fields: {
        title: optStr('Title', { minLength: 3, maxLength: 200 }),
        message: optStr('Message', { minLength: 3, maxLength: 5000 }),
        is_active: bool({ label: 'Active' }),
      },
    },
  }),

  escalateGrievance: validate({
    body: {
      fields: {
        escalated_to: optStr('Escalated to', { maxLength: 100 }),
        notes: optStr('Notes', { maxLength: 2000 }),
      },
    },
  }),

  createSurvey: validate({
    body: {
      fields: {
        title: reqStr('Title', { minLength: 3, maxLength: 200 }),
        description: reqStr('Description', { minLength: 3, maxLength: 2000 }),
        target_audience: optStr('Target audience', { maxLength: 50 }),
        questions: {
          type: 'array', required: true, minLength: 1, maxLength: 100, label: 'Questions',
          each: { type: 'any', label: 'Question' }, // item shape varies — stored as Json
        },
      },
    },
  }),

  submitPolicyProposal: validate({
    body: {
      fields: {
        title: reqStr('Title', { minLength: 3, maxLength: 200 }),
        description: reqStr('Description', { minLength: 5, maxLength: 5000 }),
        category: optStr('Category', { maxLength: 50 }),
        priority: ciEnum(['LOW', 'MEDIUM', 'HIGH'], { label: 'Priority' }),
      },
    },
  }),

  createDiscussion: validate({
    body: {
      fields: {
        title: reqStr('Title', { minLength: 3, maxLength: 200 }),
        description: optStr('Description', { maxLength: 2000 }),
        category: optStr('Category', { maxLength: 50 }),
      },
    },
  }),

  sendDiscussionMessage: validate({
    body: {
      fields: {
        content: reqStr('Message', { minLength: 1, maxLength: 2000 }),
      },
    },
  }),

  updateDiscussionStatus: validate({
    body: {
      fields: {
        status: reqStr('Status', { maxLength: 20 }),
      },
    },
  }),
};

// ==========================================================================
// SIC (sicRoutes.js)
// ==========================================================================

const sic = {
  sipFeedback: validate({
    body: {
      fields: {
        sip_id: intId({ required: true, label: 'SIP ID' }),
        feedback: reqStr('Feedback', { minLength: 3, maxLength: 5000 }),
      },
    },
  }),

  proposeAmendment: validate({
    body: {
      fields: {
        sip_id: intId({ required: true, label: 'SIP ID' }),
        amendment_title: reqStr('Amendment title', { minLength: 3, maxLength: 200 }),
        amendment_description: reqStr('Amendment description', { minLength: 5, maxLength: 5000 }),
        priority: ciEnum(['LOW', 'MEDIUM', 'HIGH'], { label: 'Priority' }),
      },
    },
  }),

  submitAgendaItem: validate({
    body: {
      fields: {
        meeting_id: intId({ required: true, label: 'Meeting ID' }),
        title: reqStr('Title', { minLength: 3, maxLength: 200 }),
        description: optStr('Description', { maxLength: 2000 }),
        priority: ciEnum(['LOW', 'MEDIUM', 'HIGH'], { label: 'Priority' }),
      },
    },
  }),

  voteOnResolution: validate({
    body: {
      fields: {
        vote: ciEnum(['FOR', 'AGAINST', 'ABSTAIN'], { required: true, label: 'Vote' }),
      },
    },
  }),

  needsAssessment: validate({
    body: {
      fields: {
        assessment_name: reqStr('Assessment name', { minLength: 3, maxLength: 200 }),
        academic_year: reqStr('Academic year', { minLength: 4, maxLength: 20 }),
        assessment_type: optStr('Assessment type', { maxLength: 50 }),
        questions: { type: 'array', label: 'Questions', maxLength: 200 },
        target_audience: optStr('Target audience', { maxLength: 50 }),
      },
    },
  }),

  suggestPartner: validate({
    body: {
      fields: {
        partner_name: reqStr('Partner name', { minLength: 2, maxLength: 200 }),
        partner_type: ciEnum(['NGO', 'UNIVERSITY', 'GOVERNMENT', 'PRIVATE_COMPANY'], { required: true, label: 'Partner type' }),
        partnership_type: optStr('Partnership type', { maxLength: 50 }),
        description: optStr('Description', { maxLength: 2000 }),
        contact_person: optStr('Contact person', { maxLength: 100 }),
        contact_email: email({ label: 'Contact email', maxLength: 100 }),
        contact_phone: phone({ label: 'Contact phone' }),
      },
    },
  }),

  annualReport: validate({
    body: {
      fields: {
        academic_year: reqStr('Academic year', { minLength: 4, maxLength: 20 }),
        report_data: { type: 'any', label: 'Report data' },
        achievements: optStr('Achievements', { maxLength: 5000 }),
        recommendations: optStr('Recommendations', { maxLength: 5000 }),
      },
    },
  }),

  recommendation: validate({
    body: {
      fields: {
        title: reqStr('Title', { minLength: 3, maxLength: 200 }),
        description: reqStr('Description', { minLength: 5, maxLength: 5000 }),
        category: reqStr('Category', { minLength: 2, maxLength: 50 }),
        priority: ciEnum(['LOW', 'MEDIUM', 'HIGH'], { label: 'Priority' }),
      },
    },
  }),

  announcement: validate({
    body: {
      fields: {
        title: reqStr('Title', { minLength: 3, maxLength: 200 }),
        content: reqStr('Content', { minLength: 3, maxLength: 5000 }),
        announcement_type: ciEnum(['GENERAL', 'URGENT', 'ACADEMIC', 'ADMINISTRATIVE'], { label: 'Announcement type' }),
        target_audience: optStr('Target audience', { maxLength: 50 }),
      },
    },
  }),

  completeTraining: validate({
    body: {
      fields: {
        feedback: optStr('Feedback', { maxLength: 2000 }),
        rating: num({ min: 1, max: 5, label: 'Rating' }),
      },
    },
  }),

  updateProfile: validate({
    body: {
      fields: {
        full_name: optStr('Full name', { minLength: 2, maxLength: 120 }),
        phone_number: phone({ label: 'Phone number' }),
        profile_picture_url: optStr('Profile picture URL', { maxLength: 500 }),
      },
    },
  }),
};

// ==========================================================================
// VP ACADEMIC (vpAcademicRoutes.js)
// ==========================================================================

const vpAcademic = {
  manageSubjectOffering: validate({
    body: {
      fields: {
        subject_id: intId({ label: 'Subject ID' }),
        grade_levels: { type: 'array', label: 'Grade levels', maxLength: 20, each: int({ min: 1, max: 12 }) },
        credit_hour: num({ min: 0.5, max: 20, label: 'Credit hours' }),
        subject_name: optStr('Subject name', { maxLength: 120 }),
      },
    },
  }),

  curriculumObjectives: validate({
    body: {
      fields: {
        subject_id: intId({ required: true, label: 'Subject ID' }),
        grade_level: int({ required: true, min: 1, max: 12, label: 'Grade level' }),
        term: optStr('Term', { maxLength: 20 }), // defaults to 'Term 1' in controller
        objectives: { type: 'array', label: 'Objectives', maxLength: 200, each: s({ maxLength: 500 }) },
        learning_objectives: { type: 'array', label: 'Learning objectives', maxLength: 200, each: s({ maxLength: 500 }) },
        outcomes: { type: 'array', label: 'Outcomes', maxLength: 200, each: s({ maxLength: 500 }) },
        alignment_standards: { type: 'array', label: 'Alignment standards', maxLength: 200, each: s({ maxLength: 500 }) },
        topics: { type: 'any', label: 'Topics' },
      },
    },
  }),

  mapSubjectToDepartment: validate({
    body: {
      fields: {
        subject_id: intId({ required: true, label: 'Subject ID' }),
        department: reqStr('Department', { minLength: 2, maxLength: 100 }),
      },
    },
  }),

  semesterEvent: validate({
    body: {
      fields: {
        event_type: reqStr('Event type', { minLength: 2, maxLength: 50 }),
        title: reqStr('Title', { minLength: 2, maxLength: 200 }),
        description: optStr('Description', { maxLength: 2000 }),
        event_date: date({ required: true, label: 'Event date' }),
        start_time: s({ required: true, label: 'Start time', maxLength: 10 }), // parsed by controller
        end_time: s({ required: true, label: 'End time', maxLength: 10 }),
        class_name: optStr('Class name', { maxLength: 100 }),
        subject_name: optStr('Subject name', { maxLength: 100 }),
        location: optStr('Location', { maxLength: 100 }),
        term_number: int({ min: 1, max: 2, label: 'Term number' }),
      },
    },
  }),

  masterTimetable: validate({
    body: {
      fields: {
        academic_year: optStr('Academic year', { maxLength: 20 }),
        schedules: {
          type: 'array', required: true, minLength: 1, maxLength: 2000, label: 'Schedules',
          each: {
            type: 'object',
            fields: {
              class_id: intId({ required: true, label: 'Class ID' }),
              day_of_week: ciEnum(DAYS, { required: true, label: 'Day of week' }),
              period: int({ required: true, min: 1, max: 20, label: 'Period' }),
              subject_id: intId({ required: true, label: 'Subject ID' }),
              teacher_id: intId({ required: true, label: 'Teacher ID' }),
              room_number: optStr('Room number', { maxLength: 50 }),
              start_time: s({ label: 'Start time', maxLength: 10 }),
              end_time: s({ label: 'End time', maxLength: 10 }),
            },
            // schedules are passed straight to prisma.classSchedule.createMany —
            // reject keys that are not real columns (mass-assignment guard).
            custom: (item) => {
              if (!item || typeof item !== 'object') return null;
              const allowed = new Set(['class_id', 'day_of_week', 'period', 'subject_id', 'teacher_id', 'room_number', 'start_time', 'end_time']);
              const bad = Object.keys(item).filter((k) => !allowed.has(k));
              return bad.length ? `unexpected field(s): ${bad.join(', ')}` : null;
            },
          },
        },
      },
    },
  }),

  assignTeacherToClass: validate({
    body: {
      fields: {
        class_id: intId({ label: 'Class ID' }),
        class_subject_id: intId({ label: 'Class subject ID' }),
        subject_id: intId({ label: 'Subject ID' }),
        teacher_id: intId({ label: 'Teacher ID' }),
        day_of_week: ciEnum(DAYS, { label: 'Day of week' }),
        period: int({ min: 1, max: 20, label: 'Period' }),
        room_number: optStr('Room number', { maxLength: 50 }),
        start_time: s({ label: 'Start time', maxLength: 10 }),
        end_time: s({ label: 'End time', maxLength: 10 }),
      },
    },
  }),

  assignClassroom: validate({
    body: {
      fields: {
        schedule_id: intId({ required: true, label: 'Schedule ID' }),
        room_number: reqStr('Room number', { minLength: 1, maxLength: 50 }),
      },
    },
  }),

  editTimetable: validate({
    body: {
      fields: {
        day_of_week: ciEnum(DAYS, { label: 'Day of week' }),
        period: int({ min: 1, max: 20, label: 'Period' }),
        subject_id: intId({ label: 'Subject ID' }),
        teacher_id: intId({ label: 'Teacher ID' }),
        room_number: optStr('Room number', { maxLength: 50 }),
        start_time: s({ label: 'Start time', maxLength: 10 }),
        end_time: s({ label: 'End time', maxLength: 10 }),
      },
    },
  }),

  registerTeacher: validate({
    body: {
      fields: {
        full_name: reqStr('Full name', { minLength: 2, maxLength: 120 }),
        email: email({ required: true, label: 'Email', maxLength: 150 }),
        phone_number: phone({ label: 'Phone number' }),
        password: s({ label: 'Password', minLength: 8, maxLength: 100 }),
        department: optStr('Department', { maxLength: 100 }),
        degree_level: ciEnum(['BACHELOR', 'MASTER', 'PHD', 'DIPLOMA', 'OTHER'], { label: 'Degree level' }),
        gender: ciEnum(['MALE', 'FEMALE'], { label: 'Gender' }),
        age: int({ min: 21, max: 100, label: 'Age' }),
        experience_years: int({ min: 0, max: 60, label: 'Experience years' }),
        grade_levels: { type: 'array', label: 'Grade levels', maxLength: 20, each: int({ min: 1, max: 12 }) },
        subjects: arrStr({ label: 'Subjects', maxLength: 50 }),
      },
    },
  }),

  registerTA: validate({
    body: {
      fields: {
        full_name: reqStr('Full name', { minLength: 2, maxLength: 120 }),
        email: email({ required: true, label: 'Email', maxLength: 150 }),
        phone_number: phone({ label: 'Phone number' }),
        password: reqStr('Password', { minLength: 8, maxLength: 100 }),
        department: optStr('Department', { maxLength: 100 }),
        employee_id: optStr('Employee ID', { maxLength: 30 }),
      },
    },
  }),

  editTeacher: validate({
    body: {
      fields: {
        full_name: optStr('Full name', { minLength: 2, maxLength: 120 }),
        email: email({ label: 'Email', maxLength: 150 }),
        phone_number: phone({ label: 'Phone number' }),
        department: optStr('Department', { maxLength: 100 }),
        degree_level: ciEnum(['BACHELOR', 'MASTER', 'PHD', 'DIPLOMA', 'OTHER'], { label: 'Degree level' }),
        gender: ciEnum(['MALE', 'FEMALE'], { label: 'Gender' }),
        age: int({ min: 21, max: 100, label: 'Age' }),
        experience_years: int({ min: 0, max: 60, label: 'Experience years' }),
        grade_levels: { type: 'array', label: 'Grade levels', maxLength: 20, each: int({ min: 1, max: 12 }) },
        subjects: arrStr({ label: 'Subjects', maxLength: 50 }),
      },
    },
  }),

  teacherDepartment: validate({
    body: {
      fields: {
        department: reqStr('Department', { minLength: 2, maxLength: 100 }),
      },
    },
  }),

  teacherHomeroom: validate({
    body: {
      fields: {
        class_id: intId({ required: true, label: 'Class ID' }),
      },
    },
  }),

  teacherSubjects: validate({
    body: {
      fields: {
        class_subject_ids: { type: 'array', required: true, minLength: 1, maxLength: 100, label: 'Class subject IDs', each: intId({ label: 'Class subject ID' }) },
      },
    },
  }),

  removeTeacher: validate({
    body: {
      fields: {
        reason: optStr('Reason', { maxLength: 500 }),
      },
    },
  }),

  registerStudent: validate({
    body: {
      fields: {
        first_name: optStr('First name', { minLength: 2, maxLength: 60 }),
        middle_name: optStr('Middle name', { maxLength: 60 }),
        last_name: optStr('Last name', { minLength: 2, maxLength: 60 }),
        full_name: optStr('Full name', { minLength: 3, maxLength: 120 }), // legacy
        date_of_birth: optDate('Date of birth'),
        gender: ciEnum(['MALE', 'FEMALE'], { label: 'Gender' }),
        nationality: optStr('Nationality', { maxLength: 60 }),
        religion: optStr('Religion', { maxLength: 60 }),
        home_address: optStr('Home address', { maxLength: 255 }),
        email: email({ label: 'Email', maxLength: 150 }),
        phone_number: phone({ label: 'Phone number' }),
        emergency_contact_name: optStr('Emergency contact name', { maxLength: 120 }),
        emergency_contact_phone: phone({ label: 'Emergency contact phone' }),
        grade_level: int({ min: 1, max: 12, label: 'Grade level' }),
        department_id: intId({ label: 'Department ID' }),
        admission_date: optDate('Admission date'),
        guardian_name: optStr('Guardian name', { maxLength: 120 }),
        relationship: optStr('Relationship', { maxLength: 50 }),
        guardian_phone: phone({ label: 'Guardian phone' }),
        guardian_email: email({ label: 'Guardian email', maxLength: 150 }),
        guardian_password: s({ label: 'Guardian password', minLength: 6, maxLength: 100 }),
        username: optStr('Username', { maxLength: 60 }),
        password: s({ label: 'Password', minLength: 6, maxLength: 100 }),
        send_credentials: { type: 'any', label: 'Send credentials' },
        terms_agreed: {
          label: 'Terms agreement',
          custom: (v) => (v === false || v === 'false' || v === 0 || v === '0')
            ? 'Terms and conditions must be agreed to'
            : null,
        },
        student_number: optStr('Student number', { maxLength: 30 }),
        current_class_id: intId({ label: 'Class ID' }),
      },
    },
  }),

  bulkImportStudents: validate({
    body: {
      fields: {
        students: {
          type: 'array', required: true, minLength: 1, maxLength: 500, label: 'Students',
          each: {
            type: 'object',
            fields: {
              full_name: reqStr('Full name', { minLength: 3, maxLength: 120 }),
              email: email({ required: true, label: 'Email', maxLength: 150 }),
              gender: ciEnum(['MALE', 'FEMALE'], { label: 'Gender' }),
              phone_number: phone({ label: 'Phone number' }),
              password: s({ label: 'Password', minLength: 6, maxLength: 100 }),
              student_number: optStr('Student number', { maxLength: 30 }),
              class_id: intId({ label: 'Class ID' }),
              grade_level: int({ min: 1, max: 12, label: 'Grade level' }),
              date_of_birth: optDate('Date of birth'),
            },
          },
        },
      },
    },
  }),

  assignStudentToClass: validate({
    body: {
      fields: {
        class_id: intId({ required: true, label: 'Class ID' }),
      },
    },
  }),

  editStudent: validate({
    body: {
      fields: {
        full_name: optStr('Full name', { minLength: 3, maxLength: 120 }),
        email: email({ label: 'Email', maxLength: 150 }),
        phone_number: phone({ label: 'Phone number' }),
        class_id: intId({ label: 'Class ID' }),
        gender: ciEnum(['MALE', 'FEMALE'], { label: 'Gender' }),
      },
    },
  }),

  transferStudent: validate({
    body: {
      fields: {
        new_class_id: intId({ required: true, label: 'New class ID' }),
        reason: optStr('Reason', { maxLength: 1000 }),
        transfer_date: optDate('Transfer date'),
      },
    },
  }),

  archiveStudent: validate({
    body: {
      fields: {
        reason: optStr('Reason', { maxLength: 1000 }),
      },
    },
  }),

  examSchedule: validate({
    body: {
      fields: {
        class_subject_id: intId({ required: true, label: 'Class subject ID' }),
        title: reqStr('Title', { minLength: 3, maxLength: 200 }),
        exam_type: ciEnum(['MIDTERM', 'FINAL', 'UNIT_TEST', 'PRACTICAL', 'QUIZ', 'TEST'], { required: true, label: 'Exam type' }),
        exam_date: date({ required: true, label: 'Exam date' }),
        exam_time: optStr('Exam time', { maxLength: 20 }),
        duration_minutes: int({ required: true, min: 15, max: 360, label: 'Duration (minutes)' }),
        total_marks: num({ required: true, min: 1, max: 500, label: 'Total marks' }),
        room: optStr('Room', { maxLength: 50 }),
        coordinator: optStr('Coordinator', { maxLength: 100 }),
        invigilator_ids: { type: 'array', label: 'Invigilators', maxLength: 100, each: intId({ label: 'Teacher ID' }) },
      },
    },
  }),

  autoScheduleExams: validate({
    body: {
      fields: {
        title_prefix: optStr('Title prefix', { maxLength: 100 }),
        exam_type: ciEnum(['MIDTERM', 'FINAL', 'UNIT_TEST', 'PRACTICAL', 'QUIZ', 'TEST'], { label: 'Exam type' }),
        start_date: date({ required: true, label: 'Start date' }),
        end_date: date({ required: true, label: 'End date' }),
        first_slot_time: optStr('First slot time', { maxLength: 10 }),
        second_slot_time: optStr('Second slot time', { maxLength: 10 }),
        slots_per_day: int({ min: 1, max: 2, label: 'Slots per day' }),
        duration_minutes: int({ min: 15, max: 360, label: 'Duration (minutes)' }),
        total_marks: num({ min: 1, max: 500, label: 'Total marks' }),
        rooms: { type: 'array', label: 'Rooms', maxLength: 100, each: s({ minLength: 1, maxLength: 50 }) },
        class_ids: { type: 'array', label: 'Class IDs', maxLength: 500, each: intId({ label: 'Class ID' }) },
        assign_invigilators: { type: 'any', label: 'Assign invigilators' },
        auto_approve: { type: 'any', label: 'Auto approve' },
      },
    },
  }),

  updateExamSchedule: validate({
    body: {
      fields: {
        title: optStr('Title', { minLength: 3, maxLength: 200 }),
        exam_date: optDate('Exam date'),
        exam_time: optStr('Exam time', { maxLength: 20 }),
        duration_minutes: int({ min: 15, max: 360, label: 'Duration (minutes)' }),
        total_marks: num({ min: 1, max: 500, label: 'Total marks' }),
        room: optStr('Room', { maxLength: 50 }),
        exam_type: ciEnum(['MIDTERM', 'FINAL', 'UNIT_TEST', 'PRACTICAL', 'QUIZ', 'TEST'], { label: 'Exam type' }),
      },
    },
  }),

  assignInvigilators: validate({
    body: {
      fields: {
        teacher_ids: { type: 'array', required: true, minLength: 1, maxLength: 100, label: 'Teacher IDs', each: intId({ label: 'Teacher ID' }) },
      },
    },
  }),

  nationalExamResults: validate({
    body: {
      fields: {
        exam_type: optStr('Exam type', { maxLength: 20 }),
        grade_level: int({ min: 1, max: 12, label: 'Grade level' }),
        results: {
          type: 'array', required: true, minLength: 1, maxLength: 5000, label: 'Results',
          each: {
            type: 'object',
            fields: {
              exam_id: intId({ required: true, label: 'Exam ID' }),
              student_id: intId({ required: true, label: 'Student ID' }),
              score: num({ required: true, min: 0, max: 1000, label: 'Score' }),
              letter_grade: optStr('Letter grade', { maxLength: 5 }),
            },
          },
        },
      },
    },
  }),

  academicReport: validate({
    body: {
      fields: {
        report_type: optStr('Report type', { maxLength: 50 }),
        grade_level: int({ min: 1, max: 12, label: 'Grade level' }),
        subject_id: intId({ label: 'Subject ID' }),
        start_date: optDate('Start date'),
        end_date: optDate('End date'),
      },
    },
  }),

  transcript: validate({
    body: {
      fields: {
        student_id: intId({ required: true, label: 'Student ID' }),
      },
    },
  }),

  reviewLessonPlan: validate({
    body: {
      fields: {
        status: ciEnum(['APPROVED', 'REJECTED'], { required: true, label: 'Status' }),
        review_comments: optStr('Review comments', { maxLength: 2000 }),
      },
    },
  }),

  scheduleConference: validate({
    body: {
      fields: {
        title: reqStr('Title', { minLength: 3, maxLength: 200 }),
        description: optStr('Description', { maxLength: 2000 }),
        scheduled_date: date({ required: true, label: 'Scheduled date' }),
        scheduled_time: s({ required: true, label: 'Scheduled time', maxLength: 20 }),
        location: optStr('Location', { maxLength: 100 }),
      },
    },
  }),

  parentAlert: validate({
    body: {
      fields: {
        title: reqStr('Title', { minLength: 3, maxLength: 200 }),
        message: reqStr('Message', { minLength: 3, maxLength: 5000 }),
        student_id: intId({ label: 'Student ID' }),
        student_ids: { type: 'array', label: 'Student IDs', maxLength: 1000, each: intId({ label: 'Student ID' }) },
        alert_type: optStr('Alert type', { maxLength: 30 }),
        target_audience: ciEnum(['ALL', 'STUDENTS', 'TEACHERS', 'PARENTS', 'STAFF'], { label: 'Target audience' }),
      },
    },
  }),

  assignDepartmentHead: validate({
    body: {
      fields: {
        user_id: intId({ required: true, label: 'User ID' }),
        department: reqStr('Department', { minLength: 2, maxLength: 100 }),
        employee_id: optStr('Employee ID', { maxLength: 30 }),
      },
    },
  }),

  teacherEvaluation: validate({
    body: {
      fields: {
        teacher_id: intId({ required: true, label: 'Teacher ID' }),
        rating: num({ required: true, min: 1, max: 5, label: 'Rating' }),
        comments: reqStr('Comments', { minLength: 3, maxLength: 2000 }),
        term: optStr('Term', { maxLength: 20 }),
      },
    },
  }),

  announcement: validate({
    body: {
      fields: {
        title: reqStr('Title', { minLength: 3, maxLength: 200 }),
        content: optStr('Content', { minLength: 5, maxLength: 5000 }),
        message: optStr('Message', { minLength: 5, maxLength: 5000 }),
        target_audience: ciEnum(['ALL', 'TEACHERS', 'STUDENTS', 'PARENTS', 'STAFF'], { label: 'Target audience' }),
        target_roles: optStr('Target roles', { maxLength: 200 }),
        is_urgent: { type: 'any', label: 'Urgent flag' },
      },
    },
  }),

  academicCalendar: validate({
    body: {
      fields: {
        year_name: reqStr('Year name', { minLength: 4, maxLength: 20 }),
        start_date: date({ required: true, label: 'Start date' }),
        end_date: date({ required: true, label: 'End date' }),
        is_current: { type: 'any', label: 'Current year flag' },
        terms: { type: 'array', required: true, label: 'Terms', minLength: 1, maxLength: 10 },
      },
    },
  }),

  gradingScale: validate({
    body: {
      fields: {
        grade_level: int({ required: true, min: 0, max: 12, label: 'Grade level' }),
        scale: { type: 'any', label: 'Grading scale' }, // Json — shape varies
      },
    },
  }),

  updateProfile: validate({
    body: {
      fields: {
        full_name: optStr('Full name', { minLength: 2, maxLength: 120 }),
        email: email({ label: 'Email', maxLength: 150 }),
        phone_number: phone({ label: 'Phone number' }),
        current_password: s({ label: 'Current password', maxLength: 100 }),
        new_password: s({ label: 'New password', minLength: 8, maxLength: 100 }),
      },
    },
  }),

  auditLogQuery: validate({
    query: {
      fields: {
        user_id: intId({ label: 'User ID' }),
        action: optStr('Action', { maxLength: 100 }),
        start_date: optDate('Start date'),
        end_date: optDate('End date'),
      },
    },
  }),

  // UC-106: teacher-course assignment approvals
  courseAssignmentReject: validate({
    body: {
      fields: {
        reason: reqStr('Rejection reason', { minLength: 3, maxLength: 1000 }),
      },
    },
  }),
  courseAssignmentQuery: validate({
    query: {
      fields: {
        status: ciEnum(['PENDING', 'APPROVED', 'REJECTED'], { label: 'Status' }),
        academic_year: optStr('Academic year', { maxLength: 20 }),
        search: optStr('Search', { maxLength: 100 }),
        page: int({ min: 1, max: 100000, label: 'Page' }),
        limit: int({ min: 1, max: 100, label: 'Limit' }),
      },
    },
  }),

  // UC-60: faculties & departments
  facultyWrite: validate({
    body: {
      fields: {
        name: reqStr('Faculty name', { minLength: 2, maxLength: 150 }),
        code: optStr('Faculty code', { maxLength: 20 }),
        description: optStr('Description', { maxLength: 2000 }),
        is_active: bool({ label: 'Active flag' }),
      },
    },
  }),
  departmentWrite: validate({
    body: {
      fields: {
        name: reqStr('Department name', { minLength: 2, maxLength: 100 }),
        code: optStr('Department code', { maxLength: 20 }),
        description: optStr('Description', { maxLength: 2000 }),
        faculty_id: intId({ label: 'Faculty ID' }),
        is_active: bool({ label: 'Active flag' }),
      },
    },
  }),
  facultyUpdate: validate({
    body: {
      fields: {
        name: optStr('Faculty name', { minLength: 2, maxLength: 150 }),
        code: optStr('Faculty code', { maxLength: 20 }),
        description: optStr('Description', { maxLength: 2000 }),
        is_active: bool({ label: 'Active flag' }),
      },
    },
  }),
  departmentUpdate: validate({
    body: {
      fields: {
        name: optStr('Department name', { minLength: 2, maxLength: 100 }),
        code: optStr('Department code', { maxLength: 20 }),
        description: optStr('Description', { maxLength: 2000 }),
        // faculty_id may be null to clear the association
        faculty_id: { type: 'any', label: 'Faculty ID' },
        is_active: bool({ label: 'Active flag' }),
      },
    },
  }),
  departmentHeadAssign: validate({
    body: {
      fields: {
        user_id: intId({ required: true, label: 'User ID' }),
      },
    },
  }),
};

// ==========================================================================
// VP ADMIN (vpAdminRoutes.js) — strict schemas double as mass-assignment fix
// ==========================================================================

// Writable columns per Prisma model (PKs, FKs set by the server, and audit
// timestamps are intentionally excluded so strict mode rejects them).

const assetFields = {
  asset_name: optStr('Asset name', { maxLength: 200 }),
  asset_code: optStr('Asset code', { maxLength: 50 }),
  category: optStr('Category', { maxLength: 50 }),
  quantity: int({ min: 0, max: 1000000, label: 'Quantity' }),
  unit_cost: num({ min: 0, label: 'Unit cost' }),
  purchase_date: optDate('Purchase date'),
  location: optStr('Location', { maxLength: 100 }),
  condition: ciEnum(['NEW', 'GOOD', 'FAIR', 'DAMAGED'], { label: 'Condition' }),
  status: ciEnum(['AVAILABLE', 'IN_USE', 'MAINTENANCE', 'RETIRED'], { label: 'Status' }),
  assigned_to: optStr('Assigned to', { maxLength: 100 }),
  serial_number: optStr('Serial number', { maxLength: 100 }),
  brand: optStr('Brand', { maxLength: 100 }),
  model: optStr('Model', { maxLength: 100 }),
  warranty_expiry: optDate('Warranty expiry'),
  supplier: optStr('Supplier', { maxLength: 200 }),
  description: optStr('Description', { maxLength: 2000 }),
  notes: optStr('Notes', { maxLength: 2000 }),
};

const facilityFields = {
  facility_name: optStr('Facility name', { maxLength: 200 }),
  facility_type: ciEnum(['CLASSROOM', 'LAB', 'LIBRARY', 'HALL', 'PLAYGROUND', 'TOILET', 'OFFICE'], { label: 'Facility type' }),
  capacity: int({ min: 0, max: 100000, label: 'Capacity' }),
  location: optStr('Location', { maxLength: 100 }),
  building: optStr('Building', { maxLength: 50 }),
  floor: int({ min: -5, max: 200, label: 'Floor' }),
  amenities: arrStr({ label: 'Amenities', maxLength: 100 }),
  status: ciEnum(['AVAILABLE', 'UNDER_MAINTENANCE', 'CLOSED'], { label: 'Status' }),
  description: optStr('Description', { maxLength: 2000 }),
  contact_person: optStr('Contact person', { maxLength: 100 }),
  contact_phone: phone({ label: 'Contact phone' }),
  operating_hours: optStr('Operating hours', { maxLength: 100 }),
  area_sqft: int({ min: 0, max: 1000000, label: 'Area (sqft)' }),
  responsible_department: optStr('Responsible department', { maxLength: 100 }),
  notes: optStr('Notes', { maxLength: 2000 }),
};

const expenditureFields = {
  budget_id: intId({ label: 'Budget ID' }),
  category: optStr('Category', { maxLength: 50 }),
  description: optStr('Description', { maxLength: 2000 }),
  amount: num({ min: 0, label: 'Amount' }),
  expenditure_date: optDate('Expenditure date'),
  receipt_url: optStr('Receipt URL', { maxLength: 500 }),
};

const incomeFields = {
  budget_id: intId({ label: 'Budget ID' }),
  income_source: optStr('Income source', { maxLength: 50 }),
  amount: num({ min: 0, label: 'Amount' }),
  description: optStr('Description', { maxLength: 2000 }),
  income_date: optDate('Income date'),
  received_by: intId({ label: 'Received by (user ID)' }),
  reference: optStr('Reference', { maxLength: 100 }),
  receipt_url: optStr('Receipt URL', { maxLength: 500 }),
};

const purchaseRequestFields = {
  item_name: optStr('Item name', { maxLength: 200 }),
  item_description: optStr('Item description', { maxLength: 2000 }),
  quantity: int({ min: 1, max: 1000000, label: 'Quantity' }),
  unit_cost: num({ min: 0, label: 'Unit cost' }),
  total_cost: num({ min: 0, label: 'Total cost' }),
  category: optStr('Category', { maxLength: 50 }),
  priority: ciEnum(['LOW', 'MEDIUM', 'HIGH', 'URGENT'], { label: 'Priority' }),
  supplier_id: intId({ label: 'Supplier ID' }),
  justification: optStr('Justification', { maxLength: 2000 }),
  expected_delivery: optDate('Expected delivery'),
  order_date: optDate('Order date'),
  actual_delivery: optDate('Actual delivery'),
  notes: optStr('Notes', { maxLength: 2000 }),
  receipt_url: optStr('Receipt URL', { maxLength: 500 }),
};

const staffFields = {
  employee_id: optStr('Employee ID', { maxLength: 20 }),
  role: optStr('Role', { maxLength: 50 }),
  department: optStr('Department', { maxLength: 100 }),
  hire_date: optDate('Hire date'),
  salary: num({ min: 0, label: 'Salary' }),
  work_schedule: { type: 'object', label: 'Work schedule' },
  is_active: bool({ label: 'Active' }),
  // SecurityPersonnel profile fields (used when role is SECURITY)
  shift: ciEnum(['MORNING', 'AFTERNOON', 'NIGHT', 'ROTATING'], { label: 'Shift' }),
  patrol_route: optStr('Patrol route', { maxLength: 2000 }),
  assigned_area: optStr('Assigned area', { maxLength: 100 }),
};

const disciplinaryFields = {
  student_id: intId({ label: 'Student ID' }),
  action_type: ciEnum(['WARNING', 'SUSPENSION', 'PROBATION', 'EXPULSION'], { label: 'Action type' }),
  reason: optStr('Reason', { maxLength: 2000 }),
  start_date: optDate('Start date'),
  end_date: optDate('End date'),
  duration_days: int({ min: 0, max: 3650, label: 'Duration (days)' }),
  status: ciEnum(['PENDING', 'APPROVED', 'ACTIVE', 'COMPLETED', 'CANCELLED'], { label: 'Status' }),
  notes: optStr('Notes', { maxLength: 2000 }),
};

const inventoryFields = {
  item_name: optStr('Item name', { maxLength: 200 }),
  item_code: optStr('Item code', { maxLength: 50 }),
  category: optStr('Category', { maxLength: 50 }),
  description: optStr('Description', { maxLength: 2000 }),
  unit_of_measure: optStr('Unit of measure', { maxLength: 20 }),
  current_stock: int({ min: 0, max: 10000000, label: 'Current stock' }),
  reorder_level: int({ min: 0, max: 10000000, label: 'Reorder level' }),
  max_stock: int({ min: 0, max: 10000000, label: 'Max stock' }),
  unit_cost: num({ min: 0, label: 'Unit cost' }),
  location: optStr('Location', { maxLength: 100 }),
  brand: optStr('Brand', { maxLength: 100 }),
  model: optStr('Model', { maxLength: 100 }),
  supplier: optStr('Supplier', { maxLength: 200 }),
  reorder_lead_time: int({ min: 0, max: 3650, label: 'Reorder lead time (days)' }),
  shelf_life: optStr('Shelf life', { maxLength: 100 }),
  storage_requirements: optStr('Storage requirements', { maxLength: 1000 }),
  minimum_order_quantity: int({ min: 0, max: 1000000, label: 'Minimum order quantity' }),
  notes: optStr('Notes', { maxLength: 2000 }),
  supplier_id: intId({ label: 'Supplier ID' }),
  last_restocked: optDate('Last restocked'),
};

const supplierFields = {
  supplier_name: optStr('Supplier name', { maxLength: 200 }),
  contact_person: optStr('Contact person', { maxLength: 100 }),
  email: email({ label: 'Email', maxLength: 100 }),
  phone_number: phone({ label: 'Phone number' }),
  address: optStr('Address', { maxLength: 500 }),
  products_services: arrStr({ label: 'Products/services', maxLength: 100 }),
  is_approved: bool({ label: 'Approved' }),
  rating: int({ min: 1, max: 5, label: 'Rating' }),
  notes: optStr('Notes', { maxLength: 2000 }),
  tax_id: optStr('Tax ID', { maxLength: 50 }),
  website: optStr('Website', { maxLength: 255 }),
  payment_terms: optStr('Payment terms', { maxLength: 100 }),
  credit_limit: num({ min: 0, label: 'Credit limit' }),
  delivery_time: optStr('Delivery time', { maxLength: 100 }),
  business_license: optStr('Business license', { maxLength: 100 }),
  bank_account: optStr('Bank account', { maxLength: 100 }),
};

const incidentFields = {
  incident_type: ciEnum(['STUDENT_MISCONDUCT', 'STAFF_MISCONDUCT', 'FACILITY_ISSUE', 'SAFETY'], { label: 'Incident type' }),
  incident_date: optDate('Incident date'),
  incident_time: timeStr('Incident time'),
  involved_person_name: optStr('Involved person name', { maxLength: 200 }),
  involved_person_type: ciEnum(['STUDENT', 'TEACHER', 'NON_ACADEMIC_STAFF'], { label: 'Involved person type' }),
  description: optStr('Description', { maxLength: 5000 }),
  location: optStr('Location', { maxLength: 100 }),
  witnesses: { type: 'any', label: 'Witnesses' }, // array or CSV string — handled in controller
  priority: ciEnum(['LOW', 'MEDIUM', 'HIGH', 'URGENT'], { label: 'Priority' }),
  severity: ciEnum(['MINOR', 'MODERATE', 'MAJOR', 'CRITICAL'], { label: 'Severity' }),
  immediate_action: optStr('Immediate action', { maxLength: 2000 }),
  follow_up_required: optStr('Follow-up required', { maxLength: 2000 }),
  evidence_notes: optStr('Evidence notes', { maxLength: 2000 }),
  resolution_notes: optStr('Resolution notes', { maxLength: 2000 }),
  reporter_contact: optStr('Reporter contact', { maxLength: 100 }),
};

const visitorLogFields = {
  visitor_name: optStr('Visitor name', { maxLength: 100 }),
  visitor_type: ciEnum(['PARENT', 'CONTRACTOR', 'OFFICIAL', 'DELIVERY', 'OTHER'], { label: 'Visitor type' }),
  purpose: optStr('Purpose', { maxLength: 2000 }),
  person_to_visit: optStr('Person to visit', { maxLength: 100 }),
  id_type: ciEnum(['NATIONAL_ID', 'PASSPORT', 'DRIVING_LICENSE'], { label: 'ID type' }),
  id_number: optStr('ID number', { maxLength: 50 }),
  phone_number: phone({ label: 'Phone number' }),
  vehicle_plate: optStr('Vehicle plate', { maxLength: 20 }),
  notes: optStr('Notes', { maxLength: 1000 }),
  logged_by: intId({ label: 'Logged by (user ID)' }),
};

const safetyEquipmentFields = {
  equipment_type: ciEnum(['FIRE_EXTINGUISHER', 'SMOKE_DETECTOR', 'FIRST_AID_KIT', 'EMERGENCY_LIGHT'], { label: 'Equipment type' }),
  equipment_name: optStr('Equipment name', { maxLength: 200 }),
  location: optStr('Location', { maxLength: 100 }),
  facility_id: intId({ label: 'Facility ID' }),
  installation_date: optDate('Installation date'),
  last_inspection: optDate('Last inspection'),
  next_inspection: optDate('Next inspection'),
  expiry_date: optDate('Expiry date'),
  status: ciEnum(['OPERATIONAL', 'EXPIRED', 'DAMAGED', 'NEEDS_INSPECTION'], { label: 'Status' }),
  notes: optStr('Notes', { maxLength: 1000 }),
};

const cctvFields = {
  camera_name: optStr('Camera name', { maxLength: 200 }),
  location: optStr('Location', { maxLength: 100 }),
  facility_id: intId({ label: 'Facility ID' }),
  camera_type: ciEnum(['DOME', 'BULLET', 'PTZ'], { label: 'Camera type' }),
  ip_address: optStr('IP address', { maxLength: 50 }),
  status: ciEnum(['OPERATIONAL', 'OFFLINE', 'MAINTENANCE'], { label: 'Status' }),
  last_checked: optDate('Last checked'),
  notes: optStr('Notes', { maxLength: 1000 }),
};

const vehicleFields = {
  vehicle_number: optStr('Vehicle number', { maxLength: 20 }),
  vehicle_type: ciEnum(['BUS', 'VAN', 'CAR', 'TRUCK'], { label: 'Vehicle type' }),
  capacity: int({ min: 0, max: 1000, label: 'Capacity' }),
  make: optStr('Make', { maxLength: 50 }),
  model: optStr('Model', { maxLength: 50 }),
  year: int({ min: 1990, max: 2035, label: 'Year' }),
  fuel_type: ciEnum(['PETROL', 'DIESEL', 'ELECTRIC'], { label: 'Fuel type' }),
  condition: ciEnum(['NEW', 'GOOD', 'FAIR', 'POOR'], { label: 'Condition' }),
  status: ciEnum(['AVAILABLE', 'IN_USE', 'MAINTENANCE', 'OUT_OF_SERVICE'], { label: 'Status' }),
  purchase_date: optDate('Purchase date'),
  last_service: optDate('Last service'),
  next_service: optDate('Next service'),
  notes: optStr('Notes', { maxLength: 1000 }),
};

const vehicleMaintenanceFields = {
  vehicle_id: intId({ label: 'Vehicle ID' }),
  maintenance_type: ciEnum(['ROUTINE_SERVICE', 'REPAIR', 'INSPECTION', 'TIRE_CHANGE'], { label: 'Maintenance type' }),
  description: optStr('Description', { maxLength: 2000 }),
  service_date: optDate('Service date'),
  odometer_reading: int({ min: 0, label: 'Odometer reading' }),
  cost: num({ min: 0, label: 'Cost' }),
  performed_by: optStr('Performed by', { maxLength: 100 }),
  service_provider: optStr('Service provider', { maxLength: 200 }),
  next_service_date: optDate('Next service date'),
  notes: optStr('Notes', { maxLength: 1000 }),
};

const driverAssignmentFields = {
  vehicle_id: intId({ label: 'Vehicle ID' }),
  driver_id: intId({ label: 'Driver ID' }),
  assigned_date: date({ label: 'Assigned date' }),
  shift: ciEnum(['MORNING', 'AFTERNOON', 'FULL_DAY'], { label: 'Shift' }),
  route: optStr('Route', { maxLength: 2000 }),
  is_primary: bool({ label: 'Primary driver' }),
  notes: optStr('Notes', { maxLength: 1000 }),
};

const transportScheduleFields = {
  vehicle_id: intId({ label: 'Vehicle ID' }),
  route_name: optStr('Route name', { maxLength: 200 }),
  route_description: optStr('Route description', { maxLength: 2000 }),
  pickup_points: { type: 'any', label: 'Pickup points' }, // Json
  dropoff_points: { type: 'any', label: 'Dropoff points' }, // Json
  start_time: s({ label: 'Start time', maxLength: 10 }),
  end_time: s({ label: 'End time', maxLength: 10 }),
  days_of_week: { type: 'array', label: 'Days of week', maxLength: 7, each: ciEnum(DAYS, { label: 'Day' }) },
  academic_year: optStr('Academic year', { maxLength: 20 }),
  is_active: bool({ label: 'Active' }),
  notes: optStr('Notes', { maxLength: 1000 }),
};

const mealPlanFields = {
  plan_name: optStr('Plan name', { maxLength: 200 }),
  meal_type: ciEnum(['BREAKFAST', 'LUNCH', 'SNACK'], { label: 'Meal type' }),
  academic_year: optStr('Academic year', { maxLength: 20 }),
  week_number: int({ min: 1, max: 53, label: 'Week number' }),
  day_of_week: ciEnum(DAYS, { label: 'Day of week' }),
  menu_items: { type: 'any', label: 'Menu items' }, // Json
  nutritional_info: { type: 'any', label: 'Nutritional info' }, // Json
  special_diet: { type: 'any', label: 'Special diet' }, // Json
  is_active: bool({ label: 'Active' }),
};

const foodInventoryFields = {
  item_name: optStr('Item name', { maxLength: 200 }),
  item_code: optStr('Item code', { maxLength: 50 }),
  category: optStr('Category', { maxLength: 50 }),
  unit_of_measure: optStr('Unit of measure', { maxLength: 20 }),
  current_quantity: num({ min: 0, label: 'Current quantity' }),
  reorder_level: num({ min: 0, label: 'Reorder level' }),
  max_quantity: num({ min: 0, label: 'Max quantity' }),
  unit_cost: num({ min: 0, label: 'Unit cost' }),
  storage_location: optStr('Storage location', { maxLength: 100 }),
  supplier_id: intId({ label: 'Supplier ID' }),
  expiry_date: optDate('Expiry date'),
  last_restocked: optDate('Last restocked'),
};

const facilityBookingFields = {
  facility_id: intId({ label: 'Facility ID' }),
  booking_date: optDate('Booking date'),
  start_time: timeStr('Start time'),
  end_time: timeStr('End time'),
  purpose: optStr('Purpose', { maxLength: 2000 }),
};

const facilityMaintenanceFields = {
  facility_id: intId({ label: 'Facility ID' }),
  issue_type: ciEnum(['REPAIR', 'CLEANING', 'RENOVATION', 'SAFETY'], { label: 'Issue type' }),
  description: optStr('Description', { maxLength: 2000 }),
  priority: ciEnum(['LOW', 'MEDIUM', 'HIGH', 'URGENT'], { label: 'Priority' }),
  status: ciEnum(['PENDING', 'IN_PROGRESS', 'COMPLETED', 'CANCELLED'], { label: 'Status' }),
  scheduled_date: optDate('Scheduled date'),
  assigned_to: intId({ label: 'Assigned to (user ID)' }),
  cost: num({ min: 0, label: 'Cost' }),
  notes: optStr('Notes', { maxLength: 2000 }),
};

const assetAssignmentFields = {
  assigned_to: optStr('Assigned to', { maxLength: 100 }),
  assigned_date: optDate('Assigned date'),
  return_date: optDate('Return date'),
  status: ciEnum(['ASSIGNED', 'RETURNED', 'OVERDUE'], { label: 'Status' }),
  condition_on_assign: ciEnum(['NEW', 'GOOD', 'FAIR', 'DAMAGED'], { label: 'Condition on assign' }),
  condition_on_return: ciEnum(['NEW', 'GOOD', 'FAIR', 'DAMAGED'], { label: 'Condition on return' }),
  notes: optStr('Notes', { maxLength: 2000 }),
};

const assetMaintenanceFields = {
  maintenance_type: ciEnum(['ROUTINE', 'REPAIR', 'CALIBRATION', 'UPGRADE'], { label: 'Maintenance type' }),
  description: optStr('Description', { maxLength: 2000 }),
  scheduled_date: optDate('Scheduled date'),
  completed_date: optDate('Completed date'),
  performed_by: optStr('Performed by', { maxLength: 100 }),
  cost: num({ min: 0, label: 'Cost' }),
  status: ciEnum(['SCHEDULED', 'IN_PROGRESS', 'COMPLETED', 'CANCELLED'], { label: 'Status' }),
  notes: optStr('Notes', { maxLength: 2000 }),
};

const inventoryTransactionFields = {
  inventory_id: intId({ required: true, label: 'Inventory ID' }),
  transaction_type: ciEnum(['IN', 'OUT', 'ADJUSTMENT'], { required: true, label: 'Transaction type' }),
  quantity: int({ required: true, min: 1, max: 10000000, label: 'Quantity' }),
  unit_cost: num({ min: 0, label: 'Unit cost' }),
  total_cost: num({ min: 0, label: 'Total cost' }),
  reference: optStr('Reference', { maxLength: 50 }),
  transaction_date: optDate('Transaction date'),
  document_number: optStr('Document number', { maxLength: 50 }),
  notes: optStr('Notes', { maxLength: 2000 }),
  performed_by: intId({ label: 'Performed by (user ID)' }),
};

const vpAdmin = {
  // --- strict (mass-assignment protection) ---
  assetWrite: validate({ body: { fields: { ...assetFields, asset_name: reqStr('Asset name', { minLength: 2, maxLength: 200 }) }, strict: true } }),
  assetUpdate: validate({ body: { fields: assetFields, strict: true } }),

  facilityWrite: validate({
    body: {
      fields: {
        ...facilityFields,
        facility_name: reqStr('Facility name', { minLength: 2, maxLength: 200 }),
        facility_type: ciEnum(['CLASSROOM', 'LAB', 'LIBRARY', 'HALL', 'PLAYGROUND', 'TOILET', 'OFFICE'], { required: true, label: 'Facility type' }),
        capacity: int({ required: true, min: 0, max: 100000, label: 'Capacity' }),
      },
      strict: true,
    },
  }),
  facilityUpdate: validate({ body: { fields: facilityFields, strict: true } }),

  facilityBookingCreate: validate({
    body: {
      fields: {
        ...facilityBookingFields,
        facility_id: intId({ required: true, label: 'Facility ID' }),
        booking_date: date({ required: true, label: 'Booking date' }),
        start_time: timeStr('Start time', { required: true }),
        end_time: timeStr('End time', { required: true }),
        purpose: reqStr('Purpose', { minLength: 3, maxLength: 2000 }),
      },
      strict: true,
    },
  }),
  facilityBookingUpdate: validate({
    body: {
      fields: {
        ...facilityBookingFields,
        status: ciEnum(['CANCELLED'], { label: 'Status' }),
      },
      strict: true,
    },
  }),

  facilityMaintenanceCreate: validate({
    body: {
      fields: {
        ...facilityMaintenanceFields,
        facility_id: intId({ required: true, label: 'Facility ID' }),
        issue_type: ciEnum(['REPAIR', 'CLEANING', 'RENOVATION', 'SAFETY'], { required: true, label: 'Issue type' }),
        description: reqStr('Description', { minLength: 3, maxLength: 2000 }),
      },
      strict: true,
    },
  }),
  facilityMaintenanceUpdate: validate({ body: { fields: facilityMaintenanceFields, strict: true } }),

  assetAssign: validate({
    body: {
      fields: {
        ...assetAssignmentFields,
        assigned_to: reqStr('Assigned to', { minLength: 2, maxLength: 100 }),
      },
      strict: true,
    },
  }),
  assetMaintenanceCreate: validate({
    body: {
      fields: {
        ...assetMaintenanceFields,
        maintenance_type: ciEnum(['ROUTINE', 'REPAIR', 'CALIBRATION', 'UPGRADE'], { required: true, label: 'Maintenance type' }),
        description: reqStr('Description', { minLength: 3, maxLength: 2000 }),
      },
      strict: true,
    },
  }),
  assetMaintenanceUpdate: validate({ body: { fields: assetMaintenanceFields, strict: true } }),

  expenditureCreate: validate({
    body: {
      fields: {
        ...expenditureFields,
        budget_id: intId({ required: true, label: 'Budget ID' }),
        description: reqStr('Description', { minLength: 3, maxLength: 2000 }),
        amount: num({ required: true, min: 0.01, label: 'Amount' }),
        expenditure_date: date({ required: true, label: 'Expenditure date' }),
      },
      strict: true,
    },
  }),

  incomeCreate: validate({
    body: {
      fields: {
        ...incomeFields,
        income_source: reqStr('Income source', { minLength: 2, maxLength: 50 }),
        amount: num({ required: true, min: 0.01, label: 'Amount' }),
        description: reqStr('Description', { minLength: 3, maxLength: 2000 }),
        income_date: date({ required: true, label: 'Income date' }),
      },
      strict: true,
    },
  }),

  purchaseRequestCreate: validate({
    body: {
      fields: {
        ...purchaseRequestFields,
        item_name: reqStr('Item name', { minLength: 2, maxLength: 200 }),
        quantity: int({ required: true, min: 1, max: 1000000, label: 'Quantity' }),
        justification: reqStr('Justification', { minLength: 3, maxLength: 2000 }),
      },
      strict: true,
    },
  }),

  staffCreate: validate({
    body: {
      fields: {
        first_name: reqStr('First name', { minLength: 2, maxLength: 50 }),
        middle_name: reqStr('Middle name', { minLength: 2, maxLength: 50 }),
        last_name: reqStr('Last name', { minLength: 2, maxLength: 50 }),
        email: email({ required: true, label: 'Email', maxLength: 150 }),
        phone_number: phone({ label: 'Phone number' }),
        password: optStr('Password', { minLength: 8, maxLength: 100 }),
        ...staffFields,
      },
      strict: true,
    },
  }),
  staffUpdate: validate({ body: { fields: staffFields, strict: true } }),
  staffStatus: validate({ body: { fields: { is_active: bool({ required: true, label: 'Active status' }) }, strict: true } }),

  incidentWrite: validate({ body: { fields: incidentFields } }), // non-strict: controller destructures explicitly
  incidentUpdate: validate({ body: { fields: incidentFields } }),

  disciplinaryCreate: validate({
    body: {
      fields: {
        ...disciplinaryFields,
        student_id: intId({ required: true, label: 'Student ID' }),
        action_type: ciEnum(['WARNING', 'SUSPENSION', 'PROBATION', 'EXPULSION'], { required: true, label: 'Action type' }),
        reason: reqStr('Reason', { minLength: 3, maxLength: 2000 }),
        start_date: date({ required: true, label: 'Start date' }),
      },
      strict: true,
    },
  }),
  disciplinaryUpdate: validate({ body: { fields: disciplinaryFields, strict: true } }),

  inventoryCreate: validate({
    body: {
      fields: {
        ...inventoryFields,
        item_name: reqStr('Item name', { minLength: 2, maxLength: 200 }),
        category: optStr('Category', { required: true, maxLength: 50 }),
        unit_of_measure: optStr('Unit of measure', { required: true, maxLength: 20 }),
      },
      strict: true,
    },
  }),
  inventoryUpdate: validate({ body: { fields: inventoryFields, strict: true } }),

  inventoryTransactionWrite: validate({ body: { fields: inventoryTransactionFields } }),
  inventoryTransactionUpdate: validate({ body: { fields: inventoryTransactionFields } }),

  supplierWrite: validate({
    body: {
      fields: {
        ...supplierFields,
        supplier_name: reqStr('Supplier name', { minLength: 2, maxLength: 200 }),
        contact_person: reqStr('Contact person', { minLength: 2, maxLength: 100 }),
        phone_number: phone({ required: true, label: 'Phone number' }),
      },
      strict: true,
    },
  }),
  supplierUpdate: validate({ body: { fields: supplierFields, strict: true } }),
  supplierToggle: validate({ body: { fields: { is_approved: bool({ required: true, label: 'Approved' }) }, strict: true } }),

  // --- non-strict (controller picks fields explicitly or endpoint is light) ---
  announcement: validate({
    body: {
      fields: {
        title: reqStr('Title', { minLength: 3, maxLength: 200 }),
        content: reqStr('Content', { minLength: 5, maxLength: 5000 }),
        announcement_type: ciEnum(['GENERAL', 'URGENT', 'ACADEMIC', 'ADMINISTRATIVE'], { label: 'Announcement type' }),
        target_audience: ciEnum(['ALL', 'TEACHERS', 'STUDENTS', 'PARENTS', 'STAFF'], { label: 'Target audience' }),
      },
    },
  }),

  categoryCreate: validate({
    body: {
      fields: {
        name: optStr('Name', { maxLength: 100 }),
        type: optStr('Type', { maxLength: 50 }),
      },
    },
  }),

  preferenceUpdate: validate({
    body: {
      fields: {
        preference_key: optStr('Preference key', { maxLength: 100 }),
        preference_value: optStr('Preference value', { maxLength: 500 }),
      },
    },
  }),

  visitorLogCreate: validate({
    body: {
      fields: {
        ...visitorLogFields,
        visitor_name: reqStr('Visitor name', { minLength: 2, maxLength: 100 }),
        visitor_type: ciEnum(['PARENT', 'CONTRACTOR', 'OFFICIAL', 'DELIVERY', 'OTHER'], { required: true, label: 'Visitor type' }),
        purpose: reqStr('Purpose', { minLength: 3, maxLength: 2000 }),
        person_to_visit: reqStr('Person to visit', { minLength: 2, maxLength: 100 }),
      },
      strict: true,
    },
  }),

  safetyEquipmentCreate: validate({
    body: {
      fields: {
        ...safetyEquipmentFields,
        equipment_name: reqStr('Equipment name', { minLength: 2, maxLength: 200 }),
        location: reqStr('Location', { minLength: 2, maxLength: 100 }),
      },
      strict: true,
    },
  }),

  cctvCreate: validate({
    body: {
      fields: {
        ...cctvFields,
        camera_name: reqStr('Camera name', { minLength: 2, maxLength: 200 }),
        location: reqStr('Location', { minLength: 2, maxLength: 100 }),
      },
      strict: true,
    },
  }),

  vehicleCreate: validate({
    body: {
      fields: {
        ...vehicleFields,
        vehicle_number: reqStr('Vehicle number', { minLength: 2, maxLength: 20 }),
        vehicle_type: ciEnum(['BUS', 'VAN', 'CAR', 'TRUCK'], { required: true, label: 'Vehicle type' }),
        capacity: int({ required: true, min: 1, max: 1000, label: 'Capacity' }),
      },
      strict: true,
    },
  }),

  vehicleMaintenanceCreate: validate({
    body: {
      fields: {
        ...vehicleMaintenanceFields,
        vehicle_id: intId({ required: true, label: 'Vehicle ID' }),
        description: reqStr('Description', { minLength: 3, maxLength: 2000 }),
        service_date: date({ required: true, label: 'Service date' }),
      },
      strict: true,
    },
  }),

  driverAssignmentCreate: validate({
    body: {
      fields: {
        ...driverAssignmentFields,
        vehicle_id: intId({ required: true, label: 'Vehicle ID' }),
        driver_id: intId({ required: true, label: 'Driver ID' }),
      },
      strict: true,
    },
  }),

  transportScheduleCreate: validate({
    body: {
      fields: {
        ...transportScheduleFields,
        vehicle_id: intId({ required: true, label: 'Vehicle ID' }),
        route_name: reqStr('Route name', { minLength: 2, maxLength: 200 }),
        academic_year: reqStr('Academic year', { minLength: 4, maxLength: 20 }),
      },
      strict: true,
    },
  }),

  mealPlanCreate: validate({
    body: {
      fields: {
        ...mealPlanFields,
        plan_name: reqStr('Plan name', { minLength: 2, maxLength: 200 }),
        meal_type: ciEnum(['BREAKFAST', 'LUNCH', 'SNACK'], { required: true, label: 'Meal type' }),
        academic_year: reqStr('Academic year', { minLength: 4, maxLength: 20 }),
        menu_items: { type: 'array', required: true, label: 'Menu items', maxLength: 200 },
      },
      strict: true,
    },
  }),

  foodInventoryCreate: validate({
    body: {
      fields: {
        ...foodInventoryFields,
        item_name: reqStr('Item name', { minLength: 2, maxLength: 200 }),
        item_code: reqStr('Item code', { minLength: 2, maxLength: 50 }),
        unit_of_measure: optStr('Unit of measure', { required: true, maxLength: 20 }),
        current_quantity: num({ required: true, min: 0, label: 'Current quantity' }),
        reorder_level: num({ required: true, min: 0, label: 'Reorder level' }),
      },
      strict: true,
    },
  }),

  foodTransaction: validate({
    body: {
      fields: {
        item_name: reqStr('Item name', { minLength: 2, maxLength: 200 }),
        transaction_type: s({ required: true, label: 'Transaction type', maxLength: 20 }),
        quantity: num({ required: true, min: 0.01, label: 'Quantity' }),
        unit_cost: num({ required: true, min: 0, label: 'Unit cost' }),
        reference: optStr('Reference', { maxLength: 50 }),
        notes: optStr('Notes', { maxLength: 1000 }),
      },
    },
  }),

  auditLogQuery: validate({
    query: {
      fields: {
        user: intId({ label: 'User ID' }),
        action: optStr('Action', { maxLength: 100 }),
        date_from: optDate('Date from'),
        date_to: optDate('Date to'),
      },
    },
  }),
};

module.exports = { teacher, deptHead, principal, ptsa, sic, vpAcademic, vpAdmin };
