// Interactive Knowledge Graph Visual Explorer (Fuses Unified V2 KG + Live CAD Extracted Subgraph)
import { UNIFIED_KG_V2 } from './ontology-kg.js';

let visLoadPromise = null;
function ensureVisNetwork() {
  if (window.vis?.Network) return Promise.resolve(window.vis);
  if (visLoadPromise) return visLoadPromise;
  visLoadPromise = new Promise((resolve, reject) => {
    const s = document.createElement('script');
    s.src = new URL('vendor/vis-network.min.js', document.baseURI).href;
    s.onload = () => window.vis?.Network ? resolve(window.vis) : reject(new Error('vis-network 初始化失败'));
    s.onerror = () => { visLoadPromise = null; reject(new Error('未能加载本地 vis-network.min.js')); };
    document.head.appendChild(s);
  });
  return visLoadPromise;
}

const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const shortLabel = (t, max = 13) => (t && t.length > max ? t.slice(0, max) + '…' : String(t || ''));

const ORIGIN_META = {
  cad_live: { label: '当前图纸实时抽取', short: '当前图纸', lightColor: '#15803d', darkColor: '#4ade80', dashed: false },
  fact: { label: '已核定工程事实', short: '工程事实', lightColor: '#8b8d86', darkColor: '#787770', dashed: false },
  ontology: { label: '本体结构关系', short: '本体关系', lightColor: '#e07b00', darkColor: '#f39c38', dashed: false },
  inferred: { label: '图模式规则推理', short: '规则推理', lightColor: '#1f8f8a', darkColor: '#3ec6be', dashed: true },
  extracted: { label: '底座图纸/失效抽取', short: '底座抽取', lightColor: '#7e57c2', darkColor: '#a78bfa', dashed: false }
};

const RELCAT_META = {
  governance: '项目治理与标准引用',
  product: '产品系列与 BOM 实例化',
  drawing: '图纸、标注与几何特征',
  spec: '材料、尺寸与工艺规格',
  rule: '评审规则与作用域',
  inference: '本体推理评审结论',
  quality: '历史失效 FMEA 与 ECN',
  document: '文档条款与术语定义'
};

const BASE_PRESETS = [
  { id: 'current_drawing', label: '🎯 当前解析图纸融合图谱', scope: 'current', focus: null, hops: 0 },
  { id: 'all', label: '🌐 全部底座+当前图', scope: 'all', focus: null, hops: 0 },
  { id: 'v28_nbr', label: 'V28 密封圈 NBR 推理', scope: 'all', focus: 'JC-R-SEAL-NBR', hops: 2 },
  { id: 'seal_ra', label: '斜齿轮 Ø27 动态密封面', scope: 'all', focus: 'JC-FEAT-GEAR-PHI27', hops: 2 },
  { id: 'housing', label: 'V28 大壳双变体与工艺', scope: 'all', focus: 'JC-PARTREV-HOUSING', hops: 2 },
  { id: 'fmea', label: '历史失效 FMEA 闭环', scope: 'all', focus: 'JC-PART-BUFFER', hops: 2 },
  { id: 'v28_bom', label: 'V28 减速箱 BOM 与材料', scope: 'all', focus: 'JC-ASM-GEARBOX-V28', hops: 2 },
  { id: 'standards', label: '4 大国标与 DRB 体系', scope: 'all', focus: 'JC-PROJ-POC', hops: 2 }
];

export function createKGExplorer(container, { onLocateBox, onAskAI } = {}) {
  const CLASS_MAP = Object.fromEntries(UNIFIED_KG_V2.tbox.classes.map(c => [c.id, c]));
  const REL_MAP = Object.fromEntries(UNIFIED_KG_V2.tbox.relations.map(r => [r.id, r]));
  const LAYERS = UNIFIED_KG_V2.tbox.layers;
  const REUSE_LEVELS = UNIFIED_KG_V2.tbox.reuse_levels || {
    L1: { label_zh: 'L1 · 工业基础', color: '#1d4ed8', order: 1 },
    L2: { label_zh: 'L2 · 专业工程', color: '#0f766e', order: 2 },
    L3: { label_zh: 'L3 · 行业本体', color: '#15803d', order: 3 },
    L4: { label_zh: 'L4 · 企业应用', color: '#7e22ce', order: 4 }
  };

  const state = {
    dark: false,
    fullscreen: false,
    preset: 'current_drawing',
    scope: 'current', // 'current' | 'all'
    focusId: null,
    hops: 0,
    starMode: false,
    selectedId: null,
    forceEdgeLabels: null,
    origins: new Set(Object.keys(ORIGIN_META)),
    layers: new Set(Object.keys(LAYERS)),
    reuseLevels: new Set(['L1', 'L2', 'L3', 'L4']),
    relcats: new Set(Object.keys(RELCAT_META)),
    mergedEntities: [],
    mergedEdges: [],
    entityMap: {},
    liveNodeIds: new Set(),
    matchedBaseIds: new Set(),
    docName: ''
  };

  container.innerHTML = `
    <div class="kgx-shell" id="kgx-shell">
      <aside class="kgx-side">
        <div class="kgx-brand">
          <div class="kgx-title-row">
            <h4>工程本体与审图知识图谱</h4>
            <span class="kgx-live-tag" id="kgx-doc-tag">已融合当前图</span>
          </div>
          <p class="kgx-sub">L1–L4 模块化 · IOF Core + BFO + QUDT v2.1 · 底座 ${UNIFIED_KG_V2.entities.length} 实体 + 当前图实时三元组</p>
        </div>

        <div class="kgx-kpis">
          <div class="kgx-kpi"><b id="kgx-kpi-base">${UNIFIED_KG_V2.entities.length}</b><small>底座实体</small></div>
          <div class="kgx-kpi"><b id="kgx-kpi-live">0</b><small>当前图增量</small></div>
          <div class="kgx-kpi"><b id="kgx-kpi-edges">${UNIFIED_KG_V2.edges.length}</b><small>关系三元组</small></div>
          <div class="kgx-kpi"><b id="kgx-kpi-terms">${UNIFIED_KG_V2.terms.length}</b><small>标准术语</small></div>
        </div>

        <div class="kgx-search">
          <input type="search" id="kgx-search-input" placeholder="搜索实体/图号/尺寸/材料/ECN…" list="kgx-datalist">
          <datalist id="kgx-datalist"></datalist>
        </div>

        <div class="kgx-sec">
          <div class="kgx-sec-head"><span>视图场景一键切换</span></div>
          <div class="kgx-pills" id="kgx-presets"></div>
        </div>

        <div class="kgx-sec">
          <div class="kgx-sec-head"><span>三元组来源</span></div>
          <div class="kgx-chklist" id="kgx-origins"></div>
        </div>

        <div class="kgx-sec">
          <div class="kgx-sec-head">
            <span>L1–L4 复用分层 (IOF / QUDT)</span>
            <button type="button" class="kgx-link" id="kgx-toggle-reuse">全选/反选</button>
          </div>
          <div class="kgx-chklist" id="kgx-reuse"></div>
        </div>

        <div class="kgx-sec">
          <div class="kgx-sec-head">
            <span>语义分层 (6 大本体层)</span>
            <button type="button" class="kgx-link" id="kgx-toggle-layers">全选/反选</button>
          </div>
          <div class="kgx-chklist" id="kgx-layers"></div>
        </div>

        <div class="kgx-sec">
          <div class="kgx-sec-head">
            <span>关系类别</span>
            <button type="button" class="kgx-link" id="kgx-toggle-relcats">全选/反选</button>
          </div>
          <div class="kgx-chklist" id="kgx-relcats"></div>
        </div>
      </aside>

      <div class="kgx-stage" id="kgx-stage">
        <div class="kgx-topbar">
          <div class="kgx-toolbar">
            <button type="button" class="kgx-btn" id="kgx-btn-current" title="聚焦当前上传图纸的动态子图与关联本体">🎯 当前图纸子图</button>
            <button type="button" class="kgx-btn" id="kgx-btn-star" title="以选中节点为中心展开一跳星形邻域">★ 一跳星形</button>
            <button type="button" class="kgx-btn" id="kgx-btn-labels">边标签：自动</button>
            <button type="button" class="kgx-btn" id="kgx-btn-fit">适应视野</button>
            <button type="button" class="kgx-btn" id="kgx-btn-reset">重置全图</button>
            <button type="button" class="kgx-btn" id="kgx-btn-theme" title="切换图谱画布深色/浅色">◐ 主题</button>
            <button type="button" class="kgx-btn" id="kgx-btn-full" title="全屏展开或收起知识图谱">⛶ 全屏</button>
          </div>
        </div>

        <div class="kgx-net" id="kgx-net"></div>

        <div class="kgx-banner">
          <span>当前画布：<strong id="kgx-shown-count">正在初始化图谱引擎…</strong></span>
          <span class="kgx-hint">单击节点查看属性、PBC 原件证据与原图定位 · 双击节点进入一跳星形拓扑</span>
        </div>

        <section class="kgx-insp" id="kgx-insp">
          <div class="kgx-insp-head">
            <div>
              <div class="kgx-insp-title" id="kgx-insp-title">节点详情</div>
              <div class="kgx-insp-meta" id="kgx-insp-meta"></div>
            </div>
            <button type="button" class="kgx-close" id="kgx-insp-close" title="关闭详情">×</button>
          </div>
          <div class="kgx-insp-body" id="kgx-insp-body"></div>
        </section>
      </div>
    </div>
  `;

  const el = id => container.querySelector('#' + id);
  let network = null, nodesDS = null, edgesDS = null, settleTimer = null;

  function rebuildMergedGraph(edm) {
    const baseEntities = UNIFIED_KG_V2.entities.map(e => ({ ...e, _isLiveCad: false }));
    const entMap = Object.fromEntries(baseEntities.map(e => [e.id, e]));
    const mergedEdges = UNIFIED_KG_V2.edges.map(ed => ({ ...ed }));
    const liveIds = new Set();
    const matchedIds = new Set();

    const ont = edm?.L6_Ontology;
    const sg = ont?.subgraph;
    state.docName = edm?.L2_Specifications?.metadata?.docName || '';

    if (sg?.nodes?.length) {
      if (ont.identity?.masterPart?.id) matchedIds.add(ont.identity.masterPart.id);
      if (ont.identity?.kgDrawing?.id) matchedIds.add(ont.identity.kgDrawing.id);
      if (ont.identity?.familyEntity?.id) matchedIds.add(ont.identity.familyEntity.id);
      if (ont.identity?.materialMatch?.entity?.id) matchedIds.add(ont.identity.materialMatch.entity.id);

      for (const n of sg.nodes) {
        if (entMap[n.id]) {
          matchedIds.add(n.id);
          continue;
        }
        const newEnt = {
          id: n.id,
          class_id: CLASS_MAP[n.class_id] ? n.class_id : 'Part',
          label: n.label,
          aliases: [],
          origin: 'cad_live',
          attributes: n.attributes || {},
          evidence_refs: [],
          _isLiveCad: true
        };
        baseEntities.push(newEnt);
        entMap[newEnt.id] = newEnt;
        liveIds.add(newEnt.id);
      }

      const edgeSigSet = new Set(mergedEdges.map(e => `${e.subject_id}|${e.predicate_id}|${e.object_id}`));
      for (const e of (sg.edges || [])) {
        if (!entMap[e.subject_id] || !entMap[e.object_id] || !REL_MAP[e.predicate_id]) continue;
        const sig = `${e.subject_id}|${e.predicate_id}|${e.object_id}`;
        if (edgeSigSet.has(sig)) continue;
        edgeSigSet.add(sig);
        mergedEdges.push({
          id: `LIVE-${e.id}`,
          subject_id: e.subject_id,
          predicate_id: e.predicate_id,
          object_id: e.object_id,
          origin: 'cad_live',
          validation_status: e.validation_status || 'CONFIRMED',
          note: e.note || `从当前图纸 ${state.docName || 'CAD'} 实时解析`
        });
      }
    }

    state.mergedEntities = baseEntities;
    state.mergedEdges = mergedEdges;
    state.entityMap = entMap;
    state.liveNodeIds = liveIds;
    state.matchedBaseIds = matchedIds;

    el('kgx-kpi-base').textContent = UNIFIED_KG_V2.entities.length;
    el('kgx-kpi-live').textContent = `+${liveIds.size}`;
    el('kgx-kpi-edges').textContent = mergedEdges.length;
    el('kgx-doc-tag').textContent = state.docName ? `当前融合：${shortLabel(state.docName, 18)}` : '底座知识图谱';

    el('kgx-datalist').innerHTML = baseEntities
      .map(e => `<option value="${esc(e.label)}">${esc(e.id)} · ${esc(CLASS_MAP[e.class_id]?.label_zh || e.class_id)}${e._isLiveCad ? ' [当前图纸]' : ''}</option>`)
      .join('');

    renderFilterCheckboxes();
    renderPresets();
  }

  function renderPresets() {
    const box = el('kgx-presets');
    box.innerHTML = '';
    for (const p of BASE_PRESETS) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'kgx-pill' + (state.preset === p.id ? ' active' : '');
      btn.textContent = p.label;
      btn.onclick = () => {
        state.preset = p.id;
        state.scope = p.scope;
        state.focusId = p.focus;
        state.hops = p.hops;
        state.starMode = false;
        if (p.focus) state.selectedId = p.focus;
        renderPresets();
        refreshGraph();
        if (p.focus) openInspector(p.focus);
      };
      box.appendChild(btn);
    }
  }

  function renderFilterCheckboxes() {
    const origCounts = state.mergedEdges.reduce((m, e) => ((m[e.origin] = (m[e.origin] || 0) + 1), m), {});
    const oBox = el('kgx-origins');
    oBox.innerHTML = '';
    for (const [k, meta] of Object.entries(ORIGIN_META)) {
      const color = state.dark ? meta.darkColor : meta.lightColor;
      const lbl = document.createElement('label');
      lbl.className = 'kgx-chk';
      lbl.innerHTML = `<input type="checkbox" ${state.origins.has(k) ? 'checked' : ''}> <span class="kgx-line" style="border-color:${color};${meta.dashed ? 'border-top-style:dashed' : ''}"></span> <span>${esc(meta.label)}</span> <span class="kgx-cnt">${origCounts[k] || 0}</span>`;
      lbl.querySelector('input').onchange = e => {
        e.target.checked ? state.origins.add(k) : state.origins.delete(k);
        refreshGraph();
      };
      oBox.appendChild(lbl);
    }

    const reuseCounts = state.mergedEntities.reduce((m, e) => {
      const rl = e.reuse_level || CLASS_MAP[e.class_id]?.reuse_level || 'L2';
      m[rl] = (m[rl] || 0) + 1;
      return m;
    }, {});
    const ruBox = el('kgx-reuse');
    if (ruBox) {
      ruBox.innerHTML = '';
      Object.entries(REUSE_LEVELS).sort((a, b) => a[1].order - b[1].order).forEach(([k, meta]) => {
        const lbl = document.createElement('label');
        lbl.innerHTML = `<input type="checkbox" ${state.reuseLevels.has(k) ? 'checked' : ''}> <span class="kgx-dot" style="background:${meta.color}"></span> <span>${esc(meta.label_zh)}</span> <span class="kgx-cnt">${reuseCounts[k] || 0}</span>`;
        lbl.querySelector('input').onchange = e => {
          e.target.checked ? state.reuseLevels.add(k) : state.reuseLevels.delete(k);
          renderGraph();
        };
        ruBox.appendChild(lbl);
      });
    }

    const layerCounts = state.mergedEntities.reduce((m, e) => {
      const l = CLASS_MAP[e.class_id]?.layer || 'drawing';
      m[l] = (m[l] || 0) + 1;
      return m;
    }, {});
    const lBox = el('kgx-layers');
    lBox.innerHTML = '';
    for (const [k, meta] of Object.entries(LAYERS)) {
      const lbl = document.createElement('label');
      lbl.className = 'kgx-chk';
      lbl.innerHTML = `<input type="checkbox" ${state.layers.has(k) ? 'checked' : ''}> <span class="kgx-dot" style="background:${meta.color}"></span> <span>${esc(meta.label_zh)}</span> <span class="kgx-cnt">${layerCounts[k] || 0}</span>`;
      lbl.querySelector('input').onchange = e => {
        e.target.checked ? state.layers.add(k) : state.layers.delete(k);
        refreshGraph();
      };
      lBox.appendChild(lbl);
    }

    const rcCounts = state.mergedEdges.reduce((m, e) => {
      const c = REL_MAP[e.predicate_id]?.category;
      if (c) m[c] = (m[c] || 0) + 1;
      return m;
    }, {});
    const rBox = el('kgx-relcats');
    rBox.innerHTML = '';
    for (const [k, title] of Object.entries(RELCAT_META)) {
      const lbl = document.createElement('label');
      lbl.className = 'kgx-chk';
      lbl.innerHTML = `<input type="checkbox" ${state.relcats.has(k) ? 'checked' : ''}> <span>${esc(title)}</span> <span class="kgx-cnt">${rcCounts[k] || 0}</span>`;
      lbl.querySelector('input').onchange = e => {
        e.target.checked ? state.relcats.add(k) : state.relcats.delete(k);
        refreshGraph();
      };
      rBox.appendChild(lbl);
    }
  }

  function refreshGraph() {
    if (!network || !nodesDS || !edgesDS) return;
    const allEdgesAllowed = state.mergedEdges.filter(ed =>
      state.origins.has(ed.origin) &&
      REL_MAP[ed.predicate_id] &&
      state.relcats.has(REL_MAP[ed.predicate_id].category)
    );

    let shownEntities = [];
    let shownEdges = [];
    const activeFocus = state.starMode ? state.selectedId : state.focusId;
    const activeHops = state.starMode ? 1 : state.hops;

    if (activeFocus && state.entityMap[activeFocus]) {
      const keep = new Set([activeFocus]);
      for (let h = 0; h < activeHops; h++) {
        const frontier = new Set(keep);
        allEdgesAllowed.forEach(ed => {
          if (frontier.has(ed.subject_id)) keep.add(ed.object_id);
          if (frontier.has(ed.object_id)) keep.add(ed.subject_id);
        });
      }
      const entityAllowed = e => state.layers.has(CLASS_MAP[e.class_id]?.layer) && state.reuseLevels.has(e.reuse_level || CLASS_MAP[e.class_id]?.reuse_level || 'L2');
      shownEntities = state.mergedEntities.filter(e => keep.has(e.id) && entityAllowed(e));
      const keepLayered = new Set(shownEntities.map(e => e.id));
      shownEdges = allEdgesAllowed.filter(ed =>
        activeHops === 1
          ? (ed.subject_id === activeFocus || ed.object_id === activeFocus) && keepLayered.has(ed.subject_id) && keepLayered.has(ed.object_id)
          : keepLayered.has(ed.subject_id) && keepLayered.has(ed.object_id)
      );
    } else if (state.scope === 'current' && (state.liveNodeIds.size > 0 || state.matchedBaseIds.size > 0)) {
      // Show all dynamic nodes of current drawing + 2-hop ontology neighborhood around matched KG anchors!
      const keep = new Set([...state.liveNodeIds, ...state.matchedBaseIds]);
      if (state.matchedBaseIds.size > 0) {
        let hopSeeds = new Set(state.matchedBaseIds);
        for (let h = 0; h < 2; h++) {
          const nextSeeds = new Set();
          allEdgesAllowed.forEach(ed => {
            if (hopSeeds.has(ed.subject_id) && !keep.has(ed.object_id)) { keep.add(ed.object_id); nextSeeds.add(ed.object_id); }
            if (hopSeeds.has(ed.object_id) && !keep.has(ed.subject_id)) { keep.add(ed.subject_id); nextSeeds.add(ed.subject_id); }
          });
          // Cap multi-hop expansion if a hub like ProductFamily pulls in >85 nodes
          if (keep.size > 85) break;
          hopSeeds = nextSeeds;
        }
      }
      const entityAllowed = e => state.layers.has(CLASS_MAP[e.class_id]?.layer) && state.reuseLevels.has(e.reuse_level || CLASS_MAP[e.class_id]?.reuse_level || 'L2');
      shownEntities = state.mergedEntities.filter(e => keep.has(e.id) && entityAllowed(e));
      const keepSet = new Set(shownEntities.map(e => e.id));
      shownEdges = allEdgesAllowed.filter(ed => keepSet.has(ed.subject_id) && keepSet.has(ed.object_id));
    } else {
      const entityAllowed = e => state.layers.has(CLASS_MAP[e.class_id]?.layer) && state.reuseLevels.has(e.reuse_level || CLASS_MAP[e.class_id]?.reuse_level || 'L2');
      shownEntities = state.mergedEntities.filter(entityAllowed);
      const poolSet = new Set(shownEntities.map(e => e.id));
      shownEdges = allEdgesAllowed.filter(ed => poolSet.has(ed.subject_id) && poolSet.has(ed.object_id));
    }

    const deg = {};
    shownEdges.forEach(ed => {
      deg[ed.subject_id] = (deg[ed.subject_id] || 0) + 1;
      deg[ed.object_id] = (deg[ed.object_id] || 0) + 1;
    });

    const isStar = Boolean(state.starMode && activeFocus && state.entityMap[activeFocus]);
    const pos = {};
    if (isStar) {
      const ring = shownEntities.filter(n => n.id !== activeFocus);
      const R = Math.max(230, ring.length * 23);
      ring.forEach((n, idx) => {
        const theta = (2 * Math.PI * idx) / Math.max(ring.length, 1) - Math.PI / 2;
        pos[n.id] = { x: R * Math.cos(theta), y: R * Math.sin(theta) };
      });
      pos[activeFocus] = { x: 0, y: 0 };
    }

    const showEdgeLabels = state.forceEdgeLabels !== null ? state.forceEdgeLabels : (isStar || shownEntities.length <= 48);
    const txtColor = state.dark ? '#ecebe6' : '#1d2821';
    const mutedColor = state.dark ? '#a2a19b' : '#5e6d62';
    const bgColor = state.dark ? '#161917' : '#f6f8f5';

    nodesDS.clear();
    edgesDS.clear();

    nodesDS.add(shownEntities.map(e => {
      const cls = CLASS_MAP[e.class_id] || { color: '#3a9a6b', label_zh: e.class_id };
      const isFocusNode = e.id === activeFocus;
      const isLive = Boolean(e._isLiveCad);
      const isMatchedAnchor = state.matchedBaseIds.has(e.id);
      const baseSize = isFocusNode ? 27 : (isStar ? 15 : (isMatchedAnchor ? 14 : 9)) + Math.min((deg[e.id] || 0) * 1.1, 15);
      const shape = e.class_id === 'ReviewRule' ? 'diamond' : (e.class_id === 'PartVariant' ? 'box' : (e.class_id === 'Project' || e.class_id === 'ProductFamily' ? 'hexagon' : 'dot'));
      const borderCol = isLive ? (state.dark ? '#4ade80' : '#15803d') : (isMatchedAnchor ? '#eab308' : cls.color);
      return {
        id: e.id,
        label: isStar || isFocusNode ? e.label : shortLabel(e.label, 13),
        ...(pos[e.id] || {}),
        shape,
        size: baseSize,
        borderWidth: isFocusNode ? 3.5 : (isLive || isMatchedAnchor ? 2.6 : 1.5),
        font: {
          size: isFocusNode ? 15.5 : (isStar ? 13 : 11),
          bold: isFocusNode || isMatchedAnchor,
          color: shape === 'box' ? '#ffffff' : txtColor
        },
        color: {
          background: cls.color,
          border: borderCol,
          highlight: { background: cls.color, border: txtColor }
        },
        title: `${e.label}\nID: ${e.id}｜类型: ${cls.label_zh} (${e.class_id})${isLive ? '\n[当前图纸实时解析节点]' : (isMatchedAnchor ? '\n[当前图纸本体对齐锚点]' : '')}`
      };
    }));

    edgesDS.add(shownEdges.map(ed => {
      const rel = REL_MAP[ed.predicate_id] || { label_zh: ed.predicate_id };
      const om = ORIGIN_META[ed.origin] || ORIGIN_META.extracted;
      const eColor = state.dark ? om.darkColor : om.lightColor;
      return {
        id: ed.id,
        from: ed.subject_id,
        to: ed.object_id,
        label: showEdgeLabels ? rel.label_zh : undefined,
        dashes: om.dashed ? [6, 5] : false,
        width: ed.origin === 'cad_live' ? 2.2 : (ed.origin === 'inferred' ? 2.1 : 1.35),
        color: { color: eColor, opacity: 0.88, highlight: '#2f5fa7' },
        font: {
          size: isStar ? 11.5 : 9.5,
          color: mutedColor,
          strokeWidth: 3,
          strokeColor: bgColor,
          align: isStar ? 'horizontal' : 'middle'
        },
        title: `${state.entityMap[ed.subject_id]?.label || ed.subject_id} —[${rel.label_zh}]→ ${state.entityMap[ed.object_id]?.label || ed.object_id}\n来源：${om.label}｜状态：${ed.validation_status}` + (ed.note ? `\n说明：${ed.note}` : '')
      };
    }));

    const liveShown = shownEntities.filter(e => e._isLiveCad).length;
    el('kgx-shown-count').textContent =
      `${shownEntities.length} 实体${liveShown ? ` (含当前图 ${liveShown} 节点)` : ''} · ${shownEdges.length} 关系边` +
      (isStar ? ` · ★「${state.entityMap[activeFocus]?.label}」一跳星形邻域` : '');

    el('kgx-btn-current').classList.toggle('active', state.scope === 'current' && !state.starMode && !state.focusId);
    el('kgx-btn-star').classList.toggle('active', isStar);

    clearTimeout(settleTimer);
    if (isStar) {
      network.setOptions({ physics: false, edges: { smooth: false } });
      network.fit({ animation: { duration: 280, easingFunction: 'easeOutQuad' } });
    } else {
      network.setOptions({ physics: true, edges: { smooth: { type: 'continuous', roundness: 0.18 } } });
      const done = () => {
        if (!network) return;
        network.setOptions({ physics: false });
        network.fit({ animation: { duration: 280, easingFunction: 'easeOutQuad' } });
      };
      network.once('stabilizationIterationsDone', done);
      settleTimer = setTimeout(done, 2400);
    }
  }

  function openInspector(entityId) {
    const e = state.entityMap[entityId];
    if (!e) return;
    state.selectedId = entityId;
    const cls = CLASS_MAP[e.class_id] || { label_zh: e.class_id, color: '#3a9a6b', layer: 'drawing', reuse_level: 'L2' };
    const layer = LAYERS[cls.layer] || { label_zh: cls.layer };
    const rl = e.reuse_level || cls.reuse_level || 'L2';
    const iofUri = e.iof_uri || cls.iof_uri || '';
    const bfoUri = e.bfo_uri || cls.bfo_uri || '';

    el('kgx-insp-title').textContent = e.label;
    el('kgx-insp-meta').innerHTML =
      `<span class="kgx-badge"><span class="kgx-dot" style="background:${cls.color};width:8px;height:8px"></span>${esc(cls.label_zh)} (${esc(e.class_id)})</span>` +
      `<span class="kgx-badge">${esc(rl)} · ${esc(layer.label_zh)}</span>` +
      (iofUri ? `<span class="kgx-badge" title="IOF Core / Maintenance 对齐">${esc(iofUri)}</span>` : '') +
      (bfoUri ? `<span class="kgx-badge" title="BFO 2020 顶层本体对齐">${esc(bfoUri)}</span>` : '') +
      (e._isLiveCad ? `<span class="kgx-badge live">📍 当前图纸抽取</span>` : '') +
      (state.matchedBaseIds.has(e.id) ? `<span class="kgx-badge anchor">🔗 当前图对齐实体</span>` : '') +
      `<span class="kgx-badge">ID: ${esc(e.id)}</span>`;

    const outE = state.mergedEdges.filter(ed => ed.subject_id === entityId);
    const inE = state.mergedEdges.filter(ed => ed.object_id === entityId);
    const hasBox = Array.isArray(e.attributes?.box) && e.attributes.box.length === 4;

    let html = `<div class="kgx-insp-actions">
      <button type="button" class="kgx-btn" data-kgx-act="star">★ 一跳星形</button>
      <button type="button" class="kgx-btn" data-kgx-act="twohop">◎ 两跳子图</button>
      ${hasBox ? `<button type="button" class="kgx-btn pri" data-kgx-act="locate">📍 定位左侧原图</button>` : ''}
      <button type="button" class="kgx-btn ai" data-kgx-act="askai">💬 问 AI</button>
    </div>`;

    const attrRows = [];
    if (e.aliases?.length) attrRows.push(['别名 / 关键词', e.aliases.join(' / ')]);
    if (e.qudt_quantity) {
      attrRows.push(['QUDT 规范量值', `${e.qudt_quantity.numericValue} ${e.qudt_quantity.unitSymbol} (${e.qudt_quantity.unitCurie})`]);
      attrRows.push(['QUDT 量纲 / SI', `${e.qudt_quantity.quantityKindCurie} · SI=${e.qudt_quantity.siValue} · ${e.qudt_quantity.dimensionVector}`]);
    }
    for (const [k, v] of Object.entries(e.attributes || {})) {
      if (k === 'box') continue;
      attrRows.push([k, typeof v === 'object' ? JSON.stringify(v) : String(v)]);
    }
    if (attrRows.length) {
      html += `<h5>工程属性与元信息</h5><table class="kgx-kv">` +
        attrRows.map(([k, v]) => `<tr><td>${esc(k)}</td><td>${esc(v)}</td></tr>`).join('') +
        `</table>`;
    }

    const renderRelItem = (ed, isOut) => {
      const otherId = isOut ? ed.object_id : ed.subject_id;
      const other = state.entityMap[otherId];
      if (!other) return '';
      const rel = REL_MAP[ed.predicate_id] || { label_zh: ed.predicate_id };
      const om = ORIGIN_META[ed.origin] || ORIGIN_META.extracted;
      return `<li>
        <div>${isOut ? '→' : '←'} <b>${esc(rel.label_zh)}</b>
          <button type="button" class="kgx-jump" data-jump-id="${esc(otherId)}">${esc(other.label)}</button>
          <span class="kgx-badge">${esc(om.short)}</span>
        </div>
        ${ed.note ? `<div class="kgx-rel-note">${esc(ed.note)}</div>` : ''}
      </li>`;
    };

    html += `<h5>出边关系 (${outE.length})</h5>` +
      (outE.length ? `<ul class="kgx-rellist">${outE.map(ed => renderRelItem(ed, true)).join('')}</ul>` : `<div class="kgx-empty">无出边</div>`);
    html += `<h5>入边关系 (${inE.length})</h5>` +
      (inE.length ? `<ul class="kgx-rellist">${inE.map(ed => renderRelItem(ed, false)).join('')}</ul>` : `<div class="kgx-empty">无入边</div>`);

    const evCards = (e.evidence_refs || []).map(id => UNIFIED_KG_V2.evidence_snippets?.[id] ? [id, UNIFIED_KG_V2.evidence_snippets[id]] : null).filter(Boolean);
    if (evCards.length) {
      html += `<h5>PBC 原件证据溯源 (${evCards.length})</h5>` +
        evCards.map(([, ev]) => {
          const loc = ev.locator.kind === 'pdf'
            ? `PDF 第 ${ev.locator.pdf_page} 页 · ${ev.locator.clause}`
            : (ev.locator.kind === 'docx' ? `Word §${ev.locator.section} · 段落 ${(ev.locator.paragraphs || []).join(',')}` : `Excel「${ev.locator.sheet}」第 ${ev.locator.row} 行`);
          return `<div class="kgx-ev">
            <div class="kgx-ev-src">${esc(ev.source_title)} [${esc(ev.source_version)}] · ${esc(loc)}</div>
            <div class="kgx-ev-q">${esc((ev.excerpts || []).join(' ｜ '))}</div>
          </div>`;
        }).join('');
    }

    const body = el('kgx-insp-body');
    body.innerHTML = html;
    const insp = el('kgx-insp');
    const wasOpen = insp.classList.contains('open');
    insp.classList.add('open');
    el('kgx-stage').classList.add('insp-open');
    if (!wasOpen && network) {
      setTimeout(() => { network.redraw(); network.fit({ animation: { duration: 220 } }); }, 230);
    }
  }

  function jumpToNode(id) {
    if (!state.entityMap[id]) return;
    openInspector(id);
    if (nodesDS?.get(id)) {
      network.selectNodes([id]);
      network.focus(id, { scale: 1.32, animation: { duration: 300 } });
    } else {
      state.selectedId = id;
      state.starMode = false;
      state.focusId = id;
      state.hops = 2;
      state.preset = '';
      renderPresets();
      refreshGraph();
    }
  }

  // Wire UI Events
  el('kgx-insp-body').addEventListener('click', e => {
    const jb = e.target.closest('[data-jump-id]');
    if (jb) { jumpToNode(jb.dataset.jumpId); return; }
    const act = e.target.closest('[data-kgx-act]')?.dataset.kgxAct;
    if (!act || !state.selectedId) return;
    const cur = state.entityMap[state.selectedId];
    if (act === 'star') {
      state.starMode = true;
      state.preset = '';
      renderPresets();
      refreshGraph();
    } else if (act === 'twohop') {
      state.starMode = false;
      state.focusId = state.selectedId;
      state.hops = 2;
      state.preset = '';
      renderPresets();
      refreshGraph();
    } else if (act === 'locate' && cur?.attributes?.box && onLocateBox) {
      onLocateBox(cur.attributes.box, cur.label);
    } else if (act === 'askai' && cur && onAskAI) {
      onAskAI(`请结合当前图纸解析结果与 V2 知识图谱，详细解读实体「${cur.label} (${cur.id})」的工程约束、上下游关联关系与潜在风险。`);
    }
  });

  el('kgx-insp-close').onclick = () => {
    el('kgx-insp').classList.remove('open');
    el('kgx-stage').classList.remove('insp-open');
    if (network) setTimeout(() => { network.redraw(); network.fit({ animation: { duration: 220 } }); }, 230);
  };

  if (el('kgx-toggle-reuse')) {
    el('kgx-toggle-reuse').onclick = () => {
      const allOn = state.reuseLevels.size === 4;
      state.reuseLevels = allOn ? new Set() : new Set(['L1', 'L2', 'L3', 'L4']);
      renderSideFilters();
      renderGraph();
    };
  }
  el('kgx-toggle-layers').onclick = () => {
    const allOn = state.layers.size === Object.keys(LAYERS).length;
    state.layers = allOn ? new Set() : new Set(Object.keys(LAYERS));
    renderFilterCheckboxes();
    refreshGraph();
  };
  el('kgx-toggle-relcats').onclick = () => {
    const allOn = state.relcats.size === Object.keys(RELCAT_META).length;
    state.relcats = allOn ? new Set() : new Set(Object.keys(RELCAT_META));
    renderFilterCheckboxes();
    refreshGraph();
  };

  el('kgx-search-input').addEventListener('change', e => {
    const q = e.target.value.trim().toLowerCase();
    if (!q) return;
    const hit = state.mergedEntities.find(x =>
      x.label.toLowerCase() === q ||
      x.id.toLowerCase() === q ||
      x.label.toLowerCase().includes(q) ||
      (x.aliases || []).some(a => a.toLowerCase().includes(q))
    );
    if (hit) jumpToNode(hit.id);
  });

  el('kgx-btn-current').onclick = () => {
    state.preset = 'current_drawing';
    state.scope = 'current';
    state.focusId = null;
    state.hops = 0;
    state.starMode = false;
    renderPresets();
    refreshGraph();
  };

  el('kgx-btn-star').onclick = () => {
    const fallbackId = [...state.matchedBaseIds][0] || [...state.liveNodeIds][0] || 'JC-R-SEAL-NBR';
    const target = state.selectedId || fallbackId;
    state.starMode = !state.starMode;
    if (state.starMode) state.selectedId = target;
    refreshGraph();
    if (state.starMode) openInspector(target);
  };

  el('kgx-btn-labels').onclick = e => {
    if (state.forceEdgeLabels === null) state.forceEdgeLabels = true;
    else if (state.forceEdgeLabels === true) state.forceEdgeLabels = false;
    else state.forceEdgeLabels = null;
    e.currentTarget.textContent = '边标签：' + (state.forceEdgeLabels === null ? '自动' : (state.forceEdgeLabels ? '全显' : '隐藏'));
    refreshGraph();
  };

  el('kgx-btn-fit').onclick = () => network?.fit({ animation: { duration: 280 } });
  el('kgx-btn-reset').onclick = () => {
    state.starMode = false;
    state.focusId = null;
    state.hops = 0;
    state.scope = 'all';
    state.preset = 'all';
    renderPresets();
    refreshGraph();
  };

  el('kgx-btn-theme').onclick = () => {
    state.dark = !state.dark;
    el('kgx-shell').classList.toggle('dark', state.dark);
    renderFilterCheckboxes();
    refreshGraph();
  };

  el('kgx-btn-full').onclick = e => {
    state.fullscreen = !state.fullscreen;
    el('kgx-shell').classList.toggle('fullscreen', state.fullscreen);
    e.currentTarget.textContent = state.fullscreen ? '✕ 退出全屏' : '⛶ 全屏';
    setTimeout(() => { network?.redraw(); network?.fit({ animation: { duration: 220 } }); }, 120);
  };

  // Boot vis.Network asynchronously
  let readyPromise = ensureVisNetwork().then(vis => {
    nodesDS = new vis.DataSet();
    edgesDS = new vis.DataSet();
    network = new vis.Network(
      el('kgx-net'),
      { nodes: nodesDS, edges: edgesDS },
      {
        physics: {
          solver: 'forceAtlas2Based',
          forceAtlas2Based: {
            gravitationalConstant: -82,
            centralGravity: 0.012,
            springLength: 118,
            springConstant: 0.065,
            damping: 0.45
          },
          stabilization: { iterations: 240, updateInterval: 25 }
        },
        nodes: {
          shape: 'dot',
          borderWidth: 1.5,
          font: { size: 12, face: '"PingFang SC","Microsoft YaHei",sans-serif' }
        },
        edges: {
          arrows: { to: { enabled: true, scaleFactor: 0.55 } },
          font: { size: 10, align: 'middle', strokeWidth: 3 },
          smooth: { type: 'continuous', roundness: 0.18 },
          width: 1.4
        },
        interaction: { hover: true, tooltipDelay: 100 }
      }
    );
    network.on('click', p => { if (p.nodes.length) openInspector(p.nodes[0]); });
    network.on('doubleClick', p => {
      if (p.nodes.length) {
        state.selectedId = p.nodes[0];
        state.starMode = true;
        state.preset = '';
        renderPresets();
        refreshGraph();
        openInspector(p.nodes[0]);
      }
    });
    refreshGraph();
  }).catch(err => {
    el('kgx-shown-count').textContent = '图谱引擎加载异常：' + err.message;
  });

  rebuildMergedGraph(null);

  return {
    async updateFromEDM(edm) {
      rebuildMergedGraph(edm);
      await readyPromise;
      refreshGraph();
    },
    async focusEntity(id) {
      await readyPromise;
      jumpToNode(id);
    },
    async resizeAndFit() {
      await readyPromise;
      if (network) {
        network.redraw();
        network.fit({ animation: { duration: 240 } });
      }
    },
    getStats() {
      return {
        baseNodes: UNIFIED_KG_V2.entities.length,
        liveNodes: state.liveNodeIds.size,
        totalNodes: state.mergedEntities.length,
        totalEdges: state.mergedEdges.length
      };
    }
  };
}
