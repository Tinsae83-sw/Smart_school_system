const { prisma, logError, getTeacherId } = require('./shared');
const { createMessageNotification } = require('../../utils/notificationEvents');


// ============================================================
// COMMUNICATION
// ============================================================

/**
 * Get Messages
 * GET /api/teacher/messages
 */
async function getMessages(req, res) {
  try {
    const teacherId = await getTeacherId(req);
    console.log(`Fetching messages for teacher_id: ${teacherId}`);

    // Get teacher's user_id (Message table references user_id, not teacher_id)
    const teacher = await prisma.teacher.findUnique({
      where: { teacher_id: teacherId },
      select: { user_id: true }
    });

    if (!teacher) {
      return res.status(404).json({ error: 'Teacher not found' });
    }

    console.log(`Teacher's user_id: ${teacher.user_id}`);

    const messages = await prisma.message.findMany({
      where: {
        OR: [
          { sender_id: teacher.user_id },
          { receiver_id: teacher.user_id }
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

    console.log(`Found ${messages.length} messages for teacher ${teacherId}`);
    res.json(messages);
  } catch (error) {
    logError('Error fetching messages:', error);
    res.status(500).json({ error: 'Failed to fetch messages' });
  }
}


/**
 * Send Message
 * POST /api/teacher/messages
 */
async function sendMessage(req, res) {
  try {
    const teacherId = await getTeacherId(req);
    const { receiver_id, content, attachment } = req.body;

    // Get teacher's user_id (Message table references user_id, not teacher_id)
    const teacher = await prisma.teacher.findUnique({
      where: { teacher_id: teacherId },
      select: { user_id: true }
    });

    if (!teacher) {
      return res.status(404).json({ error: 'Teacher not found' });
    }

    const message = await prisma.message.create({
      data: {
        sender_id: teacher.user_id,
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

    console.log(`Message saved to database with ID: ${message.message_id}`);
    res.status(201).json(message);
  } catch (error) {
    logError('Error sending message:', error);
    res.status(500).json({ error: 'Failed to send message' });
  }
}


/**
 * Mark Message as Read
 * PUT /api/teacher/messages/:messageId/read
 */
async function markMessageRead(req, res) {
  try {
    const teacherId = await getTeacherId(req);
    const { messageId } = req.params;

    // Get teacher's user_id (Message table references user_id, not teacher_id)
    const teacher = await prisma.teacher.findUnique({
      where: { teacher_id: teacherId },
      select: { user_id: true }
    });

    if (!teacher) {
      return res.status(404).json({ error: 'Teacher not found' });
    }

    const message = await prisma.message.findUnique({
      where: { message_id: parseInt(messageId) }
    });

    if (!message || message.receiver_id !== teacher.user_id) {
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


/**
 * Get Related Students and Parents
 * GET /api/teacher/contacts
 */
async function getRelatedContacts(req, res) {
  try {
    const teacherId = await getTeacherId(req);
    console.log(`Fetching contacts for teacher_id: ${teacherId}`);

    // Get teacher's classes
    const classSubjects = await prisma.classSubject.findMany({
      where: { teacher_id: teacherId },
      select: { class_id: true }
    });

    console.log(`Found ${classSubjects.length} class subjects for teacher ${teacherId}`);
    
    let students = [];
    let classIds = [];

    if (classSubjects.length > 0) {
      classIds = classSubjects.map(cs => cs.class_id);
      console.log(`Class IDs: ${classIds.join(', ')}`);

      // Get all students in teacher's classes
      students = await prisma.student.findMany({
        where: { current_class_id: { in: classIds } },
        include: {
          user: {
            select: {
              user_id: true,
              full_name: true,
              email: true,
              phone_number: true
            }
          },
          current_class: {
            select: {
              class_id: true,
              class_name: true
            }
          },
          student_parents: {
            include: {
              parent: {
                include: {
                  user: {
                    select: {
                      user_id: true,
                      full_name: true,
                      email: true,
                      phone_number: true
                    }
                  }
                }
              }
            }
          }
        }
      });

      console.log(`Found ${students.length} students in teacher's classes`);
    } else {
      console.log('Teacher has no classes assigned, fetching all students as fallback');
      
      // Fallback: Get all students if teacher has no classes
      students = await prisma.student.findMany({
        include: {
          user: {
            select: {
              user_id: true,
              full_name: true,
              email: true,
              phone_number: true
            }
          },
          current_class: {
            select: {
              class_id: true,
              class_name: true
            }
          },
          student_parents: {
            include: {
              parent: {
                include: {
                  user: {
                    select: {
                      user_id: true,
                      full_name: true,
                      email: true,
                      phone_number: true
                    }
                  }
                }
              }
            }
          }
        }
      });

      console.log(`Found ${students.length} students (fallback - all students)`);
    }

    // Extract unique parents from students with linked student/ward details
    const parentsMap = new Map();
    students.forEach(student => {
      const childLabel = `${student.user?.full_name || 'Student'}${student.current_class?.class_name ? ` (${student.current_class.class_name})` : ''}`;
      student.student_parents.forEach(sp => {
        const parent = sp.parent;
        if (!parentsMap.has(parent.user_id)) {
          parentsMap.set(parent.user_id, {
            user_id: parent.user.user_id,
            full_name: parent.user.full_name,
            email: parent.user.email,
            phone_number: parent.user.phone_number,
            relationship: sp.relationship || 'Guardian',
            children: [childLabel],
            guardian_of: childLabel,
            type: 'PARENT'
          });
        } else {
          const existing = parentsMap.get(parent.user_id);
          if (!existing.children.includes(childLabel)) {
            existing.children.push(childLabel);
            existing.guardian_of = existing.children.join(', ');
          }
        }
      });
    });

    const parents = Array.from(parentsMap.values());
    console.log(`Found ${parents.length} unique parents`);

    // Format students with type and guardian details
    const formattedStudents = students.map(student => {
      const guardianNames = (student.student_parents || [])
        .map(sp => `${sp.parent?.user?.full_name} (${sp.relationship || 'Guardian'})`)
        .filter(Boolean);

      return {
        user_id: student.user.user_id,
        full_name: student.user.full_name,
        email: student.user.email,
        phone_number: student.user.phone_number,
        class_name: student.current_class?.class_name,
        student_number: student.student_number,
        guardians: guardianNames,
        guardian_name: guardianNames[0] || null,
        type: 'STUDENT'
      };
    });

    const result = {
      students: formattedStudents,
      parents: parents
    };
    
    console.log(`Returning ${result.students.length} students and ${result.parents.length} parents`);
    res.json(result);
  } catch (error) {
    logError('Error fetching related contacts:', error);
    res.status(500).json({ error: 'Failed to fetch contacts' });
  }
}


// ============================================================
// NOTIFICATIONS
// ============================================================

/**
 * Get Notifications
 * GET /api/teacher/notifications
 */
async function getNotifications(req, res) {
  try {
    const teacherId = await getTeacherId(req);

    const teacher = await prisma.teacher.findUnique({
      where: { teacher_id: teacherId },
      select: { user_id: true }
    });
    if (!teacher) {
      return res.status(404).json({ error: 'Teacher not found' });
    }

    const notifications = await prisma.notification.findMany({
      where: { user_id: teacher.user_id },
      orderBy: { sent_at: 'desc' },
      take: 50
    });

    res.json(notifications.map(n => ({
      ...n,
      read: Boolean(n.is_read || n.is_sent),
      message: n.content,
      created_at: n.sent_at
    })));
  } catch (error) {
    logError('Error fetching notifications:', error);
    res.status(500).json({ error: 'Failed to fetch notifications' });
  }
}


/**
 * Get School Announcements & Urgent Alerts
 * GET /api/teacher/announcements
 */
async function getAnnouncements(req, res) {
  try {
    const now = new Date();
    const [announcements, alerts] = await Promise.all([
      prisma.schoolAnnouncement.findMany({
        where: {
          status: 'PUBLISHED',
          target_audience: { in: ['ALL', 'TEACHERS', 'STAFF'] },
          OR: [{ expire_date: null }, { expire_date: { gte: now } }]
        },
        orderBy: { created_at: 'desc' },
        take: 20
      }),
      prisma.urgentAlert.findMany({
        where: {
          status: 'SENT',
          target_audience: { in: ['ALL', 'TEACHERS', 'STAFF'] },
          OR: [{ expires_at: null }, { expires_at: { gte: now } }]
        },
        orderBy: { sent_at: 'desc' },
        take: 10
      })
    ]);

    const items = [
      ...announcements.map(a => ({
        announcement_id: `school-${a.announcement_id}`,
        title: a.title,
        content: a.content,
        announcement_type: a.announcement_type,
        target_audience: a.target_audience,
        is_urgent: a.is_urgent,
        created_at: a.publish_date || a.created_at,
        kind: 'ANNOUNCEMENT'
      })),
      ...alerts.map(a => ({
        announcement_id: `alert-${a.alert_id}`,
        title: a.title,
        content: a.message,
        announcement_type: 'URGENT_ALERT',
        alert_type: a.alert_type,
        severity: a.severity,
        target_audience: a.target_audience,
        created_at: a.sent_at,
        kind: 'URGENT_ALERT'
      }))
    ].sort((x, y) => new Date(y.created_at) - new Date(x.created_at));

    res.json(items);
  } catch (error) {
    logError('Error fetching announcements:', error);
    res.status(500).json({ error: 'Failed to fetch announcements' });
  }
}


/**
 * Mark Notification as Read
 * PUT /api/teacher/notifications/:notificationId/read
 */
async function markNotificationRead(req, res) {
  try {
    const teacherId = await getTeacherId(req);
    const { notificationId } = req.params;

    const teacher = await prisma.teacher.findUnique({
      where: { teacher_id: teacherId },
      select: { user_id: true }
    });
    if (!teacher) {
      return res.status(404).json({ error: 'Teacher not found' });
    }

    const notification = await prisma.notification.findUnique({
      where: { notification_id: parseInt(notificationId) }
    });

    if (!notification || notification.user_id !== teacher.user_id) {
      return res.status(403).json({ error: 'Access denied' });
    }

    const updated = await prisma.notification.update({
      where: { notification_id: parseInt(notificationId) },
      data: { is_sent: true, is_read: true }
    });

    res.json(updated);
  } catch (error) {
    logError('Error marking notification as read:', error);
    res.status(500).json({ error: 'Failed to mark as read' });
  }
}

module.exports = {
  getMessages,
  sendMessage,
  markMessageRead,
  getRelatedContacts,
  getNotifications,
  getAnnouncements,
  markNotificationRead,
};
