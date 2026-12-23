const prisma = require('../../config/prisma');
const { logError } = require('../../utils/safeLog');
const { getStudentId } = require('./shared');


/**
 * Get AI Books
 * GET /api/student/books
 */
async function getStudentBooks(req, res) {
  try {
    const studentId = await getStudentId(req);

    const student = await prisma.student.findUnique({
      where: { student_id: studentId },
      include: {
        current_class: true
      }
    });

    if (!student) {
      return res.status(404).json({ error: 'Student not found' });
    }

    // Get books for the student's grade level
    const books = await prisma.aIBook.findMany({
      where: {
        is_active: true
      },
      include: {
        subject: true
      },
      orderBy: {
        title: 'asc'
      }
    });

    res.json(books.map(book => ({
      book_id: book.book_id,
      title: book.title,
      subject_name: book.subject?.subject_name || 'General',
      author: book.author,
      description: book.description,
      cover_image_url: book.cover_image_url,
      grade_level: book.grade_level,
      content: book.content,
      external_url: book.content?.url || null,
      preview_url: book.content?.preview_url || null
    })));
  } catch (error) {
    logError('Error fetching student books:', error);
    res.status(500).json({ error: 'Failed to fetch books' });
  }
}


/**
 * Access Book
 * POST /api/student/books/:bookId/access
 */
async function accessBook(req, res) {
  try {
    const studentId = await getStudentId(req);
    const { bookId } = req.params;

    const book = await prisma.aIBook.findUnique({
      where: { book_id: parseInt(bookId) }
    });

    if (!book) {
      return res.status(404).json({ error: 'Book not found' });
    }

    // Create or update book progress
    await prisma.bookProgress.upsert({
      where: {
        book_id_student_id: {
          book_id: parseInt(bookId),
          student_id: studentId
        }
      },
      update: {
        last_read_at: new Date()
      },
      create: {
        book_id: parseInt(bookId),
        student_id: studentId,
        last_read_at: new Date()
      }
    });

    res.json({ success: true });
  } catch (error) {
    logError('Error accessing book:', error);
    res.status(500).json({ error: 'Failed to access book' });
  }
}


/**
 * Get Book Access Log
 * GET /api/student/books/access-log
 */
async function getBookAccessLog(req, res) {
  try {
    const studentId = await getStudentId(req);

    const accessLog = await prisma.bookProgress.findMany({
      where: {
        student_id: studentId
      },
      include: {
        book: {
          include: {
            subject: true
          }
        }
      },
      orderBy: {
        last_read_at: 'desc'
      },
      take: 50
    });

    res.json(accessLog.map(entry => ({
      access_id: entry.progress_id,
      book: {
        title: entry.book.title,
        subject_name: entry.book.subject?.subject_name || 'General'
      },
      accessed_at: entry.last_read_at,
      current_page: entry.current_page,
      completion_percentage: parseFloat(entry.completion_percentage)
    })));
  } catch (error) {
    logError('Error fetching book access log:', error);
    res.status(500).json({ error: 'Failed to fetch access log' });
  }
}


/**
 * AI Query Book
 * POST /api/student/books/:bookId/ai-query
 */
async function aiQueryBook(req, res) {
  try {
    const studentId = await getStudentId(req);
    const { bookId } = req.params;
    const { query } = req.body;
    if (!query || !query.trim()) return res.status(400).json({ error: 'Query is required' });

    const book = await prisma.aIBook.findUnique({
      where: { book_id: parseInt(bookId) },
      include: { subject: true }
    });
    if (!book) return res.status(404).json({ error: 'Book not found' });

    const subject = book.subject?.subject_name || 'General Studies';
    const bookTitle = book.title;

    const aiResponse = `In **${bookTitle}** (${subject}), regarding your question: *"${query}"*\n\nThis topic is an important part of the ${subject} curriculum. Here is a structured explanation:\n\n1. **Core Concept**: Break down the problem into manageable parts and apply the fundamental principles.\n2. **Key Principles**: Review the relevant rules and definitions from the text carefully.\n3. **Application**: Work through examples step by step to reinforce understanding.\n4. **Practice Tip**: Attempt similar exercises at the end of this chapter to test your comprehension.\n\nWould you like a worked example or clarification on a specific part?`;

    await prisma.bookProgress.upsert({
      where: { book_id_student_id: { book_id: parseInt(bookId), student_id: studentId } },
      update: { last_read_at: new Date() },
      create: { book_id: parseInt(bookId), student_id: studentId, last_read_at: new Date() }
    });

    res.json({ query, response: aiResponse, book_title: bookTitle, subject, timestamp: new Date() });
  } catch (error) {
    logError('Error processing AI book query:', error);
    res.status(500).json({ error: 'Failed to process AI query' });
  }
}

module.exports = {
  getStudentBooks,
  accessBook,
  getBookAccessLog,
  aiQueryBook,
};
