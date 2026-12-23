const { prisma, logError, getTeacherId, markToPercentage, averageOf } = require('./shared');

// ============================================================
// REPORTS
// ============================================================

/**
 * Generate Class Academic Report
 * GET /api/teacher/reports/class/:classId
 */
async function generateClassReport(req, res) {
  try {
    const teacherId = await getTeacherId(req);
    const { classId } = req.params;

    // All class-subjects this teacher handles in the class
    const classSubjects = await prisma.classSubject.findMany({
      where: {
        teacher_id: teacherId,
        class_id: parseInt(classId)
      },
      include: {
        school_class: true,
        subject: true
      }
    });

    if (classSubjects.length === 0) {
      return res.status(403).json({ error: 'Access denied' });
    }

    const csIds = classSubjects.map(cs => cs.class_subject_id);
    const subjectNameByCs = {};
    classSubjects.forEach(cs => {
      subjectNameByCs[cs.class_subject_id] = cs.subject?.subject_name || 'Unknown';
    });

    const students = await prisma.student.findMany({
      where: { current_class_id: parseInt(classId) },
      include: {
        user: true,
        student_marks: {
          where: { class_subject_id: { in: csIds } }
        }
      }
    });

    // Per-student average percentage across all their marks
    const studentAverages = students.map(student => {
      const pcts = student.student_marks.map(markToPercentage).filter(v => v !== null);
      return {
        name: student.user?.full_name || `Student #${student.student_id}`,
        average: averageOf(pcts)
      };
    });

    const scored = studentAverages.filter(s => s.average !== null);
    const classAverage = averageOf(scored.map(s => s.average));
    const passRate = scored.length > 0
      ? (scored.filter(s => s.average >= 50).length / scored.length) * 100
      : null;

    const topPerformers = [...scored]
      .sort((a, b) => b.average - a.average)
      .slice(0, 5)
      .map(s => ({ name: s.name, average: s.average.toFixed(1) }));

    // Subject performance: group marks by subject, average percentages
    const subjectPerformanceMap = {};
    students.forEach(student => {
      student.student_marks.forEach(mark => {
        const pct = markToPercentage(mark);
        if (pct === null) return;
        const subjectName = subjectNameByCs[mark.class_subject_id] || 'Unknown';
        if (!subjectPerformanceMap[subjectName]) {
          subjectPerformanceMap[subjectName] = [];
        }
        subjectPerformanceMap[subjectName].push(pct);
      });
    });

    const subjectPerformanceArray = Object.entries(subjectPerformanceMap).map(([subject, pcts]) => ({
      subject,
      average: averageOf(pcts)?.toFixed(1) ?? "N/A",
      highest: Math.max(...pcts).toFixed(1),
      lowest: Math.min(...pcts).toFixed(1)
    }));

    const subjectNames = [...new Set(classSubjects.map(cs => cs.subject?.subject_name).filter(Boolean))];

    res.json({
      class_id: parseInt(classId),
      class_name: classSubjects[0]?.school_class?.class_name,
      subject_name: subjectNames.join(', ') || classSubjects[0]?.subject?.subject_name,
      class_average: classAverage !== null ? classAverage.toFixed(1) : "N/A",
      total_students: students.length,
      graded_students: scored.length,
      pass_rate: passRate !== null ? passRate.toFixed(0) : "N/A",
      subject_performance: subjectPerformanceArray,
      top_performers: topPerformers,
      generated_at: new Date()
    });
  } catch (error) {
    logError('Error generating class report:', error);
    res.status(500).json({ error: 'Failed to generate report' });
  }
}


/**
 * Generate Student Academic Report
 * GET /api/teacher/reports/student/:studentId
 */
async function generateStudentReport(req, res) {
  try {
    const teacherId = await getTeacherId(req);
    const { studentId } = req.params;

    // Verify teacher has access to this student
    const teacherClasses = await prisma.classSubject.findMany({
      where: { teacher_id: teacherId },
      select: { class_id: true }
    });

    const classIds = teacherClasses.map(cs => cs.class_id);

    const student = await prisma.student.findUnique({
      where: { student_id: parseInt(studentId) },
      include: {
        user: true,
        current_class: true,
        attendance_records: {
          where: { school_class: { class_id: { in: classIds } } }
        }
      }
    });

    if (!student || !classIds.includes(student.current_class_id)) {
      return res.status(403).json({ error: 'Access denied' });
    }

    // This teacher's subjects within the student's class
    const teacherClassSubjects = await prisma.classSubject.findMany({
      where: {
        teacher_id: teacherId,
        class_id: student.current_class_id
      },
      include: { subject: true }
    });
    const csIds = teacherClassSubjects.map(cs => cs.class_subject_id);
    const subjectNameByCs = {};
    teacherClassSubjects.forEach(cs => {
      subjectNameByCs[cs.class_subject_id] = cs.subject?.subject_name || 'Unknown';
    });

    const studentMarks = await prisma.studentMark.findMany({
      where: {
        student_id: student.student_id,
        class_subject_id: { in: csIds }
      }
    });

    // Overall average = mean percentage across all marks
    const markPcts = studentMarks.map(markToPercentage).filter(v => v !== null);
    const overallAvgNum = averageOf(markPcts);
    const overallAverage = overallAvgNum !== null ? overallAvgNum.toFixed(1) : "N/A";

    // Calculate attendance breakdown
    const attendanceRecords = student.attendance_records;
    const totalDays = attendanceRecords.length;
    const presentDays = attendanceRecords.filter(r => r.status === 'PRESENT').length;
    const absentDays = attendanceRecords.filter(r => r.status === 'ABSENT').length;
    const lateDays = attendanceRecords.filter(r => r.status === 'LATE').length;
    const excusedDays = attendanceRecords.filter(r => r.status === 'EXCUSED').length;
    // Present & Excused count full, Late counts half
    const attendedDays = presentDays + excusedDays + lateDays * 0.5;
    const attendanceRate = totalDays > 0
      ? {
          percentage: Math.round((attendedDays / totalDays) * 1000) / 10,
          present_days: presentDays,
          absent_days: absentDays,
          late_days: lateDays,
          excused_days: excusedDays,
          attended_days: attendedDays,
          total_days: totalDays
        }
      : null;

    // Calculate class rank across the student's class (same teacher subjects)
    const classStudents = await prisma.student.findMany({
      where: { current_class_id: student.current_class_id },
      include: {
        student_marks: {
          where: { class_subject_id: { in: csIds } }
        }
      }
    });

    const classAverages = classStudents.map(s => {
      const pcts = s.student_marks.map(markToPercentage).filter(v => v !== null);
      return {
        student_id: s.student_id,
        average: averageOf(pcts) ?? -1
      };
    }).sort((a, b) => b.average - a.average);

    const rankedIndex = classAverages.findIndex(s => s.student_id === student.student_id);
    const classRank = rankedIndex >= 0 && classAverages[rankedIndex].average >= 0 ? rankedIndex + 1 : 0;

    // Per-subject averages (percentage)
    const subjectPcts = {};
    studentMarks.forEach(mark => {
      const pct = markToPercentage(mark);
      if (pct === null) return;
      const subjectName = subjectNameByCs[mark.class_subject_id] || 'Unknown';
      if (!subjectPcts[subjectName]) subjectPcts[subjectName] = [];
      subjectPcts[subjectName].push(pct);
    });

    const subjectGradesArray = Object.entries(subjectPcts).map(([subject, pcts]) => {
      const avgPct = averageOf(pcts) ?? 0;
      const letterGrade = avgPct >= 90 ? 'A' : avgPct >= 80 ? 'B' : avgPct >= 70 ? 'C' : avgPct >= 60 ? 'D' : 'F';
      return {
        subject: subject,
        grade: letterGrade,
        letter_grade: letterGrade,
        score: avgPct.toFixed(1),
        status: avgPct >= 50 ? 'PASS' : 'FAIL'
      };
    });

    // Latest conduct record with its comments
    const conductRecord = await prisma.conductGrade.findFirst({
      where: { student_id: student.student_id },
      orderBy: { graded_at: 'desc' },
      include: { conduct_comments: { orderBy: { commented_at: 'desc' } } }
    });
    const conduct = conductRecord ? {
      grade: conductRecord.grade,
      rating: parseFloat(conductRecord.rating),
      comments: conductRecord.comments || conductRecord.conduct_comments?.[0]?.comment || null,
      term: conductRecord.term,
      academic_year: conductRecord.academic_year
    } : null;

    // Generate remarks
    let remarks = "";
    if (overallAvgNum === null) {
      remarks = "No graded assessments recorded yet for this student.";
    } else if (overallAvgNum >= 80) {
      remarks = "Excellent performance. Keep up the good work!";
    } else if (overallAvgNum >= 70) {
      remarks = "Good performance with room for improvement.";
    } else if (overallAvgNum >= 50) {
      remarks = "Satisfactory performance. Additional effort recommended.";
    } else {
      remarks = "Needs significant improvement. Consider seeking additional support.";
    }

    res.json({
      student_id: student.student_id,
      student_number: student.student_number,
      student_name: student.user?.full_name,
      class_name: student.current_class?.class_name,
      overall_average: overallAverage,
      class_rank: classRank,
      total_in_class: classAverages.length,
      attendance_rate: attendanceRate,
      subject_grades: subjectGradesArray,
      conduct: conduct,
      remarks: remarks,
      generated_at: new Date()
    });
  } catch (error) {
    logError('Error generating student report:', error);
    res.status(500).json({ error: 'Failed to generate report' });
  }
}

module.exports = {
  generateClassReport,
  generateStudentReport,
};
