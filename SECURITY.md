# 安全政策

`pdf-lib-plus` 是 [pdf-lib](https://github.com/Hopding/pdf-lib) 的社区维护分支，
保留 MIT 许可，重点修复上游停止发布后遗留的解析与解码边界问题。安全是本仓库
存在的理由，因此漏洞报告优先级高于功能请求。

## 支持版本

| 版本 | 支持 |
| --- | --- |
| `1.20.x` | 是 |
| `1.19.x` | 是（仅接受安全修复） |
| 更旧的 `1.x` | 否，请升级后再复现 |

## 已承接的上游遗留问题与修复状态

下表只记录**本仓库已落地并有源码／回归测试依据**的修复。状态基于本仓库
`CHANGELOG.md` 与测试核验；issue / PR 编号沿用本仓库已有记录，本轮未逐条向上游
复核。本分支没有分配 CVE 编号，也不声称上游已确认、已采纳或已在上游发行版修复。
未列出的问题不代表不存在，仍欢迎按下方渠道报告。

### 解析 / 解码边界（上游遗留）

| 问题 | 上游编号（本仓库记录） | 状态 | 依据 |
| --- | --- | --- | --- |
| PDF 日期解析正则回溯（ReDoS） | #1773 | 已修复：线性解析器 + 长度上限 | `src/utils/strings.ts`；`tests/utils/parseDate.spec.ts` |
| JPEG marker 扫描越界读与死循环 | #1778 | 已修复：逐次边界检查、拒绝长度 < 2、尊重 `byteOffset` / `byteLength` | `src/core/embedders/JpegEmbedder.ts`；`tests/core/embedders/JpegEmbedderBounds.spec.ts` |
| xref 流 `/W` 字段宽度未校验 | 未记录上游编号 | 已修复：使用前校验宽度 | `src/core/parser/PDFXRefStreamParser.ts`；无独立回归测试 |
| 解码流缓冲无上限增长（解压炸弹） | 未记录上游编号 | 已修复：默认 64 MiB 上限 + 逐块累积检查 | `src/core/streams/DecodeStream.ts`、`src/core/streams/RunLengthStream.ts`；`tests/core/streams/RunLengthStream.spec.ts` |

### 长期未合并 PR 中的真实缺陷

| 问题 | 上游编号（本仓库记录） | 状态 | 依据 |
| --- | --- | --- | --- |
| SVG path `T` 命令二次反射控制点 | PR #1444 / issue #1443 | 已修复 | `tests/api/svgPath.spec.ts` |
| JPEG 嵌入持有带 offset 的 Buffer 视图 | PR #1273 | 已修复：写入侧存自有副本 | `tests/core/embedders/JpegEmbedderBufferView.spec.ts` |
| ES5 下自定义 Error 子类 `instanceof` 失效 | PR #1439 | 已修复：构造时恢复原型 | `tests/api/errors.spec.ts` |
| 声明包无副作用 | PR #1199 | 已修复：`sideEffects: false` | `package.json` |

### 表单与对象生命周期

| 问题 | 上游编号（本仓库记录） | 状态 | 依据 |
| --- | --- | --- | --- |
| `removeField()` 留下悬空 `/Annots` | #1784 / #1001 | 已修复：删除 widget 自身引用 | `docs/RELIABILITY.md`；表单回归测试 |
| `PDFRef` / `PDFName` 强引用池内存泄漏 | #1799 | 已修复：`WeakRef` + `FinalizationRegistry`，老运行时回落原行为 | `docs/RELIABILITY.md`；`scripts/verify-intern-memory.cjs` |

### 本分支后续可靠性修复（无上游编号）

脱敏残留孤儿流与 Form XObject 递归、`lenient` 缺头／截断恢复、`replaceText` 字体选项、
`numberToString` 负指数精度，均为本仓库审计修复，详见 `CHANGELOG.md` 与
`docs/RELIABILITY.md`。未声明为上游已报告问题。

## 报告渠道

按隐私需求自行选择，三条通道都进同一个待处理队列：

- **完全匿名**：<https://mox-site.pages.dev/security> —— 不需要账号，提交后返回
  一次性进度票据，可凭票据查询处理状态。请不要在公开 Issue 里贴 PoC。
- **GitHub 私密漏洞报告**：本仓库 *Security → Report a vulnerability*，适合希望
  直接关联 CVE / GHSA 的报告者（需要 GitHub 账号）。
- **行为准则投诉**：<https://mox-site.pages.dev/report> —— 与漏洞通道分开处理。

报告请尽量包含：受影响版本、最小可复现的 PDF 或输入、期望行为与实际行为、
以及你判断的影响面。无法提供样本时，描述触发路径也可以，我们会自行构造。

## 处理流程

1. 确认收件并登记，必要时向你追问复现细节。
2. 在隔离环境复现、定位到具体解析/解码路径，评估影响面。
3. 修复并补回归用例（含恶意输入样本），跑通 `yarn typecheck && yarn test && yarn build`。
4. 发布修复版本，在 CHANGELOG 记录，并按你的意愿致谢。

高危问题会优先排期，但本文件不承诺固定小时数的响应时限 —— 虚假的时限比
没有时限更糟。进度一律以票据或 PVR 里的真实状态为准。

## 供应链

- 依赖版本升级由 Dependabot 按月分组提 minor/patch PR（npm + GitHub Actions），合并前必须过 CI；major 人工评估。
- `package.json` 的 `resolutions` 固定了三个 `@types/*` 包，因为工具链使用
  TypeScript 3.9，新版类型声明无法解析。升级它们必须同步升级构建链并全量验证。
- CI 有密钥扫描（`.github/workflows/secret-scan.yml`，规则自带自测），GitHub 仓库侧也已开启原生 secret scanning。
- 密钥、token 一律走 CI Secrets，不进仓库；不要往 Issue 里贴真实凭据。
- 本仓库**未启用** Dependabot alerts / 依赖漏洞告警，也没有 SBOM 或依赖签名校验。发现依赖漏洞请通过上方私密渠道报告；本文件不承诺固定小时数的响应时限。
- npm 包通过 `v*` tag 触发 GitHub Actions 发布，启用
  `id-token: write` 与 `npm publish --provenance --access public`。

完整政策与协调披露说明见 <https://mox-site.pages.dev/security>。
