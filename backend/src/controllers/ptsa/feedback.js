const { prisma, logError, normalizeFeedbackStatus, resolvePtsaUserId } = require('./shared');
const { emitNewNotifications } = require('../../utils/notificationEvents');


async function getFeedbackItems(req, res) {
  try {
    const userId = await resolvePtsaUserId(req);
    if (!userId) {
      return res.status(404).json({ error: 'PTSA representative not found' });
    }

    const feedback = await prisma.pTSAFeedback.findMany({
      where: { submitted_by: userId },
      include: {
        responded_by_user: { select: { full_name: true, role: true } }
      },
      orderBy: { submitted_at: 'desc' },
      take: 30
    });

    const result = feedback.map(f => ({
      feedback_id: f.feedback_id,
      recipient: f.responded_by_user?.role ? f.responded_by_user.role.toLowerCase() : 'principal',
      recipient_role: f.responded_by_user?.full_name || 'School Leadership',
      subject: f.subject,
      message: f.feedback,
      category: f.category || 'General',
      status: normalizeFeedbackStatus(f.status),
      submitted_date: f.submitted_at,
      response: f.response
    }));

    res.json(result);
  } catch (error) {
    logError('Error fetching feedback items:', error);
    res.status(500).json({ error: 'Failed to fetch feedback items' });
  }
}


/**
 * Submit Feedback
 * POST /api/ptsa/feedback-items
 */
async function submitFeedbackItem(req, res) {
  try {
    const recipient = typeof req.body?.recipient === 'string' ? req.body.recipient : 'principal';
    const subject = typeof req.body?.subject === 'string' ? req.body.subject.trim() : '';
    const message = typeof req.body?.message === 'string' ? req.body.message.trim() : '';
    const category = typeof req.body?.category === 'string' ? req.body.category.trim() : 'General';

    if (!subject || !message) {
      return res.status(400).json({ error: 'Subject and message are required' });
    }

    const userId = await resolvePtsaUserId(req);
    if (!userId) {
      return res.status(404).json({ error: 'PTSA representative not found' });
    }

    const created = await prisma.pTSAFeedback.create({
      data: {
        submitted_by: userId,
        category: category || 'General',
        subject,
        feedback: message,
        status: 'PENDING'
      }
    });

    try {
      const targetRole = recipient === 'vp_academic'
        ? 'VP_ACADEMIC'
        : recipient === 'vp_admin'
        ? 'VP_ADMINISTRATION'
        : 'PRINCIPAL';
      const recipients = await prisma.user.findMany({
        where: { role: targetRole, is_active: true },
        select: { user_id: true }
      });
      if (recipients.length > 0) {
        await prisma.notification.createMany({
          data: recipients.map(r => ({
            user_id: r.user_id,
            type: 'SYSTEM',
            title: `PTSA Feedback: ${subject}`.slice(0, 200),
            content: message.slice(0, 500),
            metadata: { kind: 'PTSA_FEEDBACK' },
            link_url: targetRole === 'PRINCIPAL' ? '/principal/governance' : '/ptsa-representative',
          }))
        });
        emitNewNotifications(req.app.get('io'), recipients.map(r => r.user_id));
      }
    } catch (notifyErr) {
      logError('Non-fatal error notifying feedback recipient:', notifyErr);
    }

    res.status(201).json({ success: true, message: 'Feedback submitted successfully', feedback_id: created.feedback_id });
  } catch (error) {
    logError('Error submitting feedback:', error);
    res.status(500).json({ error: 'Failed to submit feedback' });
  }
}


/**
 * Update Feedback Item
 * PUT /api/ptsa/feedback-items/:id
 */
async function updateFeedbackItem(req, res) {
  try {
    const feedbackId = parseInt(req.params.id, 10);
    if (Number.isNaN(feedbackId)) {
      return res.status(400).json({ error: 'Invalid feedback ID' });
    }

    const subject = typeof req.body?.subject === 'string' ? req.body.subject.trim() : '';
    const message = typeof req.body?.message === 'string' ? req.body.message.trim() : '';
    const category = typeof req.body?.category === 'string' ? req.body.category.trim() : '';

    if (!subject || !message) {
      return res.status(400).json({ error: 'Subject and message are required' });
    }

    const feedback = await prisma.pTSAFeedback.findUnique({
      where: { feedback_id: feedbackId }
    });

    if (!feedback) {
      return res.status(404).json({ error: 'Feedback not found' });
    }

    if (feedback.submitted_by !== req.user.user_id) {
      return res.status(403).json({ error: 'You can only edit your own feedback' });
    }

    const updated = await prisma.pTSAFeedback.update({
      where: { feedback_id: feedbackId },
      data: {
        subject,
        feedback: message,
        category: category || feedback.category
      }
    });

    res.json({
      feedback_id: updated.feedback_id,
      subject: updated.subject,
      message: updated.feedback,
      category: updated.category,
      status: normalizeFeedbackStatus(updated.status),
      submitted_date: updated.submitted_at
    });
  } catch (error) {
    logError('Error updating feedback:', error);
    res.status(500).json({ error: 'Failed to update feedback' });
  }
}


/**
 * Delete Feedback Item
 * DELETE /api/ptsa/feedback-items/:id
 */
async function deleteFeedbackItem(req, res) {
  try {
    const feedbackId = parseInt(req.params.id, 10);
    if (Number.isNaN(feedbackId)) {
      return res.status(400).json({ error: 'Invalid feedback ID' });
    }

    const feedback = await prisma.pTSAFeedback.findUnique({
      where: { feedback_id: feedbackId }
    });

    if (!feedback) {
      return res.status(404).json({ error: 'Feedback not found' });
    }

    if (feedback.submitted_by !== req.user.user_id) {
      return res.status(403).json({ error: 'You can only delete your own feedback' });
    }

    await prisma.pTSAFeedback.delete({ where: { feedback_id: feedbackId } });

    res.json({ success: true, message: 'Feedback deleted successfully' });
  } catch (error) {
    logError('Error deleting feedback:', error);
    res.status(500).json({ error: 'Failed to delete feedback' });
  }
}

module.exports = {
  getFeedbackItems,
  submitFeedbackItem,
  updateFeedbackItem,
  deleteFeedbackItem,
};
