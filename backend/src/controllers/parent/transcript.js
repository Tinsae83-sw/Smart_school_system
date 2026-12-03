const { prisma, logError, getParentId, getSchoolInfo } = require('./shared');
const { getGradedWork, summarizeWork } = require('../../services/studentPerformance');
const { calculateLetterGrade } = require('../../utils/scores');

// ============================================
// 5. VIEW CHILD'S TRANSCRIPT (READ-ONLY)
// ============================================

async function findLinkedStudent(req) {
  const link = await prisma.studentParent.findFirst({
    where: {
      parent_id: await getParentId(req),
      student_id: parseInt(req.params.childId)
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
  return link?.student || null;
}

/** Subject averages and GPA from the child's graded work so far. */
async function buildTranscript(student) {
  const { subjects, average } = summarizeWork(await getGradedWork(student.student_id));
  return {
    student: {
      student_id: student.student_id,
      full_name: student.user.full_name,
      student_number: student.student_number,
      class_name: student.current_class?.class_name || 'Not assigned'
    },
    average_grade: average === null ? null : Math.round(average),
    gpa: average === null ? null : Number((average / 25).toFixed(2)), // Convert to 4.0 scale
    subjects: subjects.map(subject => ({
      subject: subject.subject,
      grade: Math.round(subject.average),
      letter_grade: calculateLetterGrade(subject.average),
      assessments: subject.assessments
    }))
  };
}

/** Transcripts the registrar issued and did not revoke, newest first. */
async function getIssuedTranscripts(studentId) {
  const transcripts = await prisma.transcript.findMany({
    where: {
      student_id: studentId,
      revoked_at: null,
      serial_number: { not: null },
      pdf_url: { not: null }
    },
    orderBy: { generated_at: 'desc' },
    select: { transcript_id: true, serial_number: true, issued_at: true, generated_at: true }
  });
  return transcripts.map(transcript => ({
    transcript_id: transcript.transcript_id,
    serial_number: transcript.serial_number,
    issued_at: transcript.issued_at || transcript.generated_at,
    download_url: `/api/admissions/transcripts/${transcript.transcript_id}/download`
  }));
}

exports.getOfficialTranscript = async (req, res) => {
  try {
    const student = await findLinkedStudent(req);
    if (!student) {
      return res.status(403).json({ error: 'Access denied' });
    }

    const [transcript, issued, { current_term }] = await Promise.all([
      buildTranscript(student),
      getIssuedTranscripts(student.student_id),
      getSchoolInfo()
    ]);

    res.json({
      transcript: {
        ...transcript,
        term: req.query.term || current_term,
        cumulative_gpa: transcript.gpa,
        official_transcripts: issued,
        pdf_url: issued[0]?.download_url || null
      }
    });
  } catch (error) {
    logError('Error in getOfficialTranscript:', error);
    res.status(500).json({ error: 'Failed to fetch transcript' });
  }
};

exports.getCumulativeTranscript = async (req, res) => {
  try {
    const student = await findLinkedStudent(req);
    if (!student) {
      return res.status(403).json({ error: 'Access denied' });
    }

    // Grades are not archived per school year, so the history holds one entry
    // with everything graded so far.
    const { student: studentInfo, gpa, subjects } = await buildTranscript(student);
    res.json({
      transcript: {
        student: studentInfo,
        academic_history: subjects.length > 0
          ? [{ grade_level: studentInfo.class_name, gpa, subjects }]
          : [],
        cumulative_gpa: gpa
      }
    });
  } catch (error) {
    logError('Error in getCumulativeTranscript:', error);
    res.status(500).json({ error: 'Failed to fetch cumulative transcript' });
  }
};

/** Runs `respond` with the newest issued transcript of the child, or answers 403/404. */
async function withLatestTranscript(req, res, respond) {
  const student = await findLinkedStudent(req);
  if (!student) {
    return res.status(403).json({ error: 'Access denied' });
  }
  const [latest] = await getIssuedTranscripts(student.student_id);
  if (!latest) {
    return res.status(404).json({ error: 'The registrar has not issued a transcript for this student yet.' });
  }
  return respond(latest);
}

exports.downloadTranscript = async (req, res) => {
  try {
    await withLatestTranscript(req, res, latest => res.redirect(latest.download_url));
  } catch (error) {
    logError('Error in downloadTranscript:', error);
    res.status(500).json({ error: 'Failed to download transcript' });
  }
};

exports.printTranscript = async (req, res) => {
  try {
    await withLatestTranscript(req, res, latest => res.json({ print_url: latest.download_url }));
  } catch (error) {
    logError('Error in printTranscript:', error);
    res.status(500).json({ error: 'Failed to generate print transcript' });
  }
};

exports.verifyTranscript = async (req, res) => {
  try {
    const { school_name } = await getSchoolInfo();
    await withLatestTranscript(req, res, latest => res.json({
      verification: {
        transcript_id: latest.transcript_id,
        unique_id: latest.serial_number,
        verified: true,
        issued_date: latest.issued_at.toISOString().split('T')[0],
        issuing_authority: school_name
      }
    }));
  } catch (error) {
    logError('Error in verifyTranscript:', error);
    res.status(500).json({ error: 'Failed to verify transcript' });
  }
};
