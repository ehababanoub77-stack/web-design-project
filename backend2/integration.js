// Run with the project server and MySQL already started.
const assert = require('node:assert/strict');
require('dotenv').config({ quiet: true });
const base = 'http://localhost:' + (process.env.PORT || 3000);
const created = { book: null, member: null, loan: null, message: null };
let checks = 0;

async function request(path, method = 'GET', body, expected = 200) {
  const response = await fetch(base + path, {
    method,
    headers: body === undefined ? {} : { 'Content-Type': 'application/json' },
    body: body === undefined ? undefined : JSON.stringify(body)
  });
  const result = await response.json();
  assert.equal(
    response.status,
    expected,
    method + ' ' + path + ': ' + JSON.stringify(result)
  );
  checks++;
  return result;
}
function today() {
  const date = new Date();
  return [
    date.getFullYear(),
    String(date.getMonth() + 1).padStart(2, '0'),
    String(date.getDate()).padStart(2, '0')
  ].join('-');
}
async function main() {
  const run = String(Date.now());
  const book = {
    title: 'Integration test ' + run,
    author: 'Test author',
    category: 'Study',
    copies: 2,
    cover_url: '/images/default-cover.svg'
  };
  const member = {
    name: 'Test student',
    email: 'test' + run + '@example.edu',
    student_id: run,
    faculty: 'Science'
  };
  try {
    await request('/books');
    created.book = (await request('/books', 'POST', book, 201)).id;
    await request('/books/' + created.book);
    await request('/books/' + created.book, 'PUT', {
      ...book,
      title: book.title + ' updated'
    });
    await request('/members');
    created.member = (await request('/members', 'POST', member, 201)).id;
    await request('/members/' + created.member);
    await request('/members/' + created.member, 'PUT', { ...member, faculty: 'Arts' });
    created.loan = (
      await request(
        '/loans',
        'POST',
        {
          ...member,
          faculty: 'Arts',
          book_id: created.book,
          loan_date: today()
        },
        201
      )
    ).id;
    const loans = await request('/loans?search=' + encodeURIComponent(member.email));
    assert.ok(loans.some((loan) => loan.id === created.loan));
    await request('/loans/' + created.loan);
    await request('/loans/' + created.loan + '/status', 'PATCH', { status: 'borrowed' });
    await request('/loans?status=borrowed');
    await request('/loans/' + created.loan + '/status', 'PATCH', { status: 'returned' });
    await request('/loans/overdue');
    await request('/stats');
    created.message = (
      await request(
        '/messages',
        'POST',
        {
          name: member.name,
          email: member.email,
          message: 'Integration test'
        },
        201
      )
    ).id;
    await request('/messages');
    await request('/messages/' + created.message, 'PATCH', { is_read: true });
    await request('/loans', 'POST', {}, 400);
    await request('/route-not-found', 'GET', undefined, 404);
  } finally {
    for (const [key, path] of [
      ['loan', '/loans/'],
      ['message', '/messages/'],
      ['book', '/books/'],
      ['member', '/members/']
    ]) {
      if (created[key]) await request(path + created[key], 'DELETE');
    }
  }
  console.log(
    'PASS: ' + checks + ' database-backed API checks; temporary records removed.'
  );
}
main().catch((error) => {
  console.error(error.message);
  process.exitCode = 1;
});
