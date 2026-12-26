import assert from 'node:assert/strict';

const BASE = process.env.API_URL || 'http://localhost:5000/api';

async function run() {
  // 1. Wrong password must be rejected (401)
  const badLogin = await fetch(`${BASE}/auth/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email: 'student@scet.ac.in', password: 'wrongpassword' }),
  });
  assert.equal(badLogin.status, 401, `Expected 401 for wrong password, got ${badLogin.status}`);
  console.log('PASS: Wrong password rejected with 401');

  // 2. Login as Student (Campus)
  const stuLogin = await fetch(`${BASE}/auth/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email: 'student@scet.ac.in', password: 'scet1234' }),
  });
  assert.equal(stuLogin.status, 200, `Student login failed with ${stuLogin.status}`);
  const cookie = stuLogin.headers.get('set-cookie')?.split(';')[0];
  assert.ok(cookie, 'Expected httpOnly cookie on login');

  // 3. Student cannot read /api/users (403)
  const usersRes = await fetch(`${BASE}/users`, { headers: { Cookie: cookie } });
  assert.equal(usersRes.status, 403, `Expected 403 for student reading /api/users, got ${usersRes.status}`);
  console.log('PASS: Student blocked from GET /api/users with 403');

  // 4. Login as Admin to get an existing complaint or create one not owned by Student
  const admLogin = await fetch(`${BASE}/auth/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email: 'admin@scet.ac.in', password: 'scet1234' }),
  });
  const admCookie = admLogin.headers.get('set-cookie')?.split(';')[0];
  const resList = await (await fetch(`${BASE}/resources`, { headers: { Cookie: admCookie } })).json();
  const resourceId = resList.items[0]._id;

  const admComplaintRes = await fetch(`${BASE}/complaints`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Cookie: admCookie },
    body: JSON.stringify({ title: 'Admin Test Issue', resourceId, block: 'Block A', category: 'Litter' }),
  });
  const admComplaint = await admComplaintRes.json();

  // 5. Student cannot change another person's complaint (403)
  const hijackRes = await fetch(`${BASE}/complaints/${admComplaint._id}/status`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json', Cookie: cookie },
    body: JSON.stringify({ status: 'closed' }),
  });
  assert.equal(hijackRes.status, 403, `Expected 403 when student updates another user's complaint, got ${hijackRes.status}`);
  console.log('PASS: Student blocked from changing another user complaint with 403');
}

run().catch((err) => {
  console.error('SECURITY TEST FAILED:', err);
  process.exit(1);
});
