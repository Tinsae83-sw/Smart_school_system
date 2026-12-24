const { prisma, logError, getParentId } = require('./shared');
const { createMessageNotification } = require('../../utils/notificationEvents');

// ============================================
// 8. COMMUNICATION WITH TEACHERS (WRITE)
// ============================================

exports.sendMessageToTeacher = async (req, res) => {
  try {
    const { receiver_id, student_id, subject, content, attachment_url } = req.body;
    const parentId = await getParentId(req);
    const parent = await prisma.parent.findUnique({
      where: { parent_id: parentId },
      include: { user: true }
    });
    const sender_id = parent.user_id;

    // Verify parent has access to this student
    const studentParent = await prisma.studentParent.findFirst({
      where: {
        parent_id: parentId,
        student_id: parseInt(student_id)
      }
    });

    if (!studentParent) {
      return res.status(403).json({ error: 'Access denied to this student' });
    }

    const message = await prisma.message.create({
      data: {
        sender_id,
        receiver_id: parseInt(receiver_id),
        content,
        attachment: attachment_url
      }
    });
    await createMessageNotification(prisma, req.app.get('io'), {
      userId: parseInt(receiver_id, 10),
      content,
      messageId: message.message_id,
    });

    res.json({
      message_id: message.message_id,
      status: 'SENT',
      timestamp: message.timestamp
    });
  } catch (error) {
    logError('Error in sendMessageToTeacher:', error);
    res.status(500).json({ error: 'Failed to send message' });
  }
};

exports.sendMessageToVPAcademic = async (req, res) => {
  try {
    const { subject, content, student_id } = req.body;
    const parentId = await getParentId(req);
    const parent = await prisma.parent.findUnique({
      where: { parent_id: parentId },
      include: { user: true }
    });
    const sender_id = parent.user_id;

    // Find VP Academic user
    const vpAcademic = await prisma.vPAcademic.findFirst();
    if (!vpAcademic) {
      return res.status(404).json({ error: 'VP Academic not found' });
    }

    // Verify parent has access to this student
    const studentParent = await prisma.studentParent.findFirst({
      where: {
        parent_id: parentId,
        student_id: parseInt(student_id)
      }
    });

    if (!studentParent) {
      return res.status(403).json({ error: 'Access denied to this student' });
    }

    const message = await prisma.message.create({
      data: {
        sender_id,
        receiver_id: vpAcademic.user_id,
        content: `${subject}: ${content}`
      }
    });
    await createMessageNotification(prisma, req.app.get('io'), {
      userId: vpAcademic.user_id,
      content: `${subject}: ${content}`,
      messageId: message.message_id,
    });

    res.json({
      message_id: message.message_id,
      status: 'SENT',
      timestamp: message.timestamp
    });
  } catch (error) {
    logError('Error in sendMessageToVPAcademic:', error);
    res.status(500).json({ error: 'Failed to send message to VP Academic' });
  }
};

exports.getParentContacts = async (req, res) => {
  try {
    const parentId = await getParentId(req);
    console.log(`Fetching contacts for parent_id: ${parentId}`);

    // Get parent's user_id
    const parent = await prisma.parent.findUnique({
      where: { parent_id: parentId },
      select: { user_id: true }
    });

    if (!parent) {
      return res.status(404).json({ error: 'Parent not found' });
    }

    console.log(`Parent's user_id: ${parent.user_id}`);

    // Get all children associated with this parent
    const studentParents = await prisma.studentParent.findMany({
      where: {
        parent_id: parentId,
        student: {
          admission_application: { status: 'ACTIVE' }
        }
      },
      include: {
        student: {
          include: {
            current_class: true,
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
    });

    console.log(`Found ${studentParents.length} children for parent ${parentId}`);

    // Get all teachers for these children's classes
    const teacherMap = new Map();
    
    for (const sp of studentParents) {
      const student = sp.student;
      if (student.current_class) {
        const classSubjects = await prisma.classSubject.findMany({
          where: { class_id: student.current_class_id },
          include: {
            teacher: {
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
        });

        classSubjects.forEach(cs => {
          if (!teacherMap.has(cs.teacher.user_id)) {
            teacherMap.set(cs.teacher.user_id, {
              user_id: cs.teacher.user.user_id,
              full_name: cs.teacher.user.full_name,
              email: cs.teacher.user.email,
              phone_number: cs.teacher.user.phone_number,
              type: 'TEACHER',
              student_name: student.user.full_name,
              class_name: student.current_class.class_name
            });
          }
        });
      }
    }

    const teachers = Array.from(teacherMap.values());
    const students = studentParents.map(sp => ({
      user_id: sp.student.user.user_id,
      full_name: sp.student.user.full_name,
      email: sp.student.user.email,
      phone_number: sp.student.user.phone_number,
      class_name: sp.student.current_class?.class_name,
      student_number: sp.student.student_number,
      type: 'STUDENT',
      relationship: sp.relationship
    }));

    console.log(`Found ${teachers.length} teachers and ${students.length} students`);
    res.json({
      teachers: teachers,
      students: students
    });
  } catch (error) {
    logError('Error fetching parent contacts:', error);
    res.status(500).json({ error: 'Failed to fetch contacts' });
  }
};

exports.getParentMessages = async (req, res) => {
  try {
    const parentId = await getParentId(req);
    console.log(`Fetching messages for parent_id: ${parentId}`);

    // Get parent's user_id (Message table references user_id, not parent_id)
    const parent = await prisma.parent.findUnique({
      where: { parent_id: parentId },
      select: { user_id: true }
    });

    if (!parent) {
      return res.status(404).json({ error: 'Parent not found' });
    }

    console.log(`Parent's user_id: ${parent.user_id}`);

    const messages = await prisma.message.findMany({
      where: {
        OR: [
          { sender_id: parent.user_id },
          { receiver_id: parent.user_id }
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

    console.log(`Found ${messages.length} messages for parent ${parentId}`);
    res.json(messages);
  } catch (error) {
    logError('Error fetching messages:', error);
    res.status(500).json({ error: 'Failed to fetch messages' });
  }
};

exports.sendParentMessage = async (req, res) => {
  try {
    const parentId = await getParentId(req);
    const { receiver_id, content, attachment } = req.body;

    console.log(`Sending message from parent ${parentId} to user ${receiver_id}`);
    console.log(`Message content: ${content.substring(0, 50)}...`);

    // Get parent's user_id (Message table references user_id, not parent_id)
    const parent = await prisma.parent.findUnique({
      where: { parent_id: parentId },
      select: { user_id: true }
    });

    if (!parent) {
      return res.status(404).json({ error: 'Parent not found' });
    }

    console.log(`Parent's user_id: ${parent.user_id}`);

    const message = await prisma.message.create({
      data: {
        sender_id: parent.user_id, // Use user_id instead of parent_id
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
};

exports.markParentMessageRead = async (req, res) => {
  try {
    const parentId = await getParentId(req);
    const { messageId } = req.params;

    // Get parent's user_id (Message table references user_id, not parent_id)
    const parent = await prisma.parent.findUnique({
      where: { parent_id: parentId },
      select: { user_id: true }
    });

    if (!parent) {
      return res.status(404).json({ error: 'Parent not found' });
    }

    const message = await prisma.message.findUnique({
      where: { message_id: parseInt(messageId) }
    });

    if (!message || message.receiver_id !== parent.user_id) {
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
};

exports.getMessageHistory = async (req, res) => {
  try {
    const { thread_id, student_id } = req.query;
    const parentId = await getParentId(req);
    const parent = await prisma.parent.findUnique({
      where: { parent_id: parentId },
      include: { user: true }
    });
    const sender_id = parent.user_id;

    const whereClause = {
      OR: [
        { sender_id },
        { receiver_id: sender_id }
      ]
    };

    const messages = await prisma.message.findMany({
      where: whereClause,
      include: {
        sender: {
          select: {
            user_id: true,
            full_name: true,
            role: true
          }
        },
        receiver: {
          select: {
            user_id: true,
            full_name: true,
            role: true
          }
        }
      },
      orderBy: { timestamp: 'desc' }
    });

    // Group by thread (simplified grouping)
    const threads = {};
    messages.forEach(msg => {
      const otherUser = msg.sender_id === sender_id ? msg.receiver : msg.sender;
      const threadKey = `${Math.min(msg.sender_id, msg.receiver_id)}-${Math.max(msg.sender_id, msg.receiver_id)}`;
      
      if (!threads[threadKey]) {
        threads[threadKey] = {
          thread_id: threadKey,
          recipient_name: otherUser.full_name,
          recipient_role: otherUser.role,
          last_message: msg.content,
          unread_count: msg.receiver_id === sender_id && !msg.is_read ? 1 : 0,
          last_updated: msg.timestamp,
          messages: []
        };
      }
      
      threads[threadKey].messages.push({
        message_id: msg.message_id,
        sender_id: msg.sender_id,
        sender_name: msg.sender.full_name,
        content: msg.content,
        timestamp: msg.timestamp,
        is_read: msg.is_read
      });
    });

    res.json({ threads: Object.values(threads) });
  } catch (error) {
    logError('Error in getMessageHistory:', error);
    res.status(500).json({ error: 'Failed to fetch message history' });
  }
};

exports.getMessageThread = async (req, res) => {
  try {
    const { threadId } = req.params;
    const parentId = await getParentId(req);
    const parent = await prisma.parent.findUnique({
      where: { parent_id: parentId },
      include: { user: true }
    });
    const sender_id = parent.user_id;

    const [id1, id2] = threadId.split('-').map(Number);
    
    const messages = await prisma.message.findMany({
      where: {
        OR: [
          { AND: [{ sender_id: id1 }, { receiver_id: id2 }] },
          { AND: [{ sender_id: id2 }, { receiver_id: id1 }] }
        ]
      },
      include: {
        sender: {
          select: {
            user_id: true,
            full_name: true,
            role: true
          }
        },
        receiver: {
          select: {
            user_id: true,
            full_name: true,
            role: true
          }
        }
      },
      orderBy: { timestamp: 'asc' }
    });

    const participants = [
      { user_id: id1, name: messages[0]?.sender.full_name || 'Unknown', role: messages[0]?.sender.role || 'UNKNOWN' },
      { user_id: id2, name: messages[0]?.receiver.full_name || 'Unknown', role: messages[0]?.receiver.role || 'UNKNOWN' }
    ];

    res.json({
      thread_id: threadId,
      participants,
      messages: messages.map(m => ({
        message_id: m.message_id,
        sender_id: m.sender_id,
        sender_name: m.sender.full_name,
        content: m.content,
        timestamp: m.timestamp,
        is_read: m.is_read,
        attachment: m.attachment
      }))
    });
  } catch (error) {
    logError('Error in getMessageThread:', error);
    res.status(500).json({ error: 'Failed to fetch message thread' });
  }
};

exports.replyToMessage = async (req, res) => {
  try {
    const { messageId } = req.params;
    const { content, attachment_url } = req.body;
    const parentId = await getParentId(req);
    const parent = await prisma.parent.findUnique({
      where: { parent_id: parentId },
      include: { user: true }
    });
    const sender_id = parent.user_id;

    const originalMessage = await prisma.message.findUnique({
      where: { message_id: parseInt(messageId) }
    });

    if (!originalMessage) {
      return res.status(404).json({ error: 'Message not found' });
    }

    const receiver_id = originalMessage.sender_id === sender_id ? originalMessage.receiver_id : originalMessage.sender_id;

    const message = await prisma.message.create({
      data: {
        sender_id,
        receiver_id,
        content,
        attachment: attachment_url,
        parent_message_id: parseInt(messageId)
      }
    });
    await createMessageNotification(prisma, req.app.get('io'), {
      userId: receiver_id,
      content,
      messageId: message.message_id,
    });

    res.json({
      message_id: message.message_id,
      status: 'SENT',
      timestamp: message.timestamp
    });
  } catch (error) {
    logError('Error in replyToMessage:', error);
    res.status(500).json({ error: 'Failed to reply to message' });
  }
};

exports.markMessageAsRead = async (req, res) => {
  try {
    const { messageId } = req.params;
    const parentId = await getParentId(req);
    const parent = await prisma.parent.findUnique({
      where: { parent_id: parentId },
      include: { user: true }
    });
    const sender_id = parent.user_id;

    const message = await prisma.message.update({
      where: { message_id: parseInt(messageId) },
      data: { is_read: true }
    });

    res.json({
      message_id: message.message_id,
      is_read: message.is_read,
      read_at: new Date()
    });
  } catch (error) {
    logError('Error in markMessageAsRead:', error);
    res.status(500).json({ error: 'Failed to mark message as read' });
  }
};

exports.markAllMessagesAsRead = async (req, res) => {
  try {
    const parentId = await getParentId(req);
    const parent = await prisma.parent.findUnique({
      where: { parent_id: parentId },
      include: { user: true }
    });
    const sender_id = parent.user_id;

    const result = await prisma.message.updateMany({
      where: {
        receiver_id: sender_id,
        is_read: false
      },
      data: { is_read: true }
    });

    res.json({
      updated_count: result.count,
      timestamp: new Date()
    });
  } catch (error) {
    logError('Error in markAllMessagesAsRead:', error);
    res.status(500).json({ error: 'Failed to mark all messages as read' });
  }
};
