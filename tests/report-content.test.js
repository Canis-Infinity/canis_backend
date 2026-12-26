const { parseReport } = require('../src/self/report-content');
const { renderReport } = require('../src/self/report-pdf');

const image = '<img src="https://self-pdf.invalid/api/self/images/012345678901234567890123">';

describe('Self report layout and resource isolation', () => {
  it('retains report data in reading order without navigation, styles or scripts', () => {
    const blocks = parseReport(`
      <main><h1>回診摘要</h1><div class="print:hidden">選擇日期</div>
      <div class="report-meta hidden print:block"><p>12 月</p></div>
      <div class="report-stats"><div data-slot="card"><div>平均心情</div><p>8 / 10</p></div></div>
      <section data-record-kind="mood"><h2>心情<span>共 1 筆</span></h2>
      <div data-slot="card-header"><span>心情</span><time>12/01</time></div>
      <dl><div><dt>備註</dt><dd>甲 &amp; 乙<br>第二行</dd></div></dl>
      <style>body{}</style><script>ignored()</script><button>編輯</button></section></main>
    `);
    expect(blocks.map(({ kind, value }) => [kind, value])).toEqual([
      ['title', '回診摘要'], ['meta', '12 月'], ['stat', '平均心情 8 / 10'],
      ['section', '心情 共 1 筆'], ['record', '心情 12/01'], ['text', '備註 甲 & 乙\n第二行'],
    ]);
    expect(blocks.at(-1).category).toBe('mood');
  });

  it.each(['file:///tmp/photo', 'https://example.org/image', 'data:text/plain,test',
    'https://self-pdf.invalid/api/self/images/012345678901234567890123?other=1'])(
    'rejects unsupported image sources (%s)', src => {
      expect(() => parseReport(`<img src="${src}">`)).toThrow('圖片來源無效');
    },
  );

  it('bounds markup nesting', () => {
    expect(() => parseReport('<div>'.repeat(105))).toThrow('過於複雜');
  });

  it('rejects damaged attachments instead of silently dropping them', async () => {
    const data = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAusB9Wl6NmcAAAAASUVORK5CYII=', 'base64');
    await expect(renderReport({ html: image }, async () => ({ data }))).rejects.toMatchObject({ status: 422 });
  });

  it('paginates long Traditional Chinese reports without loading external styles', async () => {
    const html = '<h1>回診摘要</h1>' + '<p>日常紀錄與備註</p>'.repeat(100);
    const pdf = await renderReport({ html, css: 'body {background:url(file:///tmp/ignored)}' });
    expect(pdf.toString('latin1').match(/\/Type \/Page\b/g).length).toBeGreaterThan(1);
  });
});
