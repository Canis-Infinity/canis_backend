const path = require('node:path');
const { once } = require('node:events');
const { parentPort, workerData } = require('node:worker_threads');
const PDFDocument = require('pdfkit');
const sharp = require('sharp');
const { parseReport } = require('./report-content');

const font = path.join(__dirname, 'fonts', 'NotoSansCJKtc-Regular.otf');
const accents = new Map(Object.entries({
  mood: '#9d3158', sleep: '#4f46a0', medication: '#1e6486', reflection: '#826121',
  diet: '#23704e', body: '#8c4931', appointment: '#334c96',
}));
const margin = 46;
const styles = {
  title: [23, 5, 9], section: [16, 15, 8], record: [12, 10, 5],
  meta: [10, 0, 10], stat: [11, 2, 2], text: [10.5, 1, 3],
};

function writeText(doc, block) {
  const [size, before, after] = styles[block.kind];
  const accent = accents.get(block.category) || '#245568';
  const heading = ['title', 'section', 'record'].includes(block.kind);
  if (doc.y + (heading ? 85 : 35) > doc.page.height - margin) doc.addPage();
  doc.y += before;
  if (block.kind === 'record') {
    doc.moveTo(margin, doc.y).lineTo(doc.page.width - margin, doc.y).lineWidth(0.6).stroke('#cedbe1');
    doc.y += 6;
  }
  const indent = block.category && !heading ? 12 : 0;
  doc.fontSize(size).fillColor(heading ? accent : '#263943')
    .text(block.value, margin + indent, doc.y, {
      width: doc.page.width - 2 * margin - indent, lineGap: 2,
    });
  doc.y += after;
}

async function writeImage(doc, id, emailWidth) {
  parentPort.postMessage({ id });
  const [data] = await once(parentPort, 'message');
  const image = sharp(Buffer.from(data), { limitInputPixels: 60000000 }).rotate();
  // Re-encode database bytes only. Never pass a path from the request to PDFKit.
  const output = emailWidth
    ? image.resize(emailWidth, emailWidth, { fit: 'inside', withoutEnlargement: true })
      .flatten({ background: 'white' }).jpeg({ quality: 76 })
    : image.png();
  const bytes = await output.toBuffer().catch(() => {
    throw Object.assign(new Error('附件無法解碼，請重新上傳或取消包含圖片'), { status: 422 });
  });
  const embedded = doc.openImage(bytes);
  const scale = Math.min(310 / embedded.width, 270 / embedded.height, 1);
  const height = embedded.height * scale;
  if (doc.y + height + 12 > doc.page.height - margin) doc.addPage();
  const y = doc.y + 4;
  doc.image(embedded, margin + 12, y, { width: embedded.width * scale });
  doc.y = y + height + 8;
}

async function render({ html, delivery }) {
  const blocks = parseReport(html);
  const count = blocks.filter(({ kind }) => kind === 'image').length;
  const emailWidth = delivery === 'email'
    ? Math.max(480, Math.min(960, Math.floor(Math.sqrt(80000000 / (count || 1))))) : 0;
  const doc = new PDFDocument({ size: 'A4', margin, font, lang: 'zh-Hant', info: { Title: '回診摘要' } });
  const parts = [];
  doc.on('data', (chunk) => parts.push(chunk));
  for (const block of blocks) {
    if (block.kind === 'image') await writeImage(doc, block.id, emailWidth);
    else writeText(doc, block);
  }
  const done = once(doc, 'end');
  doc.end();
  await done;
  const pdf = Buffer.concat(parts);
  parentPort.postMessage({ pdf }, [pdf.buffer]);
}

render(workerData).catch((error) => {
  if (error.status === 422) parentPort.postMessage({ invalid: error.message });
  else throw error;
});
