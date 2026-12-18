// Pure-Browser API LLM Engineering Review Assistant & Multimodal VLM Fallback Parser
// Supports OpenAI-Compatible (DeepSeek / Qwen / SiliconFlow / GLM / OpenRouter / OpenAI / Ollama), Gemini & Claude.
import { renderPage, enhanceBlueprintCanvas, tidyText } from './recognition.js?v=20261202a';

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
export function buildDrawingSystemPrompt({ data, edm, review, completeness, mateDoc, stepData, dfmData, threeSourceReport, recalledPrecedents = [] }) {
  if (!data?.items?.length || !edm || !review) {
    return [
      '你是「图析」CAD 工程图智能审图与 V2 工程本体专家助手。',
      '当前工作台尚未加载已解析的图纸条目，请引导用户先上传 PDF/图纸或选择示例图纸，也可直接解答机械制图 GB/T、公差配合与精成摇窗电机 DRB 规范问题。'
    ].join('\n');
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
    `- 统计：必改 FAIL=${c.FAIL || 0}｜风险预警 WARNING=${c.WARNING || 0}｜待确认 UNKNOWN=${c.UNKNOWN || 0}｜通过 PASS=${c.PASS || 0}｜不适用=${c.NOT_APPLICABLE || 0}${review.manualDecisionCount ? `（其中人工判定 ${review.manualDecisionCount} 项）` : ''}`
  );
  for (const r of review.results) {
    const manualTag = r.manualDecision ? ` · 人工判定:${r.manualDecision.status}` : '';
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
  if (coreTitleHit <= coreTitleTotal - 2) reasons.push(`标题栏核心字段仅命中 ${coreTitleHit}/${coreTitleTotal} 项`);

  const needsNormalization = reasons.length > 0 && matchScorePct < 82;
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
