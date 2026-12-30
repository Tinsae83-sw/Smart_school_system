const { prisma, logError, getTeacherId, calculateLetterGrade, ASSESSMENT_MAX_SCORES } = require('./shared');
const { emitNewNotification } = require('../../utils/notificationEvents');
const { submitSemesterFinalGrades } = require('../../services/subjectFinalGradeService');


// ============================================================
// GRADE MANAGEMENT
// ============================================================

/**
 * Get Grades for a Class
 * GET /api/teacher/grades/:classId
 */
async function getClassGrades(req, res) {
  try {
    const teacherId = await getTeacherId(req);
    const { classId } = req.params;

    // Verify teacher has access
    const classSubject = await prisma.classSubject.findFirst({
      where: {
        teacher_id: teacherId,
        class_id: parseInt(classId)
      },
      include: {
        school_class: true,
        subject: true
      }
    });

    if (!classSubject) {
      return res.status(403).json({ error: 'Access denied' });
    }

    // Get all students in the class
    const students = await prisma.student.findMany({
      where: { current_class_id: parseInt(classId) },
      include: { user: true }
    });

    // Get all grades for this class
    const grades = await prisma.grade.findMany({
      where: {
        submission: {
          assignment: {
            class_subject: {
              teacher_id: teacherId,
              class_id: parseInt(classId)
            }
          }
        }
      },
      include: {
        submission: {
          include: {
            student: {
              include: { user: true }
            },
            assignment: true
          }
        }
      }
    });

    // Get student marks (test/mid/final/assignment/other)
    const studentMarks = await prisma.studentMark.findMany({
      where: {
        class_subject: {
          teacher_id: teacherId,
          class_id: parseInt(classId)
        }
      },
      include: {
        student: {
          include: { user: true }
        }
      }
    });

    // Group marks by student and calculate totals
    const marksByStudent = {};
    studentMarks.forEach(mark => {
      if (!marksByStudent[mark.student_id]) {
        marksByStudent[mark.student_id] = {
          student_id: mark.student_id,
          student: mark.student,
          marks: { TEST: 0, QUIZ: 0, MID: 0, FINAL: 0, ASSIGNMENT: 0, ATTENDANCE: 0, OTHER: 0 },
          total: 0,
          letter_grade: null
        };
      }
      const type = mark.type.toUpperCase();
      if (marksByStudent[mark.student_id].marks[type] !== undefined) {
        marksByStudent[mark.student_id].marks[type] = parseFloat(mark.score);
        marksByStudent[mark.student_id].total += parseFloat(mark.score);
      }
      marksByStudent[mark.student_id].letter_grade = mark.letter_grade;
    });

    // Calculate performance metrics per student
    const studentPerformance = students.map(student => {
      const studentGrades = grades.filter(g => g.submission.student_id === student.student_id);
      const average = studentGrades.length > 0 
        ? studentGrades.reduce((sum, g) => sum + parseFloat(g.score), 0) / studentGrades.length 
        : 0;
      
      const assignmentsCompleted = studentGrades.length;
      const status = average >= 70 ? "ON_TRACK" : average >= 50 ? "NEEDS_IMPROVEMENT" : "AT_RISK";

      return {
        student_id: student.student_id,
        user: student.user,
        name: student.user?.full_name,
        average: average.toFixed(1),
        assignments_completed: assignmentsCompleted,
        status: status
      };
    });

    // Calculate class metrics based on student marks
    const markTotals = Object.values(marksByStudent).map(m => m.total);
    const classAverage = markTotals.length > 0 
      ? (markTotals.reduce((sum, t) => sum + t, 0) / markTotals.length / 5).toFixed(1) 
      : "N/A";
    
    const topStudentMark = Object.values(marksByStudent).length > 0 
      ? Object.values(marksByStudent).reduce((top, current) => 
          current.total > top.total ? current : top
        )
      : null;
    const topStudent = topStudentMark?.student?.user?.full_name || "N/A";
    
    const atRiskCount = Object.values(marksByStudent).filter(m => {
      const avg = m.total / 5;
      return avg < 50;
    }).length;
    
    const passRate = markTotals.length > 0 
      ? ((Object.values(marksByStudent).filter(m => {
          const avg = m.total / 5;
          return avg >= 50;
        }).length / Object.values(marksByStudent).length) * 100).toFixed(0)
      : "N/A";

    const performanceData = {
      class_id: parseInt(classId),
      class_name: classSubject.school_class?.class_name,
      subject_name: classSubject.subject?.subject_name,
      average_grade: classAverage,
      top_student: topStudent,
      at_risk_count: atRiskCount,
      total_students: students.length,
      pass_rate: passRate,
      assignments_graded: grades.length,
      students: studentPerformance,
      student_marks: Object.values(marksByStudent)
    };

    res.json(performanceData);
  } catch (error) {
    logError('Error fetching grades:', error);
    res.status(500).json({ error: 'Failed to fetch grades' });
  }
}


/**
 * Enter Exam Grades
 * POST /api/teacher/exam-grades
 */
async function enterExamGrades(req, res) {
  try {
    const teacherId = await getTeacherId(req);
    const { exam_id, grades } = req.body; // grades: [{ student_id, score, letter_grade, remarks }]

    if (!exam_id || isNaN(parseInt(exam_id))) {
      return res.status(400).json({ error: 'Valid exam ID is required' });
    }

    if (!grades || !Array.isArray(grades) || grades.length === 0) {
      return res.status(400).json({ error: 'Grades array must contain at least one student result' });
    }

    // Verify teacher has access to this exam
    const exam = await prisma.exam.findUnique({
      where: { exam_id: parseInt(exam_id) },
      include: { class_subject: true }
    });

    if (!exam || exam.class_subject.teacher_id !== teacherId) {
      return res.status(403).json({ error: 'Access denied' });
    }

    for (const g of grades) {
      if (!g.student_id || isNaN(parseInt(g.student_id))) {
        return res.status(400).json({ error: 'Each grade entry must have a valid student_id' });
      }
      const parsedScore = parseFloat(g.score);
      if (isNaN(parsedScore) || parsedScore < 0 || parsedScore > 100) {
        return res.status(400).json({ error: `Score for student #${g.student_id} must be between 0 and 100` });
      }
      if (g.remarks && typeof g.remarks === 'string' && g.remarks.length > 500) {
        return res.status(400).json({ error: 'Remarks cannot exceed 500 characters' });
      }
    }

    const results = await Promise.all(grades.map(g => {
      const parsedScore = parseFloat(g.score);
      const calculatedLetter = g.letter_grade || calculateLetterGrade(parsedScore);
      return prisma.examResult.upsert({
        where: {
          exam_id_student_id: {
            exam_id: parseInt(exam_id),
            student_id: parseInt(g.student_id)
          }
        },
        update: {
          score: parsedScore,
          letter_grade: calculatedLetter,
          remarks: g.remarks ? g.remarks.trim() : null,
          graded_at: new Date()
        },
        create: {
          exam_id: parseInt(exam_id),
          student_id: parseInt(g.student_id),
          score: parsedScore,
          letter_grade: calculatedLetter,
          remarks: g.remarks ? g.remarks.trim() : null
        }
      });
    }));

    res.json(results);
  } catch (error) {
    logError('Error entering exam grades:', error);
    res.status(500).json({ error: 'Failed to enter exam grades' });
  }
}


/**
 * Bulk Enter Student Marks (Test/Mid/Final/Other)
 * POST /api/teacher/grades/bulk
 */
async function bulkEnterGrades(req, res) {
  try {
    const teacherId = await getTeacherId(req);
    const { grades } = req.body; // grades: [{ student_id, type: 'TEST'|'MID'|'FINAL'|'ASSIGNMENT'|'OTHER', score, class_id }]

    if (!grades || !Array.isArray(grades) || grades.length === 0) {
      return res.status(400).json({ error: 'At least one grade entry is required' });
    }

    const classId = parseInt(req.body.class_id || grades[0]?.class_id);
    if (!classId || isNaN(classId)) {
      return res.status(400).json({ error: 'A valid class_id must be provided for all grade entries' });
    }

    const validMarkTypes = ['TEST', 'QUIZ', 'MID', 'FINAL', 'ASSIGNMENT', 'ATTENDANCE', 'OTHER'];
    for (const g of grades) {
      if (!g.student_id || isNaN(parseInt(g.student_id))) {
        return res.status(400).json({ error: 'Each grade entry must have a valid student_id' });
      }
      if (!g.type || !validMarkTypes.includes(String(g.type).toUpperCase())) {
        return res.status(400).json({ error: `Invalid assessment type "${g.type}". Must be one of: ${validMarkTypes.join(', ')}` });
      }
      const type = String(g.type).toUpperCase();
      const parsedScore = Number(g.score);
      const maximum = ASSESSMENT_MAX_SCORES[type];
      if (!Number.isFinite(parsedScore) || parsedScore < 0 || parsedScore > maximum) {
        return res.status(400).json({
          error: `Score for student #${g.student_id} must be between 0 and ${maximum} for ${type}.`,
        });
      }
    }

    // Verify teacher has access to the class (support matching either class_id or class_subject_id)
    let classSubject = await prisma.classSubject.findFirst({
      where: {
        class_id: classId,
        teacher_id: teacherId
      },
      include: {
        school_class: true,
        subject: true
      }
    });

    if (!classSubject) {
      classSubject = await prisma.classSubject.findFirst({
        where: {
          class_subject_id: classId,
          teacher_id: teacherId
        },
        include: {
          school_class: true,
          subject: true
        }
      });
    }

    if (!classSubject) {
      return res.status(403).json({ error: 'Access denied to this class' });
    }

    const semester = Number(req.body.semester);
    if (![1, 2].includes(semester)) {
      return res.status(400).json({ error: 'Semester must be 1 or 2.' });
    }
    if (semester === 2 && grades.some((grade) => ['QUIZ', 'TEST', 'ASSIGNMENT', 'MID', 'FINAL'].includes(String(grade.type).toUpperCase()))) {
      const studentIds = [...new Set(grades.map((grade) => parseInt(grade.student_id)))];
      const firstSemesterGrades = await prisma.subjectFinalGrade.findMany({
        where: {
          student_id: { in: studentIds },
          class_subject_id: classSubject.class_subject_id,
          academic_year: classSubject.school_class.academic_year,
          semester: 1,
        },
        orderBy: { version: 'desc' },
      });
      const latestByStudent = new Map();
      for (const grade of firstSemesterGrades) {
        if (!latestByStudent.has(grade.student_id)) latestByStudent.set(grade.student_id, grade);
      }
      const missingApproval = studentIds.filter((studentId) => latestByStudent.get(studentId)?.status !== 'APPROVED');
      if (missingApproval.length) {
        return res.status(409).json({
          error: 'Semester 1 final grades must be approved before Semester 2 marks can overwrite them.',
          details: { student_ids: missingApproval },
        });
      }
    }

    const results = await Promise.all(grades.map(g => {
      const parsedScore = parseFloat(g.score);
      return prisma.studentMark.upsert({
        where: {
          student_id_class_subject_id_type: {
            student_id: parseInt(g.student_id),
            class_subject_id: classSubject.class_subject_id,
            type: String(g.type).toUpperCase()
          }
        },
        update: {
          score: parsedScore,
          letter_grade: calculateLetterGrade(parsedScore),
          graded_at: new Date()
        },
        create: {
          student_id: parseInt(g.student_id),
          class_subject_id: classSubject.class_subject_id,
          type: String(g.type).toUpperCase(),
          score: parsedScore,
          letter_grade: calculateLetterGrade(parsedScore)
        }
      });
    }));

    const submitForApproval = Boolean(req.body.submit_for_approval || req.body.submitForApproval);
    if (submitForApproval) {
      try {
        const teacher = await prisma.teacher.findUnique({
          where: { teacher_id: teacherId },
          include: { user: true }
        });

        // Find department head for this teacher
        const deptHead = await prisma.departmentHead.findFirst({
          where: teacher?.department ? { department: teacher.department } : {},
          include: { user: true }
        });

        if (deptHead?.user_id) {
          const typeName = grades[0]?.type || 'CA/Exam';
          const className = classSubject.school_class?.class_name || 'Class';
          const subjectName = classSubject.subject?.subject_name || 'Subject';
          const notification = await prisma.notification.create({
            data: {
              user_id: deptHead.user_id,
              type: 'GRADE',
              title: `Grade Approval Request: ${className} - ${subjectName}`,
              content: `Teacher ${teacher?.user?.full_name || 'Jane Doe'} has submitted ${typeName} grades (${results.length} students) for ${className} (${subjectName}) for department head approval.`,
              is_read: false,
              is_sent: true,
              link_url: `/department-head/grade-approvals?highlight=${classSubject.class_subject_id}`,
              metadata: {
                type: 'GRADE_APPROVAL',
                class_id: classSubject.class_id,
                class_name: className,
                subject_name: subjectName,
                class_subject_id: classSubject.class_subject_id,
                teacher_id: teacherId,
                teacher_name: teacher?.user?.full_name || 'Jane Doe',
                assessment_type: typeName,
                student_count: results.length,
                status: 'PENDING',
                submitted_at: new Date().toISOString()
              }
            }
          });
          emitNewNotification(req.app.get('io'), notification);
        }
      } catch (notifErr) {
        console.warn('Could not dispatch department head notification:', notifErr.message);
      }
    }

    res.json({ success: true, count: results.length });
  } catch (error) {
    logError('Error bulk entering grades:', error);
    res.status(500).json({ error: 'Failed to bulk enter grades' });
  }
}

async function submitSubjectFinalGrades(req, res) {
  try {
    const teacherId = await getTeacherId(req);
    const grades = await submitSemesterFinalGrades({
      req,
      classSubjectId: req.body.class_subject_id,
      semester: req.body.semester,
      teacherId,
      actorId: req.user.user_id,
    });
    return res.status(201).json({ success: true, count: grades.length, data: grades });
  } catch (error) {
    logError('Submit subject final grades error:', error);
    return res.status(error.status || 500).json({
      error: error.status ? error.message : 'Unable to submit subject final grades.',
      ...(error.details ? { details: error.details } : {}),
    });
  }
}


// ============================================================
// CONDUCT MANAGEMENT
// ============================================================

/**
 * Get Conduct Grades for Class
 * GET /api/teacher/conduct/:classId
 */
async function getClassConduct(req, res) {
  try {
    const teacherId = await getTeacherId(req);
    const { classId } = req.params;
    const { term, academic_year } = req.query;

    // Verify teacher has access
    const classSubject = await prisma.classSubject.findFirst({
      where: {
        teacher_id: teacherId,
        class_id: parseInt(classId)
      }
    });

    if (!classSubject) {
      return res.status(403).json({ error: 'Access denied' });
    }

    const whereClause = {
      student: { current_class_id: parseInt(classId) }
    };

    if (term) whereClause.term = term;
    if (academic_year) whereClause.academic_year = academic_year;

    const conductGrades = await prisma.conductGrade.findMany({
      where: whereClause,
      include: {
        student: {
          include: { user: true }
        },
        conduct_comments: true
      }
    });

    res.json(conductGrades);
  } catch (error) {
    logError('Error fetching conduct grades:', error);
    res.status(500).json({ error: 'Failed to fetch conduct grades' });
  }
}


/**
 * Grade Student Conduct
 * POST /api/teacher/conduct
 */
async function gradeConduct(req, res) {
  try {
    const teacherId = await getTeacherId(req);
    const { student_id, term, academic_year, grade, rating, comments } = req.body;

    if (!student_id || isNaN(parseInt(student_id))) {
      return res.status(400).json({ error: 'Valid student ID is required' });
    }

    if (!term || typeof term !== 'string' || term.trim().length === 0) {
      return res.status(400).json({ error: 'Term is required' });
    }

    if (!academic_year || typeof academic_year !== 'string' || academic_year.trim().length === 0) {
      return res.status(400).json({ error: 'Academic year is required' });
    }

    const validGrades = ['A', 'B', 'C', 'D', 'F'];
    if (!grade || !validGrades.includes(grade.toUpperCase())) {
      return res.status(400).json({ error: `Invalid conduct grade. Must be one of: ${validGrades.join(', ')}` });
    }

    const parsedRating = parseFloat(rating);
    if (isNaN(parsedRating) || parsedRating < 1 || parsedRating > 5) {
      return res.status(400).json({ error: 'Rating must be a number between 1 and 5' });
    }

    if (comments && typeof comments === 'string' && comments.length > 500) {
      return res.status(400).json({ error: 'Comments cannot exceed 500 characters' });
    }

    // Verify teacher has access to this student
    const teacherClasses = await prisma.classSubject.findMany({
      where: { teacher_id: teacherId },
      select: { class_id: true }
    });

    const classIds = teacherClasses.map(cs => cs.class_id);
    const student = await prisma.student.findUnique({
      where: { student_id: parseInt(student_id) }
    });

    if (!student) {
      return res.status(404).json({ error: 'Student not found' });
    }

    if (!classIds.includes(student.current_class_id)) {
      return res.status(403).json({ error: 'Access denied to this student' });
    }

    const conductGrade = await prisma.conductGrade.upsert({
      where: {
        student_id_term_academic_year: {
          student_id: parseInt(student_id),
          term: term.trim(),
          academic_year: academic_year.trim()
        }
      },
      update: {
        grade: grade.toUpperCase(),
        rating: parsedRating,
        teacher_id: teacherId,
        graded_at: new Date()
      },
      create: {
        student_id: parseInt(student_id),
        term: term.trim(),
        academic_year: academic_year.trim(),
        grade: grade.toUpperCase(),
        rating: parsedRating,
        teacher_id: teacherId
      }
    });

    // Add comment if provided
    if (comments && comments.trim().length > 0) {
      await prisma.conductComment.create({
        data: {
          conduct_id: conductGrade.conduct_id,
          teacher_id: teacherId,
          comment: comments.trim()
        }
      });
    }

    res.json(conductGrade);
  } catch (error) {
    logError('Error grading conduct:', error);
    res.status(500).json({ error: 'Failed to grade conduct' });
  }
}


/**
 * Add Conduct Comment
 * POST /api/teacher/conduct/:conductId/comment
 */
async function addConductComment(req, res) {
  try {
    const teacherId = await getTeacherId(req);
    const { conductId } = req.params;
    const { comment, subject } = req.body;

    if (!conductId || isNaN(parseInt(conductId))) {
      return res.status(400).json({ error: 'Valid conduct ID is required' });
    }

    if (!comment || typeof comment !== 'string' || comment.trim().length === 0) {
      return res.status(400).json({ error: 'Comment text is required' });
    }

    if (comment.trim().length > 500) {
      return res.status(400).json({ error: 'Comment cannot exceed 500 characters' });
    }

    const conductGrade = await prisma.conductGrade.findUnique({
      where: { conduct_id: parseInt(conductId) }
    });

    if (!conductGrade) {
      return res.status(404).json({ error: 'Conduct record not found' });
    }

    const newComment = await prisma.conductComment.create({
      data: {
        conduct_id: parseInt(conductId),
        teacher_id: teacherId,
        comment: comment.trim(),
        subject: subject ? subject.trim() : null
      },
      include: {
        teacher: {
          include: { user: true }
        }
      }
    });

    res.json(newComment);
  } catch (error) {
    logError('Error adding conduct comment:', error);
    res.status(500).json({ error: 'Failed to add comment' });
  }
}


/**
 * Bulk Grade Student Conduct
 * POST /api/teacher/conduct/bulk
 */
async function bulkGradeConduct(req, res) {
  try {
    const teacherId = await getTeacherId(req);
    const { grades } = req.body;

    if (!grades || !Array.isArray(grades) || grades.length === 0) {
      return res.status(400).json({ error: 'At least one conduct grade entry is required' });
    }

    const validGrades = ['A', 'B', 'C', 'D', 'F'];
    for (const g of grades) {
      if (!g.student_id || isNaN(parseInt(g.student_id))) {
        return res.status(400).json({ error: 'Each conduct entry must have a valid student_id' });
      }
      if (!g.term || typeof g.term !== 'string') {
        return res.status(400).json({ error: `Term is required for student #${g.student_id}` });
      }
      if (!g.academic_year || typeof g.academic_year !== 'string') {
        return res.status(400).json({ error: `Academic year is required for student #${g.student_id}` });
      }
      if (!g.grade || !validGrades.includes(g.grade.toUpperCase())) {
        return res.status(400).json({ error: `Invalid conduct grade "${g.grade}" for student #${g.student_id}` });
      }
      const rating = parseFloat(g.rating);
      if (isNaN(rating) || rating < 1 || rating > 5) {
        return res.status(400).json({ error: `Rating for student #${g.student_id} must be between 1 and 5` });
      }
      if (g.comments && typeof g.comments === 'string' && g.comments.length > 500) {
        return res.status(400).json({ error: `Comments for student #${g.student_id} cannot exceed 500 characters` });
      }
    }

    const results = [];

    for (const gradeData of grades) {
      const { student_id, term, academic_year, grade, rating, comments } = gradeData;

      // Verify teacher has access to this student
      const student = await prisma.student.findUnique({
        where: { student_id: parseInt(student_id) },
        include: { current_class: true }
      });

      if (!student) {
        results.push({ student_id, error: 'Student not found' });
        continue;
      }

      // Check if teacher teaches this student's class
      const classSubject = await prisma.classSubject.findFirst({
        where: {
          class_id: student.current_class_id,
          teacher_id: teacherId
        }
      });

      if (!classSubject) {
        results.push({ student_id, error: 'Access denied to this student' });
        continue;
      }

      // Upsert conduct grade
      const conductGrade = await prisma.conductGrade.upsert({
        where: {
          student_id_term_academic_year: {
            student_id: parseInt(student_id),
            term: term.trim(),
            academic_year: academic_year.trim()
          }
        },
        update: {
          grade: grade.toUpperCase(),
          rating: parseFloat(rating),
          teacher_id: teacherId,
          graded_at: new Date()
        },
        create: {
          student_id: parseInt(student_id),
          term: term.trim(),
          academic_year: academic_year.trim(),
          grade: grade.toUpperCase(),
          rating: parseFloat(rating),
          teacher_id: teacherId,
          graded_at: new Date()
        }
      });

      // Add comment if provided
      if (comments && comments.trim().length > 0) {
        await prisma.conductComment.create({
          data: {
            conduct_id: conductGrade.conduct_id,
            teacher_id: teacherId,
            comment: comments.trim()
          }
        });
      }

      results.push(conductGrade);
    }

    res.json({ 
      success: true, 
      processed: results.length,
      results 
    });
  } catch (error) {
    logError('Error bulk grading conduct:', error);
    res.status(500).json({ error: 'Failed to bulk grade conduct' });
  }
}

module.exports = {
  getClassGrades,
  enterExamGrades,
  bulkEnterGrades,
  submitSubjectFinalGrades,
  getClassConduct,
  gradeConduct,
  addConductComment,
  bulkGradeConduct,
};
