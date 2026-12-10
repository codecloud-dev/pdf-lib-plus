import {
  PDFDocument,
  StandardFonts,
  extractText,
} from 'src/index';

describe('1.20.1 增量保存链', () => {
  it('连续两次增量保存保留所有历史字节并可再次加载', async () => {
    const firstDoc = await PDFDocument.create();
    const firstPage = firstDoc.addPage([300, 300]);
    const font1 = await firstDoc.embedFont(StandardFonts.Helvetica);
    firstPage.drawText('version-1', { x: 20, y: 260, size: 12, font: font1 });
    const first = await firstDoc.save();

    const secondDoc = await PDFDocument.load(first);
    secondDoc.addPage([300, 300]);
    const font2 = await secondDoc.embedFont(StandardFonts.Helvetica);
    secondDoc.getPage(1).drawText('version-2', { x: 20, y: 260, size: 12, font: font2 });
    const second = await secondDoc.save({ incremental: true });

    const thirdDoc = await PDFDocument.load(second);
    const font3 = await thirdDoc.embedFont(StandardFonts.Helvetica);
    thirdDoc.getPage(0).drawText('version-3', { x: 20, y: 240, size: 12, font: font3 });
    const third = await thirdDoc.save({ incremental: true });

    expect(second.length).toBeGreaterThan(first.length);
    expect(third.length).toBeGreaterThan(second.length);
    expect(second.subarray(0, first.length)).toEqual(first);
    expect(third.subarray(0, second.length)).toEqual(second);

    const final = await PDFDocument.load(third);
    expect(final.getPageCount()).toBe(2);
    const text0 = extractText(final.getPage(0));
    const text1 = extractText(final.getPage(1));
    expect(text0).toContain('version-1');
    expect(text0).toContain('version-3');
    expect(text1).toContain('version-2');
  });
});
