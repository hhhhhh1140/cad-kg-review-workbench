// Pure-Browser API LLM Engineering Review Assistant & Multimodal VLM Fallback Parser
// Supports OpenAI-Compatible (DeepSeek / Qwen / SiliconFlow / GLM / OpenRouter / OpenAI / Ollama), Gemini & Claude.
import { renderPage, enhanceBlueprintCanvas, tidyText } from './recognition.js?v=20261202a';
import { UNIFIED_KG_V2 } from './ontology-kg.js?v=20261227a';
import { lookupISOTolerance, evaluateToleranceStackup } from './review-engine.js?v=20261227a';
import { BUILTIN_EPISODIC_SEED } from './memory-engine.js?v=20261218a';

const STORAGE_KEY = 'drawing_workbench_llm_config_v1';

export const LLM_PROVIDER_PRESETS = [
  {
    id: 'deepseek',
    label: 'DeepSeek (OpenAI 兼容)',
    protocol: 'openai',
    baseUrl: 'https://api.deepseek.com/v1',
    defaultModel: 'deepseek-chat',
    supportsVision: false,
    hint: '适合工程规则推理与审图问答（纯文本极速高性价比）'
  },
  {
    id: 'dashscope',
    label: '阿里云百炼 · 通义千问 (支持视觉 VLM)',
    protocol: 'openai',
    baseUrl: 'https://dashscope.aliyuncs.com/compatible-mode/v1',
    defaultModel: 'qwen-vl-max',
    supportsVision: true,
    hint: '推荐：qwen-vl-max 支持模糊图纸多模态兜底识图与工程问答；纯文本可用 qwen-plus'
  },
  {
    id: 'siliconflow',
    label: '硅基流动 SiliconFlow (支持视觉 VLM)',
    protocol: 'openai',
    baseUrl: 'https://api.siliconflow.cn/v1',
    defaultModel: 'Qwen/Qwen2.5-VL-72B-Instruct',
    supportsVision: true,
    hint: '支持 Qwen2.5-VL-72B / DeepSeek-V3 等开源旗舰模型'
  },
  {
    id: 'openai',
    label: 'OpenAI / OpenRouter / 自定义兼容接口',
    protocol: 'openai',
    baseUrl: 'https://api.openai.com/v1',
    defaultModel: 'gpt-4o',
    supportsVision: true,
    hint: '兼容任何标准 /v1/chat/completions 接口（含中转站、vLLM、Ollama）'
  },
  {
    id: 'zhipu',
    label: '智谱 GLM (BigModel)',
    protocol: 'openai',
    baseUrl: 'https://open.bigmodel.cn/api/paas/v4',
    defaultModel: 'glm-4v-plus',
    supportsVision: true,
    hint: '视觉模型填 glm-4v-plus，纯文本模型填 glm-4-plus'
  },
  {
    id: 'gemini',
    label: 'Google Gemini 原生 API (多模态)',
    protocol: 'gemini',
    baseUrl: 'https://generativelanguage.googleapis.com/v1beta',
    defaultModel: 'gemini-2.5-pro',
    supportsVision: true,
    hint: '原生超长上下文与高清工程图视觉理解（gemini-2.5-pro / gemini-2.5-flash）'
  },
  {
    id: 'anthropic',
    label: 'Anthropic Claude API (多模态)',
    protocol: 'anthropic',
    baseUrl: 'https://api.anthropic.com/v1',
    defaultModel: 'claude-sonnet-4-20250514',
    supportsVision: true,
    hint: '支持浏览器直连请求头与高清图纸视觉分析'
  }
];

export function loadLLMConfig() {
  const fallback = {
    presetId: 'openai',
    protocol: 'openai',
    baseUrl: 'https://api.openai.com/v1',
    apiKey: '',
    model: 'gpt-4o',
    attachImage: false,
    temperature: 0.2
  };
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return fallback;
    return { ...fallback, ...JSON.parse(raw) };
  } catch {
    return fallback;
  }
}

export function saveLLMConfig(cfg) {
  const clean = {
    presetId: cfg.presetId || 'openai',
    protocol: cfg.protocol || 'openai',
    baseUrl: String(cfg.baseUrl || '').trim(),
    apiKey: String(cfg.apiKey || '').trim(),
    model: String(cfg.model || '').trim(),
    attachImage: Boolean(cfg.attachImage),
    temperature: Number.isFinite(+cfg.temperature) ? +cfg.temperature : 0.2
  };
  try { localStorage.setItem(STORAGE_KEY, JSON.stringify(clean)); } catch {}
  return clean;
}

export function clearLLMConfig() {
  try { localStorage.removeItem(STORAGE_KEY); } catch {}
  return loadLLMConfig();
}

export function isLLMConfigured(cfg = loadLLMConfig()) {
  const isLocal = /^https?:\/\/(localhost|127\.0\.0\.1)/i.test(cfg.baseUrl || '');
  return Boolean(cfg.baseUrl && cfg.model && (cfg.apiKey || isLocal));
}

function resolveOpenAIEndpoint(baseUrl) {
  const u = String(baseUrl || '').trim().replace(/\/+$/, '');
  if (!u) throw new Error('请先填写 API Base URL');
  if (/\/chat\/completions$/i.test(u)) return u;
  if (/\/v\d+(?:beta)?$/i.test(u) || /\/compatible-mode\/v\d+$/i.test(u)) return `${u}/chat/completions`;
  return `${u}/v1/chat/completions`;
}

// Build Rich Grounded System Prompt from Active Parsed CAD Drawing + EDM + V2 Ontology + Audit Report + 3D STEP/DFM
export function buildDrawingSystemPrompt({ data, edm, review, completeness, mateDoc, stepData, dfmData, threeSourceReport, recalledPrecedents = [], mcpToolsEnabled = false, mcpToolNames = [] }) {
  const mcpDirective = mcpToolsEnabled
    ? [
        '',
        '=== 零幻觉 MCP 工具与全量知识库 RAG 调用准则 ===',
        `当前会话已挂载 ${mcpToolNames.length || 5} 个确定性 MCP 工具（${mcpToolNames.join('、') || 'search_knowledge_base、query_kg_neighbors、lookup_iso286_tolerance、calc_tolerance_stackup、search_episodic_memory'}）：`,
        '- 当用户询问【当前图纸以外】的零件、V28/578系列、国标（如 GB/T 30512 / GB 11552 / GB/T 4208）、DRB/EMC/IP/TOX/PINCH 条款或历史案例时，必须主动调用 `search_knowledge_base`（默认保持 `source_filter="all"` 全库检索，避免漏检已确认本体权威条款）或 `query_kg_neighbors`，切勿凭记忆臆造。',
        '- 当涉及任何 ISO 286 公差带（如 ⌀12 H7/h6、⌀20 e8）、极限间隙/过盈或 1D 装配尺寸链计算时，必须调用 `lookup_iso286_tolerance`（计算轴孔配合时单次传入 `nominal_mm` + `hole_zone` + `shaft_zone` 或 `tolerance_zone="H7/h6"` 即可一步出结果）/ `calc_tolerance_stackup` 获取微米级精确结果，严禁心算。',
        '- 当发现未收录材料牌号/别名/单位且用户要求记录时，可调用 `propose_ontology_gap` 写入候选池（受控治理，不直改本体）。'
      ].join('\n')
    : '';

  if (!data?.items?.length || !edm || !review) {
    return [
      '你是「图析」CAD 工程图智能审图与 V2 工程本体专家助手。',
      '当前工作台尚未加载已解析的图纸条目，请引导用户先上传 PDF/图纸或选择示例图纸，也可直接调用 MCP 工具检索全量知识库、查询 DRB/国标条款或执行 ISO 286 公差与尺寸链计算。',
      mcpDirective
    ].filter(Boolean).join('\n');
  }

  const obs = edm.L1_Observation || {};
  const spec = edm.L2_Specifications || {};
  const meta = spec.metadata || {};
  const ont = edm.L6_Ontology || null;
  const qd = obs.qualityDiagnostics;

  const lines = [
    '你是「图析」CAD 工程图纸智能评审与 V2 工程本体知识图谱专家助手。',
    '请严格依据下方【当前图纸结构化解析与本体审图档案】回答用户的工程问题：',
    '1. 涉及到审核规则结论时，请在方括号中引用规则号，例如 `[R-GDT-01]` 或 `[JC-R-SEAL-NBR]`；涉及到原图具体提取项时，请引用条目序号，例如 `[#01]`、`[#12]`（工作台会自动将其渲染为可点击定位原图的交互按钮）。',
    '2. 严守工程严谨性：严格区分「图纸已提取确认事实」、「V2 本体多跳推理结论」与「缺失外部资料待确认项 (UNKNOWN)」，绝不编造图面未标注的尺寸或公差数值。',
    '3. 若用户询问整改建议，请给出可直接落地的制图修改表述、公差带调整值或需补充的试验/配合文件清单。',
    '',
    '=== 一、图纸基础元数据与解析预检 ===',
    `- 文件名：${data.name}（共 ${data.pages?.length || 1} 页，提取条目 ${data.items.length} 项）`,
    `- 解析模式：${obs.primaryMode}（PDF矢量 ${obs.pdfItems || 0} 项 / OCR ${obs.ocrItems || 0} 项 / VLM ${obs.vlmItems || 0} 项 / 手工 ${obs.manualItems || 0} 项）`,
    qd ? `- 图纸清晰度与健康度：评分 ${qd.sharpnessScore}/100${qd.issues?.length ? `，存在预警：${qd.issues.join('；')}` : '（原生清晰矢量）'}` : '',
    `- 标题栏：零件名称="${meta.partName || '未提取'}"｜图号="${meta.drawingNo || '未提取'}"｜零件编码="${meta.partCode || '未提取'}"｜材料="${meta.material || '未提取'}"｜比例="${meta.scale || '未提取'}"｜图幅="${meta.sheetSize || '自适应'}"｜2D版本="${meta.revision || '未提取'}"${meta.rev3D ? ` (3D版本: ${meta.rev3D})` : ''}`,
    `- 零件语义分类：${edm.L5_Context?.partFamilyLabel || '通用机械件'}｜未注公差：${spec.generalTolerance ? (spec.generalTolerance.type === 'standard' ? `${spec.generalTolerance.standard}-${spec.generalTolerance.grade}` : `±${spec.generalTolerance.explicitMm} mm`) : '未声明'}`,
    completeness ? `- 单图信息提取完整度：${completeness.overallExtractionPct}%` : '',
    mateDoc ? `- 已加载跨图配合件：${mateDoc.name}（${mateDoc.items?.length || 0} 项）` : ''
  ].filter(Boolean);

  // Section 2: Review Results & Dynamic Applicable Standards Profile
  const c = review.counts || {};
  const sp = review.standardProfile || null;
  if (sp?.applicableStandards?.length) {
    lines.push(
      '',
      `=== 1.5 本图动态匹配标准依据档案（制图体系：${sp.draftingSystem}｜零件域：${sp.partFamilyLabel}） ===`
    );
    for (const s of sp.applicableStandards) {
      lines.push(`- [${s.code}] ${s.title}（适用域：${s.scope}；触发依据：${s.triggerSource} — ${s.reason}）`);
    }
  }
  lines.push(
    '',
    `=== 二、自动化与本体审核结论汇总（门禁：${review.overallGate}｜自动覆盖率 ${review.autoCoveragePct}%） ===`,
    `- 统计：阻断=${review.blockingFailCount}｜未发布规则提示=${review.advisoryFailCount}｜风险预警 WARNING=${c.WARNING || 0}｜待确认 UNKNOWN=${c.UNKNOWN || 0}｜通过 PASS=${c.PASS || 0}｜不适用=${c.NOT_APPLICABLE || 0}${review.manualDecisionCount ? `（其中人工判定 ${review.manualDecisionCount} 项）` : ''}`
  );
  for (const r of review.results) {
    const manualTag = (r.advisoryOnly ? ` · 仅供参考，未发布，不可直接判退 · ${r.ruleSourceFile} v${r.ruleSourceVersion}` : '') + (r.manualDecision ? ` · 人工判定:${r.manualDecision.status}` : '');
    lines.push(
      `- [${r.ruleId}] (${r.status}${manualTag} · ${r.dimension} · 依据:${r.standard?.code || ''}) ${r.title}：` +
      `发现="${r.actualValue}"；要求="${r.requiredValue}"` +
      (r.status !== 'PASS' && r.status !== 'NOT_APPLICABLE' ? `；风险="${r.risk}"；整改建议="${r.suggestion}"` : '')
    );
  }

  // Section 3: V2 Ontology Multi-Hop Intelligence
  if (ont) {
    const id = ont.identity || {};
    lines.push(
      '',
      '=== 三、V2 工程本体知识图谱多跳增强推理 ===',
      `- 本体类：${id.ontologyClass?.label_zh || '零件'} (${id.ontologyClass?.id || 'Part'})｜对齐主零件：${id.masterPart ? `${id.masterPart.label} (${id.masterPart.id})` : '动态零件节点'}｜产品系列：${id.familyEntity ? `${id.familyEntity.label} (${id.familyStatus}: ${id.familyReason})` : '未绑定特定系列'}`,
      id.materialMatch ? `- 受控材料映射：${id.materialMatch.entity.label} (${id.materialMatch.entity.id} · ${id.materialMatch.matchMethod})` : '',
      ont.bomPlacements?.length ? `- 所属总成 BOM 槽位：${ont.bomPlacements.map(b => `${b.assembly.label} -> ${b.occurrence.label}(${b.occurrence.id})`).join('；')}` : '',
      `- 动态生成本体子图规模：${ont.subgraph?.nodeCount || 0} 节点 · ${ont.subgraph?.edgeCount || 0} 条语义三元组`
    );
    if (ont.variants?.length) {
      lines.push('- 一图多料号变体参数展开：');
      for (const v of ont.variants) {
        const dStr = v.resolvedDims.map(d => `${d.param}=${d.rawVal}(${d.tolDesc})`).join('；') || '继承主图公差';
        lines.push(`  * 变体 ${v.code} (${v.style || '标准'} / 供方:${v.supplierCode || '—'}${v.legacyCode ? ` / 旧版切换:${v.legacyCode}->${v.code}` : ''})：${dStr}`);
      }
    }
    if (ont.oRingAnalysis) {
      const oa = ont.oRingAnalysis;
      lines.push(
        `- O形圈预拉伸核算 (DRB §5.7.4)：线径=${oa.wireRaw}，自由内径=${oa.innerRaw}，分档=${oa.tierLabel}，允许预拉伸=0%~${oa.allowedStretchPct?.[1] ?? '—'}%` +
        (oa.recommendedJournalWindowMm ? `，反推配合轴颈外径允许窗口=[${oa.recommendedJournalWindowMm[0]} ~ ${oa.recommendedJournalWindowMm[1]}] mm` : '') +
        (oa.matingEstimate ? `；对偶耦合预估：${oa.matingEstimate.summary}` : '')
      );
    }
    if (ont.matingInterfaces?.length) {
      lines.push('- 跨图配合关系 (matesWith)：' + ont.matingInterfaces.map(m => `${m.localFeature.label} <-> ${m.partnerOwnerPart}·${m.partnerEntity?.label || ''} [${m.validationStatus}] (${m.note})`).join(' ｜ '));
    }
    if (ont.directCases?.length || ont.materialTaboos?.length) {
      for (const tb of (ont.materialTaboos || [])) {
        lines.push(`- 材料禁忌护栏 [${tb.ruleId}]：${tb.partLabel} 严禁使用 ${tb.prohibitedGrade.label}（当前触发:${tb.triggeredOnCurrentDrawing}）— ${tb.note}`);
      }
      for (const dc of (ont.directCases || [])) {
        lines.push(`- 历史失效关联案例 [${dc.id}] ${dc.label}：失效模式=${dc.failureModes.join('/')}；根因=${dc.causes.join('；')}；经验教训=${dc.lesson}；闭环ECN=${dc.ecns.map(e => e.code).join('、')}`);
      }
    }
    if (ont.blockedMissingEvidence?.length) {
      lines.push('- 缺失外部证据阻断清单：' + ont.blockedMissingEvidence.map(g => `${g.type}(${g.target}: ${g.action})`).join('；'));
    }
  }

  // Section 4: Extracted Items Ledger (capped at 120 items to fit context cleanly)
  lines.push('', '=== 四、原图结构化提取明细清单（序号 [#NN] 可在回答中直接引用） ===');
  const maxItems = Math.min(data.items.length, 120);
  for (let i = 0; i < maxItems; i++) {
    const it = data.items[i];
    const tag = `#${String(i + 1).padStart(2, '0')}`;
    lines.push(`[${tag}] (${it.category} · P${it.page} · ${it.source || 'PDF'}) ${it.label}: ${it.value}`);
  }
  if (data.items.length > maxItems) {
    lines.push(`...（其余 ${data.items.length - maxItems} 项已省略）`);
  }

  if (stepData || dfmData) {
    lines.push('', '=== 3D STEP 数模与 2D/3D/DFM 三源交叉核查 ===');
    if (stepData) {
      const f3 = stepData.features3D || {};
      const wt = f3.wallThickness;
      const pullAx = threeSourceReport?.activePullAxis || f3.draft?.defaultPullAxis || 'Z';
      const dr = f3.draft?.axes?.[pullAx];
      lines.push(`3D文件: ${stepData.fileName} | 内部PRODUCT: ${stepData.primaryProduct?.id || '空'} | 源CAD: ${stepData.header.originatingSystem || '未知'} | 日期: ${stepData.header.isoDate || '未知'}`);
      lines.push(`3D包络(L×W×H): ${stepData.bbox.sorted.join(' × ')} ${stepData.lengthUnit} | 实体:${stepData.topology.solidBodies} | 封闭壳:${stepData.topology.closedShells} | 破面:${stepData.topology.openShells} | 总面:${stepData.topology.advancedFaces} | 容差:${stepData.uncertaintyMm ?? '默认'}mm | 3D PMI:${stepData.hasPMI ? '有' : '无'}`);
      if (f3.internalHoles?.length || f3.externalBosses?.length) {
        lines.push(`B-Rep 法向分类特征: 内孔 ${f3.internalHoles?.length || 0} 处 (如 ${(f3.internalHoles || []).slice(0, 5).map(h => `⌀${h.diameter}×深${h.lengthMm}mm`).join('、')}) | 外凸台/柱 ${f3.externalBosses?.length || 0} 处 (深孔:${f3.deepHoles?.length || 0} / 细长柱:${f3.slenderBosses?.length || 0})`);
      } else if (stepData.majorCylinders?.length) {
        lines.push(`Top 圆柱特征: ${stepData.majorCylinders.slice(0, 8).map(c => `⌀${c.diameter}(${c.count}面)`).join('、')}`);
      }
      if (wt?.sampleCount) {
        lines.push(`3D壁厚估计(${wt.sampleCount}组对置平行面): 最小 ${wt.minMm}mm | 中位 ${wt.nominalMm}mm | P90 ${wt.p90Mm}mm | 最大 ${wt.maxMm}mm | 均匀比 ${wt.uniformityRatio ?? '—'} | 薄壁(<1mm):${wt.thinCount} | 厚壁(>4.5mm):${wt.thickCount}`);
      }
      if (dr) {
        lines.push(`3D拔模与侧向抽芯(${pullAx}轴脱模): 零拔模(<0.5°):${dr.zeroDraftTotal}处 | 偏小拔模(0.5°~1.5°):${dr.lowDraftTotal}处 | 合规斜/锥面:${dr.goodDraftPlanes + dr.draftedCones}处 | 侧孔/滑块:${dr.sideActionHoles.length}处`);
      }
      if (stepData.bodyOverlaps?.length) {
        lines.push(`多实体空间重叠: ${stepData.bodyOverlaps.map(o => `${o.bodyA}∩${o.bodyB}(${o.overlapBoxMm.join('×')}mm)`).join('；')}`);
      }
    }
    if (dfmData) {
      lines.push(`配套DFM: ${dfmData.fileName} | 模号:${dfmData.moldNo || '未标'} | 材料:${dfmData.materialRaw || '未标'} | 收缩率:${dfmData.shrinkage || '未标'} | 钢材:${dfmData.steelSpec || '未标'} | 标称尺寸:${dfmData.nominalDimsRaw || '未标'} | 日期:${dfmData.date || '未标'} ${dfmData.rev || ''}`);
      if (dfmData.changeProposals?.length) {
        lines.push(`DFM结构/公差变更建议(${dfmData.changeProposals.length}项): ${dfmData.changeProposals.slice(0, 6).join('；')}`);
      }
    }
    if (threeSourceReport?.checks?.length) {
      for (const c of threeSourceReport.checks) {
        lines.push(`  [${c.status}] ${c.ruleId} ${c.title}: ${c.detail}`);
      }
    }
  }

  if (recalledPrecedents?.length) {
    lines.push('', '=== 情景记忆 · 相似历史审图判例召回（仅供参考，不覆盖当前确定性规则） ===');
    for (const p of recalledPrecedents.slice(0, 4)) {
      lines.push(`- [${p.case_id} · 匹配度${p.matchScore}% · ${p.reuse_level}] ${p.title}｜历史裁定:${p.decision}｜处置:${p.resolution}${p.ecn_ref ? ` (ECN:${p.ecn_ref})` : ''}`);
    }
  }

  if (mcpDirective) lines.push(mcpDirective);

  return lines.filter(Boolean).join('\n');
}

// Render current blueprint page (or high-res semantic slices) to JPEG Data URLs for Multimodal Vision LLMs
export async function captureDrawingImagesForVLM({ pdf, img, pageNo = 1, multiSlice = false, enhance = false }) {
  let baseCanvas;
  if (pdf) {
    const p = await pdf.getPage(Math.min(Math.max(1, pageNo), pdf.numPages));
    baseCanvas = await renderPage(p, multiSlice ? 3800 : 2200);
  } else if (img) {
    baseCanvas = document.createElement('canvas');
    const ratio = Math.min(1, (multiSlice ? 3800 : 2200) / Math.max(1, img.naturalWidth, img.naturalHeight));
    baseCanvas.width = Math.max(1, Math.round(img.naturalWidth * ratio));
    baseCanvas.height = Math.max(1, Math.round(img.naturalHeight * ratio));
    const ctx = baseCanvas.getContext('2d');
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, baseCanvas.width, baseCanvas.height);
    ctx.drawImage(img, 0, 0, baseCanvas.width, baseCanvas.height);
  } else {
    return [];
  }

  if (enhance) enhanceBlueprintCanvas(baseCanvas, { sharpen: 0.9, whitenBg: true });

  const makeSliceJpeg = (nx, ny, nw, nh, maxSide = 1800, label = '全图') => {
    const sx = Math.floor(nx * baseCanvas.width), sy = Math.floor(ny * baseCanvas.height);
    const sw = Math.max(16, Math.floor(nw * baseCanvas.width)), sh = Math.max(16, Math.floor(nh * baseCanvas.height));
    const scale = Math.min(1, maxSide / Math.max(sw, sh));
    const c = document.createElement('canvas');
    c.width = Math.max(1, Math.round(sw * scale));
    c.height = Math.max(1, Math.round(sh * scale));
    const ctx = c.getContext('2d');
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, c.width, c.height);
    ctx.drawImage(baseCanvas, sx, sy, sw, sh, 0, 0, c.width, c.height);
    const dataUrl = c.toDataURL('image/jpeg', 0.86);
    c.width = c.height = 0;
    const commaIdx = dataUrl.indexOf(',');
    return {
      label,
      mimeType: 'image/jpeg',
      dataUrl,
      base64: commaIdx >= 0 ? dataUrl.slice(commaIdx + 1) : ''
    };
  };

  const images = [makeSliceJpeg(0, 0, 1, 1, 1920, '工程图全页总览')];
  if (multiSlice) {
    // High-res crop of Bottom-Right Title Block & Technical Requirements Zone
    images.push(makeSliceJpeg(0.42, 0.52, 0.58, 0.48, 1800, '右下角标题栏与技术要求高清局部'));
    // High-res crop of Main Views & Top-Left Variant / Revision Zone
    images.push(makeSliceJpeg(0.0, 0.0, 0.72, 0.68, 1800, '主视图尺寸公差与左上表高清局部'));
  }
  baseCanvas.width = baseCanvas.height = 0;
  return images;
}

// Unified Streaming / Non-Streaming Multi-Protocol LLM Caller
export async function callLLMChat({ config, systemPrompt, messages, images = [], onToken = null, signal = null }) {
  const cfg = config || loadLLMConfig();
  if (!isLLMConfigured(cfg)) {
    throw new Error('尚未配置大模型 API Key 或模型名称，请先点击「⚙️ API 设置」完成配置。');
  }

  const protocol = cfg.protocol || 'openai';
  const temp = Number.isFinite(+cfg.temperature) ? +cfg.temperature : 0.2;

  if (protocol === 'gemini') {
    return callGeminiNative({ cfg, systemPrompt, messages, images, onToken, signal, temp });
  }
  if (protocol === 'anthropic') {
    return callAnthropicNative({ cfg, systemPrompt, messages, images, onToken, signal, temp });
  }
  return callOpenAICompatible({ cfg, systemPrompt, messages, images, onToken, signal, temp });
}

async function callOpenAICompatible({ cfg, systemPrompt, messages, images, onToken, signal, temp }) {
  const url = resolveOpenAIEndpoint(cfg.baseUrl);
  const headers = { 'Content-Type': 'application/json' };
  if (cfg.apiKey) headers['Authorization'] = `Bearer ${cfg.apiKey}`;

  const formattedMsgs = [];
  if (systemPrompt) formattedMsgs.push({ role: 'system', content: systemPrompt });

  messages.forEach((m, idx) => {
    const isLastUser = m.role === 'user' && idx === messages.length - 1 && images?.length > 0;
    if (isLastUser) {
      const contentParts = [{ type: 'text', text: m.content }];
      for (const img of images) {
        contentParts.push({ type: 'image_url', image_url: { url: img.dataUrl } });
      }
      formattedMsgs.push({ role: 'user', content: contentParts });
    } else {
      formattedMsgs.push({ role: m.role, content: m.content });
    }
  });

  const useStream = Boolean(onToken);
  const bodyObj = {
    model: cfg.model,
    messages: formattedMsgs,
    temperature: temp,
    stream: useStream
  };

  let res;
  try {
    res = await fetch(url, { method: 'POST', headers, body: JSON.stringify(bodyObj), signal });
  } catch (netErr) {
    if (netErr.name === 'AbortError') throw netErr;
    throw new Error(`网络请求失败（可能是跨域 CORS 限制或 Base URL 不可达）：${netErr.message}`);
  }

  if (!res.ok) {
    const errTxt = await res.text().catch(() => '');
    let detail = errTxt.slice(0, 260);
    try { detail = JSON.parse(errTxt)?.error?.message || detail; } catch {}
    throw new Error(`API 返回错误 (${res.status})：${detail || res.statusText}`);
  }

  const ctype = res.headers.get('content-type') || '';
  if (!useStream || !ctype.includes('text/event-stream') || !res.body) {
    const j = await res.json();
    const full = j?.choices?.[0]?.message?.content || j?.choices?.[0]?.delta?.content || '';
    if (onToken && full) onToken(full, full);
    return full;
  }

  const reader = res.body.getReader();
  const decoder = new TextDecoder('utf-8');
  let buffer = '', fullText = '';

  while (true) {
    const { value, done } = await reader.read();
    if (done) break;
    buffer += decoder.decode(value, { stream: true });
    const lines = buffer.split(/\r?\n/);
    buffer = lines.pop() || '';
    for (const rawLine of lines) {
      const ln = rawLine.trim();
      if (!ln.startsWith('data:')) continue;
      const payload = ln.slice(5).trim();
      if (!payload || payload === '[DONE]') continue;
      try {
        const parsed = JSON.parse(payload);
        const delta = parsed?.choices?.[0]?.delta?.content ?? '';
        if (delta) {
          fullText += delta;
          onToken?.(delta, fullText);
        }
      } catch {}
    }
  }
  return fullText;
}

async function callGeminiNative({ cfg, systemPrompt, messages, images, onToken, signal, temp }) {
  const base = String(cfg.baseUrl || 'https://generativelanguage.googleapis.com/v1beta').replace(/\/+$/, '');
  const endpoint = `${base}/models/${encodeURIComponent(cfg.model)}:generateContent?key=${encodeURIComponent(cfg.apiKey)}`;
  const contents = messages.map((m, idx) => {
    const isLastUser = m.role === 'user' && idx === messages.length - 1 && images?.length > 0;
    const parts = [{ text: m.content }];
    if (isLastUser) {
      for (const img of images) {
        parts.push({ inline_data: { mime_type: img.mimeType || 'image/jpeg', data: img.base64 } });
      }
    }
    return { role: m.role === 'assistant' ? 'model' : 'user', parts };
  });

  const body = {
    ...(systemPrompt ? { system_instruction: { parts: [{ text: systemPrompt }] } } : {}),
    contents,
    generationConfig: { temperature: temp }
  };

  const res = await fetch(endpoint, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
    signal
  });
  if (!res.ok) {
    const errTxt = await res.text().catch(() => '');
    let detail = errTxt.slice(0, 260);
    try { detail = JSON.parse(errTxt)?.error?.message || detail; } catch {}
    throw new Error(`Gemini API 错误 (${res.status})：${detail}`);
  }
  const j = await res.json();
  const full = (j?.candidates?.[0]?.content?.parts || []).map(p => p.text || '').join('');
  if (onToken && full) onToken(full, full);
  return full;
}

async function callAnthropicNative({ cfg, systemPrompt, messages, images, onToken, signal, temp }) {
  const base = String(cfg.baseUrl || 'https://api.anthropic.com/v1').replace(/\/+$/, '');
  const endpoint = /\/messages$/i.test(base) ? base : `${base}/messages`;
  const formatted = messages.map((m, idx) => {
    const isLastUser = m.role === 'user' && idx === messages.length - 1 && images?.length > 0;
    if (!isLastUser) return { role: m.role, content: m.content };
    const content = images.map(img => ({
      type: 'image',
      source: { type: 'base64', media_type: img.mimeType || 'image/jpeg', data: img.base64 }
    }));
    content.push({ type: 'text', text: m.content });
    return { role: 'user', content };
  });

  const res = await fetch(endpoint, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'x-api-key': cfg.apiKey,
      'anthropic-version': '2023-06-01',
      'anthropic-dangerous-direct-browser-access': 'true'
    },
    body: JSON.stringify({
      model: cfg.model,
      max_tokens: 4096,
      temperature: temp,
      ...(systemPrompt ? { system: systemPrompt } : {}),
      messages: formatted
    }),
    signal
  });
  if (!res.ok) {
    const errTxt = await res.text().catch(() => '');
    let detail = errTxt.slice(0, 260);
    try { detail = JSON.parse(errTxt)?.error?.message || detail; } catch {}
    throw new Error(`Claude API 错误 (${res.status})：${detail}`);
  }
  const j = await res.json();
  const full = (j?.content || []).map(c => c.text || '').join('');
  if (onToken && full) onToken(full, full);
  return full;
}

// Tier-2 Blurry / Problematic PDF Fallback: Multi-Slice Vision LLM Structured Extraction
export async function runVlmFallbackExtraction({ config, pdf, img, pageCount = 1, progress = () => {} }) {
  const cfg = config || loadLLMConfig();
  if (!isLLMConfigured(cfg)) {
    throw new Error('请先在「⚙️ API 设置」中填入支持视觉识图的多模态大模型 API（如 qwen-vl-max / gpt-4o / gemini-2.5-pro）。');
  }

  const allExtracted = [];
  const validCats = new Set(['基本信息', '料号变体', '尺寸与公差', '技术要求', '版本记录', '其他标注']);
  const zoneFallbackBoxes = {
    '基本信息': [0.68, 0.78, 0.28, 0.18],
    '料号变体': [0.06, 0.06, 0.42, 0.18],
    '技术要求': [0.55, 0.56, 0.38, 0.20],
    '版本记录': [0.68, 0.05, 0.28, 0.14],
    '尺寸与公差': [0.22, 0.28, 0.42, 0.42],
    '其他标注': [0.15, 0.18, 0.30, 0.20]
  };

  for (let p = 1; p <= pageCount; p++) {
    progress(`正在对第 ${p}/${pageCount} 页执行高清增强切片（全览 + 标题栏 + 主图局部）…`, (p - 0.8) / pageCount);
    const slices = await captureDrawingImagesForVLM({ pdf, img, pageNo: p, multiSlice: true, enhance: true });
    progress(`正在调用多模态大模型 (${cfg.model}) 精析第 ${p}/${pageCount} 页模糊标注…`, (p - 0.4) / pageCount);

    const prompt = [
      '你是一位高精度机械 CAD 工程图纸视觉解析引擎。我同时提供了该页工程图的 3 张增强图像：',
      '图1：工程图全页总览（用于定位相对坐标 [left, top, width, height]，范围 0.0~1.0）；',
      '图2：右下角标题栏与技术要求高清局部放大图；',
      '图3：主视图尺寸公差与左上角变体/版本表高清局部放大图。',
      '',
      '请仔细辨认所有文字、直径符 ⌀、正负公差 ±、双行上下偏差（如 +0.05/-0.02）、ISO公差带（如 ⌀12 H7）、几何公差框（如 ⊥ 0.05 | A）、粗糙度（如 Ra 0.8）、标题栏键值（零件名称/图纸编号/零件编码/材料牌号/图纸比例/版本）及技术要求逐条原文。',
      '若某处数字因极度模糊无法 100% 确定，请在 uncertain 字段标记 true，严禁凭空猜测篡改小数点！',
      '',
      '请【只输出合法 JSON 对象】，不要附加任何解释文字，格式严格如下：',
      '{"items":[{"category":"基本信息|料号变体|尺寸与公差|技术要求|版本记录|其他标注","label":"字段名(如 零件名称/图纸编号/材料牌号/版本/尺寸标注/配合公差标注/表面粗糙度/位置度/要求原文)","value":"提取内容(如 ⌀26.40±0.15 或 NBR)","box":[0.5,0.5,0.08,0.03],"uncertain":false}]}'
    ].join('\n');

    const rawReply = await callLLMChat({
      config: { ...cfg, temperature: 0.1 },
      systemPrompt: '只返回严格合法的 JSON，不要包裹多余解释。',
      messages: [{ role: 'user', content: prompt }],
      images: slices
    });

    const jsonMatch = rawReply.match(/\{[\s\S]*\}/);
    if (!jsonMatch) throw new Error('多模态模型未返回结构化 JSON，请检查当前模型是否支持图像输入（推荐使用 qwen-vl-max / gpt-4o / gemini-2.5-pro）。');
    let parsed;
    try {
      parsed = JSON.parse(jsonMatch[0]);
    } catch {
      throw new Error('多模态模型返回的 JSON 解析失败，请重试或切换视觉模型。');
    }

    const arr = Array.isArray(parsed?.items) ? parsed.items : [];
    arr.forEach((rawIt, idx) => {
      const cat = validCats.has(rawIt.category) ? rawIt.category : '其他标注';
      const val = tidyText(rawIt.value || '');
      if (!val) return;
      let box = zoneFallbackBoxes[cat];
      if (Array.isArray(rawIt.box) && rawIt.box.length === 4 && rawIt.box.every(n => Number.isFinite(+n))) {
        const [bx, by, bw, bh] = rawIt.box.map(Number);
        // Normalize if model returned 0..1000 coordinates
        const scale = (bx > 1.2 || by > 1.2 || bw > 1.2 || bh > 1.2) ? 1000 : 1;
        box = [
          Math.max(0.01, Math.min(0.95, bx / scale)),
          Math.max(0.01, Math.min(0.95, by / scale)),
          Math.max(0.02, Math.min(0.6, bw / scale)),
          Math.max(0.015, Math.min(0.4, bh / scale))
        ];
      }
      const uncertain = Boolean(rawIt.uncertain);
      allExtracted.push({
        id: `VLM-${p}-${idx + 1}`,
        category: cat,
        label: (uncertain ? '⚠️[模糊待核] ' : '') + tidyText(rawIt.label || '视觉提取'),
        value: val,
        box,
        page: p,
        review: true, // Always mark VLM fallback items as pending human verification for safety!
        source: 'VLM'
      });
    });
  }

  return allExtracted;
}

// Single-Box ROI Vision LLM Recognition
export async function recognizeRegionWithVLM({ config, cropDataUrl }) {
  const cfg = config || loadLLMConfig();
  if (!isLLMConfigured(cfg)) throw new Error('请先配置支持视觉的大模型 API');
  const commaIdx = cropDataUrl.indexOf(',');
  const imgObj = {
    label: '局部框选区域',
    mimeType: 'image/png',
    dataUrl: cropDataUrl,
    base64: commaIdx >= 0 ? cropDataUrl.slice(commaIdx + 1) : ''
  };
  const prompt = '请精准识别这张 CAD 工程图局部裁切图中的工程标注（保留 ⌀、±、上下偏差、形位公差符号、Ra 粗糙度或技术要求文字），只输出 JSON：{"category":"基本信息|尺寸与公差|技术要求|版本记录|其他标注","label":"字段类型","value":"识别出的精确文本"}';
  const reply = await callLLMChat({
    config: { ...cfg, temperature: 0.05 },
    systemPrompt: '只输出 JSON 对象。',
    messages: [{ role: 'user', content: prompt }],
    images: [imgObj]
  });
  const m = reply.match(/\{[\s\S]*\}/);
  if (!m) return { category: '其他标注', label: 'VLM局部识图', value: tidyText(reply) };
  const j = JSON.parse(m[0]);
  return {
    category: j.category || '尺寸与公差',
    label: tidyText(j.label || 'VLM局部识图'),
    value: tidyText(j.value || '')
  };
}

// Safe Markdown + Interactive Citation ([R-xxx], [JC-R-xxx], [#01]) Renderer
const escHtml = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

function formatInlineMd(line) {
  let s = escHtml(line);
  // Inline code
  s = s.replace(/`([^`]+)`/g, '<code>$1</code>');
  // Bold
  s = s.replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>');
  // Interactive Rule Citations: [R-DOC-01], [JC-R-SEAL-NBR], etc.
  s = s.replace(/\[((?:JC-)?R-[A-Z0-9\-]+)\]/g, '<button type="button" class="ai-cite rule" data-cite-rule="$1" title="点击在原图与审核列表中定位该规则">📍 $1</button>');
  // Interactive Item Citations: [#01], [#12], etc.
  s = s.replace(/\[#(\d{1,3})\]/g, '<button type="button" class="ai-cite item" data-cite-idx="$1" title="点击在左侧原图中放大定位第 #$1 项提取标注">🎯 #$1</button>');
  return s;
}

export function renderChatMarkdown(mdText) {
  if (!mdText) return '';
  const blocks = [];
  const rawLines = String(mdText).split(/\r?\n/);
  let inCode = false, codeBuf = [], listBuf = [], tableBuf = [];

  const flushList = () => {
    if (!listBuf.length) return;
    blocks.push(`<ul>${listBuf.map(li => `<li>${formatInlineMd(li)}</li>`).join('')}</ul>`);
    listBuf = [];
  };
  const flushTable = () => {
    if (!tableBuf.length) return;
    const rows = tableBuf.filter(r => !/^\s*\|?[\s\-:|]+\|?\s*$/.test(r));
    if (rows.length) {
      const trs = rows.map((r, ri) => {
        const cells = r.replace(/^\||\|$/g, '').split('|').map(c => c.trim());
        const tag = ri === 0 ? 'th' : 'td';
        return `<tr>${cells.map(c => `<${tag}>${formatInlineMd(c)}</${tag}>`).join('')}</tr>`;
      }).join('');
      blocks.push(`<div class="ai-tbl-wrap"><table class="ai-tbl">${trs}</table></div>`);
    }
    tableBuf = [];
  };

  for (const ln of rawLines) {
    if (ln.trim().startsWith('```')) {
      flushList(); flushTable();
      if (inCode) {
        blocks.push(`<pre class="ai-code"><code>${escHtml(codeBuf.join('\n'))}</code></pre>`);
        codeBuf = []; inCode = false;
      } else {
        inCode = true;
      }
      continue;
    }
    if (inCode) { codeBuf.push(ln); continue; }

    if (/^\s*\|.+\|\s*$/.test(ln)) {
      flushList();
      tableBuf.push(ln);
      continue;
    } else {
      flushTable();
    }

    const hm = ln.match(/^(#{1,4})\s+(.+)$/);
    if (hm) {
      flushList();
      const lvl = Math.min(4, hm[1].length + 1);
      blocks.push(`<h${lvl}>${formatInlineMd(hm[2])}</h${lvl}>`);
      continue;
    }

    const lm = ln.match(/^\s*(?:[-*•]|\d+[.、)])\s+(.+)$/);
    if (lm) {
      listBuf.push(lm[1]);
      continue;
    } else {
      flushList();
    }

    if (!ln.trim()) continue;
    blocks.push(`<p>${formatInlineMd(ln)}</p>`);
  }
  flushList();
  flushTable();
  if (inCode && codeBuf.length) blocks.push(`<pre class="ai-code"><code>${escHtml(codeBuf.join('\n'))}</code></pre>`);
  return blocks.join('');
}

// ============================================================================
// Layer 2 & Layer 3: Cross-Company Semantic Normalizer + Learned Alias Cache
// Solves heterogeneous title blocks / non-standard symbols / OEM parameter tables
// WITHOUT discarding exact PDF vector box coordinates!
// ============================================================================
const ALIAS_STORAGE_KEY = 'drawing_workbench_company_aliases_v1';
const VALID_CANON_CATS = new Set(['基本信息', '料号变体', '尺寸与公差', '技术要求', '版本记录', '其他标注']);

function zoneHintOfBox(box) {
  if (!Array.isArray(box) || box.length < 4) return '未知区域';
  const cx = box[0] + box[2] / 2, cy = box[1] + box[3] / 2;
  if (cx >= 0.62 && cy >= 0.72) return '右下标题栏区';
  if (cx >= 0.62 && cy <= 0.30) return '右上表格/修订区';
  if (cx >= 0.68) return '右侧参数表区';
  if (cx <= 0.32 && cy <= 0.32) return '左上表格区';
  if (cx <= 0.58 && cy >= 0.68) return '左下接线/注记区';
  if (cy >= 0.68) return '底部注记区';
  return '主视图区';
}

export function assessSemanticMatchHealth(items = [], edm = null) {
  const list = Array.isArray(items) ? items : [];
  const total = list.length;
  if (!total) {
    return {
      totalItems: 0, otherCount: 0, otherRatioPct: 0, genericLabelCount: 0,
      coreTitleHit: 0, coreTitleTotal: 5, matchScorePct: 0, needsNormalization: false,
      companyName: '', reasons: []
    };
  }
  const otherCount = list.filter(i => i.category === '其他标注').length;
  const genericLabelCount = list.filter(i => i.label === '图纸文字' || i.label === '图栏文字').length;
  const otherRatioPct = Math.round((otherCount / total) * 100);
  const genericRatioPct = Math.round((genericLabelCount / total) * 100);

  const meta = edm?.L2_Specifications?.metadata || {};
  const isMotorAssy = edm?.L5_Context?.partFamily === 'motor_assembly';
  const companyItem = list.find(i => i.category === '基本信息' && /公司|厂商|抬头/.test(i.label));
  const companyName = companyItem?.value || '';

  const coreSlots = isMotorAssy
    ? [meta.partName, meta.modelSpec || meta.drawingNo || meta.partCode, companyName || meta.drawnBy, meta.revision || meta.date]
    : [meta.partName, meta.drawingNo || meta.partCode, meta.material, meta.scale, meta.revision];
  const coreTitleHit = coreSlots.filter(Boolean).length;
  const coreTitleTotal = coreSlots.length;

  const coreScore = (coreTitleHit / Math.max(1, coreTitleTotal)) * 45;
  const catScore = (1 - Math.min(1, otherCount / total)) * 35;
  const labelScore = (1 - Math.min(1, genericLabelCount / total)) * 20;
  const matchScorePct = Math.max(0, Math.min(100, Math.round(coreScore + catScore + labelScore)));

  const reasons = [];
  if (otherRatioPct >= 28) reasons.push(`未归类「其他标注」占比偏高 (${otherRatioPct}%，共 ${otherCount}/${total} 项)`);
  if (genericRatioPct >= 25) reasons.push(`泛化标签「图纸文字」占比 ${genericRatioPct}%`);
  if (isMotorAssy && coreTitleHit < coreTitleTotal) {
    reasons.push(`整机外形图标题栏核心字段缺失（仅命中 ${coreTitleHit}/${coreTitleTotal} 项）`);
  } else if (!isMotorAssy && coreTitleHit <= coreTitleTotal - 2) {
    reasons.push(`零件图标题栏核心字段仅命中 ${coreTitleHit}/${coreTitleTotal} 项`);
  }

  // Severe cross-vendor title-block gap MUST trigger AI semantic normalization
  const severeTitleGap = coreTitleHit <= Math.max(2, coreTitleTotal - 3);
  const needsNormalization = severeTitleGap || (reasons.length > 0 && matchScorePct <= 84);
  return {
    totalItems: total,
    otherCount,
    otherRatioPct,
    genericLabelCount,
    genericRatioPct,
    coreTitleHit,
    coreTitleTotal,
    matchScorePct,
    needsNormalization,
    companyName,
    reasons
  };
}

// --- Layer 3: Learned Company Alias Memory (offline instant replay for recurring OEM templates) ---
export function loadLearnedAliasProfiles() {
  if (typeof localStorage === 'undefined') return [];
  try {
    const raw = localStorage.getItem(ALIAS_STORAGE_KEY);
    const arr = raw ? JSON.parse(raw) : [];
    return Array.isArray(arr) ? arr : [];
  } catch {
    return [];
  }
}

export function saveLearnedAliasRule(rule) {
  if (!rule || !rule.rawKey || !rule.category || !rule.label) return [];
  if (!VALID_CANON_CATS.has(rule.category)) return loadLearnedAliasProfiles();
  const list = loadLearnedAliasProfiles();
  const normCompany = String(rule.company || '*').trim() || '*';
  const normKey = String(rule.rawKey).trim().replace(/[:：\s]+$/g, '');
  if (!normKey || normKey.length > 48) return list;
  const idx = list.findIndex(r => r.company === normCompany && r.rawKey.toLowerCase() === normKey.toLowerCase());
  const entry = {
    company: normCompany,
    rawKey: normKey,
    category: rule.category,
    label: rule.label,
    customTag: rule.customTag || null,
    updatedAt: new Date().toISOString()
  };
  if (idx >= 0) list[idx] = entry;
  else list.push(entry);
  if (typeof localStorage !== 'undefined') {
    try { localStorage.setItem(ALIAS_STORAGE_KEY, JSON.stringify(list.slice(-200))); } catch {}
  }
  return list;
}

export function clearLearnedAliasProfiles() {
  if (typeof localStorage !== 'undefined') {
    try { localStorage.removeItem(ALIAS_STORAGE_KEY); } catch {}
  }
  return [];
}

export function applyLearnedAliases(items = [], companyHint = '') {
  const rules = loadLearnedAliasProfiles();
  if (!rules.length || !Array.isArray(items) || !items.length) return { applied: 0 };
  const detectedCompany = companyHint || (items.find(i => i.category === '基本信息' && /公司|厂商/.test(i.label))?.value || '');
  let applied = 0;

  // Match either item's rawLabel/label OR left-right key-value token pairs inside unmapped items
  for (const it of items) {
    if (it.mappedBy === 'llm' || it.edited) continue;
    const rawKey = String(it.rawLabel || it.label || '').trim().replace(/[:：\s]+$/g, '');
    const hit = rules.find(r =>
      (r.company === '*' || (detectedCompany && detectedCompany.includes(r.company))) &&
      r.rawKey.toLowerCase() === rawKey.toLowerCase() &&
      (it.category !== r.category || it.label !== r.label || (r.customTag && !it.customTag))
    );
    if (hit) {
      it.rawCategory ??= it.category;
      it.rawLabel ??= it.label;
      it.category = hit.category;
      it.label = hit.label;
      if (hit.customTag && !it.customTag) it.customTag = hit.customTag;
      it.mappedBy = 'alias';
      applied++;
    }
  }
  return { applied, company: detectedCompany };
}

// --- Layer 2: Compact Pure-Text LLM Semantic Normalization Prompt Builder ---
export function buildSemanticNormalizationPrompt(items = [], docMeta = {}) {
  const compactItems = items.slice(0, 180).map(it => ({
    id: it.id,
    cat: it.category,
    lbl: it.label,
    val: String(it.value || '').slice(0, 140),
    tag: it.customTag || undefined,
    zone: zoneHintOfBox(it.box),
    box: Array.isArray(it.box) ? it.box.map(n => +Number(n).toFixed(3)) : undefined
  }));

  const systemPrompt = [
    '你是 CAD 工程图「跨厂标语义归一化专家引擎」。你的任务是把已从不同公司/不同制图体系（GB/T、ISO、ASME、JIS、DIN、整机参数图等）提取出的原始文本条目，精准映射到项目标准分类体系，同时保留异构企业扩展语义。',
    '',
    '【核心铁律】',
    '1. 严禁编造或凭空捏造图纸中不存在的新数值或新 id，只允许引用输入列表里真实存在的 id。',
    '2. 绝对保留空间溯源：每个映射条目必须绑定原 id；如遇到明显被拆分在相邻两个格子的“键名+键值”（如 `物料名称:` 与 `伺服电机`），可将键值条目的 `label` 改为标准槽位（如 `零件名称`），并把纯标签键名 id 放入 `dropIds`（同时把映射写入 `aliasRules` 以便后续同厂图纸离线复用）。',
    '3. 标准 5 大分类 `category` 只能取以下之一：`基本信息`、`尺寸与公差`、`技术要求`、`版本记录`、`其他标注`。',
    '4. 常见标准槽位 `label`：`零件名称`、`图纸编号`、`零件编码`、`规格型号`、`材料牌号`、`表面处理`、`热处理`、`图纸比例`、`图幅`、`页次`、`二维图版本`、`三维模型版本`、`投影方式`、`公司名称`、`制图人`、`审核栏`、`批准栏`、`制图日期`、`表面粗糙度`、`未注公差`、`出线接口/接头`、`特性曲线图` 等。',
    '5. 异构符号与表达标准化：将非标表达规范到 `normalizedValue`（如 `▽▽▽` -> `Ra 1.6`、`DIN 7168-m` -> `ISO 2768-m`、`<CC> 25±0.05` -> `25±0.05` 且 `label` 加前缀 `▲关键特性·`），同时勿改写原始数值精度。',
    '6. 客户特有参数/扩展属性不要硬塞进泛化的“图纸文字”：请归入 `技术要求` 或 `基本信息`，并用 `customTag` 给出清晰的工程分组名（如 `电机参数`、`风机参数`、`抱闸参数`、`接线定义`、`特性曲线`、`热处理工艺`、`安装接口`）。',
    '7. 若发现被误分为 `尺寸与公差` 的非几何数字（如参数表数值、引脚位号、曲线坐标轴刻度、页码），请重分类到正确的 `技术要求` / `其他标注` 或放入 `dropIds`（纯坐标刻度噪声）。',
    '8. 仅返回严格合法的单个 JSON 对象，不要附加任何解释文字或 Markdown 围栏以外的内容。'
  ].join('\n');

  const userPrompt = [
    `图纸文件名: ${docMeta.name || '未知图纸'}`,
    `当前匹配度预检: ${docMeta.matchScorePct != null ? docMeta.matchScorePct + '%' : '未计算'}（共 ${items.length} 条，送审 ${compactItems.length} 条）`,
    '',
    '请分析以下原始提取条目，输出 JSON：',
    '{',
    '  "drawingProfile": { "company": "厂商名称或空", "standardSystem": "GB/T|ISO|ASME|JIS|DIN|AS1100|企业整机参数图", "partFamilyHint": "motor_assembly|assembly_sub|motor_shaft|housing_cover|plastic_housing|elastomer_seal|terminal_contact|general_machined", "summary": "一句话概括图纸类型与画法特点" },',
    '  "mappings": [',
    '    { "id": "原条目id", "category": "标准5大类之一", "label": "标准槽位名或具体参数名", "normalizedValue": "可选，仅需标准化表达时填写", "customTag": "可选，如 电机参数/风机参数/接线定义/特性曲线", "confidence": 0.95, "reason": "简短映射理由" }',
    '  ],',
    '  "dropIds": ["可选，需去重或已合并的纯键名/纯刻度噪声id"],',
    '  "aliasRules": [',
    '    { "company": "厂商名或*", "rawKey": "原图异构字段名(如 物料名称/Werkstoff/図番)", "category": "目标分类", "label": "目标标准槽位", "customTag": "可选" }',
    '  ]',
    '}',
    '',
    '仅输出需要修正分类/标签/标准化或加 customTag 的条目即可（已经完全正确的条目无需重复输出）。',
    '',
    '=== 原始提取条目 JSON ===',
    JSON.stringify(compactItems)
  ].join('\n');

  return { systemPrompt, userPrompt, sentCount: compactItems.length };
}

export function applySemanticNormalizationPatch(items = [], patch = {}, { saveAliases = true } = {}) {
  if (!Array.isArray(items) || !patch || typeof patch !== 'object') {
    return { items, updatedCount: 0, droppedCount: 0, aliasesSaved: 0, profile: null };
  }
  const byId = new Map(items.map(it => [it.id, it]));
  const dropSet = new Set(Array.isArray(patch.dropIds) ? patch.dropIds : []);
  let updatedCount = 0;

  for (const m of (Array.isArray(patch.mappings) ? patch.mappings : [])) {
    if (!m || !m.id || dropSet.has(m.id)) continue;
    const it = byId.get(m.id);
    if (!it) continue;
    const nextCat = VALID_CANON_CATS.has(m.category) ? m.category : it.category;
    const nextLbl = m.label ? tidyText(m.label) : it.label;
    const nextVal = m.normalizedValue ? tidyText(m.normalizedValue) : it.value;
    const nextTag = m.customTag ? tidyText(m.customTag) : (it.customTag || null);

    const changed = nextCat !== it.category || nextLbl !== it.label || nextVal !== it.value || nextTag !== (it.customTag || null);
    if (!changed) continue;

    it.rawCategory ??= it.category;
    it.rawLabel ??= it.label;
    it.rawValue ??= it.value;
    it.category = nextCat;
    it.label = nextLbl;
    it.value = nextVal;
    if (nextTag) it.customTag = nextTag;
    it.mappedBy = 'llm';
    if (Number.isFinite(+m.confidence)) it.mapConfidence = +m.confidence;
    if (m.reason) it.mapReason = String(m.reason).slice(0, 120);
    updatedCount++;
  }

  let droppedCount = 0;
  const nextItems = [];
  for (const it of items) {
    if (dropSet.has(it.id) && !it.edited) {
      droppedCount++;
      continue;
    }
    nextItems.push(it);
  }

  let aliasesSaved = 0;
  if (saveAliases && Array.isArray(patch.aliasRules)) {
    const comp = patch.drawingProfile?.company || '';
    for (const ar of patch.aliasRules) {
      if (!ar?.rawKey || !ar?.category || !ar?.label) continue;
      saveLearnedAliasRule({
        company: ar.company || comp || '*',
        rawKey: ar.rawKey,
        category: ar.category,
        label: ar.label,
        customTag: ar.customTag || null
      });
      aliasesSaved++;
    }
  }

  return {
    items: nextItems,
    updatedCount,
    droppedCount,
    aliasesSaved,
    profile: patch.drawingProfile || null
  };
}

export async function runSemanticNormalizationWithLLM({ config, items, docMeta = {}, signal = null }) {
  const cfg = config || loadLLMConfig();
  if (!isLLMConfigured(cfg)) {
    throw new Error('尚未配置大模型 API，请先点击「⚙️ API 设置」填入任意纯文本或视觉模型（如 DeepSeek / Qwen-Plus / GPT-4o-mini）。');
  }
  const { systemPrompt, userPrompt, sentCount } = buildSemanticNormalizationPrompt(items, docMeta);
  const reply = await callLLMChat({
    config: { ...cfg, temperature: 0.05 },
    systemPrompt,
    messages: [{ role: 'user', content: userPrompt }],
    images: [],
    signal
  });
  const m = reply.match(/\{[\s\S]*\}/);
  if (!m) throw new Error('大模型未返回有效的语义映射 JSON，请重试或更换模型。');
  let patch;
  try {
    patch = JSON.parse(m[0]);
  } catch {
    throw new Error('大模型返回的语义映射 JSON 格式解析失败，请重试。');
  }
  const res = applySemanticNormalizationPatch(items, patch, { saveAliases: true });
  return { ...res, sentCount, rawPatch: patch };
}

// ============================================================================
// Enterprise M10-Style MCP Client + Browser Offline Fallback + Tri-Protocol Tool Calling
// ============================================================================
const MCP_TOOLS_CACHE_TTL_MS = 60_000;
let _mcpDiscoveryCache = null;
let _mcpDiscoveryTs = 0;

const BROWSER_FALLBACK_TOOLS = [
  {
    name: 'search_knowledge_base',
    description: '在本地 V2.1 IOF/QUDT 工程知识图谱（265 实体、70 标准术语、11 本体规则与情景判例）中检索相关条款、材料、标准与历史案例。',
    inputSchema: {
      type: 'object',
      properties: {
        query: { type: 'string', description: '检索关键词或问题' },
        top_k: { type: 'integer', description: '返回结果数量（默认 6）' }
      },
      required: ['query']
    }
  },
  {
    name: 'query_kg_neighbors',
    description: '在 V2.1 L1–L4 工程本体知识图谱中按实体 ID 或关键词执行 1~2 跳邻居遍历，返回 IOF/BFO/QUDT 属性与关系边。',
    inputSchema: {
      type: 'object',
      properties: {
        entity_or_keyword: { type: 'string', description: '实体 ID 或中文名称' },
        hops: { type: 'integer', description: '跳数 1 或 2（默认 1）' }
      },
      required: ['entity_or_keyword']
    }
  },
  {
    name: 'lookup_iso286_tolerance',
    description: '确定性 ISO 286-1 / GB/T 1800.1-1800.2 公差带查表与轴—孔配合间隙/过盈精确计算器。计算配合时单次传入 nominal_mm + hole_zone + shaft_zone（或 tolerance_zone="H7/h6"）即可一次返回完整结果。',
    inputSchema: {
      type: 'object',
      properties: {
        nominal_mm: { type: 'number', description: '基本尺寸 mm' },
        tolerance_zone: { type: 'string', description: '单个公差带如 H7 / h6，或组合配合如 H7/h6' },
        shaft_zone: { type: 'string', description: '轴公差带（小写）如 h6' },
        hole_zone: { type: 'string', description: '孔公差带（大写）如 H7' }
      },
      required: ['nominal_mm']
    }
  },
  {
    name: 'calc_tolerance_stackup',
    description: '确定性 1D 尺寸链叠加计算器（极值法 Worst-Case + RSS 3σ + 方差贡献占比）。',
    inputSchema: {
      type: 'object',
      properties: {
        links: {
          type: 'array',
          items: {
            type: 'object',
            properties: {
              label: { type: 'string' },
              sign: { type: 'integer', enum: [1, -1] },
              nominalMm: { type: 'number' },
              upperDevMm: { type: 'number' },
              lowerDevMm: { type: 'number' }
            },
            required: ['label', 'sign', 'nominalMm', 'upperDevMm', 'lowerDevMm']
          }
        },
        target_min_mm: { type: 'number' },
        target_max_mm: { type: 'number' },
        sigma: { type: 'number' }
      },
      required: ['links']
    }
  },
  {
    name: 'search_episodic_memory',
    description: '检索情景记忆历史判例库中的相似工程案例与闭环处置结论。',
    inputSchema: {
      type: 'object',
      properties: {
        keyword: { type: 'string', description: '检索关键词' },
        part_family: { type: 'string', description: '零件语义族' }
      }
    }
  }
];

const _LOCAL_ZH_STOPS = new Set([
  '什么', '怎么', '如何', '是否', '可以', '需要', '不能', '没有', '应该', '哪些',
  '一下', '一个', '这个', '那个', '多少', '能否', '时候', '如果', '以及', '或者',
  '进行', '处理', '使用', '通过', '属于', '里面', '上面', '下面', '之间', '产生',
  '不会', '相关', '对应', '主要', '还是', '一般', '目前', '要求', '规定', '标准',
  '国家', '行业', '测试', '方法', '问题', '企业', '产品', '材料', '系统', '控制', '设计', '限制'
]);

function normCompactLocal(s) {
  return String(s || '').toLowerCase().replace(/[\s\-_()（）【】\[\]·:：,，/]+/g, '');
}

function tokenizeLocal(s, filterStops = false) {
  const out = [];
  const matches = String(s || '').match(/[A-Za-z0-9]+(?:[._/\-+][A-Za-z0-9]+)*|[\u4e00-\u9fff]+/g) || [];
  for (const m of matches) {
    if (/^[\u4e00-\u9fff]+$/.test(m)) {
      if (m.length === 1) {
        if (!filterStops) out.push(m);
      } else {
        for (let i = 0; i < m.length - 1; i++) {
          const bg = m.slice(i, i + 2);
          if (filterStops && _LOCAL_ZH_STOPS.has(bg)) continue;
          out.push(bg);
        }
        if (m.length <= 4 && !(filterStops && _LOCAL_ZH_STOPS.has(m))) out.push(m);
      }
    } else {
      const low = m.toLowerCase();
      out.push(low);
      for (const p of low.split(/[-_/+.]/) ) {
        if (p && p !== low && p.length >= 2) out.push(p);
      }
    }
  }
  return out;
}

const _LOCAL_SYNONYM_RULES = [
  [/三元乙丙|epdn|\bepdm\b/i, ['epdm', '三元乙丙']],
  [/丁腈|丁晴|\bnbr\b/i, ['nbr', '丁腈']],
  [/黄油|润滑脂|润滑油|grease/i, ['油脂', '润滑']],
  [/发胀|swelling|swell|(?:油脂|橡胶|密封).*膨胀/i, ['溶胀']],
  [/橡皮圈|胶圈|o圈|o-?ring|rubber.*seal/i, ['o形圈', '密封圈']],
  [/拉长|pre-?stretch|stretch/i, ['预拉伸', '拉伸']],
  [/斜度|拉毛|draft\s*angle|\bdraft\b/i, ['拔模', '脱模']],
  [/侧边.*孔|垂直.*孔|侧向.*孔|\bslider\b|抽芯/i, ['滑块', '抽芯', '侧孔']],
  [/缩水|凹坑|料厚|打不满/i, ['缩痕', '壁厚', '短射']],
  [/内部凸起|乘员.*碰撞|碰撞.*划伤|凸出物/i, ['凸出物', '11552']],
  [/夹手|夹伤|夹到|夹力|\bpinch\b/i, ['防夹', 'pinch']],
  [/铅镉|六价铬|有毒重金属|\brohs\b|prohibited\s*substances/i, ['禁用物质', '30512', 'tox']],
  [/防水|防尘|waterproof|冒泡|检漏|气泡/i, ['ip', '4208', '水检', '漏气']],
  [/电磁干扰|电磁兼容|\bemc\b|收音机.*干扰/i, ['emc', '电磁']],
  [/helical|斜齿/i, ['斜齿轮', '齿轮']],
  [/dynamic\s*seal|油封.*动态/i, ['动态密封', '粗糙度']],
  [/bearing\s*seat|光洁度/i, ['粗糙度', 'ra', '轴承']]
];

function expandLocalQuery(query) {
  const prim = [...new Set(tokenizeLocal(query, true))];
  const primary = prim.length ? prim : [...new Set(tokenizeLocal(query, false))];
  const primSet = new Set(primary);
  const exp = [];
  for (const [pat, syns] of _LOCAL_SYNONYM_RULES) {
    if (pat.test(query)) {
      for (const s of syns) {
        for (const t of tokenizeLocal(s, false)) {
          if (!primSet.has(t) && !exp.includes(t)) exp.push(t);
        }
      }
    }
  }
  return { primary, expanded: exp };
}

function runBrowserFallbackTool(name, args = {}) {
  const t0 = performance.now();
  const kg = UNIFIED_KG_V2 || { entities: [], edges: [], terms: [], rules: [] };
  let data;

  if (name === 'search_knowledge_base') {
    const query = String(args.query || '').trim();
    const topK = Math.max(1, Math.min(+(args.top_k || 6), 12));
    const { primary: qToks, expanded: qExpToks } = expandLocalQuery(query);
    const qLow = query.toLowerCase();
    const qCompact = normCompactLocal(query);
    const subject = qCompact.replace(/的?(?:材料|材质|牌号|图号|规格|尺寸|型号)[?？]?$/, '');
    const glassFraction = query.match(/gf\s*(\d+(?:\.\d+)?)(?![\d.])/i)?.[1];

    // Parse structured standard citations (system, main, part, year) & normalized mm diameters (parity with kg/mcp_server.py!)
    const STD_RE = /(?:^|[^A-Za-z0-9])(GB\/T|GB|ISO|IEC|QC\/T|DIN)\s*([0-9]{3,6})(?:\s*[.\-]\s*([0-9]{1,2})(?![0-9]))?(?:(?:\s*[-—–‑－:：]\s*|\s+)((?:19|20)\d{2}))?(?![0-9])/gi;
    const DIAM_RE = /(?:直径|外径|内径|孔径|轴径|[⌀∅φΦØø])\s*(?:为|是|[=：:])?\s*(\d+(?:\.\d+)?)\s*(cm|mm|μm|µm|um|厘米|毫米|微米)?/gi;
    const normSys = s => { const u = String(s || '').toUpperCase(); return (u === 'GB' || u === 'GB/T') ? 'GB' : u; };
    const extractStdRefsLocal = txt => {
      const out = [];
      for (const m of String(txt || '').matchAll(STD_RE)) {
        out.push({ sys: normSys(m[1]), main: m[2], part: m[3] || '', year: m[4] || '' });
      }
      return out;
    };
    const extractDiamsLocal = txt => {
      const vals = [];
      const normalized = String(txt || '').replace(/(\d+(?:\.\d+)?)\s*(cm|mm|μm|µm|um|厘米|毫米|微米)\s*(直径|外径|内径|孔径|轴径)/gi,'$3$1$2');
      for (const m of normalized.matchAll(DIAM_RE)) {
        let v = +m[1];
        if (!Number.isFinite(v)) continue;
        const unit = (m[2] || 'mm').toLowerCase();
        if (unit === 'cm' || unit === '厘米') v *= 10;
        else if (unit === 'μm' || unit === 'µm' || unit === 'um' || unit === '微米') v /= 1000;
        vals.push(Math.round(v * 10000) / 10000);
      }
      return vals;
    };
    const stdRefs = extractStdRefsLocal(query);
    const stdYears = new Set(stdRefs.map(r => r.year).filter(Boolean));
    const qDiams = extractDiamsLocal(query);
    const queryCodes = new Set(qToks.filter(t => /[a-z0-9]{3,}/.test(t) && !['iso', 'gbt', 'gb/t'].includes(t) && !/^(?:19[7-9]\d|20[0-3]\d)$/.test(t) && !stdYears.has(t)));

    // 1-hop KG edge summary map for graph-aware offline ranking (without mutating display content or structured guards)
    const entLabelById = new Map((kg.entities || []).map(e => [e.id, e.label || e.id]));
    const adjById = new Map();
    for (const ed of (kg.edges || [])) {
      if (ed.predicate_id === 'hasUnit' || ed.predicate_id === 'hasAnnotation' || ed.predicate_id === 'hasSheet') continue;
      const sLbl = entLabelById.get(ed.subject_id) || ed.subject_id;
      const oLbl = entLabelById.get(ed.object_id) || ed.object_id;
      const note = ed.note ? ` ${ed.note.slice(0, 40)}` : '';
      if (!adjById.has(ed.subject_id)) adjById.set(ed.subject_id, []);
      if (!adjById.has(ed.object_id)) adjById.set(ed.object_id, []);
      adjById.get(ed.subject_id).push(`${oLbl}${note}`);
      adjById.get(ed.object_id).push(`${sLbl}${note}`);
    }

    const docs = [
      ...(kg.entities || []).map(e => {
        const isRule = e.class_id === 'ReviewRule';
        const attrs = e.attributes || {};
        const approval = isRule
          ? (attrs.approval_status || 'CANDIDATE_PENDING_REVIEW')
          : (e.origin === 'confirmed' ? 'CONFIRMED_ONTOLOGY_ENTITY' : 'EXTRACTED_ONTOLOGY_ENTITY');
        const badge = (isRule && approval !== 'APPROVED_RELEASED_RULE') ? ` · ${approval} v${attrs.source_rule_version || '0.2.0'}` : '';
        return {
          id: `KG::${e.id}`,
          source_type: 'kg_entity',
          approval_status: approval,
          title: `[${e.id}] ${e.label || e.id} (${e.class_id || ''}${badge})`,
          content: `复用层=${e.reuse_level || 'L4'} | IOF=${e.iof_uri || ''} | 别名=${(e.aliases || []).join('/')} | 属性=${JSON.stringify(attrs)}`,
          graphContext: (adjById.get(e.id) || []).slice(0, 5).join(' '),
          compactKeys: [e.id, e.label, ...(e.aliases || [])].map(normCompactLocal).filter(k => k.length >= 2)
        };
      }),
      ...(kg.terms || []).map(t => {
        const tid = t.id || t.label;
        const lbl = t.label || t.term_zh || tid;
        const als = t.aliases || t.synonyms || [];
        return {
          id: `TERM::${tid}`,
          source_type: 'kg_term',
          approval_status: 'APPROVED_TERM',
          title: `标准术语 · ${lbl}${als.length ? ` (${als.slice(0, 2).join('/')})` : ''}`,
          content: `定义：${t.definition || ''} | 领域：${t.domain || ''} | 别名：${als.join('/')}`,
          graphContext: '',
          compactKeys: [tid, lbl, ...als].map(normCompactLocal).filter(k => k.length >= 2)
        };
      }),
      ...(kg.rules || []).map(r => {
        const rid = r.rule_id || r.id;
        const lbl = r.label || r.name || rid;
        const approval = r.approval_status || 'CANDIDATE_PENDING_REVIEW';
        const ver = r.source_rule_version || '0.2.0';
        const badge = approval === 'APPROVED_RELEASED_RULE' ? '' : ` (待审未发布 · v${ver})`;
        return {
          id: `KGRULE::${rid}`,
          source_type: 'kg_rule',
          approval_status: approval,
          title: `[${rid}] ${lbl}${badge}`,
          content: `治理状态=${approval} (release=${r.release_state || 'unreleased'}, v${ver}, 出处=${r.source_rule_file || ''}) | 依据=${r.source_node || r.standard_ref || ''} | 系列=${r.family_id || ''} | 逻辑=${r.scope_desc || r.description || ''}`,
          graphContext: (adjById.get(rid) || []).slice(0, 5).join(' '),
          compactKeys: [rid, lbl].map(normCompactLocal).filter(k => k.length >= 2)
        };
      }),
      ...BUILTIN_EPISODIC_SEED.map(c => ({
        id: `MEM::${c.case_id}`,
        source_type: 'episodic_memory',
        approval_status: 'EPISODIC_REFERENCE_ONLY',
        title: `历史判例 [${c.case_id}] ${c.title}`,
        content: `${c.part_family} | ${c.material} | ${(c.rule_ids || []).join(',')} | ${c.resolution} | 关键词=${(c.keywords || []).join('、')}`,
        graphContext: (c.keywords || []).join(' '),
        compactKeys: [c.case_id, ...(c.rule_ids || [])].map(normCompactLocal).filter(k => k.length >= 2)
      }))
    ];

    // Build DF table over browser docs for principled OOV-penalized BM25 + coverage abstention
    const nDocs = docs.length || 1;
    const df = new Map();
    const docTokenSets = docs.map(d => {
      const toks = tokenizeLocal(`${d.title}\n${d.content}\n${d.graphContext || ''}`, false);
      const tf = new Map();
      for (const tok of toks) tf.set(tok, (tf.get(tok) || 0) + 1);
      for (const tok of tf.keys()) df.set(tok, (df.get(tok) || 0) + 1);
      return { tf, len: toks.length || 1 };
    });
    const avgDl = docTokenSets.reduce((a, x) => a + x.len, 0) / nDocs;
    const idfOf = tok => Math.log(1 + (nDocs - (df.get(tok) || 0) + 0.5) / ((df.get(tok) || 0) + 0.5));
    const totalPrimIdf = qToks.reduce((a, t) => a + idfOf(t), 0) || 1;

    let scored = [];
    const relatedVersionRefs = [];
    let diamConflictCount = 0;

    for (let i = 0; i < docs.length; i++) {
      const d = docs[i];
      const hay = `${d.title}\n${d.content}`;
      const hayLow = hay.toLowerCase();
      if (glassFraction && ![...hay.matchAll(/gf\s*(\d+(?:\.\d+)?)/gi)].some(m => m[1] === glassFraction)) continue;

      if (stdRefs.length > 0) {
        const dRefs = extractStdRefsLocal(hay);
        let anyExact = false, anyDiffYear = false;
        for (const qr of stdRefs) {
          const mainRe = new RegExp(`(?<![0-9])${qr.main}(?![0-9])`);
          if (!mainRe.test(hay)) continue;
          const refs = dRefs.filter(r => r.main === qr.main && r.sys === qr.sys && (!qr.part || r.part === qr.part));
          if (refs.some(r => !qr.year || r.year === qr.year)) anyExact = true;
          else if (qr.year && refs.some(r => r.year)) anyDiffYear = true;
        }
        if (!anyExact) {
          if (anyDiffYear && relatedVersionRefs.length < 5) {
            relatedVersionRefs.push({ id: d.id, title: d.title, approval_status: d.approval_status, note: '同主号但版本不一致（仅供参考）' });
          }
          continue;
        }
      }

      let docHasDiamMatch = false;
      if (qDiams.length > 0) {
        const dDiams = extractDiamsLocal(hay);
        if (dDiams.length > 0) {
          if (qDiams.some(qd => dDiams.some(dd => qd === dd))) {
            docHasDiamMatch = true;
          } else {
            diamConflictCount++;
            continue;
          }
        }
      }

      const { tf, len } = docTokenSets[i];
      let primSc = 0, expSc = 0, matchedIdf = 0, matchedCnt = 0, matchedExpCnt = 0, codeHit = false;
      for (const tok of qToks) {
        const f = tf.get(tok) || 0;
        if (f <= 0) continue;
        matchedCnt++;
        const idf = idfOf(tok);
        matchedIdf += idf;
        if (queryCodes.has(tok)) codeHit = true;
        primSc += idf * (f * 2.5) / (f + 1.5 * (0.25 + 0.75 * len / avgDl));
      }
      for (const tok of qExpToks) {
        const f = tf.get(tok) || 0;
        if (f <= 0) continue;
        matchedExpCnt++;
        const idf = idfOf(tok);
        expSc += 0.65 * idf * (f * 2.5) / (f + 1.5 * (0.25 + 0.75 * len / avgDl));
      }

      const exactHit = qCompact.length >= 2 && d.compactKeys.includes(qCompact);
      const subjHit = subject !== qCompact && d.compactKeys.includes(subject);
      let sc = primSc + expSc;
      if (subjHit) {
        sc += 16;
        primSc += 16;
        matchedIdf = Math.max(matchedIdf, totalPrimIdf * 0.5);
        matchedCnt = Math.max(matchedCnt, 1);
      }
      if (exactHit) {
        sc = Math.max(sc, 16) + 10;
        primSc = Math.max(primSc, 16);
        matchedCnt = Math.max(matchedCnt, 1);
      }
      if (sc <= 0) continue;
      if (qLow.length >= 2 && hayLow.includes(qLow)) {
        sc *= 1.4;
        primSc *= 1.3;
      }
      const cov = exactHit ? Math.max(0.5, Math.min(1, matchedIdf / totalPrimIdf)) : Math.min(1, matchedIdf / totalPrimIdf);
      scored.push({ d, sc, primSc, cov, matchedCnt, matchedExpCnt, codeHit, exactHit, subjHit, docHasDiamMatch });
    }

    if (qDiams.length > 0 && !stdRefs.length) {
      scored = scored.filter(r => r.docHasDiamMatch);
    }
    scored.sort((a, b) => b.sc - a.sc);

    const confident = scored.filter(r =>
      r.exactHit || r.subjHit ||
      (r.codeHit && r.primSc >= 7.5) ||
      (r.cov >= 0.24 && r.primSc >= 9.5) ||
      (r.matchedCnt >= 2 && r.primSc >= 14.0 && r.cov >= 0.18) ||
      (r.matchedCnt >= 1 && r.matchedExpCnt >= 1 && r.primSc >= 4.5 && r.sc >= 16.0 && r.cov >= 0.05)
    );
    const lowConfidence = confident.length === 0;
    const hits = confident.slice(0, topK).map(r => ({
      id: r.d.id,
      source_type: r.d.source_type,
      approval_status: r.d.approval_status,
      score: +r.sc.toFixed(3),
      primary_coverage: +r.cov.toFixed(3),
      matched_primary_tokens: r.matchedCnt,
      exact_entity_hit: r.exactHit,
      title: r.d.title,
      content: r.d.content
    }));
    const abstentionReason = lowConfidence
      ? (relatedVersionRefs.length && !scored.length && !diamConflictCount
        ? '浏览器离线知识库未收录所查询的标准版次，以下 related_version_references 仅列示其他相关版本供参考。'
        : (qDiams.length && diamConflictCount > 0
          ? `查询指定名义直径 (${qDiams.map(x => `Ø${x}mm`).join(', ')}) 与库内受控条款直径冲突，无匹配条款，已触发防错配拒答。`
          : '浏览器离线知识库未检索到与核心工程概念充分匹配的记录（低于置信阈值），已触发防幻觉拒答保护。'))
      : null;
    data = {
      query,
      total_indexed: docs.length,
      mode: 'browser_local_fallback',
      low_confidence: lowConfidence,
      top_coverage: scored[0] ? +scored[0].cov.toFixed(3) : 0,
      unfiltered_top_score: scored[0] ? +scored[0].sc.toFixed(3) : 0,
      abstention_reason: abstentionReason,
      related_version_references: lowConfidence ? relatedVersionRefs : [],
      hits
    };
  } else if (name === 'query_kg_neighbors') {
    const q = String(args.entity_or_keyword || '').trim().toLowerCase();
    const hops = Math.max(1, Math.min(+(args.hops || 1), 2));
    const byId = new Map((kg.entities || []).map(e => [e.id, e]));
    const seeds = (kg.entities || [])
      .filter(e => [e.id, e.label, ...(e.aliases || [])].join(' ').toLowerCase().includes(q))
      .slice(0, 5)
      .map(e => e.id);
    const visited = new Set(seeds);
    let frontier = new Set(seeds);
    const edges = [];
    const seen = new Set();
    for (let h = 0; h < hops; h++) {
      const next = new Set();
      for (const ed of (kg.edges || [])) {
        if (frontier.has(ed.subject_id) || frontier.has(ed.object_id)) {
          const sig = `${ed.subject_id}|${ed.predicate_id}|${ed.object_id}`;
          if (!seen.has(sig)) {
            seen.add(sig);
            edges.push({
              subject: `${ed.subject_id} (${byId.get(ed.subject_id)?.label || ed.subject_id})`,
              predicate: ed.predicate_id,
              object: `${ed.object_id} (${byId.get(ed.object_id)?.label || ed.object_id})`,
              note: ed.note || ''
            });
          }
          if (frontier.has(ed.subject_id) && !visited.has(ed.object_id)) next.add(ed.object_id);
          if (frontier.has(ed.object_id) && !visited.has(ed.subject_id)) next.add(ed.subject_id);
        }
      }
      for (const x of next) visited.add(x);
      frontier = next;
    }
    data = {
      query: args.entity_or_keyword,
      hops,
      matched_seeds: seeds.map(id => byId.get(id)),
      neighbor_edge_count: edges.length,
      edges: edges.slice(0, 35)
    };
  } else if (name === 'lookup_iso286_tolerance') {
    const nom = +(args.nominal_mm ?? args.nominal);
    let zone = String(args.tolerance_zone || args.fit || '').trim();
    let shaftZone = String(args.shaft_zone || '').trim();
    let holeZone = String(args.hole_zone || '').trim();
    if (zone.includes('/') && !(shaftZone && holeZone)) {
      const parts = zone.split('/').map(s => s.trim()).filter(Boolean);
      if (parts.length === 2) {
        const [a, b] = parts;
        if (/^[A-Z]/.test(a) && /^[a-z]/.test(b)) { holeZone = holeZone || a; shaftZone = shaftZone || b; zone = ''; }
        else if (/^[a-z]/.test(a) && /^[A-Z]/.test(b)) { holeZone = holeZone || b; shaftZone = shaftZone || a; zone = ''; }
      }
    }
    if (holeZone && shaftZone && /^[a-z]/.test(holeZone) && /^[A-Z]/.test(shaftZone)) {
      [holeZone, shaftZone] = [shaftZone, holeZone];
    }
    if (!zone) {
      if (holeZone && !shaftZone) { zone = holeZone; holeZone = ''; }
      else if (shaftZone && !holeZone) { zone = shaftZone; shaftZone = ''; }
    }
    if (!zone && !(shaftZone && holeZone)) {
      throw new Error('请至少提供 tolerance_zone（如 H7 或 H7/h6），或提供 hole_zone / shaft_zone');
    }
    const out = { nominal_mm: nom, standard: 'ISO 286-1 / GB/T 1800.1-1800.2' };
    if (zone) {
      const r = lookupISOTolerance(nom, zone);
      if (!r?.supported) throw new Error(`无法解析公差带: ${zone}`);
      out.single_zone = r;
    }
    if (shaftZone && holeZone) {
      const s = lookupISOTolerance(nom, shaftZone);
      const h = lookupISOTolerance(nom, holeZone);
      if (!s?.supported || !h?.supported) throw new Error('无法解析指定轴/孔公差带');
      const minC = +(h.lowerDevMm - s.upperDevMm).toFixed(4);
      const maxC = +(h.upperDevMm - s.lowerDevMm).toFixed(4);
      out.fit_analysis = {
        fit_designation: `⌀${nom} ${holeZone}/${shaftZone}`,
        hole: h,
        shaft: s,
        min_clearance_mm: minC,
        max_clearance_mm: maxC,
        fit_type: minC >= 0 ? '间隙配合 (Clearance Fit)' : (maxC <= 0 ? '过盈配合 (Interference Fit)' : '过渡配合 (Transition Fit)')
      };
    }
    data = out;
  } else if (name === 'calc_tolerance_stackup') {
    data = evaluateToleranceStackup(args.links || [], {
      minAllowedMm: args.target_min_mm ?? 0.0,
      maxAllowedMm: args.target_max_mm ?? 0.5,
      kSigma: args.sigma ?? 3
    });
  } else if (name === 'search_episodic_memory') {
    const kw = String(args.keyword || '').toLowerCase();
    const pf = String(args.part_family || '').toLowerCase();
    const matched = BUILTIN_EPISODIC_SEED.filter(c => {
      if (pf && !String(c.part_family || '').toLowerCase().includes(pf)) return false;
      if (kw && !JSON.stringify(c).toLowerCase().includes(kw)) return false;
      return true;
    });
    data = { matched_cases: matched };
  } else {
    throw new Error(`本地静态离线模式暂不支持该工具 (${name})，请通过 python3 start_workbench.py 启动本地 MCP Server`);
  }

  return {
    ok: true,
    transport: 'browser_local',
    trace_id: `local-${Date.now().toString(36)}`,
    tool: name,
    elapsed_ms: +(performance.now() - t0).toFixed(1),
    result: data,
    text: JSON.stringify(data)
  };
}

export async function discoverMcpTools(force = false) {
  const now = Date.now();
  if (!force && _mcpDiscoveryCache && (now - _mcpDiscoveryTs) < MCP_TOOLS_CACHE_TTL_MS) {
    return _mcpDiscoveryCache;
  }
  try {
    const res = await fetch('/api/mcp/tools', { cache: 'no-store' });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const j = await res.json();
    if (j?.ok && Array.isArray(j.tools)) {
      _mcpDiscoveryCache = {
        mode: 'mcp_server',
        serverInfo: j.serverInfo || { name: 'tuxi-cad-kg-mcp', version: '2.2.0' },
        tools: j.tools,
        corpus: j.corpus || { total_indexed: 0, breakdown: {}, poc_kb_mounted: false }
      };
      _mcpDiscoveryTs = now;
      return _mcpDiscoveryCache;
    }
  } catch {}
  _mcpDiscoveryCache = {
    mode: 'browser_local',
    serverInfo: { name: 'tuxi-browser-local-tools', version: '2.2.0' },
    tools: BROWSER_FALLBACK_TOOLS,
    corpus: {
      total_indexed: (UNIFIED_KG_V2?.entities?.length || 0) + (UNIFIED_KG_V2?.terms?.length || 0) + (UNIFIED_KG_V2?.rules?.length || 0) + BUILTIN_EPISODIC_SEED.length,
      breakdown: { kg_entity: UNIFIED_KG_V2?.entities?.length || 0, kg_term: UNIFIED_KG_V2?.terms?.length || 0, kg_rule: UNIFIED_KG_V2?.rules?.length || 0, episodic_memory: BUILTIN_EPISODIC_SEED.length },
      poc_kb_mounted: false
    }
  };
  _mcpDiscoveryTs = now;
  return _mcpDiscoveryCache;
}

export async function executeMcpTool(name, args = {}, signal = null) {
  // Respect mode established during discovery (prevents doomed 404 requests on static GitHub Pages deployments!)
  const disc = _mcpDiscoveryCache || await discoverMcpTools();
  if (disc?.mode === 'browser_local') {
    try {
      return runBrowserFallbackTool(name, args);
    } catch (fbErr) {
      return {
        ok: false,
        transport: 'browser_local',
        error_type: 'permanent',
        tool: name,
        error: fbErr?.message || 'Tool unavailable in static offline mode',
        elapsed_ms: 0,
        text: JSON.stringify({ error: fbErr?.message || 'Tool unavailable in static offline mode' })
      };
    }
  }

  // M10 fault classification: retry once on transient server error, degrade cleanly if local server vanished or returns static HTML 404
  for (let attempt = 1; attempt <= 2; attempt++) {
    try {
      const res = await fetch('/api/mcp/call', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name, arguments: args }),
        signal
      });
      const ctype = (res.headers?.get?.('content-type') || '').toLowerCase();
      const j = ctype.includes('json') ? await res.json().catch(() => null) : null;
      // Only treat structured JSON 400/403/404 from our MCP server as permanent tool errors;
      // non-JSON 404 means static host without backend API -> fall back to browser_local!
      if ((res.status === 400 || res.status === 403 || res.status === 404) && j && typeof j.error === 'string') {
        return {
          ok: false,
          transport: 'mcp_server',
          error_type: j.error_type || 'permanent',
          tool: name,
          error: j.error,
          elapsed_ms: j.elapsed_ms || 0,
          text: JSON.stringify({ error: j.error })
        };
      }
      if (res.ok && j) {
        return { ...j, transport: 'mcp_server' };
      }
      if (res.status === 404 && !j) {
        _mcpDiscoveryCache = { ...disc, mode: 'browser_local' };
        return runBrowserFallbackTool(name, args);
      }
      if (attempt === 2) throw new Error(j?.error || `HTTP ${res.status}`);
    } catch (err) {
      if (err?.name === 'AbortError') throw err;
      if (attempt === 2) {
        try {
          return runBrowserFallbackTool(name, args);
        } catch (fbErr) {
          return {
            ok: false,
            transport: 'browser_local',
            error_type: 'transient',
            tool: name,
            error: fbErr?.message || err?.message || 'Tool execution failed',
            elapsed_ms: 0,
            text: JSON.stringify({ error: fbErr?.message || err?.message || 'Tool execution failed' })
          };
        }
      }
    }
  }
}

function summarizeToolResult(name, execRes) {
  if (!execRes?.ok) return `调用失败: ${execRes?.error || '未知错误'}`;
  const r = execRes.result || {};
  if (name === 'search_knowledge_base') {
    if (r.low_confidence || !(r.hits?.length)) {
      return `检索 ${r.total_indexed || '?'} 条知识库：低置信度拒答（未命中充分依据）`;
    }
    return `检索 ${r.total_indexed || '?'} 条知识库，命中 ${r.hits.length} 条记录`;
  }
  if (name === 'query_kg_neighbors') return `匹配 ${r.matched_seeds?.length || 0} 个本体节点，展开 ${r.neighbor_edge_count || 0} 条关系边`;
  if (name === 'lookup_iso286_tolerance') {
    const fmtDev = v => (Number(v) > 0 ? `+${v}` : String(v));
    if (r.fit_analysis) return `${r.fit_analysis.fit_designation}：${r.fit_analysis.fit_type} [${r.fit_analysis.min_clearance_mm} ~ ${r.fit_analysis.max_clearance_mm} mm]`;
    if (r.single_zone) return `⌀${r.nominal_mm} ${r.single_zone.zone || r.single_zone.zoneCode}：${fmtDev(r.single_zone.lower_dev_mm ?? r.single_zone.lowerDevMm)} ~ ${fmtDev(r.single_zone.upper_dev_mm ?? r.single_zone.upperDevMm)} mm`;
  }
  if (name === 'calc_tolerance_stackup') return `状态 ${r.status} | 极值 [${r.wcMinMm}~${r.wcMaxMm}] | RSS [${r.rssMinMm}~${r.rssMaxMm}] mm`;
  if (name === 'search_episodic_memory') return `命中 ${r.matched_cases?.length || 0} 条历史判例 / ${r.matched_aliases?.length || 0} 条别名`;
  if (name === 'get_ontology_evolution_status') return `本体 v${r.ontology_meta?.version || '2.1'} · 提案 ${r.proposals?.length || 0} 份`;
  if (name === 'propose_ontology_gap') return `已提交至程序记忆候选池 (${r.event?.event_id || 'OK'})`;
  return '执行成功';
}

function toOpenAITools(tools) {
  return tools.map(t => ({
    type: 'function',
    function: { name: t.name, description: t.description, parameters: t.inputSchema }
  }));
}

function toGeminiTools(tools) {
  const cleanSchema = (s) => {
    if (!s || typeof s !== 'object') return s;
    const out = {};
    for (const [k, v] of Object.entries(s)) {
      if (k === 'default' || k === 'additionalProperties') continue;
      if (k === 'properties' && v && typeof v === 'object') {
        out.properties = Object.fromEntries(Object.entries(v).map(([pk, pv]) => [pk, cleanSchema(pv)]));
      } else if (k === 'items') {
        out.items = cleanSchema(v);
      } else {
        out[k] = v;
      }
    }
    return out;
  };
  return [{
    functionDeclarations: tools.map(t => ({
      name: t.name,
      description: t.description,
      parameters: cleanSchema(t.inputSchema)
    }))
  }];
}

function toAnthropicTools(tools) {
  return tools.map(t => ({
    name: t.name,
    description: t.description,
    input_schema: t.inputSchema
  }));
}

// One non-streaming LLM turn supporting native Function Calling across OpenAI / Gemini / Anthropic
async function callLLMToolStep({ cfg, systemPrompt, convMessages, images = [], tools, signal, temp }) {
  const protocol = cfg.protocol || 'openai';

  if (protocol === 'gemini') {
    const base = String(cfg.baseUrl || 'https://generativelanguage.googleapis.com/v1beta').replace(/\/+$/, '');
    const endpoint = `${base}/models/${encodeURIComponent(cfg.model)}:generateContent?key=${encodeURIComponent(cfg.apiKey)}`;
    const res = await fetch(endpoint, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        ...(systemPrompt ? { system_instruction: { parts: [{ text: systemPrompt }] } } : {}),
        contents: convMessages,
        tools: toGeminiTools(tools),
        generationConfig: { temperature: temp }
      }),
      signal
    });
    if (!res.ok) {
      const errTxt = await res.text().catch(() => '');
      const err = new Error(`Gemini Tool API 错误 (${res.status}): ${errTxt.slice(0, 220)}`);
      err.httpStatus = res.status;
      throw err;
    }
    const j = await res.json();
    const parts = j?.candidates?.[0]?.content?.parts || [];
    const calls = parts.filter(p => p.functionCall).map((p, i) => ({
      id: `gem_call_${Date.now()}_${i}`,
      name: p.functionCall.name,
      args: p.functionCall.args || {}
    }));
    const text = parts.filter(p => typeof p.text === 'string').map(p => p.text).join('');
    return { text, toolCalls: calls, rawAssistantMsg: { role: 'model', parts } };
  }

  if (protocol === 'anthropic') {
    const base = String(cfg.baseUrl || 'https://api.anthropic.com/v1').replace(/\/+$/, '');
    const endpoint = /\/messages$/i.test(base) ? base : `${base}/messages`;
    const res = await fetch(endpoint, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-api-key': cfg.apiKey,
        'anthropic-version': '2023-06-01',
        'anthropic-dangerous-direct-browser-access': 'true'
      },
      body: JSON.stringify({
        model: cfg.model,
        max_tokens: 4096,
        temperature: temp,
        ...(systemPrompt ? { system: systemPrompt } : {}),
        tools: toAnthropicTools(tools),
        messages: convMessages
      }),
      signal
    });
    if (!res.ok) {
      const errTxt = await res.text().catch(() => '');
      const err = new Error(`Claude Tool API 错误 (${res.status}): ${errTxt.slice(0, 220)}`);
      err.httpStatus = res.status;
      throw err;
    }
    const j = await res.json();
    const blocks = j?.content || [];
    const calls = blocks.filter(b => b.type === 'tool_use').map(b => ({
      id: b.id,
      name: b.name,
      args: b.input || {}
    }));
    const text = blocks.filter(b => b.type === 'text').map(b => b.text).join('');
    return { text, toolCalls: calls, rawAssistantMsg: { role: 'assistant', content: blocks } };
  }

  // OpenAI-Compatible (DeepSeek / Qwen / SiliconFlow / GLM / OpenAI / Ollama)
  const url = resolveOpenAIEndpoint(cfg.baseUrl);
  const headers = { 'Content-Type': 'application/json' };
  if (cfg.apiKey) headers['Authorization'] = `Bearer ${cfg.apiKey}`;
  const res = await fetch(url, {
    method: 'POST',
    headers,
    body: JSON.stringify({
      model: cfg.model,
      messages: systemPrompt ? [{ role: 'system', content: systemPrompt }, ...convMessages] : convMessages,
      tools: toOpenAITools(tools),
      tool_choice: 'auto',
      temperature: temp,
      stream: false
    }),
    signal
  });
  if (!res.ok) {
    const errTxt = await res.text().catch(() => '');
    const err = new Error(`OpenAI Tool API 错误 (${res.status}): ${errTxt.slice(0, 220)}`);
    err.httpStatus = res.status;
    throw err;
  }
  const j = await res.json();
  const msg = j?.choices?.[0]?.message || {};
  const calls = (msg.tool_calls || []).map(tc => {
    let parsedArgs = {};
    try { parsedArgs = JSON.parse(tc.function?.arguments || '{}'); } catch {}
    return { id: tc.id || `tc_${Date.now()}`, name: tc.function?.name, args: parsedArgs };
  });
  return {
    text: msg.content || '',
    toolCalls: calls,
    rawAssistantMsg: {
      role: 'assistant',
      content: msg.content || null,
      ...(msg.tool_calls?.length ? { tool_calls: msg.tool_calls } : {})
    }
  };
}

/**
 * Full Enterprise Agentic Chat with MCP Tool Discovery, Multi-Round Tool Calling,
 * Real-time Trace Callbacks, and Graceful Query-Time RAG Fallback if model lacks Function Calling.
 */
export async function runAgenticLLMChat({
  config,
  systemPrompt,
  messages,
  images = [],
  enableMcp = true,
  maxRounds = 5,
  onToken = null,
  onToolTrace = null,
  signal = null
}) {
  const cfg = config || loadLLMConfig();
  if (!isLLMConfigured(cfg)) {
    throw new Error('尚未配置大模型 API Key 或模型名称，请先点击「⚙️ API 设置」完成配置。');
  }
  if (!enableMcp) {
    const text = await callLLMChat({ config: cfg, systemPrompt, messages, images, onToken, signal });
    return { text, traces: [], mode: 'direct_chat' };
  }

  const discovery = await discoverMcpTools();
  const tools = discovery.tools || [];
  if (!tools.length) {
    const text = await callLLMChat({ config: cfg, systemPrompt, messages, images, onToken, signal });
    return { text, traces: [], mode: 'direct_chat' };
  }

  const protocol = cfg.protocol || 'openai';
  const temp = Number.isFinite(+cfg.temperature) ? +cfg.temperature : 0.2;
  const traces = [];

  // Format initial conversation per protocol
  let convMessages;
  if (protocol === 'gemini') {
    convMessages = messages.map((m, idx) => {
      const isLastUser = m.role === 'user' && idx === messages.length - 1 && images?.length > 0;
      const parts = [{ text: m.content }];
      if (isLastUser) {
        for (const img of images) parts.push({ inline_data: { mime_type: img.mimeType || 'image/jpeg', data: img.base64 } });
      }
      return { role: m.role === 'assistant' ? 'model' : 'user', parts };
    });
  } else if (protocol === 'anthropic') {
    convMessages = messages.map((m, idx) => {
      const isLastUser = m.role === 'user' && idx === messages.length - 1 && images?.length > 0;
      if (!isLastUser) return { role: m.role, content: m.content };
      return {
        role: 'user',
        content: [
          ...images.map(img => ({ type: 'image', source: { type: 'base64', media_type: img.mimeType || 'image/jpeg', data: img.base64 } })),
          { type: 'text', text: m.content }
        ]
      };
    });
  } else {
    convMessages = messages.map((m, idx) => {
      const isLastUser = m.role === 'user' && idx === messages.length - 1 && images?.length > 0;
      if (!isLastUser) return { role: m.role, content: m.content };
      return {
        role: 'user',
        content: [{ type: 'text', text: m.content }, ...images.map(img => ({ type: 'image_url', image_url: { url: img.dataUrl } }))]
      };
    });
  }

  try {
    for (let round = 1; round <= maxRounds; round++) {
      const step = await callLLMToolStep({ cfg, systemPrompt, convMessages, images, tools, signal, temp });
      if (!step.toolCalls?.length) {
        const finalText = step.text || '';
        if (onToken && finalText) onToken(finalText, finalText);
        return { text: finalText, traces, mode: discovery.mode };
      }

      convMessages.push(step.rawAssistantMsg);

      const toolResultParts = [];
      for (const tc of step.toolCalls) {
        const trace = {
          id: tc.id,
          round,
          tool: tc.name,
          args: tc.args,
          status: 'running',
          transport: discovery.mode,
          elapsed_ms: 0,
          summary: '正在执行 MCP 工具…',
          resultPreview: ''
        };
        traces.push(trace);
        onToolTrace?.([...traces]);

        const execRes = await executeMcpTool(tc.name, tc.args, signal);
        trace.status = execRes.ok ? 'done' : 'error';
        trace.transport = execRes.transport || discovery.mode;
        trace.elapsed_ms = execRes.elapsed_ms || 0;
        trace.trace_id = execRes.trace_id || '';
        trace.summary = summarizeToolResult(tc.name, execRes);
        trace.resultPreview = (execRes.text || '').slice(0, 1600);
        trace.fullResultText = (execRes.text || '').slice(0, 4500);
        onToolTrace?.([...traces]);

        const toolContent = (execRes.text || JSON.stringify({ error: execRes.error })).slice(0, 7000);
        if (protocol === 'gemini') {
          toolResultParts.push({
            functionResponse: {
              name: tc.name,
              response: execRes.ok ? (execRes.result || { text: toolContent }) : { error: execRes.error }
            }
          });
        } else if (protocol === 'anthropic') {
          toolResultParts.push({
            type: 'tool_result',
            tool_use_id: tc.id,
            content: toolContent,
            is_error: !execRes.ok
          });
        } else {
          convMessages.push({
            role: 'tool',
            tool_call_id: tc.id,
            name: tc.name,
            content: toolContent
          });
        }
      }

      if (protocol === 'gemini') {
        convMessages.push({ role: 'user', parts: toolResultParts });
      } else if (protocol === 'anthropic') {
        convMessages.push({ role: 'user', content: toolResultParts });
      }
    }

    // Reached maxRounds: run final combine_generate streaming call summarizing gathered tool evidence
    const toolEvidenceNote = '\n\n=== MCP 工具调用已收集完毕，请基于以上全部工具返回数据给出严谨、带引用的最终工程回答 ===';
    const lastUserText = messages[messages.length - 1]?.content || '';
    const collectedSummary = traces.map(t => `[工具 ${t.tool}] (${t.summary}): ${(t.fullResultText || t.resultPreview || '').slice(0, 3500)}`).join('\n');
    const finalText = await callLLMChat({
      config: cfg,
      systemPrompt: `${systemPrompt}${toolEvidenceNote}\n${collectedSummary}`,
      messages: [...messages.slice(0, -1), { role: 'user', content: lastUserText }],
      images,
      onToken,
      signal
    });
    return { text: finalText, traces, mode: discovery.mode };
  } catch (err) {
    if (err?.name === 'AbortError') throw err;
    // Graceful M10 Degradation: if model rejects Function Calling (400/422), run automatic Query-time RAG and stream answer
    if (err?.httpStatus === 400 || err?.httpStatus === 422 || /tool|function/i.test(err?.message || '')) {
      const userQ = messages[messages.length - 1]?.content || '';
      const ragTrace = {
        id: `rag_fallback_${Date.now()}`,
        round: 1,
        tool: 'search_knowledge_base',
        args: { query: userQ.slice(0, 80), top_k: 6 },
        status: 'running',
        transport: discovery.mode,
        elapsed_ms: 0,
        summary: '当前模型不支持原生工具调用，已自动降级为 Query-time 知识库 RAG 检索…',
        resultPreview: ''
      };
      traces.push(ragTrace);
      onToolTrace?.([...traces]);

      const ragRes = await executeMcpTool('search_knowledge_base', { query: userQ, top_k: 6 }, signal);
      ragTrace.status = ragRes.ok ? 'done' : 'error';
      ragTrace.transport = ragRes.transport || discovery.mode;
      ragTrace.elapsed_ms = ragRes.elapsed_ms || 0;
      ragTrace.summary = `自动降级 RAG：${summarizeToolResult('search_knowledge_base', ragRes)}`;
      ragTrace.resultPreview = (ragRes.text || '').slice(0, 1600);
      onToolTrace?.([...traces]);

      const ragBlock = ragRes.ok
        ? (ragRes.result?.low_confidence || !(ragRes.result?.hits?.length)
          ? `\n\n=== Query-time 知识库 RAG 置信度拒答提示 ===\n${ragRes.result?.abstention_reason || '知识库中未检索到与当前问题充分匹配的记录，请明确告知用户知识库无相关依据，切勿编造。'}`
          : `\n\n=== Query-time 知识库 RAG 补充检索命中 (${ragRes.result.hits.length} 条) ===\n${ragRes.result.hits.map((h, i) => `[KB-${i + 1}] (${h.source_type} · ${h.approval_status || 'APPROVED'}) ${h.title}: ${h.content}`).join('\n')}`)
        : '';
      const text = await callLLMChat({
        config: cfg,
        systemPrompt: `${systemPrompt}${ragBlock}`,
        messages,
        images,
        onToken,
        signal
      });
      return { text, traces, mode: 'rag_fallback' };
    }
    throw err;
  }
}
