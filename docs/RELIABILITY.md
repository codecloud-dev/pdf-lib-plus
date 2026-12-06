# 可靠性维护说明（1.20.0）

`pdf-lib-plus` 继续保持公开 API 与 MIT 许可不变。本文件只记录**本仓库已落地并有
测试或源码依据**的修复；上游 issue / PR 编号沿用仓库已有记录，未逐条向上游复核。
没有 CVE 编号，也不声称上游已确认或已在上游发行版修复。

## 1. `removeField()` 不再留下悬空 `/Annots`

上游 #1784 / #1001：表单编辑流程里 `removeField()` 曾把 `/AP/N` 外观流引用当成
页面 `/Annots` 中的 widget 引用，导致：

- 页面注解数组保留不再存在的间接对象；
- save → reload 后出现悬空引用；
- 同名字段重建时出现 “A field already exists...” 或幽灵标注；
- 反复导入导出文件体积膨胀。

本版在 `PDFForm.removeField()` 中改用 widget 注解字典自身的间接引用：

```ts
const widgetRef = this.doc.context.getObjectRef(widget.dict);
```

删除后页面 `/Annots` 与文档上下文同步清理。回归测试覆盖：删除前引用存在、
删除后引用消失、同名重建成功、save/load 后所有 annot 引用可 lookup。

## 2. `PDFRef` / `PDFName` 不再永久占用内存

上游 #1799：这两个对象要求相同 key 返回相同实例，因为 `PDFContext` 和
`PDFDict` 用对象 identity 作为 Map key。原实现使用模块级强 `Map`，在长生命周期
Node 服务里加载大量 PDF 后堆内存持续上涨。

本版新增 `src/utils/intern.ts`，用 `WeakRef` + `FinalizationRegistry` 保存池：

- 文档还活着时，`PDFRef.of(1)` / `PDFName.of('Type')` 仍返回同一个实例；
- 文档被丢弃后，池里的弱引用不阻止 GC；
- 晚到的 finalizer 不会误删已经替换的新实例；
- 不支持 WeakRef 的老运行时自动回落到原强池，不改变 API。

真实 GC 验证：

```bash
yarn build:cjs
node --expose-gc scripts/verify-intern-memory.cjs
```

预期输出：

```text
weak intern pool: 1000/1000 dropped PDFName/PDFRef objects collected
live identity lookups still return the same instances
```

## 3. 脱敏不再残留字节级证据（1.19.1）

`redactText()` / `removeTextContaining()` 重建内容流后，立即 `context.delete()`
旧的 `/Contents`（含数组分支）和 Form XObject 流 ref，保存后的 PDF 不再残留被删
文字的压缩字节。回归测试 `tests/api/redaction-leak.spec.ts` 逐个解码流验证。

同时 `extractText()` / `searchText()` / `redactText()` 会有界递归 `/Fm0 Do` 引用的
Form XObject，保留各自 `/Resources` 与累计坐标变换，避免对 Word / 打印驱动常见
结构静默返回 0。

## 4. `lenient` 恢复与 `replaceText` 字体选项（1.19.4）

- `load(bytes, { lenient: true })` 对缺少 `%PDF` 头的文档先补标准头再解析，记录
  `missing %PDF header`；对尾部截断文档按最后一个完整 `endobj` 逐层回退重试，
  成功后记录 `recovered truncated file`，返回 `{ doc, warnings }`。
- `page.replaceText(q, r, { font, size })` 可传已嵌入字体，替换中文等非 WinAnsi
  字符不再受默认 Helvetica 限制；默认字号不再硬取命中矩形高度。

回归测试：`tests/api/distribution-and-lenient.spec.ts`，import 指向 `src/index`。

## 5. `numberToString()` 负指数精度（1.19.5）

`1e-7` 此前用浮点乘除还原，会写出 `0.00000009999999999999999` 到 PDF 内容流；
现改为十进制字符串移位展开，写出 `0.0000001`。正指数沿用既有序列化口径不变。
回归测试：`tests/utils/numberToString.spec.ts`，import 指向 `src/utils/numbers`。

## 已验证

本轮（1.20.0）真实运行：

```bash
yarn typecheck                    # EXIT=0
yarn test                         # 74 suites / 683 tests, EXIT=0
(cd <仓库> && npm pack --dry-run)  # 1014 文件 / 1.6 MB tarball, EXIT=0
```

历史发布时的真实运行记录（1.18.4，数值随机器负载波动，不代表本轮重跑）：

```text
yarn lint / yarn build（cjs / es / esm / umd / ts3.4 d.ts）
node --expose-gc scripts/verify-intern-memory.cjs
node examples/text-extraction.cjs
node scripts/benchmark.cjs 200
npm pack --dry-run（1577 文件 / 3.1 MB tarball）
```
