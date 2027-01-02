const { prisma, logError, getParentId } = require('./shared');

// ============================================
// 5. VIEW CHILD'S TRANSCRIPT (READ-ONLY)
// ============================================

exports.getOfficialTranscript = async (req, res) => {
  try {
    const { childId } = req.params;
    const { term } = req.query;
    const parentId = await getParentId(req);

    // Verify access
    const studentParent = await prisma.studentParent.findFirst({
      where: {
        parent_id: parentId,
        student_id: parseInt(childId)
      },
      include: {
        student: {
          include: {
            user: true,
            current_class: true
          }
        }
      }
    });

    if (!studentParent) {
      return res.status(403).json({ error: 'Access denied' });
    }

    // Get grades for transcript
    const grades = await prisma.grade.findMany({
      where: {
        submission: {
          student_id: parseInt(childId)
        }
      },
      include: {
        submission: {
          include: {
            assignment: {
              include: {
                class_subject: {
                  include: {
                    subject: true
                  }
                }
              }
            }
          }
        }
      }
    });

    // Group by subject
    const subjectGrades = {};
    grades.forEach(grade => {
      const subject = grade.submission.assignment.class_subject.subject;
      
      if (!subjectGrades[subject.subject_name]) {
        subjectGrades[subject.subject_name] = {
          subject: subject.subject_name,
          grade: 0,
          letter_grade: null,
          credits: 4
        };
      }
      
      subjectGrades[subject.subject_name].grade += parseFloat(grade.score);
      if (grade.letter_grade) {
        subjectGrades[subject.subject_name].letter_grade = grade.letter_grade;
      }
    });

    // Calculate averages
    const subjects = Object.values(subjectGrades).map(sg => ({
      subject: sg.subject,
      grade: Math.round(sg.grade),
      letter_grade: sg.letter_grade || (sg.grade >= 90 ? 'A' : sg.grade >= 85 ? 'A-' : sg.grade >= 80 ? 'B+' : sg.grade >= 75 ? 'B' : sg.grade >= 70 ? 'B-' : 'C'),
      credits: sg.credits
    }));

    const totalCredits = subjects.length * 4;
    const averageGrade = subjects.length > 0 
      ? subjects.reduce((sum, s) => sum + s.grade, 0) / subjects.length 
      : 0;
    const gpa = (averageGrade / 25).toFixed(2); // Convert to 4.0 scale

    const transcript = {
      student: {
        student_id: studentParent.student.student_id,
        full_name: studentParent.student.user.full_name,
        student_number: studentParent.student.student_number,
        class_name: studentParent.student.current_class?.class_name || 'Not assigned'
      },
      term: term || '2025/2026 - Semester 1',
      gpa: parseFloat(gpa),
      subjects,
      total_credits: totalCredits,
      cumulative_gpa: parseFloat(gpa),
      pdf_url: `/api/parent/children/${childId}/transcript/download`
    };

    res.json({ transcript });
  } catch (error) {
    logError('Error in getOfficialTranscript:', error);
    res.status(500).json({ error: 'Failed to fetch transcript' });
  }
};

exports.getCumulativeTranscript = async (req, res) => {
  try {
    const { childId } = req.params;
    const parentId = await getParentId(req);

    // Verify access
    const studentParent = await prisma.studentParent.findFirst({
      where: {
        parent_id: parentId,
        student_id: parseInt(childId)
      },
      include: { student: { include: { user: true } } }
    });

    if (!studentParent) {
      return res.status(403).json({ error: 'Access denied' });
    }

    // Mock cumulative transcript
    const transcript = {
      student: {
        student_id: studentParent.student.student_id,
        full_name: studentParent.student.user.full_name,
        student_number: studentParent.student.student_number
      },
      academic_history: [
        {
          grade_level: 'Grade 9',
          academic_year: '2023/2024',
          gpa: 3.0,
          subjects: [
            { subject: 'Mathematics', grade: 80, letter_grade: 'B+', credits: 4 },
            { subject: 'English', grade: 85, letter_grade: 'A-', credits: 4 }
          ]
        },
        {
          grade_level: 'Grade 10',
          academic_year: '2024/2025',
          gpa: 3.1,
          subjects: [
            { subject: 'Mathematics', grade: 82, letter_grade: 'B+', credits: 4 },
            { subject: 'English', grade: 88, letter_grade: 'A-', credits: 4 }
          ]
        }
      ],
      cumulative_gpa: 3.05,
      total_credits: 96
    };

    res.json({ transcript });
  } catch (error) {
    logError('Error in getCumulativeTranscript:', error);
    res.status(500).json({ error: 'Failed to fetch cumulative transcript' });
  }
};

exports.downloadTranscript = async (req, res) => {
  try {
    const { childId } = req.params;
    const { type = 'current' } = req.query;
    const parentId = await getParentId(req);

    // Verify access
    const studentParent = await prisma.studentParent.findFirst({
      where: {
        parent_id: parentId,
        student_id: parseInt(childId)
      }
    });

    if (!studentParent) {
      return res.status(403).json({ error: 'Access denied' });
    }

    // Mock file download
    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', `attachment; filename=transcript-${type}-child${childId}.pdf`);
    res.send('Mock transcript PDF file');
  } catch (error) {
    logError('Error in downloadTranscript:', error);
    res.status(500).json({ error: 'Failed to download transcript' });
  }
};

exports.printTranscript = async (req, res) => {
  try {
    const { childId } = req.params;
    const parentId = await getParentId(req);

    // Verify access
    const studentParent = await prisma.studentParent.findFirst({
      where: {
        parent_id: parentId,
        student_id: parseInt(childId)
      }
    });

    if (!studentParent) {
      return res.status(403).json({ error: 'Access denied' });
    }

    // Mock print URL
    res.json({
      print_url: `/transcripts/print/student-${childId}-${Date.now()}.pdf`,
      expires_at: new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString()
    });
  } catch (error) {
    logError('Error in printTranscript:', error);
    res.status(500).json({ error: 'Failed to generate print transcript' });
  }
};

exports.verifyTranscript = async (req, res) => {
  try {
    const { childId } = req.params;
    const parentId = await getParentId(req);

    // Verify access
    const studentParent = await prisma.studentParent.findFirst({
      where: {
        parent_id: parentId,
        student_id: parseInt(childId)
      }
    });

    if (!studentParent) {
      return res.status(403).json({ error: 'Access denied' });
    }

    const transcript = await prisma.transcript.findFirst({
      where: { student_id: parseInt(childId) },
      orderBy: { issued_date: 'desc' },
      select: {
        verification_code: true,
        serial_number: true,
        issued_date: true,
      },
    }).catch(() => null);

    if (!transcript) {
      return res.status(404).json({
        error: 'No issued official transcript found for this student.',
        verification: null,
      });
    }

    res.json({
      verification: {
        transcript_id: transcript.serial_number || transcript.verification_code || null,
        verified: Boolean(transcript.verification_code || transcript.serial_number),
        issued_date: transcript.issued_date ? new Date(transcript.issued_date).toISOString().split('T')[0] : null,
        issuing_authority: 'Yekatit 25/67 Secondary School',
      }
    });
  } catch (error) {
    logError('Error in verifyTranscript:', error);
    res.status(500).json({ error: 'Failed to verify transcript' });
  }
};
