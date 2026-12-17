const prisma = require('../config/prisma');
const { logError } = require('../utils/safeLog');

/**
 * DEPARTMENT HEAD CONTROLLER
 * Comprehensive controller for all Department Head functionality
 */

// Helper function to get department head ID (with or without authentication)
async function getDepartmentHeadId(req) {
  // If authenticated, use the authenticated department head ID
  if (req.user?.user_id) {
    return req.user.user_id;
  }

  // For development without authentication, use the first department head with a department assigned
  const deptHead = await prisma.departmentHead.findFirst({
    where: {
      department: { not: null }
    }
  });

  if (!deptHead) {
    throw new Error('No department head with assigned department found in database');
  }

  return deptHead.user_id;
}

/**
 * Get All Subjects
 * GET /api/department-head/subjects
 */
async function getSubjectsByGrade(req, res) {
  try {
    const subjects = await prisma.subject.findMany({
      orderBy: { subject_name: 'asc' }
    });

    res.json(subjects);
  } catch (error) {
    logError('Error fetching subjects:', error);
    res.status(500).json({ error: 'Failed to fetch subjects' });
  }
}

// ==================== DASHBOARD & OVERVIEW ====================

/**
 * Get Department Head Dashboard Metrics
 * GET /api/department-head/dashboard
 */
async function getDashboardMetrics(req, res) {
  try {
    const user_id = await getDepartmentHeadId(req);
    
    // Get department head info
    const deptHead = await prisma.departmentHead.findUnique({
      where: { user_id },
      include: { user: true }
    });

    if (!deptHead) {
      return res.status(404).json({ error: 'Department Head not found' });
    }

    const department = deptHead.department;

    // Get total teachers in department
    const totalTeachers = await prisma.teacher.count({
      where: { department }
    });

    // Get total students in department subjects
    const departmentSubjects = await prisma.subject.findMany({
      where: {
        class_subjects: {
          some: {
            teacher: { department }
          }
        }
      }
    });

    const subjectIds = departmentSubjects.map(s => s.subject_id);
    
    const classSubjectIds = await prisma.classSubject.findMany({
      where: { subject_id: { in: subjectIds } },
      select: { class_subject_id: true }
    });

    const classIds = await prisma.classSubject.findMany({
      where: { subject_id: { in: subjectIds } },
      select: { class_id: true },
      distinct: ['class_id']
    });

    const totalStudents = await prisma.student.count({
      where: { current_class_id: { in: classIds.map(cs => cs.class_id) } }
    });

    // Get pending lesson plans
    const pendingLessonPlans = await prisma.lessonPlan.count({
      where: {
        teacher: { department },
        status: 'PENDING'
      }
    });

    // Calculate department performance (average grades)
    const grades = await prisma.grade.findMany({
      where: {
        submission: {
          assignment: {
            class_subject: {
              teacher: { department }
            }
          }
        }
      },
      select: { score: true }
    });

    const avgScore = grades.length > 0 
      ? grades.reduce((sum, g) => sum + Number(g.score), 0) / grades.length 
      : 0;
    const departmentPerformance = Math.round((avgScore / 100) * 100);

    // Get upcoming evaluations
    const upcomingEvaluations = await prisma.peerEvaluation.count({
      where: {
        evaluator: { department },
        submitted_at: { gte: new Date() }
      }
    });

    // Get pending resource requests
    const resourceRequests = await prisma.resourceRequest.count({
      where: {
        requester: { user_id },
        status: 'PENDING'
      }
    });

    res.json({
      total_teachers: totalTeachers,
      total_students: totalStudents,
      pending_lesson_plans: pendingLessonPlans,
      department_performance: departmentPerformance,
      upcoming_evaluations: upcomingEvaluations,
      resource_requests: resourceRequests
    });
  } catch (error) {
    logError('Error getting dashboard metrics:', error);
    res.status(500).json({ error: 'Failed to get dashboard metrics' });
  }
}

/**
 * Get Recent Activity Feed
 * GET /api/department-head/activity
 */
async function getActivityFeed(req, res) {
  try {
    const user_id = await getDepartmentHeadId(req);
    
    const deptHead = await prisma.departmentHead.findUnique({
      where: { user_id }
    });

    if (!deptHead) {
      return res.status(404).json({ error: 'Department Head not found' });
    }

    const department = deptHead.department;

    // Get recent lesson plan submissions
    const recentLessonPlans = await prisma.lessonPlan.findMany({
      where: { teacher: { department } },
      include: {
        teacher: { include: { user: true } },
        class_subject: { include: { subject: true } }
      },
      orderBy: { submitted_at: 'desc' },
      take: 10
    });

    const activities = recentLessonPlans.map(lp => ({
      type: 'LESSON_PLAN',
      message: `${lp.teacher.user.full_name} submitted lesson plan for ${lp.class_subject.subject.subject_name}`,
      timestamp: lp.submitted_at,
      status: lp.status
    }));

    res.json(activities);
  } catch (error) {
    logError('Error getting activity feed:', error);
    res.status(500).json({ error: 'Failed to get activity feed' });
  }
}

// ==================== TEACHER MANAGEMENT ====================

/**
 * Get All Teachers in Department
 * GET /api/department-head/teachers
 */
async function getDepartmentTeachers(req, res) {
  try {
    const user_id = await getDepartmentHeadId(req);
    
    const deptHead = await prisma.departmentHead.findUnique({
      where: { user_id }
    });

    if (!deptHead) {
      return res.status(404).json({ error: 'Department Head not found' });
    }

    if (!deptHead.department) {
      return res.status(400).json({ error: 'Department Head has no department assigned' });
    }

    console.log(`Department Head ${user_id} is in department: ${deptHead.department}`);

    const teachers = await prisma.teacher.findMany({
      where: { department: deptHead.department },
      include: {
        user: {
          select: {
            full_name: true,
            email: true,
            phone_number: true,
            is_active: true
          }
        }
      }
    });

    const teacherIds = teachers.map(t => t.teacher_id);

    const classSubjects = await prisma.classSubject.findMany({
      where: { teacher_id: { in: teacherIds } },
      include: {
        subject: {
          select: {
            subject_name: true
          }
        },
        school_class: {
          select: {
            class_name: true
          }
        }
      }
    });

    const classSubjectsByTeacher = {};
    classSubjects.forEach(cs => {
      if (!classSubjectsByTeacher[cs.teacher_id]) {
        classSubjectsByTeacher[cs.teacher_id] = [];
      }
      classSubjectsByTeacher[cs.teacher_id].push(cs);
    });

    console.log(`Found ${teachers.length} teachers in department ${deptHead.department}`);

    const teachersWithWorkload = teachers.map(teacher => {
      const teacherClassSubjects = classSubjectsByTeacher[teacher.teacher_id] || [];
      return {
        teacher_id: teacher.teacher_id,
        full_name: teacher.user.full_name,
        email: teacher.user.email,
        phone_number: teacher.user.phone_number,
        department: teacher.department,
        subjects: teacher.subjects,
        grade_levels: teacher.grade_levels,
        degree_level: teacher.degree_level,
        experience_years: teacher.experience_years,
        hire_date: teacher.hire_date,
        workload: teacherClassSubjects.length,
        classes: teacherClassSubjects.map(cs => ({
          class_name: cs.school_class.class_name,
          subject: cs.subject.subject_name
        })),
        status: teacher.user.is_active ? 'Active' : 'Inactive'
      };
    });

    res.json({
      department: deptHead.department,
      teachers: teachersWithWorkload
    });
  } catch (error) {
    logError('Error getting department teachers:', error);
    res.status(500).json({ error: 'Failed to get department teachers' });
  }
}

/**
 * Add Teaching Assistant
 * POST /api/department-head/teachers/ta
 */
async function addTeachingAssistant(req, res) {
  try {
    const user_id = await getDepartmentHeadId(req);
    const { full_name, email, phone_number, password, subjects, grade_levels } = req.body;

    const deptHead = await prisma.departmentHead.findUnique({
      where: { user_id }
    });

    if (!deptHead) {
      return res.status(404).json({ error: 'Department Head not found' });
    }

    // Check if email exists
    const existingUser = await prisma.user.findUnique({ where: { email } });
    if (existingUser) {
      return res.status(400).json({ error: 'Email already exists' });
    }

    // Generate employee ID
    const employee_id = `TA${Date.now().toString().slice(-6)}`;

    // Create user and teacher
    const bcrypt = require('bcrypt');
    const password_hash = await bcrypt.hash(password, 10);

    const user = await prisma.user.create({
      data: {
        full_name,
        email,
        phone_number,
        password_hash,
        role: 'TEACHER',
        teacher: {
          create: {
            employee_id,
            department: deptHead.department,
            subjects,
            grade_levels,
            degree_level: 'DIPLOMA',
            hire_date: new Date()
          }
        }
      },
      include: { teacher: true }
    });

    res.status(201).json({
      message: 'Teaching Assistant added successfully',
      teacher: {
        teacher_id: user.teacher.teacher_id,
        full_name: user.full_name,
        email: user.email,
        employee_id: user.teacher.employee_id
      }
    });
  } catch (error) {
    logError('Error adding teaching assistant:', error);
    res.status(500).json({ error: 'Failed to add teaching assistant' });
  }
}

/**
 * Assign Teacher to Course
 * POST /api/department-head/teachers/assign
 */
async function assignTeacherToCourse(req, res) {
  try {
    const user_id = await getDepartmentHeadId(req);
    const { teacher_id, class_id, subject_id, credit_hour } = req.body;

    const classId = parseInt(class_id);
    const subjectId = parseInt(subject_id);
    const teacherId = parseInt(teacher_id);

    if ([classId, subjectId, teacherId].some(isNaN)) {
      return res.status(400).json({ error: 'Valid teacher_id, class_id and subject_id are required' });
    }

    const deptHead = await prisma.departmentHead.findUnique({
      where: { user_id }
    });

    if (!deptHead) {
      return res.status(404).json({ error: 'Department Head not found' });
    }

    // Check if teacher is in department
    const teacher = await prisma.teacher.findUnique({
      where: { teacher_id: teacherId }
    });

    if (!teacher || teacher.department !== deptHead.department) {
      return res.status(400).json({ error: 'Teacher not found in your department' });
    }

    const parsedCreditHour = parseInt(credit_hour);

    // Upsert assignment atomically to avoid unique-constraint races on (class_id, subject_id)
    const assignment = await prisma.classSubject.upsert({
      where: {
        class_id_subject_id: {
          class_id: classId,
          subject_id: subjectId
        }
      },
      update: {
        teacher_id: teacherId,
        ...(parsedCreditHour > 0 ? { credit_hour: parsedCreditHour } : {})
      },
      create: {
        class_id: classId,
        subject_id: subjectId,
        teacher_id: teacherId,
        credit_hour: parsedCreditHour > 0 ? parsedCreditHour : 3
      },
      include: {
        teacher: { include: { user: true } },
        subject: true,
        school_class: true
      }
    });

    res.json({ message: 'Teacher assigned to course', assignment });
  } catch (error) {
    if (error.code === 'P2002') {
      return res.status(409).json({ error: 'This class is already assigned to a course offering' });
    }
    logError('Error assigning teacher to course:', error);
    res.status(500).json({ error: 'Failed to assign teacher to course' });
  }
}

/**
 * Get Teacher Performance Overview
 * GET /api/department-head/teachers/:id/performance
 */
async function getTeacherPerformance(req, res) {
  try {
    const user_id = await getDepartmentHeadId(req);
    const { id } = req.params;

    const deptHead = await prisma.departmentHead.findUnique({
      where: { user_id }
    });

    if (!deptHead) {
      return res.status(404).json({ error: 'Department Head not found' });
    }

    const teacher = await prisma.teacher.findUnique({
      where: { teacher_id: parseInt(id) },
      include: { user: true }
    });

    if (!teacher || teacher.department !== deptHead.department) {
      return res.status(404).json({ error: 'Teacher not found in your department' });
    }

    // Get grades for this teacher
    const grades = await prisma.grade.findMany({
      where: {
        teacher: { teacher_id: parseInt(id) }
      },
      include: {
        submission: {
          include: {
            assignment: {
              include: {
                class_subject: {
                  include: { subject: true, school_class: true }
                }
              }
            }
          }
        }
      }
    });

    const avgScore = grades.length > 0 
      ? grades.reduce((sum, g) => sum + Number(g.score), 0) / grades.length 
      : 0;

    // Get attendance records marked by this teacher
    const attendanceRecords = await prisma.attendanceRecord.count({
      where: { recorded_by: parseInt(id) }
    });

    res.json({
      teacher_id: teacher.teacher_id,
      full_name: teacher.user.full_name,
      average_score: Math.round(avgScore),
      total_grades: grades.length,
      attendance_records_marked: attendanceRecords,
      performance_score: Math.round((avgScore / 100) * 100)
    });
  } catch (error) {
    logError('Error getting teacher performance:', error);
    res.status(500).json({ error: 'Failed to get teacher performance' });
  }
}

// ==================== LESSON PLAN MANAGEMENT ====================

/**
 * Get Pending Lesson Plans
 * GET /api/department-head/lesson-plans
 */
async function getLessonPlans(req, res) {
  try {
    const user_id = await getDepartmentHeadId(req);
    const { status } = req.query;

    const deptHead = await prisma.departmentHead.findUnique({
      where: { user_id }
    });

    if (!deptHead) {
      return res.status(404).json({ error: 'Department Head not found' });
    }

    const where = {
      teacher: { department: deptHead.department }
    };

    if (status) {
      where.status = status;
    }

    const lessonPlans = await prisma.lessonPlan.findMany({
      where,
      include: {
        teacher: { include: { user: true } },
        class_subject: {
          include: { subject: true, school_class: true }
        },
        reviewer: { select: { full_name: true } }
      },
      orderBy: { submitted_at: 'desc' }
    });

    res.json(lessonPlans.map(lp => ({
      plan_id: lp.lesson_plan_id,
      teacher_name: lp.teacher.user.full_name,
      teacher_id: lp.teacher_id,
      subject: lp.class_subject.subject.subject_name,
      class: lp.class_subject.school_class.class_name,
      title: lp.title,
      objectives: lp.objectives,
      materials: lp.materials,
      activities: lp.activities,
      assessment: lp.assessment,
      status: lp.status,
      submitted_date: lp.submitted_at,
      reviewed_at: lp.reviewed_at,
      reviewed_by: lp.reviewer?.full_name,
      review_comments: lp.review_comments,
      week_number: lp.week_number,
      term: lp.term
    })));
  } catch (error) {
    logError('Error getting lesson plans:', error);
    res.status(500).json({ error: 'Failed to get lesson plans' });
  }
}

/**
 * Approve/Reject Lesson Plan
 * PUT /api/department-head/lesson-plans/:id
 */
async function reviewLessonPlan(req, res) {
  try {
    const user_id = await getDepartmentHeadId(req);
    const { id } = req.params;
    const { status, review_comments } = req.body;

    if (!['APPROVED', 'REJECTED'].includes(status)) {
      return res.status(400).json({ error: 'Invalid status. Must be APPROVED or REJECTED' });
    }

    const deptHead = await prisma.departmentHead.findUnique({
      where: { user_id }
    });

    if (!deptHead) {
      return res.status(404).json({ error: 'Department Head not found' });
    }

    const lessonPlan = await prisma.lessonPlan.findUnique({
      where: { lesson_plan_id: parseInt(id) },
      include: { teacher: true }
    });

    if (!lessonPlan || lessonPlan.teacher.department !== deptHead.department) {
      return res.status(404).json({ error: 'Lesson plan not found in your department' });
    }

    const updated = await prisma.lessonPlan.update({
      where: { lesson_plan_id: parseInt(id) },
      data: {
        status,
        review_comments,
        reviewed_by: user_id,
        reviewed_at: new Date()
      },
      include: {
        teacher: { include: { user: true } },
        class_subject: { include: { subject: true } }
      }
    });

    res.json({
      message: `Lesson plan ${status.toLowerCase()}`,
      lesson_plan: updated
    });
  } catch (error) {
    logError('Error reviewing lesson plan:', error);
    res.status(500).json({ error: 'Failed to review lesson plan' });
  }
}

// ==================== ACADEMIC MONITORING ====================

/**
 * Get Department Grades
 * GET /api/department-head/academics/grades
 */
async function getDepartmentGrades(req, res) {
  try {
    const user_id = await getDepartmentHeadId(req);
    const { class_id, subject_id } = req.query;

    const deptHead = await prisma.departmentHead.findUnique({
      where: { user_id }
    });

    if (!deptHead) {
      return res.status(404).json({ error: 'Department Head not found' });
    }

    const where = {
      submission: {
        assignment: {
          class_subject: {
            teacher: { department: deptHead.department }
          }
        }
      }
    };

    if (class_id) {
      where.submission.assignment.class_subject.class_id = parseInt(class_id);
    }

    if (subject_id) {
      where.submission.assignment.class_subject.subject_id = parseInt(subject_id);
    }

    const grades = await prisma.grade.findMany({
      where,
      include: {
        submission: {
          include: {
            student: { include: { user: true } },
            assignment: {
              include: {
                class_subject: {
                  include: { subject: true, school_class: true }
                }
              }
            }
          }
        },
        teacher: { include: { user: true } }
      }
    });

    res.json(grades.map(g => ({
      grade_id: g.grade_id,
      student_name: g.submission.student.user.full_name,
      student_id: g.submission.student.student_id,
      subject: g.submission.assignment.class_subject.subject.subject_name,
      class: g.submission.assignment.class_subject.school_class.class_name,
      teacher: g.teacher.user.full_name,
      score: Number(g.score),
      letter_grade: g.letter_grade,
      feedback: g.feedback,
      graded_at: g.graded_at
    })));
  } catch (error) {
    logError('Error getting department grades:', error);
    res.status(500).json({ error: 'Failed to get department grades' });
  }
}

/**
 * Get Grade Distribution
 * GET /api/department-head/academics/grade-distribution
 */
async function getGradeDistribution(req, res) {
  try {
    const user_id = await getDepartmentHeadId(req);

    const deptHead = await prisma.departmentHead.findUnique({
      where: { user_id }
    });

    if (!deptHead) {
      return res.status(404).json({ error: 'Department Head not found' });
    }

    const grades = await prisma.grade.findMany({
      where: {
        submission: {
          assignment: {
            class_subject: {
              teacher: { department: deptHead.department }
            }
          }
        }
      },
      select: { score: true, letter_grade: true }
    });

    const bucketFor = (g) => {
      const letter = (g.letter_grade || '').trim().toUpperCase();
      if (['A', 'B', 'C', 'D', 'F'].includes(letter)) return letter;
      const score = Number(g.score);
      if (score >= 90) return 'A';
      if (score >= 80) return 'B';
      if (score >= 70) return 'C';
      if (score >= 60) return 'D';
      return 'F';
    };

    const distribution = { A: 0, B: 0, C: 0, D: 0, F: 0 };
    grades.forEach(g => {
      distribution[bucketFor(g)] += 1;
    });

    const total = grades.length;
    const percentages = {};
    for (const [grade, count] of Object.entries(distribution)) {
      percentages[grade] = total > 0 ? Math.round((count / total) * 100) : 0;
    }

    res.json({
      distribution,
      percentages,
      total
    });
  } catch (error) {
    logError('Error getting grade distribution:', error);
    res.status(500).json({ error: 'Failed to get grade distribution' });
  }
}

/**
 * Get Subject-wise Performance
 * GET /api/department-head/academics/subject-performance
 */
async function getSubjectPerformance(req, res) {
  try {
    const user_id = await getDepartmentHeadId(req);

    const deptHead = await prisma.departmentHead.findUnique({
      where: { user_id }
    });

    if (!deptHead) {
      return res.status(404).json({ error: 'Department Head not found' });
    }

    // Current period = last 90 days, previous period = 90-180 days ago
    const ninetyDaysAgo = new Date();
    ninetyDaysAgo.setDate(ninetyDaysAgo.getDate() - 90);

    const oneHundredEightyDaysAgo = new Date();
    oneHundredEightyDaysAgo.setDate(oneHundredEightyDaysAgo.getDate() - 180);

    const grades = await prisma.grade.findMany({
      where: {
        submission: {
          assignment: {
            class_subject: {
              teacher: { department: deptHead.department }
            }
          }
        }
      },
      include: {
        submission: {
          include: {
            assignment: {
              include: {
                class_subject: {
                  include: { subject: true }
                }
              }
            }
          }
        }
      }
    });

    const average = (scores) =>
      scores.length > 0 ? scores.reduce((sum, s) => sum + s, 0) / scores.length : 0;

    // Group grades by subject and period
    const subjectData = {};
    grades.forEach(g => {
      const subjectName = g.submission.assignment.class_subject.subject.subject_name;
      if (!subjectData[subjectName]) {
        subjectData[subjectName] = { all: [], recent: [], previous: [] };
      }
      const score = Number(g.score);
      const gradedAt = g.graded_at ? new Date(g.graded_at) : null;
      subjectData[subjectName].all.push(score);
      if (gradedAt && gradedAt >= ninetyDaysAgo) {
        subjectData[subjectName].recent.push(score);
      } else if (gradedAt && gradedAt >= oneHundredEightyDaysAgo) {
        subjectData[subjectName].previous.push(score);
      }
    });

    const performance = Object.keys(subjectData).map(subject => {
      const data = subjectData[subject];
      // Prefer the recent period; fall back to all-time when nothing is recent
      const displayScores = data.recent.length > 0 ? data.recent : data.all;
      const currentAvg = average(displayScores);
      const previousAvg = average(data.previous);

      let trend = "0%";
      if (data.recent.length > 0 && data.previous.length > 0 && previousAvg > 0) {
        const change = ((currentAvg - previousAvg) / previousAvg) * 100;
        trend = change >= 0 ? `+${Math.round(change)}%` : `${Math.round(change)}%`;
      }

      return {
        subject,
        avg: Math.round(currentAvg),
        trend
      };
    });

    res.json(performance);
  } catch (error) {
    logError('Error getting subject performance:', error);
    res.status(500).json({ error: 'Failed to get subject performance' });
  }
}

/**
 * Get Attendance Trends
 * GET /api/department-head/academics/attendance-trends
 */
async function getAttendanceTrends(req, res) {
  try {
    const user_id = await getDepartmentHeadId(req);

    const deptHead = await prisma.departmentHead.findUnique({
      where: { user_id }
    });

    if (!deptHead) {
      return res.status(404).json({ error: 'Department Head not found' });
    }

    // Get attendance records for the last 6 months
    const sixMonthsAgo = new Date();
    sixMonthsAgo.setMonth(sixMonthsAgo.getMonth() - 6);

    const attendanceRecords = await prisma.attendanceRecord.findMany({
      where: {
        date: { gte: sixMonthsAgo },
        school_class: {
          class_subjects: {
            some: {
              teacher: { department: deptHead.department }
            }
          }
        }
      },
      select: {
        date: true,
        status: true
      }
    });

    // Group by month dynamically
    const monthlyData = {};
    const monthNames = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
    
    // Generate the last 6 months dynamically
    const months = [];
    const currentDate = new Date();
    for (let i = 5; i >= 0; i--) {
      const d = new Date(currentDate);
      d.setMonth(d.getMonth() - i);
      months.push(monthNames[d.getMonth()]);
    }
    
    attendanceRecords.forEach(record => {
      const recordDate = new Date(record.date);
      const monthName = monthNames[recordDate.getMonth()];
      if (!monthlyData[monthName]) {
        monthlyData[monthName] = { present: 0, total: 0 };
      }
      monthlyData[monthName].total++;
      if (record.status === 'PRESENT' || record.status === 'LATE') {
        monthlyData[monthName].present++;
      }
    });

    const trends = months.map(month => {
      const data = monthlyData[month] || { present: 0, total: 0 };
      const rate = data.total > 0 ? Math.round((data.present / data.total) * 100) : 0;
      return {
        month,
        rate
      };
    });

    res.json(trends);
  } catch (error) {
    logError('Error getting attendance trends:', error);
    res.status(500).json({ error: 'Failed to get attendance trends' });
  }
}

// ==================== RESOURCE MANAGEMENT ====================

/**
 * Get Department Resources
 * GET /api/department-head/resources
 */
async function getResources(req, res) {
  try {
    const user_id = await getDepartmentHeadId(req);

    const deptHead = await prisma.departmentHead.findUnique({
      where: { user_id }
    });

    if (!deptHead) {
      return res.status(404).json({ error: 'Department Head not found' });
    }

    const resources = await prisma.resource.findMany({
      where: { department: deptHead.department },
      include: {
        resource_allocations: {
          include: { teacher: { include: { user: true } } }
        }
      }
    });

    res.json(resources.map(r => ({
      resource_id: r.resource_id,
      name: r.name,
      type: r.type,
      description: r.description,
      quantity: r.quantity,
      status: r.status,
      file_url: r.file_url,
      file_name: r.file_name,
      allocated: r.resource_allocations.filter(a => !a.returned_at).length,
      allocations: r.resource_allocations.map(a => ({
        teacher: a.teacher.user.full_name,
        quantity: a.quantity,
        allocated_at: a.allocated_at,
        returned_at: a.returned_at
      }))
    })));
  } catch (error) {
    logError('Error getting resources:', error);
    res.status(500).json({ error: 'Failed to get resources' });
  }
}

/**
 * Add Resource
 * POST /api/department-head/resources
 */
async function addResource(req, res) {
  try {
    const user_id = await getDepartmentHeadId(req);
    const { name, type, description, quantity } = req.body;

    if (!name || !type) {
      return res.status(400).json({ error: 'Name and type are required' });
    }

    const deptHead = await prisma.departmentHead.findUnique({
      where: { user_id }
    });

    if (!deptHead) {
      return res.status(404).json({ error: 'Department Head not found' });
    }

    const resource = await prisma.resource.create({
      data: {
        name,
        type,
        description,
        quantity: parseInt(quantity) || 1,
        department: deptHead.department,
        file_url: req.file ? `/uploads/materials/${req.file.filename}` : null,
        file_name: req.file ? req.file.originalname : null
      }
    });

    res.status(201).json({ message: 'Resource added successfully', resource });
  } catch (error) {
    logError('Error adding resource:', error);
    res.status(500).json({ error: 'Failed to add resource' });
  }
}

/**
 * Delete Resource
 * DELETE /api/department-head/resources/:id
 */
async function deleteResource(req, res) {
  try {
    const user_id = await getDepartmentHeadId(req);
    const resource_id = parseInt(req.params.id);

    if (!resource_id || isNaN(resource_id)) {
      return res.status(400).json({ error: 'Invalid resource ID' });
    }

    const deptHead = await prisma.departmentHead.findUnique({
      where: { user_id }
    });

    if (!deptHead) {
      return res.status(404).json({ error: 'Department Head not found' });
    }

    // Check if resource exists and belongs to department
    const resource = await prisma.resource.findUnique({
      where: { resource_id }
    });

    if (!resource) {
      return res.status(404).json({ error: 'Resource not found' });
    }

    if (resource.department !== deptHead.department) {
      return res.status(403).json({ error: 'You can only delete resources from your department' });
    }

    // Delete resource allocations first
    await prisma.resourceAllocation.deleteMany({
      where: { resource_id }
    });

    // Delete the resource
    await prisma.resource.delete({
      where: { resource_id }
    });

    res.json({ message: 'Resource deleted successfully' });
  } catch (error) {
    logError('Error deleting resource:', error);
    res.status(500).json({ error: 'Failed to delete resource' });
  }
}

/**
 * Allocate Resource to Teacher
 * POST /api/department-head/resources/allocate
 */
async function allocateResource(req, res) {
  try {
    const user_id = await getDepartmentHeadId(req);
    const { resource_id, teacher_id, quantity, notes } = req.body;

    const deptHead = await prisma.departmentHead.findUnique({
      where: { user_id }
    });

    if (!deptHead) {
      return res.status(404).json({ error: 'Department Head not found' });
    }

    // Check resource belongs to department
    const resource = await prisma.resource.findUnique({
      where: { resource_id: parseInt(resource_id) }
    });

    if (!resource || resource.department !== deptHead.department) {
      return res.status(404).json({ error: 'Resource not found in your department' });
    }

    // Check teacher is in department
    const teacher = await prisma.teacher.findUnique({
      where: { teacher_id: parseInt(teacher_id) }
    });

    if (!teacher || teacher.department !== deptHead.department) {
      return res.status(400).json({ error: 'Teacher not found in your department' });
    }

    const allocation = await prisma.resourceAllocation.create({
      data: {
        resource_id: parseInt(resource_id),
        teacher_id: parseInt(teacher_id),
        quantity: quantity || 1,
        notes
      },
      include: {
        resource: true,
        teacher: { include: { user: true } }
      }
    });

    res.status(201).json({ message: 'Resource allocated successfully', allocation });
  } catch (error) {
    logError('Error allocating resource:', error);
    res.status(500).json({ error: 'Failed to allocate resource' });
  }
}

/**
 * Request New Resource
 * POST /api/department-head/resources/request
 */
async function requestResource(req, res) {
  try {
    const user_id = await getDepartmentHeadId(req);
    const { name, type, quantity, reason } = req.body;

    const request = await prisma.resourceRequest.create({
      data: {
        requested_by: user_id,
        name,
        type,
        quantity,
        reason,
        status: 'PENDING'
      }
    });

    res.status(201).json({ message: 'Resource request submitted', request });
  } catch (error) {
    logError('Error requesting resource:', error);
    res.status(500).json({ error: 'Failed to request resource' });
  }
}

// ==================== EXAM MANAGEMENT ====================

/**
 * Get Department Exams
 * GET /api/department-head/exams
 */
async function getExams(req, res) {
  try {
    const user_id = await getDepartmentHeadId(req);

    const deptHead = await prisma.departmentHead.findUnique({
      where: { user_id }
    });

    if (!deptHead) {
      return res.status(404).json({ error: 'Department Head not found' });
    }

    const exams = await prisma.exam.findMany({
      where: {
        class_subject: {
          teacher: { department: deptHead.department }
        }
      },
      include: {
        class_subject: {
          include: { subject: true, school_class: true }
        },
        creator: { select: { full_name: true } },
        approver: { select: { full_name: true } },
        exam_invigilators: {
          include: { teacher: { include: { user: true } } }
        }
      },
      orderBy: { exam_date: 'desc' }
    });

    res.json(exams.map(e => ({
      exam_id: e.exam_id,
      title: e.title,
      type: e.exam_type,
      subject: e.class_subject.subject.subject_name,
      class: e.class_subject.school_class.class_name,
      exam_date: e.exam_date,
      duration_minutes: e.duration_minutes,
      total_marks: Number(e.total_marks),
      status: e.status,
      created_by: e.creator.full_name,
      approved_by: e.approver?.full_name,
      invigilators: e.exam_invigilators.map(i => i.teacher.user.full_name)
    })));
  } catch (error) {
    logError('Error getting exams:', error);
    res.status(500).json({ error: 'Failed to get exams' });
  }
}

/**
 * Create Exam
 * POST /api/department-head/exams
 */
async function createExam(req, res) {
  try {
    const user_id = await getDepartmentHeadId(req);
    const { title, exam_type, grade, selected_subjects, exam_date, duration_minutes, total_marks } = req.body;

    const deptHead = await prisma.departmentHead.findUnique({
      where: { user_id }
    });

    if (!deptHead) {
      return res.status(404).json({ error: 'Department Head not found' });
    }

    // Find classes matching the grade
    const classes = await prisma.schoolClass.findMany({
      where: {
        class_name: {
          contains: `Grade ${grade}`
        }
      }
    });

    const classIds = classes.map(c => c.class_id);

    // Get class subjects for these classes and selected subjects that belong to department
    const classSubjects = await prisma.classSubject.findMany({
      where: {
        class_id: { in: classIds },
        subject_id: { in: selected_subjects },
        teacher: { department: deptHead.department }
      },
      include: {
        subject: true,
        school_class: true
      }
    });

    if (classSubjects.length === 0) {
      return res.status(400).json({ error: 'No class subjects found for the selected grade and subjects in your department' });
    }

    // Create exams for each class subject
    const exams = await Promise.all(
      classSubjects.map(classSubject =>
        prisma.exam.create({
          data: {
            class_subject_id: classSubject.class_subject_id,
            title,
            exam_type,
            exam_date: new Date(exam_date),
            duration_minutes: parseInt(duration_minutes),
            total_marks: parseFloat(total_marks),
            created_by: user_id,
            status: 'PENDING_APPROVAL'
          },
          include: {
            class_subject: {
              include: { subject: true, school_class: true }
            }
          }
        })
      )
    );

    res.status(201).json({ message: `${exams.length} exam(s) created successfully`, exams });
  } catch (error) {
    logError('Error creating exam:', error);
    res.status(500).json({ error: 'Failed to create exam' });
  }
}

/**
 * Approve Exam
 * PUT /api/department-head/exams/:id/approve
 */
async function approveExam(req, res) {
  try {
    const user_id = await getDepartmentHeadId(req);
    const { id } = req.params;

    const deptHead = await prisma.departmentHead.findUnique({
      where: { user_id }
    });

    if (!deptHead) {
      return res.status(404).json({ error: 'Department Head not found' });
    }

    const exam = await prisma.exam.findUnique({
      where: { exam_id: parseInt(id) },
      include: { class_subject: { include: { teacher: true } } }
    });

    if (!exam || exam.class_subject.teacher.department !== deptHead.department) {
      return res.status(404).json({ error: 'Exam not found in your department' });
    }

    const updated = await prisma.exam.update({
      where: { exam_id: parseInt(id) },
      data: {
        status: 'APPROVED',
        approved_by: user_id,
        approved_at: new Date()
      }
    });

    res.json({ message: 'Exam approved successfully', exam: updated });
  } catch (error) {
    logError('Error approving exam:', error);
    res.status(500).json({ error: 'Failed to approve exam' });
  }
}

/**
 * Assign Exam Invigilator
 * POST /api/department-head/exams/:id/invigilators
 */
async function assignInvigilator(req, res) {
  try {
    const user_id = await getDepartmentHeadId(req);
    const { id } = req.params;
    const { teacher_id } = req.body;

    const deptHead = await prisma.departmentHead.findUnique({
      where: { user_id }
    });

    if (!deptHead) {
      return res.status(404).json({ error: 'Department Head not found' });
    }

    const exam = await prisma.exam.findUnique({
      where: { exam_id: parseInt(id) },
      include: { class_subject: { include: { teacher: true } } }
    });

    if (!exam || exam.class_subject.teacher.department !== deptHead.department) {
      return res.status(404).json({ error: 'Exam not found in your department' });
    }

    const invigilator = await prisma.examInvigilator.create({
      data: {
        exam_id: parseInt(id),
        teacher_id: parseInt(teacher_id)
      },
      include: {
        teacher: { include: { user: true } }
      }
    });

    res.status(201).json({ message: 'Invigilator assigned successfully', invigilator });
  } catch (error) {
    logError('Error assigning invigilator:', error);
    res.status(500).json({ error: 'Failed to assign invigilator' });
  }
}

/**
 * Get Exam Results
 * GET /api/department-head/exams/:id/results
 */
async function getExamResults(req, res) {
  try {
    const user_id = await getDepartmentHeadId(req);
    const { id } = req.params;

    const deptHead = await prisma.departmentHead.findUnique({
      where: { user_id }
    });

    if (!deptHead) {
      return res.status(404).json({ error: 'Department Head not found' });
    }

    const exam = await prisma.exam.findUnique({
      where: { exam_id: parseInt(id) },
      include: { class_subject: { include: { teacher: true } } }
    });

    if (!exam || exam.class_subject.teacher.department !== deptHead.department) {
      return res.status(404).json({ error: 'Exam not found in your department' });
    }

    const results = await prisma.examResult.findMany({
      where: { exam_id: parseInt(id) },
      include: {
        student: { include: { user: true } }
      }
    });

    const passCount = results.filter(r => Number(r.score) >= Number(exam.total_marks) * 0.5).length;
    const avgScore = results.length > 0
      ? results.reduce((sum, r) => sum + Number(r.score), 0) / results.length
      : 0;

    res.json({
      exam_id: exam.exam_id,
      title: exam.title,
      total_marks: Number(exam.total_marks),
      total_students: results.length,
      pass_count: passCount,
      pass_rate: results.length > 0 ? Math.round((passCount / results.length) * 100) : 0,
      average_score: Math.round(avgScore),
      results: results.map(r => ({
        student_name: r.student.user.full_name,
        score: Number(r.score),
        letter_grade: r.letter_grade,
      }))
    });
  } catch (error) {
    logError('Error fetching exam results:', error);
    res.status(500).json({ error: 'Failed to fetch exam results' });
  }
}

/**
 * Delete Exam
 * DELETE /api/department-head/exams/:id
 */
async function deleteExam(req, res) {
  try {
    const user_id = await getDepartmentHeadId(req);
    const { id } = req.params;

    const deptHead = await prisma.departmentHead.findUnique({
      where: { user_id }
    });

    if (!deptHead) {
      return res.status(404).json({ error: 'Department Head not found' });
    }

    const exam = await prisma.exam.findUnique({
      where: { exam_id: parseInt(id) },
      include: { class_subject: { include: { teacher: true } } }
    });

    if (!exam || exam.class_subject.teacher.department !== deptHead.department) {
      return res.status(404).json({ error: 'Exam not found in your department' });
    }

    // Delete exam results first
    await prisma.examResult.deleteMany({
      where: { exam_id: parseInt(id) }
    });

    // Delete exam
    await prisma.exam.delete({
      where: { exam_id: parseInt(id) }
    });

    res.json({ message: 'Exam deleted successfully' });
  } catch (error) {
    logError('Error deleting exam:', error);
    res.status(500).json({ error: 'Failed to delete exam' });
  }
}

/**
 * Update Exam
 * PUT /api/department-head/exams/:id
 */
async function updateExam(req, res) {
  try {
    const user_id = await getDepartmentHeadId(req);
    const { id } = req.params;
    const { title, exam_type, exam_date, duration_minutes, total_marks } = req.body;

    const deptHead = await prisma.departmentHead.findUnique({
      where: { user_id }
    });

    if (!deptHead) {
      return res.status(404).json({ error: 'Department Head not found' });
    }

    const exam = await prisma.exam.findUnique({
      where: { exam_id: parseInt(id) },
      include: { class_subject: { include: { teacher: true } } }
    });

    if (!exam || exam.class_subject.teacher.department !== deptHead.department) {
      return res.status(404).json({ error: 'Exam not found in your department' });
    }

    const updatedExam = await prisma.exam.update({
      where: { exam_id: parseInt(id) },
      data: {
        title: title || exam.title,
        exam_type: exam_type || exam.exam_type,
        exam_date: exam_date ? new Date(exam_date) : exam.exam_date,
        duration_minutes: duration_minutes ? parseInt(duration_minutes) : exam.duration_minutes,
        total_marks: total_marks ? parseFloat(total_marks) : exam.total_marks
      },
      include: {
        class_subject: {
          include: { subject: true, school_class: true }
        }
      }
    });

    res.json({ message: 'Exam updated successfully', exam: updatedExam });
  } catch (error) {
    logError('Error updating exam:', error);
    res.status(500).json({ error: 'Failed to update exam' });
  }
}

// ==================== PEER EVALUATION ====================

/**
 * Get Peer Evaluation Forms
 * GET /api/department-head/evaluations/forms
 */
async function getEvaluationForms(req, res) {
  try {
    const user_id = await getDepartmentHeadId(req);

    const forms = await prisma.peerEvaluationForm.findMany({
      where: { created_by: user_id },
      include: {
        creator: { select: { full_name: true } }
      },
      orderBy: { created_at: 'desc' }
    });

    res.json(forms);
  } catch (error) {
    logError('Error getting evaluation forms:', error);
    res.status(500).json({ error: 'Failed to get evaluation forms' });
  }
}

/**
 * Create Custom Evaluation Form
 * POST /api/department-head/evaluations/forms
 */
async function createEvaluationForm(req, res) {
  try {
    const user_id = await getDepartmentHeadId(req);
    const { title, description, criteria } = req.body;

    const form = await prisma.peerEvaluationForm.create({
      data: {
        title,
        description,
        criteria,
        created_by: user_id
      }
    });

    res.status(201).json({ message: 'Evaluation form created', form });
  } catch (error) {
    logError('Error creating evaluation form:', error);
    res.status(500).json({ error: 'Failed to create evaluation form' });
  }
}

/**
 * Delete Evaluation Form
 * DELETE /api/department-head/evaluations/forms/:id
 */
async function deleteEvaluationForm(req, res) {
  try {
    const user_id = await getDepartmentHeadId(req);
    const form_id = parseInt(req.params.id);

    if (!form_id || isNaN(form_id)) {
      return res.status(400).json({ error: 'Invalid form ID' });
    }

    const form = await prisma.peerEvaluationForm.findUnique({
      where: { form_id }
    });

    if (!form) {
      return res.status(404).json({ error: 'Form not found' });
    }

    if (form.created_by !== user_id) {
      return res.status(403).json({ error: 'You can only delete forms you created' });
    }

    await prisma.peerEvaluationForm.delete({
      where: { form_id }
    });

    res.json({ message: 'Evaluation form deleted' });
  } catch (error) {
    logError('Error deleting evaluation form:', error);
    res.status(500).json({ error: 'Failed to delete evaluation form' });
  }
}

/**
 * Get Peer Evaluations
 * GET /api/department-head/evaluations
 */
async function getPeerEvaluations(req, res) {
  try {
    const user_id = await getDepartmentHeadId(req);

    const deptHead = await prisma.departmentHead.findUnique({
      where: { user_id }
    });

    if (!deptHead) {
      return res.status(404).json({ error: 'Department Head not found' });
    }

    const evaluations = await prisma.peerEvaluation.findMany({
      where: {
        OR: [
          { evaluator: { department: deptHead.department } },
          { evaluatee: { department: deptHead.department } }
        ]
      },
      include: {
        form: true,
        evaluator: { include: { user: true } },
        evaluatee: { include: { user: true } }
      },
      orderBy: { submitted_at: 'desc' }
    });

    res.json(evaluations);
  } catch (error) {
    logError('Error getting peer evaluations:', error);
    res.status(500).json({ error: 'Failed to get peer evaluations' });
  }
}

/**
 * Get Department Head Evaluations
 * GET /api/department-head/evaluations/direct
 */
async function getDepartmentHeadEvaluations(req, res) {
  try {
    const user_id = await getDepartmentHeadId(req);

    const deptHead = await prisma.departmentHead.findUnique({
      where: { user_id }
    });

    if (!deptHead) {
      return res.status(404).json({ error: 'Department Head not found' });
    }

    const evaluations = await prisma.departmentHeadEvaluation.findMany({
      where: {
        department_head_id: deptHead.dept_head_id
      },
      include: {
        teacher: {
          include: { user: true }
        },
        department_head: {
          include: { user: true }
        }
      },
      orderBy: { submitted_at: 'desc' }
    });

    res.json(evaluations);
  } catch (error) {
    logError('Error getting department head evaluations:', error);
    res.status(500).json({ error: 'Failed to get department head evaluations' });
  }
}

/**
 * Submit Direct Teacher Evaluation
 * POST /api/department-head/evaluations/direct-submit
 */
async function submitDirectEvaluation(req, res) {
  try {
    const user_id = await getDepartmentHeadId(req);
    const { 
      teacher_id, 
      evaluation_date, 
      ratings, 
      strengths, 
      areas_for_improvement, 
      evaluator_comments, 
      overall_recommendation 
    } = req.body;

    const deptHead = await prisma.departmentHead.findUnique({
      where: { user_id }
    });

    if (!deptHead) {
      return res.status(404).json({ error: 'Department Head not found' });
    }

    // Check teacher exists and is in department
    const teacher = await prisma.teacher.findUnique({
      where: { teacher_id: parseInt(teacher_id) },
      include: { user: true }
    });

    if (!teacher) {
      return res.status(404).json({ error: 'Teacher not found' });
    }

    if (teacher.department !== deptHead.department) {
      return res.status(403).json({ error: 'Teacher not in your department' });
    }

    // Calculate overall score from ratings
    const scoreValues = Object.values(ratings).map(s => Number(s));
    const overallScore = scoreValues.length > 0 
      ? (scoreValues.reduce((sum, s) => sum + s, 0) / scoreValues.length) * 20 
      : 0;

    // Create department head evaluation
    const evaluation = await prisma.departmentHeadEvaluation.create({
      data: {
        teacher_id: parseInt(teacher_id),
        department_head_id: deptHead.dept_head_id,
        evaluation_date: new Date(evaluation_date),
        scores: ratings,
        overall_score: overallScore,
        strengths,
        areas_for_improvement,
        evaluator_comments,
        overall_recommendation
      },
      include: {
        teacher: {
          include: { user: true }
        },
        department_head: {
          include: { user: true }
        }
      }
    });

    res.status(201).json({
      message: 'Teacher evaluation submitted successfully',
      evaluation: {
        evaluation_id: evaluation.evaluation_id,
        teacher_name: evaluation.teacher.user.full_name,
        evaluator_name: evaluation.department_head.user.full_name,
        evaluation_date: evaluation.evaluation_date,
        overall_score: evaluation.overall_score,
        overall_recommendation: evaluation.overall_recommendation
      }
    });
  } catch (error) {
    logError('Error submitting direct evaluation:', error);
    res.status(500).json({ error: 'Failed to submit evaluation' });
  }
}

/**
 * Submit Evaluation Form
 * POST /api/department-head/evaluations/submit
 */
async function submitEvaluationForm(req, res) {
  try {
    const user_id = await getDepartmentHeadId(req);
    const { evaluation_id, scores, comments } = req.body;

    const deptHead = await prisma.departmentHead.findUnique({
      where: { user_id }
    });

    if (!deptHead) {
      return res.status(404).json({ error: 'Department Head not found' });
    }

    // Check evaluation exists and is in department
    const evaluation = await prisma.peerEvaluation.findUnique({
      where: { evaluation_id: parseInt(evaluation_id) },
      include: {
        evaluator: true,
        evaluatee: true
      }
    });

    if (!evaluation) {
      return res.status(404).json({ error: 'Evaluation not found' });
    }

    if (evaluation.evaluator.department !== deptHead.department && 
        evaluation.evaluatee.department !== deptHead.department) {
      return res.status(403).json({ error: 'Evaluation not in your department' });
    }

    // Calculate overall score
    const scoreValues = Object.values(scores).map(s => Number(s));
    const overallScore = scoreValues.length > 0 
      ? scoreValues.reduce((sum, s) => sum + s, 0) / scoreValues.length 
      : 0;

    // Update evaluation
    const updated = await prisma.peerEvaluation.update({
      where: { evaluation_id: parseInt(evaluation_id) },
      data: {
        scores,
        comments,
        overall_score: overallScore,
        submitted_at: new Date()
      },
      include: {
        form: true,
        evaluator: { include: { user: true } },
        evaluatee: { include: { user: true } }
      }
    });

    res.json({ message: 'Evaluation submitted successfully', evaluation: updated });
  } catch (error) {
    logError('Error submitting evaluation:', error);
    res.status(500).json({ error: 'Failed to submit evaluation' });
  }
}

/**
 * Send Teacher Evaluation to Student with One-Time Link
 * POST /api/department-head/evaluations/send-to-student
 */
async function sendEvaluationToStudent(req, res) {
  try {
    const user_id = await getDepartmentHeadId(req);
    const { teacher_id, student_id, evaluation_form_id, message, form_type, send_to_all } = req.body;

    const deptHead = await prisma.departmentHead.findUnique({
      where: { user_id }
    });

    if (!deptHead) {
      return res.status(404).json({ error: 'Department Head not found' });
    }

    // Check teacher is in department
    const teacher = await prisma.teacher.findUnique({
      where: { teacher_id: parseInt(teacher_id) },
      include: { user: true }
    });

    if (!teacher || teacher.department !== deptHead.department) {
      return res.status(400).json({ error: 'Teacher not found in your department' });
    }

    const isBulk = send_to_all === true || send_to_all === 'true' || student_id === 'all' || student_id === 'ALL';

    let students;
    if (isBulk) {
      students = await prisma.student.findMany({
        include: { user: true }
      });
      if (students.length === 0) {
        return res.status(404).json({ error: 'No students found' });
      }
    } else {
      // Check student exists
      const student = await prisma.student.findUnique({
        where: { student_id: parseInt(student_id) },
        include: { user: true }
      });

      if (!student) {
        return res.status(404).json({ error: 'Student not found' });
      }
      students = [student];
    }

    let evaluationForm = null;
    let formId = null;

    // For simplified form, we don't need a form_id from database
    if (form_type === 'comprehensive') {
      // Check evaluation form exists
      evaluationForm = await prisma.peerEvaluationForm.findUnique({
        where: { form_id: parseInt(evaluation_form_id) }
      });

      if (!evaluationForm) {
        return res.status(404).json({ error: 'Evaluation form not found' });
      }
      formId = parseInt(evaluation_form_id);
    }

    // Generate unique one-time token per student
    const crypto = require('crypto');
    const expiresAt = new Date();
    expiresAt.setHours(expiresAt.getHours() + 24); // Token expires in 24 hours

    const frontendUrl = process.env.FRONTEND_URL || 'http://localhost:3000';
    const results = [];

    for (const student of students) {
      const token = crypto.randomBytes(32).toString('hex');

      // Create evaluation link record
      await prisma.evaluationLink.create({
        data: {
          token,
          teacher_id: parseInt(teacher_id),
          student_id: student.student_id,
          form_id: formId,
          created_by: user_id,
          expires_at: expiresAt,
          used: false,
          form_type: form_type || 'comprehensive'
        }
      });

      const evaluationUrl = `${frontendUrl}/student/evaluation/${token}`;

      // Create notification for student with the link
      await prisma.notification.create({
        data: {
          user_id: student.user_id,
          title: 'Teacher Evaluation Request',
          content: message || `Please complete the evaluation for ${teacher.user.full_name}.`,
          type: 'EVALUATION',
          is_read: false,
          metadata: {
            evaluation_url: evaluationUrl,
            teacher_name: teacher.user.full_name,
            expires_at: expiresAt
          }
        }
      });

      results.push({
        student_id: student.student_id,
        name: student.user.full_name,
        email: student.user.email,
        evaluation_link: evaluationUrl,
        token,
        expires_at: expiresAt
      });
    }

    res.status(201).json({
      message: isBulk
        ? `Evaluation sent to ${results.length} students successfully`
        : 'Evaluation link sent to student successfully',
      sent_count: results.length,
      evaluation_link: results[0].evaluation_link,
      token: results[0].token,
      expires_at: expiresAt,
      results,
      teacher: {
        teacher_id: teacher.teacher_id,
        name: teacher.user.full_name
      }
    });
  } catch (error) {
    logError('Error sending evaluation to student:', error);
    res.status(500).json({ error: 'Failed to send evaluation to student' });
  }
}

// ==================== COMMUNICATION ====================

/**
 * Get Department Meetings
 * GET /api/department-head/meetings
 */
async function getMeetings(req, res) {
  try {
    const user_id = await getDepartmentHeadId(req);

    const deptHead = await prisma.departmentHead.findUnique({
      where: { user_id }
    });

    if (!deptHead) {
      return res.status(404).json({ error: 'Department Head not found' });
    }

    const meetings = await prisma.departmentMeeting.findMany({
      where: { department: deptHead.department },
      include: {
        creator: { select: { full_name: true } },
        meeting_attendees: {
          include: { user: { select: { full_name: true } } }
        },
        meeting_minutes: true
      },
      orderBy: { scheduled_date: 'desc' }
    });

    res.json(meetings);
  } catch (error) {
    logError('Error getting meetings:', error);
    res.status(500).json({ error: 'Failed to get meetings' });
  }
}

/**
 * Create Department Meeting
 * POST /api/department-head/meetings
 */
async function createMeeting(req, res) {
  try {
    const user_id = await getDepartmentHeadId(req);
    const { title, description, scheduled_date, scheduled_time, location, attendee_ids } = req.body;

    const deptHead = await prisma.departmentHead.findUnique({
      where: { user_id }
    });

    if (!deptHead) {
      return res.status(404).json({ error: 'Department Head not found' });
    }

    const meeting = await prisma.departmentMeeting.create({
      data: {
        department: deptHead.department,
        title,
        description,
        scheduled_date: new Date(scheduled_date),
        scheduled_time: new Date(scheduled_time),
        location,
        created_by: user_id
      }
    });

    // Add attendees
    if (attendee_ids && attendee_ids.length > 0) {
      await prisma.meetingAttendee.createMany({
        data: attendee_ids.map(uid => ({
          meeting_id: meeting.meeting_id,
          user_id: parseInt(uid)
        }))
      });
    }

    res.status(201).json({ message: 'Meeting created successfully', meeting });
  } catch (error) {
    logError('Error creating meeting:', error);
    res.status(500).json({ error: 'Failed to create meeting' });
  }
}

/**
 * Send Department Announcement
 * POST /api/department-head/announcements
 */
async function sendAnnouncement(req, res) {
  try {
    const user_id = await getDepartmentHeadId(req);
    const { title, message, target_class_id } = req.body;

    const deptHead = await prisma.departmentHead.findUnique({
      where: { user_id }
    });

    if (!deptHead) {
      return res.status(404).json({ error: 'Department Head not found' });
    }

    const announcement = await prisma.announcement.create({
      data: {
        title,
        message,
        created_by: user_id,
        target_roles: 'TEACHER,STUDENT',
        target_class_id: target_class_id ? parseInt(target_class_id) : null
      }
    });

    res.status(201).json({ message: 'Announcement sent successfully', announcement });
  } catch (error) {
    logError('Error sending announcement:', error);
    res.status(500).json({ error: 'Failed to send announcement' });
  }
}

/**
 * Get School Announcements & Urgent Alerts
 * GET /api/department-head/announcements
 */
async function getAnnouncements(req, res) {
  try {
    const now = new Date();
    const [announcements, alerts] = await Promise.all([
      prisma.schoolAnnouncement.findMany({
        where: {
          status: 'PUBLISHED',
          target_audience: { in: ['ALL', 'STAFF'] },
          OR: [{ expire_date: null }, { expire_date: { gte: now } }]
        },
        orderBy: { created_at: 'desc' },
        take: 20
      }),
      prisma.urgentAlert.findMany({
        where: {
          status: 'SENT',
          target_audience: { in: ['ALL', 'STAFF'] },
          OR: [{ expires_at: null }, { expires_at: { gte: now } }]
        },
        orderBy: { sent_at: 'desc' },
        take: 10
      })
    ]);

    const creatorIds = [...new Set([
      ...announcements.map(a => a.created_by),
      ...alerts.map(a => a.created_by),
    ].filter(Boolean))];
    const creators = await prisma.user.findMany({
      where: { user_id: { in: creatorIds } },
      select: { user_id: true, full_name: true }
    });
    const creatorMap = new Map(creators.map(u => [u.user_id, u.full_name]));

    const items = [
      ...announcements.map(a => ({
        announcement_id: `sa-${a.announcement_id}`,
        title: a.title,
        content: a.content,
        kind: 'ANNOUNCEMENT',
        announcement_type: a.announcement_type,
        is_urgent: a.is_urgent,
        target_audience: a.target_audience,
        created_by: creatorMap.get(a.created_by) || 'School',
        created_at: a.publish_date || a.created_at
      })),
      ...alerts.map(a => ({
        announcement_id: `alert-${a.alert_id}`,
        title: a.title,
        content: a.message,
        kind: 'URGENT_ALERT',
        alert_type: a.alert_type,
        severity: a.severity,
        target_audience: a.target_audience,
        created_by: creatorMap.get(a.created_by) || 'School',
        created_at: a.sent_at
      }))
    ].sort((x, y) => new Date(y.created_at) - new Date(x.created_at));

    res.json(items);
  } catch (error) {
    logError('Error fetching announcements:', error);
    res.status(500).json({ error: 'Failed to fetch announcements' });
  }
}

// ==================== STUDENT SUPPORT ====================

/**
 * Get All Students by Class
 * GET /api/department-head/students
 */
async function getStudentsByClass(req, res) {
  try {
    const user_id = await getDepartmentHeadId(req);
    const { class_id } = req.query;

    const deptHead = await prisma.departmentHead.findUnique({
      where: { user_id }
    });

    if (!deptHead) {
      return res.status(404).json({ error: 'Department Head not found' });
    }

    // Build where clause for class filter
    const where = {};
    if (class_id) {
      where.current_class_id = parseInt(class_id);
    }

    // Get students
    const students = await prisma.student.findMany({
      where,
      include: {
        user: true,
        current_class: true
      },
      orderBy: {
        user: {
          full_name: 'asc'
        }
      }
    });

    // Group students by class
    const studentsByClass = {};
    students.forEach(student => {
      const className = student.current_class?.class_name || 'Unassigned';
      if (!studentsByClass[className]) {
        studentsByClass[className] = [];
      }
      studentsByClass[className].push({
        student_id: student.student_id,
        full_name: student.user.full_name,
        email: student.user.email,
        class: className,
        enrollment_status: student.enrollment_status,
        grade_level: student.grade_level
      });
    });

    res.json(studentsByClass);
  } catch (error) {
    logError('Error getting students by class:', error);
    res.status(500).json({ error: 'Failed to get students by class' });
  }
}

/**
 * Get At-Risk Students
 * GET /api/department-head/students/at-risk
 */
async function getAtRiskStudents(req, res) {
  try {
    const user_id = await getDepartmentHeadId(req);

    const deptHead = await prisma.departmentHead.findUnique({
      where: { user_id }
    });

    if (!deptHead) {
      return res.status(404).json({ error: 'Department Head not found' });
    }

    // Get students with low grades in department subjects
    const lowGrades = await prisma.grade.findMany({
      where: {
        score: { lt: 60 },
        submission: {
          assignment: {
            class_subject: {
              teacher: { department: deptHead.department }
            }
          }
        }
      },
      include: {
        submission: {
          include: {
            student: {
              include: {
                user: true,
                current_class: true
              }
            }
          }
        }
      }
    });

    const uniqueStudents = new Map();
    lowGrades.forEach(g => {
      const student = g.submission.student;
      if (!uniqueStudents.has(student.student_id)) {
        uniqueStudents.set(student.student_id, {
          student_id: student.student_id,
          full_name: student.user.full_name,
          class: student.current_class?.class_name,
          risk_factors: []
        });
      }
      uniqueStudents.get(student.student_id).risk_factors.push({
        type: 'ACADEMIC',
        subject: g.submission.assignment.class_subject.subject.subject_name,
        score: Number(g.score)
      });
    });

    // Get students with poor attendance
    const poorAttendance = await prisma.attendanceRecord.groupBy({
      by: ['student_id'],
      where: {
        status: 'ABSENT',
        school_class: {
          class_subjects: {
            some: {
              teacher: { department: deptHead.department }
            }
          }
        }
      },
      having: {
        student_id: {
          _count: {
            gt: 5
          }
        }
      }
    });

    for (const record of poorAttendance) {
      const student = await prisma.student.findUnique({
        where: { student_id: record.student_id },
        include: { user: true, current_class: true }
      });
      if (student) {
        if (!uniqueStudents.has(student.student_id)) {
          uniqueStudents.set(student.student_id, {
            student_id: student.student_id,
            full_name: student.user.full_name,
            class: student.current_class?.class_name,
            risk_factors: []
          });
        }
        uniqueStudents.get(student.student_id).risk_factors.push({
          type: 'ATTENDANCE',
          absences: record._count
        });
      }
    }

    res.json(Array.from(uniqueStudents.values()));
  } catch (error) {
    logError('Error getting at-risk students:', error);
    res.status(500).json({ error: 'Failed to get at-risk students' });
  }
}

/**
 * Create Intervention Plan
 * POST /api/department-head/interventions
 */
async function createIntervention(req, res) {
  try {
    const user_id = await getDepartmentHeadId(req);
    const { student_id, type, description, actions, start_date, end_date } = req.body;

    const intervention = await prisma.interventionPlan.create({
      data: {
        student_id: parseInt(student_id),
        created_by: user_id,
        type,
        description,
        actions,
        start_date: new Date(start_date),
        end_date: end_date ? new Date(end_date) : null,
        status: 'ACTIVE'
      },
      include: {
        student: { include: { user: true } }
      }
    });

    res.status(201).json({ message: 'Intervention plan created', intervention });
  } catch (error) {
    logError('Error creating intervention:', error);
    res.status(500).json({ error: 'Failed to create intervention' });
  }
}

/**
 * Get Intervention Plans
 * GET /api/department-head/interventions
 */
async function getInterventions(req, res) {
  try {
    const user_id = await getDepartmentHeadId(req);

    const deptHead = await prisma.departmentHead.findUnique({
      where: { user_id }
    });

    if (!deptHead) {
      return res.status(404).json({ error: 'Department Head not found' });
    }

    const interventions = await prisma.interventionPlan.findMany({
      where: {
        student: {
          current_class: {
            class_subjects: {
              some: {
                teacher: { department: deptHead.department }
              }
            }
          }
        }
      },
      include: {
        student: { include: { user: true } },
        creator: { select: { full_name: true } }
      },
      orderBy: { created_at: 'desc' }
    });

    res.json(interventions);
  } catch (error) {
    logError('Error getting interventions:', error);
    res.status(500).json({ error: 'Failed to get interventions' });
  }
}

// ==================== REPORTS ====================

/**
 * Get Reports Overview
 * GET /api/department-head/reports
 */
async function getReportsOverview(req, res) {
  try {
    const user_id = await getDepartmentHeadId(req);

    const deptHead = await prisma.departmentHead.findUnique({
      where: { user_id }
    });

    if (!deptHead) {
      return res.status(404).json({ error: 'Department Head not found' });
    }

    const department = deptHead.department;

    // Get report statistics
    const teachers = await prisma.teacher.count({
      where: { department }
    });

    const grades = await prisma.grade.count({
      where: {
        submission: {
          assignment: {
            class_subject: {
              teacher: { department }
            }
          }
        }
      }
    });

    const attendanceRecords = await prisma.attendanceRecord.count({
      where: {
        school_class: {
          class_subjects: {
            some: {
              teacher: { department }
            }
          }
        }
      }
    });

    const lessonPlans = await prisma.lessonPlan.count({
      where: {
        teacher: { department }
      }
    });

    res.json({
      department,
      available_reports: [
        {
          name: 'Department Report',
          endpoint: '/api/department-head/reports/generate',
          description: 'Comprehensive department overview including teachers, grades, and attendance',
          formats: ['json', 'csv']
        },
        {
          name: 'Teacher Performance',
          endpoint: '/api/department-head/teachers/:id/performance',
          description: 'Individual teacher performance metrics',
          formats: ['json']
        },
        {
          name: 'Grade Distribution',
          endpoint: '/api/department-head/academics/grade-distribution',
          description: 'Distribution of grades across department',
          formats: ['json']
        },
        {
          name: 'Subject Performance',
          endpoint: '/api/department-head/academics/subject-performance',
          description: 'Performance metrics by subject',
          formats: ['json']
        },
        {
          name: 'Attendance Trends',
          endpoint: '/api/department-head/academics/attendance-trends',
          description: 'Attendance trends over time',
          formats: ['json']
        }
      ],
      statistics: {
        total_teachers: teachers,
        total_grades: grades,
        total_attendance_records: attendanceRecords,
        total_lesson_plans: lessonPlans
      }
    });
  } catch (error) {
    logError('Error getting reports overview:', error);
    res.status(500).json({ error: 'Failed to get reports overview' });
  }
}

/**
 * Generate Department Report
 * GET /api/department-head/reports/generate
 */
async function generateDepartmentReport(req, res) {
  try {
    const user_id = await getDepartmentHeadId(req);
    const { format, type = 'academic', term, grade_level } = req.query;

    const deptHead = await prisma.departmentHead.findUnique({
      where: { user_id }
    });

    if (!deptHead) {
      return res.status(404).json({ error: 'Department Head not found' });
    }

    const department = deptHead.department;
    const reportType = ['academic', 'teacher', 'subject', 'attendance'].includes(type) ? type : 'academic';
    const gradeLevel = grade_level && grade_level !== 'all' ? parseInt(grade_level) : null;
    const termFilter = term && term !== 'current' ? term : null;

    const classScope = gradeLevel ? { school_class: { grade_level: gradeLevel } } : {};

    const teachers = await prisma.teacher.findMany({
      where: { department },
      include: {
        user: { select: { full_name: true, email: true } },
        class_subjects: {
          where: classScope,
          include: {
            subject: { select: { subject_name: true } },
            school_class: { select: { class_name: true, grade_level: true } }
          }
        },
        lesson_plans: {
          where: termFilter ? { term: termFilter } : {},
          select: { status: true }
        }
      }
    });

    const teacherIds = teachers.map(t => t.teacher_id);
    const classIds = [...new Set(teachers.flatMap(t => t.class_subjects.map(cs => cs.class_id)))];

    const studentCount = classIds.length > 0
      ? await prisma.student.count({ where: { current_class_id: { in: classIds } } })
      : 0;

    // Percentage score helper (score / assignment max_score)
    const pctOf = (score, maxScore) => {
      const s = Number(score);
      const m = Number(maxScore) || 100;
      return m > 0 ? Math.round((s / m) * 1000) / 10 : 0;
    };

    const gradeRows = await prisma.grade.findMany({
      where: {
        submission: {
          assignment: {
            class_subject: {
              teacher_id: { in: teacherIds },
              ...(gradeLevel ? { school_class: { grade_level: gradeLevel } } : {})
            }
          }
        }
      },
      include: {
        submission: {
          include: {
            assignment: {
              include: {
                class_subject: {
                  include: {
                    subject: { select: { subject_name: true } },
                    school_class: { select: { class_name: true, grade_level: true } }
                  }
                }
              }
            }
          }
        }
      }
    });

    const attendanceRows = await prisma.attendanceRecord.findMany({
      where: {
        recorded_by: { in: teacherIds },
        ...(gradeLevel ? { school_class: { grade_level: gradeLevel } } : {})
      },
      select: {
        status: true,
        date: true,
        school_class: { select: { class_name: true } }
      }
    });

    // ---- Shared aggregates ----
    const gradePcts = gradeRows.map(g => pctOf(g.score, g.submission.assignment.max_score));
    const averageScore = gradePcts.length > 0
      ? Math.round((gradePcts.reduce((a, b) => a + b, 0) / gradePcts.length) * 10) / 10
      : 0;

    const letterOf = (pct) => pct >= 90 ? 'A' : pct >= 80 ? 'B' : pct >= 70 ? 'C' : pct >= 60 ? 'D' : 'F';
    const distribution = { A: 0, B: 0, C: 0, D: 0, F: 0 };
    gradePcts.forEach(p => { distribution[letterOf(p)] += 1; });

    const subjectMap = {};
    gradeRows.forEach((g, i) => {
      const name = g.submission.assignment.class_subject.subject.subject_name;
      if (!subjectMap[name]) subjectMap[name] = { subject: name, graded: 0, totalPct: 0, teachers: new Set(), classes: new Set() };
      subjectMap[name].graded += 1;
      subjectMap[name].totalPct += gradePcts[i];
      subjectMap[name].classes.add(g.submission.assignment.class_subject.school_class.class_name);
    });
    teachers.forEach(t => {
      t.class_subjects.forEach(cs => {
        const name = cs.subject.subject_name;
        if (!subjectMap[name]) subjectMap[name] = { subject: name, graded: 0, totalPct: 0, teachers: new Set(), classes: new Set() };
        subjectMap[name].teachers.add(t.user.full_name);
        subjectMap[name].classes.add(cs.school_class.class_name);
      });
    });
    const subjectPerformance = Object.values(subjectMap).map(s => ({
      subject: s.subject,
      teachers: [...s.teachers],
      classes: s.classes.size,
      graded_items: s.graded,
      average_pct: s.graded > 0 ? Math.round((s.totalPct / s.graded) * 10) / 10 : null
    })).sort((a, b) => a.subject.localeCompare(b.subject));

    const present = attendanceRows.filter(a => a.status === 'PRESENT').length;
    const absent = attendanceRows.filter(a => a.status === 'ABSENT').length;
    const late = attendanceRows.filter(a => a.status === 'LATE').length;
    const attendanceRate = attendanceRows.length > 0
      ? Math.round(((present + late * 0.5) / attendanceRows.length) * 1000) / 10
      : 0;

    const byClassMap = {};
    attendanceRows.forEach(a => {
      const name = a.school_class.class_name;
      if (!byClassMap[name]) byClassMap[name] = { class_name: name, total: 0, present: 0 };
      byClassMap[name].total += 1;
      if (a.status === 'PRESENT') byClassMap[name].present += 1;
    });
    const attendanceByClass = Object.values(byClassMap).map(c => ({
      class_name: c.class_name,
      total_records: c.total,
      present: c.present,
      rate_pct: c.total > 0 ? Math.round((c.present / c.total) * 1000) / 10 : 0
    })).sort((a, b) => b.rate_pct - a.rate_pct);

    const teacherSummaries = teachers.map(t => {
      const lp = t.lesson_plans;
      const teacherGradePcts = gradeRows
        .filter(g => g.submission.assignment.class_subject.teacher_id === t.teacher_id)
        .map((g, i) => pctOf(g.score, g.submission.assignment.max_score));
      return {
        name: t.user.full_name,
        email: t.user.email,
        subjects: [...new Set(t.class_subjects.map(cs => cs.subject.subject_name))],
        classes: [...new Set(t.class_subjects.map(cs => cs.school_class.class_name))],
        lesson_plans: {
          total: lp.length,
          approved: lp.filter(l => l.status === 'APPROVED').length,
          pending: lp.filter(l => l.status === 'PENDING').length,
          rejected: lp.filter(l => l.status === 'REJECTED').length
        },
        average_score_pct: teacherGradePcts.length > 0
          ? Math.round((teacherGradePcts.reduce((a, b) => a + b, 0) / teacherGradePcts.length) * 10) / 10
          : null
      };
    });

    const reportData = {
      department,
      generated_at: new Date(),
      report_type: reportType,
      filters: {
        term: termFilter || 'all',
        grade_level: gradeLevel || 'all'
      },
      summary: {
        total_teachers: teachers.length,
        total_classes: classIds.length,
        total_students: studentCount,
        graded_items: gradeRows.length,
        attendance_records: attendanceRows.length,
        average_score_pct: averageScore,
        attendance_rate_pct: attendanceRate
      }
    };

    if (reportType === 'academic') {
      reportData.grade_distribution = distribution;
      reportData.subject_performance = subjectPerformance;
      reportData.teachers = teacherSummaries;
    } else if (reportType === 'teacher') {
      reportData.teachers = teacherSummaries;
    } else if (reportType === 'subject') {
      reportData.subjects = subjectPerformance;
    } else if (reportType === 'attendance') {
      reportData.attendance = {
        total_records: attendanceRows.length,
        present,
        absent,
        late,
        attendance_rate_pct: attendanceRate,
        by_class: attendanceByClass
      };
    }

    if (format === 'csv') {
      res.setHeader('Content-Type', 'text/csv');
      res.setHeader('Content-Disposition', `attachment; filename=department_${reportType}_report_${Date.now()}.csv`);

      const escape = (v) => `"${String(v ?? '').replace(/"/g, '""')}"`;
      let csv = `Department Report (${reportType})\n`;
      csv += `Department,${escape(department)}\n`;
      csv += `Generated At,${reportData.generated_at}\n`;
      csv += `Term,${reportData.filters.term}\n`;
      csv += `Grade Level,${reportData.filters.grade_level}\n\n`;
      csv += 'Summary\n';
      Object.entries(reportData.summary).forEach(([k, v]) => {
        csv += `${k},${v}\n`;
      });
      csv += '\nTeachers\n';
      csv += 'Name,Email,Subjects,Classes,Lesson Plans,Avg Score %\n';
      teacherSummaries.forEach(t => {
        csv += `${escape(t.name)},${escape(t.email)},${escape(t.subjects.join('; '))},${escape(t.classes.join('; '))},${t.lesson_plans.total},${t.average_score_pct ?? ''}\n`;
      });
      if (subjectPerformance.length > 0) {
        csv += '\nSubject Performance\n';
        csv += 'Subject,Teachers,Classes,Graded Items,Average %\n';
        subjectPerformance.forEach(s => {
          csv += `${escape(s.subject)},${escape(s.teachers.join('; '))},${s.classes},${s.graded_items},${s.average_pct ?? ''}\n`;
        });
      }
      if (attendanceByClass.length > 0) {
        csv += '\nAttendance by Class\n';
        csv += 'Class,Records,Present,Rate %\n';
        attendanceByClass.forEach(c => {
          csv += `${escape(c.class_name)},${c.total_records},${c.present},${c.rate_pct}\n`;
        });
      }

      return res.send(csv);
    }

    res.json(reportData);
  } catch (error) {
    logError('Error generating report:', error);
    res.status(500).json({ error: 'Failed to generate report' });
  }
}

// ==================== SETTINGS ====================

/**
 * Get Department Settings
 * GET /api/department-head/settings
 */
async function getDepartmentSettings(req, res) {
  try {
    const user_id = await getDepartmentHeadId(req);

    const deptHead = await prisma.departmentHead.findUnique({
      where: { user_id }
    });

    if (!deptHead) {
      return res.status(404).json({ error: 'Department Head not found' });
    }

    let settings = await prisma.departmentSettings.findUnique({
      where: { department: deptHead.department }
    });

    if (!settings) {
      // Create default settings
      settings = await prisma.departmentSettings.create({
        data: {
          department: deptHead.department,
          goals: [],
          grading_scale: {
            A: { min: 90, max: 100 },
            B: { min: 80, max: 89 },
            C: { min: 70, max: 79 },
            D: { min: 60, max: 69 },
            F: { min: 0, max: 59 }
          }
        }
      });
    }

    res.json(settings);
  } catch (error) {
    logError('Error getting department settings:', error);
    res.status(500).json({ error: 'Failed to get department settings' });
  }
}

/**
 * Update Department Settings
 * PUT /api/department-head/settings
 */
async function updateDepartmentSettings(req, res) {
  try {
    const user_id = await getDepartmentHeadId(req);
    const { goals, grading_scale, academic_calendar, notification_preferences } = req.body;

    const deptHead = await prisma.departmentHead.findUnique({
      where: { user_id }
    });

    if (!deptHead) {
      return res.status(404).json({ error: 'Department Head not found' });
    }

    const settings = await prisma.departmentSettings.upsert({
      where: { department: deptHead.department },
      update: {
        goals,
        grading_scale,
        academic_calendar,
        notification_preferences
      },
      create: {
        department: deptHead.department,
        goals,
        grading_scale,
        academic_calendar,
        notification_preferences
      }
    });

    res.json({ message: 'Settings updated successfully', settings });
  } catch (error) {
    logError('Error updating department settings:', error);
    res.status(500).json({ error: 'Failed to update department settings' });
  }
}

// ==================== CURRICULUM MANAGEMENT ====================

/**
 * Get Curriculum Maps
 * GET /api/department-head/curriculum
 */
async function getCurriculumMaps(req, res) {
  try {
    const user_id = await getDepartmentHeadId(req);
    const { subject_id, grade_level, term } = req.query;

    const deptHead = await prisma.departmentHead.findUnique({
      where: { user_id }
    });

    if (!deptHead) {
      return res.status(404).json({ error: 'Department Head not found' });
    }

    const where = {};
    if (subject_id) where.subject_id = parseInt(subject_id);
    if (grade_level) where.grade_level = parseInt(grade_level);
    if (term) where.term = term;

    const curriculumMaps = await prisma.curriculumMap.findMany({
      where,
      include: {
        subject: true,
        creator: { select: { full_name: true } }
      },
      orderBy: [{ grade_level: 'asc' }, { term: 'asc' }]
    });

    res.json(curriculumMaps);
  } catch (error) {
    logError('Error getting curriculum maps:', error);
    res.status(500).json({ error: 'Failed to get curriculum maps' });
  }
}

/**
 * Create Curriculum Map
 * POST /api/department-head/curriculum
 */
async function createCurriculumMap(req, res) {
  try {
    const user_id = await getDepartmentHeadId(req);
    const { subject_id, grade_level, term, topics, learning_objectives, alignment_standards } = req.body;

    const curriculumMap = await prisma.curriculumMap.create({
      data: {
        subject_id: parseInt(subject_id),
        grade_level: parseInt(grade_level),
        term,
        topics,
        learning_objectives,
        alignment_standards,
        created_by: user_id
      },
      include: {
        subject: true
      }
    });

    res.status(201).json({ message: 'Curriculum map created', curriculumMap });
  } catch (error) {
    logError('Error creating curriculum map:', error);
    res.status(500).json({ error: 'Failed to create curriculum map' });
  }
}

// ==================== AUDIT LOG ====================

/**
 * Get Department Activity Log
 * GET /api/department-head/audit-log
 */
async function getAuditLog(req, res) {
  try {
    const user_id = await getDepartmentHeadId(req);
    const { limit = 50 } = req.query;

    const deptHead = await prisma.departmentHead.findUnique({
      where: { user_id }
    });

    if (!deptHead) {
      return res.status(404).json({ error: 'Department Head not found' });
    }

    // Get teachers in department
    const teachers = await prisma.teacher.findMany({
      where: { department: deptHead.department },
      select: { user_id: true }
    });

    const teacherUserIds = teachers.map(t => t.user_id);
    teacherUserIds.push(user_id); // Include department head

    const auditLogs = await prisma.auditLog.findMany({
      where: {
        user_id: { in: teacherUserIds }
      },
      include: {
        user: { select: { full_name: true, role: true } }
      },
      orderBy: { timestamp: 'desc' },
      take: parseInt(limit)
    });

    res.json(auditLogs);
  } catch (error) {
    logError('Error getting audit log:', error);
    res.status(500).json({ error: 'Failed to get audit log' });
  }
}

// ==================== GRADE APPROVAL MANAGEMENT ====================

function calculateLetterGrade(score) {
  if (score >= 90) return 'A';
  if (score >= 80) return 'B';
  if (score >= 70) return 'C';
  if (score >= 60) return 'D';
  return 'F';
}

/**
 * Get Grade Approval Submissions for Department Head
 * GET /api/department-head/grade-approvals
 */
async function getGradeApprovalSubmissions(req, res) {
  try {
    const user_id = await getDepartmentHeadId(req);
    const { status } = req.query; // PENDING, APPROVED, REJECTED, ALL

    // Find all GRADE or ATTENDANCE notifications for this department head
    const notifs = await prisma.notification.findMany({
      where: {
        user_id,
        OR: [
          { type: 'GRADE' },
          { title: { contains: 'Approval' } },
          { content: { contains: 'approval' } }
        ]
      },
      orderBy: { sent_at: 'desc' }
    });

    const submissions = notifs.map(n => {
      const meta = n.metadata || {};
      const subStatus = meta.status || (n.is_read ? 'APPROVED' : 'PENDING');
      const assessmentType = meta.assessment_type || (meta.type === 'ATTENDANCE_MARKS_APPROVAL' ? 'ATTENDANCE' : 'EXAM/CA');

      return {
        id: n.notification_id,
        notification_id: n.notification_id,
        title: n.title,
        content: n.content,
        submitted_at: n.sent_at,
        class_id: meta.class_id,
        class_name: meta.class_name || (n.title.includes(':') ? n.title.split(':')[1].split('-')[0].trim() : 'Class'),
        subject_name: meta.subject_name || (n.title.includes('-') ? n.title.split('-')[1].trim() : 'Subject'),
        class_subject_id: meta.class_subject_id,
        teacher_id: meta.teacher_id,
        teacher_name: meta.teacher_name || 'Teacher',
        assessment_type: assessmentType,
        student_count: meta.student_count || 0,
        mark_value: meta.mark_value || 100,
        status: subStatus,
        review_comments: meta.review_comments || null,
        reviewed_at: meta.reviewed_at || null,
        reviewed_by: meta.reviewed_by || null
      };
    });

    const filtered = (status && status !== 'ALL')
      ? submissions.filter(s => s.status.toUpperCase() === status.toUpperCase())
      : submissions;

    res.json(filtered);
  } catch (error) {
    logError('Error getting grade approval submissions:', error);
    res.status(500).json({ error: 'Failed to get grade approval submissions' });
  }
}

/**
 * Get Student Scores Roster for a Grade Approval Submission
 * GET /api/department-head/grade-approvals/:id/roster
 */
async function getGradeApprovalRoster(req, res) {
  try {
    const user_id = await getDepartmentHeadId(req);
    const { id } = req.params;

    const notif = await prisma.notification.findFirst({
      where: { notification_id: parseInt(id), user_id }
    });

    if (!notif) {
      return res.status(404).json({ error: 'Submission not found' });
    }

    const meta = notif.metadata || {};
    const classSubjectId = meta.class_subject_id;
    const assessmentType = meta.assessment_type || 'TEST';

    let classSubject = null;
    if (classSubjectId) {
      classSubject = await prisma.classSubject.findUnique({
        where: { class_subject_id: parseInt(classSubjectId) },
        include: {
          school_class: true,
          subject: true,
          teacher: { include: { user: true } }
        }
      });
    }

    const classId = classSubject?.class_id || meta.class_id;
    if (!classId) {
      return res.status(400).json({ error: 'Missing class details for this submission' });
    }

    // Get all students enrolled in this class
    const students = await prisma.student.findMany({
      where: { current_class_id: classId },
      include: { user: true },
      orderBy: { user: { full_name: 'asc' } }
    });

    // If ATTENDANCE marks
    if (meta.type === 'ATTENDANCE_MARKS_APPROVAL' || assessmentType === 'ATTENDANCE') {
      const attendanceDate = meta.date ? new Date(meta.date) : new Date();
      const records = await prisma.attendanceRecord.findMany({
        where: { class_id: classId, date: attendanceDate }
      });
      const studentMarks = classSubjectId ? await prisma.studentMark.findMany({
        where: { class_subject_id: parseInt(classSubjectId), type: 'ATTENDANCE' }
      }) : [];

      const roster = students.map(st => {
        const rec = records.find(r => r.student_id === st.student_id);
        const mark = studentMarks.find(m => m.student_id === st.student_id);
        return {
          student_id: st.student_id,
          student_name: st.user.full_name,
          student_number: st.student_number || `ID-${st.student_id}`,
          status: rec?.status || 'PRESENT',
          score: mark ? Number(mark.score) : (rec?.status === 'PRESENT' ? Number(meta.mark_value || 10) : 0),
          letter_grade: mark?.letter_grade || (rec?.status === 'PRESENT' ? 'A' : 'F'),
          remarks: rec?.remarks || ''
        };
      });

      return res.json({
        submission_id: notif.notification_id,
        class_name: classSubject?.school_class?.class_name || meta.class_name,
        subject_name: classSubject?.subject?.subject_name || meta.subject_name,
        teacher_name: classSubject?.teacher?.user?.full_name || meta.teacher_name,
        assessment_type: 'ATTENDANCE',
        date: meta.date,
        mark_value: meta.mark_value || 10,
        status: meta.status || 'PENDING',
        review_comments: meta.review_comments || null,
        roster
      });
    }

    // Otherwise standard StudentMarks
    const marks = classSubjectId ? await prisma.studentMark.findMany({
      where: {
        class_subject_id: parseInt(classSubjectId),
        type: String(assessmentType).toUpperCase()
      }
    }) : [];

    const roster = students.map(st => {
      const m = marks.find(mark => mark.student_id === st.student_id);
      return {
        student_id: st.student_id,
        student_name: st.user.full_name,
        student_number: st.student_number || `ID-${st.student_id}`,
        score: m ? Number(m.score) : null,
        letter_grade: m?.letter_grade || (m ? calculateLetterGrade(Number(m.score)) : '-'),
        remarks: ''
      };
    });

    res.json({
      submission_id: notif.notification_id,
      class_name: classSubject?.school_class?.class_name || meta.class_name,
      subject_name: classSubject?.subject?.subject_name || meta.subject_name,
      teacher_name: classSubject?.teacher?.user?.full_name || meta.teacher_name,
      assessment_type: assessmentType,
      status: meta.status || 'PENDING',
      review_comments: meta.review_comments || null,
      roster
    });
  } catch (error) {
    logError('Error getting grade approval roster:', error);
    res.status(500).json({ error: 'Failed to get grade approval roster' });
  }
}

/**
 * Review (Approve or Reject) a Grade Submission
 * PUT /api/department-head/grade-approvals/:id/review
 */
async function reviewGradeApprovalSubmission(req, res) {
  try {
    const user_id = await getDepartmentHeadId(req);
    const { id } = req.params;
    const { status, review_comments } = req.body; // status: 'APPROVED' | 'REJECTED'

    if (!['APPROVED', 'REJECTED'].includes(String(status).toUpperCase())) {
      return res.status(400).json({ error: 'Status must be APPROVED or REJECTED' });
    }

    const notif = await prisma.notification.findFirst({
      where: { notification_id: parseInt(id), user_id }
    });

    if (!notif) {
      return res.status(404).json({ error: 'Submission not found' });
    }

    const deptHeadUser = await prisma.user.findUnique({
      where: { user_id }
    });

    const meta = notif.metadata || {};
    const newStatus = String(status).toUpperCase();
    const updatedMeta = {
      ...meta,
      status: newStatus,
      review_comments: review_comments || '',
      reviewed_at: new Date().toISOString(),
      reviewed_by: deptHeadUser?.full_name || 'Department Head'
    };

    // Update the notification
    await prisma.notification.update({
      where: { notification_id: parseInt(id) },
      data: {
        is_read: true,
        metadata: updatedMeta
      }
    });

    // Notify the teacher
    if (meta.teacher_id) {
      const teacher = await prisma.teacher.findUnique({
        where: { teacher_id: parseInt(meta.teacher_id) },
        include: { user: true }
      });

      if (teacher?.user_id) {
        const isApproved = newStatus === 'APPROVED';
        await prisma.notification.create({
          data: {
            user_id: teacher.user_id,
            type: 'GRADE',
            title: isApproved
              ? `Grade Submission Approved: ${meta.class_name || 'Class'} (${meta.subject_name || 'Subject'})`
              : `Grade Submission Returned for Revision: ${meta.class_name || 'Class'} (${meta.subject_name || 'Subject'})`,
            content: isApproved
              ? `Department Head ${deptHeadUser?.full_name || 'Department Head'} has approved your ${meta.assessment_type || 'grade'} submission for ${meta.class_name || 'Class'} - ${meta.subject_name || 'Subject'}.${review_comments ? ` Notes: "${review_comments}"` : ''}`
              : `Department Head ${deptHeadUser?.full_name || 'Department Head'} has requested revisions for your ${meta.assessment_type || 'grade'} submission for ${meta.class_name || 'Class'} - ${meta.subject_name || 'Subject'}.${review_comments ? ` Reason: "${review_comments}"` : ''}`,
            is_read: false,
            is_sent: true,
            metadata: {
              type: 'GRADE_APPROVAL_FEEDBACK',
              status: newStatus,
              approval_id: notif.notification_id,
              review_comments: review_comments || ''
            }
          }
        });
      }
    }

    res.json({
      message: `Grade submission successfully ${newStatus.toLowerCase()}!`,
      status: newStatus,
      reviewed_at: updatedMeta.reviewed_at
    });
  } catch (error) {
    logError('Error reviewing grade submission:', error);
    res.status(500).json({ error: 'Failed to review grade submission' });
  }
}

module.exports = {
  // Grade Approvals
  getGradeApprovalSubmissions,
  getGradeApprovalRoster,
  reviewGradeApprovalSubmission,
  // Dashboard
  getDashboardMetrics,
  getActivityFeed,

  // Teacher Management
  getDepartmentTeachers,
  addTeachingAssistant,
  assignTeacherToCourse,
  getTeacherPerformance,

  // Lesson Plans
  getLessonPlans,
  reviewLessonPlan,

  // Academics
  getDepartmentGrades,
  getGradeDistribution,
  getSubjectPerformance,
  getAttendanceTrends,

  // Resources
  getResources,
  addResource,
  deleteResource,
  allocateResource,
  requestResource,

  // Subjects
  getSubjectsByGrade,
  
  // Exams
  getExams,
  createExam,
  approveExam,
  assignInvigilator,
  getExamResults,
  deleteExam,
  updateExam,
  
  // Peer Evaluations
  getEvaluationForms,
  createEvaluationForm,
  deleteEvaluationForm,
  getPeerEvaluations,
  getDepartmentHeadEvaluations,
  submitEvaluationForm,
  submitDirectEvaluation,
  sendEvaluationToStudent,
  
  // Communication
  getMeetings,
  createMeeting,
  sendAnnouncement,
  getAnnouncements,
  
  // Student Support
  getStudentsByClass,
  getAtRiskStudents,
  createIntervention,
  getInterventions,
  
  // Reports
  getReportsOverview,
  generateDepartmentReport,
  
  // Settings
  getDepartmentSettings,
  updateDepartmentSettings,
  
  // Curriculum
  getCurriculumMaps,
  createCurriculumMap,
  
  // Audit
  getAuditLog
};
