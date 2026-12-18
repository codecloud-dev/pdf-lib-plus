/**
 * 高需求 PDF 能力的“先告警、后处理”顾问层。
 *
 * 这里不重复实现 AcroForm / 附件 / SVG / CJK 子集，而是把公开文档里反复出现的
 * 静默丢失场景前置成可测试结果：在 `copyPages` / merge 之前先扫源 PDF，发现
 * 文档级表单、注释、附件、加密、XFA 时给出明确提示，避免“页面在、字段死了”。
 */

export type PdfFeature =
  | 'acroform'
  | 'annotations'
  | 'attachments'
  | 'encryption'
  | 'signatures'
  | 'xfa';

export type PdfProcessingRoute = 'direct' | 'sidecar' | 'external';

export interface PdfFeatureScan {
  features: PdfFeature[];
  warnings: string[];
  recommended: PdfProcessingRoute;
}

export interface IncrementalUpdatePlan {
  preserveBaseBytes: true;
  reuseObjectIds: true;
  chainPrevXref: true;
  regenerateTrailerId: true;
  steps: string[];
}

export type CjkRisk = 'low' | 'medium' | 'high';

export interface CjkFontAssessment {
  family: string;
  needsSubset: boolean;
  risk: CjkRisk;
  guidance: string[];
}

export interface SvgSupportPlan {
  nativeSvgDraw: false;
  guidance: string[];
}

const FEATURE_PATTERNS: ReadonlyArray<[PdfFeature, RegExp]> = [
  ['acroform', /\/AcroForm\b/],
  ['annotations', /\/Annots\b/],
  ['attachments', /\/EmbeddedFile\b/],
  ['encryption', /\/Encrypt\b/],
  ['signatures', /\/Sig\b|ByteRange\s*\[/],
  ['xfa', /\/XFA\b/],
];

function toLatin1String(input: Uint8Array | string): string {
  if (typeof input === 'string') return input;
  let out = '';
  // 分块拼接，避免超大 PDF 一次 String.fromCharCode 参数过长。
  const chunk = 0x8000;
  for (let i = 0; i < input.length; i += chunk) {
    out += String.fromCharCode.apply(
      null,
      Array.prototype.slice.call(input, i, Math.min(i + chunk, input.length)) as number[],
    );
  }
  return out;
}

/**
 * 扫描源 PDF 的文档级交互能力。扫描是保守的：只能证明“未发现”，不能证明“不存在”，
 * 因为对象流中的内容可能被压缩；因此它用于告警，不用于放行安全决策。
 */
export function scanPdfFeatures(input: Uint8Array | string): PdfFeatureScan {
  const raw = toLatin1String(input);
  const features: PdfFeature[] = [];
  for (const [feature, pattern] of FEATURE_PATTERNS) {
    if (pattern.test(raw)) features.push(feature);
  }

  const warnings: string[] = [];
  if (features.indexOf('acroform') >= 0 || features.indexOf('xfa') >= 0) {
    warnings.push(
      '源 PDF 含 AcroForm/XFA；copyPages 只复制页面与 widget 外观，文档级字段定义不会自动迁移，合并后字段会变“死框”。',
    );
  }
  if (features.indexOf('annotations') >= 0) {
    warnings.push('源 PDF 含 /Annots；跨文档复制时注释依赖对象引用，建议逐页核验后再保存。');
  }
  if (features.indexOf('attachments') >= 0) {
    warnings.push('源 PDF 含嵌入式附件；重新保存可能丢弃 /Names/EmbeddedFiles 树。');
  }
  if (features.indexOf('encryption') >= 0) {
    warnings.push('源 PDF 含 /Encrypt；本章节能力不处理加密文档，需先解密或走外部工具。');
  }
  if (features.indexOf('signatures') >= 0) {
    warnings.push(
      '源 PDF 含数字签名 /Sig 或 /ByteRange；任何重写都会使签名失效，保存后必须重新签署或改走外部签名工具。',
    );
  }

  const recommended: PdfProcessingRoute =
    features.indexOf('encryption') >= 0 || features.indexOf('signatures') >= 0
      ? 'external'
      : features.length === 0
        ? 'direct'
        : 'sidecar';

  return { features, warnings, recommended };
}

/** 生成增量更新检查清单，供 fill-form / annotation 更新路线复用。 */
export function planIncrementalUpdate(): IncrementalUpdatePlan {
  return {
    preserveBaseBytes: true,
    reuseObjectIds: true,
    chainPrevXref: true,
    regenerateTrailerId: true,
    steps: [
      '解析基类 PDF 的 startxref 与 /Prev 链，取最新一版 xref。',
      '只克隆需要修改的字段/注释字典，保留原对象号。',
      '追加修改后的对象，写入 PARTIAL xref，并让 /Prev 指向基类 startxref。',
      'trailer 复用 /Root，重新生成 /ID 的第二元素。',
      '保存后重新加载，断言基类字节仍是输出文件的前缀。',
    ],
  };
}

/** CJK 字体子集风险：帮助调用者在嵌入前决定是否准备 fontkit 与子集文件。 */
export function assessCjkFont(family: string): CjkFontAssessment {
  const normalized = family.toLowerCase();
  const cjk = /noto.*(cjk|sans|serif)|source han|思源|wqy|wenquanyi|simsun|simhei|microsoft yahei|pingfang|hiragino/.test(
    normalized,
  );
  const risk: CjkRisk = cjk ? 'high' : /[一-龥ぁ-んァ-ン]/.test(family) ? 'medium' : 'low';
  return {
    family,
    needsSubset: cjk || risk === 'medium',
    risk,
    guidance: cjk
      ? [
          'CJK 字体必须使用 fontkit 嵌入并子集化，否则文件容易膨胀到数十 MB。',
          '子集前先按实际文本裁剪字符，避免整字库嵌入。',
          '保存后重新加载并抽取文本，确认中文没有变成空字形。',
        ]
      : risk === 'medium'
        ? ['字体名含 CJK 字符，建议按实际文本子集化后再嵌入。']
        : ['拉丁字体可直接嵌入；如需压缩，仍建议子集化。'],
  };
}

/** SVG：当前不提供原生 drawSvg，给出可执行的转换路径而不是假装支持。 */
export function svgDrawingPlan(): SvgSupportPlan {
  return {
    nativeSvgDraw: false,
    guidance: [
      '先用 svgPath 把 path 的 d 属性解析为 PDF 路径操作。',
      '描边/填充样式需由调用方映射到 drawLine/drawRectangle/drawSvgPath。',
      '文本元素用 embedFont + drawText 单独绘制，不要用路径伪装的可访问文本。',
      '外链图片先下载并 embedPng/embedJpg，避免保存后出现断链。',
    ],
  };
}
