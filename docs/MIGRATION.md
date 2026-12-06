# 迁移指南（1.19.5 → 1.20.0）

## 结论先说

**没有破坏性改动。** 1.20.0 只收口安全文档、可靠性文档、路标与发布配置，
运行时代码与 1.19.5 完全相同。公开 `PDFDocument` / `PDFPage` / 表单 / 图片 /
嵌入字体 API 的签名保持不变，无需改业务代码即可升级。

从更早的 `1.18.x` 升级到 `1.19.x` 时，请留意下方「行为变化清单」。

## 安装

```bash
npm install @codecloud-dev/pdf-lib-plus@1.20.0
# 或
yarn add @codecloud-dev/pdf-lib-plus@1.20.0
```

如果还在用未发布的 `pdf-lib-plus`（无 scope）或上游 `pdf-lib` 的旧安装命令，
请先改成 scoped 包：

```diff
- import { PDFDocument } from 'pdf-lib';
+ import { PDFDocument } from '@codecloud-dev/pdf-lib-plus';
```

> `1.18.0` / `1.18.1` 从未发布到 npm。真正可从 registry 安装的版本从
> `1.18.2` 开始。

## 行为变化清单

| 变化 | 版本 | 影响与应对 |
| --- | --- | --- |
| `load(bytes, { lenient: true })` 返回 `{ doc, warnings }` | 1.19.0+ | 旧代码若直接把返回值当 `PDFDocument` 用会失败，改为 `const { doc, warnings } = await PDFDocument.load(...)` |
| `replaceText(q, r, { font, size })` 可传字体选项，默认字号不再硬取命中矩形高度 | 1.19.1+ | 非 WinAnsi 字符需显式传入已嵌入 `font`；需要固定字号时显式传 `size` |
| `redactText()` / `removeTextContaining()` 重建内容流并物理删除旧流 | 1.19.1+ | 保存后的 PDF 字节变化；以精确字节比对的基线需重新生成 |
| `numberToString()` 对负指数极小数字改为十进制字符串展开 | 1.19.5 | `1e-7` 现在写出 `0.0000001`，不再写出 `0.00000009999999999999999`；PDF 字节会变，正指数序列化口径不变 |
| `exports` 条件顺序修正、发布包排除 `*.map` | 1.19.3 | 带 `browser` 条件的打包器不再命中 UMD 预打包产物；source map 仍可从 CDN 获取 |

## 可选：使用 1.19.x 新增能力

```ts
import {
  PDFDocument,
  StandardFonts,
  extractText,
  extractTextFromPage,
  removeTextContaining,
} from '@codecloud-dev/pdf-lib-plus';

const result = await PDFDocument.load(bytes, { lenient: true });
const doc = result.doc;
const warnings = result.warnings;
const page = doc.getPages()[0];

const lines = extractTextFromPage(page);
const text = extractText(page);
const removed = removeTextContaining(page, 'SECRET');
await page.replaceText('SECRET', 'REDACTED', {
  font: await doc.embedFont(StandardFonts.Helvetica),
  size: 12,
});
```

`PDFPage` 也提供实例方法：

```ts
page.extractText();
page.extractTextLines();
page.extractTextRuns(); // 带坐标的文本片段
page.searchText(query); // 可画框矩形
page.redactText(query); // 删字形 + 覆盖框 + 物理删除旧流
```

详细说明见 [TEXT_EXTRACTION.md](TEXT_EXTRACTION.md)、[RELIABILITY.md](RELIABILITY.md)。

## 升级后验证

```bash
yarn typecheck
yarn test        # 74 suites / 683 tests
yarn build
```

中文提取回归需要 `@pdf-lib/fontkit` 与仓库内
`assets/fonts/source_hans_jp/SourceHanSerifJP-Regular.otf`，测试已覆盖
`save → load` 后的 Flate ToUnicode CMap 路径。

## 已知边界

文本提取是内容流解释，不是完整版面还原。若你的业务依赖精确换行、旋转文本、
无 ToUnicode 的 CID 字体或逐字脱敏，请先按
[TEXT_EXTRACTION.md](TEXT_EXTRACTION.md) 的边界做验证，不要把整段算子删除误当
成安全脱敏。
