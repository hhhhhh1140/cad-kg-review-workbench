/**
 * memory-engine.js — Four-Layer Local Memory Engineering & Controlled Ontology Self-Iteration Client.
 * Works identically in Browser (Local API + Offline localStorage fallback) and Node.js CLI.
 */
import { resolveQudtUnit } from './ontology-kg.js';

const LOCAL_FB_KEY = 'tuxi_memory_feedback_v1';

export const BUILTIN_EPISODIC_SEED = [
  {
    case_id: 'EP-2026-001',
    title: '驱动电机轴轴承安装面 Ra 3.2 → Ra 0.8 整改闭环（同时引发跨图轴径失配）',
    part_family: 'motor_shaft',
    material: '40Cr',
    rule_ids: ['R-FUNC-01', 'R-FIT-01'],
    keywords: ['轴承安装面', 'BearingSeat', 'Ra 3.2', 'Ra 0.8', 'h6', 'H7', '电机轴'],
    decision: 'CONFIRMED_DEFECT',
    resolution: '将轴承位表面粗糙度由 Ra 3.2 磨削加严至 Ra 0.8；复审时同步检出轴径改 ⌀13 h6 但配合孔仍为 ⌀12 H7，已联动修订端盖配合孔',
    ecn_ref: 'DEMO-ECN-2026-01',
    reuse_level: 'L3',
    status: 'ACTIVE'
  },
  {
    case_id: 'EP-2026-002',
    title: '摇窗电机 O 形密封圈材料禁忌与预拉伸率核验（严禁 EPDM）',
    part_family: 'elastomer_seal',
    material: 'NBR',
    rule_ids: ['JC-R-SEAL-NBR', 'JC-R-GREASE-RUBBER', 'JC-R-SEAL-FIT'],
    keywords: ['O形圈', '密封圈', 'NBR', 'EPDM', '油脂', '预拉伸', '斜齿轮'],
    decision: 'CONFIRMED_DEFECT',
    resolution: '油脂接触橡胶件严禁替换 EPDM（遇油溶胀卡死），V28/578 系列强制采用 NBR 且预拉伸率受控于 0%~6%/8% 窗口',
    ecn_ref: 'ECN-260702002',
    reuse_level: 'L4',
    status: 'ACTIVE'
  },
  {
    case_id: 'EP-2026-003',
    title: 'PBT+GF30% 霍尔齿轮盒 3D-DFM 中心柱多体嵌套与 X 轴拔模/侧孔抽芯复核',
    part_family: 'plastic_housing',
    material: 'PBT+GF30%',
    rule_ids: ['R-3D-04', 'R-3D-08', 'R-3D-09', 'R-3D-10'],
    keywords: ['齿轮盒', 'PBT+GF30', '中心柱', '拔模', '侧孔', '滑块', '壁厚', '缩痕'],
    decision: 'CONFIRMED_DEFECT',
    resolution: '多实体中心柱（H/D≈5.05）须确认嵌件注塑工艺或一体式布尔合并；玻纤料立壁拔模角建议 ≥1.5°，Z 轴侧孔配置滑块抽芯并掏胶控制厚壁缩痕',
    ecn_ref: 'DFM-MJ082677-V01',
    reuse_level: 'L3',
    status: 'ACTIVE'
  },
  {
    case_id: 'EP-2026-004',
    title: '金属冲压大壳单件水检 ≠ 整机 IP 型式试验（避免混淆放行）',
    part_family: 'housing_cover',
    material: 'BDJ3+ZM',
    rule_ids: ['JC-R-GEARBOX-MATERIAL', 'JC-R-HOUSING-LEAK', 'JC-R-IP'],
    keywords: ['大壳', 'BDJ3+ZM', '浸水', '漏气', 'IP', '镀锌铝镁', '法兰轴承座'],
    decision: 'APPROVED_BOUNDARY',
    resolution: '金属大壳不适用塑料齿轮盒 PBT+GF30% 规则（NOT_APPLICABLE）；单件治具浸水冒泡检验不可直接替代 GB/T 4208 整机装配态 IP 报告',
    ecn_ref: 'DW303101-Rev1.7',
    reuse_level: 'L4',
    status: 'ACTIVE'
  }
];

// 1. Automatic Ontology & QUDT Gap Sensor (runs on every 2D/3D review)
export function detectOntologyGaps(edm, review, stepData = null) {
  const gaps = [];
  const meta = edm?.L2_Specifications?.metadata || {};
  const ont = edm?.L6_Ontology || null;
  const partFamily = edm?.L5_Context?.partFamily || 'general_machined';
  const drawingName = edm?.rawDoc?.name || meta.docName || stepData?.fileName || '';
  const fp = review?.runMeta?.docFingerprint || '';

  // Gap 1: Unmapped MaterialGrade
  if (meta.material && (!ont || !ont.identity?.materialMatch)) {
    const rawMat = String(meta.material).trim();
    const matFamily = /AL|6061|ADC|7075|铝/i.test(rawMat)
      ? '铝合金'
      : (/40Cr|45#|S45C|Q235|SUS|304|钢/i.test(rawMat) ? '合金钢/不锈钢' : (/PBT|PA66|POM|ABS|PC|PPS/i.test(rawMat) ? '工程塑料' : '工程材料'));
    gaps.push({
      gapKey: `MAT::${rawMat.toUpperCase()}`,
      severity: 'HIGH',
      category: 'C_ONTOLOGY_GAP',
      event_type: 'unmapped_material',
      title: `未收录材料牌号「${rawMat}」`,
      detail: `图栏材料「${rawMat}」在当前 L1–L4 受控 MaterialGrade 本体库中未命中，建议提案纳管至 L3 行业材料库（归类：${matFamily}，对齐 iof-core:RawMaterial）。`,
      eventPayload: {
        doc_fingerprint: fp,
        drawing_name: drawingName,
        part_family: partFamily,
        category: 'C_ONTOLOGY_GAP',
        event_type: 'unmapped_material',
        evidence_ref: `${drawingName}#titleblock-material`,
        payload: { raw_material: rawMat, suggested_family: matFamily, suggested_level: 'L3', note: `来自图纸 ${drawingName} 的未映射材料牌号` }
      }
    });
  }

  // Gap 2: Unknown QUDT Units on Dimensions or Roughness
  const unknownUnits = new Set();
  for (const d of (edm?.L2_Specifications?.dimensions || [])) {
    if (d.unit && !resolveQudtUnit(d.unit)) unknownUnits.add(d.unit);
  }
  for (const r of (edm?.L2_Specifications?.roughness || [])) {
    if (r.unit && !resolveQudtUnit(r.unit)) unknownUnits.add(r.unit);
  }
  for (const u of unknownUnits) {
    gaps.push({
      gapKey: `UNIT::${u}`,
      severity: 'MEDIUM',
      category: 'C_ONTOLOGY_GAP',
      event_type: 'unmapped_unit',
      title: `未映射 QUDT 单位「${u}」`,
      detail: `提取到非标单位写法「${u}」，尚未映射至 L1 QUDT 标准单位 URI，可能导致跨图换算受阻。`,
      eventPayload: {
        doc_fingerprint: fp,
        drawing_name: drawingName,
        part_family: partFamily,
        category: 'C_ONTOLOGY_GAP',
        event_type: 'unmapped_unit',
        evidence_ref: `${drawingName}#unit`,
        payload: { raw_unit: u, target_qudt_curie: 'unit:MilliM' }
      }
    });
  }

  // Gap 3: UNKNOWN Rules (missing role / missing cross-drawing evidence)
  const unknownRules = (review?.results || []).filter(r => r.status === 'UNKNOWN');
  for (const ur of unknownRules.slice(0, 4)) {
    gaps.push({
      gapKey: `UNK::${ur.ruleId}`,
      severity: 'MEDIUM',
      category: 'C_ONTOLOGY_GAP',
      event_type: 'high_unknown_rule',
      title: `缺证阻断规则 ${ur.ruleId}（UNKNOWN）`,
      detail: `${ur.title}：${ur.actualValue}。可在审核面板人工确认角色/裁定后自动沉淀至语义/情景记忆。`,
      eventPayload: {
        doc_fingerprint: fp,
        drawing_name: drawingName,
        part_family: partFamily,
        category: 'C_ONTOLOGY_GAP',
        event_type: 'high_unknown_rule',
        evidence_ref: `${drawingName}#${ur.ruleId}`,
        payload: { rule_id: ur.ruleId, rule_title: ur.title, actual_value: ur.actualValue }
      }
    });
  }

  // Gap 4: 3D STEP DFM Feature / Material Alias Gap
  if (stepData && stepData.features3D?.draft) {
    const pullAx = stepData.features3D.draft.defaultPullAxis;
    const dr = stepData.features3D.draft.axes?.[pullAx];
    if (dr && dr.sideActionHoles?.length > 0) {
      gaps.push({
        gapKey: `3D-SLIDER::${stepData.fileName}`,
        severity: 'LOW',
        category: 'C_ONTOLOGY_GAP',
        event_type: 'unmapped_part_class',
        title: `3D 注塑侧孔/滑块特征 (${dr.sideActionHoles.length} 处) 建议实例化至 L3 MoldedFeature`,
        detail: `在 ${stepData.fileName} 沿 ${pullAx} 轴脱模检出 ${dr.sideActionHoles.length} 处侧向孔，可结合模具 DFM 结论沉淀至 L3 注塑情景案例库。`,
        eventPayload: {
          doc_fingerprint: fp || stepData.fileName,
          drawing_name: stepData.fileName,
          part_family: 'plastic_housing',
          category: 'C_ONTOLOGY_GAP',
          event_type: 'unmapped_part_class',
          evidence_ref: `${stepData.fileName}#draft-${pullAx}`,
          payload: { class_hint: 'MoldedFeature', side_holes: dr.sideActionHoles.length, pull_axis: pullAx }
        }
      });
    }
  }

  return gaps;
}

// 2. Episodic Memory Similarity Recall (non-blocking engineering precedents)
export function recallEpisodicPrecedents(edm, review, stepData = null, casesPool = null, threeSource = null) {
  const pool = (Array.isArray(casesPool) && casesPool.length ? casesPool : BUILTIN_EPISODIC_SEED)
    .filter(c => (c.status || 'ACTIVE') === 'ACTIVE');
  const partFamily = edm?.L5_Context?.partFamily || (stepData && /齿轮盒|盒|壳/.test(stepData.fileName) ? 'plastic_housing' : '');
  const meta = edm?.L2_Specifications?.metadata || {};
  const rawMat = String(meta.material || '').toUpperCase();
  const fullText = [
    edm?.rawDoc?.name, meta.partName, meta.material,
    ...(edm?.L2_Specifications?.techNotes || []).map(n => n.value),
    stepData?.fileName
  ].filter(Boolean).join(' ').toUpperCase();

  const alertRuleIds = new Set([
    ...(review?.results || []).filter(r => ['FAIL', 'WARNING', 'UNKNOWN'].includes(r.status)).map(r => r.ruleId),
    ...(threeSource?.checks || []).filter(c => ['FAIL', 'WARNING'].includes(c.status)).map(c => c.ruleId)
  ]);

  const scored = [];
  for (const c of pool) {
    let score = 0;
    const reasons = [];
    if (partFamily && c.part_family === partFamily) {
      score += 35;
      reasons.push(`同零件语义族 (${partFamily})`);
    }
    const matchedRules = (c.rule_ids || []).filter(rid => alertRuleIds.has(rid));
    if (matchedRules.length) {
      score += matchedRules.length * 30;
      reasons.push(`命中同类告警规则 ${matchedRules.join('、')}`);
    }
    if (c.material && rawMat && (rawMat.includes(c.material.toUpperCase()) || c.material.toUpperCase().includes(rawMat))) {
      score += 25;
      reasons.push(`同材料体系 (${c.material})`);
    }
    const hitKws = (c.keywords || []).filter(kw => kw && fullText.includes(String(kw).toUpperCase()));
    if (hitKws.length) {
      score += Math.min(30, hitKws.length * 10);
      reasons.push(`特征关键词命中：${hitKws.slice(0, 3).join('、')}`);
    }
    if (score >= 25) {
      scored.push({ ...c, matchScore: Math.min(99, score), matchReasons: reasons });
    }
  }
  return scored.sort((a, b) => b.matchScore - a.matchScore).slice(0, 4);
}

// 3. Browser Local Storage Fallback Helpers
function readOfflineFeedback() {
  try {
    if (typeof localStorage === 'undefined') return [];
    return JSON.parse(localStorage.getItem(LOCAL_FB_KEY) || '[]');
  } catch { return []; }
}
function writeOfflineFeedback(list) {
  try {
    if (typeof localStorage !== 'undefined') localStorage.setItem(LOCAL_FB_KEY, JSON.stringify(list.slice(-100)));
  } catch {}
}

// 4. Local Server API Client with Graceful Static Fallback
export async function fetchMemoryStatus() {
  try {
    if (typeof fetch !== 'function') throw new Error('no fetch');
    const res = await fetch('/api/memory/status', { cache: 'no-store' });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const j = await res.json();
    if (j && j.ok) return j;
  } catch {}
  const localFb = readOfflineFeedback();
  return {
    ok: true,
    mode: 'browser_offline',
    ontology_meta: { version: '2.1.0', classes: 40, relations: 46, entities: 265, edges: 382 },
    counts: {
      feedback_total: localFb.length,
      feedback_open: localFb.filter(e => (e.status || 'OPEN') === 'OPEN').length,
      feedback_conflict: localFb.filter(e => e.status === 'CONFLICT').length,
      feedback_expired: 0,
      feedback_resolved: 0,
      episodic_active: BUILTIN_EPISODIC_SEED.length,
      material_aliases: 3,
      role_bindings: 1,
      proposals_total: 0,
      proposals_pending: 0,
      proposals_approved: 0
    },
    feedback_events: [...localFb].reverse(),
    episodic_cases: BUILTIN_EPISODIC_SEED,
    semantic_aliases: { material_aliases: [], qudt_unit_aliases: [], title_field_aliases: [], functional_role_bindings: [] },
    proposals: [],
    changelog: []
  };
}

async function postApi(url, payload = {}) {
  const res = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload)
  });
  const j = await res.json();
  if (!res.ok || !j.ok) throw new Error(j.error || `HTTP ${res.status}`);
  return j;
}

export async function submitFeedbackEvent(event) {
  try {
    return await postApi('/api/memory/feedback', event);
  } catch {
    const list = readOfflineFeedback();
    const ev = {
      event_id: `FB-LOCAL-${Date.now()}`,
      timestamp: new Date().toISOString(),
      status: 'OPEN',
      ...event
    };
    list.push(ev);
    writeOfflineFeedback(list);
    return { ok: true, mode: 'browser_offline', event: ev, conflict: false };
  }
}

export async function requestMemoryDecay() { return postApi('/api/memory/decay', {}); }
export async function requestPropose() { return postApi('/api/ontology/propose', {}); }
export async function requestSandbox(proposalId) { return postApi('/api/ontology/sandbox', { proposal_id: proposalId }); }
export async function requestApprove(proposalId, actor = '领域专家', note = '') {
  return postApi('/api/ontology/approve', { proposal_id: proposalId, actor, note });
}
export async function requestReject(proposalId, actor = '领域专家', reason = '') {
  return postApi('/api/ontology/reject', { proposal_id: proposalId, actor, reason });
}

export function buildFeedbackJsonlText(events = []) {
  return (events || []).map(e => JSON.stringify(e)).join('\n') + (events.length ? '\n' : '');
}
