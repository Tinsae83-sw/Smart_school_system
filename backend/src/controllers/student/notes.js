const prisma = require('../../config/prisma');
const { logError } = require('../../utils/safeLog');
const { getStudentId } = require('./shared');


/**
 * Get Student Notes
 * GET /api/student/notes
 */
async function getStudentNotes(req, res) {
  try {
    const studentId = await getStudentId(req);

    const notes = await prisma.studentNote.findMany({
      where: {
        student_id: studentId
      },
      orderBy: {
        updated_at: 'desc'
      }
    });

    res.json(notes.map(note => ({
      note_id: note.note_id,
      title: note.title,
      content: note.content,
      subject: note.subject,
      tags: note.tags,
      created_at: note.created_at,
      updated_at: note.updated_at
    })));
  } catch (error) {
    logError('Error fetching student notes:', error);
    res.status(500).json({ error: 'Failed to fetch notes' });
  }
}


/**
 * Create Student Note
 * POST /api/student/notes
 */
async function createStudentNote(req, res) {
  try {
    const studentId = await getStudentId(req);
    const { title, content, subject, tags } = req.body;

    const note = await prisma.studentNote.create({
      data: {
        student_id: studentId,
        title,
        content,
        subject: subject || null,
        tags: tags || []
      }
    });

    res.status(201).json({
      note_id: note.note_id,
      title: note.title,
      content: note.content,
      subject: note.subject,
      tags: note.tags,
      created_at: note.created_at,
      updated_at: note.updated_at
    });
  } catch (error) {
    logError('Error creating student note:', error);
    res.status(500).json({ error: 'Failed to create note' });
  }
}


/**
 * Update Student Note
 * PUT /api/student/notes/:noteId
 */
async function updateStudentNote(req, res) {
  try {
    const studentId = await getStudentId(req);
    const { noteId } = req.params;
    const { title, content, subject, tags } = req.body;

    const note = await prisma.studentNote.findFirst({
      where: {
        note_id: parseInt(noteId),
        student_id: studentId
      }
    });

    if (!note) {
      return res.status(404).json({ error: 'Note not found' });
    }

    const updatedNote = await prisma.studentNote.update({
      where: { note_id: parseInt(noteId) },
      data: {
        title,
        content,
        subject: subject || null,
        tags: tags || []
      }
    });

    res.json({
      note_id: updatedNote.note_id,
      title: updatedNote.title,
      content: updatedNote.content,
      subject: updatedNote.subject,
      tags: updatedNote.tags,
      created_at: updatedNote.created_at,
      updated_at: updatedNote.updated_at
    });
  } catch (error) {
    logError('Error updating student note:', error);
    res.status(500).json({ error: 'Failed to update note' });
  }
}


/**
 * Delete Student Note
 * DELETE /api/student/notes/:noteId
 */
async function deleteStudentNote(req, res) {
  try {
    const studentId = await getStudentId(req);
    const { noteId } = req.params;

    const note = await prisma.studentNote.findFirst({
      where: {
        note_id: parseInt(noteId),
        student_id: studentId
      }
    });

    if (!note) {
      return res.status(404).json({ error: 'Note not found' });
    }

    await prisma.studentNote.delete({
      where: { note_id: parseInt(noteId) }
    });

    res.json({ success: true });
  } catch (error) {
    logError('Error deleting student note:', error);
    res.status(500).json({ error: 'Failed to delete note' });
  }
}

module.exports = {
  getStudentNotes,
  createStudentNote,
  updateStudentNote,
  deleteStudentNote,
};
