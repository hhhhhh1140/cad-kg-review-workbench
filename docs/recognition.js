// Source boxes use page-relative coordinates [left, top, width, height], measured from the top left.
import './vendor/pdf-polyfills.mjs?v=20261124c';
const asset = path => new URL('vendor/' + path, document.baseURI).href;
let pdfjs;

export async function openPDF(bytes) {
  pdfjs ??= await import('./vendor/pdf.min.mjs');
  pdfjs.GlobalWorkerOptions.workerSrc = asset('pdf.worker.shim.mjs?v=20261124c');
  return pdfjs.getDocument({
    data: bytes, cMapUrl: asset('cmaps/'), cMapPacked: true,
    standardFontDataUrl: asset('standard_fonts/'), wasmUrl: asset('wasm/'), isEvalSupported: false
  }).promise;
}

export async function renderPage(page, longest) {
  const native = page.getViewport({ scale: 1 });
  const maxAreaScale = Math.sqrt(16000000 / Math.max(1, native.width * native.height));
  const scale = Math.min(longest / Math.max(native.width, native.height), maxAreaScale);
  const viewport = page.getViewport({ scale });
  const canvas = document.createElement('canvas');
  canvas.width = Math.ceil(viewport.width); canvas.height = Math.ceil(viewport.height);
  const canvasContext = canvas.getContext('2d');
  await page.render({ canvas, canvasContext, viewport }).promise;
  return canvas;
}

export async function imageOf(blob) {
  const image = new Image();
  const url = URL.createObjectURL(blob);
  image.src = url;
  try { await image.decode(); return image; } catch (e) { URL.revokeObjectURL(url); throw e; }
}

function cap(n) { return Math.max(0, Math.min(1, n)); }
function normBox(x0, y0, x1, y1, W, H) {
  const l = cap(x0 / W), t = cap(y0 / H);
  return [l, t, Math.max(0.0001, cap(x1 / W) - l), Math.max(0.0001, cap(y1 / H) - t)];
}
function unionBox(a, b) {
  return [Math.min(a[0], b[0]), Math.min(a[1], b[1]), Math.max(a[2], b[2]), Math.max(a[3], b[3])];
}
function sameRegion(a, b, thr = 0.58) {
  const [x, y, w, h] = a, [X, Y, W, H] = b;
  const inter = Math.max(0, Math.min(x + w, X + W) - Math.max(x, X)) * Math.max(0, Math.min(y + h, Y + H) - Math.max(y, Y));
  return inter / Math.max(1e-10, Math.min(w * h, W * H)) > thr;
}
function boxOverlapVP(a, b) {
  const ix = Math.max(0, Math.min(a[2], b[2]) - Math.max(a[0], b[0]));
  const iy = Math.max(0, Math.min(a[3], b[3]) - Math.max(a[1], b[1]));
  return (ix * iy) / Math.max(1e-6, Math.min((a[2] - a[0]) * (a[3] - a[1]), (b[2] - b[0]) * (b[3] - b[1])));
}
function cleanKey(s) { return String(s || '').toLowerCase().replace(/[\s\u00ad]/g, ''); }

export function tidyText(raw) {
  const radMap = { '⻆': '角', '⻓': '长', '⻔': '门', '⻅': '见', '⻚': '页', '⻛': '风', '⻜': '飞', '⻝': '食', '⻥': '鱼', '⻮': '齿' };
  let s = String(raw || '').normalize('NFKC').replace(/[\u2e80-\u2eff]/g, ch => radMap[ch] || ch).replace(/\u00ad/g, '').trim().replace(/\s+/g, ' ');
  if (!s) return '';
  // Collapse spaces between CJK characters & full-width brackets/punctuation
  for (let i = 0; i < 2; i++) {
    s = s.replace(/([\u4e00-\u9fff【】（）《》、，。：；])\s+(?=[\u4e00-\u9fff【】（）《》、，。：；])/g, '$1');
  }
  s = s.replace(/([【（\[])\s+/g, '$1').replace(/\s+([】）\]])/g, '$1');
  s = s.replace(/\bM\s+A\s+X\b/g, 'MAX').replace(/\bm\s+a\s+x\b/g, 'max').replace(/\bm\s+i\s+n\b/g, 'min').replace(/\bM\s+I\s+N\b/g, 'MIN');
  s = s.replace(/\bR\s+([azqy])\b/g, 'R$1').replace(/\bm\s+m\b/g, 'mm').replace(/\bu\s+m\b/g, 'um').replace(/\bN\s*[·.]?\s*m\b/g, 'N·m');
  // Collapse spaced single-letter ASCII acronyms/words (e.g. "R E A C H" -> "REACH", "R o H S" -> "RoHS", "C P K" -> "CPK", "T S C A" -> "TSCA")
  s = s.replace(/(^|[\s\u4e00-\u9fff、，。；：,;（(\[])([A-Za-z](?:\s+[A-Za-z]){2,7})(?=$|[\s\u4e00-\u9fff、，。；：,;）)\]\d≥<=])/g, (_, pre, letters) => {
    const joined = letters.replace(/\s+/g, '');
    return pre + joined;
  });
  s = s.replace(/\bL\s*(\d)\s*-\s*([A-Z])\b/g, 'L$1-$2').replace(/\bL\s+(\d)\b/g, 'L$1');
  s = s.replace(/\b([A-Z])\s*-\s*([A-Z])\b/g, '$1-$2');
  // Collapse spaced single digits like "5 3 . 8" -> "53.8", "+ 0 . 0 4" -> "+0.04", "1 0 max" -> "10 max", "【2 8】" -> "【28】"
  s = s.replace(/(^|[\s(（【\[+\-−±⌀øØΦRr×x/:|\u4e00-\u9fff])(\d(?:\s+\d)+)(?=$|[\s)）】\].\d°MAXmaxminMIN/:|Nnmu\u4e00-\u9fff])/g, (_, p, d) => p + d.replace(/\s+/g, ''));
  s = s.replace(/\bA\s+([0-4])\b/g, 'A$1');
  s = s.replace(/(\d)\s*\.\s*(\d)/g, '$1.$2');
  s = s.replace(/(^|[\s(（+\-−±⌀øØΦRr×x/:|])(\d+)\s+(\d+)(?=$|[\s)）°])/g, '$1$2$3');
  s = s.replace(/(\d)\s*\.\s*(\d)/g, '$1.$2');
  s = s.replace(/(\d)\s*(max|MAX|min|MIN)\b/g, '$1 $2');
  s = s.replace(/([+\-−±⌀øØΦR])\s+(?=\d|\()/g, '$1');
  s = s.replace(/(\d)\s*-\s*(?=R|\(|（)/g, '$1-');
  s = s.replace(/\(\s+/g, '(').replace(/\s+\)/g, ')');
  s = s.replace(/(\d)\s*°/g, '$1°').replace(/(\d)\s*:\s*(\d)/g, '$1:$2');
  s = s.replace(/\|\s*(\d)/g, '|$1');
  return s.trim();
}

const AIGDT_CHAR_MAP = {
  '`': '±', 'n': '⌀', 'a': '∠', 'b': '⊥', 'c': '▱', 'd': '⌓', 'e': '○',
  'f': '∥', 'g': '⌭', 'h': '↗', 'i': '≡', 'j': '⌖', 'k': '⌒', 'l': 'Ⓛ',
  'm': 'Ⓜ', 'p': 'Ⓟ', 'q': '⏥', 'r': '◎', 's': 'Ⓢ', 't': '⇗', 'v': '⌴',
  'w': '∨', 'x': '↧'
};
const GDT_KIND_MAP = {
  '▱': '平面度', '○': '圆度', '⌭': '圆柱度', '⊥': '垂直度', '∥': '平行度',
  '∠': '倾斜度', '⌖': '位置度', '◎': '同轴度', '≡': '对称度', '↗': '圆跳动',
  '⇗': '全跳动', '⌓': '面轮廓度', '⌒': '线轮廓度'
};

function decodeAIGDTRun(str) {
  return Array.from(String(str || '')).map(ch => AIGDT_CHAR_MAP[ch] ?? ch).join('');
}

function normalizeInlineGDT(s) {
  const m = s.match(/^([⊥▱∥≡○◎⌖↗⇗∠⌭⌓⌒])\s*([⌀ØΦφ]?\s*\d+(?:\.\d+)?(?:\s*[ⓂⓁⓅⓈ])?)(?:\s+([A-Z](?:-[A-Z])?(?:\s+[A-Z](?:-[A-Z])?)*))?$/);
  if (!m) return null;
  const sym = m[1];
  const tol = m[2].replace(/[ØΦφ]/g, '⌀').replace(/\s+/g, '');
  const datums = m[3] ? m[3].trim().split(/\s+/).join(' | ') : '';
  return [GDT_KIND_MAP[sym] || '几何公差', [sym + ' ' + tol, datums].filter(Boolean).join(' | ')];
}

function classifyField(text) {
  const s = tidyText(text);
  const compact = s.replace(/\s+/g, '');
  const gdtInline = normalizeInlineGDT(s);
  if (gdtInline) return ['尺寸与公差', gdtInline[0], gdtInline[1]];
  if (/更改|修订|更改为|变更为|变更|调整为/.test(compact) && /\d/.test(compact)) return ['版本记录', '修订标注', s];
  const kv = [
    [/^(?:零件名称|物料名称|产品名称|图样名称|品名|名称|PART\s*NAME|DESCRIPTION|Benennung|品\s*名)(?:\s*[:：]\s*|\s+)(.+)$/i, '零件名称'],
    [/^(?:图纸编号|图号|图样代号|図番|DRAWING\s*NO\.?|DWG\s*NO\.?|Zeichnungs-?Nr\.?)(?:\s*[:：]\s*|\s+)(.+)$/i, '图纸编号'],
    [/^(?:零件编码|物料编码|物料号|料号|代号|CODE|P\/N|PART\s*NO\.?)(?:\s*[:：]\s*|\s+)(.+)$/i, '零件编码'],
    [/^(?:物料规格|产品型号|规格型号|型号|MODEL|SPEC\.?)(?:\s*[:：]\s*|\s+)(.+)$/i, '规格型号'],
    [/^(?:材料牌号|材料|材质|MATERIAL|Werkstoff|材質)(?:\s*[:：]\s*|\s+)(?!S\b)(.+)$/i, '材料牌号'],
    [/^(?:表面处理|表面防护|FINISH|TREATMENT|表面処理)(?:\s*[:：]\s*|\s+)(.+)$/i, '表面处理'],
    [/^(?:热处理|HEAT\s*TREATMENT|熱処理)(?:\s*[:：]\s*|\s+)(.+)$/i, '热处理'],
    [/^(?:比例|尺度|SCALE|Maßstab)(?:\s*[:：]\s*|\s+)(.+)$/i, '图纸比例'],
    [/^(?:版本|版次|改訂|REVISION|REV\.?|Änderung)(?:\s*[:：]\s*|\s+)(.+)$/i, '版本'],
    [/^(?:页次|页码|张数|SHEET)(?:\s*[:：]\s*|\s+)(.+)$/i, '页次']
  ];
  for (const [pattern, label] of kv) {
    const m = s.match(pattern);
    if (m && m[1].trim()) return ['基本信息', label, m[1].trim()];
  }
  if ((/^\d+\s*[、.．]\s*[\u4e00-\u9fffA-Za-z“"▲]/.test(s) ||
      /要求|表面|毛刺|毛口|翘曲|热处理|粗糙度|不得|不可有|不能有|检验|抽样检查|镀层|盐雾|漏气|环保|未注|未标注公差|无指示|允许差|拉伸|切断|成品硬度|IRHD|永久变形|恒定压缩|关键尺寸|焊接|调质|淬火|渗碳|防水接头|航插|绝缘等级|防护等级|冷却方式|耐压|DEBURR|SHARP\s*EDGES|DIMENSIONS\s*IN|TOLERANCE|FINISH|CHAMFER|UNLESS\s+OTHERWISE/i.test(s)) &&
      !/^(?:Ra|Rz|Ry|Rq)\s*\d/i.test(s)) {
    return ['技术要求', '要求原文', s];
  }
  if (/^(?:Ra|Rz|Ry|Rq|▽+)\s*\d+(?:\.\d+)?(?:\s*(?:μm|um|max|min))?$/i.test(s) || /^▽{1,4}$/.test(s)) {
    return ['尺寸与公差', '表面粗糙度', s];
  }
  if (/^(?:HRC|HBW|HBS|HV|HRA|HRB)\s*\d+(?:\.\d+)?(?:\s*[~～\-−]\s*\d+(?:\.\d+)?)?$/i.test(s)) {
    return ['技术要求', '硬度要求', s];
  }
  if (/^(?:\d+\s*[-×xX]\s*)?[ØΦφ⌀RrMm]?\s*\d+(?:\.\d+)?\s*(?:[A-HJ-ZCDEa-hj-zcde]{1,2}\d{1,2})(?:\s*\([+\-−±\d./\s]+\))?$/.test(s)) {
    return ['尺寸与公差', '配合公差标注', s];
  }
  if (/^(?:[A-Z]\s*±\s*\d+(?:\.\d+)?|\([A-Z]\))$/.test(s)) {
    return ['尺寸与公差', '变体参数标注', s];
  }
  if (!/^\d+:\d+(?:\(\d+:\d+\))?$/.test(compact) && !/^\d{4}\.\d{1,2}\.\d{1,2}$/.test(compact) &&
      (/\d/.test(compact) && /^(?:min|MAX)?[\s()（）【】\[\]ØΦφ⌀±+−\-\d.RrMmCc×xX/°~:：|,⊥▱∥≡○◎⌖↗⇗∠⌭⌓⌒ⓂⓁ部]+(?:min|MAX|mm|DIA)?[\d.]*$/i.test(compact) ||
       /^(?:\d+\s*[x×]\s*)?DIA\s*\d+(?:\.\d+)?$/i.test(s))) {
    return ['尺寸与公差', '尺寸标注', s];
  }
  if (/^(?:PART\s*NAME|DRAWING\s*NO\.?|DWG\s*NO\.?|WEIGHT\/?g?|MATERIAL|SCALE|CODE|SHEET|SIZE|REVISION|DRAWN|CHECKED|APPROVED|DATE)$/i.test(s)) {
    return ['基本信息', '图栏文字', s];
  }
  return ['其他标注', '图纸文字', s];
}

function makeItem(text, vpBox, W, H, page, source, index, overrideCat = null, overrideLabel = null) {
  const [c0, l0, v0] = classifyField(text);
  const category = overrideCat || c0;
  const label = overrideLabel || l0;
  const value = overrideCat ? tidyText(text) : v0;
  return {
    id: `${source}-${page}-${index}`,
    label, value, category,
    box: normBox(vpBox[0], vpBox[1], vpBox[2], vpBox[3], W, H),
    page, review: true, source, original: text, _vp: vpBox
  };
}

let ocrLib;
async function createOCRWorker() {
  ocrLib ??= new Promise((resolve, reject) => {
    if (window.Tesseract) { resolve(window.Tesseract); return; }
    const s = document.createElement('script');
    s.src = asset('tesseract.min.js');
    s.onload = () => resolve(window.Tesseract);
    s.onerror = () => { ocrLib = null; reject(Error('OCR 模块未载入')); };
    document.head.append(s);
  });
  const T = await ocrLib;
  const w = await T.createWorker('chi_sim+eng', 1, {
    workerPath: asset('worker.min.js'),
    corePath: asset('tesseract-core-lstm.wasm.js'),
    langPath: asset('').replace(/\/$/, ''),
    workerBlobURL: false
  });
  return { worker: w, PSM: T.PSM };
}

function cropFromCanvas(srcCanvas, vpBox, vpW, vpH, { rotate = 0, pad = 16, masks = [], inset = 0 } = {}) {
  const scaleX = srcCanvas.width / vpW, scaleY = srcCanvas.height / vpH;
  const sx = Math.max(0, Math.floor((vpBox[0] + inset) * scaleX));
  const sy = Math.max(0, Math.floor((vpBox[1] + inset) * scaleY));
  const sx1 = Math.min(srcCanvas.width, Math.ceil((vpBox[2] - inset) * scaleX));
  const sy1 = Math.min(srcCanvas.height, Math.ceil((vpBox[3] - inset) * scaleY));
  const sw = Math.max(1, sx1 - sx), sh = Math.max(1, sy1 - sy);

  const raw = document.createElement('canvas');
  raw.width = sw; raw.height = sh;
  const rctx = raw.getContext('2d');
  rctx.fillStyle = '#ffffff';
  rctx.fillRect(0, 0, sw, sh);
  rctx.drawImage(srcCanvas, sx, sy, sw, sh, 0, 0, sw, sh);
  for (const mb of masks) {
    const mx0 = Math.floor(mb[0] * scaleX) - sx - 2;
    const my0 = Math.floor(mb[1] * scaleY) - sy - 2;
    const mw = Math.ceil((mb[2] - mb[0]) * scaleX) + 4;
    const mh = Math.ceil((mb[3] - mb[1]) * scaleY) + 4;
    rctx.fillRect(mx0, my0, mw, mh);
  }

  if (!rotate) {
    const out = document.createElement('canvas');
    out.width = sw + pad * 2; out.height = sh + pad * 2;
    const ctx = out.getContext('2d');
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, out.width, out.height);
    ctx.drawImage(raw, 0, 0, sw, sh, pad, pad, sw, sh);
    raw.width = raw.height = 0;
    return { canvas: out, sx, sy, pad, scaleX, scaleY };
  }

  // Rotate +90deg CW (to turn upward -90deg vertical text upright) or -90deg CCW
  const out = document.createElement('canvas');
  out.width = sh + pad * 2; out.height = sw + pad * 2;
  const ctx = out.getContext('2d');
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, out.width, out.height);
  ctx.save();
  if (rotate > 0) {
    ctx.translate(pad + sh, pad);
    ctx.rotate(Math.PI / 2);
  } else {
    ctx.translate(pad, pad + sw);
    ctx.rotate(-Math.PI / 2);
  }
  ctx.drawImage(raw, 0, 0);
  ctx.restore();
  raw.width = raw.height = 0;
  return { canvas: out, sx, sy, pad, scaleX, scaleY };
}

async function extractVectors(page, vp) {
  const opList = await page.getOperatorList();
  const hLines = [], vLines = [], slants = [], rects = [], parallelograms = [], circles = [], dashes = [], strokes = [];
  const closedTriangles = [];
  const seen = new Set();

  // Track PDF graphics state (CTM, lineWidth & dashArray) per §3.1 for accurate block/rotated coordinates & telemetry
  const gsStack = [];
  let curCTM = [...vp.transform];
  let curLineWidth = 0.5;
  let curDashed = false;
  let thickCount = 0, thinCount = 0, dashedCount = 0, arrowCount = 0, hatchCount = 0;
  const toVP = (x, y) => [x * curCTM[0] + y * curCTM[2] + curCTM[4], x * curCTM[1] + y * curCTM[3] + curCTM[5]];

  for (let i = 0; i < opList.fnArray.length; i++) {
    const fn = opList.fnArray[i];
    if (fn === pdfjs.OPS.save) { gsStack.push([[...curCTM], curLineWidth, curDashed]); continue; }
    if (fn === pdfjs.OPS.restore) { const prev = gsStack.pop(); if (prev) [curCTM, curLineWidth, curDashed] = prev; continue; }
    if (fn === pdfjs.OPS.transform) {
      const args = opList.argsArray[i];
      if (Array.isArray(args) && args.length >= 6) curCTM = pdfjs.Util.transform(curCTM, args);
      continue;
    }
    if (fn === pdfjs.OPS.setLineWidth) { curLineWidth = Number(opList.argsArray[i]?.[0]) || 0.5; continue; }
    if (fn === pdfjs.OPS.setDash) { const arr = opList.argsArray[i]?.[0]; curDashed = Array.isArray(arr) && arr.length > 0; continue; }
    if (fn !== pdfjs.OPS.constructPath || !opList.argsArray[i][2]) continue;
    const bb = opList.argsArray[i][2];
    const corners = [
      toVP(bb[0], bb[1]), toVP(bb[2], bb[1]),
      toVP(bb[0], bb[3]), toVP(bb[2], bb[3])
    ];
    const x0 = Math.min(corners[0][0], corners[1][0], corners[2][0], corners[3][0]);
    const y0 = Math.min(corners[0][1], corners[1][1], corners[2][1], corners[3][1]);
    const x1 = Math.max(corners[0][0], corners[1][0], corners[2][0], corners[3][0]);
    const y1 = Math.max(corners[0][1], corners[1][1], corners[2][1], corners[3][1]);
    const w = x1 - x0, h = y1 - y0;
    if (w < 0.05 && h < 0.05) continue;
    const key = `${Math.round(x0 * 2)},${Math.round(y0 * 2)},${Math.round(x1 * 2)},${Math.round(y1 * 2)},${opList.argsArray[i][1]?.[0]?.length || 0}`;
    if (seen.has(key)) continue;
    seen.add(key);

    if (curDashed) dashedCount++;
    else if (curLineWidth >= 0.7) thickCount++;
    else thinCount++;

    const buf = opList.argsArray[i][1]?.[0];
    const len = buf?.length || 0;

    // Small closed 3-vertex filled/stroked wedge = dimension arrow / datum triangle / revision triangle candidate
    if (len >= 9 && len <= 13 && w >= 1.5 && w <= 14 && h >= 1.5 && h <= 14 && Math.max(w, h) / Math.max(0.5, Math.min(w, h)) >= 1.3) {
      arrowCount++;
    }
    if (len >= 10 && len <= 13 && w >= 5.5 && w <= 26 && h >= 5.0 && h <= 24) {
      const tPts = [];
      for (let k = 0; k + 2 < len; k += 3) if (buf[k] === 0 || buf[k] === 1) tPts.push(toVP(buf[k + 1], buf[k + 2]));
      const closed3 = (tPts.length === 4 && Math.hypot(tPts[0][0] - tPts[3][0], tPts[0][1] - tPts[3][1]) <= 1.8) ||
        (tPts.length === 3 && buf[len - 1] === 4);
      if (closed3) {
        const verts = tPts.slice(0, 3);
        const hasHorizEdge = [[0, 1], [1, 2], [0, 2]].some(([u, v]) => Math.abs(verts[u][1] - verts[v][1]) <= 1.8 && Math.abs(verts[u][0] - verts[v][0]) >= 5.0);
        if (hasHorizEdge) closedTriangles.push([x0, y0, x1, y1]);
      }
    }
    // 45° diagonal hatch segment candidate inside drawing views
    if (len === 6 && buf[0] === 0 && buf[3] === 1 && w >= 8 && h >= 8 && w / h >= 0.65 && w / h <= 1.55) {
      hatchCount++;
    }

    if (h <= 1.8 && w >= 3.2) {
      hLines.push({ x0, x1, y: (y0 + y1) / 2 });
    } else if (w <= 1.8 && h >= 3.2) {
      vLines.push({ x: (x0 + x1) / 2, y0, y1 });
    } else if (len === 6 && buf[0] === 0 && buf[3] === 1) {
      if (w >= 2.2 && w <= 22 && h >= 4.0 && h <= 28) slants.push({ x0, y0, x1, y1, w, h });
    } else if (len >= 9 && len <= 19 && w >= 4.5 && h >= 4.5) {
      // Check if axis-aligned rectangle/L-polyline vs tilted parallelogram
      const pts = [];
      for (let k = 0; k + 2 < len; k += 3) if (buf[k] === 0 || buf[k] === 1) pts.push(toVP(buf[k + 1], buf[k + 2]));
      const isClosed3 = pts.length === 4 && Math.hypot(pts[0][0] - pts[3][0], pts[0][1] - pts[3][1]) <= 1.8;
      if (!isClosed3 && pts.length >= 3) {
        let allRectilinear = true;
        for (let k = 1; k < pts.length; k++) {
          const dx = Math.abs(pts[k][0] - pts[k - 1][0]), dy = Math.abs(pts[k][1] - pts[k - 1][1]);
          if (dx > 1.3 && dy > 1.3) { allRectilinear = false; break; }
        }
        if (allRectilinear) {
          for (let k = 1; k < pts.length; k++) {
            const ax0 = Math.min(pts[k - 1][0], pts[k][0]), ax1 = Math.max(pts[k - 1][0], pts[k][0]);
            const ay0 = Math.min(pts[k - 1][1], pts[k][1]), ay1 = Math.max(pts[k - 1][1], pts[k][1]);
            if (ay1 - ay0 <= 1.5 && ax1 - ax0 >= 3.2) hLines.push({ x0: ax0, x1: ax1, y: (ay0 + ay1) / 2 });
            else if (ax1 - ax0 <= 1.5 && ay1 - ay0 >= 3.2) vLines.push({ x: (ax0 + ax1) / 2, y0: ay0, y1: ay1 });
          }
          if (pts.length >= 4 && len >= 12) rects.push({ x0, y0, x1, y1, w, h });
        } else if (pts.length >= 4 && w >= 5.5 && w <= 30 && h >= 3.2 && h <= 18) {
          parallelograms.push({ x0, y0, x1, y1, w, h });
        }
      }
    } else if (len >= 20 && w >= 2.2 && w <= 22 && h >= 2.2 && h <= 22 && w / h >= 0.72 && w / h <= 1.38) {
      circles.push({ x0, y0, x1, y1, w, h, cx: (x0 + x1) / 2, cy: (y0 + y1) / 2 });
    }

    if ((h <= 1.5 && w >= 1.3 && w <= 10) || (w <= 1.5 && h >= 1.3 && h <= 10) ||
        (len === 27 && w >= 1.3 && w <= 8.5 && h >= 1.3 && h <= 8.5 && Math.min(w, h) <= 4.5)) {
      dashes.push({ x0, y0, x1, y1, w, h });
    }
    if (w <= 22 && h <= 22 && !(h <= 1.5 && w > 12) && !(w <= 1.5 && h > 12)) {
      strokes.push({ x0, y0, x1, y1, w, h, used: false });
    }
  }

  // Detect revision triangles Δ (either single closed 3-edge path OR left slant + right slant + horizontal base)
  const triangles = [...closedTriangles];
  for (let i = 0; i < slants.length; i++) {
    const a = slants[i];
    for (let j = i + 1; j < slants.length; j++) {
      const b = slants[j];
      if (Math.abs(a.y0 - b.y0) > 2.2 || Math.abs(a.y1 - b.y1) > 2.2) continue;
      const [L, R] = a.x0 < b.x0 ? [a, b] : [b, a];
      if (Math.abs(L.x1 - R.x0) > 2.5) continue;
      const tx0 = L.x0, ty0 = Math.min(L.y0, R.y0), tx1 = R.x1, ty1 = Math.max(L.y1, R.y1);
      const hasBase = hLines.some(hl => Math.abs(hl.y - ty1) <= 2.5 && Math.abs(hl.x0 - tx0) <= 3 && Math.abs(hl.x1 - tx1) <= 3);
      if (hasBase) triangles.push([tx0, ty0, tx1, ty1]);
    }
  }
  return {
    hLines, vLines, slants, rects, parallelograms, circles, dashes, strokes, triangles,
    lineStats: { thick: thickCount, thin: thinCount, dashed: dashedCount, arrows: arrowCount, hatch: hatchCount }
  };
}

async function extractTokens(page, vp, vec, statsOut = null) {
  const { triangles, vLines, hLines } = vec;
  const content = await page.getTextContent();
  const W = vp.width, H = vp.height;

  // Detect CAD engineering symbol fonts (AIGDT / AMGDT / GDT) by font name or exact metric signature
  const gdtFontSet = new Set();
  for (const [fKey, style] of Object.entries(content.styles || {})) {
    let fName = '';
    try { fName = page.commonObjs.get(fKey)?.name || ''; } catch {}
    const metricMatch = style && Math.abs((style.ascent || 0) - 1.130371) < 0.004 && Math.abs((style.descent || 0) + 0.379883) < 0.004;
    if (/(?:AIGDT|AMGDT|^GDT\b|GENISO.*GDT)/i.test(fName) || metricMatch) gdtFontSet.add(fKey);
  }

  const rawTokens = [];
  let rawNonEmpty = 0, borderFiltered = 0, triangleFiltered = 0, duplicateFiltered = 0, garbledCount = 0;
  for (const t of content.items) {
    const rawOrig = t.str;
    if (!rawOrig || !rawOrig.trim()) continue;
    if (/[\ufffd\ue000-\uf8ff\x00-\x08\x0e-\x1f]/.test(rawOrig)) garbledCount++;
    const isGdtFont = gdtFontSet.has(t.fontName);
    const decodedRaw = isGdtFont ? decodeAIGDTRun(rawOrig) : rawOrig;
    const text = tidyText(decodedRaw);
    if (!text) continue;
    rawNonEmpty++;
    const m = pdfjs.Util.transform(vp.transform, t.transform);
    const theta = Math.atan2(m[1], m[0]), ux = Math.cos(theta), uy = Math.sin(theta);
    const fh = Math.hypot(m[2], m[3]) || t.height || 8;
    const fw = Math.max(t.width, 1);
    const ascent = Math.min(0.92, Math.max(0.72, content.styles[t.fontName]?.ascent ?? 0.85));
    const pts = [0, fw].flatMap(dx => [-ascent * fh, (1 - ascent) * fh].map(dy => [m[4] + ux * dx - uy * dy, m[5] + uy * dx + ux * dy]));
    const xs = pts.map(p => p[0]), ys = pts.map(p => p[1]);
    const vpBox = [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)];
    const cx = (vpBox[0] + vpBox[2]) / 2, cy = (vpBox[1] + vpBox[3]) / 2;

    if ((cx < 0.034 * W || cx > 0.966 * W || cy < 0.045 * H || cy > 0.955 * H) && /^(?:\d{1,2}|[A-Z])$/.test(text)) { borderFiltered++; continue; }
    if (/^(?:0?\d{1,2}|[A-Z])$/.test(text) && triangles.some(tr => cx >= tr[0] - 1 && cx <= tr[2] + 1 && cy >= tr[1] - 1 && cy <= tr[3] + 1)) { triangleFiltered++; continue; }

    const normB = normBox(vpBox[0], vpBox[1], vpBox[2], vpBox[3], W, H);
    if (rawTokens.some(o => sameRegion(o.normBox, normB, 0.55) && cleanKey(o.text) === cleanKey(text))) { duplicateFiltered++; continue; }

    rawTokens.push({
      raw: decodedRaw, text, vpBox, normBox: normB, cx, cy,
      bx: m[4], by: m[5], theta, ux, uy, nx: -uy, ny: ux, fh, fw, isGdtFont, used: false
    });
  }
  if (statsOut) {
    Object.assign(statsOut, { rawTextItems: rawNonEmpty, borderFiltered, triangleFiltered, duplicateFiltered, garbledCount, gdtSymbolFonts: gdtFontSet.size });
  }

  // Merge adjacent horizontal font-fallback runs on the exact same baseline (e.g. CoreText splitting "52.0" + "±" + "0.1" or AIGDT "⌀" + "2.00" + "±" + "0.05")
  const horiz = rawTokens.filter(t => Math.abs(t.theta) < 0.08).sort((a, b) => (Math.abs(a.by - b.by) > 2.5 ? a.by - b.by : a.vpBox[0] - b.vpBox[0]));
  const other = rawTokens.filter(t => Math.abs(t.theta) >= 0.08);
  const mergedHoriz = [];
  for (const tok of horiz) {
    const prev = mergedHoriz[mergedHoriz.length - 1];
    const isSmallDev = prev && tok.fh < prev.fh * 0.90 && /^[+\-−]?\d+(?:\.\d+)?$/.test(tok.text) && /\d$/.test(prev.text);
    const crossedVWall = prev && vLines.some(v => v.x >= prev.vpBox[2] - 0.8 && v.x <= tok.vpBox[0] + 0.8 && v.y0 <= prev.cy && v.y1 >= prev.cy);
    if (prev && !isSmallDev && Math.abs(prev.by - tok.by) <= 2.5 && Math.abs(prev.fh - tok.fh) <= 2.5 &&
        tok.vpBox[0] - prev.vpBox[2] >= -2.0 && tok.vpBox[0] - prev.vpBox[2] <= 2.8 &&
        !/^【\d+】$/.test(prev.text) && !/^【\d+】$/.test(tok.text) &&
        (!crossedVWall || /^[⊥▱∥≡○◎⌖↗⇗∠⌭⌓⌒]/.test(prev.text))) {
      const sep = (/^[⊥▱∥≡○◎⌖↗⇗∠⌭⌓⌒]/.test(prev.text) && crossedVWall) ? ' ' : '';
      prev.text = tidyText(prev.text + sep + tok.text);
      prev.raw += sep + tok.raw;
      prev.vpBox = unionBox(prev.vpBox, tok.vpBox);
      prev.fh = Math.max(prev.fh, tok.fh);
      prev.fw = prev.vpBox[2] - prev.vpBox[0];
      prev.cx = (prev.vpBox[0] + prev.vpBox[2]) / 2;
      prev.cy = (prev.vpBox[1] + prev.vpBox[3]) / 2;
      prev.normBox = normBox(prev.vpBox[0], prev.vpBox[1], prev.vpBox[2], prev.vpBox[3], W, H);
    } else {
      mergedHoriz.push(tok);
    }
  }

  // Merge rotated collinear runs (e.g. -90° vertical dimensions: "⌀" + "26.40" + "±" + "0.15" or "7.40" + "±" + "0.15")
  const projU = (ref, px, py) => (px - ref.bx) * ref.ux + (py - ref.by) * ref.uy;
  const projN = (ref, px, py) => (px - ref.bx) * ref.nx + (py - ref.by) * ref.ny;
  const spanU = (ref, b) => {
    const us = [projU(ref, b[0], b[1]), projU(ref, b[2], b[3]), projU(ref, b[0], b[3]), projU(ref, b[2], b[1])];
    return [Math.min(...us), Math.max(...us)];
  };
  const mergedOther = [];
  const sortedOther = [...other].sort((a, b) => {
    if (Math.abs(a.theta - b.theta) > 0.12) return a.theta - b.theta;
    const dn = projN(a, b.bx, b.by);
    if (Math.abs(dn) > 2.8) return dn;
    return projU(a, a.cx, a.cy) - projU(a, b.cx, b.cy);
  });
  for (const tok of sortedOther) {
    const prev = mergedOther[mergedOther.length - 1];
    const isSmallDev = prev && tok.fh < prev.fh * 0.90 && /^[+\-−]?\d+(?:\.\d+)?$/.test(tok.text) && /\d$/.test(prev.text);
    if (prev && !isSmallDev && Math.abs(prev.theta - tok.theta) <= 0.09 && Math.abs(prev.fh - tok.fh) <= 2.8 &&
        !/^【\d+】$/.test(prev.text) && !/^【\d+】$/.test(tok.text)) {
      const dn = Math.abs(projN(prev, tok.bx, tok.by));
      const [, pEnd] = spanU(prev, prev.vpBox);
      const [tStart] = spanU(prev, tok.vpBox);
      const gap = tStart - pEnd;
      const crossedH = hLines.some(h => h.y >= Math.min(prev.cy, tok.cy) && h.y <= Math.max(prev.cy, tok.cy) && h.x0 <= prev.cx && h.x1 >= prev.cx);
      if (dn <= 2.6 && gap >= -2.5 && gap <= 4.5 && !crossedH) {
        prev.text = tidyText(prev.text + tok.text);
        prev.raw += tok.raw;
        prev.vpBox = unionBox(prev.vpBox, tok.vpBox);
        prev.fh = Math.max(prev.fh, tok.fh);
        prev.cx = (prev.vpBox[0] + prev.vpBox[2]) / 2;
        prev.cy = (prev.vpBox[1] + prev.vpBox[3]) / 2;
        prev.normBox = normBox(prev.vpBox[0], prev.vpBox[1], prev.vpBox[2], prev.vpBox[3], W, H);
        continue;
      }
    }
    mergedOther.push(tok);
  }
  return [...mergedHoriz, ...mergedOther];
}

function mergeSegments(segs, isHoriz) {
  const groups = [];
  for (const s of segs) {
    const coord = isHoriz ? s.y : s.x;
    const a0 = isHoriz ? s.x0 : s.y0, a1 = isHoriz ? s.x1 : s.y1;
    let g = groups.find(x => Math.abs(x.c - coord) <= 2.0);
    if (!g) { g = { c: coord, intervals: [] }; groups.push(g); }
    g.intervals.push([a0, a1]);
  }
  const merged = [];
  for (const g of groups) {
    g.intervals.sort((a, b) => a[0] - b[0]);
    let [cur0, cur1] = g.intervals[0];
    for (let i = 1; i < g.intervals.length; i++) {
      if (g.intervals[i][0] <= cur1 + 3.0) cur1 = Math.max(cur1, g.intervals[i][1]);
      else { merged.push(isHoriz ? { y: g.c, x0: cur0, x1: cur1 } : { x: g.c, y0: cur0, y1: cur1 }); [cur0, cur1] = g.intervals[i]; }
    }
    merged.push(isHoriz ? { y: g.c, x0: cur0, x1: cur1 } : { x: g.c, y0: cur0, y1: cur1 });
  }
  return merged.sort((a, b) => (isHoriz ? a.y - b.y : a.x - b.x));
}

function markStrokesInBox(strokes, box, pad = 2) {
  for (const s of strokes) {
    if (s.x0 >= box[0] - pad && s.x1 <= box[2] + pad && s.y0 >= box[1] - pad && s.y1 <= box[3] + pad) s.used = true;
  }
}

function compactSpacedAscii(str) {
  let s = tidyText(str);
  // Collapse spaced single ASCII characters like "C O D E", "P A R T", "M A T E R I A L", "P B T + G F 30 %"
  for (let i = 0; i < 6; i++) {
    const next = s.replace(/(?<![A-Za-z0-9])([A-Za-z0-9.+/-])\s+(?=[A-Za-z0-9.+/-](?:(?:\s+[A-Za-z0-9.+/-])|\s*%|\s*$|\s*[（(]))/g, '$1');
    if (next === s) break;
    s = next;
  }
  s = s.replace(/\b(\d{4,})\s+([A-Z]{1,2})\b/g, '$1$2')
       .replace(/([A-Z])\s*\+\s*([A-Z])/g, '$1+$2')
       .replace(/(\d)\s+%/g, '$1%')
       .replace(/%\s*m\s*a\s*x\b/gi, '% max')
       .replace(/\bP\s*B\s*T\s*\+\s*G\s*F\s*(\d+\s*%?)/gi, 'PBT+GF$1')
       .replace(/\b(P|Q|q)\s+侧/g, '$1侧')
       .replace(/\s*-\s*/g, '-')
       .replace(/\s+/g, ' ')
       .trim();
  return s;
}

function parseVariantTable(tokens, vec, W, H, pageNo, outItems) {
  const hMerged = mergeSegments(vec.hLines.filter(h => h.x0 < 0.65 * W && h.y < 0.36 * H), true);
  const vMerged = mergeSegments(vec.vLines.filter(v => v.x < 0.68 * W && v.y0 < 0.36 * H), false);
  const codeTok = tokens.find(t => !t.used && t.cx < 0.45 * W && t.cy < 0.25 * H &&
    /^(?:CODE|料号|零件代号|代号)$/i.test(compactSpacedAscii(t.text)) &&
    tokens.some(o => !o.used && o !== t && Math.abs(o.cy - t.cy) <= 8 && o.cx < 0.65 * W &&
      /供应商|式样|尺寸|规格|长度|型号|形状|颜色|材料|名称|再生材料|SUPPLIER|STYLE|TYPE|PART|NAME|MATERIAL/i.test(compactSpacedAscii(o.text))));
  if (!codeTok) return null;

  const hdrBand = tokens.filter(t => !t.used && Math.abs(t.cy - codeTok.cy) <= 8 && t.cx < 0.65 * W)
    .sort((a, b) => a.cx - b.cx);
  if (hdrBand.length < 2) return null;
  const hdrY = hdrBand.reduce((s, t) => s + t.cy, 0) / hdrBand.length;
  const minHx = Math.min(...hdrBand.map(t => t.vpBox[0])), maxHx = Math.max(...hdrBand.map(t => t.vpBox[2]));

  const leftVs = vMerged.filter(v => v.x <= minHx + 6 && v.y0 <= hdrY + 2 && v.y1 >= hdrY + 14);
  const rightVs = vMerged.filter(v => v.x >= maxHx - 6 && v.y0 <= hdrY + 2 && v.y1 >= hdrY + 14);
  if (!leftVs.length || !rightVs.length) return null;
  const vx0 = leftVs[leftVs.length - 1].x, vx1 = rightVs[0].x;

  const tableHLines = hMerged.filter(h => h.x0 <= vx0 + 14 && h.x1 >= vx1 - 14).map(h => h.y).sort((a, b) => a - b);
  if (tableHLines.length < 3) return null;
  const hdrTop = [...tableHLines].reverse().find(y => y < hdrY - 2) ?? tableHLines[0];
  const hdrBot = tableHLines.find(y => y > hdrY + 2) ?? tableHLines[1];
  const colVs = [...new Set([
    vx0,
    ...vMerged.filter(v => v.x > vx0 + 4 && v.x < vx1 - 4 && v.y0 <= hdrBot + 4 && v.y1 >= hdrBot + 8).map(v => v.x),
    vx1
  ])].sort((a, b) => a - b);

  // Resolve header name per column interval
  const colDefs = [];
  for (let c = 0; c + 1 < colVs.length; c++) {
    const cx0 = colVs[c], cx1 = colVs[c + 1];
    const hToks = tokens.filter(t => !t.used && t.cx >= cx0 - 1 && t.cx <= cx1 + 1 && t.cy >= hdrTop - 2 && t.cy <= hdrBot + 2)
      .sort((a, b) => a.cx - b.cx);
    hToks.forEach(t => { t.used = true; });
    const hName = compactSpacedAscii(hToks.map(t => t.text).join(' ')) || `COL_${c + 1}`;
    colDefs.push({ cx0, cx1, name: hName });
  }
  // Consume any remaining header tokens
  for (const t of tokens) {
    if (!t.used && t.cx >= vx0 - 2 && t.cx <= vx1 + 2 && t.cy >= hdrTop - 2 && t.cy <= hdrBot + 2) t.used = true;
  }
  markStrokesInBox(vec.strokes, [vx0, hdrTop, vx1, hdrBot]);

  const rowYs = tableHLines.filter(y => y >= hdrBot - 1);
  let lastVy = hdrBot;
  const variants = [];
  for (let r = 0; r + 1 < rowYs.length; r++) {
    const ry0 = rowYs[r], ry1 = rowYs[r + 1];
    if (ry1 - ry0 > 60 || ry1 - ry0 < 6) break;
    const rToks = tokens.filter(t => !t.used && t.cx >= vx0 - 2 && t.cx <= vx1 + 2 && t.cy >= ry0 - 1 && t.cy <= ry1 + 1);
    if (!rToks.length) break;
    lastVy = ry1;
    rToks.forEach(t => { t.used = true; });
    markStrokesInBox(vec.strokes, [vx0, ry0, vx1, ry1]);

    const rowMap = {};
    for (const col of colDefs) {
      const cToks = rToks.filter(t => t.cx >= col.cx0 - 1 && t.cx <= col.cx1 + 1).sort((a, b) => a.cy - b.cy || a.cx - b.cx);
      const val = compactSpacedAscii(cToks.map(t => t.text).join(' ')).trim();
      if (val) rowMap[col.name] = val;
    }
    const codeKey = Object.keys(rowMap).find(k => /^(?:CODE|料号|代号|零件代号)$/i.test(k)) || colDefs[0]?.name;
    const code = (rowMap[codeKey] || '').replace(/\s+/g, '');
    if (!code) continue;
    let supplierCode = '', style = '', partName = '', material = '', shape = '', color = '';
    const dimensions = {};
    for (const [k, v] of Object.entries(rowMap)) {
      if (k === codeKey) continue;
      if (/供应商|SUPPLIER/i.test(k)) supplierCode = v;
      else if (/式样|规格|类型|STYLE|TYPE/i.test(k)) style = v;
      else if (/PART\s*NAME|零件名称|名称|品名/i.test(k)) partName = v;
      else if (/^(?:MATERIAL|材料|材质)$/i.test(k)) material = v;
      else if (/形状/i.test(k)) shape = v;
      else if (/颜色/i.test(k)) color = v;
      else {
        const dm = k.match(/^(?:尺寸|参数)?\s*([A-Z])$/i);
        dimensions[dm ? dm[1].toUpperCase() : k] = v;
      }
    }
    const summaryParts = [];
    if (partName) summaryParts.push(`名称: ${partName}`);
    if (material) summaryParts.push(`材料: ${material}`);
    if (style) summaryParts.push(`式样: ${style}`);
    if (shape) summaryParts.push(`形状: ${shape}`);
    if (color) summaryParts.push(`颜色: ${color}`);
    if (supplierCode) summaryParts.push(`供应商代码: ${supplierCode}`);
    for (const [dk, dv] of Object.entries(dimensions)) summaryParts.push(`${dk}=${dv}`);
    const valStr = summaryParts.length ? `${code}（${summaryParts.join(' · ')}）` : code;
    const it = makeItem(valStr, [vx0 + 1, ry0 + 1, vx1 - 1, ry1 - 1], W, H, pageNo, 'PDF', outItems.length + 1, '基本信息', `料号变体 ${code}`);
    it.variantSpec = { code, supplierCode, style, partName, material, shape, color, dimensions };
    outItems.push(it);
    variants.push(it.variantSpec);
  }
  if (!variants.length) return null;
  return { box: normBox(vx0, hdrTop, vx1, lastVy, W, H), variants };
}

// Generic Engineering Parameter Table & Wiring Pinout Table Parser (works across different OEMs / motor / equipment datasheets!)
function parseParameterTables(tokens, vec, W, H, pageNo, outItems) {
  const paramBoxes = [];

  // A) Key / Data / Unit (or Key / Unit / Data) structured parameter tables
  const nameHdrs = tokens.filter(t => !t.used && /^(?:名称|参数名称?|项目|指标|Parameter|Item|Name)$/i.test(t.text.trim()));
  for (const nh of nameHdrs) {
    if (nh.used) continue;
    const sameRow = tokens.filter(t => !t.used && t !== nh && Math.abs(t.cy - nh.cy) <= 5.5 && t.cx > nh.cx && t.cx - nh.cx <= 0.25 * W);
    const valHdr = sameRow.find(t => /^(?:数据|数值|参数值|规格|Value|Data|Spec\.?)$/i.test(t.text.trim()));
    if (!valHdr) continue;
    const unitHdr = sameRow.find(t => /^(?:单位|Unit)$/i.test(t.text.trim())) || null;

    // Infer table horizontal bounds from header columns
    const colCenters = [nh.cx, valHdr.cx, ...(unitHdr ? [unitHdr.cx] : [])];
    const minColX = Math.min(...colCenters), maxColX = Math.max(...colCenters);
    const colStep = Math.max(24, (maxColX - minColX) / Math.max(1, colCenters.length - 1));
    const tx0 = Math.max(0, Math.min(nh.vpBox[0] - 42, minColX - colStep * 0.95));
    const tx1 = Math.min(W, Math.max(valHdr.vpBox[2] + 24, maxColX + colStep * 0.72));

    // Look for table title directly above header row (within 26pt)
    const titleTok = tokens.find(t => !t.used && t.cy < nh.cy - 3 && nh.cy - t.cy <= 28 && t.cx >= tx0 && t.cx <= tx1 && /[\u4e00-\u9fffA-Za-z]{2,}/.test(t.text));
    let currentSection = titleTok ? titleTok.text.replace(/\s+[A-Za-z].*$/, '').trim() : '技术参数';
    if (titleTok) titleTok.used = true;
    nh.used = true; valHdr.used = true; if (unitHdr) unitHdr.used = true;

    // Gather all tokens directly below header row inside [tx0..tx1] until large vertical gap or title block
    const below = tokens
      .filter(t => !t.used && t.cy > nh.cy + 3 && t.cx >= tx0 && t.cx <= tx1)
      .sort((a, b) => (Math.abs(a.cy - b.cy) > 4.5 ? a.cy - b.cy : a.cx - b.cx));

    // Group into rows by cy
    const rows = [];
    let lastY = nh.cy;
    for (const t of below) {
      if (t.cy - lastY > 28) break;
      if (/^(?:物料名称|零件名称|PART\s*NAME|DRAWING\s*NO|设计|版本|视图)[:：]?$/i.test(t.text) || /股份有限公司|有限公司|CO\.,?\s*LTD/i.test(t.text)) break;
      let row = rows[rows.length - 1];
      if (!row || Math.abs(t.cy - row.cy) > 4.5) {
        row = { cy: t.cy, toks: [t] };
        rows.push(row);
      } else {
        row.toks.push(t);
      }
      lastY = t.cy;
    }
    if (rows.length < 2) continue;

    const naBySection = new Map();
    let tableBox = unionBox(nh.vpBox, valHdr.vpBox);
    if (titleTok) tableBox = unionBox(tableBox, titleTok.vpBox);

    for (const row of rows) {
      row.toks.sort((a, b) => a.cx - b.cx);
      const joined = row.toks.map(t => t.text).join(' ').trim();
      const rowBox = row.toks.map(t => t.vpBox).reduce(unionBox);
      tableBox = unionBox(tableBox, rowBox);

      // Sub-section banner row (e.g. "抱闸参数 Holding brake parameter")
      if (row.toks.length === 1 && /参数|Parameter|规格|特性|指标/i.test(joined) && !/\d/.test(joined)) {
        row.toks[0].used = true;
        currentSection = joined.replace(/\s+[A-Za-z].*$/, '').trim();
        continue;
      }

      // Assign each token to Name / Unit / Value column by closest header center
      const cols = { name: [], unit: [], val: [] };
      const uMid = unitHdr ? (nh.cx + unitHdr.cx) / 2 : (nh.cx + valHdr.cx) / 2;
      for (const t of row.toks) {
        t.used = true;
        if (!unitHdr) {
          if (Math.abs(t.cx - nh.cx) <= Math.abs(t.cx - valHdr.cx)) cols.name.push(t);
          else cols.val.push(t);
        } else {
          // Handle merged value spanning unit+val cells (e.g. "Forced air cooling" or "1200V/5mA/1S" or "F" centered between unit & val)
          const dN = Math.abs(t.cx - nh.cx);
          const dU = Math.abs(t.cx - unitHdr.cx);
          const dV = Math.abs(t.cx - valHdr.cx);
          if (t.cx < uMid || (dN <= dU && dN <= dV)) cols.name.push(t);
          else if (row.toks.length === 2) cols.val.push(t);
          else if (dU <= dV) cols.unit.push(t);
          else cols.val.push(t);
        }
      }
      const nameStr = cols.name.map(t => t.text).join(' ').trim();
      const unitStr = cols.unit.map(t => t.text).join(' ').trim();
      const valStr = cols.val.map(t => t.text).join(' ').trim();
      if (!nameStr || !valStr) continue;

      if (/^[/／—\-]+$/.test(valStr)) {
        if (!naBySection.has(currentSection)) naBySection.set(currentSection, { names: [], box: rowBox });
        const rec = naBySection.get(currentSection);
        rec.names.push(nameStr.replace(/\s+[A-Za-z].*$/, '').trim());
        rec.box = unionBox(rec.box, rowBox);
        continue;
      }
      const combinedVal = unitStr && !valStr.toLowerCase().includes(unitStr.toLowerCase()) ? `${valStr} ${unitStr}` : valStr;
      const it = makeItem(combinedVal, rowBox, W, H, pageNo, 'PDF', outItems.length + 1, '技术要求', nameStr);
      it.customTag = currentSection;
      it.rawLabel = nameStr;
      outItems.push(it);
    }

    // Emit compact N/A summary for unequipped optional sections (e.g. optional brake rows marked "/")
    for (const [sec, rec] of naBySection.entries()) {
      if (!rec.names.length) continue;
      const summary = `${sec}未配置项（共 ${rec.names.length} 项标 "/"）：${rec.names.slice(0, 6).join('、')}${rec.names.length > 6 ? ' 等' : ''}`;
      const it = makeItem(summary, rec.box, W, H, pageNo, 'PDF', outItems.length + 1, '技术要求', `${sec}选配说明`);
      it.customTag = sec;
      outItems.push(it);
    }
    paramBoxes.push(normBox(tableBox[0], tableBox[1], tableBox[2], tableBox[3], W, H));
  }

  // B) Wiring / Pinout Tables (row headers: 位号 / 颜色 / 定义)
  const posLbl = tokens.find(t => !t.used && /^(?:位号|脚位|PIN)$/i.test(t.text.trim()));
  const colLbl = posLbl && tokens.find(t => !t.used && /^(?:颜色|线色|COLOR)$/i.test(t.text.trim()) && Math.abs(t.cx - posLbl.cx) <= 15 && t.cy > posLbl.cy + 4 && t.cy - posLbl.cy <= 26);
  const defLbl = colLbl && tokens.find(t => !t.used && /^(?:定义|功能|信号|DEF\.?)$/i.test(t.text.trim()) && Math.abs(t.cx - colLbl.cx) <= 15 && t.cy > colLbl.cy + 4 && t.cy - colLbl.cy <= 26);
  if (posLbl && colLbl && defLbl) {
    const viewLbl = tokens.find(t => !t.used && /^视图$/i.test(t.text.trim()) && Math.abs(t.cx - defLbl.cx) <= 15 && t.cy > defLbl.cy + 8 && t.cy - defLbl.cy <= 65);
    const wireHdrs = tokens
      .filter(t => !t.used && t.cy < posLbl.cy - 4 && posLbl.cy - t.cy <= 26 && t.cx > posLbl.cx && /引出线|接线|端子排|电缆|WIRING/i.test(t.text))
      .sort((a, b) => a.cx - b.cx);
    if (wireHdrs.length) {
      posLbl.used = true; colLbl.used = true; defLbl.used = true;
      if (viewLbl) viewLbl.used = true;
      const maxX = Math.min(W, wireHdrs[wireHdrs.length - 1].vpBox[2] + 90);
      const yTop = Math.min(...wireHdrs.map(h => h.vpBox[1])) - 4;
      const yDefBot = defLbl.vpBox[3] + 12;
      const yBot = viewLbl ? Math.min(H, viewLbl.vpBox[3] + 45) : Math.min(H, yDefBot + 85);

      const vSeps = (vec?.vLines || [])
        .filter(l => l.y1 >= yTop - 4 && l.y0 <= yDefBot + 4 && (l.y1 - l.y0) >= (yDefBot - yTop) * 0.55)
        .map(l => l.x)
        .sort((a, b) => a - b);
      const splitBetween = (leftHdr, rightHdr) => {
        const mid = (leftHdr.cx + rightHdr.cx) / 2;
        const cand = vSeps.filter(x => x > leftHdr.vpBox[2] - 2 && x < rightHdr.vpBox[0] + 2);
        if (!cand.length) return mid;
        return cand.reduce((best, x) => (Math.abs(x - mid) < Math.abs(best - mid) ? x : best), cand[0]);
      };
      const bounds = wireHdrs.map((h, i) => ({
        hdr: h,
        x0: i === 0 ? posLbl.vpBox[2] + 2 : splitBetween(wireHdrs[i - 1], h),
        x1: i + 1 < wireHdrs.length ? splitBetween(h, wireHdrs[i + 1]) : maxX
      }));
      // Refine split boundaries using wide gaps between pin columns if available
      for (const b of bounds) {
        b.hdr.used = true;
        const pToks = tokens.filter(t => !t.used && t.cx >= b.x0 && t.cx < b.x1 && Math.abs(t.cy - posLbl.cy) <= 6).sort((a, b2) => a.cx - b2.cx);
        const cToks = tokens.filter(t => !t.used && t.cx >= b.x0 && t.cx < b.x1 && Math.abs(t.cy - colLbl.cy) <= 6).sort((a, b2) => a.cx - b2.cx);
        const dToks = tokens.filter(t => !t.used && t.cx >= b.x0 && t.cx < b.x1 && t.cy >= defLbl.cy - 8 && t.cy <= yDefBot).sort((a, b2) => a.cx - b2.cx);
        const pairs = [];
        for (const pt of pToks) {
          pt.used = true;
          const ct = cToks.find(x => !x.used && Math.abs(x.cx - pt.cx) <= 14);
          const dts = dToks.filter(x => !x.used && Math.abs(x.cx - pt.cx) <= 14).sort((a, b2) => a.cy - b2.cy);
          if (ct) ct.used = true;
          dts.forEach(x => { x.used = true; });
          const cStr = ct ? ct.text : '';
          const dStr = dts.map(x => x.text).join('');
          if (cStr || dStr) pairs.push(`${pt.text}:${[cStr, dStr].filter(Boolean).join('-')}`);
        }
        [...cToks, ...dToks].forEach(t => { t.used = true; });
        const secBox = [b.x0, yTop, b.x1, yDefBot];
        if (pairs.length) {
          const it = makeItem(pairs.join(' / '), secBox, W, H, pageNo, 'PDF', outItems.length + 1, '技术要求', b.hdr.text);
          it.customTag = '接线定义';
          outItems.push(it);
        }
      }
      // Also collect connector / gland specs directly beneath the wiring diagram (e.g. 防水接头:PG29, 航插YD28K15芯)
      const connToks = tokens
        .filter(t => !t.used && t.cx >= posLbl.vpBox[0] && t.cx <= maxX && t.cy > yDefBot && t.cy <= yBot)
        .sort((a, b) => (Math.abs(a.cy - b.cy) > 5 ? a.cy - b.cy : a.cx - b.cx));
      for (const ct of connToks) {
        if (ct.used) continue;
        if (/防水接头|航插|接插件|航空插头|PG\d|M\d+[*×x]/i.test(ct.text)) {
          ct.used = true;
          let txt = ct.text, cBox = [...ct.vpBox];
          const suf = connToks.find(o => !o.used && Math.abs(o.cy - ct.cy) <= 4 && o.vpBox[0] >= ct.vpBox[2] - 2 && o.vpBox[0] <= ct.vpBox[2] + 10);
          if (suf) { suf.used = true; txt += suf.text; cBox = unionBox(cBox, suf.vpBox); }
          const it = makeItem(txt, cBox, W, H, pageNo, 'PDF', outItems.length + 1, '技术要求', '出线接口/接头');
          it.customTag = '接线定义';
          outItems.push(it);
        } else if (/电机侧|延长线侧|^[/()黄红蓝白黑棕绿]+$/.test(ct.text)) {
          ct.used = true;
        }
      }
    }
  }

  // C) Curve / Chart plot region (e.g. "T-n特性曲线") — mark axis tick numbers so they never pollute mechanical dimensions!
  const chartTitle = tokens.find(t => !t.used && /特性曲线|T-n|性能曲线|曲线图/i.test(t.text));
  if (chartTitle) {
    const cx0 = Math.max(0, chartTitle.vpBox[0] - 115), cx1 = Math.min(W, chartTitle.vpBox[2] + 105);
    const cy0 = Math.max(0, chartTitle.vpBox[1] - 8), cy1 = Math.min(H, chartTitle.vpBox[3] + 155);
    const chartToks = tokens.filter(t => !t.used && t.cx >= cx0 && t.cx <= cx1 && t.cy >= cy0 && t.cy <= cy1);
    const legends = [];
    for (const ct of chartToks) {
      if (/特性曲线|T\s*\(|n\s*\(/i.test(ct.text)) {
        ct.used = true;
        legends.push(ct.text);
      } else if (/^\d+(?:\.\d+)?$/.test(ct.text.trim())) {
        ct.used = true;
      }
    }
    if (legends.length) {
      const it = makeItem([...new Set(legends)].join(' · '), [cx0, cy0, cx1, cy1], W, H, pageNo, 'PDF', outItems.length + 1, '其他标注', '特性曲线图');
      it.customTag = '特性曲线';
      outItems.push(it);
    }
  }

  return paramBoxes;
}

async function parseRevisionTable(tokens, vec, canvas, W, H, pageNo, ocrRunner, outItems) {
  const hMerged = mergeSegments(vec.hLines, true);
  const vMerged = mergeSegments(vec.vLines, false);
  // Find a single horizontal header row containing >=3 revision table column headers (including CHANGE/更改/REVISION)
  const allHdrCands = tokens.filter(t => !t.used && /^(?:LOC\s*N|REVISION|REV\.?|LET|CHANGE|DN|CHK|APP|DATE|标记|处数|更改|更改文件号|签名)$/i.test(t.text));
  let hdrTokens = [];
  for (const cand of allHdrCands) {
    const band = allHdrCands.filter(o => Math.abs(o.cy - cand.cy) <= 10);
    if (band.length > hdrTokens.length && band.some(o => /^(?:CHANGE|REVISION|更改)/i.test(o.text))) hdrTokens = band;
  }
  if (hdrTokens.length < 3) return;
  const hdrY = hdrTokens.reduce((s, t) => s + t.cy, 0) / hdrTokens.length;
  // Find enclosing vertical borders around hdrTokens
  const minHx = Math.min(...hdrTokens.map(t => t.vpBox[0])), maxHx = Math.max(...hdrTokens.map(t => t.vpBox[2]));
  const leftVs = vMerged.filter(v => v.x <= minHx + 5 && v.y0 <= hdrY && v.y1 >= hdrY + 32);
  const rightVs = vMerged.filter(v => v.x >= maxHx - 5 && v.y0 <= hdrY && v.y1 >= hdrY + 32);
  if (!leftVs.length || !rightVs.length) return;
  const tx0 = leftVs[leftVs.length - 1].x, tx1 = rightVs[0].x;
  const tw = tx1 - tx0;

  const tableHLines = hMerged.filter(h => h.x0 <= tx0 + 15 && h.x1 >= tx1 - 15).map(h => h.y).sort((a, b) => a - b);
  if (tableHLines.length < 3) return;
  const ty0 = tableHLines[0], ty1 = tableHLines[tableHLines.length - 1];

  // Check banner row(s) ABOVE hdrY inside [tx0..tx1, ty0..hdrY] (e.g. DWG No. DW30204)
  const hdrTopLine = [...tableHLines].reverse().find(y => y < hdrY - 2) ?? ty0;
  if (hdrTopLine > ty0 + 8) {
    const bannerToks = tokens.filter(t => !t.used && t.cx >= tx0 && t.cx <= tx1 && t.cy >= ty0 && t.cy <= hdrTopLine);
    for (const bt of bannerToks) {
      bt.used = true;
      if (/^[A-Z]{1,4}\d{4,}[A-Z0-9-]*$/i.test(bt.text)) {
        outItems.push(makeItem(bt.text, bt.vpBox, W, H, pageNo, 'PDF', outItems.length + 1, '基本信息', '图纸编号'));
      }
    }
    markStrokesInBox(vec.strokes, [tx0, ty0, tx1, hdrTopLine]);
  }

  // Mark header row tokens used
  const hdrBotLine = tableHLines.find(y => y > hdrY + 2) ?? (hdrY + 12);
  for (const t of tokens) {
    if (!t.used && t.cx >= tx0 && t.cx <= tx1 && t.cy >= hdrTopLine - 2 && t.cy <= hdrBotLine + 2) t.used = true;
  }
  markStrokesInBox(vec.strokes, [tx0, hdrTopLine, tx1, hdrBotLine]);

  // Identify column X dividers inside the revision table
  const colVs = vMerged.filter(v => v.x >= tx0 - 2 && v.x <= tx1 + 2 && v.y0 <= hdrBotLine + 5 && v.y1 >= hdrBotLine + 16).map(v => v.x).sort((a, b) => a - b);
  const changeTok = hdrTokens.find(t => /^CHANGE|更改/i.test(t.text));
  let changeX0 = tx0 + tw * 0.25, changeX1 = tx0 + tw * 0.75;
  if (changeTok && colVs.length >= 2) {
    const L = [...colVs].reverse().find(x => x <= changeTok.cx) ?? changeX0;
    const R = colVs.find(x => x >= changeTok.cx) ?? changeX1;
    changeX0 = L; changeX1 = R;
  }

  // Iterate data rows below hdrBotLine (stop when row height jumps > 95pt, i.e., end of revision table)
  const rowYs = tableHLines.filter(y => y >= hdrBotLine - 1);
  let lastRowY = hdrBotLine;
  let prevVer = '';
  for (let r = 0; r + 1 < rowYs.length; r++) {
    const ry0 = rowYs[r], ry1 = rowYs[r + 1];
    if (ry1 - ry0 > 95) break;
    if (ry1 - ry0 < 7.5) continue;
    const rToks = tokens.filter(t => !t.used && t.cx >= tx0 && t.cx <= tx1 && t.cy >= ry0 - 0.8 && t.cy <= ry1 + 0.8);
    // Stop before descending into a BOM / parts list table directly below the revision table (e.g. NO. | PARTS NAME | MATERIAL | QTY | CODE | WEIGHT)
    const rowCompact = compactSpacedAscii(rToks.map(t => t.text).join(' '));
    if (/(?:PARTS?\s*NAME|WEIGHT|QTY\.?|明细表|参照左上角表|模具注塑|插入衬套)/i.test(rowCompact) &&
        !rToks.some(t => t.cx < changeX0 && /^\d+\.\d+$/.test(t.text))) {
      break;
    }
    const revTokPre = rToks.find(t => t.cx < changeX0 && /^(?:\d+\.\d*|[A-Z]\d?)$/.test(t.text));
    if (!revTokPre && r >= 2 && ry0 > 0.45 * H) {
      break;
    }
    for (const t of rToks) t.used = true;

    // Check if CHANGE cell has uncovered strokes (e.g. Rev 1.2 stroked text)
    const cellStrokes = vec.strokes.filter(s => !s.used && s.x0 >= changeX0 + 2 && s.x1 <= changeX1 - 2 && s.y0 >= ry0 + 2 && s.y1 <= ry1 - 2);
    const changeToks = rToks.filter(t => t.cx >= changeX0 && t.cx <= changeX1);
    let ocrChange = '';
    if (!changeToks.length && cellStrokes.length >= 12 && ocrRunner) {
      ocrChange = tidyText(await ocrRunner([changeX0 + 2, ry0 + 1, changeX1 - 2, ry1 - 1], 6));
    }
    markStrokesInBox(vec.strokes, [tx0, ry0, tx1, ry1]);
    if (!rToks.length && !ocrChange) continue;
    lastRowY = ry1;

    // Extract version, zone, change, author, date by column position
    const revTok = rToks.find(t => t.cx < changeX0 && /^(?:\d+\.\d*|[A-Z]\d?)$/.test(t.text));
    const zoneToks = rToks.filter(t => t !== revTok && t.cx < changeX0 && !/^[-—]$/.test(t.text)).sort((a, b) => a.cy - b.cy || a.cx - b.cx);
    const rightToks = rToks.filter(t => t.cx > changeX1).sort((a, b) => a.cx - b.cx || a.cy - b.cy);
    const dateParts = [];
    const authorParts = [];
    for (const rt of rightToks) {
      const dm = rt.text.match(/^(.*?)(\d{4}\.\d{1,2}\.\d{1,2})$/);
      if (dm) {
        if (dm[1].trim()) authorParts.push(dm[1].trim());
        dateParts.push(dm[2]);
      } else if (/^[\d.\-]+$/.test(rt.text)) {
        dateParts.push(rt.text.replace(/-\s*/g, ''));
      } else {
        authorParts.push(rt.text);
      }
    }
    const changeText = changeToks.length
      ? changeToks.sort((a, b) => Math.abs(a.cy - b.cy) > 3.5 ? a.cy - b.cy : a.cx - b.cx).map(t => t.text).join(' ').replace(/-\s*/g, '').replace(/\s+/g, ' ').trim()
      : ocrChange;
    const zoneText = zoneToks.map(t => t.text).join(' ');
    let ver = revTok?.text || String(r + 1);
    if (/^\d+\.$/.test(ver) && /^\d+\.\d+$/.test(prevVer) && prevVer.startsWith(ver)) {
      ver = `${ver}${Number(prevVer.split('.')[1]) + 1}`;
    }
    prevVer = ver;
    const meta = [dateParts.join(''), authorParts.join(' '), zoneText].filter(Boolean).join(' · ');
    const val = [meta, changeText].filter(Boolean).join('。');
    if (!val) continue;
    outItems.push(makeItem(val, [tx0 + 2, ry0 + 1, tx1 - 2, ry1 - 1], W, H, pageNo, 'PDF', outItems.length + 1, '版本记录', '版本 ' + ver));
  }
  return normBox(tx0, ty0, tx1, Math.min(ty1, Math.max(lastRowY, hdrBotLine + 10)), W, H);
}

async function parseTitleBlock(tokens, vec, canvas, W, H, pageNo, ocrLinesRunner, outItems) {
  // Exclude outer drawing border margin ticks & tiny <5.5pt symbol segments so they never perturb title-block walls
  const hRaw = vec.hLines.filter(h => (h.x1 - h.x0) >= 5.5 && h.x1 > 0.48 * W && h.x0 < 0.978 * W && h.y > 0.48 * H && h.y < 0.975 * H)
    .map(h => ({ ...h, x1: Math.min(h.x1, 0.982 * W) }));
  const vRaw = vec.vLines.filter(v => (v.y1 - v.y0) >= 5.5 && v.x > 0.48 * W && v.x < 0.982 * W && v.y1 > 0.48 * H && v.y0 < 0.975 * H)
    .map(v => ({ ...v, y1: Math.min(v.y1, 0.975 * H) }));
  const hMerged = mergeSegments(hRaw, true);
  const vMerged = mergeSegments(vRaw, false);
  if (hMerged.length < 3 || vMerged.length < 2) return;

  // Find Title Block bounding region (bottom-right grid, excluding full-sheet border lines > 0.6*W for X0 discovery)
  const candH = hMerged.filter(h => (h.x1 - h.x0) >= 0.12 * W && (h.x1 - h.x0) <= 0.58 * W && h.y >= 0.52 * H && h.y <= 0.975 * H);
  if (candH.length < 3) return;
  const rightCandH = candH.filter(h => h.x1 > 0.82 * W);
  if (!rightCandH.length) return;
  const tbX0 = Math.min(...rightCandH.map(h => h.x0));
  // Snap tbX1 to the dominant right wall of Title Block dividers (not outer sheet border)
  const x1Counts = new Map();
  for (const h of rightCandH) { const rx = Math.round(h.x1); x1Counts.set(rx, (x1Counts.get(rx) || 0) + 1); }
  const domX1 = [...x1Counts.entries()].sort((a, b) => b[1] - a[1])[0][0];
  const tbX1 = rightCandH.filter(h => Math.abs(h.x1 - domX1) <= 3).reduce((m, h) => Math.max(m, h.x1), domX1);
  const tbY0 = Math.min(...rightCandH.filter(h => h.x0 >= tbX0 - 8).map(h => h.y));
  const allBottomHs = hMerged.filter(h => h.y >= tbY0 && h.y <= 0.975 * H && h.x0 <= tbX0 + 10 && h.x1 >= tbX1 - 6);
  const tbY1 = allBottomHs.length ? Math.max(...allBottomHs.map(h => h.y)) : Math.max(...rightCandH.map(h => h.y));
  if (!(tbX1 > tbX0 + 100 && tbY1 > tbY0 + 60)) return;
  const tbHLines = hMerged
    .filter(h => h.y >= tbY0 - 3 && h.y <= tbY1 + 3 && h.x1 > tbX0 + 8 && h.x0 < tbX1 - 8)
    .map(h => ({ y: h.y, x0: Math.max(tbX0, h.x0), x1: Math.min(tbX1, h.x1) }));
  const tbVLines = vMerged
    .filter(v => v.x >= tbX0 - 3 && v.x <= tbX1 + 3 && v.y1 > tbY0 + 5 && v.y0 < tbY1 - 5)
    .map(v => ({ x: v.x, y0: Math.max(tbY0, v.y0), y1: Math.min(tbY1, v.y1) }));

  // Check if there is a Production / header text sitting immediately above tbY0 (within 35pt)
  const aboveToks = tokens.filter(t => !t.used && t.cx >= tbX0 && t.cx <= tbX1 && t.cy >= tbY0 - 36 && t.cy < tbY0);
  for (const at of aboveToks) {
    if (/^Production\b/i.test(at.text)) {
      at.used = true;
      outItems.push(makeItem(at.text, at.vpBox, W, H, pageNo, 'PDF', outItems.length + 1, '基本信息', '生产标识'));
    }
  }

  const tbToks = tokens.filter(t => !t.used && t.cx >= tbX0 - 2 && t.cx <= tbX1 + 2 && t.cy >= tbY0 - 2 && t.cy <= tbY1 + 2);
  // Check uncovered glyph strokes inside Title Block (e.g. stroked English headers / copyright text)
  const tbStrokes = vec.strokes.filter(s => !s.used && s.x0 >= tbX0 && s.x1 <= tbX1 && s.y0 >= tbY0 && s.y1 <= tbY1 &&
    !tbToks.some(t => boxOverlapVP([s.x0, s.y0, s.x1, s.y1], t.vpBox) > 0.4));

  let ocrLines = [];
  if (tbStrokes.length >= 25 && ocrLinesRunner) {
    ocrLines = await ocrLinesRunner([tbX0, tbY0, tbX1, tbY1], tbToks.map(t => t.vpBox));
  }

  // Build atomic grid cells inside [tbX0..tbX1, tbY0..tbY1]
  const xs = [...new Set([tbX0, ...tbVLines.map(v => Math.round(v.x * 2) / 2), tbX1])].sort((a, b) => a - b);
  const ys = [...new Set([tbY0, ...tbHLines.map(h => Math.round(h.y * 2) / 2), tbY1])].sort((a, b) => a - b);

  const hasHWall = (xA, xB, y) => tbHLines.some(h => Math.abs(h.y - y) <= 2.8 && Math.min(h.x1, xB) - Math.max(h.x0, xA) >= (xB - xA) * 0.65);
  const hasVWall = (yA, yB, x) => tbVLines.some(v => Math.abs(v.x - x) <= 2.8 && Math.min(v.y1, yB) - Math.max(v.y0, yA) >= (yB - yA) * 0.65);

  // Merge micro-grid intervals into actual enclosed cells using flood/union across missing walls
  const gx = xs.filter((x, i) => i === 0 || x - xs[i - 1] > 4);
  const gy = ys.filter((y, i) => i === 0 || y - ys[i - 1] > 4);
  const nC = gx.length - 1, nR = gy.length - 1;
  if (nC < 1 || nR < 1) return;
  const parent = Array.from({ length: nR * nC }, (_, i) => i);
  const find = i => (parent[i] === i ? i : (parent[i] = find(parent[i])));
  const unite = (a, b) => { parent[find(a)] = find(b); };

  for (let r = 0; r < nR; r++) {
    for (let c = 0; c < nC; c++) {
      const idx = r * nC + c;
      if (c + 1 < nC && !hasVWall(gy[r], gy[r + 1], gx[c + 1])) unite(idx, idx + 1);
      if (r + 1 < nR && !hasHWall(gx[c], gx[c + 1], gy[r + 1])) unite(idx, (r + 1) * nC + c);
    }
  }
  const cellMap = new Map();
  for (let r = 0; r < nR; r++) {
    for (let c = 0; c < nC; c++) {
      const root = find(r * nC + c);
      const b = [gx[c], gy[r], gx[c + 1], gy[r + 1]];
      cellMap.set(root, cellMap.has(root) ? unionBox(cellMap.get(root), b) : b);
    }
  }
  const cells = [...cellMap.values()].sort((a, b) => (Math.abs(a[1] - b[1]) > 4 ? a[1] - b[1] : a[0] - b[0]));

  const HEADER_MAP = [
    [/^PART\s*NAME\b|^(?:零件名称|物料名称|产品名称|图样名称|品名|DESCRIPTION|Benennung)$/i, '零件名称'],
    [/^(?:DRAWING\s*NO\.?|DWG\s*NO\.?|图号|图样代号|図番|Zeichnungs-?Nr\.?)$/i, '图纸编号'],
    [/^(?:CODE|零件编码|物料编码|物料号|料号|代号|P\/N|PART\s*NO\.?)$/i, '零件编码'],
    [/^(?:物料规格|产品型号|规格型号|型号|MODEL|SPEC\.?)$/i, '规格型号'],
    [/^(?:MATERIAL|材料|材质|Werkstoff|材質)$/i, '材料牌号'],
    [/^(?:表面处理|表面防护|FINISH|TREATMENT|表面処理)$/i, '表面处理'],
    [/^(?:热处理|HEAT\s*TREATMENT|熱処理)$/i, '热处理'],
    [/^(?:WEIGHT\.?\/?g?|重量|质量|Mass\.?\/?g?|Gewicht)$/i, '重量'],
    [/^(?:SCALE|比例|尺度|Maßstab)$/i, '图纸比例'],
    [/^(?:SIZE|图幅)$/i, '图幅'],
    [/^(?:SHEET|页次|页码|张数)$/i, '页次'],
    [/^(?:2D\s*Rev\.?|REVISION|REV\.?|版本|版次|改訂|Änderung)$/i, '二维图版本'],
    [/^3D\s*Rev\.?$/i, '三维模型版本'],
    [/^3D\s*Sta\.?$/i, '三维模型状态'],
    [/^2D\s*Sta\.?$/i, '二维图状态'],
    [/^(?:DRAWN|制图|设计|製図|Gezeichnet)$/i, '制图人'],
    [/^(?:CHECKED|审核|校对|検図|Geprüft)$/i, '审核栏'],
    [/^(?:MATERIALS?\s*ENG|工艺|标准化)$/i, '材料工程师'],
    [/^(?:APPROVED|批准|审定|承認)$/i, '批准栏'],
    [/^(?:DATE|日期|日付|Datum)$/i, '日期'],
    [/^(?:视图|投影|PROJECTION)$/i, '投影方式']
  ];
  const matchHeader = str => {
    const s = tidyText(str).replace(/^[:：.\s]+|[:：\s]+$/g, '');
    for (const [re, label] of HEADER_MAP) if (re.test(s)) return label;
    return null;
  };

  // Populate each cell with its PDF tokens and OCR lines (also match OCR lines overlapping horizontally with cell)
  const cellObjs = cells.map(box => {
    const pToks = tbToks.filter(t => t.cx >= box[0] - 1 && t.cx <= box[2] + 1 && t.cy >= box[1] - 1 && t.cy <= box[3] + 1);
    const oToks = ocrLines.filter(o => o.cy >= box[1] - 1 && o.cy <= box[3] + 1 && Math.min(o.vpBox[2], box[2]) - Math.max(o.vpBox[0], box[0]) > 8);
    return { box, pToks, oToks, headerLabel: null, handled: false };
  });

  // Pass 1: Identify header-only thin cells (e.g. SIZE, 3D Rev., 物料名称:) and propagate label to cell BELOW or to the RIGHT (GB/T & enterprise horizontal KV rows!)
  for (const cell of cellObjs) {
    if (cell.pToks.length <= 1 && (cell.box[3] - cell.box[1]) < 32) {
      const texts = [...cell.pToks.map(t => t.text), ...cell.oToks.map(o => o.text)];
      let hLab = null, rawHdrText = '';
      for (const tx of texts) {
        hLab = matchHeader(tx) ||
          (/\bSIZE\b/i.test(tx) ? '图幅' : null) ||
          (/3D\s*Rev/i.test(tx) ? '三维模型版本' : null) ||
          (/3D\s*Sta/i.test(tx) ? '三维模型状态' : null) ||
          (/2D\s*Rev/i.test(tx) ? '二维图版本' : null) ||
          (/2D\s*Sta/i.test(tx) ? '二维图状态' : null);
        if (hLab) { rawHdrText = tidyText(tx).replace(/[:：\s]+$/g, ''); break; }
      }
      if (hLab && !cell.pToks.some(t => !matchHeader(t.text))) {
        cell.headerLabel = hLab;
        cell.handled = true;
        // Prefer RIGHT neighbor when header ends with colon (e.g. "物料名称：" | "伺服电机") or is a pure horizontal KV row
        const rightCell = cellObjs.find(other => !other.handled && !other.oToks.length &&
          Math.abs(other.box[1] - cell.box[1]) < 6 && Math.abs(other.box[3] - cell.box[3]) < 6 &&
          Math.abs(other.box[0] - cell.box[2]) < 8 && other.pToks.length > 0 && !other.pToks.every(t => matchHeader(t.text)));
        const belowCell = cellObjs.find(other => !other.handled &&
          Math.abs(other.box[0] - cell.box[0]) < 10 && Math.abs(other.box[2] - cell.box[2]) < 14 &&
          Math.abs(other.box[1] - cell.box[3]) < 6);
        const hasColon = cell.pToks.some(t => /[:：]\s*$/.test(t.text));
        const rightText = rightCell ? rightCell.pToks.map(t => t.text).join(' ') : '';
        const rightSemOk = rightCell && (hLab !== '重量' || /\d/.test(rightText)) && (hLab !== '图纸比例' || /[:：]/.test(rightText));
        const target = (hasColon && rightSemOk) ? rightCell : (belowCell || (hasColon && rightSemOk ? rightCell : null));
        if (target && !target.inheritedLabel) {
          target.inheritedLabel = hLab;
          if (rawHdrText && rawHdrText !== hLab) target.inheritedRawLabel = rawHdrText;
        }
      }
    }
  }

  // Pass 2: Extract structured items from each cell
  let dateCounter = 0;
  const dateLabels = ['制图日期', '审核日期栏', '材料日期栏', '批准日期栏'];
  for (const cell of cellObjs) {
    if (cell.handled) continue;
    const pToks = [...cell.pToks].sort((a, b) => (Math.abs(a.cy - b.cy) > 5 ? a.cy - b.cy : a.cx - b.cx));
    const oToks = [...cell.oToks].sort((a, b) => (Math.abs(a.cy - b.cy) > 5 ? a.cy - b.cy : a.cx - b.cx));
    if (!pToks.length && !oToks.length) continue;

    const combinedOcr = oToks.map(o => o.text).join(' ');
    const combinedAll = [...pToks.map(t => t.text), ...oToks.map(o => o.text)].join(' ');

    // 1) Copyright block (split out leading "Production E" if inside same top box)
    if (/COPYRIGHT|property\s+of|must\s+not\s+be\s*copied/i.test(combinedAll)) {
      const prodIdx = pToks.findIndex(t => /^Production\b/i.test(t.text));
      let copyBox = cell.box;
      if (prodIdx >= 0) {
        const pt = pToks.splice(prodIdx, 1)[0];
        let prodTxt = pt.text, prodBox = pt.vpBox;
        // Merge split trailing single-letter suffix (e.g. "Production" + "E" on DW303101A)
        const sufIdx = pToks.findIndex(t => /^[A-Z]$/.test(t.text) && Math.abs(t.cy - pt.cy) <= 4 && t.vpBox[0] >= pt.vpBox[2] - 2 && t.vpBox[0] <= pt.vpBox[2] + 18);
        if (sufIdx >= 0) {
          const st = pToks.splice(sufIdx, 1)[0];
          prodTxt = `${prodTxt} ${st.text}`;
          prodBox = unionBox(prodBox, st.vpBox);
        }
        outItems.push(makeItem(prodTxt, prodBox, W, H, pageNo, 'PDF', outItems.length + 1, '基本信息', '生产标识'));
        copyBox = [cell.box[0], prodBox[3] + 2, cell.box[2], cell.box[3]];
      }
      const val = [...pToks, ...oToks].sort((a, b) => a.cy - b.cy).map(x => x.text).join(' ');
      outItems.push(makeItem(val, copyBox, W, H, pageNo, pToks.length ? 'PDF' : 'OCR', outItems.length + 1, '其他标注', '版权及使用声明'));
      continue;
    }
    // 2) CAD DRAWING NOT TO BE MODIFIED / DO NOT SCALE standalone cell
    if (/^(?:CAD\s*DRAWING\s*NOT\s*TO\s*BE[\sA-Z]*|DO\s*NOT\s*SCALE)$/i.test(tidyText(combinedAll))) {
      const txt = tidyText(pToks.length ? pToks.map(t => t.text).join(' ') : combinedOcr);
      const lbl = /DO\s*NOT\s*SCALE/i.test(txt) ? '量取说明' : 'CAD 图纸说明';
      const src = pToks.length ? 'PDF' : 'OCR';
      outItems.push(makeItem(txt, cell.box, W, H, pageNo, src, outItems.length + 1, '其他标注', lbl));
      continue;
    }
    // 3) Projection & standard cell (3RD ANGLE PROJECTION / DRAWN TO AS 1100)
    // Preserve any non-standard PDF tokens merged into the same cell (e.g. PART NAME / WEIGHT / SIZE / MATERIAL when a divider has a small gap)
    if (/ANGLE\s*PROJECTION|DRAWN\s*TO/i.test(combinedAll)) {
      const projSrc = oToks.length
        ? oToks.map(o => ({ text: o.text, vpBox: o.vpBox, src: 'OCR' }))
        : (/AS\s*1100/i.test(combinedAll) ? pToks.map(t => ({ text: t.text, vpBox: t.vpBox, src: 'PDF' })) : []);
      for (const o of projSrc) {
        if (/3RD\s*ANGLE\s*PROJECTION|FIRST\s*ANGLE\s*PROJECTION/i.test(o.text)) {
          outItems.push(makeItem(tidyText(o.text), o.vpBox, W, H, pageNo, o.src, outItems.length + 1, '基本信息', '投影方式'));
        } else if (/DRAWN\s*TO\s*(.+)/i.test(o.text)) {
          const m = o.text.match(/DRAWN\s*TO\s*(.+)/i);
          outItems.push(makeItem(m[1].trim(), o.vpBox, W, H, pageNo, o.src, outItems.length + 1, '基本信息', '制图标准'));
        }
      }
      const remAfterStd = pToks.filter(t => !/ANGLE\s*PROJECTION|DRAWN\s*TO|^AS\s*1100$/i.test(t.text));
      if (!remAfterStd.length) continue;
      pToks.length = 0;
      pToks.push(...remAfterStd);
      oToks.length = 0;
    }

    // 3.5) Split merged Company + Revision sub-columns if a vertical divider had a gap
    const compTok = pToks.find(t => /CO\.,?\s*LTD|公司|厂/i.test(t.text));
    if (compTok) {
      const splitX = compTok.vpBox[2] + 12;
      const rightP = pToks.filter(t => t.cx > splitX);
      const rightO = oToks.filter(o => o.vpBox[2] > splitX);
      outItems.push(makeItem(compTok.text, compTok.vpBox, W, H, pageNo, 'PDF', outItems.length + 1, '基本信息', '公司名称'));
      for (const txObj of [...pToks.filter(t => t !== compTok && t.cx <= splitX), ...oToks]) {
        if (/Add\s*[:：]?\s*(.+)/i.test(txObj.text)) {
          const addr = txObj.text.replace(/^.*Add\s*[:：]?\s*/i, '').trim();
          outItems.push(makeItem(addr, txObj.vpBox, W, H, pageNo, pToks.includes(txObj) ? 'PDF' : 'OCR', outItems.length + 1, '基本信息', '公司地址'));
        }
      }
      // Check right-side version numbers (e.g. 3D Rev. 1.0 / 2D Rev. 2.0)
      const revNums = rightP.filter(t => /^\d+(?:\.\d+)?$/.test(t.text)).sort((a, b) => a.cy - b.cy);
      const has3D = rightO.some(o => /3D\s*Rev/i.test(o.text)) || rightP.some(t => /3D\s*Rev/i.test(t.text));
      const has2D = rightP.some(t => /2D\s*Rev/i.test(t.text)) || rightO.some(o => /2D\s*Rev/i.test(o.text));
      if (revNums.length === 2 && (has3D || has2D)) {
        outItems.push(makeItem(revNums[0].text, revNums[0].vpBox, W, H, pageNo, 'PDF', outItems.length + 1, '基本信息', '三维模型版本'));
        outItems.push(makeItem(revNums[1].text, revNums[1].vpBox, W, H, pageNo, 'PDF', outItems.length + 1, '基本信息', '二维图版本'));
      } else if (revNums.length === 1) {
        outItems.push(makeItem(revNums[0].text, revNums[0].vpBox, W, H, pageNo, 'PDF', outItems.length + 1, '基本信息', has2D ? '二维图版本' : '版本'));
      }
      continue;
    }

    // 3.8) Split horizontally merged multi-header Title Block cells (e.g. PART NAME + MATERIAL or CHECKED + MATERIALS ENG)
    const hdrToksInCell = pToks.filter(pt => matchHeader(pt.text)).sort((a, b) => a.vpBox[0] - b.vpBox[0]);
    if (hdrToksInCell.length >= 2 && hdrToksInCell[hdrToksInCell.length - 1].vpBox[0] - hdrToksInCell[0].vpBox[0] >= 18) {
      const subRanges = hdrToksInCell.map((ht, idx) => ({
        hdr: ht,
        hLabel: matchHeader(ht.text),
        x0: idx === 0 ? cell.box[0] - 2 : hdrToksInCell[idx].vpBox[0] - 3,
        x1: idx + 1 < hdrToksInCell.length ? hdrToksInCell[idx + 1].vpBox[0] - 3 : cell.box[2] + 2
      }));
      for (const sr of subRanges) {
        let subLabel = sr.hLabel;
        if (subLabel === '日期') {
          const aboveCell = cellObjs.find(other => Math.abs(other.box[3] - cell.box[1]) < 6 && other.box[0] < sr.x1 && other.box[2] > sr.x0);
          const aboveRole = aboveCell?.subRoles?.find(r => Math.abs(r.x0 - sr.x0) < 18)?.role || aboveCell?.resolvedRole;
          if (aboveRole === '制图人') subLabel = '制图日期';
          else if (aboveRole === '审核栏') subLabel = '审核日期栏';
          else if (aboveRole === '材料工程师') subLabel = '材料日期栏';
          else if (aboveRole === '批准栏') subLabel = '批准日期栏';
          else subLabel = dateLabels[Math.min(dateCounter++, dateLabels.length - 1)];
        }
        cell.subRoles ??= [];
        cell.subRoles.push({ x0: sr.x0, role: subLabel });
        const subVals = pToks.filter(pt => pt !== sr.hdr && !hdrToksInCell.includes(pt) && pt.cx >= sr.x0 && pt.cx <= sr.x1);
        if (!subVals.length) continue;
        const subRawJoined = subVals.map(t => t.text).join(' ').trim();
        if (/^#SH#$/i.test(subRawJoined)) subLabel = '审核栏';
        else if (/^#PZ#$/i.test(subRawJoined)) subLabel = '批准栏';
        else if (/^#SHRQ#$/i.test(subRawJoined)) subLabel = '审核日期栏';
        else if (/^#PZRQ#$/i.test(subRawJoined)) subLabel = '批准日期栏';
        if (subLabel === '材料牌号' && subVals.length >= 2 && /^t\s*=/i.test(subVals[subVals.length - 1].text)) {
          const thickTok = subVals.pop();
          outItems.push(makeItem(subVals.map(t => t.text).join(' '), subVals[0].vpBox, W, H, pageNo, 'PDF', outItems.length + 1, '基本信息', '材料牌号'));
          outItems.push(makeItem(thickTok.text, thickTok.vpBox, W, H, pageNo, 'PDF', outItems.length + 1, '基本信息', '材料厚度'));
        } else {
          const vBox = subVals.map(t => t.vpBox).reduce(unionBox);
          outItems.push(makeItem(subVals.map(t => t.text).join(' '), vBox, W, H, pageNo, 'PDF', outItems.length + 1, '基本信息', subLabel));
        }
      }
      continue;
    }

    // 4) Standard Header + Value cell
    let label = cell.inheritedLabel || null;
    const valPdf = [];
    for (const pt of pToks) {
      const h = matchHeader(pt.text);
      if (h && !label && pToks.length > 1) label = h;
      else valPdf.push(pt);
    }
    if (!label) {
      for (const ot of oToks) {
        const h = matchHeader(ot.text) ||
          (/APPROVED/i.test(ot.text) && ot.vpBox[2] > cell.box[0] + (cell.box[2] - cell.box[0]) * 0.4 ? '批准栏' : null) ||
          (/WEIGHT|EIGH|\/g\b/i.test(ot.text) ? '重量' : null);
        if (h) { label = h; break; }
      }
    }

    if (label === '日期') {
      const aboveCell = cellObjs.find(other => Math.abs(other.box[0] - cell.box[0]) < 10 && Math.abs(other.box[3] - cell.box[1]) < 6);
      if (aboveCell?.resolvedRole === '制图人') label = '制图日期';
      else if (aboveCell?.resolvedRole === '审核栏') label = '审核日期栏';
      else if (aboveCell?.resolvedRole === '材料工程师') label = '材料日期栏';
      else if (aboveCell?.resolvedRole === '批准栏') label = '批准日期栏';
      else label = dateLabels[Math.min(dateCounter++, dateLabels.length - 1)];
    }
    cell.resolvedRole = label;

    if (label) {
      if (!valPdf.length) continue;
      // Split out embedded "DO NOT SCALE" inside SCALE cell
      if (label === '图纸比例' && valPdf.length >= 2) {
        const dnsIdx = valPdf.findIndex(t => /^DO\s*NOT\s*SCALE$/i.test(t.text));
        if (dnsIdx >= 0) {
          const dnsTok = valPdf.splice(dnsIdx, 1)[0];
          outItems.push(makeItem('DO NOT SCALE', dnsTok.vpBox, W, H, pageNo, 'PDF', outItems.length + 1, '其他标注', '量取说明'));
        }
      }
      if (!valPdf.length) continue;
      // Guard: numeric weight value (e.g. "0.2", "0.6", "78g") inside WEIGHT/g cell whose adjacent PART NAME OCR leaked over
      const rawValJoined = valPdf.map(t => t.text).join(' ').trim();
      if (/^#SH#$/i.test(rawValJoined)) label = '审核栏';
      else if (/^#PZ#$/i.test(rawValJoined)) label = '批准栏';
      else if (/^#SHRQ#$/i.test(rawValJoined)) label = '审核日期栏';
      else if (/^#PZRQ#$/i.test(rawValJoined)) label = '批准日期栏';
      if (label === '零件名称' && /^\d+(?:\.\d+)?\s*g?$/i.test(rawValJoined)) {
        label = '重量';
      }
      if (label === '材料牌号' && valPdf.length >= 2 && /^t\s*=/i.test(valPdf[valPdf.length - 1].text)) {
        const thickTok = valPdf.pop();
        const matVal = valPdf.map(t => t.text).join(' ');
        outItems.push(makeItem(matVal, valPdf[0].vpBox, W, H, pageNo, 'PDF', outItems.length + 1, '基本信息', '材料牌号'));
        outItems.push(makeItem(thickTok.text, thickTok.vpBox, W, H, pageNo, 'PDF', outItems.length + 1, '基本信息', '材料厚度'));
      } else {
        let vStr = rawValJoined;
        if (label === '重量') vStr = vStr.replace(/^(\d+(?:\.\d+)?)\s*g?$/i, '$1 g');
        if (label === '图纸比例') vStr = vStr.replace(/：/g, ':').replace(/\s*:\s*/g, ':');
        if (label === '图幅') vStr = vStr.replace(/^A\s*([0-4])$/i, 'A$1');
        const finalLabel = (label === '二维图版本' && !/2D/i.test(combinedAll) && !cell.inheritedLabel) ? '版本' : label;
        const vBox = valPdf.map(t => t.vpBox).reduce(unionBox);
        const it = makeItem(vStr, vBox, W, H, pageNo, 'PDF', outItems.length + 1, '基本信息', finalLabel);
        if (cell.inheritedRawLabel) {
          it.rawLabel = cell.inheritedRawLabel;
          it.mappedBy = 'dict';
        }
        outItems.push(it);
      }
      continue;
    }

    // 5) Fallback classification for Title Block PDF tokens whose stroked headers missed OCR
    const tbW = Math.max(1, tbX1 - tbX0), tbH = Math.max(1, tbY1 - tbY0);
    for (const pt of pToks) {
      const tx = tidyText(pt.text);
      const relX = (pt.cx - tbX0) / tbW;
      const relY = (pt.cy - tbY0) / tbH;
      if (/CO\.,?\s*LTD|公司|厂/i.test(tx)) {
        outItems.push(makeItem(tx, pt.vpBox, W, H, pageNo, 'PDF', outItems.length + 1, '基本信息', '公司名称'));
      } else if (/^Add\s*[:：]?\s*(.+)/i.test(tx)) {
        const addr = tx.replace(/^Add\s*[:：]?\s*/i, '').trim();
        outItems.push(makeItem(addr, pt.vpBox, W, H, pageNo, 'PDF', outItems.length + 1, '基本信息', '公司地址'));
      } else if (/^\d+\s*[:：]\s*\d+(?:\(\d+[:：]\d+\))?$/.test(tx)) {
        outItems.push(makeItem(tx.replace(/：/g, ':').replace(/\s*:\s*/g, ':'), pt.vpBox, W, H, pageNo, 'PDF', outItems.length + 1, '基本信息', '图纸比例'));
      } else if (/^A\s*[0-4]$/i.test(tx)) {
        outItems.push(makeItem(tx.replace(/\s+/g, '').toUpperCase(), pt.vpBox, W, H, pageNo, 'PDF', outItems.length + 1, '基本信息', '图幅'));
      } else if (/^\d+(?:\.\d+)?\s*g$/i.test(tx)) {
        outItems.push(makeItem(tx.replace(/^(\d+(?:\.\d+)?)\s*g$/i, '$1 g'), pt.vpBox, W, H, pageNo, 'PDF', outItems.length + 1, '基本信息', '重量'));
      } else if (/^#SH#$/i.test(tx)) {
        outItems.push(makeItem(tx, pt.vpBox, W, H, pageNo, 'PDF', outItems.length + 1, '基本信息', '审核栏'));
      } else if (/^#PZ#$/i.test(tx)) {
        outItems.push(makeItem(tx, pt.vpBox, W, H, pageNo, 'PDF', outItems.length + 1, '基本信息', '批准栏'));
      } else if (/^#SHRQ#$/i.test(tx)) {
        outItems.push(makeItem(tx, pt.vpBox, W, H, pageNo, 'PDF', outItems.length + 1, '基本信息', '审核日期栏'));
      } else if (/^#PZRQ#$/i.test(tx)) {
        outItems.push(makeItem(tx, pt.vpBox, W, H, pageNo, 'PDF', outItems.length + 1, '基本信息', '批准日期栏'));
      } else if (/^\d{4}[./-]\d{1,2}[./-]\d{1,2}$/.test(tx) && relY < 0.65) {
        const dLab = relX < 0.35 ? '制图日期' : (relX < 0.72 ? '审核日期栏' : '批准日期栏');
        outItems.push(makeItem(tx, pt.vpBox, W, H, pageNo, 'PDF', outItems.length + 1, '基本信息', dLab));
      } else if (/^[\u4e00-\u9fff]{2,4}$/.test(tx) && relY < 0.56 && pt.cy >= 0.65 * H &&
        !/(?:参照|左上|上角|下表|明细|注塑|衬套|铝合|塑料|零件|材料|成型|表$)/.test(tx)) {
        const pLab = relX < 0.35 ? '制图人' : (relX < 0.72 ? '审核栏' : '批准栏');
        outItems.push(makeItem(tx, pt.vpBox, W, H, pageNo, 'PDF', outItems.length + 1, '基本信息', pLab));
      } else if (/^(?:见左上表|参照左上角表|见明细表)$/.test(tx)) {
        const refLab = relX < 0.45 ? '零件名称' : (relY < 0.72 ? '材料牌号' : '零件编码');
        outItems.push(makeItem(tx, pt.vpBox, W, H, pageNo, 'PDF', outItems.length + 1, '基本信息', refLab));
      } else if (/^[A-Z]{0,3}\d{5,}[A-Z]{0,2}(?:-\d+[A-Z]?)?$/.test(tx) && relX > 0.45 && relY > 0.55) {
        outItems.push(makeItem(tx, pt.vpBox, W, H, pageNo, 'PDF', outItems.length + 1, '基本信息', '零件编码'));
      } else if (relY >= 0.50 && relY <= 0.74 && relX < 0.42 && /[\u4e00-\u9fff]/.test(tx)) {
        outItems.push(makeItem(tx, pt.vpBox, W, H, pageNo, 'PDF', outItems.length + 1, '基本信息', '零件名称'));
      } else if (relY >= 0.50 && relY <= 0.74 && relX >= 0.32 && relX <= 0.68 && /^\d+(?:\.\d+)?$/.test(tx)) {
        outItems.push(makeItem(`${tx} g`, pt.vpBox, W, H, pageNo, 'PDF', outItems.length + 1, '基本信息', '重量'));
      } else if (relX > 0.65 && relY > 0.72 && /^\d+\.\d+$/.test(tx)) {
        const rLab = (tbY1 - pt.cy) > 18 ? '三维模型版本' : '二维图版本';
        outItems.push(makeItem(tx, pt.vpBox, W, H, pageNo, 'PDF', outItems.length + 1, '基本信息', rLab));
      } else if (relX > 0.82 && relY > 0.72 && /^\d{1,2}$/.test(tx)) {
        const sLab = (tbY1 - pt.cy) > 18 ? '三维模型状态' : '二维图状态';
        outItems.push(makeItem(tx, pt.vpBox, W, H, pageNo, 'PDF', outItems.length + 1, '基本信息', sLab));
      } else {
        outItems.push(makeItem(pt.text, pt.vpBox, W, H, pageNo, 'PDF', outItems.length + 1));
      }
    }
    for (const ot of oToks) {
      if (/^Add\s*[:：]?\s*(.+)/i.test(ot.text)) {
        const addr = ot.text.replace(/^Add\s*[:：]?\s*/i, '').trim();
        outItems.push(makeItem(addr, ot.vpBox, W, H, pageNo, 'OCR', outItems.length + 1, '基本信息', '公司地址'));
      }
    }
  }

  for (const t of tbToks) t.used = true;
  markStrokesInBox(vec.strokes, [tbX0 - 2, tbY0 - 2, tbX1 + 2, tbY1 + 2]);
  return normBox(tbX0, tbY0, tbX1, tbY1, W, H);
}

function decodeGDTSymbol(compBox, vec) {
  const [x0, y0, x1, y1] = compBox;
  const compMin = Math.min(x1 - x0, y1 - y0);
  const pad = Math.min(1.5, Math.max(0.4, compMin * 0.08));
  const minSeg = Math.max(2.6, compMin * 0.38);
  const inBox = b => b.x0 >= x0 + pad && b.x1 <= x1 - pad && b.y0 >= y0 + pad && b.y1 <= y1 - pad;
  const innerCircles = vec.circles.filter(inBox);
  const innerH = vec.hLines.filter(h => h.y > y0 + pad && h.y < y1 - pad && h.x0 >= x0 + pad && h.x1 <= x1 - pad && (h.x1 - h.x0) >= minSeg);
  const innerV = vec.vLines.filter(v => v.x > x0 + pad && v.x < x1 - pad && v.y0 >= y0 + pad && v.y1 <= y1 - pad && (v.y1 - v.y0) >= minSeg);
  const innerSlants = vec.slants.filter(inBox);
  const innerPara = vec.parallelograms.filter(inBox);
  const longSlants = innerSlants.filter(s => Math.hypot(s.w, s.h) >= minSeg);

  if (innerCircles.length >= 2) return ['◎', '同轴度'];
  if (innerCircles.length === 1 && innerH.length >= 1 && innerV.length >= 1) return ['⌖', '位置度'];
  if (innerCircles.length === 1 && longSlants.length >= 2) return ['⌭', '圆柱度'];
  if (innerCircles.length === 1) return ['○', '圆度'];
  if (innerPara.length >= 1) return ['▱', '平面度'];
  if (innerH.length >= 3) return ['≡', '对称度'];
  if (longSlants.length >= 2 && innerH.length >= 1) return ['⇗', '全跳动'];
  if (longSlants.length >= 2 && innerH.length === 0) return ['∥', '平行度'];
  if (innerH.length >= 1 && innerV.length >= 1) return ['⊥', '垂直度'];
  if (longSlants.length === 1 && innerH.length >= 1 && innerV.length === 0) return ['∠', '倾斜度'];
  if (longSlants.length === 1 && innerV.length === 0) return ['↗', '圆跳动'];
  return null;
}

async function parseGDTFrames(tokens, vec, canvas, W, H, pageNo, ocrDigitsRunner) {
  // Candidate compartment rects (supports full-scale A4 14~25pt AND A2-to-A4 scaled 6~14pt frames)
  const cands = vec.rects.filter(r =>
    (r.h >= 6.0 && r.h <= 26 && r.w >= 4.8 && r.w <= 95) ||
    (r.w >= 6.0 && r.w <= 26 && r.h >= 4.8 && r.h <= 95)
  );
  const usedRect = new Set();
  const gdtItems = [];

  // 1) Horizontal chains: same y0, y1 (±1.5pt), abutting x1 ≈ next.x0
  const hCands = cands.filter(r => r.h >= 6.0 && r.h <= 26).sort((a, b) => (Math.abs(a.y0 - b.y0) > 2 ? a.y0 - b.y0 : a.x0 - b.x0));
  for (const start of hCands) {
    if (usedRect.has(start)) continue;
    const chain = [start];
    let cur = start;
    while (true) {
      const nxt = hCands.find(r => !usedRect.has(r) && !chain.includes(r) && Math.abs(r.y0 - cur.y0) <= 1.5 && Math.abs(r.y1 - cur.y1) <= 1.5 && Math.abs(r.x0 - cur.x1) <= 2.0);
      if (!nxt) break;
      chain.push(nxt); cur = nxt;
    }
    if (chain.length < 2) continue;
    const c0 = chain[0];
    const hasTok0 = tokens.some(t => !t.used && t.cx >= c0.x0 && t.cx <= c0.x1 && t.cy >= c0.y0 && t.cy <= c0.y1);
    const decoded = !hasTok0 ? decodeGDTSymbol([c0.x0, c0.y0, c0.x1, c0.y1], vec) : null;
    if (!decoded) continue;

    chain.forEach(r => usedRect.add(r));
    const [sym, kind] = decoded;
    const c1 = chain[1];
    const tolToks = tokens.filter(t => !t.used && t.cx >= c1.x0 && t.cx <= c1.x1 && t.cy >= c1.y0 && t.cy <= c1.y1)
      .sort((a, b) => a.cx - b.cx);
    tolToks.forEach(t => { t.used = true; });

    // Check for Ⓜ circle at right of c1 and ⌀ circle/stroke cluster at left of c1
    const mCircle = vec.circles.find(c => c.x0 >= c1.x0 + c1.w * 0.45 && c.x1 <= c1.x1 && c.y0 >= c1.y0 && c.y1 <= c1.y1 && c.w >= Math.max(5.0, c1.h * 0.55));
    let tolStr = tolToks.map(t => t.text).join('');
    let hasDia = false;
    if (tolStr && !/[ØΦφ⌀]/.test(tolStr) && tolToks.length) {
      const leftBound = Math.min(...tolToks.map(t => t.vpBox[0]));
      const leadDia = vec.circles.some(c => c.x0 >= c1.x0 + 0.4 && c.x1 <= leftBound + 1.5 && c.y0 >= c1.y0 + 0.4 && c.y1 <= c1.y1 - 0.4) ||
        vec.strokes.filter(s => !s.used && s.x0 >= c1.x0 + 0.4 && s.x1 <= leftBound + 0.5 && s.y0 >= c1.y0 + 0.4 && s.y1 <= c1.y1 - 0.4).length >= 2;
      if (leadDia) tolStr = '⌀' + tolStr;
    }
    if (!tolStr && ocrDigitsRunner) {
      const inset = Math.min(1.8, Math.max(0.6, c1.h * 0.1));
      const st1 = vec.strokes.filter(s => !s.used && s.x0 >= c1.x0 + inset && s.x1 <= (mCircle ? mCircle.x0 - 0.8 : c1.x1 - inset) && s.y0 >= c1.y0 + inset && s.y1 <= c1.y1 - inset);
      if (st1.length) {
        const minSx = Math.min(...st1.map(s => s.x0));
        const maxSx = Math.max(...st1.map(s => s.x1));
        const totalH = Math.max(...st1.map(s => s.y1)) - Math.min(...st1.map(s => s.y0));
        const diaMinGap = c1.h < 11 ? 0.9 : 2.2;
        const diaMinW = c1.h < 11 ? 1.8 : 3.5;
        const diaMaxW = c1.h < 11 ? 5.2 : 8.5;
        const sortedX = [...st1].sort((a, b) => a.x0 - b.x0);
        let splitX = minSx;
        // Check explicit vector circle near left edge of c1 (e.g. ⌀0.05 / ⌀0.1 / ⌀0.4 on A2-scaled PDFs)
        const leftDiaCircle = vec.circles.find(c => c.x0 >= c1.x0 + 0.4 && c.x1 <= c1.x0 + c1.w * 0.45 && c.y0 >= c1.y0 + 0.4 && c.y1 <= c1.y1 - 0.4);
        if (leftDiaCircle) {
          hasDia = true;
          splitX = leftDiaCircle.x1 + 0.3;
        } else {
          for (let k = 1; k < sortedX.length; k++) {
            const leftPart = sortedX.slice(0, k);
            const prevMax = Math.max(...leftPart.map(s => s.x1));
            const leftH = Math.max(...leftPart.map(s => s.y1)) - Math.min(...leftPart.map(s => s.y0));
            if (sortedX[k].x0 - prevMax >= diaMinGap && prevMax - minSx >= diaMinW && prevMax - minSx <= diaMaxW && leftH < totalH * 0.88) {
              hasDia = true; splitX = sortedX[k].x0 - 0.5; break;
            }
          }
        }
        const dig = await ocrDigitsRunner([splitX, c1.y0 + inset, maxSx + 0.8, c1.y1 - inset], 0);
        tolStr = (hasDia ? '⌀' : '') + dig;
      }
    }
    if (mCircle) tolStr += ' Ⓜ';

    const datums = [];
    for (let k = 2; k < chain.length; k++) {
      const ck = chain[k];
      const dToks = tokens.filter(t => !t.used && t.cx >= ck.x0 && t.cx <= ck.x1 && t.cy >= ck.y0 && t.cy <= ck.y1)
        .sort((a, b) => a.cx - b.cx);
      if (dToks.length) {
        dToks.forEach(t => { t.used = true; });
        datums.push(dToks.map(t => t.text).join('').replace(/\s+/g, ''));
      }
    }
    const frameBox = [chain[0].x0, chain[0].y0, chain[chain.length - 1].x1, chain[chain.length - 1].y1];
    markStrokesInBox(vec.strokes, frameBox);
    const val = [sym + ' ' + tolStr, datums.length ? datums.join(' | ') : ''].filter(Boolean).join(' | ');
    if (tolStr) gdtItems.push({ kind, val, vpBox: frameBox });
  }

  // 2) Vertical chains (bottom-to-top reading direction -90deg): same x0, x1 (±1.5pt), abutting y0 ≈ next.y1
  const vCands = cands.filter(r => !usedRect.has(r) && r.w >= 6.0 && r.w <= 26).sort((a, b) => (Math.abs(a.x0 - b.x0) > 2 ? a.x0 - b.x0 : b.y1 - a.y1));
  for (const start of vCands) {
    if (usedRect.has(start)) continue;
    const chain = [start]; // start is bottom-most compartment
    let cur = start;
    while (true) {
      const nxt = vCands.find(r => !usedRect.has(r) && !chain.includes(r) && Math.abs(r.x0 - cur.x0) <= 1.8 && Math.abs(r.x1 - cur.x1) <= 1.8 && Math.abs(r.y1 - cur.y0) <= 2.0);
      if (!nxt) break;
      chain.push(nxt); cur = nxt;
    }
    if (chain.length < 2) continue;
    const c0 = chain[0];
    const hasTok0 = tokens.some(t => !t.used && t.cx >= c0.x0 && t.cx <= c0.x1 && t.cy >= c0.y0 && t.cy <= c0.y1);
    const decoded = !hasTok0 ? decodeGDTSymbol([c0.x0, c0.y0, c0.x1, c0.y1], vec) : null;
    if (!decoded) continue;

    chain.forEach(r => usedRect.add(r));
    const [sym, kind] = decoded;
    const c1 = chain[1];
    const tolToks = tokens.filter(t => !t.used && t.cx >= c1.x0 && t.cx <= c1.x1 && t.cy >= c1.y0 && t.cy <= c1.y1);
    tolToks.forEach(t => { t.used = true; });
    const mCircle = vec.circles.find(c => c.y1 <= c1.y0 + c1.h * 0.55 && c.y0 >= c1.y0 && c.x0 >= c1.x0 && c.x1 <= c1.x1 && c.w >= 10);
    let tolStr = tolToks.map(t => t.text).join('');
    let hasDia = false;
    if (tolStr && !/[ØΦφ⌀]/.test(tolStr) && tolToks.length) {
      const leftBound = Math.min(...tolToks.map(t => t.vpBox[0]));
      const leadDia = vec.circles.some(c => c.x0 >= c1.x0 + 1 && c.x1 <= leftBound + 1.5 && c.y0 >= c1.y0 + 1 && c.y1 <= c1.y1 - 1) ||
        vec.strokes.filter(s => !s.used && s.x0 >= c1.x0 + 1 && s.x1 <= leftBound + 0.5 && s.y0 >= c1.y0 + 1 && s.y1 <= c1.y1 - 1).length >= 2;
      if (leadDia) tolStr = '⌀' + tolStr;
    }
    if (!tolStr && ocrDigitsRunner) {
      const st1 = vec.strokes.filter(s => !s.used && s.x0 >= c1.x0 + 2 && s.x1 <= c1.x1 - 2 && s.y0 >= (mCircle ? mCircle.y1 + 1 : c1.y0 + 2) && s.y1 <= c1.y1 - 2);
      if (st1.length) {
        const maxSy = Math.max(...st1.map(s => s.y1));
        const totalW = Math.max(...st1.map(s => s.x1)) - Math.min(...st1.map(s => s.x0));
        const sortedY = [...st1].sort((a, b) => b.y1 - a.y1);
        let splitY = maxSy;
        for (let k = 1; k < sortedY.length; k++) {
          const botPart = sortedY.slice(0, k);
          const prevMin = Math.min(...botPart.map(s => s.y0));
          const botW = Math.max(...botPart.map(s => s.x1)) - Math.min(...botPart.map(s => s.x0));
          if (prevMin - sortedY[k].y1 >= 2.2 && maxSy - prevMin >= 3.5 && maxSy - prevMin <= 8.5 && botW < totalW * 0.82) {
            hasDia = true; splitY = sortedY[k].y1 + 1; break;
          }
        }
        const minSy = Math.min(...st1.map(s => s.y0));
        const dig = await ocrDigitsRunner([c1.x0 + 2, minSy - 1, c1.x1 - 2, splitY], 1);
        tolStr = (hasDia ? '⌀' : '') + dig;
      }
    }
    if (mCircle) tolStr += ' Ⓜ';

    const datums = [];
    for (let k = 2; k < chain.length; k++) {
      const ck = chain[k];
      const dToks = tokens.filter(t => !t.used && t.cx >= ck.x0 && t.cx <= ck.x1 && t.cy >= ck.y0 && t.cy <= ck.y1);
      dToks.forEach(t => { t.used = true; datums.push(t.text); });
    }
    const frameBox = [c0.x0, chain[chain.length - 1].y0, c0.x1, c0.y1];
    markStrokesInBox(vec.strokes, frameBox);
    const val = [sym + ' ' + tolStr, datums.length ? datums.join(' | ') : ''].filter(Boolean).join(' | ');
    gdtItems.push({ kind, val, vpBox: frameBox });
  }

  return gdtItems;
}

async function parseMainDrawing(tokens, vec, canvas, W, H, pageNo, ocrDigitsRunner, gdtRaw, outItems) {
  // Separate standalone balloon tokens 【1】..【99】 for final pairing
  const balloonRe = /^[【\[]\s*(\d{1,3})\s*[】\]]$/;
  const balloons = [];
  for (const t of tokens) {
    if (t.used) continue;
    const m = t.text.match(balloonRe);
    if (m) { t.used = true; balloons.push({ num: +m[1], tok: t }); }
  }

  // Emit GD&T items first so balloons can pair to them
  const pairTargets = [];
  for (const g of gdtRaw) {
    const it = makeItem(g.val, g.vpBox, W, H, pageNo, 'PDF', outItems.length + 1, '尺寸与公差', g.kind);
    outItems.push(it);
    pairTargets.push(it);
  }

  // 1) Handle combined "<num> L<d>-<A>" tokens (e.g. "3 L4-A") and paired "<num>" + "L<d>-<A>" tokens
  for (const t of tokens) {
    if (t.used) continue;
    const m = t.text.match(/^(\d+(?:\.\d+)?)\s+(L\d-[A-Z])$/);
    if (m) {
      t.used = true;
      const it = makeItem(m[1], t.vpBox, W, H, pageNo, 'PDF', outItems.length + 1, '尺寸与公差', m[2] + ' 测量高度');
      outItems.push(it);
    }
  }
  for (const zTok of tokens) {
    if (zTok.used || !/^L\d-[A-Z]$/.test(zTok.text)) continue;
    const numTok = tokens.find(t => !t.used && /^\d+(?:\.\d+)?$/.test(t.text) && Math.abs(t.cy - zTok.cy) <= 6 && zTok.vpBox[0] - t.vpBox[2] >= -2 && zTok.vpBox[0] - t.vpBox[2] <= 35);
    if (numTok) {
      zTok.used = true; numTok.used = true;
      const uBox = unionBox(numTok.vpBox, zTok.vpBox);
      markStrokesInBox(vec.strokes, uBox);
      outItems.push(makeItem(numTok.text, uBox, W, H, pageNo, 'PDF', outItems.length + 1, '尺寸与公差', zTok.text + ' 测量高度'));
    }
  }

  // 2) Handle View Scale pairs: "A" / "B" / "A-A" stacked right above "5:1" / "4:1" / "2:1"
  for (const sTok of tokens) {
    if (sTok.used || !/^\d+:\d+$/.test(sTok.text)) continue;
    const head = tokens.find(t => !t.used && /^(?:[A-Z]|[A-Z]-[A-Z])$/.test(t.text) && Math.abs(t.cx - sTok.cx) <= 18 && sTok.cy > t.cy && sTok.cy - t.cy <= 36);
    if (head) {
      sTok.used = true; head.used = true;
      const uBox = unionBox(head.vpBox, sTok.vpBox);
      const lbl = head.text.includes('-') ? `剖面视图 ${head.text}` : `局部放大 ${head.text}`;
      outItems.push(makeItem('比例 ' + sTok.text, uBox, W, H, pageNo, 'PDF', outItems.length + 1, '其他标注', lbl));
    }
  }

  // 3) Handle standalone single uppercase letters: keep ONLY boxed Datum Symbols [A], [B], [C], [D] (or parametric ref "(J)", "(K)")
  for (const t of tokens) {
    if (t.used || !/^[A-Z]$/.test(t.text)) continue;
    let b = null;
    const boxRect = vec.rects.find(r => r.w >= 6 && r.w <= 28 && r.h >= 6 && r.h <= 28 && t.cx >= r.x0 - 0.5 && t.cx <= r.x1 + 0.5 && t.cy >= r.y0 - 0.5 && t.cy <= r.y1 + 0.5);
    if (boxRect) {
      b = [boxRect.x0, boxRect.y0, boxRect.x1, boxRect.y1];
    } else {
      // AutoCAD often draws Datum box [A]/[B] as separate 6~24pt walls where one edge may extend onto its leader line
      const topH = vec.hLines.find(h => (h.x1 - h.x0) <= 85 && h.x0 <= t.cx - 1.2 && h.x1 >= t.cx + 1.2 && h.y <= t.cy - 1.2 && h.y >= t.cy - 14);
      const botH = vec.hLines.find(h => (h.x1 - h.x0) <= 85 && h.x0 <= t.cx - 1.2 && h.x1 >= t.cx + 1.2 && h.y >= t.cy + 1.2 && h.y <= t.cy + 14);
      const leftV = vec.vLines.find(v => (v.y1 - v.y0) <= 85 && v.y0 <= t.cy - 1.2 && v.y1 >= t.cy + 1.2 && v.x <= t.cx - 1.2 && v.x >= t.cx - 14);
      const rightV = vec.vLines.find(v => (v.y1 - v.y0) <= 85 && v.y0 <= t.cy - 1.2 && v.y1 >= t.cy + 1.2 && v.x >= t.cx + 1.2 && v.x <= t.cx + 14);
      const shortWalls = [topH && (topH.x1 - topH.x0) <= 28, botH && (botH.x1 - botH.x0) <= 28, leftV && (leftV.y1 - leftV.y0) <= 28, rightV && (rightV.y1 - rightV.y0) <= 28].filter(Boolean).length;
      if (topH && botH && (leftV || rightV) && shortWalls >= 2) {
        const halfW = rightV && leftV ? null : 4.2;
        const x0 = leftV ? leftV.x : (rightV ? rightV.x - (botH.y - topH.y) : t.cx - halfW);
        const x1 = rightV ? rightV.x : (leftV ? leftV.x + (botH.y - topH.y) : t.cx + halfW);
        if (x1 - x0 >= 5.0 && x1 - x0 <= 28 && botH.y - topH.y >= 5.0 && botH.y - topH.y <= 28) {
          b = [x0, topH.y, x1, botH.y];
        }
      }
    }
    t.used = true;
    if (b) {
      markStrokesInBox(vec.strokes, b);
      outItems.push(makeItem(t.text, b, W, H, pageNo, 'PDF', outItems.length + 1, '其他标注', '基准 ' + t.text));
    }
  }

  // 4) Pre-merge "(" + "<num>)" with optional vector ⌀ inside (e.g. "(" + "33)" -> "(⌀33)")
  for (const openT of tokens) {
    if (openT.used || openT.text !== '(') continue;
    const closeT = tokens.find(t => !t.used && /^\d+(?:\.\d+)?\)$/.test(t.text) && Math.abs(t.theta - openT.theta) < 0.15 &&
      Math.hypot(t.cx - openT.cx, t.cy - openT.cy) <= 48);
    if (closeT) {
      openT.used = true;
      const uBox = unionBox(openT.vpBox, closeT.vpBox);
      const midStrokes = vec.strokes.filter(s => !s.used && s.x0 >= uBox[0] - 2 && s.x1 <= uBox[2] + 2 && s.y0 >= uBox[1] - 2 && s.y1 <= uBox[3] + 2);
      const hasDia = midStrokes.length >= 2;
      if (hasDia) markStrokesInBox(vec.strokes, uBox);
      closeT.text = '(' + (hasDia ? '⌀' : '') + closeT.text;
      closeT.vpBox = uBox;
    }
  }

  // Pre-merge standalone "+" with immediately following angle/tolerance (e.g. "+" + "2°" -> "+2°")
  for (const pTok of tokens) {
    if (pTok.used || pTok.text !== '+') continue;
    const nxt = tokens.find(t => !t.used && /^\d/.test(t.text) && Math.hypot(t.bx - pTok.bx, t.by - pTok.by) <= 16);
    if (nxt) {
      pTok.used = true;
      nxt.text = '+' + nxt.text;
      nxt.vpBox = unionBox(pTok.vpBox, nxt.vpBox);
    }
  }

  // Pre-merge quantity prefix "<d>-" with collinear dimension ("2-" + "1.50" -> "2-1.50")
  for (const qTok of tokens) {
    if (qTok.used || !/^\d{1,2}-$/.test(qTok.text)) continue;
    const nxt = tokens.find(t => !t.used && t !== qTok && Math.abs(t.theta - qTok.theta) < 0.12 && /^[ØΦφ⌀Rr]?\d+(?:\.\d+)?$/.test(t.text) && (() => {
      const du = (t.cx - qTok.cx) * qTok.ux + (t.cy - qTok.cy) * qTok.uy;
      const dn = Math.abs((t.cx - qTok.cx) * qTok.nx + (t.cy - qTok.cy) * qTok.ny);
      return du > 0 && du <= 26 && dn <= 4.5;
    })());
    if (nxt) {
      qTok.used = true;
      nxt.text = qTok.text + nxt.text;
      nxt.vpBox = unionBox(qTok.vpBox, nxt.vpBox);
    }
  }

  // Pre-merge standalone roughness/hardness prefixes ("Ra" + "0.8" -> "Ra 0.8", "Rz" + "10 max" -> "Rz 10 max", "HRC" + "45-50" -> "HRC 45-50")
  for (const rTok of tokens) {
    if (rTok.used || !/^(?:Ra|Rz|Ry|Rq|HRC|HBW|HV)$/i.test(rTok.text)) continue;
    const nxt = tokens.find(t => !t.used && t !== rTok && /^\d+(?:\.\d+)?(?:[~～\-−]\d+(?:\.\d+)?)?(?:\s*(?:max|min))?$/i.test(t.text) &&
      Math.abs(t.theta - rTok.theta) < 0.15 && (() => {
        const dx = (t.vpBox[0] - rTok.vpBox[2]) * Math.cos(rTok.theta) + (t.cy - rTok.cy) * Math.sin(rTok.theta);
        const dn = Math.abs(-(t.cx - rTok.cx) * Math.sin(rTok.theta) + (t.cy - rTok.cy) * Math.cos(rTok.theta));
        return dx >= -3 && dx <= 24 && dn <= Math.max(4, rTok.fh * 0.9);
      })());
    if (nxt) {
      rTok.used = true;
      nxt.text = `${rTok.text} ${nxt.text}`;
      nxt.vpBox = unionBox(rTok.vpBox, nxt.vpBox);
    }
  }

  // Pre-merge collinear prefix/suffix tokens ("30.8" + "MAX", "min" + "R0.8", "3、拉伸100%时:7.4N" + "min")
  for (const t of tokens) {
    if (t.used) continue;
    if (/^(?:min|MAX)$/i.test(t.text)) {
      const partner = tokens.find(o => !o.used && o !== t && Math.abs(o.theta - t.theta) < 0.12 &&
        (/\d(?:[Nn%°]|mm|μm|um)?\s*$/.test(o.text)) &&
        !(/^\d+\s*[、.．]/.test(o.text) && Math.abs(t.cy - o.cy) > 3.5) && (() => {
        const dx = t.cx - o.cx, dy = t.cy - o.cy;
        const dn = Math.abs(dx * o.nx + dy * o.ny);
        const edgeGap = Math.max(0, Math.max(t.vpBox[0] - o.vpBox[2], o.vpBox[0] - t.vpBox[2], t.vpBox[1] - o.vpBox[3], o.vpBox[1] - t.vpBox[3]));
        return dn <= 4.5 && edgeGap <= 22;
      })());
      if (partner) {
        t.used = true;
        const du = (t.cx - partner.cx) * partner.ux + (t.cy - partner.cy) * partner.uy;
        partner.text = du < 0 ? `${t.text} ${partner.text}` : `${partner.text} ${t.text}`;
        partner.vpBox = unionBox(partner.vpBox, t.vpBox);
      }
    }
  }

  // Helper: project point (px, py) into token's local reading frame (u along baseline from start, n perpendicular)
  const localCoords = (base, px, py) => {
    const dx = px - base.bx, dy = py - base.by;
    return [dx * base.ux + dy * base.uy, dx * base.nx + dy * base.ny];
  };

  // Helper: check if a minus dash exists right before a deviation token
  const hasMinusBefore = dev => {
    if (/^[+\-−]/.test(dev.text)) return false;
    const isHoriz = Math.abs(dev.ux) >= Math.abs(dev.uy);
    return vec.dashes.some(d => {
      if (isHoriz ? (d.h > 2.2 || d.w < 1.3) : (d.w > 2.2 || d.h < 1.3)) return false;
      const dcx = (d.x0 + d.x1) / 2, dcy = (d.y0 + d.y1) / 2;
      const [u, n] = localCoords(dev, dcx, dcy);
      return u >= -11 && u <= 1 && Math.abs(n + 0.35 * dev.fh) <= Math.max(3.5, dev.fh * 1.1);
    });
  };

  // 5) Assemble base dimensions with stacked upper/lower deviations, leading ⌀, trailing ±, and |8
  // Exclude Chinese prose annotations & hardness scale notes (e.g. "(JIS A 58.5~68.3)") so Step 6 handles them
  const dimBases = tokens.filter(t => !t.used && /\d/.test(t.text) && !/^【/.test(t.text) && !/^±/.test(t.text) &&
    !/\b(?:JIS|IRHD|GB\/?T|ISO|ASTM)\b/i.test(t.text) && !/[\u4e00-\u9fff]{2}/.test(t.text)).sort((a, b) => b.fh - a.fh);

  for (const base of dimBases) {
    if (base.used) continue;
    const baseEndU = Math.max(...[
      localCoords(base, base.vpBox[0], base.vpBox[1])[0],
      localCoords(base, base.vpBox[2], base.vpBox[3])[0],
      localCoords(base, base.vpBox[0], base.vpBox[3])[0],
      localCoords(base, base.vpBox[2], base.vpBox[1])[0]
    ]);

    // Find stacked upper/lower deviation tokens right after baseEndU
    const devs = tokens.filter(t => !t.used && t !== base && t.fh <= base.fh * 0.94 &&
      /^[+\-−]?\d+(?:\.\d+)?°?$/.test(t.text) && Math.abs(t.theta - base.theta) < 0.18 && (() => {
        const [u, n] = localCoords(base, t.bx, t.by);
        return u >= baseEndU - 3 && u <= baseEndU + 22 && Math.abs(n) <= base.fh * 1.25;
      })());

    let curBox = [...base.vpBox];
    let valStr = base.text;
    let hasStacked = false;

    // Check adjacent collinear symmetric ± tolerance token (e.g. smaller-font "±0.10" right after "10.30" or "24.30")
    if (devs.length < 2 && !/±/.test(valStr)) {
      const pmTok = tokens.find(t => !t.used && t !== base && /^±\s*\d+(?:\.\d+)?°?$/.test(t.text) &&
        Math.abs(t.theta - base.theta) < 0.22 && (() => {
          const [u, n] = localCoords(base, t.cx, t.cy);
          return u >= baseEndU - 2 && u <= baseEndU + 28 && Math.abs(n) <= base.fh * 1.15;
        })());
      if (pmTok) {
        pmTok.used = true;
        hasStacked = true;
        curBox = unionBox(curBox, pmTok.vpBox);
        valStr += pmTok.text.replace(/\s+/g, '');
      }
    }

    // Check adjacent collinear ISO tolerance zone token (e.g. "⌀12" + "h6" -> "⌀12 h6")
    const isoTok = tokens.find(t => !t.used && t !== base && /^(?:[A-HJ-ZCDE]{1,2}|[a-hj-zcde]{1,2})\d{1,2}$/.test(t.text) &&
      Math.abs(t.theta - base.theta) < 0.15 && (() => {
        const [u, n] = localCoords(base, t.bx, t.by);
        return u >= baseEndU - 2 && u <= baseEndU + 16 && Math.abs(n) <= base.fh * 0.55;
      })());
    if (isoTok && /^(?:\d+\s*[-×xX]\s*)?[ØΦφ⌀]?\d+(?:\.\d+)?$/.test(valStr)) {
      isoTok.used = true;
      curBox = unionBox(curBox, isoTok.vpBox);
      valStr += ` ${isoTok.text}`;
    }

    // Check if base is tightly enclosed in a theoretical exact dimension box [50] / [27.5] / [8.8] / [6]
    const exactRect = !hasStacked && /^\d+(?:\.\d+)?$/.test(valStr) && vec.rects.find(r =>
      r.w >= 6.5 && r.w <= 48 && r.h >= 5.5 && r.h <= 26 &&
      base.cx >= r.x0 + 0.4 && base.cx <= r.x1 - 0.4 && base.cy >= r.y0 + 0.4 && base.cy <= r.y1 - 0.4
    );

    if (devs.length >= 2) {
      hasStacked = true;
      devs.sort((a, b) => localCoords(base, a.bx, a.by)[1] - localCoords(base, b.bx, b.by)[1]);
      const formatted = devs.slice(0, 2).map(d => {
        d.used = true;
        curBox = unionBox(curBox, d.vpBox);
        let dt = d.text;
        if (!/^[+\-−]/.test(dt) && hasMinusBefore(d)) dt = '−' + dt;
        return dt;
      });
      valStr += ` ${formatted[0]}/${formatted[1]}`;
    }

    // Check trailing "|8" sampling mark along +u
    const tailEndU = baseEndU + (hasStacked ? 34 : 12);
    const pipeTok = tokens.find(t => !t.used && /^\|\d+$/.test(t.text) && Math.abs(t.theta - base.theta) < 0.18 && (() => {
      const [u, n] = localCoords(base, t.bx, t.by);
      return u >= baseEndU - 2 && u <= tailEndU + 18 && Math.abs(n) <= base.fh;
    })());
    if (pipeTok) {
      pipeTok.used = true;
      curBox = unionBox(curBox, pipeTok.vpBox);
      valStr += ` ${pipeTok.text}`;
    }

    // Check leading standalone AIGDT "⌀" token or vector ⌀ symbol right before base
    if (/^\d/.test(valStr)) {
      const diaTok = tokens.find(t => !t.used && t.text === '⌀' && Math.abs(t.theta - base.theta) < 0.22 && (() => {
        const [u, n] = localCoords(base, t.cx, t.cy);
        return u >= -16 && u <= 2 && Math.abs(n) <= base.fh * 0.9;
      })());
      if (diaTok) {
        diaTok.used = true;
        curBox = unionBox(curBox, diaTok.vpBox);
        valStr = '⌀' + valStr;
      } else {
        // Check explicit vector circle right before base first (most reliable, works on A2-scaled & max/min dims)
        const leadCircle = vec.circles.find(c => {
          const [u, n] = localCoords(base, c.cx, c.cy);
          return u >= -14 && u <= -0.5 && n >= -base.fh * 1.05 && n <= base.fh * 0.25 && c.w <= 12 && c.h <= 12;
        });
        if (leadCircle) {
          curBox = unionBox(curBox, [leadCircle.x0, leadCircle.y0, leadCircle.x1, leadCircle.y1]);
          valStr = '⌀' + valStr;
        } else if (!/\b(?:max|min)\b/i.test(valStr)) {
          const leadStrokes = vec.strokes.filter(s => !s.used && (() => {
            const scx = (s.x0 + s.x1) / 2, scy = (s.y0 + s.y1) / 2;
            const [u, n] = localCoords(base, scx, scy);
            return u >= -15 && u <= -0.5 && n >= -base.fh * 1.05 && n <= base.fh * 0.25 && s.w <= 14 && s.h <= 14;
          })());
          if (leadStrokes.length >= 2) {
            const sBox = [Math.min(...leadStrokes.map(s => s.x0)), Math.min(...leadStrokes.map(s => s.y0)), Math.max(...leadStrokes.map(s => s.x1)), Math.max(...leadStrokes.map(s => s.y1))];
            const spanW = sBox[2] - sBox[0], spanH = sBox[3] - sBox[1];
            const insideRect = vec.rects.some(r => r.w < 30 && r.h < 30 && sBox[0] >= r.x0 - 1 && sBox[2] <= r.x1 + 1 && sBox[1] >= r.y0 - 1 && sBox[3] <= r.y1 + 1);
            if (!insideRect && spanW >= 2.8 && spanW <= 14 && spanH >= 2.8 && spanH <= 14) {
              leadStrokes.forEach(s => { s.used = true; });
              curBox = unionBox(curBox, sBox);
              valStr = '⌀' + valStr;
            }
          }
        }
      }
    }

    // Check trailing vector ± + digits right after base (only if no stacked tolerances and numeric nominal)
    if (!hasStacked && /^\d+(?:\.\d+)?$/.test(base.text) && ocrDigitsRunner) {
      const candAfter = vec.strokes.filter(s => !s.used && (() => {
        const scx = (s.x0 + s.x1) / 2, scy = (s.y0 + s.y1) / 2;
        if (vec.triangles.some(tr => scx >= tr[0] - 1 && scx <= tr[2] + 1 && scy >= tr[1] - 1 && scy <= tr[3] + 1)) return false;
        const [u, n] = localCoords(base, scx, scy);
        return u >= baseEndU + 0.5 && u <= baseEndU + 44 && n >= -base.fh * 1.0 && n <= base.fh * 0.25 && s.w <= 12 && s.h <= 12;
      })());
      if (candAfter.length >= 8) {
        const withU = candAfter.map(s => ({ s, u0: localCoords(base, (s.x0 + s.x1) / 2, (s.y0 + s.y1) / 2)[0] })).sort((a, b) => a.u0 - b.u0);
        if (withU[0].u0 <= baseEndU + 10) {
          const run = [withU[0]];
          for (let k = 1; k < withU.length; k++) {
            if (withU[k].u0 - run[run.length - 1].u0 <= 8.5) run.push(withU[k]);
            else break;
          }
          const uSpan = run[run.length - 1].u0 - run[0].u0;
          if (run.length >= 8 && uSpan >= 12) {
            const pmStart = run[0].u0;
            const digitStrokes = run.filter(x => x.u0 >= pmStart + 7.2).map(x => x.s);
            if (digitStrokes.length >= 4) {
              const dBox = [
                Math.min(...digitStrokes.map(s => s.x0)) - 1.5,
                Math.min(...digitStrokes.map(s => s.y0)) - 1.5,
                Math.max(...digitStrokes.map(s => s.x1)) + 1.5,
                Math.max(...digitStrokes.map(s => s.y1)) + 1.5
              ];
              const rot = base.theta < -0.7 ? 1 : (base.theta > 0.7 ? -1 : 0);
              let dig = await ocrDigitsRunner(dBox, rot);
              // Fix missing decimal dot in OCR tolerance digits (e.g. "05" -> "0.05", "010" -> "0.10", "01" -> "0.1")
              if (/^0\d{1,3}$/.test(dig)) dig = `0.${dig.slice(1)}`;
              if (/^\d+(?:\.\d+)?$/.test(dig)) {
                run.forEach(x => { x.s.used = true; });
                const allRunBox = [
                  Math.min(...run.map(x => x.s.x0)), Math.min(...run.map(x => x.s.y0)),
                  Math.max(...run.map(x => x.s.x1)), Math.max(...run.map(x => x.s.y1))
                ];
                curBox = unionBox(curBox, allRunBox);
                valStr += ` ±${dig}`;
              }
            }
          }
        }
      }
    }

    base.used = true;
    // Skip stray 1-2 digit numbers right inside Title Block / Revision margins that weren't dimensions
    if (/^0\d?$/.test(valStr) && base.fh < 5.5) continue;
    if (exactRect) curBox = unionBox(curBox, [exactRect.x0, exactRect.y0, exactRect.x1, exactRect.y1]);
    markStrokesInBox(vec.strokes, curBox, 1);
    const it = makeItem(valStr, curBox, W, H, pageNo, 'PDF', outItems.length + 1);
    if (exactRect) it.boxedExact = true;
    outItems.push(it);
    if (it.category === '尺寸与公差') pairTargets.push(it);
  }

  // 5b) Bind special characteristic markers ("▲" critical characteristic) to adjacent dimension/GD&T
  const edgeDistVP = (a, b) => Math.hypot(Math.max(0, Math.max(a[0] - b[2], b[0] - a[2])), Math.max(0, Math.max(a[1] - b[3], b[1] - a[3])));
  for (const spTok of tokens) {
    if (spTok.used || !/^[▲★◆]$/.test(spTok.text)) continue;
    const near = pairTargets.reduce((best, cand) => {
      const d = edgeDistVP(spTok.vpBox, cand._vp);
      return d < (best?.d ?? 26) ? { cand, d } : best;
    }, null)?.cand;
    if (near) {
      spTok.used = true;
      near.specialChar = spTok.text;
      if (!near.label.includes('关键特性')) near.label = `▲关键特性·${near.label}`;
      near._vp = unionBox(near._vp, spTok.vpBox);
      near.box = normBox(near._vp[0], near._vp[1], near._vp[2], near._vp[3], W, H);
    }
  }

  // 6) Remaining unused PDF tokens (numbered technical notes, measurement labels, general annotations)
  const rem = tokens.filter(t => !t.used).sort((a, b) => (Math.abs(a.cy - b.cy) > 3.5 ? a.cy - b.cy : a.cx - b.cx));
  for (let i = 0; i < rem.length; i++) {
    const t = rem[i];
    if (t.used) continue;
    t.used = true;
    if (/^(?:GENERAL\s*NOTES\s*[:：]?|技术要求\s*[:：,，]?|注记?\s*[:：]?|\/|⌀|±)$/.test(t.text)) continue;

    // Attach auxiliary measurement modifiers like "（在L2处测量）" or "法兰平面宽度" to adjacent dimension/GD&T item
    if (/^(?:[（(]?.*在\s*L\s*\d.*测量[)）]?|法兰平面宽度)$/.test(t.text)) {
      const nearDim = pairTargets.reduce((best, cand) => {
        const d = edgeDistVP(t.vpBox, cand._vp);
        return d < (best?.d ?? 46) ? { cand, d } : best;
      }, null)?.cand;
      if (nearDim) {
        if (t.text === '法兰平面宽度') {
          nearDim.label = t.text;
          nearDim._vp = unionBox(nearDim._vp, t.vpBox);
        } else {
          nearDim.value += '，' + t.text.replace(/^[（(]|[)）]$/g, '');
          if (edgeDistVP(t.vpBox, nearDim._vp) <= 12) nearDim._vp = unionBox(nearDim._vp, t.vpBox);
        }
        nearDim.box = normBox(nearDim._vp[0], nearDim._vp[1], nearDim._vp[2], nearDim._vp[3], W, H);
        continue;
      }
    }

    let txt = t.text, b = [...t.vpBox];
    const isNumberedNote = /^\d+\s*[、.．]/.test(txt);
    if (isNumberedNote) {
      // Find Y ceiling of the next numbered note directly below in the same note column so we NEVER steal wrapped lines of later notes!
      const nextNoteTok = rem.find(o => !o.used && /^\d+\s*[、.．]/.test(o.text) &&
        Math.abs(o.vpBox[0] - t.vpBox[0]) <= 30 && o.vpBox[1] > t.vpBox[1] + 4);
      const yCeiling = nextNoteTok ? nextNoteTok.vpBox[1] - 1.5 : Infinity;
      // Absorb same-line trailing segments AND wrapped continuation lines strictly above nextNoteTok
      while (true) {
        const nxt = rem.find(o => !o.used &&
          !/^\d+\s*[、.．]/.test(o.text) &&
          !/^(?:PART\s*NAME|MATERIAL|SCALE|CODE|SIZE|DRAWN|CHECKED|APPROVED|DATE)$/i.test(o.text) &&
          o.vpBox[1] < yCeiling &&
          ((Math.abs(o.cy - t.cy) <= 5.5 && o.vpBox[0] >= b[0] - 8 && o.vpBox[0] <= b[2] + 95) ||
           (o.vpBox[0] >= b[0] - 10 && o.vpBox[0] <= b[2] + 45 && o.vpBox[1] >= b[1] - 3 && o.vpBox[1] - b[3] <= 18)));
        if (!nxt) break;
        nxt.used = true;
        const sameLine = Math.abs(nxt.cy - ((b[1] + b[3]) / 2)) <= 5.5;
        txt = tidyText(txt + (sameLine ? ' ' : ' ') + nxt.text);
        b = unionBox(b, nxt.vpBox);
      }
      const it = makeItem(txt, b, W, H, pageNo, 'PDF', outItems.length + 1, '技术要求', '要求原文');
      outItems.push(it);
      pairTargets.push(it);
      continue;
    }

    while (true) {
      const nxt = rem.find(o => !o.used && Math.abs(o.vpBox[0] - b[0]) <= 18 && o.vpBox[1] - b[3] >= -4 && o.vpBox[1] - b[3] <= 18 && /测量|区域|点/.test(txt + o.text));
      if (!nxt) break;
      nxt.used = true;
      txt += '，' + nxt.text;
      b = unionBox(b, nxt.vpBox);
    }
    const it = makeItem(txt, b, W, H, pageNo, 'PDF', outItems.length + 1);
    outItems.push(it);
    if (it.category === '尺寸与公差' || it.category === '技术要求') pairTargets.push(it);
  }

  return { balloons, pairTargets };
}

async function parseUncoveredStrokeBlocks(vec, tokens, balloons, canvas, W, H, pageNo, ocrBlockRunner, outItems, pairTargets) {
  if (!ocrBlockRunner) return;
  // Filter unused glyph strokes away from outer borders
  const remStrokes = vec.strokes.filter(s => !s.used && s.x0 > 0.04 * W && s.x1 < 0.96 * W && s.y0 > 0.04 * H && s.y1 < 0.95 * H && s.w <= 16 && s.h <= 16);
  if (remStrokes.length < 30) return;

  // Grid-based spatial clustering (cell size 26x14 pt) into paragraph blocks
  const cw = 26, ch = 14;
  const grid = new Map();
  for (const s of remStrokes) {
    const gx = Math.floor(((s.x0 + s.x1) / 2) / cw), gy = Math.floor(((s.y0 + s.y1) / 2) / ch);
    const k = `${gx},${gy}`;
    if (!grid.has(k)) grid.set(k, []);
    grid.get(k).push(s);
  }
  const visited = new Set();
  for (const k of grid.keys()) {
    if (visited.has(k)) continue;
    const queue = [k]; visited.add(k);
    const cluster = [];
    while (queue.length) {
      const cur = queue.pop();
      const [gx, gy] = cur.split(',').map(Number);
      const cellStrokes = grid.get(cur) || [];
      // Only expand through cells that have glyph-like stroke density (>= 2 strokes)
      cluster.push(...cellStrokes);
      if (cellStrokes.length < 2) continue;
      for (let dx = -1; dx <= 1; dx++) {
        for (let dy = -1; dy <= 1; dy++) {
          const nk = `${gx + dx},${gy + dy}`;
          if (!visited.has(nk) && grid.has(nk)) { visited.add(nk); queue.push(nk); }
        }
      }
    }
    if (cluster.length < 80) continue;
    const bx0 = Math.min(...cluster.map(s => s.x0)), by0 = Math.min(...cluster.map(s => s.y0));
    const bx1 = Math.max(...cluster.map(s => s.x1)), by1 = Math.max(...cluster.map(s => s.y1));
    if (bx1 - bx0 < 80 || by1 - by0 < 25) continue;

    // Mask out any PDF tokens or balloons inside this block before OCR
    const masks = [
      ...tokens.map(t => t.vpBox),
      ...balloons.map(b => b.tok.vpBox)
    ].filter(mb => boxOverlapVP(mb, [bx0, by0, bx1, by1]) > 0.1);

    const lines = await ocrBlockRunner([bx0 - 4, by0 - 4, bx1 + 4, by1 + 4], masks);
    if (!lines.length) continue;

    const fullStr = lines.map(l => tidyText(l.text)).join('\n');
    const isTechNotes = /技术要求|允许差|毛口|毛刺|镀层|盐雾|壁厚|漏气|环保|抽样检查|GENERAL\s*NOTES/i.test(fullStr);
    if (!isTechNotes) continue;

    // Group lines into numbered technical requirement clauses
    const clauses = [];
    for (const ln of lines) {
      let txt = tidyText(ln.text)
        .replace(/(?<=为|差)\s*土\s*(?=\d)/g, '±')
        .replace(/\\a(?=\d)/g, '⌀')
        .replace(/^[\[r(]?\d{1,2}[\])\s]+(?=\d[、.．])/, '');
      if (!txt || /^技术要求$/i.test(txt)) continue;
      const startsNew = /^\d+\s*(?:[、.．,，]|人\s*[(.（]|(?=.*抽样检查))/.test(txt);
      if (startsNew || !clauses.length) {
        clauses.push({ text: txt.replace(/^(\d+)\s*[、.．,，]\s*/, '$1、'), vpBox: [...ln.vpBox] });
      } else {
        const prev = clauses[clauses.length - 1];
        prev.text += txt;
        prev.vpBox = unionBox(prev.vpBox, ln.vpBox);
      }
    }
    for (const cl of clauses) {
      const it = makeItem(cl.text, cl.vpBox, W, H, pageNo, 'OCR', outItems.length + 1, '技术要求', '技术要求');
      outItems.push(it);
      pairTargets.push(it);
    }
  }
}

function pairBalloons(balloons, pairTargets, W, H, pageNo, outItems) {
  const edgeDist = (a, b) => {
    const dx = Math.max(0, Math.max(a[0] - b[2], b[0] - a[2]));
    const dy = Math.max(0, Math.max(a[1] - b[3], b[1] - a[3]));
    return Math.hypot(dx, dy);
  };
  balloons.sort((a, b) => a.num - b.num);
  const claimed = new Set();
  for (const bal of balloons) {
    const bb = bal.tok.vpBox;
    // Prefer unclaimed target within tight radius first, else nearest target within 75pt
    let best = null, bestD = Infinity;
    for (const tgt of pairTargets) {
      const d = edgeDist(bb, tgt._vp) + (claimed.has(tgt) ? 18 : 0);
      if (d < bestD) { bestD = d; best = tgt; }
    }
    if (best && bestD <= 85) {
      claimed.add(best);
      if (!best.label.includes(`【${bal.num}】`)) {
        best.label = best.label.startsWith('【') ? `${best.label}·【${bal.num}】` : `【${bal.num}】${best.label}`;
      }
      if (edgeDist(bb, best._vp) <= 55) {
        best._vp = unionBox(best._vp, bb);
        best.box = normBox(best._vp[0], best._vp[1], best._vp[2], best._vp[3], W, H);
      }
    } else {
      outItems.push(makeItem(`【${bal.num}】`, bb, W, H, pageNo, 'PDF', outItems.length + 1, '其他标注', `检验号 【${bal.num}】`));
    }
  }
}

function tileStarts(size, max, overlap = 650) {
  if (size <= max) return [0];
  const steps = Math.ceil((size - max) / (max - overlap));
  return Array.from({ length: steps + 1 }, (_, i) => Math.round((size - max) * i / steps));
}

function inferSheetSize(vpW, vpH) {
  if (!vpW || !vpH) return '未知';
  const mmW = Math.max(vpW, vpH) * 25.4 / 72, mmH = Math.min(vpW, vpH) * 25.4 / 72;
  const stds = [['A0', 1189, 841], ['A1', 841, 594], ['A2', 594, 420], ['A3', 420, 297], ['A4', 297, 210]];
  let best = '自定义', bestErr = Infinity;
  for (const [name, w, h] of stds) {
    const err = Math.hypot(mmW - w, mmH - h);
    if (err < bestErr) { bestErr = err; best = name; }
  }
  return bestErr <= 65 ? best : `${Math.round(mmW)}×${Math.round(mmH)}mm`;
}

// Fast Edge-Conditioned Sharpness, Contrast & PDF Layer Health Diagnostics (Runs in <10ms)
export function diagnosePageQuality(canvas, tokens = [], vec = null, tokenStats = {}) {
  const vectorPrimCount = vec ? (vec.hLines.length + vec.vLines.length + vec.rects.length + vec.circles.length + vec.strokes.length) : 0;
  const isPureScan = tokens.length === 0 && vectorPrimCount < 25;
  const isPseudoVectorScan = tokens.length > 0 && tokens.length < 6 && vectorPrimCount < 40;
  const garbledCount = tokenStats?.garbledCount || 0;
  const hasGarbledFonts = garbledCount >= 4 && garbledCount >= tokens.length * 0.12;
  const hasHeavyOutlinedText = Boolean(vec && vec.strokes.length > 650 && tokens.length < 15);

  let sharpnessScore = 88, contrastSpan = 220, isBlurry = false, isLowContrast = false;
  const ctx = canvas?.getContext?.('2d');
  if (ctx && typeof ctx.getImageData === 'function' && canvas.width >= 32 && canvas.height >= 32) {
    try {
      const sw = Math.min(640, canvas.width), sh = Math.min(640, Math.max(32, Math.round(canvas.height * (sw / canvas.width))));
      const probe = document.createElement('canvas');
      probe.width = sw; probe.height = sh;
      const pctx = probe.getContext('2d');
      pctx.fillStyle = '#ffffff';
      pctx.fillRect(0, 0, sw, sh);
      pctx.drawImage(canvas, 0, 0, sw, sh);
      const rgba = pctx.getImageData(0, 0, sw, sh).data;
      probe.width = probe.height = 0;

      const lum = new Uint8Array(sw * sh);
      const hist = new Uint32Array(256);
      for (let i = 0, p = 0; i < lum.length; i++, p += 4) {
        const y = (rgba[p] * 77 + rgba[p + 1] * 150 + rgba[p + 2] * 29) >> 8;
        lum[i] = y;
        hist[y]++;
      }
      const totalPx = lum.length;
      let acc = 0, p2 = 0, p98 = 255;
      for (let v = 0; v < 256; v++) { acc += hist[v]; if (acc >= totalPx * 0.015) { p2 = v; break; } }
      acc = 0;
      for (let v = 255; v >= 0; v--) { acc += hist[v]; if (acc >= totalPx * 0.02) { p98 = v; break; } }
      contrastSpan = Math.max(0, p98 - p2);
      isLowContrast = contrastSpan < 95 || p98 < 185;

      // Edge-conditioned Laplacian sharpness on ink transitions
      let lapSum = 0, edgeCnt = 0;
      for (let y = 1; y < sh - 1; y++) {
        const row = y * sw;
        for (let x = 1; x < sw - 1; x++) {
          const idx = row + x;
          const gx = Math.abs(lum[idx + 1] - lum[idx - 1]);
          const gy = Math.abs(lum[idx + sw] - lum[idx - sw]);
          if (gx + gy > 18) {
            const lap = Math.abs(4 * lum[idx] - lum[idx - 1] - lum[idx + 1] - lum[idx - sw] - lum[idx + sw]);
            lapSum += lap;
            edgeCnt++;
          }
        }
      }
      const rawLap = edgeCnt > 25 ? (lapSum / edgeCnt) : 25;
      // Map rawLap (~18 blurry .. ~85+ crisp CAD) to 0..100 score
      sharpnessScore = Math.max(8, Math.min(100, Math.round((rawLap - 12) * 1.38)));
      // Native vector drawings with rich primitives are inherently resolution-independent
      if (tokens.length >= 10 && vectorPrimCount >= 80 && !hasGarbledFonts) {
        sharpnessScore = Math.max(sharpnessScore, 86);
      }
      isBlurry = sharpnessScore < 46 && (isPureScan || isPseudoVectorScan || tokens.length < 10);
    } catch {}
  }

  const issues = [];
  if (isBlurry) issues.push(`图面边缘模糊（清晰度评分 ${sharpnessScore}/100，小数点与正负号易粘连）`);
  if (isLowContrast) issues.push(`底灰偏重或线条褪色浅淡（动态对比度跨度 ${contrastSpan}/255）`);
  if (isPureScan) issues.push('纯栅格扫描/拍照图纸（无 CAD 原生矢量文字与几何图层）');
  if (isPseudoVectorScan) issues.push(`伪矢量扫描件（仅含 ${tokens.length} 个零星页眉/水印字符，主图无文字流）`);
  if (hasGarbledFonts) issues.push(`PDF 字体 CMap 编码损坏/私有区乱码（检出 ${garbledCount} 处不可读字形）`);
  if (hasHeavyOutlinedText) issues.push(`大量文字被转曲描边（SHX 细碎轮廓笔划 ${vec?.strokes?.length || 0} 段）`);

  const grade = (isBlurry || hasGarbledFonts)
    ? 'BLURRY_OR_DAMAGED'
    : ((isPureScan || isPseudoVectorScan || isLowContrast || hasHeavyOutlinedText) ? 'SCAN_OR_HYBRID_RISK' : 'CRISP_VECTOR');

  return {
    grade,
    sharpnessScore,
    contrastSpan,
    isBlurry,
    isLowContrast,
    isPureScan,
    isPseudoVectorScan,
    hasGarbledFonts,
    hasHeavyOutlinedText,
    needsFallback: issues.length > 0,
    issues
  };
}

// CV Blueprint Preprocessing: Percentile Contrast Stretch + Background Whitening + 3x3 Unsharp Mask
export function enhanceBlueprintCanvas(srcCanvas, { sharpen = 0.9, whitenBg = true } = {}) {
  const ctx = srcCanvas?.getContext?.('2d');
  if (!ctx || typeof ctx.getImageData !== 'function' || typeof ctx.putImageData !== 'function') return srcCanvas;
  const W = srcCanvas.width, H = srcCanvas.height;
  if (W < 4 || H < 4) return srcCanvas;

  const imgData = ctx.getImageData(0, 0, W, H);
  const d = imgData.data;
  const N = W * H;
  const gray = new Uint8Array(N);
  const hist = new Uint32Array(256);

  for (let i = 0, p = 0; i < N; i++, p += 4) {
    const y = (d[p] * 77 + d[p + 1] * 150 + d[p + 2] * 29) >> 8;
    gray[i] = y;
    hist[y]++;
  }

  let acc = 0, low = 20, high = 235;
  for (let v = 0; v < 256; v++) { acc += hist[v]; if (acc >= N * 0.008) { low = v; break; } }
  acc = 0;
  for (let v = 255; v >= 0; v--) { acc += hist[v]; if (acc >= N * 0.04) { high = v; break; } }
  const span = Math.max(35, high - low);
  const lut = new Uint8Array(256);
  for (let v = 0; v < 256; v++) {
    let norm = Math.round(((v - low) * 255) / span);
    if (norm < 0) norm = 0;
    if (norm > 255) norm = 255;
    // Gently push noisy paper background above 212 to clean pure white (#fff), darken faint strokes
    if (whitenBg && norm >= 212) norm = 255;
    else if (norm < 155) norm = Math.max(0, Math.round(norm * 0.78));
    lut[v] = norm;
  }
  for (let i = 0; i < N; i++) gray[i] = lut[gray[i]];

  // 3x3 Unsharp Mask convolution for crisp stroke/digit recovery
  const outGray = sharpen > 0 ? new Uint8Array(N) : gray;
  if (sharpen > 0) {
    outGray.set(gray);
    for (let y = 1; y < H - 1; y++) {
      const row = y * W;
      for (let x = 1; x < W - 1; x++) {
        const idx = row + x;
        const c = gray[idx];
        if (c === 255 && gray[idx - 1] === 255 && gray[idx + 1] === 255) continue;
        const lap = 4 * c - gray[idx - 1] - gray[idx + 1] - gray[idx - W] - gray[idx + W];
        const val = Math.round(c + sharpen * lap);
        outGray[idx] = val < 0 ? 0 : (val > 255 ? 255 : val);
      }
    }
  }

  for (let i = 0, p = 0; i < N; i++, p += 4) {
    const v = outGray[i];
    d[p] = v; d[p + 1] = v; d[p + 2] = v; d[p + 3] = 255;
  }
  ctx.putImageData(imgData, 0, 0);
  return srcCanvas;
}

// Targeted Interactive ROI Enhanced OCR (3x Upscale + USM Sharpen + Dual-PSM Recognition)
export async function recognizeRegionCrop({ pdfPage = null, imgEl = null, normRect, enhance = true, rotate = 0 }) {
  if (!normRect || normRect[2] <= 0 || normRect[3] <= 0) throw Error('请先在图纸上框选有效区域');
  let baseCanvas;
  if (pdfPage) {
    baseCanvas = await renderPage(pdfPage, 5400);
  } else if (imgEl) {
    baseCanvas = document.createElement('canvas');
    baseCanvas.width = imgEl.naturalWidth || imgEl.width;
    baseCanvas.height = imgEl.naturalHeight || imgEl.height;
    const bctx = baseCanvas.getContext('2d');
    bctx.fillStyle = '#ffffff';
    bctx.fillRect(0, 0, baseCanvas.width, baseCanvas.height);
    bctx.drawImage(imgEl, 0, 0);
  } else {
    throw Error('未找到当前图纸画面');
  }

  const sx = Math.max(0, Math.floor(normRect[0] * baseCanvas.width));
  const sy = Math.max(0, Math.floor(normRect[1] * baseCanvas.height));
  const sw = Math.max(8, Math.min(baseCanvas.width - sx, Math.ceil(normRect[2] * baseCanvas.width)));
  const sh = Math.max(8, Math.min(baseCanvas.height - sy, Math.ceil(normRect[3] * baseCanvas.height)));
  const upscale = Math.max(1.5, Math.min(3.2, 420 / Math.max(12, Math.min(sw, sh))));
  const pad = 24;

  const crop = document.createElement('canvas');
  const dw = Math.round(sw * upscale), dh = Math.round(sh * upscale);
  crop.width = (rotate ? dh : dw) + pad * 2;
  crop.height = (rotate ? dw : dh) + pad * 2;
  const ctx = crop.getContext('2d');
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, crop.width, crop.height);
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  ctx.save();
  if (rotate > 0) {
    ctx.translate(pad + dh, pad);
    ctx.rotate(Math.PI / 2);
  } else if (rotate < 0) {
    ctx.translate(pad, pad + dw);
    ctx.rotate(-Math.PI / 2);
  } else {
    ctx.translate(pad, pad);
  }
  ctx.drawImage(baseCanvas, sx, sy, sw, sh, 0, 0, dw, dh);
  ctx.restore();
  baseCanvas.width = baseCanvas.height = 0;

  if (enhance) enhanceBlueprintCanvas(crop, { sharpen: 1.05, whitenBg: true });
  const previewDataUrl = typeof crop.toDataURL === 'function' ? crop.toDataURL('image/png') : '';

  const { worker, PSM } = await createOCRWorker();
  try {
    await worker.setParameters({ tessedit_pageseg_mode: PSM.SINGLE_BLOCK, tessedit_char_whitelist: '', preserve_interword_spaces: '1' });
    const res1 = await worker.recognize(crop, {}, { text: true });
    let txt = tidyText(res1.data?.text || '');
    const conf1 = res1.data?.confidence ?? 0;
    if (!txt) {
      await worker.setParameters({ tessedit_pageseg_mode: PSM.SINGLE_LINE, tessedit_char_whitelist: '', preserve_interword_spaces: '1' });
      const res2 = await worker.recognize(crop, {}, { text: true });
      txt = tidyText(res2.data?.text || '');
    }
    crop.width = crop.height = 0;
    const [category, label, value] = txt ? classifyField(txt) : ['其他标注', '局部补录', ''];
    return { text: txt, category, label, value, confidence: Math.round(conf1), previewDataUrl };
  } finally {
    await worker.terminate();
  }
}

// Clean common OCR symbol/Chinese engineering misreads on rasterized CAD drawings
function cleanOcrEngineeringText(raw) {
  let s = tidyText(raw);
  if (!s) return '';
  s = s
    .replace(/\\a(?=\d)/g, '⌀')
    .replace(/(?<=\d)\s*[土£士]\s*(?=\d)/g, '±')
    .replace(/(?:^|\s)[土£士]\s*(?=\d+(?:\.\d+)?)/g, ' ±')
    .replace(/(\d+(?:\.\d{1,2}))\s*[tT]\s*(0\.\d{1,3})\b/g, '$1±$2')
    .replace(/(\d+(?:\.\d{1,2}))\s*\+\s*£\s*(\d+(?:\.\d{1,3}))/g, '$1±$2')
    .replace(/(\d+\.\d{1,2})\s+[12]\s*(0\.\d{1,3})\b/g, '$1±$2')
    .replace(/(^|\s)(\d)4(0\.\d{2})\b/g, '$1$2±$3')
    .replace(/(\d+(?:\.\d{1,2}))\s*4\s*(0\.\d{2})\s*mm/gi, '$1±$2mm')
    .replace(/多许差/g, '允许差')
    .replace(/尺寸多许/g, '尺寸允许')
    .replace(/条曲|类曲/g, '翘曲')
    .replace(/蛋斜|牌斜/g, '歪斜')
    .replace(/注闻材料/g, '注塑材料')
    .replace(/表面钱锡/g, '表面镀锡')
    .replace(/减料技模/g, '减料拔模')
    .replace(/\b[S3]RD\s*ANGLE\s*PRO[EJ]*CTION\b/gi, '3RD ANGLE PROJECTION');
  return tidyText(s);
}

function isBorderOrOcrJunk(str, normB) {
  const s = String(str || '').trim();
  if (!s) return true;
  const cx = normB[0] + normB[2] / 2, cy = normB[1] + normB[3] / 2;
  // Filter outer frame zone coordinates (1~16, A~H)
  if ((cx < 0.036 || cx > 0.964 || cy < 0.035 || cy > 0.965) && s.length <= 4) return true;
  // Filter pure punctuation/bars
  if (/^[\s|_\-—=~.,:;'"`^<>\\/\[\](){}·•+]+$/.test(s)) return true;
  // Filter short lowercase/garbled OCR artifacts with no digits or CJK
  if (!/[\d\u4e00-\u9fff]/.test(s)) {
    const letters = s.replace(/[^A-Za-z]/g, '');
    if (letters.length <= 3 && !/^(?:A[0-4]|NBR|POM|PBT|ABS|EPDM|FKM|MIN|MAX|REF|TYP|CAD|REV|DWG|RA|RZ|H62|SUS)$/i.test(letters)) {
      // Keep single uppercase datum letter only if isolated and crisp
      if (!/^[A-HJ-Z]$/.test(s)) return true;
    }
    if (s.length <= 5 && /^[^A-Z\u4e00-\u9fff]*$/.test(s)) return true;
  }
  return false;
}

function isBoilerplateLine(s) {
  return /COPYRIGHT|NINGBO\s*JINGCHENG|property\s+of|upon\s+request|directly\s+nor\s+indirectly|detrimental\s+to|NOT\s+TO\s+BE\s+MODIFIED|DO\s+NOT\s+SCALE|PanHuo|ZhongHe\s*Town|Production\s+[A-Z]|the\s+interests\s+of|drawing\s+and\s+information/i.test(s);
}

export async function extract({ pdf, img, pages, progress, options = {} }) {
  const { forceEnhancedOCR = false, enhanceImage = false } = options;
  const results = [];
  const preflightPages = [];
  let ocrState = null, ocrError = null, ocrCallCount = 0;

  const ensureOCR = async () => {
    if (ocrError) throw ocrError;
    ocrState ??= await createOCRWorker();
    return ocrState;
  };

  // High-res sub-region OCR helper with optional +90deg CW rotation, stroke thinning, whitelist, and exact inverse bbox mapping
  const ocrSubRegion = async (workCanvas, normRect, { scale = 2.4, psm = 11, rotate = 0, enhance = false, whitelist = '', thin = 0 } = {}) => {
    const W = workCanvas.width, H = workCanvas.height;
    const sx = Math.max(0, Math.floor(normRect[0] * W));
    const sy = Math.max(0, Math.floor(normRect[1] * H));
    const sw = Math.max(12, Math.min(W - sx, Math.ceil((normRect[2] - normRect[0]) * W)));
    const sh = Math.max(12, Math.min(H - sy, Math.ceil((normRect[3] - normRect[1]) * H)));
    const effScale = Math.min(scale, 2800 / Math.max(sw, sh));
    const dw = Math.max(12, Math.round(sw * effScale));
    const dh = Math.max(12, Math.round(sh * effScale));
    const pad = 22;

    const c = document.createElement('canvas');
    c.width = (rotate ? dh : dw) + pad * 2;
    c.height = (rotate ? dw : dh) + pad * 2;
    const ctx = c.getContext('2d');
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, c.width, c.height);
    if ('imageSmoothingEnabled' in ctx) { ctx.imageSmoothingEnabled = true; ctx.imageSmoothingQuality = 'high'; }
    ctx.save();
    if (rotate > 0) {
      ctx.translate(pad + dh, pad);
      ctx.rotate(Math.PI / 2);
    } else {
      ctx.translate(pad, pad);
    }
    ctx.drawImage(workCanvas, sx, sy, sw, sh, 0, 0, dw, dh);
    ctx.restore();
    if (enhance) enhanceBlueprintCanvas(c, { sharpen: 0.9, whitenBg: true });
    // Optional 3x3 morphological max-filter (thins over-bold CAD stroke-outline fonts before OCR)
    if (thin > 0) {
      const cw = c.width, ch = c.height;
      const buf = c._rgba || (typeof ctx.getImageData === 'function' ? ctx.getImageData(0, 0, cw, ch).data : null);
      if (buf && cw > 2 && ch > 2) {
        const imgData = c._rgba ? null : ctx.getImageData(0, 0, cw, ch);
        const target = c._rgba || imgData.data;
        for (let pass = 0; pass < thin; pass++) {
          const srcCopy = Uint8ClampedArray.from(target);
          for (let y = 1; y < ch - 1; y++) {
            for (let x = 1; x < cw - 1; x++) {
              let mx = 0;
              for (let dy = -1; dy <= 1; dy++) {
                const rowOff = (y + dy) * cw;
                for (let dx = -1; dx <= 1; dx++) {
                  const i = (rowOff + x + dx) * 4;
                  const lum = (srcCopy[i] * 77 + srcCopy[i + 1] * 150 + srcCopy[i + 2] * 29) >> 8;
                  if (lum > mx) mx = lum;
                }
              }
              const oi = (y * cw + x) * 4;
              target[oi] = target[oi + 1] = target[oi + 2] = mx;
            }
          }
        }
        if (imgData) ctx.putImageData(imgData, 0, 0);
      }
    }

    const { worker } = await ensureOCR();
    await worker.setParameters({ tessedit_pageseg_mode: String(psm), tessedit_char_whitelist: whitelist, preserve_interword_spaces: whitelist ? '0' : '1' });
    ocrCallCount++;
    const { data } = await worker.recognize(c, {}, { blocks: true, text: true });
    c.width = c.height = 0;

    const lines = [];
    for (const block of data.blocks ?? []) for (const para of block.paragraphs ?? []) for (const line of para.lines ?? []) {
      const str = cleanOcrEngineeringText(line.text);
      if (!str) continue;
      const b = line.bbox;
      let u0, v0, u1, v1;
      if (rotate > 0) {
        // Inverse of +90deg CW: rx = pad + dh - v, ry = pad + u
        u0 = Math.max(0, b.y0 - pad);
        u1 = Math.min(dw, b.y1 - pad);
        v0 = Math.max(0, dh - (b.x1 - pad));
        v1 = Math.min(dh, dh - (b.x0 - pad));
      } else {
        u0 = Math.max(0, b.x0 - pad);
        v0 = Math.max(0, b.y0 - pad);
        u1 = Math.min(dw, b.x1 - pad);
        v1 = Math.min(dh, b.y1 - pad);
      }
      const px0 = sx + u0 / effScale, py0 = sy + v0 / effScale;
      const px1 = sx + u1 / effScale, py1 = sy + v1 / effScale;
      const box = normBox(px0, py0, px1, py1, W, H);
      lines.push({ text: str, box, cx: box[0] + box[2] / 2, cy: box[1] + box[3] / 2, rawVp: [px0, py0, px1, py1] });
    }
    return lines;
  };

  // Structured 5-Stage Raster CAD Blueprint Extraction Pipeline (Title/Rev/TolTable + Main OCR + TechNotes + 90deg Vertical + Balloons)
  const runStructuredRasterCADOCR = async (srcCanvas, pageNo, existingItems = [], doEnhance = false, vecHints = null) => {
    let workCanvas = srcCanvas;
    let cloned = false;
    if (doEnhance && typeof srcCanvas.getContext === 'function') {
      workCanvas = document.createElement('canvas');
      workCanvas.width = srcCanvas.width;
      workCanvas.height = srcCanvas.height;
      workCanvas.getContext('2d').drawImage(srcCanvas, 0, 0);
      enhanceBlueprintCanvas(workCanvas, { sharpen: 0.9, whitenBg: true });
      cloned = true;
    }
    const W = workCanvas.width, H = workCanvas.height;
    const srcTag = doEnhance ? '增强OCR' : 'OCR';
    const out = [];
    let seq = existingItems.length;
    const pushStructured = (category, label, value, box) => {
      const val = cleanOcrEngineeringText(value);
      if (!val) return null;
      const it = {
        id: `${srcTag}-${pageNo}-${++seq}`,
        label, value: val, category,
        box, page: pageNo, review: true, source: srcTag
      };
      out.push(it);
      return it;
    };

    const regionsMeta = { titleBlock: null, revisionTable: null, variantTable: null };

    // Stage R1-A: Bottom-Right Title Block (integer scale = 2 on low-res, 1 on >=2400px to avoid nearest-neighbor aliasing)
    progress(`第 ${pageNo}/${pages} 页 · 精切识别标题栏与图号区`, (pageNo - 0.88) / pages);
    const tbScale = W < 2200 ? 2 : 1;
    const cellScale = W < 2200 ? 3 : 2;
    const tbRect = [0.78, 0.56, 0.985, 0.972];
    const tbThin = W >= 3600 ? 1 : 0;
    const tbLines = await ocrSubRegion(workCanvas, tbRect, { scale: tbScale, psm: 11, enhance: doEnhance, thin: tbThin });
    const hasTitleAnchor = tbLines.some(l => /PART\s*NAME|SCALE|CODE|SIZE|MATERIAL|ANGLE|图号|零件|比例|材料|NINGBO|JINGCHENG/i.test(l.text));
    if (hasTitleAnchor) {
      regionsMeta.titleBlock = [0.785, 0.57, 0.195, 0.395];
      const compHit = tbLines.find(l => /JINGCHENG|NINGBO|精成/i.test(l.text));
      if (compHit) pushStructured('基本信息', '公司名称', compHit.text, compHit.box);
      const findBelow = (anchor, rx = 0.055, dyMax = 0.048, filterFn = () => true) =>
        tbLines
          .filter(o => o !== anchor && o.cy > anchor.cy + 0.004 && o.cy - anchor.cy <= dyMax &&
            Math.abs(o.cx - anchor.cx) <= rx && !isBoilerplateLine(o.text) && filterFn(o.text))
          .sort((a, b) => (a.cy - anchor.cy) + Math.abs(a.cx - anchor.cx) * 0.5)[0];

      // Part Name
      const pnAnchor = tbLines.find(l => /PART\s*NAME|零件名称|品名/i.test(l.text));
      const pnHit = (pnAnchor && findBelow(pnAnchor, 0.065, 0.045, t => /[\u4e00-\u9fff]{2,}|[A-Za-z]{4,}/.test(t) && !/WEIGHT|MATERIAL|SCALE|CODE|SIZE|CAD|ANGLE/i.test(t))) ||
        tbLines.find(l => l.cy > 0.81 && l.cy < 0.865 && l.cx < 0.885 && /[\u4e00-\u9fff]{2,}/.test(l.text));
      if (pnHit) pushStructured('基本信息', '零件名称', pnHit.text, pnHit.box);

      // Weight
      const wtHit = tbLines.find(l => /\b\d+(?:\.\d+)?\s*(?:g|kg)\b/i.test(l.text) && l.cy > 0.80 && l.cy < 0.87);
      if (wtHit) pushStructured('基本信息', '重量', wtHit.text.match(/\d+(?:\.\d+)?\s*(?:g|kg)/i)[0], wtHit.box);

      // Material (strictly inside MATERIAL column x > 0.895, ignore WEIGHT/g misreads like "ug")
      const matAnchor = tbLines.find(l => /\bMATERIAL\b|材料/i.test(l.text) && l.cy > 0.78 && l.cy < 0.88);
      const matHit = matAnchor && tbLines
        .filter(o => o !== matAnchor && o.cx > 0.898 && o.cy > matAnchor.cy + 0.005 && o.cy - matAnchor.cy <= 0.032 &&
          /[A-Z0-9\u4e00-\u9fff]{2,}/.test(o.text) && !/^[a-z]{1,3}$/.test(o.text) && !/CAD|DRAWING|CODE|SCALE|SIZE|MODIFIED|WEIGHT/i.test(o.text))
        .sort((a, b) => a.cy - b.cy)[0];
      if (matHit) pushStructured('基本信息', '材料牌号', matHit.text, matHit.box);

      // Scale
      const scHit = tbLines.find(l => /^\d+\s*:\s*\d+$/.test(l.text.replace(/\s+/g, '')) && l.cy > 0.85 && l.cy < 0.91);
      if (scHit) pushStructured('基本信息', '图纸比例', scHit.text.replace(/\s+/g, ''), scHit.box);

      // Sign-off & CAD template macro placeholders (DRAWN / CHECKED / APPROVED & DATE row)
      const normMacro = (rawStr, kind) => {
        const c = String(rawStr || '').replace(/\s+/g, '').toUpperCase();
        if (!c) return '';
        if (kind === 'SH' && /^[#H]?SH[#HR]?$|^[#H]?[S5][H#][#HR]?$/.test(c)) return '#SH#';
        if (kind === 'PZ' && /^[#H]?PZ[#HR]?$|^[#H]?P[Z2][#HR]?$/.test(c)) return '#PZ#';
        if (kind === 'SHRQ' && /^[#H]?S[HE]R[QO][#HFE]?$/.test(c)) return '#SHRQ#';
        if (kind === 'PZRQ' && /^[#H]?P[ZT2]R[QOGN][#HFE]?$/.test(c)) return '#PZRQ#';
        return /^#[A-Z0-9_]+#$/.test(c) ? c : '';
      };
      const signThin = W >= 3600 ? 1 : 0;
      const signScale = W >= 3600 ? 1 : cellScale;
      const readMacroCell = async (rect, kind) => {
        let r = (await ocrSubRegion(workCanvas, rect, { scale: signScale, psm: 7, enhance: false, thin: signThin, whitelist: '#ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789' })).map(x => x.text).join('');
        let v = normMacro(r, kind);
        if (!v && signThin > 0) {
          r = (await ocrSubRegion(workCanvas, rect, { scale: 2, psm: 7, enhance: false, thin: 1, whitelist: '#ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789' })).map(x => x.text).join('');
          v = normMacro(r, kind);
        }
        return v;
      };
      const shVal = await readMacroCell([0.869, 0.728, 0.903, 0.750], 'SH');
      const pzVal = await readMacroCell([0.944, 0.728, 0.974, 0.750], 'PZ');
      const dDateRaw = (await ocrSubRegion(workCanvas, [0.822, 0.761, 0.864, 0.783], { scale: signScale, psm: 7, enhance: false, thin: signThin, whitelist: '0123456789.-/' })).map(x => x.text).join('');
      const shrqVal = await readMacroCell([0.869, 0.761, 0.903, 0.783], 'SHRQ');
      const pzrqVal = await readMacroCell([0.944, 0.761, 0.974, 0.783], 'PZRQ');
      if (shVal) pushStructured('基本信息', '审核栏', shVal, [0.869, 0.728, 0.034, 0.022]);
      if (pzVal) pushStructured('基本信息', '批准栏', pzVal, [0.944, 0.728, 0.030, 0.022]);
      const dDateM = dDateRaw.match(/20\d{2}[.\-/]\d{1,2}[.\-/]\d{1,2}/);
      if (dDateM) pushStructured('基本信息', '制图日期', dDateM[0], [0.822, 0.761, 0.042, 0.022]);
      if (shrqVal) pushStructured('基本信息', '审核日期栏', shrqVal, [0.869, 0.761, 0.034, 0.022]);
      if (pzrqVal) pushStructured('基本信息', '批准日期栏', pzrqVal, [0.944, 0.761, 0.030, 0.022]);

      // Part Code (cell-targeted alphanumeric whitelist OCR below CODE avoids border line occlusion)
      const codeAnchor = tbLines.find(l => /\bCODE\b|零件编码/i.test(l.text));
      let codeHit = (codeAnchor && findBelow(codeAnchor, 0.055, 0.045, t => /^\d{5,}[A-Z]{1,2}$/i.test(t.replace(/\s+/g, '')))) ||
        tbLines.find(l => l.cx > 0.89 && l.cy > 0.86 && l.cy < 0.915 && /^\d{5,}[A-Z]{1,2}$/i.test(l.text.replace(/\s+/g, '')));
      if (!codeHit) {
        const codeCell = await ocrSubRegion(workCanvas, [0.908, 0.870, 0.973, 0.896], { scale: signScale, psm: 7, enhance: false, thin: signThin, whitelist: '0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ-' });
        const rawCode = codeCell.map(x => x.text.replace(/[^A-Z0-9\-]/gi, '')).join('').toUpperCase();
        // Fix trailing bold 'A' misread as '4' in 6-digit JC part codes like 3092114 -> 309211A
        const fixedCode = /^\d{6}4$/.test(rawCode) ? rawCode.slice(0, 6) + 'A' : rawCode;
        const cm = fixedCode.match(/([A-Z]{0,2}\d{5,}[A-Z0-9\-]*)/i);
        if (cm) codeHit = { text: cm[1].toUpperCase(), box: [0.908, 0.870, 0.065, 0.026] };
      }
      if (codeHit) pushStructured('基本信息', '零件编码', codeHit.text.replace(/\s+/g, ''), codeHit.box);

      // Sheet Size (A0~A4)
      let szHit = tbLines.find(l => /\b(A[0-4])\b/.test(l.text) && l.cy > 0.77 && l.cy < 0.84);
      if (!szHit) {
        const szCell = await ocrSubRegion(workCanvas, [0.946, 0.796, 0.972, 0.816], { scale: cellScale, psm: 7, enhance: doEnhance, whitelist: 'A01234' });
        const sm = szCell.map(x => x.text).join('').match(/(A[0-4])/i);
        if (sm) szHit = { text: sm[1].toUpperCase(), box: [0.946, 0.796, 0.024, 0.018] };
      }
      if (szHit) pushStructured('基本信息', '图幅', szHit.text.match(/(A[0-4])/i)[1].toUpperCase(), szHit.box);

      // Projection
      const projHit = tbLines.find(l => /3RD\s*ANGLE|FIRST\s*ANGLE|AS\s*1100|第[13一三]角法/i.test(l.text));
      if (projHit) pushStructured('基本信息', '视角投影', projHit.text, projHit.box);

      // 2D & 3D Revision (cell-targeted read of bottom-right revision grid with digit whitelist + stroke thinning)
      const revNums = tbLines
        .filter(l => l.cx > 0.92 && l.cy > 0.895 && /^\d\.\d$/.test(l.text.replace(/\s+/g, '')))
        .sort((a, b) => a.cy - b.cy);
      if (revNums.length >= 2) {
        pushStructured('基本信息', '3D版本', revNums[0].text.replace(/\s+/g, ''), revNums[0].box);
        pushStructured('基本信息', '二维图版本', revNums[revNums.length - 1].text.replace(/\s+/g, ''), revNums[revNums.length - 1].box);
      } else {
        const rev3Cell = await ocrSubRegion(workCanvas, [0.9325, 0.909, 0.9535, 0.935], { scale: 2, psm: 7, enhance: false, thin: signThin, whitelist: '0123456789.' });
        const rev2Cell = await ocrSubRegion(workCanvas, [0.9325, 0.944, 0.9535, 0.964], { scale: 2, psm: 7, enhance: false, thin: signThin, whitelist: '0123456789.' });
        const r3 = rev3Cell.map(x => x.text.replace(/[^0-9.]/g, '')).join('').match(/(\d(?:\.\d|\d)?)/);
        const r2 = rev2Cell.map(x => x.text.replace(/[^0-9.]/g, '')).join('').match(/(\d(?:\.\d|\d)?)/);
        const normRev = v => (/^\d{2}$/.test(v) ? `${v[0]}.${v[1]}` : v);
        if (r3) pushStructured('基本信息', '3D版本', normRev(r3[1]), [0.9325, 0.909, 0.021, 0.026]);
        if (r2 && (r2[1].length >= 2 || r2[1].includes('.'))) pushStructured('基本信息', '二维图版本', normRev(r2[1]), [0.9325, 0.944, 0.021, 0.020]);
        else if (revNums.length === 1) pushStructured('基本信息', '二维图版本', revNums[0].text.replace(/\s+/g, ''), revNums[0].box);
      }
    }

    // Stage R1-B: Top-Right Drawing No. & Revision Table
    const revRect = [0.775, 0.025, 0.985, 0.41];
    const revLines = await ocrSubRegion(workCanvas, revRect, { scale: tbScale, psm: 11, enhance: doEnhance });
    let dwgHit = revLines.find(l => /\b(DW\d{5,}[A-Z0-9\-]*)\b/i.test(l.text));
    if (!dwgHit) {
      const dwgCell = await ocrSubRegion(workCanvas, [0.922, 0.045, 0.974, 0.064], { scale: W >= 3600 ? 1 : cellScale, psm: 7, enhance: false, thin: W >= 3600 ? 1 : 0, whitelist: '0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ-' });
      const dm = dwgCell.map(x => x.text.replace(/\s+/g, '')).join('').match(/(DW[A-Z0-9\-]{5,})/i);
      if (dm) dwgHit = { text: dm[1].toUpperCase(), box: [0.922, 0.045, 0.052, 0.019] };
    }
    if (dwgHit) {
      pushStructured('基本信息', '图纸编号', dwgHit.text.match(/(DW[A-Z0-9\-]{5,})/i)[1].toUpperCase(), dwgHit.box);
      regionsMeta.revisionTable = [0.785, 0.032, 0.192, 0.36];
    }
    // Extract revision rows with version + date/description (fallback to row-sliced grid OCR if dense lines occluded table)
    const revRowMap = new Map();
    for (const l of revLines) {
      if (l.cy < 0.072) continue;
      const rowKey = Math.round(l.cy * 42);
      if (!revRowMap.has(rowKey)) revRowMap.set(rowKey, []);
      revRowMap.get(rowKey).push(l);
    }
    let latestRevFromTable = '';
    let revRowsAdded = 0;
    for (const [, row] of [...revRowMap.entries()].sort((a, b) => a[0] - b[0])) {
      row.sort((a, b) => a.cx - b.cx);
      const joined = row.map(x => x.text).join(' ').trim();
      const vm = joined.match(/\b(\d\.\d)\b/);
      const dm = joined.match(/\b(20\d{2}[.\-/]\d{1,2}[.\-/]\d{1,2}|\d{6,8})\b/);
      if (vm && (dm || /[\u4e00-\u9fff]{2,}/.test(joined))) {
        latestRevFromTable = vm[1];
        revRowsAdded++;
        const b = row.reduce((acc, x) => [
          Math.min(acc[0], x.box[0]), Math.min(acc[1], x.box[1]),
          Math.max(acc[2], x.box[0] + x.box[2]), Math.max(acc[3], x.box[1] + x.box[3])
        ], [1, 1, 0, 0]);
        pushStructured('版本记录', `版本 ${vm[1]}`, joined, [b[0], b[1], b[2] - b[0], b[3] - b[1]]);
      }
    }
    if (revRowsAdded < 2 && regionsMeta.titleBlock) {
      // Slice top-right revision table rows directly along horizontal grid bands (handles bold stroke-outlined PDFs)
      const seenVers = new Set(out.filter(i => i.category === '版本记录').map(i => i.label));
      const rowBands = [];
      if (vecHints?.hLines?.length && vecHints.vpW && vecHints.vpH) {
        const rH = mergeSegments(vecHints.hLines.filter(h => (h.x1 - h.x0) >= 5.5 && h.x0 > 0.77 * vecHints.vpW && h.x1 > 0.92 * vecHints.vpW && h.y > 0.070 * vecHints.vpH && h.y < 0.28 * vecHints.vpH), true);
        for (let k = 0; k + 1 < rH.length && rowBands.length < 8; k++) {
          const y0 = rH[k].y / vecHints.vpH, y1 = rH[k + 1].y / vecHints.vpH;
          if (y1 - y0 >= 0.011 && y1 - y0 <= 0.030) rowBands.push([y0 + 0.0012, y1 - 0.0012]);
        }
      }
      if (!rowBands.length) {
        for (let k = 0; k < 6; k++) rowBands.push([0.078 + k * 0.0168, 0.092 + k * 0.0168]);
      }
      const rThin = W >= 3600 ? 1 : 0;
      let emptyStreak = 0;
      for (const [ry0, ry1] of rowBands) {
        const vCell = await ocrSubRegion(workCanvas, [0.812, ry0, 0.835, ry1], { scale: 2, psm: 7, enhance: false, thin: rThin, whitelist: '0123456789.' });
        const vRaw = vCell.map(x => x.text.replace(/[^0-9.]/g, '')).join('');
        const vm = vRaw.match(/^(\d\.\d|\d{2})$/);
        if (!vm) {
          emptyStreak++;
          if (emptyStreak >= 2 && revRowsAdded > 0) break;
          continue;
        }
        emptyStreak = 0;
        const ver = /^\d{2}$/.test(vm[1]) ? `${vm[1][0]}.${vm[1][1]}` : vm[1];
        latestRevFromTable = ver;
        if (seenVers.has(`版本 ${ver}`)) continue;
        seenVers.add(`版本 ${ver}`);
        const chCell = await ocrSubRegion(workCanvas, [0.854, ry0, 0.919, ry1], { scale: 2, psm: 6, enhance: false, thin: rThin });
        const dtCell = await ocrSubRegion(workCanvas, [0.960, ry0, 0.976, ry1], { scale: 2, psm: 7, enhance: false, thin: rThin, whitelist: '0123456789.' });
        const chTxt = chCell.map(x => x.text).join(' ').trim();
        const dtTxt = dtCell.map(x => x.text).join('').trim();
        revRowsAdded++;
        pushStructured('版本记录', `版本 ${ver}`, [dtTxt, chTxt || `修订行 ${ver}`].filter(Boolean).join(' · '), [0.793, ry0, 0.183, ry1 - ry0]);
      }
    }
    if (latestRevFromTable && !out.some(i => i.category === '基本信息' && (i.label === '二维图版本' || i.label === '版本'))) {
      pushStructured('基本信息', '二维图版本', latestRevFromTable, [0.9325, 0.944, 0.021, 0.020]);
    }

    // Stage R1-C: Top-Right General Tolerance Table (e.g. 普通尺寸允许差)
    const tolRect = [0.61, 0.028, 0.795, 0.20];
    const tolLines = await ocrSubRegion(workCanvas, tolRect, { scale: W < 2200 ? 2 : 1, psm: 6, enhance: doEnhance, thin: tbThin });
    const tolJoined = tolLines.map(l => l.text).join(' ');
    if (/普通尺寸|尺寸分类|尺寸允许|一般公差|未注公差/.test(tolJoined)) {
      const tolColLines = await ocrSubRegion(workCanvas, [0.715, 0.088, 0.785, 0.175], { scale: 2, psm: 6, enhance: false });
      const colClean = tolColLines.map(l => l.text.replace(/[+£t干]/g, '±')).join(' ');
      const pms = [...(colClean + ' ' + tolJoined).matchAll(/±\s*(\d+(?:\.\d+)?)/g)].map(m => `±${m[1]}`);
      const uniqPms = [...new Set(pms)];
      const summary = uniqPms.length
        ? `普通尺寸允许差（注塑成型）：${uniqPms.join(' / ')}`
        : tolJoined;
      pushStructured('技术要求', '未注公差表', summary, [0.625, 0.035, 0.16, 0.145]);
    }

    // Stage R2: Full-Page Horizontal Tiled OCR on Main Drawing (excluding borders & parsed title/rev/tol zones)
    const { worker, PSM } = await ensureOCR();
    await worker.setParameters({ tessedit_pageseg_mode: PSM.SPARSE_TEXT, tessedit_char_whitelist: '', preserve_interword_spaces: '1' });
    const tiles = tileStarts(H, 1850, 650).flatMap(y => tileStarts(W, 1850, 650).map(x => ({ x, y })));
    const mainItems = [];
    let techAnchor = null;

    const inParsedCorner = b => {
      const cx = b[0] + b[2] / 2, cy = b[1] + b[3] / 2;
      if (regionsMeta.titleBlock && cx > 0.78 && cy > 0.56) return true;
      if (regionsMeta.revisionTable && cx > 0.775 && cy < 0.41) return true;
      if (tolLines.length && /普通尺寸|尺寸分类|尺寸允许/.test(tolJoined) && cx > 0.62 && cx < 0.79 && cy < 0.19) return true;
      return false;
    };

    for (const [i, { x, y }] of tiles.entries()) {
      progress(`第 ${pageNo}/${pages} 页 · 主图水平切片 OCR (${i + 1}/${tiles.length})`, (pageNo - 0.72 + (i / tiles.length) * 0.35) / pages);
      const tile = document.createElement('canvas');
      tile.width = Math.min(1850, W - x);
      tile.height = Math.min(1850, H - y);
      tile.getContext('2d').drawImage(workCanvas, x, y, tile.width, tile.height, 0, 0, tile.width, tile.height);
      ocrCallCount++;
      const { data } = await worker.recognize(tile, {}, { blocks: true, text: true });
      for (const block of data.blocks ?? []) for (const para of block.paragraphs ?? []) for (const line of para.lines ?? []) {
        const str = cleanOcrEngineeringText(line.text);
        if (!str) continue;
        const b = line.bbox;
        const clipped = (x > 0 && b.x0 < 4) || (y > 0 && b.y0 < 4) || (x + tile.width < W && b.x1 > tile.width - 4) || (y + tile.height < H && b.y1 > tile.height - 4);
        const vpBox = [x + b.x0, y + b.y0, x + b.x1, y + b.y1];
        const box = normBox(vpBox[0], vpBox[1], vpBox[2], vpBox[3], W, H);
        if (isBorderOrOcrJunk(str, box) || isBoilerplateLine(str)) continue;
        if (inParsedCorner(box)) continue;
        if (existingItems.some(f => f.box && sameRegion(f.box, box, 0.45))) continue;

        if (!techAnchor && /^技术要求|GENERAL\s*NOTES/i.test(str)) {
          techAnchor = box;
        }
        const existingIdx = mainItems.findIndex(f => sameRegion(f.box, box, 0.48) && (cleanKey(f.value).includes(cleanKey(str)) || cleanKey(str).includes(cleanKey(f.value))));
        if (existingIdx >= 0) {
          if (!clipped && cleanKey(str).length > cleanKey(mainItems[existingIdx].value).length) {
            mainItems[existingIdx] = makeItem(str, vpBox, W, H, pageNo, srcTag, ++seq);
            delete mainItems[existingIdx]._vp;
          }
          continue;
        }
        const it = makeItem(str, vpBox, W, H, pageNo, srcTag, ++seq);
        delete it._vp;
        mainItems.push(it);
      }
      tile.width = tile.height = 0;
    }

    // Stage R3: High-Res 2.6x Technical Requirements Paragraph Block OCR (PSM 6)
    let techRegionBox = null;
    if (!techAnchor) {
      const firstNote = mainItems.find(it => it.box && it.box[1] > 0.62 && it.box[0] > 0.35 && it.box[0] < 0.72 && /^[12]\s*[、.\\]|技术要求|无指示尺寸/.test(it.value));
      if (firstNote) techAnchor = [firstNote.box[0], Math.max(0.62, firstNote.box[1] - 0.025), firstNote.box[2], firstNote.box[3]];
    }
    if (techAnchor) {
      progress(`第 ${pageNo}/${pages} 页 · 2.6× 高清精读《技术要求》段落`, (pageNo - 0.32) / pages);
      const tx0 = Math.max(0.04, techAnchor[0] - 0.015);
      const ty0 = Math.max(0.04, techAnchor[1] - 0.012);
      const tx1 = Math.min(regionsMeta.titleBlock ? 0.785 : 0.96, techAnchor[0] + 0.36);
      const ty1 = 0.965;
      techRegionBox = [tx0, ty0, tx1, ty1];
      const tnLines = await ocrSubRegion(workCanvas, techRegionBox, { scale: W < 2200 ? 2 : 1, psm: 6, enhance: doEnhance });
      const clauses = [];
      for (const ln of tnLines) {
        let t = ln.text.replace(/^(\d+)\s*[\\,，.．、]\s*/, '$1、');
        if (!t || /^技术要求\s*[,，:：.]?$/i.test(t) || isBorderOrOcrJunk(t, ln.box)) continue;
        // Handle "8 注塑材料..." missing punctuation after leading clause number
        t = t.replace(/^(\d{1,2})\s+([\u4e00-\u9fff])/, '$1、$2');
        const startsClause = /^\d{1,2}、/.test(t);
        if (startsClause || !clauses.length) {
          clauses.push({ text: t, box: [...ln.box] });
        } else {
          const prev = clauses[clauses.length - 1];
          prev.text = tidyText(prev.text + t);
          const x0 = Math.min(prev.box[0], ln.box[0]), y0 = Math.min(prev.box[1], ln.box[1]);
          const x1 = Math.max(prev.box[0] + prev.box[2], ln.box[0] + ln.box[2]);
          const y1 = Math.max(prev.box[1] + prev.box[3], ln.box[1] + ln.box[3]);
          prev.box = [x0, y0, x1 - x0, y1 - y0];
        }
      }
      if (clauses.length >= 2) {
        // Remove fragmented Stage R2 items inside techRegionBox and insert clean assembled clauses
        for (let k = mainItems.length - 1; k >= 0; k--) {
          const b = mainItems[k].box;
          if (!b) continue;
          const cx = b[0] + b[2] / 2, cy = b[1] + b[3] / 2;
          if (cx >= tx0 - 0.008 && cx <= tx1 + 0.008 && cy >= ty0 - 0.008 && cy <= ty1 + 0.008) {
            mainItems.splice(k, 1);
          }
        }
        const derivedMats = [];
        for (const cl of clauses) {
          pushStructured('技术要求', '要求原文', cl.text, cl.box);
          const m1 = cl.text.match(/(?:端子|本体|基材|主体)材料\s*[:：]?\s*([A-Za-z0-9\-+%]+(?:\s*[\u4e00-\u9fff]{0,4})?)/);
          const m2 = cl.text.match(/(?:注塑|塑胶|塑料|橡胶|密封)材料\s*[:：]?\s*([A-Za-z0-9\-+%]+(?:\s*[\u4e00-\u9fff]{0,4})?)/);
          if (m1) derivedMats.push(m1[1].trim());
          if (m2) derivedMats.push(m2[1].trim());
        }
        // If Title Block MATERIAL cell was blank (multi-material assembly), synthesize Material from Tech Notes!
        if (derivedMats.length && !out.some(i => i.category === '基本信息' && i.label === '材料牌号')) {
          pushStructured('基本信息', '材料牌号', [...new Set(derivedMats)].join(' / ') + ' (源自技术要求)', clauses[clauses.length - 1].box);
        }
      }
    }

    // Stage R4: +90deg Clockwise Rotated Vertical Dimension Scan on Main Views
    progress(`第 ${pageNo}/${pages} 页 · 旋转 90° 扫描竖排尺寸与公差`, (pageNo - 0.16) / pages);
    const vertZones = [
      [0.036, 0.04, 0.44, 0.955],
      [0.40, 0.04, 0.775, techRegionBox ? Math.max(0.55, techRegionBox[1] - 0.008) : 0.955]
    ];
    for (const vz of vertZones) {
      const vLines = await ocrSubRegion(workCanvas, vz, { scale: W < 2200 ? 2 : 1, psm: 11, rotate: 1, enhance: doEnhance });
      for (const vl of vLines) {
        const s = vl.text;
        if (!s || isBorderOrOcrJunk(s, vl.box) || inParsedCorner(vl.box)) continue;
        // Skip anything overlapping Tech Notes
        if (techRegionBox) {
          const cx = vl.box[0] + vl.box[2] / 2, cy = vl.box[1] + vl.box[3] / 2;
          if (cx >= techRegionBox[0] && cx <= techRegionBox[2] && cy >= techRegionBox[1] && cy <= techRegionBox[3]) continue;
        }
        // Keep vertical items that are clearly dimensions, tolerances, balloons, or roughness
        const isVertBalloon = /^[【\[(\s]*\d{1,2}[】\])]$/.test(s);
        const isVertDim = /^(?:\d+\s*[-×x]\s*)?[⌀ØΦRrMm]?\d+(?:\.\d+)?(?:\s*(?:±\s*\d+(?:\.\d+)?|[+\-−]\d+(?:\.\d+)?\s*[/\s]*[+\-−]\d+(?:\.\d+)?|[A-Za-z]{1,2}\d{1,2}|°|MAX|min))?$/i.test(s) ||
          /^(?:Ra|Rz)\s*\d+(?:\.\d+)?$/i.test(s);
        if (!isVertBalloon && !isVertDim) continue;
        // Avoid duplicating horizontal items already captured in the exact same region
        if (mainItems.some(f => f.box && sameRegion(f.box, vl.box, 0.42))) continue;
        if (out.some(f => f.box && sameRegion(f.box, vl.box, 0.42))) continue;
        const it = makeItem(s, vl.rawVp, W, H, pageNo, srcTag, ++seq);
        delete it._vp;
        mainItems.push(it);
      }
    }

    // Stage R4.5: Normalize OCR-misread flatness frames (e.g. "±7|0.15" -> "▱ 0.15") and inject vector GD&T frames if available
    for (const it of mainItems) {
      const fm = String(it.value || '').trim().match(/^[±+]\s*7\s*\|\s*(\d+(?:\.\d+)?)$/);
      if (fm) {
        it.category = '尺寸与公差';
        it.label = '平面度';
        it.value = `▱ ${fm[1]}`;
      }
    }
    if (vecHints?.vec && vecHints.vpW && vecHints.vpH) {
      const ocrDigitsFromWork = async (vpBox, rotate = 0) => {
        const nr = normBox(vpBox[0], vpBox[1], vpBox[2], vpBox[3], vecHints.vpW, vecHints.vpH);
        const res = await ocrSubRegion(workCanvas, [nr[0], nr[1], nr[0] + nr[2], nr[1] + nr[3]], { scale: 2, psm: 7, rotate, enhance: false, whitelist: '0123456789.' });
        return res.map(x => x.text).join('').replace(/[^0-9.]/g, '').replace(/^\.+|\.+$/g, '');
      };
      const vecGdt = await parseGDTFrames([], vecHints.vec, workCanvas, vecHints.vpW, vecHints.vpH, pageNo, ocrDigitsFromWork);
      for (const g of vecGdt) {
        const gBox = normBox(g.vpBox[0], g.vpBox[1], g.vpBox[2], g.vpBox[3], vecHints.vpW, vecHints.vpH);
        // Replace any garbled OCR fragment overlapping this vector GD&T frame
        for (let k = mainItems.length - 1; k >= 0; k--) {
          if (mainItems[k].box && sameRegion(mainItems[k].box, gBox, 0.35)) mainItems.splice(k, 1);
        }
        mainItems.push({
          id: `${srcTag}-${pageNo}-${++seq}`,
          label: g.kind, value: g.val, category: '尺寸与公差',
          box: gBox, page: pageNo, review: true, source: srcTag
        });
      }
    }

    // Stage R5: Raster Inspection Balloon Detection & Pairing (fixes [23] / (26) / 【71 misreads!)
    const allDimTargets = mainItems.filter(it => it.category === '尺寸与公差' && it.box && !/^[【\[(\s]*\d{1,2}[】\])1]$/.test(it.value.trim()));
    const balloonIdxSet = new Set();
    const boxEdgeDistNorm = (a, b) => {
      const dx = Math.max(0, Math.max(a[0] - (b[0] + b[2]), b[0] - (a[0] + a[2])));
      const dy = Math.max(0, Math.max(a[1] - (b[1] + b[3]), b[1] - (a[1] + a[3])));
      return Math.hypot(dx, dy);
    };
    const claimedTargets = new Set();

    mainItems.forEach((it, idx) => {
      const v = String(it.value || '').trim();
      const bm = v.match(/^(?:【\s*(\d{1,2})\s*[】\]1]|[\[(]\s*(\d{1,2})\s*[\])]|(\d{1,2})\s*[】\]])?$/);
      const bNumStr = bm ? (bm[1] || bm[2] || bm[3]) : null;
      if (!bNumStr || !it.box) return;
      const bNum = parseInt(bNumStr, 10);
      if (bNum < 1 || bNum > 99) return;
      // Only treat [N] / (N) as inspection balloon if directly adjacent to an UNCLAIMED dimension/GD&T target within 0.042 normalized distance
      let best = null, bestD = Infinity;
      for (const tgt of allDimTargets) {
        if (tgt === it || claimedTargets.has(tgt)) continue;
        const d = boxEdgeDistNorm(it.box, tgt.box);
        if (d < bestD) { bestD = d; best = tgt; }
      }
      if (best && bestD <= 0.042) {
        claimedTargets.add(best);
        balloonIdxSet.add(idx);
        if (!best.label.includes(`【${bNum}】`)) {
          best.label = best.label.startsWith('【') ? `${best.label}·【${bNum}】` : `【${bNum}】${best.label}`;
        }
        const x0 = Math.min(best.box[0], it.box[0]), y0 = Math.min(best.box[1], it.box[1]);
        const x1 = Math.max(best.box[0] + best.box[2], it.box[0] + it.box[2]);
        const y1 = Math.max(best.box[1] + best.box[3], it.box[1] + it.box[3]);
        best.box = [x0, y0, x1 - x0, y1 - y0];
      }
    });

    const filteredMain = mainItems.filter((_, idx) => !balloonIdxSet.has(idx));
    if (cloned) workCanvas.width = workCanvas.height = 0;
    return { items: [...out, ...filteredMain], regions: regionsMeta };
  };

  try {
    for (let n = 1; n <= pages; n++) {
      progress('读取第 ' + n + ' / ' + pages + ' 页', (n - 1) / pages);
      const page = pdf ? await pdf.getPage(n) : null;
      const vp = page?.getViewport({ scale: 1 });
      const targetMaxPx = (enhanceImage || forceEnhancedOCR) ? 5600 : 5200;
      const scaleMult = (enhanceImage || forceEnhancedOCR) ? 3.2 : 2.7;
      let canvas = page
        ? await renderPage(page, Math.min(targetMaxPx, Math.ceil(Math.max(vp.width, vp.height) * scaleMult)))
        : document.createElement('canvas');
      let pageVec = null;

      if (!page) {
        const ratio = Math.min(1, 6000 / Math.max(img.naturalWidth, img.naturalHeight));
        canvas.width = Math.max(1, Math.round(img.naturalWidth * ratio));
        canvas.height = Math.max(1, Math.round(img.naturalHeight * ratio));
        const ctx = canvas.getContext('2d');
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(0, 0, canvas.width, canvas.height);
        ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
      }

      if (page) {
        const W = vp.width, H = vp.height;
        const vec = await extractVectors(page, vp);
        pageVec = vec;
        const tokenStats = {};
        const tokens = await extractTokens(page, vp, vec, tokenStats);
        const qDiag = diagnosePageQuality(canvas, tokens, vec, tokenStats);

        if (tokens.length > 0 && !forceEnhancedOCR) {
          if (enhanceImage) enhanceBlueprintCanvas(canvas, { sharpen: 0.85, whitenBg: true });
          progress('第 ' + n + ' / ' + pages + ' 页 · 解析图纸结构与公差', (n - 0.65) / pages);

          const ocrTextCrop = async (vpBox, psm = 6) => {
            try {
              ocrCallCount++;
              const { worker } = await ensureOCR();
              await worker.setParameters({ tessedit_pageseg_mode: String(psm), tessedit_char_whitelist: '', preserve_interword_spaces: '1' });
              const { canvas: c } = cropFromCanvas(canvas, vpBox, W, H, { pad: 16 });
              const { data } = await worker.recognize(c, {}, { blocks: true, text: true });
              c.width = c.height = 0;
              return data.text || '';
            } catch (e) { ocrError = e; return ''; }
          };

          const ocrLinesCrop = async (vpBox, masks = [], psm = 6) => {
            try {
              ocrCallCount++;
              const { worker } = await ensureOCR();
              await worker.setParameters({ tessedit_pageseg_mode: String(psm), tessedit_char_whitelist: '', preserve_interword_spaces: '1' });
              const { canvas: c, sx, sy, pad, scaleX, scaleY } = cropFromCanvas(canvas, vpBox, W, H, { pad: 18, masks });
              const { data } = await worker.recognize(c, {}, { blocks: true, text: true });
              c.width = c.height = 0;
              const out = [];
              for (const block of data.blocks ?? []) for (const para of block.paragraphs ?? []) for (const line of para.lines ?? []) {
                const str = tidyText(line.text);
                if (!str) continue;
                const b = line.bbox;
                const lx0 = (sx + Math.max(0, b.x0 - pad)) / scaleX;
                const ly0 = (sy + Math.max(0, b.y0 - pad)) / scaleY;
                const lx1 = (sx + Math.max(0, b.x1 - pad)) / scaleX;
                const ly1 = (sy + Math.max(0, b.y1 - pad)) / scaleY;
                out.push({ text: str, vpBox: [lx0, ly0, lx1, ly1], cx: (lx0 + lx1) / 2, cy: (ly0 + ly1) / 2 });
              }
              return out;
            } catch (e) { ocrError = e; return []; }
          };

          const ocrDigitsCrop = async (vpBox, rotate = 0) => {
            try {
              ocrCallCount++;
              const { worker } = await ensureOCR();
              await worker.setParameters({ tessedit_pageseg_mode: '7', tessedit_char_whitelist: '0123456789.', preserve_interword_spaces: '0' });
              const { canvas: c } = cropFromCanvas(canvas, vpBox, W, H, { rotate, pad: 18 });
              const { data } = await worker.recognize(c, {}, { blocks: true, text: true });
              c.width = c.height = 0;
              return (data.text || '').replace(/[^0-9.]/g, '').replace(/^\.+|\.+$/g, '');
            } catch (e) { ocrError = e; return ''; }
          };

          const pageItems = [];
          const varTableInfo = parseVariantTable(tokens, vec, W, H, n, pageItems);
          parseParameterTables(tokens, vec, W, H, n, pageItems);
          const revRegionBox = await parseRevisionTable(tokens, vec, canvas, W, H, n, ocrTextCrop, pageItems);
          progress('第 ' + n + ' / ' + pages + ' 页 · 识别图栏与形位公差', (n - 0.45) / pages);
          const tbRegionBox = await parseTitleBlock(tokens, vec, canvas, W, H, n, (box, masks) => ocrLinesCrop(box, masks, 11), pageItems);
          // Cross-fill "见左上表" placeholders in Title Block from parsed top-left Variant Table
          if (varTableInfo?.variants?.length) {
            const vList = varTableInfo.variants;
            const vNames = [...new Set(vList.map(v => v.partName).filter(Boolean))];
            const vMats = [...new Set(vList.map(v => v.material).filter(Boolean))];
            const vCodes = [...new Set(vList.map(v => v.code).filter(Boolean))];
            const enrichRef = (label, vals) => {
              if (!vals.length) return;
              const it = pageItems.find(x => x.category === '基本信息' && x.label === label);
              if (it && /见左上表|参照左上角表/.test(String(it.value || ''))) {
                it.value = `${vals.join(' / ')}（见左上表）`;
              }
            };
            enrichRef('零件名称', vNames);
            enrichRef('材料牌号', vMats);
            enrichRef('零件编码', vCodes);
          }
          const gdtRaw = await parseGDTFrames(tokens, vec, canvas, W, H, n, ocrDigitsCrop);
          const { balloons, pairTargets } = await parseMainDrawing(tokens, vec, canvas, W, H, n, ocrDigitsCrop, gdtRaw, pageItems);
          progress('第 ' + n + ' / ' + pages + ' 页 · 识别技术要求区域', (n - 0.2) / pages);
          await parseUncoveredStrokeBlocks(vec, tokens, balloons, canvas, W, H, n, (box, masks) => ocrLinesCrop(box, masks, 6), pageItems, pairTargets);
          pairBalloons(balloons, pairTargets, W, H, n, pageItems);

          for (const it of pageItems) delete it._vp;

          // Automatic Pseudo-Vector Scan Rescue: if PDF only had a stray watermark/header token and <3 items extracted, run structured raster OCR!
          let hybridRescued = false;
          if ((qDiag.isPseudoVectorScan || qDiag.hasGarbledFonts) && pageItems.length < 4) {
            try {
              const extraRes = await runStructuredRasterCADOCR(canvas, n, pageItems, true);
              if (extraRes.items.length > 0) {
                pageItems.push(...extraRes.items);
                hybridRescued = true;
              }
            } catch (e) { ocrError = e; }
          }

          const pageOcrItems = pageItems.filter(i => i.source === 'OCR' || i.source === '增强OCR').length;
          const strokesCovered = vec.strokes.filter(s => s.used).length;
          const explicitSheetItem = pageItems.find(it => it.category === '基本信息' && it.label === '图幅' && /^A[0-4]$/i.test(String(it.value || '').trim()));
          // Detect section / detail view labels & local scales (§3.2) from both pageItems & raw tokens
          const viewsDetected = [];
          const seenViews = new Set();
          const viewSrc = [
            ...pageItems.map(it => ({ text: String(it.value || '').trim(), label: String(it.label || ''), box: it.box, id: it.id })),
            ...tokens.map(t => ({ text: String(t.text || '').trim(), label: '', box: t.normBox, id: '' }))
          ];
          for (const src of viewSrc) {
            const combinedView = /^(?:剖面视图|局部放大|向视图)/.test(src.label) ? `${src.label} ${src.text.replace(/^比例\s*/, '')}` : src.text;
            const vm = combinedView.match(/^(?:(剖面?视图\s*)?([A-Z]-[A-Z])|SECTION\s+([A-Z]-[A-Z])|DETAIL\s+([A-Z])|局部放大\s*([A-Z])?|向视图\s*([A-Z])?)(?:\s+(\d+:\d+))?$/i);
            if (!vm || !src.box) continue;
            // Exclude revision table / title block area
            if (src.box[0] > 0.65 && (src.box[1] < 0.25 || src.box[1] > 0.68)) continue;
            const vName = (vm[2] || vm[3] || vm[4] || vm[5] || vm[6] || combinedView).toUpperCase();
            if (seenViews.has(vName)) continue;
            seenViews.add(vName);
            let localScale = vm[7] || null;
            if (!localScale) {
              const nearScale = viewSrc.find(o => o !== src && /^\d+:\d+$/.test(o.text) && o.box &&
                Math.abs((o.box[0] + o.box[2] / 2) - (src.box[0] + src.box[2] / 2)) < 0.08 &&
                Math.abs((o.box[1] + o.box[3] / 2) - (src.box[1] + src.box[3] / 2)) < 0.06);
              if (nearScale) localScale = nearScale.text;
            }
            viewsDetected.push({
              name: vName,
              kind: /DETAIL|局部放大/i.test(combinedView) ? '局部放大视图' : (/向视图/.test(combinedView) ? '向视图' : '剖视图'),
              localScale,
              itemId: src.id || null,
              box: src.box
            });
          }
          preflightPages.push({
            page: n,
            mode: hybridRescued
              ? '伪矢量扫描PDF（已自动切换锐化切片OCR）'
              : (pageOcrItems > 0 ? 'CAD矢量+局部转曲混合PDF' : 'CAD原生矢量PDF'),
            inferredSheet: explicitSheetItem ? explicitSheetItem.value.trim().toUpperCase() : inferSheetSize(W, H),
            textTokens: tokens.length,
            vectorPrimitives: vec.hLines.length + vec.vLines.length + vec.rects.length + vec.circles.length + vec.strokes.length,
            ocrCalls: ocrCallCount,
            ocrItems: pageOcrItems,
            coverageComplete: !ocrError && !hybridRescued && !qDiag.isBlurry,
            qualityDiagnostics: qDiag,
            viewsDetected,
            variantsDetected: varTableInfo?.variants || [],
            regions: {
              titleBlock: tbRegionBox || null,
              revisionTable: revRegionBox || null,
              variantTable: varTableInfo?.box || null
            },
            vectorStats: {
              ...tokenStats,
              dedupedTokens: tokens.length,
              hLines: vec.hLines.length,
              vLines: vec.vLines.length,
              rects: vec.rects.length,
              circles: vec.circles.length,
              slants: vec.slants.length,
              trianglesDetected: vec.triangles.length,
              strokesTotal: vec.strokes.length,
              strokesCovered,
              strokesUncovered: Math.max(0, vec.strokes.length - strokesCovered),
              ocrCalls: ocrCallCount,
              lineStats: vec.lineStats
            }
          });
          results.push(...pageItems);
          canvas.width = canvas.height = 0;
          continue;
        }
      }

      // Structured 5-Stage Raster CAD Pipeline for scanned/bitmap/vector-outlined PDFs or forced CV-enhanced mode
      const isVectorOutlinedPdf = Boolean(page && pageVec && (pageVec.hLines.length + pageVec.vLines.length > 50));
      if (isVectorOutlinedPdf && Math.max(canvas.width, canvas.height) < 3800) {
        // Re-render vector-outlined CAD PDFs at ~4400px so dense bold stroked fonts separate cleanly for OCR
        canvas.width = canvas.height = 0;
        canvas = await renderPage(page, Math.min(4400, Math.ceil(Math.max(vp.width, vp.height) * 5.2)));
      }
      const rasterDiag = diagnosePageQuality(canvas, [], pageVec, {});
      const autoEnhance = Boolean(enhanceImage || forceEnhancedOCR || rasterDiag.isBlurry || rasterDiag.isLowContrast);
      let rasterRegions = null;
      const vecHints = isVectorOutlinedPdf ? { vec: pageVec, hLines: pageVec.hLines, vLines: pageVec.vLines, vpW: vp.width, vpH: vp.height } : null;
      try {
        const rOut = await runStructuredRasterCADOCR(canvas, n, [], autoEnhance, vecHints);
        rasterRegions = rOut.regions;
        results.push(...rOut.items);
      } catch (e) { ocrError = e; }
      const pageSheetItem = results.find(it => it.page === n && it.category === '基本信息' && it.label === '图幅' && /^A[0-4]$/i.test(it.value));
      preflightPages.push({
        page: n,
        mode: isVectorOutlinedPdf
          ? '纯转曲矢量PDF（4K高清+矢量几何辅助结构化OCR）'
          : (page
            ? (autoEnhance ? '栅格扫描PDF（CV锐化+分区定向+90°旋转OCR）' : '纯位图PDF（分区定向+90°旋转结构化OCR）')
            : (autoEnhance ? '图纸图像（CV锐化+分区定向+90°旋转OCR）' : '栅格图纸图像（分区定向+90°旋转OCR）')),
        inferredSheet: pageSheetItem ? pageSheetItem.value.toUpperCase() : (vp ? inferSheetSize(vp.width, vp.height) : `${canvas.width}×${canvas.height}px`),
        textTokens: 0,
        vectorPrimitives: pageVec ? (pageVec.hLines.length + pageVec.vLines.length + pageVec.rects.length + pageVec.circles.length + pageVec.strokes.length) : 0,
        ocrCalls: ocrCallCount,
        coverageComplete: false,
        regions: rasterRegions,
        qualityDiagnostics: rasterDiag
      });
      canvas.width = canvas.height = 0;
    }
  } finally {
    if (ocrState?.worker) await ocrState.worker.terminate();
  }
  if (ocrError && !results.length) throw Error('OCR 未完成：' + (ocrError.message || ocrError));
  const mergedIssues = [...new Set(preflightPages.flatMap(p => p.qualityDiagnostics?.issues || []))];
  const minSharpness = preflightPages.length ? Math.min(...preflightPages.map(p => p.qualityDiagnostics?.sharpnessScore ?? 88)) : 88;
  return {
    items: results,
    warning: ocrError ? 'OCR 未完整完成，已保留可读取内容，可重试识别。' : '',
    preflight: {
      pages: preflightPages,
      primaryMode: preflightPages[0]?.mode || '未知',
      inferredSheet: preflightPages[0]?.inferredSheet || '未知',
      coverageComplete: preflightPages.length > 0 && preflightPages.every(p => p.coverageComplete) && !ocrError,
      qualityDiagnostics: {
        sharpnessScore: minSharpness,
        needsFallback: mergedIssues.length > 0 || results.length < 4,
        isBlurry: preflightPages.some(p => p.qualityDiagnostics?.isBlurry),
        isScanMode: preflightPages.some(p => p.qualityDiagnostics?.isPureScan || p.qualityDiagnostics?.isPseudoVectorScan),
        issues: mergedIssues
      }
    }
  };
}
