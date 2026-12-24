const prisma = require('../../config/prisma');
const { logError } = require('../../utils/safeLog');
const { getStudentId } = require('./shared');
const { createMessageNotification } = require('../../utils/notificationEvents');


/**
 * Get Student Contacts
 * GET /api/student/contacts
 */
async function getStudentContacts(req, res) {
  try {
    const studentId = await getStudentId(req);

    // Get student's user_id (Message table references user_id, not student_id)
    const student = await prisma.student.findUnique({
      where: { student_id: studentId },
      select: { user_id: true, current_class_id: true }
    });

    if (!student) {
      return res.status(404).json({ error: 'Student not found' });
    }

    // Get teachers for student's class
    const classSubjects = await prisma.classSubject.findMany({
      where: { class_id: student.current_class_id },
      include: {
        teacher: {
          include: { user: true }
        },
        subject: true,
        school_class: true
      }
    });

    const teachers = classSubjects
      .filter(cs => cs.teacher && cs.teacher.user && cs.school_class)
      .map(cs => ({
        user_id: cs.teacher.user.user_id,
        full_name: cs.teacher.user.full_name,
        email: cs.teacher.user.email,
        phone_number: cs.teacher.user.phone_number,
        type: 'TEACHER',
        class_name: cs.school_class.class_name,
        subject_name: cs.subject?.subject_name || 'Subject Teacher'
      }))
      .filter((teacher, index, self) => 
        index === self.findIndex(t => t.user_id === teacher.user_id)
      );

    // Get parents
    const studentParents = await prisma.studentParent.findMany({
      where: { student_id: studentId },
      include: {
        parent: {
          include: { user: true }
        }
      }
    });

    console.log('Student parents found:', studentParents.length);
    console.log('Sample student parent:', studentParents[0]);

    const parents = studentParents
      .filter(sp => sp.parent && sp.parent.user)
      .map(sp => ({
        user_id: sp.parent.user.user_id,
        full_name: sp.parent.user.full_name,
        email: sp.parent.user.email,
        phone_number: sp.parent.user.phone_number,
        type: 'PARENT',
        relationship: sp.parent.relationship
      }));

    console.log(`Found ${teachers.length} teachers and ${parents.length} parents for student ${studentId}`);
    res.json({ teachers, parents });
  } catch (error) {
    logError('Error fetching student contacts:', error);
    res.status(500).json({ error: 'Failed to fetch contacts' });
  }
}


/**
 * Get Student Messages
 * GET /api/student/messages
 */
async function getStudentMessages(req, res) {
  try {
    const studentId = await getStudentId(req);

    // Get student's user_id (Message table references user_id, not student_id)
    const student = await prisma.student.findUnique({
      where: { student_id: studentId },
      select: { user_id: true }
    });

    if (!student) {
      return res.status(404).json({ error: 'Student not found' });
    }

    const messages = await prisma.message.findMany({
      where: {
        OR: [
          { sender_id: student.user_id },
          { receiver_id: student.user_id }
        ]
      },
      include: {
        sender: {
          select: {
            user_id: true,
            full_name: true,
            profile_picture_url: true
          }
        },
        receiver: {
          select: {
            user_id: true,
            full_name: true,
            profile_picture_url: true
          }
        }
      },
      orderBy: { timestamp: 'desc' }
    });

    res.json(messages);
  } catch (error) {
    logError('Error fetching messages:', error);
    res.status(500).json({ error: 'Failed to fetch messages' });
  }
}


/**
 * Send Student Message
 * POST /api/student/messages
 */
async function sendStudentMessage(req, res) {
  try {
    const studentId = await getStudentId(req);
    const { receiver_id, content, attachment } = req.body;

    // Get student's user_id (Message table references user_id, not student_id)
    const student = await prisma.student.findUnique({
      where: { student_id: studentId },
      select: { user_id: true }
    });

    if (!student) {
      return res.status(404).json({ error: 'Student not found' });
    }

    const message = await prisma.message.create({
      data: {
        sender_id: student.user_id,
        receiver_id: parseInt(receiver_id),
        content,
        attachment
      },
      include: {
        sender: {
          select: {
            user_id: true,
            full_name: true,
            profile_picture_url: true
          }
        },
        receiver: {
          select: {
            user_id: true,
            full_name: true,
            profile_picture_url: true
          }
        }
      }
    });
    await createMessageNotification(prisma, req.app.get('io'), {
      userId: parseInt(receiver_id, 10),
      content,
      messageId: message.message_id,
    });

    // Emit Socket.IO event for real-time update
    const io = req.app.get('io');
    if (io) {
      io.to(`user_${message.sender_id}`).emit('new_message', message);
      io.to(`user_${message.receiver_id}`).emit('new_message', message);
    }

    res.status(201).json(message);
  } catch (error) {
    logError('Error sending message:', error);
    res.status(500).json({ error: 'Failed to send message' });
  }
}


/**
 * Mark Student Message as Read
 * PUT /api/student/messages/:messageId/read
 */
async function markStudentMessageRead(req, res) {
  try {
    const studentId = await getStudentId(req);
    const { messageId } = req.params;

    // Get student's user_id (Message table references user_id, not student_id)
    const student = await prisma.student.findUnique({
      where: { student_id: studentId },
      select: { user_id: true }
    });

    if (!student) {
      return res.status(404).json({ error: 'Student not found' });
    }

    const message = await prisma.message.findUnique({
      where: { message_id: parseInt(messageId) }
    });

    if (!message || message.receiver_id !== student.user_id) {
      return res.status(403).json({ error: 'Access denied' });
    }

    const updated = await prisma.message.update({
      where: { message_id: parseInt(messageId) },
      data: { is_read: true }
    });

    res.json(updated);
  } catch (error) {
    logError('Error marking message as read:', error);
    res.status(500).json({ error: 'Failed to mark as read' });
  }
}

module.exports = {
  getStudentContacts,
  getStudentMessages,
  sendStudentMessage,
  markStudentMessageRead,
};
