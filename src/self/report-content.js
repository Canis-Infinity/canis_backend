const { Parser } = require('htmlparser2');

const excluded = new Set(['script', 'style', 'iframe', 'object', 'embed', 'template', 'button', 'svg', 'noscript', 'head']);
const containers = new Set(['main', 'section', 'article', 'div', 'p', 'li', 'h1', 'h2', 'h3', 'dl', 'tr']);
const imageSource = /^https:\/\/self-pdf\.invalid\/api\/self\/images\/([a-f0-9]{24})$/;
const invalid = (message) => Object.assign(new Error(message), { status: 422 });

// Only the report's semantic content is printable. Never resolve client URLs or CSS.
function parseReport(html) {
  const blocks = [];
  const stack = [{ kind: 'text' }];
  let text = '';
  let elements = 0;
  function flush() {
    const value = text.trim();
    const { kind, category } = stack.at(-1);
    if (value) blocks.push({ kind, category, value });
    text = '';
  }
  const parser = new Parser({
    onopentag(tag, attrs) {
      if (++elements > 200000 || stack.length > 100)
        throw invalid('報表內容過於複雜，請縮短日期區間');
      const parent = stack.at(-1);
      const classes = (attrs.class || '').split(/\s+/);
      const hidden = parent.hidden || excluded.has(tag) || classes.includes('print:hidden');
      const category = attrs['data-record-kind'] || parent.category;
      const stat = parent.stat || classes.includes('report-stats');
      const header = attrs['data-slot'] === 'card-header';
      const boundary = !hidden && (containers.has(tag) || header || tag === 'img') &&
        (!stat || attrs['data-slot'] === 'card' || classes.includes('report-stats'));
      if (boundary) flush();
      let kind = parent.kind;
      if (tag === 'h1') kind = 'title';
      else if (tag === 'h2') kind = 'section';
      else if (stat) kind = 'stat';
      else if (header) kind = 'record';
      else if (classes.includes('report-meta')) kind = 'meta';
      stack.push({ hidden, boundary, kind, category, stat });
      if (hidden) return;
      if (tag === 'img') {
        const match = imageSource.exec(attrs.src || '');
        if (!match) throw invalid('圖片來源無效');
        blocks.push({ kind: 'image', id: match[1] });
      } else if (tag === 'br') text += '\n';
      else if (text && !boundary) text += ' ';
    },
    ontext(value) {
      if (!stack.at(-1).hidden) text += value;
    },
    onclosetag() {
      if (stack.at(-1).boundary) flush();
      stack.pop();
    },
  });
  parser.end(html);
  flush();
  if (!blocks.length) throw invalid('報表沒有可列印內容');
  return blocks;
}

module.exports = { parseReport };
