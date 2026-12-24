const prisma = require('../../config/prisma');
const { logError } = require('../../utils/safeLog');
const { getStudentId } = require('./shared');
const { chatCompletion } = require('../../utils/aiClient');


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

    // Get books for the student's grade level (fall back to all active books)
    const books = await prisma.aIBook.findMany({
      where: {
        is_active: true,
        ...(student.grade_level ? { grade_level: student.grade_level } : {})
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

    // Gather real book context: chapters, description, and existing quizzes
    const content = book.content && typeof book.content === 'object' ? book.content : {};
    const chapters = Array.isArray(content.chapters) ? content.chapters : [];
    const quizzes = await prisma.bookQuiz.findMany({
      where: { book_id: parseInt(bookId) },
      select: { title: true, questions: true, passing_score: true }
    }).catch(() => []);

    const chapterList = chapters
      .map((c, i) => `${i + 1}. ${c.title || c.name || 'Chapter'}${c.pages ? ` (${c.pages} pages)` : ''}`)
      .join('\n');

    const contextLines = [
      `Title: ${bookTitle}`,
      `Subject: ${subject}`,
      `Grade level: ${book.grade_level}`,
      book.author ? `Author: ${book.author}` : null,
      book.description ? `Description: ${book.description}` : null,
      chapterList ? `Chapters:\n${chapterList}` : null,
      quizzes.length
        ? `Available quizzes in this book: ${quizzes.map(q => q.title).join(', ')}`
        : null
    ].filter(Boolean).join('\n');

    // Try a real LLM first (requires AI_API_KEY); otherwise fall back to a
    // response grounded in the actual book data below.
    const aiText = await chatCompletion([
      {
        role: 'system',
        content: `You are a helpful AI study companion for ${subject}. Answer the student's question about the book using ONLY the provided book context. Be accurate, clear, and educational. Use Amharic if the question is in Amharic; otherwise answer in English. Keep answers well-structured with headings and bullet points where helpful.`
      },
      {
        role: 'user',
        content: `Book context:\n${contextLines}\n\nStudent question: ${query}`
      }
    ]);

    const aiResponse = aiText || buildLocalBookResponse({ bookTitle, subject, query, chapters, quizzes, description: book.description });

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

/**
 * Offline fallback: build a study response grounded in the book's real
 * chapters, description and quizzes (used when no AI provider is configured).
 */
function buildLocalBookResponse({ bookTitle, subject, query, chapters, quizzes, description }) {
  const q = (query || '').toLowerCase();
  const wantsQuiz = /(quiz|test|practice|question|exam)/.test(q);
  const wantsSummary = /(summary|summar|overview|chapter|contents|syllabus)/.test(q);

  const parts = [`Regarding **${bookTitle}** (${subject}): *"${query}"*\n`];

  if (description) {
    parts.push(`**About this book:** ${description}\n`);
  }

  if (chapters.length) {
    parts.push('**Chapters in this book:**');
    chapters.forEach((c, i) => {
      parts.push(`${i + 1}. ${c.title || c.name || 'Chapter'}${c.pages ? ` — ${c.pages} pages` : ''}`);
    });
    parts.push('');
  }

  if (wantsQuiz && quizzes.length) {
    const quiz = quizzes[0];
    const questions = Array.isArray(quiz.questions) ? quiz.questions : [];
    parts.push(`**Practice questions from "${quiz.title}"** (passing score: ${quiz.passing_score}%)\n`);
    questions.slice(0, 5).forEach((item, i) => {
      const opts = Array.isArray(item.options) ? item.options : [];
      const correctIdx = typeof item.correct === 'number' ? item.correct : item.correct_index;
      parts.push(`${i + 1}. ${item.question || item.q || ''}`);
      opts.forEach((opt, j) => {
        parts.push(`   ${String.fromCharCode(65 + j)}) ${opt}${j === correctIdx ? ' ✓' : ''}`);
      });
      parts.push('');
    });
  } else if (wantsQuiz) {
    parts.push('No quizzes are available for this book yet. Try asking for a chapter summary or a specific topic explanation.\n');
  }

  if (wantsSummary || (!wantsQuiz && chapters.length)) {
    parts.push(`**Study tip:** Work through each chapter in order, take notes on key definitions, and use the "Save to My Notes" button to keep useful explanations for revision.`);
  } else {
    parts.push('For a deeper explanation, try asking about a specific chapter (e.g. "Summarize the Quadratic Equations chapter") or request practice quiz questions.');
  }

  return parts.join('\n');
}

module.exports = {
  getStudentBooks,
  accessBook,
  getBookAccessLog,
  aiQueryBook,
};
