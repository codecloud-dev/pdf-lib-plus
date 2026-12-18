import {
  assessCjkFont,
  planIncrementalUpdate,
  scanPdfFeatures,
  svgDrawingPlan,
} from 'src/index';

describe('1.21.1 能力顾问', () => {
  it('扫描 AcroForm 并给出 copyPages 丢失字段的告警', () => {
    const pdf = '%PDF-1.7\n1 0 obj<</AcroForm<<>>/XFA>>endobj\n%%EOF';
    const report = scanPdfFeatures(pdf);
    expect(report.features).toContain('acroform');
    expect(report.features).toContain('xfa');
    expect(report.recommended).toBe('sidecar');
    expect(report.warnings.join('\n')).toContain('死框');
  });

  it('扫描附件与加密并选择外部工具路线', () => {
    const bytes = new Uint8Array(Buffer.from('/EmbeddedFile /Encrypt', 'latin1'));
    const report = scanPdfFeatures(bytes);
    expect(report.features).toEqual(['attachments', 'encryption']);
    expect(report.recommended).toBe('external');
    expect(report.warnings.join('\n')).toContain('先解密');
  });

  it('扫描数字签名并禁止静默重写', () => {
    const report = scanPdfFeatures('/Type /Sig /ByteRange [0 10 20 30]');
    expect(report.features).toEqual(['signatures']);
    expect(report.recommended).toBe('external');
    expect(report.warnings.join('\n')).toContain('签名失效');
  });

  it('普通 PDF 直接返回空特征与 direct 路线', () => {
    const report = scanPdfFeatures('%PDF-1.4\n%%EOF');
    expect(report.features).toEqual([]);
    expect(report.warnings).toEqual([]);
    expect(report.recommended).toBe('direct');
  });

  it('增量更新计划保留基类字节与对象号', () => {
    const plan = planIncrementalUpdate();
    expect(plan.preserveBaseBytes).toBe(true);
    expect(plan.reuseObjectIds).toBe(true);
    expect(plan.chainPrevXref).toBe(true);
    expect(plan.steps.join('\n')).toContain('/Prev');
  });

  it('CJK 字体给出子集化风险与指导', () => {
    const report = assessCjkFont('Noto Sans CJK SC');
    expect(report.risk).toBe('high');
    expect(report.needsSubset).toBe(true);
    expect(report.guidance.join('\n')).toContain('fontkit');
  });

  it('SVG 路线不伪装原生支持', () => {
    const plan = svgDrawingPlan();
    expect(plan.nativeSvgDraw).toBe(false);
    expect(plan.guidance.join('\n')).toContain('svgPath');
  });
});
