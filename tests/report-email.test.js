const sharp = require('sharp');
const crypto = require('node:crypto');
const env = require('../src/config/env');
const sendReport = require('../src/self/report-email');
const { renderReport, inputSchema } = require('../src/self/report-pdf');

describe('report attachments', () => {
  const original = { ...env };
  afterEach(() => {
    Object.assign(env, original);
    vi.restoreAllMocks();
  });

  it('never falls back to the contact sender for Self reports', async () => {
    Object.assign(env, { notificationResendApiKey: 'test', notificationFromEmail: { self: '' }, contactFromEmail: 'contact@example.test' });
    const send = vi.spyOn(globalThis, 'fetch').mockRejectedValue(new Error('Unexpected request'));
    await expect(sendReport('a@example.test', Buffer.from('%PDF'))).resolves.toBe(false);
    expect(send).not.toHaveBeenCalled();
  });

  it('rejects oversized attachments before sending and translates provider size errors', async () => {
    Object.assign(env, { notificationResendApiKey: 'test', notificationFromEmail: { self: 'sender@example.test' } });
    const send = vi.spyOn(globalThis, 'fetch').mockResolvedValue(new Response(null, { status: 413 }));
    const error = { status: 422, message: expect.stringContaining('取消包含圖片') };
    await expect(sendReport('a@example.test', Buffer.alloc(28_000_001))).rejects.toMatchObject(error);
    expect(send).not.toHaveBeenCalled();
    await expect(sendReport('a@example.test', Buffer.from('%PDF'))).rejects.toMatchObject(error);
    expect(send).toHaveBeenCalledTimes(1);
  });

  it.skipIf(!process.env.SELF_CHROMIUM_PATH)('keeps an embedded image while reducing the mailed PDF', async () => {
    const data = await sharp(crypto.randomBytes(1600 * 1200 * 3), {
      raw: { width: 1600, height: 1200, channels: 3 },
    }).png().toBuffer();
    const input = inputSchema.parse({
      html: '<img src="https://self-pdf.invalid/api/self/images/012345678901234567890123">',
      css: 'img {width: 50mm}',
      theme: 'light',
    });
    const getImage = async () => ({ data, mime: 'image/png' });
    const originalPdf = await renderReport(input, getImage);
    const emailPdf = await renderReport({ ...input, delivery: 'email' }, getImage);
    expect(emailPdf.toString('latin1')).toContain('/Subtype /Image');
    expect(emailPdf.length).toBeLessThan(originalPdf.length / 2);
  }, 60000);
});
