const { Worker } = require('node:worker_threads');
const { z } = require('zod');

const inputSchema = z.object({
  html: z.string().min(1).max(20 * 1024 * 1024),
  css: z.string().min(1).max(700000),
  theme: z.enum(['light', 'dark']),
  delivery: z.enum(['download', 'email']).default('download'),
});

let active = 0;
async function renderReport({ html, delivery }, getImage) {
  if (active >= 2) throw Object.assign(new Error('報表產生中，請稍後再試'), { status: 429 });
  active++;
  let worker, timer;
  try {
    // Keep CPU-heavy layout off the HTTP thread and leave authorization in the route.
    worker = new Worker(require.resolve('./report-worker'), {
      workerData: { html, delivery },
      resourceLimits: { maxOldGenerationSizeMb: 256 },
    });
    return await new Promise((resolve, reject) => {
      timer = setTimeout(() => reject(Object.assign(new Error('報表產生逾時，請縮短日期區間'), { status: 422 })), 45000);
      worker.once('error', reject);
      worker.once('exit', () => reject(new Error('報表工作程序中斷')));
      worker.on('message', async ({ pdf, id, invalid }) => {
        if (pdf) return resolve(Buffer.from(pdf.buffer, pdf.byteOffset, pdf.byteLength));
        if (invalid) return reject(Object.assign(new Error(invalid), { status: 422 }));
        try {
          const image = await getImage(id);
          if (!image) throw Object.assign(new Error('圖片讀取失敗，請重試或取消包含圖片後匯出'), { status: 422 });
          worker.postMessage(image.data);
        } catch (error) {
          reject(error);
        }
      });
    });
  } finally {
    clearTimeout(timer);
    active--;
    await worker?.terminate();
  }
}

module.exports = { renderReport, inputSchema };
