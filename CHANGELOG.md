# Changelog

All notable changes to **cad-kg-review-workbench (图析 · Engineering Agent)** are documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/), and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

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
