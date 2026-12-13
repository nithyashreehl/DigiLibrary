process.env.USE_IN_MEMORY_PG = 'true';
process.env.EBOOK_STORAGE_PROVIDER = 'local';

import test from 'node:test';
import assert from 'node:assert/strict';
import request from 'supertest';
import type { Express } from 'express';
import { calculateOverdueFine } from '../src/services/fineService';

let app: Express;
let runScheduledNotifications: () => Promise<{ created: number; skipped: number }>;

let studentToken = '';
let librarianToken = '';
let adminToken = '';
let createdBookId = '';
let issuedLoanId = '';
let createdResId = '';

test.before(async () => {
  const appMod = await import('../src/app');
  const initMod = await import('../src/db/init');
  const notifMod = await import('../src/services/notificationService');
  app = appMod.default;
  runScheduledNotifications = notifMod.runScheduledNotifications;
  await initMod.initDatabase();
});

test('1. Health check endpoint returns ok', async () => {
  const res = await request(app).get('/api/health');
  assert.equal(res.status, 200);
  assert.equal(res.body.status, 'ok');
  assert.equal(res.body.service, 'DigiLibrary API');
});

test('2. Protected routes reject unauthenticated requests with 401', async () => {
  const res = await request(app).get('/api/books');
  assert.equal(res.status, 401);
});

test('3. Student registration creates persistent user and rejects duplicates', async () => {
  const res = await request(app).post('/api/auth/register').send({
    name: 'Ananya Rao',
    usn: '1BM23CS101',
    email: 'ananya.cs23@bmsce.ac.in',
    department: 'Computer Science & Engineering',
    semester: 4,
    password: 'password123',
  });
  assert.equal(res.status, 201);
  assert.ok(res.body.token);
  assert.equal(res.body.session.user.usn, '1BM23CS101');

  const dup = await request(app).post('/api/auth/register').send({
    name: 'Ananya Rao',
    usn: '1BM23CS101',
    email: 'ananya.cs23@bmsce.ac.in',
    department: 'Computer Science & Engineering',
    semester: 4,
    password: 'password123',
  });
  assert.equal(dup.status, 409);
});

test('4. Login validates credentials for Student, Librarian, and Admin', async () => {
  const bad = await request(app).post('/api/auth/login').send({
    role: 'STUDENT',
    identifier: '1BM22CS045',
    password: 'wrong-password',
  });
  assert.equal(bad.status, 401);

  const std = await request(app).post('/api/auth/login').send({
    role: 'STUDENT',
    identifier: '1BM22CS045',
    password: 'demo@student2026',
  });
  assert.equal(std.status, 200);
  studentToken = std.body.token;

  const lib = await request(app).post('/api/auth/login').send({
    role: 'LIBRARIAN',
    identifier: 'LIB-STF-01',
    password: 'demo@lib2026',
  });
  assert.equal(lib.status, 200);
  librarianToken = lib.body.token;

  const adm = await request(app).post('/api/auth/login').send({
    role: 'ADMIN',
    identifier: 'ADM-BMS-01',
    password: 'demo@admin2026',
  });
  assert.equal(adm.status, 200);
  adminToken = adm.body.token;
});

test('5. Role-based authorization blocks Student from Admin endpoints', async () => {
  const res = await request(app)
    .get('/api/admin/stats')
    .set('Authorization', `Bearer ${studentToken}`);
  assert.equal(res.status, 403);

  const adminRes = await request(app)
    .get('/api/admin/stats')
    .set('Authorization', `Bearer ${adminToken}`);
  assert.equal(adminRes.status, 200);
  assert.ok(adminRes.body.totalTitles >= 8);
});

test('6. Book retrieval, creation, validation, and shelf update', async () => {
  const list = await request(app)
    .get('/api/books')
    .set('Authorization', `Bearer ${studentToken}`);
  assert.equal(list.status, 200);
  assert.ok(Array.isArray(list.body) && list.body.length >= 8);

  const badBook = await request(app)
    .post('/api/books')
    .set('Authorization', `Bearer ${adminToken}`)
    .send({ title: '' });
  assert.equal(badBook.status, 400);

  const created = await request(app)
    .post('/api/books')
    .set('Authorization', `Bearer ${adminToken}`)
    .send({
      title: 'Designing Data-Intensive Applications',
      author: 'Martin Kleppmann',
      isbn: '978-1449373320',
      category: 'Database Systems',
      publishedYear: 2017,
      totalCopies: 3,
      publisher: "O'Reilly Media",
      shelfLocation: {
        floor: 1,
        wing: 'North Wing (Computer Science)',
        rack: 'Rack CS-07',
        shelfNumber: 'Tier B',
        callNumber: 'QA76.9.D3 K54 2017',
      },
    });
  assert.equal(created.status, 201);
  createdBookId = created.body.id;

  const shelfUpdate = await request(app)
    .patch(`/api/books/${createdBookId}/shelf`)
    .set('Authorization', `Bearer ${adminToken}`)
    .send({
      floor: 2,
      wing: 'East Wing (AI & Data Science)',
      rack: 'Rack AI-05',
      shelfNumber: 'Tier A',
      callNumber: 'QA76.9.D3 K54 2017',
    });
  assert.equal(shelfUpdate.status, 200);
  assert.equal(shelfUpdate.body.shelfLocation.floor, 2);
});

test('7. Transactional issue, duplicate prevention, and single-return inventory consistency', async () => {
  const issueRes = await request(app)
    .post('/api/loans/issue')
    .set('Authorization', `Bearer ${studentToken}`)
    .send({ bookId: createdBookId });
  assert.equal(issueRes.status, 201);
  issuedLoanId = issueRes.body.loan.id;

  // Duplicate active loan prevented
  const dupIssue = await request(app)
    .post('/api/loans/issue')
    .set('Authorization', `Bearer ${studentToken}`)
    .send({ bookId: createdBookId });
  assert.equal(dupIssue.status, 409);

  // Check inventory decremented from 3 to 2
  const bookAfterIssue = await request(app)
    .get(`/api/books/${createdBookId}`)
    .set('Authorization', `Bearer ${studentToken}`);
  assert.equal(bookAfterIssue.body.availableCopies, 2);

  // Return book
  const retRes = await request(app)
    .post(`/api/loans/${issuedLoanId}/return`)
    .set('Authorization', `Bearer ${studentToken}`);
  assert.equal(retRes.status, 200);

  // Double return prevented
  const doubleRet = await request(app)
    .post(`/api/loans/${issuedLoanId}/return`)
    .set('Authorization', `Bearer ${studentToken}`);
  assert.equal(doubleRet.status, 409);

  // Inventory restored to 3
  const bookAfterReturn = await request(app)
    .get(`/api/books/${createdBookId}`)
    .set('Authorization', `Bearer ${studentToken}`);
  assert.equal(bookAfterReturn.body.availableCopies, 3);
});

test('8. Reservations create and cancel', async () => {
  const resCreate = await request(app)
    .post('/api/reservations')
    .set('Authorization', `Bearer ${studentToken}`)
    .send({ bookId: createdBookId });
  assert.equal(resCreate.status, 201);

  const list = await request(app)
    .get('/api/reservations')
    .set('Authorization', `Bearer ${studentToken}`);
  const found = list.body.find((r: any) => r.bookId === createdBookId);
  assert.ok(found);
  createdResId = found.id;

  const cancel = await request(app)
    .delete(`/api/reservations/${createdResId}`)
    .set('Authorization', `Bearer ${studentToken}`);
  assert.equal(cancel.status, 200);
});

test('9. Overdue fine calculation, partial payment, and full payment', async () => {
  const due4DaysAgo = new Date();
  due4DaysAgo.setDate(due4DaysAgo.getDate() - 4);
  const fine = calculateOverdueFine(due4DaysAgo.toISOString().split('T')[0]);
  assert.equal(fine, 20); // 4 days * ₹5/day

  const partialPay = await request(app)
    .post('/api/loans/loan_002/pay-fine')
    .set('Authorization', `Bearer ${studentToken}`)
    .send({ amount: 10 });
  assert.equal(partialPay.status, 200);
  assert.ok(partialPay.body.message.includes('Partial payment'));

  const fullPay = await request(app)
    .post('/api/loans/loan_002/pay-fine')
    .set('Authorization', `Bearer ${studentToken}`)
    .send({});
  assert.equal(fullPay.status, 200);
  assert.ok(fullPay.body.message.includes('marked as paid'));
});

test('10. Automated in-app notifications generate 1-day reminders, prevent duplicates, and enforce isolation', async () => {
  const firstRun = await runScheduledNotifications();
  assert.ok(firstRun.created >= 1);

  const secondRun = await runScheduledNotifications();
  assert.equal(secondRun.created, 0);
  assert.ok(secondRun.skipped >= 1);

  // Student sees their own notifications
  const stdNotifs = await request(app)
    .get('/api/notifications')
    .set('Authorization', `Bearer ${studentToken}`);
  assert.equal(stdNotifs.status, 200);
  assert.ok(stdNotifs.body.length >= 1);
  assert.ok(stdNotifs.body.every((n: any) => n.studentId === 'std_001'));

  // Librarian sees overdue & reservation notifications
  const libNotifs = await request(app)
    .get('/api/notifications')
    .set('Authorization', `Bearer ${librarianToken}`);
  assert.equal(libNotifs.status, 200);
  assert.ok(libNotifs.body.length >= 1);

  // Admin sees registration & catalog notifications
  const admNotifs = await request(app)
    .get('/api/notifications')
    .set('Authorization', `Bearer ${adminToken}`);
  assert.equal(admNotifs.status, 200);
  assert.ok(admNotifs.body.length >= 1);

  // Mark individual notification read and mark all read
  const firstId = stdNotifs.body[0].id;
  const markOne = await request(app)
    .patch(`/api/notifications/${firstId}/read`)
    .set('Authorization', `Bearer ${studentToken}`);
  assert.equal(markOne.status, 200);

  const markAll = await request(app)
    .patch('/api/notifications/read-all')
    .set('Authorization', `Bearer ${studentToken}`);
  assert.equal(markAll.status, 200);

  const afterRead = await request(app)
    .get('/api/notifications')
    .set('Authorization', `Bearer ${studentToken}`);
  assert.ok(afterRead.body.every((n: any) => n.read === true));
});

test('11. E-Book library lists subjects and enforces download permissions', async () => {
  const list = await request(app)
    .get('/api/ebooks')
    .set('Authorization', `Bearer ${studentToken}`);
  assert.equal(list.status, 200);
  assert.ok(list.body.length >= 4);

  const readOnly = list.body.find((e: any) => !e.allowDownload);
  assert.ok(readOnly);

  const dlAttempt = await request(app)
    .get(`/api/ebooks/${readOnly.id}/file?download=true`)
    .set('Authorization', `Bearer ${studentToken}`);
  assert.equal(dlAttempt.status, 403);
});
