const crypto = require('node:crypto');
const request = require('supertest');
const mongoose = require('mongoose');
const { MongoMemoryServer } = require('mongodb-memory-server');
const env = require('../src/config/env');
const createApp = require('../src/app');
const {
  sendContactNotification,
} = require('../src/services/contactEmailService');
const { notifyRegistration } = require('../src/services/registrationEmail');

describe('notification delivery', () => {
  let mongo, app, send;
  const original = { ...env };
  beforeAll(async () => {
    mongo = await MongoMemoryServer.create();
    await mongoose.connect(mongo.getUri('notifications'));
    app = createApp();
  }, 180000);
  beforeEach(() => {
    send = vi
      .spyOn(globalThis, 'fetch')
      .mockImplementation(async () => Response.json({ id: 'test-id' }));
    Object.assign(env, {
      resendApiKey: 'contact-test',
      notificationResendApiKey: 'notification-test',
      notificationFromEmail: {
        self: 'Self <self@example.test>',
        debt: 'Debt <debt@example.test>',
        thrift: 'Thrift <thrift@example.test>',
      },
      contactFromEmail: 'sender@example.test',
      contactToEmail: 'contact@example.test',
      registrationToEmail: 'signup@example.test',
      notificationDomain: 'example.test',
    });
  });
  afterEach(() => {
    Object.assign(env, original);
    vi.restoreAllMocks();
  });
  afterAll(async () => {
    await mongoose.disconnect();
    await mongo?.stop();
  });

  const register = (site, data) =>
    request(app)
      .post(`/api/${site.toLowerCase()}/auth/register`)
      .set(`X-${site}-Request`, '1')
      .send(data);

  it.each(['Self', 'Debt', 'Thrift'])(
    'sends once after a successful %s registration',
    async (site) => {
      const input = {
        name: '新會員',
        email: 'new@example.test',
        password: 'test-password-2026',
      };
      if (site === 'Thrift')
        Object.assign(input, {
          phone: '0912345678',
          contact: { platform: 'LINE', account: 'private-contact' },
        });
      expect((await register(site, { ...input, role: 'admin' })).status).toBe(
        422,
      );
      expect(send).not.toHaveBeenCalled();
      expect((await register(site, input)).status).toBe(201);
      expect((await register(site, input)).status).toBe(409);
      expect(send).toHaveBeenCalledTimes(1);
      const options = send.mock.calls[0][1];
      expect(options.headers.Authorization).toBe('Bearer notification-test');
      expect(options.headers['Idempotency-Key']).toMatch(
        new RegExp('^registration-' + site.toLowerCase() + '-'),
      );
      const message = JSON.parse(options.body);
      const sender = `${site} <${site.toLowerCase()}@example.test>`;
      expect(message.from).toBe(sender);
      expect(message.to).toEqual(['signup@example.test']);
      expect(message.subject).toContain(site);
      expect(message.subject).toContain('待核准');
      expect(message.text).toContain(input.email);
      expect(message.text).toContain(input.name);
      expect(message.html).toContain(input.name);
      expect(message.html).toContain(input.email);
      expect(message.html).toContain('待核准');
      const path = site === 'Thrift' ? '/admin/users' : '/admin';
      expect(message.html).toContain(
        `href="https://${site.toLowerCase()}.example.test${path}"`,
      );
      expect(options.body).not.toMatch(
        /test-password|0912345678|private-contact|passwordHash/,
      );
      const slug = site.toLowerCase();
      const models = require(`../src/${slug}/models`);
      const User = models[`${site}User`];
      const applicant = await User.findOne({ email: input.email });
      const admin = await User.create({
        name: '管理員', role: 'admin', email: 'admin@example.test',
        passwordHash: 'unused', status: site === 'Thrift' ? 'active' : 'approved',
      });
      const token = crypto.randomBytes(32).toString('hex');
      await models[`${site}Session`].create({
        user: admin._id,
        tokenHash: crypto.createHash('sha256').update(token).digest('hex'),
        expiresAt: new Date(Date.now() + 60000),
      });
      const review = (status, version) => request(app)
        .patch(`/api/${slug}/admin/users/${applicant.id}`)
        .set(`X-${site}-Request`, '1')
        .set('Cookie', `${slug}_session=${token}`)
        .send({ status, version });
      expect((await review(admin.status, 0)).status).toBe(200);
      expect(send).toHaveBeenCalledTimes(2);
      const approval = JSON.parse(send.mock.calls[1][1].body);
      expect(send.mock.calls[1][1].headers.Authorization).toBe('Bearer notification-test');
      expect(approval.from).toBe(sender);
      expect(approval.to).toEqual([input.email]);
      expect(approval.subject).toContain('審核已通過');
      expect(approval.html).toContain(`href="https://${slug}.example.test/login"`);
      expect(approval.html).not.toContain('/admin');
      expect((await review(admin.status, 0)).status).toBeGreaterThanOrEqual(400);
      expect((await review('suspended', 1)).status).toBe(200);
      expect((await review(admin.status, 2)).status).toBe(200);
      expect(send).toHaveBeenCalledTimes(2);
    },
  );
  it.each(['self', 'debt', 'thrift'])(
    'skips %s registration mail when only other senders are configured',
    async (site) => {
      env.notificationFromEmail[site] = '';
      await notifyRegistration(site, {
        _id: 'registration',
        name: '新會員',
        email: 'sample@example.test',
        createdAt: new Date(),
        status: 'pending',
      });
      expect(send).not.toHaveBeenCalled();
    },
  );
  it('escapes profile data and omits invalid admin links', async () => {
    env.notificationDomain = 'example.test/redirect';
    await notifyRegistration('self', {
      _id: 'registration',
      name: '<img src=x> & "姓名"',
      email: 'sample@example.test',
      createdAt: new Date(),
      status: 'pending',
    });
    const { html, text } = JSON.parse(send.mock.calls[0][1].body);
    expect(html).toContain('&lt;img src=x&gt; &amp; &quot;姓名&quot;');
    expect(html).not.toMatch(/<img|href=/);
    expect(text).toContain('<img src=x>');
  });
  it('does not fail a registration when the provider rejects mail', async () => {
    send.mockResolvedValueOnce(new Response(null, { status: 403 }));
    const result = await register('Self', {
      name: '使用者',
      email: 'other@example.test',
      password: 'test-password-2026',
    });
    expect(result.status).toBe(201);
    expect(send).toHaveBeenCalledTimes(1);
  });
  it('retries a transient failure with the same key', async () => {
    send.mockResolvedValueOnce(new Response(null, { status: 503 }));
    await notifyRegistration('self', {
      _id: 'abc',
      name: '範例',
      email: 'sample@example.test',
      createdAt: new Date(),
      status: 'pending',
    });
    expect(send).toHaveBeenCalledTimes(2);
    expect(
      send.mock.calls.map(([, options]) => options.headers['Idempotency-Key']),
    ).toEqual(['registration-self-abc', 'registration-self-abc']);
  });
  it('does not fall back to the contact mailbox for missing or invalid recipients', async () => {
    for (const value of ['', 'not-an-address']) {
      env.registrationToEmail = value;
      await notifyRegistration('debt', {
        _id: 'test',
        name: '範例',
        email: 'sample@example.test',
        createdAt: new Date(),
        status: 'pending',
      });
    }
    expect(send).not.toHaveBeenCalled();
  });
  it('does not use the contact key for notifications', async () => {
    env.notificationResendApiKey = '';
    await notifyRegistration('self', {
      _id: 'registration',
      name: '新會員',
      email: 'sample@example.test',
      createdAt: new Date(),
      status: 'pending',
    });
    expect(send).not.toHaveBeenCalled();
  });
  it('keeps contact recipients and reply addresses independent', async () => {
    const result = await sendContactNotification({
      _id: '123',
      email: 'writer@example.test',
      name: '作者',
      subject: '詢問',
      message: '內容',
    });
    expect(result.status).toBe('sent');
    expect(send.mock.calls[0][1].headers.Authorization).toBe('Bearer contact-test');
    expect(JSON.parse(send.mock.calls[0][1].body)).toMatchObject({
      from: 'sender@example.test',
      to: ['contact@example.test'],
      reply_to: 'writer@example.test',
    });
  });
});
