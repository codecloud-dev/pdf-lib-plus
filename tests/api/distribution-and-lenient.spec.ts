import { PDFDocument, StandardFonts } from 'src/index';

const makePdf = async (): Promise<Uint8Array> => {
  const doc = await PDFDocument.create();
  const page = doc.addPage([300, 200]);
  const font = await doc.embedFont(StandardFonts.Helvetica);
  page.drawText('Name: ZhangSan Age: 20', { x: 10, y: 120, size: 12, font });
  page.drawText('hello world', { x: 10, y: 100, size: 12, font });
  return doc.save();
};

describe('distribution & lenient loading', () => {
  it('lenient 加载缺少 %PDF 头的文档时补头并给出警告', async () => {
    const bytes = await makePdf();
    let headerLen = 0;
    while (headerLen < bytes.length && bytes[headerLen] !== 0x0a) headerLen++;
    headerLen++;

    const result = await PDFDocument.load(bytes.slice(headerLen), {
      lenient: true,
    });
    expect(result.doc.getPageCount()).toBe(1);
    expect(result.warnings).toContain('missing %PDF header');
  });

  it('lenient 加载尾部截断的文档时按完整对象恢复', async () => {
    const bytes = await makePdf();
    const result = await PDFDocument.load(
      bytes.slice(0, Math.floor(bytes.length * 0.8)),
      { lenient: true },
    );
    expect(result.doc.getPageCount()).toBe(1);
    expect(result.warnings.some((w) => w.includes('recovered truncated file'))).toBe(
      true,
    );
  });

  it('replaceText 默认字体可替换 ASCII，并可透传字体选项', async () => {
    const bytes = await makePdf();
    const doc = await PDFDocument.load(bytes);
    const font = await doc.embedFont(StandardFonts.Helvetica);
    const n = await doc.getPages()[0].replaceText('ZhangSan', 'LiSi', {
      font,
      size: 12,
    });
    expect(n).toBe(1);
  });

  it('redactText 只删除命中行，保留其他文本', async () => {
    const bytes = await makePdf();
    const doc = await PDFDocument.load(bytes);
    const n = await (doc.getPages()[0] as any).redactText('ZhangSan');
    expect(n).toBe(1);
    const after = await PDFDocument.load(await doc.save());
    const text = String((after.getPages()[0] as any).extractText?.() ?? '');
    expect(text).toContain('hello world');
    expect(text).not.toContain('ZhangSan');
  });
});
