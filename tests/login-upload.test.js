const express = require('express');
const request = require('supertest');
const { parseLoginFields } = require('../src/middlewares/upload');

describe('login multipart limits', () => {
  const app = express();
  app.post('/login', parseLoginFields, (req, res) => {
    res.json({ fields: Object.keys(req.body).sort() });
  });

  it('passes the dashboard form fields to validation', async () => {
    const res = await request(app).post('/login').field('username', 'tester').field('password', 'example');
    expect(res.status).toBe(200);
    expect(res.body.fields).toEqual(['password', 'username']);
  });

  it('rejects files before authentication', async () => {
    await request(app).post('/login').attach('file', Buffer.from('test'), 'test.txt').expect(400);
  });

  it('rejects extra fields and oversized values', async () => {
    await request(app).post('/login').field('username', 'tester').field('password', 'example').field('extra', '1').expect(400);
    await request(app).post('/login').field('password', 'a'.repeat(65537)).expect(400);
  });
});
