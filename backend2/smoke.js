// Local page and validation checks. Database-backed CRUD is covered by Postman.
const { spawn } = require('node:child_process');
const { createServer } = require('node:net');
const assert = require('node:assert/strict');

async function main() {
  const port = await new Promise((resolve) => {
    const socket = createServer();
    socket.listen(0, '127.0.0.1', () => {
      const value = socket.address().port;
      socket.close(() => resolve(value));
    });
  });
  const child = spawn(process.execPath, [require.resolve('./index')], {
    env: { ...process.env, PORT: String(port) },
    stdio: ['ignore', 'pipe', 'pipe']
  });
  let output = '';
  child.stderr.on('data', (chunk) => {
    output += chunk;
  });
  try {
    await new Promise((resolve, reject) => {
      const timer = setTimeout(
        () => reject(new Error('Server startup timed out: ' + output)),
        10000
      );
      child.stdout.on('data', (chunk) => {
        output += chunk;
        if (output.includes('University Library:')) {
          clearTimeout(timer);
          resolve();
        }
      });
      child.once('exit', (code) => {
        clearTimeout(timer);
        reject(new Error('Server exited: ' + code + ' ' + output));
      });
    });
    const base = 'http://127.0.0.1:' + port;
    for (const page of [
      '/',
      '/books.html',
      '/details.html',
      '/request.html',
      '/loans.html',
      '/about.html',
      '/admin/',
      '/admin/books.html',
      '/admin/loans.html',
      '/admin/members.html',
      '/admin/messages.html',
      '/css/style.css',
      '/js/app.js',
      '/js/admin.js',
      '/images/default-cover.svg'
    ]) {
      const response = await fetch(base + page);
      assert.equal(response.status, 200, page);
      console.log('PASS', page);
    }
    for (const endpoint of ['/books', '/members', '/loans', '/messages']) {
      const response = await fetch(base + endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: '{}'
      });
      assert.equal(response.status, 400, endpoint);
      console.log('PASS invalid form', endpoint);
    }
    const missing = await fetch(base + '/route-not-found');
    assert.equal(missing.status, 404);
    console.log('PASS unknown route');
  } finally {
    child.kill();
  }
}
main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
