const express = require('express');
const path = require('path');
const db = require('./db');

const app = express();
const PORT = Number(process.env.PORT || 3000);

const LOAN_STATUSES = ['requested', 'borrowed', 'returned', 'overdue', 'cancelled'];
const ACTIVE_LOAN_STATUSES = ['requested', 'borrowed', 'overdue'];
const DAY_MS = 24 * 60 * 60 * 1000;
const MAX_COPIES = 1000;
const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const PHONE_PATTERN = /^[+\d ()-]+$/;
const COVER_PATTERN = /^(\/|https?:\/\/)\S+$/;

// ---------------------------------------------------------------------------
// Middleware
// ---------------------------------------------------------------------------

// Simple request logger: prints the HTTP method and URL of every request.
app.use((req, res, next) => {
  console.log(req.method, req.originalUrl);
  next();
});

// Allows Express to read JSON request bodies.
app.use(express.json({ limit: '100kb' }));

// Wraps async route handlers so rejected promises reach the error middleware.
const route = (handler) => (req, res, next) =>
  Promise.resolve(handler(req, res, next)).catch(next);

const badRequest = (res, message) => res.status(400).json({ error: message });
const notFound = (res, message) => res.status(404).json({ error: message });
const text = (value) => String(value ?? '').trim();

// ---------------------------------------------------------------------------
// SQL queries and validation helpers
// ---------------------------------------------------------------------------

// Available copies = total copies minus active loans (requested, borrowed or overdue).
const BOOK_SELECT = `SELECT b.*,
  CAST(GREATEST(0, b.copies - (
    SELECT COUNT(*) FROM loans l
    WHERE l.book_id = b.id AND l.status IN ('requested', 'borrowed', 'overdue')
  )) AS UNSIGNED) AS available
  FROM books b`;

// display_status turns a borrowed loan whose due date has passed into "overdue".
const LOAN_SELECT = `SELECT l.*, b.title, m.name, m.email, m.student_id, m.faculty, m.phone,
  GREATEST(0, DATEDIFF(CURDATE(), l.due_date)) AS days_late,
  CASE
    WHEN l.status IN ('borrowed', 'overdue') AND l.due_date < CURDATE() THEN 'overdue'
    ELSE l.status
  END AS display_status
  FROM loans l
  JOIN books b ON b.id = l.book_id
  JOIN members m ON m.id = l.member_id`;

function bookFromBody(body = {}) {
  const copiesText =
    body.copies === undefined || body.copies === null ? '' : String(body.copies).trim();
  return {
    title: text(body.title),
    author: text(body.author),
    category: text(body.category),
    copies: copiesText === '' ? NaN : Number(copiesText),
    cover_url: text(body.cover_url)
  };
}

function validateBook(book) {
  if (!book.title) return 'Title is required.';
  if (book.title.length > 200) return 'Title must be 200 characters or fewer.';
  if (!book.author) return 'Author is required.';
  if (book.author.length > 160) return 'Author must be 160 characters or fewer.';
  if (!book.category) return 'Category is required.';
  if (book.category.length > 80) return 'Category must be 80 characters or fewer.';
  if (!Number.isInteger(book.copies) || book.copies < 0 || book.copies > MAX_COPIES) {
    return `Copies must be a whole number between 0 and ${MAX_COPIES}.`;
  }
  if (!book.cover_url) return 'Cover URL is required.';
  if (book.cover_url.length > 255 || !COVER_PATTERN.test(book.cover_url)) {
    return 'Cover URL must start with / or http(s):// and contain no spaces.';
  }
  return '';
}

function bookParams(book) {
  return [book.title, book.author, book.category, book.copies, book.cover_url];
}

function memberFromBody(body = {}) {
  return {
    name: text(body.name),
    email: text(body.email),
    student_id: text(body.student_id),
    faculty: text(body.faculty),
    phone: text(body.phone)
  };
}

function validateMember(member) {
  if (!member.name) return 'Name is required.';
  if (member.name.length > 150) return 'Name must be 150 characters or fewer.';
  if (!member.email) return 'Email is required.';
  if (member.email.length > 190 || !EMAIL_PATTERN.test(member.email)) {
    return 'Enter a valid email address.';
  }
  if (!member.student_id) return 'Student ID is required.';
  if (!/^\d+$/.test(member.student_id)) return 'Student ID must contain digits only.';
  if (member.student_id.length > 30) return 'Student ID must be 30 digits or fewer.';
  if (!member.faculty) return 'Faculty is required.';
  if (member.faculty.length > 120) return 'Faculty must be 120 characters or fewer.';
  if (member.phone) {
    const digits = member.phone.replace(/\D/g, '');
    if (
      member.phone.length > 30 ||
      !PHONE_PATTERN.test(member.phone) ||
      digits.length < 7 ||
      digits.length > 15
    ) {
      return 'Enter a valid phone number (7 to 15 digits).';
    }
  }
  return '';
}

function memberParams(member) {
  return [member.name, member.email, member.student_id, member.faculty, member.phone || null];
}

// Date-only helpers. UTC is used so daylight-saving changes cannot shift a day.
function todayUtc() {
  const now = new Date();
  return Date.UTC(now.getFullYear(), now.getMonth(), now.getDate());
}

function parseDateOnly(value) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return null;
  const [year, month, day] = value.split('-').map(Number);
  const date = new Date(Date.UTC(year, month - 1, day));
  if (
    date.getUTCFullYear() !== year ||
    date.getUTCMonth() !== month - 1 ||
    date.getUTCDate() !== day
  ) {
    return null;
  }
  return date.getTime();
}

function isoDate(ms) {
  return new Date(ms).toISOString().slice(0, 10);
}

// ---------------------------------------------------------------------------
// Books: full CRUD
// ---------------------------------------------------------------------------

app.get(
  '/books',
  route(async (req, res) => {
    const [rows] = await db.query(BOOK_SELECT + ' ORDER BY b.id DESC');
    res.json(rows);
  })
);

app.get(
  '/books/:id',
  route(async (req, res) => {
    const [rows] = await db.query(BOOK_SELECT + ' WHERE b.id = ?', [req.params.id]);
    if (!rows.length) return notFound(res, 'Book not found');
    res.json(rows[0]);
  })
);

app.post(
  '/books',
  route(async (req, res) => {
    const book = bookFromBody(req.body);
    const error = validateBook(book);
    if (error) return badRequest(res, error);
    const [result] = await db.execute(
      'INSERT INTO books (title, author, category, copies, cover_url) VALUES (?, ?, ?, ?, ?)',
      bookParams(book)
    );
    const [[created]] = await db.query(BOOK_SELECT + ' WHERE b.id = ?', [result.insertId]);
    res.status(201).json(created);
  })
);

app.put(
  '/books/:id',
  route(async (req, res) => {
    const book = bookFromBody(req.body);
    const error = validateBook(book);
    if (error) return badRequest(res, error);
    const [result] = await db.execute(
      'UPDATE books SET title = ?, author = ?, category = ?, copies = ?, cover_url = ? WHERE id = ?',
      [...bookParams(book), req.params.id]
    );
    if (!result.affectedRows) return notFound(res, 'Book not found');
    const [[updated]] = await db.query(BOOK_SELECT + ' WHERE b.id = ?', [req.params.id]);
    res.json(updated);
  })
);

app.delete(
  '/books/:id',
  route(async (req, res) => {
    const [result] = await db.execute('DELETE FROM books WHERE id = ?', [req.params.id]);
    if (!result.affectedRows) return notFound(res, 'Book not found');
    res.json({ ok: true });
  })
);

// ---------------------------------------------------------------------------
// Members: full CRUD
// ---------------------------------------------------------------------------

app.get(
  '/members',
  route(async (req, res) => {
    const [rows] = await db.query('SELECT * FROM members ORDER BY id DESC');
    res.json(rows);
  })
);

app.get(
  '/members/:id',
  route(async (req, res) => {
    const [rows] = await db.query('SELECT * FROM members WHERE id = ?', [req.params.id]);
    if (!rows.length) return notFound(res, 'Member not found');
    res.json(rows[0]);
  })
);

app.post(
  '/members',
  route(async (req, res) => {
    const member = memberFromBody(req.body);
    const error = validateMember(member);
    if (error) return badRequest(res, error);
    const [result] = await db.execute(
      'INSERT INTO members (name, email, student_id, faculty, phone) VALUES (?, ?, ?, ?, ?)',
      memberParams(member)
    );
    const [[created]] = await db.query('SELECT * FROM members WHERE id = ?', [result.insertId]);
    res.status(201).json(created);
  })
);

app.put(
  '/members/:id',
  route(async (req, res) => {
    const member = memberFromBody(req.body);
    const error = validateMember(member);
    if (error) return badRequest(res, error);
    const [result] = await db.execute(
      'UPDATE members SET name = ?, email = ?, student_id = ?, faculty = ?, phone = ? WHERE id = ?',
      [...memberParams(member), req.params.id]
    );
    if (!result.affectedRows) return notFound(res, 'Member not found');
    const [[updated]] = await db.query('SELECT * FROM members WHERE id = ?', [req.params.id]);
    res.json(updated);
  })
);

app.delete(
  '/members/:id',
  route(async (req, res) => {
    const [result] = await db.execute('DELETE FROM members WHERE id = ?', [req.params.id]);
    if (!result.affectedRows) return notFound(res, 'Member not found');
    res.json({ ok: true });
  })
);

// ---------------------------------------------------------------------------
// Loans
// ---------------------------------------------------------------------------

// Extra endpoint: overdue loans (specific route must come before /loans/:id).
app.get(
  '/loans/overdue',
  route(async (req, res) => {
    const [rows] = await db.query(
      LOAN_SELECT +
        " WHERE l.status IN ('borrowed', 'overdue') AND l.due_date < CURDATE() ORDER BY l.due_date"
    );
    res.json(rows);
  })
);

app.get(
  '/loans',
  route(async (req, res) => {
    const where = [];
    const args = [];

    if (req.query.search) {
      where.push('(m.email LIKE ? OR m.name LIKE ? OR m.student_id LIKE ? OR m.phone LIKE ?)');
      const term = '%' + text(req.query.search) + '%';
      args.push(term, term, term, term);
    }

    if (req.query.status) {
      const status = text(req.query.status);
      if (!LOAN_STATUSES.includes(status)) return badRequest(res, 'Invalid status filter');
      // Filter by the displayed status, so a past-due borrowed loan only counts as overdue.
      where.push(
        `(CASE
          WHEN l.status IN ('borrowed', 'overdue') AND l.due_date < CURDATE() THEN 'overdue'
          ELSE l.status
        END) = ?`
      );
      args.push(status);
    }

    const [rows] = await db.query(
      LOAN_SELECT +
        (where.length ? ' WHERE ' + where.join(' AND ') : '') +
        ' ORDER BY l.id DESC',
      args
    );
    res.json(rows);
  })
);

app.get(
  '/loans/:id',
  route(async (req, res) => {
    const [rows] = await db.query(LOAN_SELECT + ' WHERE l.id = ?', [req.params.id]);
    if (!rows.length) return notFound(res, 'Loan not found');
    res.json(rows[0]);
  })
);

// Creates a borrowing request. If the student is new, a member row is created too.
app.post(
  '/loans',
  route(async (req, res) => {
    const body = req.body || {};
    const member = memberFromBody(body);
    const memberError = validateMember(member);
    if (memberError) return badRequest(res, memberError);

    const pickup = parseDateOnly(text(body.loan_date));
    const today = todayUtc();
    if (pickup === null || pickup < today || pickup > today + 7 * DAY_MS) {
      return badRequest(res, 'Pick-up date must be today or within the next 7 days.');
    }

    const bookId = Number(body.book_id);
    if (!Number.isInteger(bookId) || bookId <= 0) {
      return badRequest(res, 'Please choose a book.');
    }

    const dueDate = isoDate(pickup + 14 * DAY_MS);
    const connection = await db.getConnection();

    try {
      await connection.beginTransaction();

      // Lock the book row so two requests cannot take the last copy at the same time.
      const [books] = await connection.query(
        'SELECT id, copies FROM books WHERE id = ? FOR UPDATE',
        [bookId]
      );
      if (!books.length) {
        await connection.rollback();
        return notFound(res, 'Book not found');
      }

      const [countRows] = await connection.query(
        `SELECT COUNT(*) AS active FROM loans
         WHERE book_id = ? AND status IN ('requested', 'borrowed', 'overdue')`,
        [bookId]
      );
      if (Number(countRows[0].active) >= books[0].copies) {
        await connection.rollback();
        return badRequest(res, 'No copies of this book are available right now.');
      }

      const [matches] = await connection.query(
        'SELECT id, email, student_id FROM members WHERE student_id = ? OR email = ? FOR UPDATE',
        [member.student_id, member.email]
      );
      const byStudent = matches.find((row) => row.student_id === member.student_id);
      const byEmail = matches.find(
        (row) => row.email.toLowerCase() === member.email.toLowerCase()
      );

      if (byStudent && byStudent.email.toLowerCase() !== member.email.toLowerCase()) {
        await connection.rollback();
        return badRequest(res, 'This student ID is already registered with a different email.');
      }
      if (!byStudent && byEmail) {
        await connection.rollback();
        return badRequest(res, 'This email is already registered with a different student ID.');
      }

      let memberId;
      if (byStudent) {
        memberId = byStudent.id;
        if (member.phone) {
          await connection.execute('UPDATE members SET phone = ? WHERE id = ?', [
            member.phone,
            memberId
          ]);
        }
      } else {
        const [inserted] = await connection.execute(
          'INSERT INTO members (name, email, student_id, faculty, phone) VALUES (?, ?, ?, ?, ?)',
          memberParams(member)
        );
        memberId = inserted.insertId;
      }

      const [loan] = await connection.execute(
        `INSERT INTO loans (book_id, member_id, loan_date, due_date, status)
         VALUES (?, ?, ?, ?, 'requested')`,
        [bookId, memberId, isoDate(pickup), dueDate]
      );

      await connection.commit();
      res.status(201).json({ id: loan.insertId, status: 'requested' });
    } catch (error) {
      await connection.rollback();
      throw error;
    } finally {
      connection.release();
    }
  })
);

app.patch(
  '/loans/:id/status',
  route(async (req, res) => {
    const nextStatus = text((req.body || {}).status);
    if (!LOAN_STATUSES.includes(nextStatus)) {
      return badRequest(
        res,
        'Invalid status. Use requested, borrowed, returned, overdue or cancelled.'
      );
    }

    const connection = await db.getConnection();
    try {
      const [initial] = await connection.query('SELECT book_id FROM loans WHERE id = ?', [
        req.params.id
      ]);
      if (!initial.length) return notFound(res, 'Loan not found');

      await connection.beginTransaction();
      const [books] = await connection.query(
        'SELECT copies FROM books WHERE id = ? FOR UPDATE',
        [initial[0].book_id]
      );
      const [loans] = await connection.query('SELECT status FROM loans WHERE id = ? FOR UPDATE', [
        req.params.id
      ]);
      if (!books.length || !loans.length) {
        await connection.rollback();
        return notFound(res, 'Loan not found');
      }

      const oldStatus = loans[0].status;
      if (nextStatus === 'cancelled' && oldStatus !== 'requested' && oldStatus !== 'cancelled') {
        await connection.rollback();
        return badRequest(res, 'Only requested loans can be cancelled.');
      }

      const wasActive = ACTIVE_LOAN_STATUSES.includes(oldStatus);
      const willBeActive = ACTIVE_LOAN_STATUSES.includes(nextStatus);
      if (willBeActive && !wasActive) {
        const [countRows] = await connection.query(
          `SELECT COUNT(*) AS active FROM loans
           WHERE book_id = ? AND status IN ('requested', 'borrowed', 'overdue')`,
          [initial[0].book_id]
        );
        if (Number(countRows[0].active) >= books[0].copies) {
          await connection.rollback();
          return badRequest(res, 'No copies are available to reactivate this loan.');
        }
      }

      await connection.execute('UPDATE loans SET status = ? WHERE id = ?', [
        nextStatus,
        req.params.id
      ]);
      await connection.commit();
      res.json({ ok: true, status: nextStatus });
    } catch (error) {
      await connection.rollback();
      throw error;
    } finally {
      connection.release();
    }
  })
);

app.delete(
  '/loans/:id',
  route(async (req, res) => {
    const [result] = await db.execute('DELETE FROM loans WHERE id = ?', [req.params.id]);
    if (!result.affectedRows) return notFound(res, 'Loan not found');
    res.json({ ok: true });
  })
);

// ---------------------------------------------------------------------------
// Messages
// ---------------------------------------------------------------------------

app.get(
  '/messages',
  route(async (req, res) => {
    const [rows] = await db.query('SELECT * FROM messages ORDER BY id DESC');
    res.json(rows);
  })
);

app.post(
  '/messages',
  route(async (req, res) => {
    const body = req.body || {};
    const name = text(body.name);
    const email = text(body.email);
    const message = text(body.message);

    if (!name) return badRequest(res, 'Name is required.');
    if (name.length > 150) return badRequest(res, 'Name must be 150 characters or fewer.');
    if (!email || email.length > 190 || !EMAIL_PATTERN.test(email)) {
      return badRequest(res, 'Enter a valid email address.');
    }
    if (!message) return badRequest(res, 'Message is required.');
    if (message.length > 5000) return badRequest(res, 'Message must be 5000 characters or fewer.');

    const [result] = await db.execute(
      'INSERT INTO messages (name, email, message) VALUES (?, ?, ?)',
      [name, email, message]
    );
    res.status(201).json({ id: result.insertId });
  })
);

app.patch(
  '/messages/:id',
  route(async (req, res) => {
    const isRead = (req.body || {}).is_read ? 1 : 0;
    const [result] = await db.execute('UPDATE messages SET is_read = ? WHERE id = ?', [
      isRead,
      req.params.id
    ]);
    if (!result.affectedRows) return notFound(res, 'Message not found');
    res.json({ ok: true, is_read: Boolean(isRead) });
  })
);

app.delete(
  '/messages/:id',
  route(async (req, res) => {
    const [result] = await db.execute('DELETE FROM messages WHERE id = ?', [req.params.id]);
    if (!result.affectedRows) return notFound(res, 'Message not found');
    res.json({ ok: true });
  })
);

// ---------------------------------------------------------------------------
// Dashboard statistics
// ---------------------------------------------------------------------------

app.get(
  '/stats',
  route(async (req, res) => {
    const [[row]] = await db.query(`SELECT
      (SELECT COUNT(*) FROM books) AS books,
      (SELECT COALESCE(SUM(status IN ('borrowed', 'overdue')), 0) FROM loans) AS borrowed,
      (SELECT COALESCE(SUM(
        status IN ('borrowed', 'overdue') AND due_date < CURDATE()
      ), 0) FROM loans) AS overdue,
      (SELECT COUNT(*) FROM members) AS members`);
    res.json({
      books: Number(row.books),
      borrowed: Number(row.borrowed),
      overdue: Number(row.overdue),
      members: Number(row.members)
    });
  })
);

// ---------------------------------------------------------------------------
// Static front end, 404 handler and error handler
// ---------------------------------------------------------------------------

app.use(express.static(path.join(__dirname, '../frontend')));

app.use((req, res) => notFound(res, 'Route not found'));

app.use((err, req, res, next) => {
  if (err.type === 'entity.parse.failed') return badRequest(res, 'Invalid JSON body');
  if (err.type === 'entity.too.large') return badRequest(res, 'Request body is too large');
  if (err.code === 'ER_ROW_IS_REFERENCED_2') {
    return badRequest(
      res,
      'This member still has loans. Delete those loans before deleting the member.'
    );
  }
  if (err.code === 'ER_NO_REFERENCED_ROW_2') return badRequest(res, 'Related record not found');
  if (err.code === 'ER_DUP_ENTRY') {
    return badRequest(res, 'Email or student ID already exists');
  }
  if (err.code === 'ER_DATA_TOO_LONG') return badRequest(res, 'One of the values is too long');
  console.error(err.message);
  res.status(500).json({ error: 'Could not complete the request. Check the database connection.' });
});

app.listen(PORT, () => {
  console.log('University Library: http://localhost:' + PORT);
});
