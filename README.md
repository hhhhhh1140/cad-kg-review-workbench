# 图析 · CAD 工程图纸智能解析 · V2 工程知识图谱与大模型审图一体化工作台

<p>
  <a href="https://hhhhhh1140.github.io/cad-kg-review-workbench/"><strong>🌐 在线体验工作台 (GitHub Pages)</strong></a>
  &nbsp;·&nbsp;
  <a href="docs/sample/flange-housing.pdf">📄 下载综合复杂样图 PDF（法兰轴承座 · 42 项）</a>
  &nbsp;·&nbsp;
  <a href="kg/viewer/index.html">🕸️ 离线独立图谱浏览页</a>
</p>

> **100% 浏览器本地运行 · 零后端依赖 · API 密钥仅存本地浏览器**  
> 本仓库将 **CAD 六阶段矢量/AIGDT/OCR 解析引擎**、**五层 EDM + 23 条确定性工程审图规则**、**六层 V2 工程本体交互式知识图谱（263 实体 · 373 关系 · 70 术语）**、**多协议大模型 API 审图对话助手** 以及 **模糊/异常 PDF 四级备用兜底引擎** 整合为单一自包含项目。

---

## 一、核心能力全景

### 1. 六阶段 CAD 矢量解析与 23 条工程规范审核
- 融合 PDF `constructPath` 矢量几何拓扑、AIGDT 工程符号解码、Union-Find 标题栏/变体表网格重建与靶向局部 OCR。
- 内置 14 条国标制图/GPS/公差带规则 + 9 条精成摇窗电机 V2 本体图模式规则（DRB 材料、EPDM 历史失效禁忌、大壳与塑料齿轮盒本体消歧、O 形圈预拉伸率窗口核算、跨图 `matesWith` 风险传导），严格贯彻 `UNKNOWN ≠ PASS` 防误判原则。
- 支持 **跨图轴—孔微米级配合间隙计算 (`GB/T 1800.2`)**、**同图号跨版本差异复审 (`Semantic Diff`)**、**信息提取完整度全景** 与 **一键导出 V2 本体子图 JSON / Markdown 审图报告**。

### 2. 融合式交互知识图谱可视化 (`docs/kg-explorer.js`)
- 内嵌离线 `vis-network` 图谱画布，将 **底座 263 实体知识图谱** 与 **当前上传 CAD 图纸动态实例化的本体子图** 实时融合。
- 支持一键切换 **「🎯 当前解析图纸融合图谱」**、**「🌐 全部底座+当前图」** 及 6 大工程评审专题视角（V28 密封圈 NBR 推理、斜齿轮 Ø27 动态密封面、V28 大壳双变体、历史失效 FMEA 闭环、V28 减速箱 BOM、4 大国标与 DRB 体系）。
- 支持 6 大语义层筛选、一跳星形聚焦、深浅画布、全屏展开、PBC 原件证据溯源，并实现 **图谱节点 ↔ 左侧 CAD 原图标注 ↔ AI 审图对话** 三向联动。

### 3. API 驱动的大模型审图对话助手 (`docs/llm-assistant.js`)
- 纯浏览器前端直连，支持 **DeepSeek、阿里云百炼（通义千问 VL）、硅基流动、OpenAI / OpenRouter / 本地 Ollama、智谱 GLM、Google Gemini、Anthropic Claude**，支持一键连通性测试与流式输出。
- 自动注入当前图纸的标题栏元数据、质量体检、全部规则结论、V2 本体多跳推理上下文与提取明细清单。
- 支持 **👁️ 附带原图视觉（多模态）**，并将回答中的 `[R-xxx]` / `[JC-R-xxx]` 规则引用与 `[#NN]` 提取项序号自动渲染为可点击定位左侧原图的交互标签。

### 4. 模糊 / 扫描 / 异常 PDF 四级备用解决方案
- **第 0 级 · 自动清晰度与图层预检 (`diagnosePageQuality` + `R-DOC-QUAL`)**：实时计算边缘拉普拉斯清晰度与对比度，自动拦截伪矢量水印扫描件与 CMap 乱码字体，并触发防误判护栏。
- **第 1 级 · 纯本地 CV 增强重解析**：`3.2×` 超采样 + 动态对比度拉伸去底灰 + `3×3` Unsharp Mask 锐化卷积 + 重叠网格切片 OCR。
- **第 2 级 · 多模态大模型 (VLM) 分区高清切片兜底**：自动裁切「全页总览 + 标题栏/技术要求局部 + 主视图公差局部」送入视觉大模型结构化提取并接入本体审图规则。
- **第 3 级 · 人机协同局部 3× 框选精识**：画布开启高对比清晰度增强，对模糊微米级公差直接拉框执行 3 倍放大锐化 OCR 或单框 VLM 识图。
- **第 4 级 · 侧车 JSON 导入与源头治理**：支持直接导入结构化 JSON 补齐，并给出原生 CAD 矢量 PDF / 300~600 DPI 扫描 / DXF & STEP PMI 导出规范。

---

## 二、快速开始

### 1. 本地一键启动工作台

```bash
python3 start_workbench.py
```

启动后自动打开 <http://127.0.0.1:8176/>。

### 2. CLI 自动化评测与 V2 本体校验

```bash
# 基准回归评测（环境要求：Node.js >= 20，系统已安装 tesseract）
node scripts/evaluate.mjs docs/sample/flange-housing.pdf docs/sample/flange-housing.json

# 校验 V2 工程知识图谱 Schema、类型一致性与连通性
python3 kg/validate_v2.py

# 批量解析 CAD PDF 并校验动态 V2 本体子图
python3 kg/parse_cad_with_kg.py docs/sample/flange-housing.pdf
```

---

## 三、目录结构

```text
cad-kg-review-workbench/
├── docs/                       # GitHub Pages 静态部署根目录（纯浏览器离线工作台）
│   ├── index.html              # 主界面（CAD预览 / 审核问题 / AI问答 / 交互图谱 / 兜底中心）
│   ├── app.js                  # 工作台状态管理与三向联动逻辑
│   ├── recognition.js          # 六阶段 CAD 矢量解析 + 清晰度诊断 + CV 锐化 + 局部 3× OCR
│   ├── review-engine.js        # 五层 EDM + 23 条工程审图规则 + 跨图配合 + 版本 Diff
│   ├── ontology-kg.js          # V2 工程本体知识图谱底座与多跳图模式推理引擎
│   ├── kg-explorer.js          # vis-network 融合式交互知识图谱可视化组件
│   ├── llm-assistant.js        # 多协议 API 大模型审图对话 + 多模态 VLM 兜底精析
│   ├── style.css               # 响应式工作台样式
│   ├── sample/                 # 内置公开演示样图（PDF / WebP / 标准 JSON）
│   └── vendor/                 # 本地离线依赖（PDF.js、Tesseract.js、中英语言包、vis-network）
├── kg/                         # V2 工程本体知识图谱完整构建与校验资产
│   ├── schema/                 # ontology_v2.schema.json (6 层 TBox 契约)
│   ├── data/                   # unified_kg_v2.json、CSV 图表、标准术语表与子图
│   ├── reports/                # 自动化校验报告与本体增强解析报告
│   ├── viewer/                 # 独立离线 HTML 知识图谱浏览页
│   └── *.py                    # 图谱构建、Schema 校验、可视化导出与批量 CAD 解析脚本
├── scripts/evaluate.mjs        # Node.js 离线无真值体检 + Ground-Truth P/R/F1 评测脚本
├── preview/                    # 架构与界面预览图
└── start_workbench.py          # 一键本地启动脚本
```
