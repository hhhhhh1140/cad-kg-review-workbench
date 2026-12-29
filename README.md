# 图析 · Engineering Agent（2D / 3D CAD 智能审图 · IOF/QUDT 工程本体 · 受控自迭代工作台）

<p>
  <a href="https://hhhhhh1140.github.io/cad-kg-review-workbench/"><strong>🌐 在线体验工作台 (GitHub Pages)</strong></a>
  &nbsp;·&nbsp;
  <a href="CHANGELOG.md">📋 版本变更日志 (v2.3.0)</a>
  &nbsp;·&nbsp;
  <a href="docs/sample/flange-housing.pdf">📄 示例样图 PDF（法兰轴承座）</a>
  &nbsp;·&nbsp;
  <a href="kg/viewer/index.html">🕸️ 离线独立图谱浏览页</a>
</p>

> **纯本地离线运行 · 密钥仅存浏览器 · 确定性工程规则 + 国际标准本体 + 本地 MCP / 混合 RAG + 受控自迭代闭环**
>
> 本工作台整合 **2D 六阶段矢量/OCR 解析与全量 ISO 286-1 (`0.1 μm`) 审图引擎**、**3D STEP B-Rep 几何与 DFM 审查引擎**、**L1–L4 模块化工程本体（对齐 IOF Core / BFO 2020 + QUDT v2.1 + PROV-O）**、**本地双模 MCP Server 与纯 NumPy BGE-small-zh 混合 RAG**、**四层本地记忆工程与五重真隔离沙箱自迭代** 以及 **Demo Studio 客户演示后台配置**。

---

## 一、v2.3.0 核心能力全景

### 1. 2D 工程图深度审核与尺寸链计算 (`docs/review-engine.js`)
- **完整 ISO 286-1 / GB/T 1800.1–1800.2 公差带引擎**：覆盖 `0~500 mm`、`IT01~IT18` 与全部基本偏差代号 `a–z` / `A–Z`，自动继承 `GB/T 1804` 未注线性及角度公差。
- **22 条确定性 2D 规则 + 9 条企业 DRB 本体规则**：新增公制螺纹螺距/盲孔深径比审查（`R-DIM-04`）、更改栏目标图面落地核对（`R-DIM-05`）、GD&T 基准框禁用字母与修饰符规则（`R-GDT-04`），贯彻 `UNKNOWN ≠ PASS` 零假阳性防线。
- **工程工具箱**：支持跨图轴—孔极限配合校核（`GB/T 1800.2`）、同图号跨版本语义差异复审（`Semantic Diff` + 依赖索引重检）与 **1D 尺寸链公差叠加计算器（极值法 + RSS 3σ + 方差贡献 %）**。

### 2. 3D STEP B-Rep 拓扑解析与 2D / 3D / DFM 三源对账 (`docs/step-analyzer.js`)
- 纯浏览器/Node 端解析 AP203/AP214/AP242 STEP 文件（兼容 Inventor / NX / SolidWorks 弧度与角度自动识别），支持 10 MB 级装配件毫秒级解析。
- 自动分离多实体、利用法向 `same_sense` 区分 **内孔** 与 **外凸台/立柱**（计算 `L/D` 与 `H/D`）、`O(N)` 反向平面对 **壁厚分布直方图分析**、**X/Y/Z 多轴拔模角与侧抽芯滑块分析**、**多实体 AABB 空间重叠检测**。
- 内置 `R-3D-01` ~ `R-3D-10` 共 10 条 3D/DFM 审查规则、**3D-to-3D 跨版本对比**、**模具 DFM PPTX 解析对账**，并提供 **3 模式交互 3D 画布**（CAD 线框 / 🔥 DFM 拔模侧孔热图 / 🔵 内孔 vs 🟢 凸台）。

### 3. L1–L4 模块化工程本体（IOF Core / BFO + QUDT v2.1）(`kg/modules/`, `docs/ontology-kg.js`, `docs/kg-explorer.js`)
- 将本体重构为四层可复用包：`L1 工业核心层`、`L2 通用工程域`、`L3 电机与模具行业层`、`L4 企业专有层`（40 类 · 46 关系 · 265 实体 · 382 边 · 0 孤儿节点）。
- 100% 映射 `iof_uri` 与 `bfo_uri`，集成 **QUDT v2.1**（14 标准单位 · 13 物理量纲 · 跨量纲换算防呆护栏）。
- 自动编译输出标准 **JSON-LD**（`kg/data/unified_kg_v2.json`）与 **W3C OWL 2 / RDF Turtle**（`kg/data/industrial_ontology_v2.ttl`），前端图谱支持 L1–L4 过滤、三向原图定位与一键导出 `.ttl` / `.json`。

### 4. 四层本地记忆工程与五重真隔离沙箱自迭代 (`kg/memory/`, `kg/evolve_ontology.py`, `docs/memory-engine.js`)
- **四层记忆架构**：工作记忆（当前会话）· 情景记忆（历史判例召回，非阻塞参考）· 语义记忆（厂商别名/同义词库）· 程序记忆（人工复核、对立裁定冲突双冻结与 90 天时效衰减偏离日志）。
- **受控演进闭环（OCP）**：自动捕获本体/QUDT 缺口 → 聚类生成标准化 OCP 提案 → **独立临时目录跑通五重真隔离沙箱**（补丁应用 + 严格编译/悬空边拦截 + 沙箱 JS 同步盲测 + 行为生效实测 + Diff 与 `SHA-256` 哈希锁定）→ 专家人工签批后原子发版。

### 5. 本地双模 MCP Server、纯 NumPy BGE 混合 RAG 与三协议问答 (`kg/mcp_server.py`, `kg/dense_retriever.py`, `docs/llm-assistant.js`)
- **双模 MCP JSON-RPC 2.0**：支持 HTTP `/mcp` 与 `--stdio`，挂载 7 个受控工具（全库混合检索、多跳图谱遍历、ISO 286 单次组合配合精算、1D 尺寸链、情景记忆、演进状态查询、受控候选缺口提报）与 3 个只读资源。
- **纯本地混合 RAG（1,210 条语料）**：零 PyTorch/ONNX 依赖纯 NumPy 运行本地 `BAAI/bge-small-zh-v1.5`（1-Hop KG 邻边增强 + 结构化硬过滤前置 + RRF 融合 + 双信号含空格拆词语义否决门控），静态页离线自动降级为 `browser_local` 同契约检索。
- **规则发布清单强治理**（`kg/modules/rule_release_manifest.json`）：仅已批准且获生产授权的企业规则可触发阻断，未发布规则严格以待审提醒展示。

### 6. Demo Studio 客户演示后台 (`kg/demo_config.json`, `start_workbench.py`)
- 内置 3 套一键预设与 URL 快速切换，解决复杂工程能力对外展示过载问题：
  - `?mode=client`：**客户精选展示**（默认仅亮出最成熟的 4 大核心页签，隐藏底层日志与工程调试按钮）
  - `?mode=memory`：**本体与自迭代专题**（核心 4 页 + 记忆/沙箱审批闭环）
  - `?mode=full`：**工程师完整模式**（展开全部 9 页签与四级模糊图兜底救援）
- 支持客户品牌抬头定制、投屏极简隐藏后台按钮（按 `Alt+Shift+D` 或连点左上角 Logo 3 次唤出）。

---

## 二、快速开始

### 1. 本地启动工作台（推荐，含记忆持久化与演示后台 API）

```bash
python3 start_workbench.py --port 8176
```

启动后访问：
- 客户精选模式：<http://127.0.0.1:8176/?mode=client>
- 本体与自迭代专题：<http://127.0.0.1:8176/?mode=memory>
- 工程师完整模式：<http://127.0.0.1:8176/?mode=full>

### 2. 本体编译校验、自迭代 CLI 与自动化盲测

```bash
# 重新编译 L1-L4 本体并生成 JSON-LD + OWL/RDF Turtle，再执行全量校验
python3 kg/build_v2_kg.py && python3 kg/validate_v2.py

# 运行 18 项 Track-B 无偏回归盲测（要求 Node.js >= 20）
node scripts/evaluate.mjs --track-b

# 运行标准样图 Ground-Truth 精度评测（Precision / Recall / F1 / IoU）
node scripts/evaluate.mjs docs/sample/flange-housing.pdf docs/sample/flange-housing.json

# CLI 体验 3D STEP 分析与 DFM 审查
node scripts/evaluate.mjs --step path/to/part.stp --dfm path/to/dfm.pptx

# 运行全套审图/治理专项回归、混合 RAG 泛化基准与 7 维全栈评测
node scripts/test_review_regression.mjs
python3 scripts/test_audit_regression.py
python3 scripts/test_rag_generalization.py
python3 scripts/run_full_eval.py --dry-run-live

# 以独立 MCP stdio 模式挂载到外部 Agent 客户端
python3 kg/mcp_server.py --stdio

# CLI 体验受控本体自迭代（聚类提案 → 沙箱门禁验证）
python3 kg/evolve_ontology.py propose
python3 kg/evolve_ontology.py list
```

---

## 三、目录结构

```text
cad-kg-review-workbench/
├── docs/                       # GitHub Pages 静态部署与工作台前端
│   ├── index.html              # 主工作台（双栏审图 / 9大页签 / AI问答抽屉 / 3大弹窗）
│   ├── app.js                  # 状态管理、三向联动、Demo Studio 渲染控制
│   ├── recognition.js          # 六阶段 CAD 矢量解析 + 清晰度诊断 + CV 锐化 + 局部 3× OCR
│   ├── review-engine.js        # 五层 EDM + ISO 286-1 公差带 + 22条2D规则 + 1D尺寸链
│   ├── step-analyzer.js        # 3D STEP B-Rep 解析 + 拔模/壁厚/孔柱 DFM + 3D Diff + Canvas视口
│   ├── ontology-kg.js          # V2.1 L1-L4 本体运行时 + QUDT 换算 + JSON-LD/TTL 导出
│   ├── kg-explorer.js          # vis-network 融合式交互图谱（含 L1-L4 与 IOF/QUDT 检视）
│   ├── memory-engine.js        # 四层记忆召回、本体缺口捕手与 OCP 审批前端引擎
│   ├── llm-assistant.js        # 多协议大模型审图对话（注入 2D/3D/本体/历史判例上下文）
│   ├── style.css               # 响应式样式与客户纯净投屏样式
│   ├── sample/                 # 内置公开演示样图（PDF / WebP / Ground-Truth JSON）
│   └── vendor/                 # 本地离线依赖（PDF.js、Tesseract.js、vis-network）
├── kg/                         # L1-L4 工程本体、本地 MCP/RAG、记忆存储与演进管线
│   ├── modules/                # l1~l4 模块化源码 + rule_release_manifest.json 发布清单
│   ├── schema/                 # ontology_v2.schema.json (V2.1 Schema 契约)
│   ├── data/                   # unified_kg_v2.json、industrial_ontology_v2.ttl、bge_doc_embeddings.npz
│   ├── memory/                 # 四层本地记忆文件（情景判例 / 语义别名 / 程序反馈 JSONL）
│   ├── candidates/proposals/   # 已通过沙箱门禁验证的 OCP 本体变更提案
│   ├── reports/                # 自动化校验与评测报告（JSON / Markdown）
│   ├── viewer/                 # 离线独立 HTML 知识图谱浏览页
│   ├── demo_config.json        # Demo Studio 客户演示后台持久化配置
│   ├── mcp_server.py           # 双模 MCP JSON-RPC 2.0 服务与混合 RAG 引擎
│   ├── dense_retriever.py      # 纯 NumPy 本地 BGE-small-zh 稠密检索编码器
│   ├── build_v2_kg.py          # 模块化本体编译与 TTL 导出脚本
│   ├── validate_v2.py          # 本体结构、IOF/BFO 对齐、QUDT 与连通性校验脚本
│   └── evolve_ontology.py      # OCP 聚类、五重真隔离沙箱门禁与 SHA-256 审批发版引擎
├── scripts/                    # 评测、抗过拟合压测与专项回归测试套件
├── start_workbench.py          # 本地统一网关（静态托管 + MCP / Memory / Ontology / Demo API）
├── CHANGELOG.md                # 语义化版本变更日志
└── README.md                   # 项目总览文档
```
