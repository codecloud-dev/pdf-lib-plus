# 端侧 / 离线 PDF 处理：隐私本地化与可靠性清单

> 面向在浏览器、移动端、离线环境或隐私敏感场景使用 pdf-lib-plus 的开发者。本文说明为什么它适合端侧处理、如何做到数据不出设备，以及本 fork 已落地的可靠性修复清单。
>
> 对应源码：`CHANGELOG.md`、`docs/RELIABILITY.md`、`src/index`。

## 1. 为什么适合端侧 / 离线

pdf-lib-plus 是 `pdf-lib` 的社区维护 fork，**保持原公开 API 与 MIT 许可**。它有几个天然适合端侧的属性：

- **纯 JS 实现**：读写 PDF 不依赖任何原生模块、不走网络，可在浏览器、Web Worker、Node、React Native 等环境运行；
- **无服务端往返**：文档字节全程在进程内，浏览器里可直接在用户设备上完成合并 / 表单填写 / 脱敏 / 增量保存；
- **离线可用**：不调用外部服务，飞机上、内网、隔离环境都能跑。

对隐私敏感场景（合同、病历、证件），「文件不上传」本身就是最强的数据保护——配合端侧加密存储（如 mox-id 的零知识同步），可做到端到端数据不出设备。

## 2. 端侧处理路线选择：`pdfCapabilityAdvisor`

端侧往往缺少服务端的大工具链，所以本 fork 把「哪些操作会静默丢数据」变成**前置告警**，让 App 在用户设备上就能给出正确路线（见 `CHANGELOG.md` 1.21.x）：

- `scanPdfFeatures()` 扫描 `/AcroForm`、`/XFA`、`/Annots`、`/EmbeddedFile`、`/Encrypt`、`/Sig` + `/ByteRange`，在 `copyPages` / merge 前提示字段变「死框」、注释 / 附件丢失、加密文档需外部工具；
- 含**数字签名**的文档处理路线改为 `external`：明确告警「签名会失效、必须重新签署或走外部工具」，不把签名文档静默送进会破坏签名的直接改写路径；
- `planIncrementalUpdate()` 给出增量更新清单：必须保留基类字节、复用对象号、`/Prev` 链、`/ID` 重生成为——端侧按清单做可规避整文件重写；
- `assessCjkFont()` / `svgDrawingPlan()` 明确 CJK 子集风险与 SVG 转换路线，不伪装原生 SVG 支持。

端侧 App 的正确用法：先 `scanPdfFeatures()`，按返回的告警决定「直接改 / 增量改 / 转 external 外部工具」，避免用户以为改好了、实际字段已成死框。

## 3. 隐私本地化：脱敏必须「字节级干净」

`redactText()` / `removeTextContaining()` 重建内容流后，立即 `context.delete()` 旧的 `/Contents`（含数组分支）与 Form XObject 流 ref——**保存后的 PDF 不再残留被删文字的压缩字节**（回归测试 `tests/api/redaction-leak.spec.ts` 逐个解码流验证）。

这点对端侧隐私至关重要：只在画面上盖黑框、底层字节还在，等于没脱敏。本 fork 保证输出文件本身不含被删内容，可直接本地留存或分享。

同时 `extractText()` / `searchText()` / `redactText()` 会有界递归 `/Fm0 Do` 引用的 Form XObject，保留各自 `/Resources` 与累计坐标变换，避免对 Word / 打印驱动常见结构静默返回 0——端侧处理真实世界文档时这很常见。

## 4. 可靠性修复清单（均有源码 / 测试依据）

见 `docs/RELIABILITY.md`，本 fork 已落地并有回归测试：

| 修复 | 问题 | 修复要点 | 版本 |
| ---- | ---- | -------- | ---- |
| `removeField()` 悬空 `/Annots` | 用 `/AP/N` 当 widget 引用，删除后留悬空引用、幽灵标注、文件膨胀 | 改用 widget 注解字典自身的间接引用 `getObjectRef(widget.dict)` | 1.20.0 |
| `PDFRef` / `PDFName` 内存泄漏 | 模块级强 Map 在长生命周期 Node 服务里堆内存持续上涨 | `src/utils/intern.ts` 用 `WeakRef` + `FinalizationRegistry`，老运行时回落强池 | 1.20.0 |
| 脱敏字节级残留 | 重建内容流后旧字节仍在 | `context.delete()` 旧 `/Contents` 与 Form XObject 流 | 1.19.1 |
| `lenient` 恢复 | 缺 `%PDF` 头 / 尾部截断文档无法加载 | 补标准头、按最后完整 `endobj` 回退重试，返回 `{ doc, warnings }` | 1.19.4 |
| `replaceText` 字体选项 | 中文等非 WinAnsi 字符受默认 Helvetica 限制 | 可传已嵌入字体 `{ font, size }` | 1.19.4 |
| `numberToString()` 负指数精度 | `1e-7` 写成 `0.00000009999999999999999` | 十进制字符串移位展开，写出 `0.0000001` | 1.19.5 |
| 页树环栈溢出 / 对象流 offset 越界 / RunLength 解压炸弹 | 三处可复现漏洞 | 环检测、offset 校验、解压上限，9 条回归测试 | 1.20.1 |
| 增量保存链 | 连续两次 `save({incremental:true})` 字节保留未覆盖 | `tests/api/incremental-chain.spec.ts` 验证三版字节与重载正确 | 1.20.1 |
| 数字签名保护 | 签名文档被直接改写破坏签名 | `signatures` 特征识别 + `external` 路线 | 1.21.1 |

## 5. 端侧工程建议

- **解析不可信文件先开 `lenient: true`**：端侧常收到截断 / 损坏文件，`load()` 返回 `warnings` 逐条提示，比直接抛错更稳。
- **大文件放 Web Worker**：PDF 解析 / 重写是 CPU 密集，端侧主线程会卡顿，丢到 Worker 保持 UI 流畅。
- **增量保存优于全量重写**：需要多次修改时走 `save({ incremental: true })`，保留基类字节、省带宽、降低写坏风险。
- **脱敏后即 `delete()` 旧流**：不要把脱敏当成「覆盖」，确认底层字节被删再落盘。
- **签名文件一律 external**：端侧没有 CA 与重签工具，别试图直接改签名文档。
- **依赖尽量锁定**：fork 保持公开 API 不变，升级时关注 `CHANGELOG.md` 的可靠性条目即可。

> 一句话：pdf-lib-plus 用纯 JS 把 PDF 处理留在用户设备上，配合 `pdfCapabilityAdvisor` 的前置告警和字节级脱敏，既保护隐私又避免静默丢数据；上面每个修复都有测试兜底，端侧可放心用。
