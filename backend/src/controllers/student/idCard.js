const prisma = require('../../config/prisma');
const { logError } = require('../../utils/safeLog');
const { getStudentId } = require('./shared');

async function getStudentIdCard(req, res) {
  try {
    const studentId = await getStudentId(req);
    const student = await prisma.student.findUnique({
      where: { student_id: studentId },
      select: {
        student_id: true,
        student_number: true,
        gender: true,
        grade_level: true,
        date_of_birth: true,
        student_phone: true,
        home_address: true,
        emergency_contact_name: true,
        emergency_contact_phone: true,
        photo_url: true,
        current_class: {
          select: { class_name: true, academic_year: true }
        },
        user: {
          select: {
            full_name: true,
            phone_number: true,
            profile_picture_url: true,
            is_active: true
          }
        },
        admission_application: {
          select: { status: true }
        }
      }
    });

    if (!student) {
      return res.status(404).json({ error: 'Student not found.' });
    }

    if (student.admission_application?.status !== 'ACTIVE' || !student.user.is_active) {
      return res.status(403).json({
        code: 'ADMISSION_NOT_APPROVED',
        error: 'Your ID card is available after your admission is approved.'
      });
    }
    if (!student.student_number?.trim()) {
      return res.status(409).json({
        code: 'STUDENT_NUMBER_NOT_ISSUED',
        error: 'Your ID card is unavailable because a student number has not been issued yet.'
      });
    }

    const photoUrl = student.photo_url?.trim() || student.user.profile_picture_url?.trim() || null;
    const emergencyContactName = student.emergency_contact_name?.trim() || null;
    const emergencyContactPhone = student.emergency_contact_phone?.trim() || null;
    const missingFields = [];
    if (!photoUrl) missingFields.push('student photo');
    if (!emergencyContactName) missingFields.push('emergency contact name');
    if (!emergencyContactPhone) missingFields.push('emergency contact phone number');

    return res.json({
      student: {
        student_id: student.student_id,
        student_number: student.student_number,
        name: student.user.full_name,
        gender: student.gender,
        grade_level: student.grade_level,
        dateOfBirth: student.date_of_birth,
        phone: student.student_phone || student.user.phone_number,
        address: student.home_address,
        photoUrl,
        emergencyContactName,
        emergencyContactPhone
      },
      className: student.current_class?.class_name || null,
      academicYear: student.current_class?.academic_year || null,
      missingFields
    });
  } catch (error) {
    logError('Error fetching student ID card:', error);
    return res.status(500).json({ error: 'Unable to load your ID card.' });
  }
}

module.exports = { getStudentIdCard };
