# Changelog

All notable changes to **cad-kg-review-workbench (图析 · Engineering Agent)** are documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/), and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

---

## [v2.3.0] - 2026-12-29

### Added

#### 1. 本地双模 MCP Server 与纯 NumPy BGE-small-zh 混合 RAG (`kg/mcp_server.py`, `kg/dense_retriever.py`, `start_workbench.py`)
- 新增零外部 SDK 依赖的 **MCP JSON-RPC 2.0 服务端**（支持 HTTP `/mcp`、REST `/api/mcp/*` 与 `--stdio` 双模式），提供 **7 个受控工具**（`search_knowledge_base`、`query_kg_neighbors`、`lookup_iso286_tolerance`、`calc_tolerance_stackup`、`search_episodic_memory`、`get_ontology_evolution_status`、`propose_ontology_gap`）与 **3 个只读资源**，其中唯一写工具严格限写候选反馈池、禁止直改本体。
- 新增 **纯 NumPy 本地稠密检索编码器**（`kg/dense_retriever.py`，零 PyTorch / ONNX 依赖，与 PyTorch 余弦精度等价 `1.000000`），加载本地 `BAAI/bge-small-zh-v1.5` 权重并配套 `1.09 MB` `float16` 磁盘增量缓存（`kg/data/bge_doc_embeddings.npz`，冷启动 `~14 ms`，单次查询 `~27 ms`）。
- 构建 **1,210 条混合语料索引**（`RLock + 不可变 _IndexSnapshot` Copy-On-Write 线程安全加载），采用去样板文本 + **1-Hop KG 图谱邻边增强** + **结构化硬过滤前置**（标准体系/主号/版次、名义直径、玻纤配比、独立短代号防向量越权）+ **RRF (`k=25`) 融合** + **双信号抗噪门控（含空格拆词近域语义否决）**。

#### 2. 三协议 Agentic Tool Calling 与真机联调加固 (`docs/llm-assistant.js`)
- 升级右侧大模型审图问答支持 **OpenAI / Gemini / Anthropic** 原生多轮 Function Calling（默认 5 轮编排、可折叠工具调用追踪卡片、超轮汇总单工具保留 3,500 字符完整证据、无工具模型自动降级前置 RAG、纯静态页自动切换 `browser_local` 1-Hop KG 同契约检索）。
- 基于真实大模型 API（SiliconFlow `deepseek-ai/DeepSeek-V4-Pro`）端到端联调加固：`lookup_iso286_tolerance` 兼容 `"H7/h6"` 组合配合单次入参、大小写互换纠偏与单传 `hole_zone`/`shaft_zone`；`search_knowledge_base` 明确默认全库检索引导；空格分词近域负例工具层零误报拦截。

#### 3. 审图合规治理与五重真隔离沙箱升级 (`docs/review-engine.js`, `docs/ontology-kg.js`, `kg/evolve_ontology.py`, `kg/modules/rule_release_manifest.json`)
- **规则发布清单强治理**：新增 `kg/modules/rule_release_manifest.json`，构建期同步真实治理元数据（`approval_status`、`release_status`、`authorization_level`、版本与签发时间），未正式发布企业规则仅作为 `advisoryOnly` 待审提醒，绝不自动触发 `REJECT_NEEDS_FIX`。
- **审图引擎与作用域加固**：升级 `0.1 μm (×10000)` 无损整型公差算术；强化上下偏差/单位/堆叠/倒置偏差解析与严格 `Ra` 上限校验（拒绝把 `Rz/Rq`/下限误判为 `Ra`）；未解析尺寸与抽取不全阻断自动签审；细粒度偏离放行与人工判定绑定单审核项 `issueKey`、图纸指纹、版次与坐标（变更或超期自动标 `staleDecision` 失效）；企业归属与主身份严格由受控标题栏确立，不被文件名或普通尺寸污染；严格区分 `resolveMaterialGradeStrict()` 与模糊检索匹配。
- **五重真隔离演进沙箱**：`kg/evolve_ontology.py` 升级为 `Gate 0` 补丁 → `Gate 1` 严格编译/悬空边与幽灵别名拦截 → `Gate 2` 沙箱 JS 同步与 Track B 18 项盲测（缺 Node 强阻断 `SANDBOX_BLOCKED`）→ `Gate 2.5` 沙箱运行时行为生效实测 → `Gate 3` Diff 与 `SHA-256` 防篡改校验；新增人工裁定对立冲突双冻结与 90 天过期衰减归档。

#### 4. 全栈评测、抗过拟合压测与专项回归套件 (`scripts/`)
- 新增 7 维全栈自动化评测（`scripts/run_full_eval.py`）、Live LLM/Oracle 评测（`scripts/run_live_llm_eval.py`）、反过拟合与沙箱对抗压测（`scripts/run_adversarial_eval.py`）、审图与治理专项单测（`scripts/test_review_regression.mjs`、`scripts/test_audit_regression.py`）以及未见泛化/近域负例消融基准（`scripts/test_rag_generalization.py`）。

### Verified
- `node scripts/test_review_regression.mjs`: **6/6 PASS** · `python3 scripts/test_audit_regression.py`: **5/5 PASS**。
- `python3 scripts/test_rag_generalization.py`: `Unseen-12` Recall@5 **100.0%** / Top-1 **75.0%** / MRR **0.861** (`26.7 ms`)；`NearDomain-12` **12/12** 拒答（0 误报）；`Pairs-8` **8/8**；`Frozen-S2` Recall@5 **91.7% (22/24)** / 远域 **10/10** / 冲突陷阱 **6/6 (0%)**。
- `python3 scripts/run_full_eval.py --dry-run-live`: **7/7 ALL DIMENSIONS PASSED**（`8.99 s`；D7 为确定性 Oracle 干跑）。
- 本地浏览器端到端真机联调（SiliconFlow `deepseek-ai/DeepSeek-V4-Pro`）：握手 `1.75 s`，Test 1 耗时 `58.0 s → 25.6 s`（-56%），Test 2 近域负例工具层 0 误放行，Test 3 多跳图谱展开 100 条关系边与情景判例联动通过。

---

## [v2.0.0] - 2026-12-18

### Added

#### 1. 2D CAD 审图与尺寸链引擎升级 (`docs/review-engine.js`)
- 完整实现 **ISO 286-1 / GB/T 1800.1–1800.2** 公差带查表与计算引擎（`0~500 mm`、`IT01~IT18`、全基本偏差 `a–z` / `A–Z` 及常用优先公差带精确覆盖）。
- 新增 `GB/T 1804` 未注线性与角度公差自动继承（在 EDM 层自动推导 `effectiveMinLimit` / `effectiveMaxLimit`）。
- 新增 3 条确定性 2D 工程规则：
  - `R-DIM-04`（`GB/T 193 / 197`）：公制螺纹螺距合法性、6H/6g 精度及盲孔攻丝深径比审查。
  - `R-DIM-05`（`GB/T 10609.1`）：更改栏「更改为/变更为 X」目标在图面真实落地核对。
  - `R-GDT-04`（`GB/T 1182-2018`）：GD&T 基准框禁用字母（`I/O/Q`）、重复基准、超 3 级基准及形状/跳动公差非法修饰符 `Ⓜ/Ⓛ` 审查。
- 新增 **1D 尺寸链公差叠加计算器**（`evaluateToleranceStackup`）：采用微米级整数运算同步输出极值法（Worst-Case）与统计法（RSS 3σ）封闭环及方差贡献百分比排名。
- 为每次审核补充 `runMeta`（确定性 FNV-1a 文档指纹 `docFingerprint`、引擎版本号、耗时）与 `dependencyIndex`（驱动跨版本精确重检）。

#### 2. 3D STEP B-Rep 解析与 DFM 审查升级 (`docs/step-analyzer.js`)
- 新增纯本地 **STEP (AP203/AP214/AP242) B-Rep 拓扑解析器**，支持自动识别弧度/角度单位（兼容 Inventor / NX / SolidWorks）及多实体装配结构。
- 基于 `ADVANCED_FACE.same_sense` 法向自动聚类区分 **内孔** 与 **外凸台/立柱**，计算轴向长度与 `L/D`、`H/D` 细长比。
- 新增 `O(N)` 反向平面对 **壁厚分布分析**（最小、P10、中位名义、P90、最大、均匀度比值及 5 档直方图）。
- 新增 **X / Y / Z 多轴拔模角与侧抽芯滑块分析**，及多实体 AABB 空间重叠干涉检测。
- 新增 `R-3D-07` ~ `R-3D-10` 共 4 条深度 3D/DFM 规则（总计 10 条 `R-3D-01`~`R-3D-10`），新增 `compareStepModels` 3D 跨版本对比，以及支持 3 种着色模式（CAD 线框 / DFM 拔模侧孔热图 / 内孔 vs 凸台）的交互式 3D Canvas 视口。

#### 3. L1–L4 模块化本体架构（IOF Core / BFO + QUDT v2.1）(`kg/modules/`, `kg/build_v2_kg.py`, `kg/validate_v2.py`)
- 将单体本体重构为 **L1 工业核心层 / L2 通用工程域 / L3 电机与模具行业层 / L4 企业专有层** 四个独立模块包（40 类 · 46 关系 · 265 受控实体 · 382 边 · 0 孤儿节点）。
- 100% 对齐 **IOF Core / IOF Maintenance（BFO 2020）**（`iof_uri` / `bfo_uri`）与 **QUDT v2.1**（14 标准单位 · 13 物理量纲 · 跨量纲防呆换算）。
- 新增标准 **JSON-LD (`@context`)** 与 **W3C OWL 2 / RDF Turtle (`kg/data/industrial_ontology_v2.ttl`)** 自动编译与前端子图导出。
- 交互式知识图谱（`docs/kg-explorer.js`）新增 L1–L4 复用分层过滤器及节点 `iof_uri` / `bfo_uri` / `QUDT` 详情检视。

#### 4. 四层本地记忆工程与受控自迭代闭环 (`kg/memory/`, `kg/evolve_ontology.py`, `docs/memory-engine.js`)
- 建立四层本地记忆存储：情景判例（`episodic_cases.json`）、语义别名（`semantic_aliases.json`）、程序反馈与 90 天时效衰减特例（`feedback_events.jsonl`）、工作记忆。
- 实现受控本体演进管线（OCP）：自动本体/QUDT 缺口捕获 → 聚类提案 → **隔离沙箱三道门禁**（结构校验 + IOF/QUDT 本体校验 + 18 项回归盲测零退化）→ 人工审批原子合入与快照回滚。
- 内置 2 份已通过沙箱三门禁验证的示例提案（`OCP-20261218-001` 与 `OCP-20261218-002`）。
- 情景记忆相似历史判例自动注入右侧大模型审图问答上下文（`docs/llm-assistant.js`）。

#### 5. Demo Studio 客户演示后台 (`kg/demo_config.json`, `start_workbench.py`)
- 新增后端持久化演示配置接口 `GET/POST /api/demo/config` 及前端 `🎛️ 演示后台` 配置中心（支持 `Alt+Shift+D` 或连点左上角 Logo 3 次唤出）。
- 内置 3 套一键预设与 URL 参数切换：`?mode=client`（默认 4 大核心成熟模块、界面极简纯净）、`?mode=memory`（加开记忆与受控自迭代）、`?mode=full`（全部 9 页签与研发调试工具）。

### Verified
- `python3 kg/build_v2_kg.py && python3 kg/validate_v2.py`: **PASS**（40 classes · 46 rels · 265 entities · 382 edges · 0 orphans · OWL/TTL OK）。
- `node scripts/evaluate.mjs --track-b`: **18/18 PASS (100.0%)**。
- `node scripts/evaluate.mjs docs/sample/flange-housing.pdf docs/sample/flange-housing.json`: Precision **100%** · Recall **100%** · F1 **100%** · IoU **98.9%**。

---

## [v1.0.0] - 2026-12-01

### Added
- 初始发布一体化纯浏览器 CAD 图纸智能审图工作台：
  - 六阶段 CAD 矢量/CTM/AIGDT/靶向 OCR 解析引擎与模糊扫描件四级兜底救援方案。
  - 五层 EDM 与 23 条确定性 2D + V2 工程本体审图规则。
  - 离线 `vis-network` 融合式交互知识图谱与三向原图联动。
  - 多协议大模型 API 审图问答右侧抽屉与多模态视觉复核。
  - 跨厂商异构图纸 3 层语义归类（Solution A）。
