/**
 * step-analyzer.js — Zero-Dependency Pure-JS 3D STEP (ISO 10303-21) B-Rep Geometry & DFM Analyzer,
 * Companion DFM Presentation (.pptx / .ppt) Metadata Extractor,
 * 2D / 3D / DFM Three-Source Feature-Level Cross-Check Engine,
 * 3D-to-3D Version Diff Engine, and Interactive 3D CAD / DFM Heatmap Viewer.
 *
 * Works identically in modern browsers (ES Modules) and Node.js 22+.
 */

// --- 1. ISO 10303-21 Unicode String Decoder & Common Helpers ---
export function decodeStepString(str = '') {
  if (!str) return '';
  let s = String(str);
  s = s.replace(/\\X2\\([0-9A-Fa-f]+)\\X0\\/g, (_, hex) => {
    let out = '';
    for (let i = 0; i + 3 < hex.length; i += 4) {
      const code = parseInt(hex.slice(i, i + 4), 16);
      if (!Number.isNaN(code)) out += String.fromCharCode(code);
    }
    return out;
  });
  s = s.replace(/\\X4\\([0-9A-Fa-f]+)\\X0\\/g, (_, hex) => {
    let out = '';
    for (let i = 0; i + 7 < hex.length; i += 8) {
      const cp = parseInt(hex.slice(i, i + 8), 16);
      if (!Number.isNaN(cp)) {
        try { out += String.fromCodePoint(cp); } catch {}
      }
    }
    return out;
  });
  s = s.replace(/\\X\\([0-9A-Fa-f]{2})/g, (_, h) => String.fromCharCode(parseInt(h, 16)));
  return s.replace(/''/g, "'").replace(/[\r\n]+/g, '').trim();
}

function extractStepStrings(body = '') {
  const out = [];
  const re = /'((?:[^']|'')*)'/g;
  let m;
  while ((m = re.exec(body)) !== null) out.push(decodeStepString(m[1]));
  return out;
}

function extractPartCodes(text = '') {
  const s = String(text || '');
  const codes = new Set();
  for (const m of s.matchAll(/(?<![A-Za-z0-9])(?:DW)?\d{5,8}[A-Z]{1,3}(?![A-Za-z0-9])/gi)) {
    codes.add(m[0].toUpperCase());
  }
  return [...codes];
}

function extractIsoDate(text = '') {
  const s = String(text || '');
  let m = s.match(/(20\d{2})[-./年](\d{1,2})[-./月](\d{1,2})/);
  if (m) return `${m[1]}-${m[2].padStart(2, '0')}-${m[3].padStart(2, '0')}`;
  m = s.match(/\b(20\d{2})(0[1-9]|1[0-2])(0[1-9]|[12]\d|3[01])\b/);
  if (m) return `${m[1]}-${m[2]}-${m[3]}`;
  m = s.match(/(?:^|[^\d])(2[0-9])[-./年](0?[1-9]|1[0-2])[-./月](0?[1-9]|[12]\d|3[01])(?:[^\d]|$)/);
  if (m) return `20${m[1]}-${m[2].padStart(2, '0')}-${m[3].padStart(2, '0')}`;
  m = s.match(/(?:^|[-_])(2[0-9])(0[1-9]|1[0-2])(0[1-9]|[12]\d|3[01])(?:\b|[^\d])/);
  if (m) return `20${m[1]}-${m[2]}-${m[3]}`;
  return '';
}

function daysBetweenIso(d1, d2) {
  if (!d1 || !d2) return null;
  const t1 = Date.parse(d1), t2 = Date.parse(d2);
  if (Number.isNaN(t1) || Number.isNaN(t2)) return null;
  return Math.round((t1 - t2) / 86400000);
}

function normMaterialTag(str = '') {
  const s = String(str || '').toUpperCase().replace(/[<>]/g, '');
  const m = s.match(/\b(PBT|PA66|PA6|POM|ABS|PC|PP|PEEK|PPS)[\s+\-]*(?:GF|GB)?\s*(\d{1,2})?\s*%?/i);
  if (!m) return s.trim();
  const base = m[1].toUpperCase();
  const gf = /GF\s*(\d{1,2})/i.exec(s);
  return gf ? `${base}+GF${gf[1]}%` : base;
}

function parseRefIds(str = '') {
  const out = [];
  const re = /#(\d+)/g;
  let m;
  while ((m = re.exec(str)) !== null) out.push(parseInt(m[1], 10));
  return out;
}

function axisLabelFromVec(v) {
  if (!v) return '斜向';
  const ax = Math.abs(v[0]), ay = Math.abs(v[1]), az = Math.abs(v[2]);
  if (ax > 0.96) return 'X轴';
  if (ay > 0.96) return 'Y轴';
  if (az > 0.96) return 'Z轴';
  return '斜向';
}

function normalizeVec(v) {
  const len = Math.hypot(v[0], v[1], v[2]);
  return len > 1e-12 ? [v[0] / len, v[1] / len, v[2] / len] : [0, 0, 1];
}

function dot3(a, b) {
  return a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
}

function cross3(a, b) {
  return [
    a[1] * b[2] - a[2] * b[1],
    a[2] * b[0] - a[0] * b[2],
    a[0] * b[1] - a[1] * b[0]
  ];
}

function orthoBasis(n) {
  const nz = normalizeVec(n);
  const seed = Math.abs(nz[0]) < 0.85 ? [1, 0, 0] : [0, 1, 0];
  const d = dot3(seed, nz);
  const u = normalizeVec([seed[0] - d * nz[0], seed[1] - d * nz[1], seed[2] - d * nz[2]]);
  const v = cross3(nz, u);
  return { u, v, n: nz };
}

function pointToLineDist(pt, lineOrigin, lineDir) {
  const dx = pt[0] - lineOrigin[0], dy = pt[1] - lineOrigin[1], dz = pt[2] - lineOrigin[2];
  const proj = dx * lineDir[0] + dy * lineDir[1] + dz * lineDir[2];
  const rx = dx - proj * lineDir[0], ry = dy - proj * lineDir[1], rz = dz - proj * lineDir[2];
  return Math.hypot(rx, ry, rz);
}

// --- 2. Pure-JS STEP (ISO 10303-21) B-Rep Geometry & DFM Parser ---
export function parseStepModel(input, fileName = 'model.stp') {
  const t0 = typeof performance !== 'undefined' ? performance.now() : Date.now();
  let raw = '';
  let byteSize = 0;
  if (typeof input === 'string') {
    raw = input;
    byteSize = input.length;
  } else if (input instanceof ArrayBuffer) {
    byteSize = input.byteLength;
    raw = new TextDecoder('latin1').decode(new Uint8Array(input));
  } else if (ArrayBuffer.isView(input)) {
    byteSize = input.byteLength;
    raw = new TextDecoder('latin1').decode(input);
  } else {
    throw new Error('不支持的 STEP 输入类型');
  }

  if (!/ISO-10303-21/i.test(raw.slice(0, 512))) {
    throw new Error('文件头不包含 ISO-10303-21 标识，可能不是有效的 STEP (.stp/.step) 文件');
  }

  // Parse HEADER section
  const hdrEnd = raw.indexOf('ENDSEC;');
  const hdrText = hdrEnd > 0 ? raw.slice(0, hdrEnd) : raw.slice(0, 4096);
  const fileNameMatch = hdrText.match(/FILE_NAME\s*\(([\s\S]*?)\)\s*;/i);
  const fnStrs = fileNameMatch ? extractStepStrings(fileNameMatch[1]) : [];
  const schemaMatch = hdrText.match(/FILE_SCHEMA\s*\(\s*\(\s*'([^']+)'/i);
  const schemaRaw = schemaMatch ? schemaMatch[1] : '';
  let apProtocol = 'STEP';
  if (/AUTOMOTIVE_DESIGN|214/i.test(schemaRaw)) apProtocol = 'AP214 (Automotive Design)';
  else if (/AP242|MANAGED_MODEL_BASED_3D/i.test(schemaRaw)) apProtocol = 'AP242 (MBD / PMI)';
  else if (/CONFIG_CONTROL_DESIGN|203/i.test(schemaRaw)) apProtocol = 'AP203 (Mechanical Design)';

  const header = {
    internalFileName: fnStrs[0] || '',
    timeStamp: fnStrs[1] || '',
    isoDate: extractIsoDate(fnStrs[1] || '') || extractIsoDate(fileName),
    author: fnStrs[2] || '',
    organization: fnStrs[3] || '',
    preprocessor: fnStrs[4] || '',
    originatingSystem: fnStrs[5] || '',
    schema: schemaRaw,
    apProtocol
  };

  // Single fast pass over DATA section entities
  const dataStart = raw.indexOf('DATA;', hdrEnd > 0 ? hdrEnd : 0);
  const dataBody = dataStart >= 0 ? raw.slice(dataStart + 5) : raw;

  const points = new Map();         // #id -> [x, y, z]
  const dirs = new Map();           // #id -> [dx, dy, dz]
  const placements = new Map();     // #id -> { ptId, axisId, refId }
  const vertices = new Map();       // #id -> ptId
  const circles = new Map();        // #id -> { plcId, r }
  const edgeCurveMap = new Map();   // #id -> { id, v1, v2, geomId }
  const edgeCurves = [];
  const orientedEdges = new Map();  // #id -> ecId
  const edgeLoops = new Map();      // #id -> [oeId...]
  const faceBounds = new Map();     // #id -> { loopId, isOuter }
  const planes = new Map();         // #id -> plcId
  const cylSurfaces = new Map();    // #id -> { plcId, r }
  const coneSurfaces = new Map();   // #id -> { plcId, r, semiAngleRaw }
  const toroidSurfaces = new Map(); // #id -> { plcId, majorR, minorR }
  const advancedFaces = new Map();  // #id -> { id, boundIds, geomId, sameSense }
  const shells = new Map();         // #id -> { id, isClosed, faceIds }
  const solids = [];                // { id, name, shellId }
  const products = [];              // { id, name }
  const cylinders = [];             // raw list
  const surfaceCounts = {};
  const pmiEntities = new Set();
  const assemblyNodes = [];
  let uncertaintyMm = null;
  let lengthUnit = 'mm';
  let angleUnit = 'rad';            // detected from CONVERSION_BASED_UNIT('DEGREE')
  let totalEntities = 0;

  const entityRe = /#(\d+)\s*=\s*([A-Z0-9_]+)\s*\(([^;]*)\)\s*;/g;
  let m;
  while ((m = entityRe.exec(dataBody)) !== null) {
    totalEntities++;
    const eid = parseInt(m[1], 10);
    const etype = m[2];
    const body = m[3];

    if (etype === 'CARTESIAN_POINT') {
      const i0 = body.indexOf('(', body.indexOf(',') + 1);
      if (i0 >= 0) {
        const i1 = body.indexOf(')', i0 + 1);
        if (i1 > i0) {
          const parts = body.slice(i0 + 1, i1).split(',');
          if (parts.length === 3) {
            const x = parseFloat(parts[0]), y = parseFloat(parts[1]), z = parseFloat(parts[2]);
            if (Number.isFinite(x) && Number.isFinite(y) && Number.isFinite(z)) points.set(eid, [x, y, z]);
          }
        }
      }
    } else if (etype === 'DIRECTION') {
      const i0 = body.indexOf('(', body.indexOf(',') + 1);
      if (i0 >= 0) {
        const i1 = body.indexOf(')', i0 + 1);
        if (i1 > i0) {
          const parts = body.slice(i0 + 1, i1).split(',');
          if (parts.length === 3) {
            const x = parseFloat(parts[0]), y = parseFloat(parts[1]), z = parseFloat(parts[2]);
            if (Number.isFinite(x) && Number.isFinite(y) && Number.isFinite(z)) dirs.set(eid, [x, y, z]);
          }
        }
      }
    } else if (etype === 'AXIS2_PLACEMENT_3D') {
      const refs = parseRefIds(body);
      if (refs.length >= 1) {
        placements.set(eid, { ptId: refs[0], axisId: refs[1] || 0, refId: refs[2] || 0 });
      }
    } else if (etype === 'VERTEX_POINT') {
      const rm = body.match(/#(\d+)/);
      if (rm) vertices.set(eid, parseInt(rm[1], 10));
    } else if (etype === 'EDGE_CURVE') {
      const refs = parseRefIds(body);
      if (refs.length >= 3) {
        const ec = { id: eid, v1: refs[0], v2: refs[1], geomId: refs[2] };
        edgeCurves.push(ec);
        edgeCurveMap.set(eid, ec);
      }
    } else if (etype === 'ORIENTED_EDGE') {
      const refs = parseRefIds(body);
      if (refs.length >= 1) orientedEdges.set(eid, refs[refs.length - 1]);
    } else if (etype === 'EDGE_LOOP') {
      edgeLoops.set(eid, parseRefIds(body));
    } else if (etype === 'FACE_OUTER_BOUND' || etype === 'FACE_BOUND') {
      const rm = body.match(/#(\d+)/);
      if (rm) faceBounds.set(eid, { loopId: parseInt(rm[1], 10), isOuter: etype === 'FACE_OUTER_BOUND' });
    } else if (etype === 'CIRCLE') {
      const rm = body.match(/#(\d+)\s*,\s*([-+0-9.Eed]+)\s*$/);
      if (rm) {
        const r = parseFloat(rm[2]);
        if (Number.isFinite(r) && r > 0) circles.set(eid, { plcId: parseInt(rm[1], 10), r });
      }
    } else if (etype === 'PLANE') {
      surfaceCounts[etype] = (surfaceCounts[etype] || 0) + 1;
      const rm = body.match(/#(\d+)/);
      if (rm) planes.set(eid, parseInt(rm[1], 10));
    } else if (etype === 'CYLINDRICAL_SURFACE') {
      surfaceCounts[etype] = (surfaceCounts[etype] || 0) + 1;
      const rm = body.match(/#(\d+)\s*,\s*([-+0-9.Eed]+)\s*$/);
      if (rm) {
        const r = parseFloat(rm[2]);
        if (Number.isFinite(r) && r > 0) {
          const obj = { plcId: parseInt(rm[1], 10), r };
          cylSurfaces.set(eid, obj);
          cylinders.push(obj);
        }
      }
    } else if (etype === 'CONICAL_SURFACE') {
      surfaceCounts[etype] = (surfaceCounts[etype] || 0) + 1;
      const rm = body.match(/#(\d+)\s*,\s*([-+0-9.Eed]+)\s*,\s*([-+0-9.Eed]+)\s*$/);
      if (rm) {
        const r = parseFloat(rm[2]), ang = parseFloat(rm[3]);
        if (Number.isFinite(r) && Number.isFinite(ang)) {
          coneSurfaces.set(eid, { plcId: parseInt(rm[1], 10), r, semiAngleRaw: ang });
        }
      }
    } else if (etype === 'TOROIDAL_SURFACE') {
      surfaceCounts[etype] = (surfaceCounts[etype] || 0) + 1;
      const rm = body.match(/#(\d+)\s*,\s*([-+0-9.Eed]+)\s*,\s*([-+0-9.Eed]+)\s*$/);
      if (rm) {
        const majorR = parseFloat(rm[2]), minorR = parseFloat(rm[3]);
        if (Number.isFinite(majorR) && Number.isFinite(minorR)) {
          toroidSurfaces.set(eid, { plcId: parseInt(rm[1], 10), majorR, minorR });
        }
      }
    } else if (etype === 'ADVANCED_FACE') {
      surfaceCounts[etype] = (surfaceCounts[etype] || 0) + 1;
      const lp = body.indexOf('('), rp = body.indexOf(')', lp + 1);
      if (lp >= 0 && rp > lp) {
        const boundIds = parseRefIds(body.slice(lp + 1, rp));
        const tail = body.slice(rp + 1);
        const gm = tail.match(/#(\d+)\s*,\s*\.(T|F)\./);
        if (gm) {
          advancedFaces.set(eid, {
            id: eid,
            boundIds,
            geomId: parseInt(gm[1], 10),
            sameSense: gm[2] === 'T'
          });
        }
      }
    } else if (etype === 'CLOSED_SHELL' || etype === 'OPEN_SHELL') {
      surfaceCounts[etype] = (surfaceCounts[etype] || 0) + 1;
      shells.set(eid, { id: eid, isClosed: etype === 'CLOSED_SHELL', faceIds: parseRefIds(body) });
    } else if (etype === 'MANIFOLD_SOLID_BREP') {
      surfaceCounts[etype] = (surfaceCounts[etype] || 0) + 1;
      const strs = extractStepStrings(body);
      const rm = body.match(/#(\d+)/);
      solids.push({ id: eid, name: strs[0] || `Solid_${solids.length + 1}`, shellId: rm ? parseInt(rm[1], 10) : 0 });
    } else if (etype === 'SPHERICAL_SURFACE' || etype === 'B_SPLINE_SURFACE_WITH_KNOTS') {
      surfaceCounts[etype] = (surfaceCounts[etype] || 0) + 1;
    } else if (etype === 'PRODUCT') {
      const strs = extractStepStrings(body);
      products.push({ id: strs[0] || '', name: strs[1] || '' });
    } else if (etype === 'NEXT_ASSEMBLY_USAGE_OCCURRENCE') {
      const strs = extractStepStrings(body);
      assemblyNodes.push({ id: eid, name: strs[1] || strs[0] || `Comp_${assemblyNodes.length + 1}` });
    } else if (etype === 'UNCERTAINTY_MEASURE_WITH_UNIT') {
      const um = body.match(/LENGTH_MEASURE\s*\(\s*([-+0-9.Eed]+)\s*\)/i);
      if (um) {
        const val = parseFloat(um[1]);
        if (Number.isFinite(val)) uncertaintyMm = val;
      }
    } else if (etype === 'SI_UNIT') {
      if (/\.MILLI\.\s*,\s*\.METRE\./i.test(body)) lengthUnit = 'mm';
      else if (/\$\s*,\s*\.METRE\./i.test(body)) lengthUnit = 'm';
    } else if (etype === 'CONVERSION_BASED_UNIT' && /DEGREE/i.test(body)) {
      angleUnit = 'deg';
    } else if (
      /GEOMETRIC_TOLERANCE|DIMENSIONAL_SIZE|DRAUGHTING_CALLOUT|ANNOTATION_OCCURRENCE|DATUM_FEATURE|ANGULAR_SIZE|DIMENSION_CALLOUT/i.test(etype)
    ) {
      pmiEntities.add(etype);
    }
  }

  // Fallback check if degree conversion appears in complex entity instance (...)
  if (angleUnit === 'rad' && /CONVERSION_BASED_UNIT\s*\(\s*'DEGREE'/i.test(dataBody)) {
    angleUnit = 'deg';
  }

  const circleBasis = (plcId) => {
    const plc = placements.get(plcId);
    if (!plc) return null;
    const c = points.get(plc.ptId);
    if (!c) return null;
    const nRaw = dirs.get(plc.axisId) || [0, 0, 1];
    const nz = normalizeVec(nRaw);
    let ux = dirs.get(plc.refId);
    if (!ux) ux = Math.abs(nz[0]) < 0.9 ? [1, 0, 0] : [0, 1, 0];
    const d = dot3(ux, nz);
    const u = normalizeVec([ux[0] - d * nz[0], ux[1] - d * nz[1], ux[2] - d * nz[2]]);
    const v = cross3(nz, u);
    return { c, u, v, n: nz };
  };

  // Resolve vertex coordinates & overall bounding box
  let minX = Infinity, minY = Infinity, minZ = Infinity;
  let maxX = -Infinity, maxY = -Infinity, maxZ = -Infinity;
  const expandPt = (p) => {
    if (p[0] < minX) minX = p[0]; if (p[0] > maxX) maxX = p[0];
    if (p[1] < minY) minY = p[1]; if (p[1] > maxY) maxY = p[1];
    if (p[2] < minZ) minZ = p[2]; if (p[2] > maxZ) maxZ = p[2];
  };

  const vertexCoords = new Map();
  for (const [vid, pid] of vertices.entries()) {
    const p = points.get(pid);
    if (p) {
      vertexCoords.set(vid, p);
      expandPt(p);
    }
  }

  // --- 2B. B-Rep Face Geometry Extraction (Planes, Cylinders, Cones, Per-Solid Bounds) ---
  const planeFaces = [];         // { faceId, normal, center, bbox, areaEst, edgeIds }
  const cylFaceRecords = [];     // { faceId, isInternal, r, dia, origin, axis, axisTag, lengthMm, spanDeg, center, edgeIds }
  const coneFaceRecords = [];    // { faceId, r, semiAngleDeg, origin, axis, axisTag, lengthMm, edgeIds }
  const faceBBoxMap = new Map(); // faceId -> [minX,minY,minZ,maxX,maxY,maxZ]

  for (const [fid, f] of advancedFaces.entries()) {
    const isPlane = planes.has(f.geomId);
    const isCyl = cylSurfaces.has(f.geomId);
    const isCone = coneSurfaces.has(f.geomId);

    // Collect boundary vertices & edgeCurve IDs for this face
    let fMinX = Infinity, fMinY = Infinity, fMinZ = Infinity;
    let fMaxX = -Infinity, fMaxY = -Infinity, fMaxZ = -Infinity;
    const fPts = [];
    const fEdgeIds = [];
    const fCircleEdges = [];

    for (const bid of f.boundIds) {
      const fb = faceBounds.get(bid);
      if (!fb) continue;
      const oes = edgeLoops.get(fb.loopId);
      if (!oes) continue;
      for (const oeId of oes) {
        const ecId = orientedEdges.get(oeId);
        if (!ecId) continue;
        fEdgeIds.push(ecId);
        const ec = edgeCurveMap.get(ecId);
        if (!ec) continue;
        const p1 = vertexCoords.get(ec.v1);
        const p2 = vertexCoords.get(ec.v2);
        if (p1) {
          fPts.push(p1);
          if (p1[0] < fMinX) fMinX = p1[0]; if (p1[0] > fMaxX) fMaxX = p1[0];
          if (p1[1] < fMinY) fMinY = p1[1]; if (p1[1] > fMaxY) fMaxY = p1[1];
          if (p1[2] < fMinZ) fMinZ = p1[2]; if (p1[2] > fMaxZ) fMaxZ = p1[2];
        }
        if (p2 && ec.v2 !== ec.v1) {
          fPts.push(p2);
          if (p2[0] < fMinX) fMinX = p2[0]; if (p2[0] > fMaxX) fMaxX = p2[0];
          if (p2[1] < fMinY) fMinY = p2[1]; if (p2[1] > fMaxY) fMaxY = p2[1];
          if (p2[2] < fMinZ) fMinZ = p2[2]; if (p2[2] > fMaxZ) fMaxZ = p2[2];
        }
        const circ = circles.get(ec.geomId);
        if (circ && ec.v1 === ec.v2) {
          fCircleEdges.push(circ);
          const basis = circleBasis(circ.plcId);
          if (basis) {
            for (let k = 0; k < 4; k++) {
              const ang = (k * Math.PI) / 2;
              const ca = Math.cos(ang) * circ.r, sa = Math.sin(ang) * circ.r;
              const pt = [
                basis.c[0] + ca * basis.u[0] + sa * basis.v[0],
                basis.c[1] + ca * basis.u[1] + sa * basis.v[1],
                basis.c[2] + ca * basis.u[2] + sa * basis.v[2]
              ];
              fPts.push(pt);
              if (pt[0] < fMinX) fMinX = pt[0]; if (pt[0] > fMaxX) fMaxX = pt[0];
              if (pt[1] < fMinY) fMinY = pt[1]; if (pt[1] > fMaxY) fMaxY = pt[1];
              if (pt[2] < fMinZ) fMinZ = pt[2]; if (pt[2] > fMaxZ) fMaxZ = pt[2];
            }
          }
        }
      }
    }

    if (!Number.isFinite(fMinX)) continue;
    const fBox = [fMinX, fMinY, fMinZ, fMaxX, fMaxY, fMaxZ];
    faceBBoxMap.set(fid, fBox);
    const fCenter = [(fMinX + fMaxX) / 2, (fMinY + fMaxY) / 2, (fMinZ + fMaxZ) / 2];

    if (isPlane) {
      const plc = placements.get(planes.get(f.geomId));
      if (!plc) continue;
      const n0 = normalizeVec(dirs.get(plc.axisId) || [0, 0, 1]);
      const normal = f.sameSense ? n0 : [-n0[0], -n0[1], -n0[2]];
      const { u, v } = orthoBasis(normal);
      let uMin = Infinity, uMax = -Infinity, vMin = Infinity, vMax = -Infinity;
      for (const p of fPts) {
        const up = dot3(p, u), vp = dot3(p, v);
        if (up < uMin) uMin = up; if (up > uMax) uMax = up;
        if (vp < vMin) vMin = vp; if (vp > vMax) vMax = vp;
      }
      const spanU = Math.max(0, uMax - uMin);
      const spanV = Math.max(0, vMax - vMin);
      const areaEst = spanU * spanV;
      planeFaces.push({
        faceId: fid,
        normal,
        origin: points.get(plc.ptId) || fCenter,
        center: fCenter,
        bbox: fBox,
        u, v, uMin, uMax, vMin, vMax,
        spanU, spanV,
        areaEst,
        edgeIds: fEdgeIds
      });
    } else if (isCyl) {
      const cyl = cylSurfaces.get(f.geomId);
      const basis = circleBasis(cyl.plcId);
      if (!basis) continue;
      let tMin = Infinity, tMax = -Infinity;
      const angles = [];
      for (const p of fPts) {
        const dx = p[0] - basis.c[0], dy = p[1] - basis.c[1], dz = p[2] - basis.c[2];
        const t = dx * basis.n[0] + dy * basis.n[1] + dz * basis.n[2];
        if (t < tMin) tMin = t; if (t > tMax) tMax = t;
        const pu = dx * basis.u[0] + dy * basis.u[1] + dz * basis.u[2];
        const pv = dx * basis.v[0] + dy * basis.v[1] + dz * basis.v[2];
        if (Math.hypot(pu, pv) > 1e-4) angles.push(Math.atan2(pv, pu));
      }
      const lengthMm = Number.isFinite(tMin) ? Math.max(0, tMax - tMin) : 0;
      let spanDeg = fCircleEdges.length > 0 ? 360 : 0;
      if (spanDeg === 0 && angles.length >= 2) {
        angles.sort((a, b) => a - b);
        let maxGap = 0;
        for (let i = 0; i < angles.length; i++) {
          const next = i + 1 < angles.length ? angles[i + 1] : angles[0] + Math.PI * 2;
          const gap = next - angles[i];
          if (gap > maxGap) maxGap = gap;
        }
        spanDeg = Math.round(Math.max(0, 360 - (maxGap * 180) / Math.PI));
      }
      // STEP B-Rep rule: CYLINDRICAL_SURFACE normal points radially outward from axis.
      // same_sense == .F. => face outward normal points toward axis => INTERNAL HOLE!
      // same_sense == .T. => face outward normal points away from axis => EXTERNAL BOSS/SHAFT!
      const isInternal = !f.sameSense;
      const midT = (tMin + tMax) / 2;
      const axisMid = [
        basis.c[0] + midT * basis.n[0],
        basis.c[1] + midT * basis.n[1],
        basis.c[2] + midT * basis.n[2]
      ];
      cylFaceRecords.push({
        faceId: fid,
        isInternal,
        r: cyl.r,
        dia: +(cyl.r * 2).toFixed(2),
        origin: basis.c,
        axis: basis.n,
        axisTag: axisLabelFromVec(basis.n),
        tMin, tMax,
        lengthMm: +lengthMm.toFixed(2),
        spanDeg,
        center: axisMid,
        edgeIds: fEdgeIds
      });
    } else if (isCone) {
      const cone = coneSurfaces.get(f.geomId);
      const basis = circleBasis(cone.plcId);
      if (!basis) continue;
      let tMin = Infinity, tMax = -Infinity;
      for (const p of fPts) {
        const dx = p[0] - basis.c[0], dy = p[1] - basis.c[1], dz = p[2] - basis.c[2];
        const t = dx * basis.n[0] + dy * basis.n[1] + dz * basis.n[2];
        if (t < tMin) tMin = t; if (t > tMax) tMax = t;
      }
      const rawAng = Math.abs(cone.semiAngleRaw);
      const semiAngleDeg = angleUnit === 'deg'
        ? +rawAng.toFixed(2)
        : +((rawAng * 180) / Math.PI).toFixed(2);
      coneFaceRecords.push({
        faceId: fid,
        r: cone.r,
        semiAngleDeg,
        origin: basis.c,
        axis: basis.n,
        axisTag: axisLabelFromVec(basis.n),
        lengthMm: Number.isFinite(tMin) ? +Math.max(0, tMax - tMin).toFixed(2) : 0,
        edgeIds: fEdgeIds
      });
    }
  }

  // --- 2C. Group Coaxial Cylinders into True 3D Internal Holes vs External Bosses ---
  const coaxialClusters = [];
  for (const cf of cylFaceRecords) {
    if (cf.r <= 1.05) continue; // micro-fillets handled separately
    let matched = null;
    for (const cl of coaxialClusters) {
      if (cl.isInternal !== cf.isInternal) continue;
      if (Math.abs(cl.dia - cf.dia) > 0.12) continue;
      const aligned = Math.abs(dot3(cl.axis, cf.axis)) > 0.992;
      if (!aligned) continue;
      if (pointToLineDist(cf.center, cl.origin, cl.axis) <= 0.15) {
        matched = cl;
        break;
      }
    }
    if (matched) {
      matched.faceCount++;
      matched.spanDeg = Math.min(360, matched.spanDeg + cf.spanDeg);
      const sign = dot3(matched.axis, cf.axis) >= 0 ? 1 : -1;
      const cProj = dot3([cf.center[0] - matched.origin[0], cf.center[1] - matched.origin[1], cf.center[2] - matched.origin[2]], matched.axis);
      const halfL = cf.lengthMm / 2;
      matched.tMin = Math.min(matched.tMin, cProj - halfL);
      matched.tMax = Math.max(matched.tMax, cProj + halfL);
      for (const e of cf.edgeIds) matched.edgeIds.push(e);
      if (sign < 0) { /* keep primary axis */ }
    } else {
      coaxialClusters.push({
        isInternal: cf.isInternal,
        dia: cf.dia,
        r: cf.r,
        origin: cf.origin,
        axis: cf.axis,
        axisTag: cf.axisTag,
        tMin: cf.tMin,
        tMax: cf.tMax,
        spanDeg: cf.spanDeg,
        faceCount: 1,
        center: cf.center,
        edgeIds: [...cf.edgeIds]
      });
    }
  }

  const internalHoles = [];
  const externalBosses = [];
  for (const cl of coaxialClusters) {
    const lengthMm = +Math.max(0, cl.tMax - cl.tMin).toFixed(2);
    const ldRatio = cl.dia > 0 ? +(lengthMm / cl.dia).toFixed(2) : 0;
    const item = {
      diameter: +cl.dia.toFixed(1),
      exactDia: cl.dia,
      lengthMm,
      ldRatio,
      spanDeg: cl.spanDeg,
      axisTag: cl.axisTag,
      axis: cl.axis,
      center: cl.center.map(v => +v.toFixed(2)),
      faceCount: cl.faceCount,
      edgeIds: cl.edgeIds
    };
    if (cl.spanDeg >= 165) {
      if (cl.isInternal) internalHoles.push(item);
      else externalBosses.push(item);
    }
  }
  internalHoles.sort((a, b) => b.lengthMm - a.lengthMm || b.diameter - a.diameter);
  externalBosses.sort((a, b) => b.lengthMm - a.lengthMm || b.diameter - a.diameter);

  const deepHoles = internalHoles.filter(h => h.diameter >= 1.5 && h.diameter <= 30 && h.ldRatio > 4.0);
  const slenderBosses = externalBosses.filter(b => b.diameter >= 1.5 && b.diameter <= 16 && b.ldRatio > 4.5);

  // --- 2D. Opposing-Plane Wall Thickness Analysis (O(N) Normal-Bucketed) ---
  const normalBuckets = new Map();
  const qKey = n => `${Math.round(n[0] * 25)},${Math.round(n[1] * 25)},${Math.round(n[2] * 25)}`;
  for (const pf of planeFaces) {
    if (pf.areaEst < 4.0 || Math.max(pf.spanU, pf.spanV) < 2.0) continue;
    const k = qKey(pf.normal);
    if (!normalBuckets.has(k)) normalBuckets.set(k, []);
    normalBuckets.get(k).push(pf);
  }
  const wallPairs = [];
  const seenBucketPairs = new Set();
  for (const [k, listA] of normalBuckets.entries()) {
    const nA = listA[0].normal;
    const oppK = qKey([-nA[0], -nA[1], -nA[2]]);
    const pairTag = k < oppK ? `${k}|${oppK}` : `${oppK}|${k}`;
    if (seenBucketPairs.has(pairTag)) continue;
    seenBucketPairs.add(pairTag);
    const listB = normalBuckets.get(oppK);
    if (!listB) continue;

    // Cap per-bucket inner comparisons for pathological huge models while keeping accuracy
    const capA = listA.length > 180 ? [...listA].sort((a, b) => b.areaEst - a.areaEst).slice(0, 180) : listA;
    const capB = listB.length > 180 ? [...listB].sort((a, b) => b.areaEst - a.areaEst).slice(0, 180) : listB;
    const { u, v } = orthoBasis(nA);

    const projA = capA.map(f => {
      const ps = [
        [f.bbox[0], f.bbox[1], f.bbox[2]], [f.bbox[3], f.bbox[4], f.bbox[5]],
        [f.bbox[0], f.bbox[4], f.bbox[2]], [f.bbox[3], f.bbox[1], f.bbox[5]]
      ];
      let u0 = Infinity, u1 = -Infinity, v0 = Infinity, v1 = -Infinity;
      for (const p of ps) {
        const up = dot3(p, u), vp = dot3(p, v);
        if (up < u0) u0 = up; if (up > u1) u1 = up;
        if (vp < v0) v0 = vp; if (vp > v1) v1 = vp;
      }
      return { f, u0, u1, v0, v1, dN: dot3(f.center, nA) };
    });
    const projB = capB.map(f => {
      const ps = [
        [f.bbox[0], f.bbox[1], f.bbox[2]], [f.bbox[3], f.bbox[4], f.bbox[5]],
        [f.bbox[0], f.bbox[4], f.bbox[2]], [f.bbox[3], f.bbox[1], f.bbox[5]]
      ];
      let u0 = Infinity, u1 = -Infinity, v0 = Infinity, v1 = -Infinity;
      for (const p of ps) {
        const up = dot3(p, u), vp = dot3(p, v);
        if (up < u0) u0 = up; if (up > u1) u1 = up;
        if (vp < v0) v0 = vp; if (vp > v1) v1 = vp;
      }
      return { f, u0, u1, v0, v1, dN: dot3(f.center, nA) };
    });

    for (const a of projA) {
      let bestT = Infinity, bestB = null, bestOv = 0;
      for (const b of projB) {
        if (dot3(a.f.normal, b.f.normal) > -0.985) continue;
        // Signed solid wall thickness: outward normal nA points away from solid, so opposing face lies behind fA => dN(A) - dN(B) > 0
        const t = a.dN - b.dN;
        if (t < 0.35 || t > 8.5) continue;
        const ovU = Math.min(a.u1, b.u1) - Math.max(a.u0, b.u0);
        const ovV = Math.min(a.v1, b.v1) - Math.max(a.v0, b.v0);
        if (ovU <= 0.8 || ovV <= 0.8) continue;
        const ovArea = ovU * ovV;
        const minArea = Math.min((a.u1 - a.u0) * (a.v1 - a.v0), (b.u1 - b.u0) * (b.v1 - b.v0)) || 1;
        if (ovArea / minArea < 0.25) continue;
        if (t < bestT) {
          bestT = t;
          bestB = b;
          bestOv = ovArea;
        }
      }
      if (bestB) {
        wallPairs.push({
          thicknessMm: +bestT.toFixed(2),
          overlapArea: +bestOv.toFixed(1),
          axisTag: axisLabelFromVec(a.f.normal),
          faceA: a.f.faceId,
          faceB: bestB.f.faceId
        });
      }
    }
  }

  let wallThickness = {
    sampleCount: 0,
    minMm: null,
    nominalMm: null,
    maxMm: null,
    p10Mm: null,
    p90Mm: null,
    uniformityRatio: null,
    thinCount: 0,
    thickCount: 0,
    histogram: []
  };
  if (wallPairs.length > 0) {
    const vals = wallPairs.map(w => w.thicknessMm).sort((a, b) => a - b);
    const n = vals.length;
    const p10 = vals[Math.floor(n * 0.1)];
    const med = vals[Math.floor(n * 0.5)];
    const p90 = vals[Math.min(n - 1, Math.floor(n * 0.9))];
    const bins = [
      { label: '<1.0mm (过薄)', count: vals.filter(v => v < 1.0).length },
      { label: '1.0~2.0mm', count: vals.filter(v => v >= 1.0 && v < 2.0).length },
      { label: '2.0~3.2mm (主流)', count: vals.filter(v => v >= 2.0 && v <= 3.2).length },
      { label: '3.2~4.5mm', count: vals.filter(v => v > 3.2 && v <= 4.5).length },
      { label: '>4.5mm (厚壁缩痕)', count: vals.filter(v => v > 4.5).length }
    ];
    wallThickness = {
      sampleCount: n,
      minMm: vals[0],
      p10Mm: p10,
      nominalMm: med,
      p90Mm: p90,
      maxMm: vals[n - 1],
      uniformityRatio: med > 0 ? +(p90 / med).toFixed(2) : null,
      thinCount: vals.filter(v => v < 1.0).length,
      thickCount: vals.filter(v => v > 4.5).length,
      histogram: bins
    };
  }

  // --- 2E. Per-Solid Bounding Box & Multi-Body Interference Check ---
  const solidDetails = solids.map((s, idx) => {
    const sh = shells.get(s.shellId);
    const fIds = sh?.faceIds || [];
    let sMinX = Infinity, sMinY = Infinity, sMinZ = Infinity;
    let sMaxX = -Infinity, sMaxY = -Infinity, sMaxZ = -Infinity;
    for (const fid of fIds) {
      const b = faceBBoxMap.get(fid);
      if (!b) continue;
      if (b[0] < sMinX) sMinX = b[0]; if (b[3] > sMaxX) sMaxX = b[3];
      if (b[1] < sMinY) sMinY = b[1]; if (b[4] > sMaxY) sMaxY = b[4];
      if (b[2] < sMinZ) sMinZ = b[2]; if (b[5] > sMaxZ) sMaxZ = b[5];
    }
    const ok = Number.isFinite(sMinX);
    const sz = ok ? [+(sMaxX - sMinX).toFixed(2), +(sMaxY - sMinY).toFixed(2), +(sMaxZ - sMinZ).toFixed(2)] : [0, 0, 0];
    return {
      index: idx + 1,
      id: s.id,
      name: s.name,
      faceCount: fIds.length,
      bboxMin: ok ? [+sMinX.toFixed(2), +sMinY.toFixed(2), +sMinZ.toFixed(2)] : [0, 0, 0],
      bboxMax: ok ? [+sMaxX.toFixed(2), +sMaxY.toFixed(2), +sMaxZ.toFixed(2)] : [0, 0, 0],
      size: sz,
      sortedSize: [...sz].sort((a, b) => b - a)
    };
  });

  const bodyOverlaps = [];
  for (let i = 0; i < solidDetails.length; i++) {
    for (let j = i + 1; j < solidDetails.length; j++) {
      const a = solidDetails[i], b = solidDetails[j];
      const ox = Math.min(a.bboxMax[0], b.bboxMax[0]) - Math.max(a.bboxMin[0], b.bboxMin[0]);
      const oy = Math.min(a.bboxMax[1], b.bboxMax[1]) - Math.max(a.bboxMin[1], b.bboxMin[1]);
      const oz = Math.min(a.bboxMax[2], b.bboxMax[2]) - Math.max(a.bboxMin[2], b.bboxMin[2]);
      if (ox > 0.05 && oy > 0.05 && oz > 0.05) {
        bodyOverlaps.push({
          bodyA: a.name,
          bodyB: b.name,
          overlapBoxMm: [+ox.toFixed(2), +oy.toFixed(2), +oz.toFixed(2)]
        });
      }
    }
  }

  // --- 2F. Draft Angle & Side-Action Analysis across X/Y/Z Pull Axes ---
  const analyzeDraftAxis = (axisKey) => {
    const pull = axisKey === 'X' ? [1, 0, 0] : (axisKey === 'Y' ? [0, 1, 0] : [0, 0, 1]);
    const pullIdx = axisKey === 'X' ? 0 : (axisKey === 'Y' ? 1 : 2);
    let zeroDraftPlanes = 0, lowDraftPlanes = 0, goodDraftPlanes = 0, horizontalPlanes = 0;
    let zeroDraftCyls = 0, draftedCones = 0, lowDraftCones = 0;
    let projectedArea = 0;
    const zeroDraftEdgeSet = new Set();
    const lowDraftEdgeSet = new Set();
    const sideActionEdgeSet = new Set();
    const sideHoles = [];

    for (const pf of planeFaces) {
      const cosAng = Math.min(1, Math.abs(dot3(pf.normal, pull)));
      projectedArea += pf.areaEst * cosAng;
      const draftDeg = (Math.asin(cosAng) * 180) / Math.PI;
      const pullHeight = pf.bbox[pullIdx + 3] - pf.bbox[pullIdx];
      if (draftDeg >= 75) {
        horizontalPlanes++;
      } else if (pullHeight >= 2.2 && pf.areaEst >= 5.0) {
        if (draftDeg < 0.5) {
          zeroDraftPlanes++;
          for (const e of pf.edgeIds) zeroDraftEdgeSet.add(e);
        } else if (draftDeg < 1.5) {
          lowDraftPlanes++;
          for (const e of pf.edgeIds) lowDraftEdgeSet.add(e);
        } else {
          goodDraftPlanes++;
        }
      }
    }
    for (const cf of coneFaceRecords) {
      if (Math.abs(dot3(cf.axis, pull)) > 0.94 && cf.lengthMm >= 1.5) {
        if (cf.semiAngleDeg >= 0.5 && cf.semiAngleDeg < 1.5) {
          lowDraftCones++;
          for (const e of cf.edgeIds) lowDraftEdgeSet.add(e);
        } else if (cf.semiAngleDeg >= 1.5 && cf.semiAngleDeg <= 25) {
          draftedCones++;
        }
      }
    }
    for (const h of internalHoles) {
      const align = Math.abs(dot3(h.axis, pull));
      if (align > 0.96 && h.lengthMm >= 2.5) {
        zeroDraftCyls++;
        for (const e of h.edgeIds) zeroDraftEdgeSet.add(e);
      } else if (align < 0.25 && h.diameter >= 2.0 && h.lengthMm >= 1.5) {
        sideHoles.push({ diameter: h.diameter, lengthMm: h.lengthMm, axisTag: h.axisTag });
        for (const e of h.edgeIds) sideActionEdgeSet.add(e);
      }
    }
    for (const b of externalBosses) {
      const align = Math.abs(dot3(b.axis, pull));
      if (align > 0.96 && b.lengthMm >= 3.0) {
        zeroDraftCyls++;
        for (const e of b.edgeIds) zeroDraftEdgeSet.add(e);
      }
    }

    return {
      axisKey,
      projectedArea: +projectedArea.toFixed(1),
      zeroDraftPlanes,
      lowDraftPlanes,
      goodDraftPlanes,
      horizontalPlanes,
      zeroDraftCyls,
      draftedCones,
      lowDraftCones,
      sideActionHoles: sideHoles,
      zeroDraftTotal: zeroDraftPlanes + zeroDraftCyls,
      lowDraftTotal: lowDraftPlanes + lowDraftCones,
      _edgeSets: { zeroDraftEdgeSet, lowDraftEdgeSet, sideActionEdgeSet }
    };
  };

  const draftByAxis = {
    X: analyzeDraftAxis('X'),
    Y: analyzeDraftAxis('Y'),
    Z: analyzeDraftAxis('Z')
  };
  // Pick recommended mold-opening axis: highest projected planar area (primary parting plane normal)
  const defaultPullAxis = ['X', 'Y', 'Z'].sort((a, b) => draftByAxis[b].projectedArea - draftByAxis[a].projectedArea)[0];
  const primaryDraft = draftByAxis[defaultPullAxis];

  // Collect external boss edge set for viewer mode
  const bossEdgeSet = new Set();
  for (const b of externalBosses) for (const e of b.edgeIds) bossEdgeSet.add(e);
  const holeEdgeSet = new Set();
  for (const h of internalHoles) for (const e of h.edgeIds) holeEdgeSet.add(e);

  // Build wireframe segments with semantic DFM tags
  // flag bitmask: 0=normal, 1=circle, 2=zeroDraft, 3=lowDraft, 4=sideAction, 5=hole, 6=boss
  const wfSegments = []; // [x1,y1,z1, x2,y2,z2, isCircle, dfmTag, featureTag]
  const MAX_SEGS = 12000;
  const { zeroDraftEdgeSet, lowDraftEdgeSet, sideActionEdgeSet } = primaryDraft._edgeSets;

  for (const ec of edgeCurves) {
    const p1 = vertexCoords.get(ec.v1);
    const p2 = vertexCoords.get(ec.v2);
    if (!p1 || !p2) continue;
    const dfmTag = sideActionEdgeSet.has(ec.id) ? 4 : (zeroDraftEdgeSet.has(ec.id) ? 2 : (lowDraftEdgeSet.has(ec.id) ? 3 : 0));
    const featTag = holeEdgeSet.has(ec.id) ? 5 : (bossEdgeSet.has(ec.id) ? 6 : 0);
    const circ = circles.get(ec.geomId);
    if (circ && ec.v1 === ec.v2 && circ.r > 0.25 && circ.r < 500) {
      const basis = circleBasis(circ.plcId);
      if (basis) {
        const N = circ.r >= 3 ? 16 : 10;
        let prev = null;
        for (let k = 0; k <= N; k++) {
          const ang = (k / N) * Math.PI * 2;
          const ca = Math.cos(ang) * circ.r, sa = Math.sin(ang) * circ.r;
          const pt = [
            basis.c[0] + ca * basis.u[0] + sa * basis.v[0],
            basis.c[1] + ca * basis.u[1] + sa * basis.v[1],
            basis.c[2] + ca * basis.u[2] + sa * basis.v[2]
          ];
          expandPt(pt);
          if (prev && wfSegments.length < MAX_SEGS) {
            wfSegments.push([prev[0], prev[1], prev[2], pt[0], pt[1], pt[2], 1, dfmTag, featTag]);
          }
          prev = pt;
        }
      }
    } else if (wfSegments.length < MAX_SEGS) {
      const len = Math.hypot(p2[0] - p1[0], p2[1] - p1[1], p2[2] - p1[2]);
      if (len > 0.15) {
        wfSegments.push([p1[0], p1[1], p1[2], p2[0], p2[1], p2[2], circ ? 1 : 0, dfmTag, featTag]);
      }
    }
  }

  // Strip internal _edgeSets before returning serializable JSON
  const cleanDraftAxis = (d) => {
    const { _edgeSets, ...rest } = d;
    return rest;
  };
  const draftSummary = {
    defaultPullAxis,
    axes: {
      X: cleanDraftAxis(draftByAxis.X),
      Y: cleanDraftAxis(draftByAxis.Y),
      Z: cleanDraftAxis(draftByAxis.Z)
    }
  };

  const hasBbox = Number.isFinite(minX) && Number.isFinite(maxX);
  const dx = hasBbox ? +(maxX - minX).toFixed(2) : 0;
  const dy = hasBbox ? +(maxY - minY).toFixed(2) : 0;
  const dz = hasBbox ? +(maxZ - minZ).toFixed(2) : 0;
  const sortedDims = [dx, dy, dz].sort((a, b) => b - a);
  const center = hasBbox ? [(minX + maxX) / 2, (minY + maxY) / 2, (minZ + maxZ) / 2] : [0, 0, 0];

  // Legacy-compatible cylinder catalog & micro-fillet catalog
  const majorCylMap = new Map();
  const microFilletMap = new Map();
  for (const cyl of cylinders) {
    const dia = +(cyl.r * 2).toFixed(2);
    const plc = placements.get(cyl.plcId);
    const ax = plc ? dirs.get(plc.axisId) : null;
    const axisTag = axisLabelFromVec(ax);
    if (cyl.r <= 1.05) {
      const rKey = +cyl.r.toFixed(2);
      microFilletMap.set(rKey, (microFilletMap.get(rKey) || 0) + 1);
    } else {
      const dKey = +dia.toFixed(1);
      const cur = majorCylMap.get(dKey) || { diameter: dKey, count: 0, axes: new Set() };
      cur.count++;
      cur.axes.add(axisTag);
      majorCylMap.set(dKey, cur);
    }
  }
  const majorCylinders = [...majorCylMap.values()]
    .map(c => ({ diameter: c.diameter, count: c.count, axes: [...c.axes] }))
    .sort((a, b) => b.count - a.count || b.diameter - a.diameter);
  const microFillets = [...microFilletMap.entries()]
    .map(([radius, count]) => ({ radius, count }))
    .sort((a, b) => b.count - a.count);

  // Extract filename hints
  const filePartCodes = extractPartCodes(fileName);
  const productPartCodes = [...new Set(products.flatMap(p => [...extractPartCodes(p.id), ...extractPartCodes(p.name)]))];
  const claimedHoles = [];
  for (const hm of String(fileName).matchAll(/(?:孔|φ|Φ|⌀|Ø)\s*(\d+(?:\.\d+)?)/g)) {
    const d = parseFloat(hm[1]);
    if (Number.isFinite(d) && d >= 1 && d <= 200) claimedHoles.push(d);
  }
  const primaryProduct = products[0] || { id: '', name: '' };

  const elapsedMs = Math.round((typeof performance !== 'undefined' ? performance.now() : Date.now()) - t0);

  return {
    fileName,
    byteSize,
    elapsedMs,
    header,
    products,
    primaryProduct,
    solids,
    solidDetails,
    bodyOverlaps,
    assemblyNodes,
    topology: {
      totalEntities,
      vertices: vertexCoords.size,
      edgeCurves: edgeCurves.length,
      advancedFaces: surfaceCounts.ADVANCED_FACE || 0,
      closedShells: surfaceCounts.CLOSED_SHELL || 0,
      openShells: surfaceCounts.OPEN_SHELL || 0,
      solidBodies: surfaceCounts.MANIFOLD_SOLID_BREP || 0,
      planes: surfaceCounts.PLANE || 0,
      cylinders: surfaceCounts.CYLINDRICAL_SURFACE || 0,
      cones: surfaceCounts.CONICAL_SURFACE || 0,
      toroids: surfaceCounts.TOROIDAL_SURFACE || 0,
      spheres: surfaceCounts.SPHERICAL_SURFACE || 0,
      bsplines: surfaceCounts.B_SPLINE_SURFACE_WITH_KNOTS || 0
    },
    bbox: {
      min: hasBbox ? [+minX.toFixed(2), +minY.toFixed(2), +minZ.toFixed(2)] : [0, 0, 0],
      max: hasBbox ? [+maxX.toFixed(2), +maxY.toFixed(2), +maxZ.toFixed(2)] : [0, 0, 0],
      size: [dx, dy, dz],
      sorted: sortedDims,
      center
    },
    lengthUnit,
    angleUnit,
    uncertaintyMm,
    hasPMI: pmiEntities.size > 0,
    pmiEntities: [...pmiEntities],
    majorCylinders,
    microFillets,
    features3D: {
      internalHoles: internalHoles.map(({ edgeIds, ...r }) => r),
      externalBosses: externalBosses.map(({ edgeIds, ...r }) => r),
      deepHoles: deepHoles.map(({ edgeIds, ...r }) => r),
      slenderBosses: slenderBosses.map(({ edgeIds, ...r }) => r),
      wallThickness,
      draft: draftSummary
    },
    filePartCodes,
    productPartCodes,
    claimedHoles,
    wireframe: {
      center,
      radius: hasBbox ? Math.hypot(dx, dy, dz) / 2 : 1,
      segments: wfSegments
    }
  };
}

// Convert parsed STEP data into standard workbench items so direct .stp upload integrates with EDM/KG/AI Chat
export function stepDataToWorkbenchItems(stepData) {
  if (!stepData) return [];
  const items = [];
  let seq = 1;
  const push = (category, label, value, customTag = '3D数模属性') => {
    if (value == null || String(value).trim() === '') return;
    items.push({
      id: `STEP-1-${seq++}`,
      category,
      label,
      value: String(value),
      customTag,
      page: 1,
      box: null,
      review: false,
      source: 'STEP-3D'
    });
  };
  const baseName = stepData.fileName.replace(/\.(?:stp|step)$/i, '');
  push('基本信息', '零件名称', baseName, '3D数模身份');
  if (stepData.filePartCodes[0]) push('基本信息', '零件编码', stepData.filePartCodes[0], '3D数模身份');
  if (stepData.primaryProduct?.id) push('基本信息', '3D内部PRODUCT标识', stepData.primaryProduct.id, '3D数模身份');
  if (stepData.header.originatingSystem) push('基本信息', '源CAD系统', stepData.header.originatingSystem, '3D数模身份');
  if (stepData.header.isoDate) push('基本信息', '3D导出日期', stepData.header.isoDate, '3D数模身份');
  push('基本信息', 'STEP协议版本', stepData.header.apProtocol, '3D数模身份');

  const [L, W, H] = stepData.bbox.sorted;
  push('尺寸与公差', '3D外形包络尺寸 (L×W×H)', `${L} × ${W} × ${H} ${stepData.lengthUnit}`, '3D几何体征');
  const f3 = stepData.features3D;
  if (f3?.internalHoles?.length) {
    for (const h of f3.internalHoles.slice(0, 6)) {
      push('尺寸与公差', `3D内孔特征 (${h.axisTag} · L=${h.lengthMm}mm)`, `⌀${h.diameter} (深径比 L/D=${h.ldRatio})`, '3D内孔特征');
    }
  }
  if (f3?.externalBosses?.length) {
    for (const b of f3.externalBosses.slice(0, 4)) {
      push('尺寸与公差', `3D外圆柱/凸台 (${b.axisTag} · H=${b.lengthMm}mm)`, `⌀${b.diameter} (高径比 H/D=${b.ldRatio})`, '3D凸台特征');
    }
  }
  if (f3?.wallThickness?.sampleCount) {
    const wt = f3.wallThickness;
    push('技术要求', '3D壁厚分布估计 (对置平行面)', `最小 ${wt.minMm}mm | 中位 ${wt.nominalMm}mm | P90 ${wt.p90Mm}mm | 均匀比 ${wt.uniformityRatio ?? '—'} (${wt.sampleCount}组对置面)`, '3D-DFM体征');
  }
  if (f3?.draft) {
    const dr = f3.draft.axes[f3.draft.defaultPullAxis];
    push('技术要求', `3D拔模与滑块分析 (${f3.draft.defaultPullAxis}轴主脱模)`, `零拔模(<0.5°): ${dr.zeroDraftTotal}处 | 偏小拔模(<1.5°): ${dr.lowDraftTotal}处 | 侧孔/滑块特征: ${dr.sideActionHoles.length}处`, '3D-DFM体征');
  }
  const t = stepData.topology;
  push('技术要求', '3D拓扑水密性', `实体数 ${t.solidBodies} | 封闭壳 ${t.closedShells} | 破面壳 ${t.openShells} | 总面数 ${t.advancedFaces}`, '3D拓扑健康');
  push('技术要求', '3D建模精度与PMI状态', `容差 ${stepData.uncertaintyMm ?? '未标'} ${stepData.lengthUnit} | 3D PMI/GD&T: ${stepData.hasPMI ? '包含' : '无(纯几何数模，须绑定2D图)'}`, '3D拓扑健康');
  if (stepData.microFillets.length) {
    push('技术要求', '3D微圆角分布 (R≤1mm)', stepData.microFillets.slice(0, 5).map(f => `R${f.radius}(${f.count}面)`).join(' / '), '3D几何体征');
  }
  return items;
}

// --- 3. Lightweight Pure-JS Companion DFM (.pptx / .ppt) Extractor ---
async function inflateRawBytes(u8) {
  if (typeof DecompressionStream !== 'undefined') {
    const ds = new DecompressionStream('deflate-raw');
    const writer = ds.writable.getWriter();
    writer.write(u8);
    writer.close();
    const res = new Response(ds.readable);
    return new Uint8Array(await res.arrayBuffer());
  }
  throw new Error('当前环境不支持 DecompressionStream(deflate-raw)');
}

async function extractPptxSlideTexts(arrayBuffer) {
  const bytes = new Uint8Array(arrayBuffer);
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  let eocd = -1;
  for (let i = bytes.length - 22; i >= Math.max(0, bytes.length - 65558); i--) {
    if (view.getUint32(i, true) === 0x06054b50) { eocd = i; break; }
  }
  if (eocd < 0) throw new Error('无效的 PPTX (ZIP) 文件结构');

  const cdCount = view.getUint16(eocd + 10, true);
  let pos = view.getUint32(eocd + 16, true);
  const slideEntries = [];
  const td = new TextDecoder('utf-8');

  for (let i = 0; i < cdCount && pos + 46 <= bytes.length; i++) {
    if (view.getUint32(pos, true) !== 0x02014b50) break;
    const method = view.getUint16(pos + 10, true);
    const compSize = view.getUint32(pos + 20, true);
    const nameLen = view.getUint16(pos + 28, true);
    const extraLen = view.getUint16(pos + 30, true);
    const commentLen = view.getUint16(pos + 32, true);
    const localOff = view.getUint32(pos + 42, true);
    const name = td.decode(bytes.subarray(pos + 46, pos + 46 + nameLen));
    pos += 46 + nameLen + extraLen + commentLen;

    const sm = name.match(/^ppt\/slides\/slide(\d+)\.xml$/);
    if (sm) slideEntries.push({ num: parseInt(sm[1], 10), method, compSize, localOff });
  }
  slideEntries.sort((a, b) => a.num - b.num);

  const slides = [];
  for (const ent of slideEntries) {
    const lNameLen = view.getUint16(ent.localOff + 26, true);
    const lExtraLen = view.getUint16(ent.localOff + 28, true);
    const dataStart = ent.localOff + 30 + lNameLen + lExtraLen;
    const compSlice = bytes.subarray(dataStart, dataStart + ent.compSize);
    let xmlBytes;
    if (ent.method === 0) xmlBytes = compSlice;
    else if (ent.method === 8) xmlBytes = await inflateRawBytes(compSlice);
    else continue;

    const xml = td.decode(xmlBytes);
    const paras = [];
    for (const pm of xml.matchAll(/<a:p\b[^>]*>([\s\S]*?)<\/a:p>/g)) {
      const parts = [];
      for (const tm of pm[1].matchAll(/<a:t[^>]*>([\s\S]*?)<\/a:t>/g)) {
        parts.push(tm[1].replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#39;/g, "'"));
      }
      const line = parts.join('').replace(/\s+/g, ' ').trim();
      if (line) paras.push(line);
    }
    slides.push({ slideNo: ent.num, lines: paras });
  }
  return slides;
}

function extractLegacyPptTexts(arrayBuffer) {
  const bytes = new Uint8Array(arrayBuffer);
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const td16 = new TextDecoder('utf-16le');
  const lines = [];
  const n = bytes.length;
  for (let i = 0; i + 8 <= n;) {
    const recType = view.getUint16(i + 2, true);
    const recLen = view.getUint32(i + 4, true);
    if (recType === 0x0FA0 && recLen >= 2 && recLen <= 100000 && (recLen % 2 === 0) && i + 8 + recLen <= n) {
      const raw = td16.decode(bytes.subarray(i + 8, i + 8 + recLen));
      for (const ln of raw.split(/[\r\n]+/)) {
        const t = ln.replace(/[\x00-\x1f]/g, '').trim();
        if (t && /[A-Za-z0-9\u4e00-\u9fff]/.test(t) && !/^Page \*$|^单击此处编辑母版/.test(t)) lines.push(t);
      }
      i += 8 + recLen;
      continue;
    }
    if (recType === 0x0FA8 && recLen >= 2 && recLen <= 100000 && i + 8 + recLen <= n) {
      let asciiOk = 0;
      for (let k = 0; k < recLen; k++) {
        const c = bytes[i + 8 + k];
        if ((c >= 32 && c < 127) || c === 10 || c === 13 || c === 9) asciiOk++;
      }
      if (asciiOk / recLen > 0.88) {
        const raw = new TextDecoder('latin1').decode(bytes.subarray(i + 8, i + 8 + recLen));
        for (const ln of raw.split(/[\r\n]+/)) {
          const t = ln.trim();
          if (t && /[A-Za-z0-9]/.test(t) && !/^Page \*$/.test(t)) lines.push(t);
        }
      }
      i += 8 + recLen;
      continue;
    }
    i++;
  }
  return [{ slideNo: 1, lines }];
}

export async function parseDfmPresentation(arrayBuffer, fileName = 'dfm.pptx') {
  const isPptx = /\.pptx$/i.test(fileName);
  const slides = isPptx ? await extractPptxSlideTexts(arrayBuffer) : extractLegacyPptTexts(arrayBuffer);
  const allLines = slides.flatMap(s => s.lines);
  const joined = allLines.join('\n');

  const moldMatch = `${fileName}\n${joined}`.match(/\b(MJ\d{5,8})\b/i);
  const moldNo = moldMatch ? moldMatch[1].toUpperCase() : '';
  const partCodes = extractPartCodes(`${fileName}\n${joined}`);

  let nominalDims = null;
  let nominalDimsRaw = '';
  const dimRe = /(?:产品外形尺寸|产品尺寸|Part\s*Dimension)\s*[:：]?\s*(\d+(?:\.\d+)?)\s*[xX×*]\s*(\d+(?:\.\d+)?)\s*[xX×*]\s*(\d+(?:\.\d+)?)/i;
  let dm = joined.match(dimRe);
  if (!dm) {
    for (let i = 0; i + 1 < allLines.length; i++) {
      if (/产品外形尺寸|产品尺寸|Part\s*Dimension/i.test(allLines[i])) {
        const m2 = allLines[i + 1].match(/(\d+(?:\.\d+)?)\s*[xX×*]\s*(\d+(?:\.\d+)?)\s*[xX×*]\s*(\d+(?:\.\d+)?)/);
        if (m2) { dm = m2; break; }
      }
    }
  }
  if (dm) {
    const arr = [parseFloat(dm[1]), parseFloat(dm[2]), parseFloat(dm[3])].filter(Number.isFinite);
    if (arr.length === 3) {
      nominalDimsRaw = `${arr[0]} × ${arr[1]} × ${arr[2]} mm`;
      nominalDims = [...arr].sort((a, b) => b - a);
    }
  }

  const matM = joined.match(/\b(PBT[\s+\-]*GF\s*\d+%?|PA66?[\s+\-]*GF\s*\d+%?|POM|ABS|PC\+ABS|PPS[\s+\-]*GF\d+%?)\b/i);
  const materialRaw = matM ? matM[1].trim() : '';
  const shrinkM = joined.match(/(?:收缩率|Shrinkage)[^\d]{0,16}(1\.\d{2,4}|0\.\d{1,3}%)/i);
  const shrinkage = shrinkM ? shrinkM[1] : '';
  const steelM = joined.match(/\b(STAVAX|S136|NAK80|H13|718H?|P20)(?:[^\n]{0,20}HRC\s*[\d\-±~]+[)）]?)?/i);
  const steelSpec = steelM ? steelM[0].replace(/\s+/g, ' ').trim() : '';

  const date = extractIsoDate(joined) || extractIsoDate(fileName);
  const revM = `${fileName}\n${joined}`.match(/\b(?:DFM[-\s]*V|V)(0?\d+(?:\.\d+)?)\b|DFM\s*Rev\.?[^\d]{0,12}(\d+(?:\.\d+)?)/i);
  const rev = revM ? (revM[1] ? `V${revM[1]}` : `V${revM[2]}`) : '';

  const targetDiameters = [];
  for (const hm of joined.matchAll(/[φΦ⌀Ø]\s*(\d+(?:\.\d+)?)/g)) {
    const v = parseFloat(hm[1]);
    if (Number.isFinite(v) && v >= 1.5 && v <= 100 && !targetDiameters.includes(v)) targetDiameters.push(v);
  }

  const openConfirmItems = allLines.filter(ln => /待确认|待提供|帮忙提供|请确认|希望.*放宽|Open$/i.test(ln)).slice(0, 20);
  const changeProposals = allLines.filter(ln => /取消圆角|取消筋位|取消倒角|C0\.\d.*取消|放宽至|设计加大至|拔模|壁厚太厚|缩痕|翘曲|无法出模/i.test(ln)).slice(0, 20);
  const jcBlankCount = allLines.filter(ln => /^JC确认\s*[:：]?\s*$/i.test(ln)).length;

  return {
    fileName,
    format: isPptx ? 'pptx' : 'ppt',
    slideCount: isPptx ? slides.length : null,
    lineCount: allLines.length,
    moldNo,
    partCodes,
    materialRaw,
    materialNorm: normMaterialTag(materialRaw),
    shrinkage,
    steelSpec,
    date,
    rev,
    nominalDims,
    nominalDimsRaw,
    targetDiameters: targetDiameters.slice(0, 10),
    openConfirmCount: openConfirmItems.length + jcBlankCount,
    jcBlankCount,
    openConfirmItems,
    changeProposals
  };
}

// --- 4. 2D / 3D / DFM Three-Source Feature-Level Consistency & 3D-DFM Engine (R-3D-01 ~ R-3D-10) ---
export function runThreeSourceCrossCheck({ stepData = null, edm2D = null, dfmData = null, pullAxis = null } = {}) {
  const checks = [];
  const meta2D = edm2D?.L2_Specifications?.metadata || null;
  const dims2D = edm2D?.L2_Specifications?.dimensions || [];
  const has2D = !!(meta2D && (meta2D.partName || meta2D.drawingNo || meta2D.partCode || meta2D.material || dims2D.length));
  const has3D = !!stepData;
  const hasDFM = !!dfmData;

  if (!has3D && !hasDFM) {
    return { checks: [], counts: { PASS: 0, WARNING: 0, FAIL: 0, INFO: 0 }, matrix: [], activePullAxis: null };
  }

  const activePullAxis = has3D ? (pullAxis && stepData.features3D?.draft?.axes?.[pullAxis] ? pullAxis : stepData.features3D?.draft?.defaultPullAxis || 'Z') : null;
  const isGfPlastic = /GF\s*\d+|PBT|PA66?|POM|ABS|注塑|齿轮盒|塑/i.test(
    `${stepData?.fileName || ''} ${dfmData?.materialRaw || ''} ${meta2D?.material || ''}`
  );

  // R-3D-01: Part Number & Identity Three-Source Consistency
  if (has3D) {
    const fileCodes = stepData.filePartCodes;
    const prodCodes = stepData.productPartCodes;
    const prodId = stepData.primaryProduct?.id || '';
    const dfmCodes = dfmData?.partCodes || [];
    const code2D = [meta2D?.partCode, meta2D?.drawingNo].filter(Boolean).map(s => String(s).toUpperCase());

    const isRandomProdId = /^[a-z]{1,4}\d{4,}[a-z0-9]{4,}$/i.test(prodId) && !/\d{5,7}[A-Z]{1,2}$/.test(prodId);
    const prodMismatch = fileCodes.length && prodCodes.length && !fileCodes.some(c => prodCodes.includes(c));
    const dfmCodeMissing = hasDFM && fileCodes.length && !dfmCodes.some(c => fileCodes.includes(c));
    const code2DMismatch = has2D && fileCodes.length && code2D.length && !fileCodes.some(c => code2D.some(c2 => c2.includes(c) || c.includes(c2.replace(/^DW/, ''))));

    let status = 'PASS';
    const issues = [];
    if (prodMismatch) {
      status = 'FAIL';
      issues.push(`STEP 文件名料号 [${fileCodes.join('/')}] 与内部 PRODUCT 属性 [${prodCodes.join('/')}] 不一致（疑似残留旧图号，易引发 CAM/PDM 串号）`);
    } else if (isRandomProdId) {
      status = 'WARNING';
      issues.push(`STEP 内部 PRODUCT 标识为非受控临时码 "${prodId}"，未写入正式料号 [${fileCodes.join('/') || '未知'}]`);
    }
    if (dfmCodeMissing) {
      if (status === 'PASS') status = 'WARNING';
      issues.push(`DFM 报告 (${dfmData.moldNo || dfmData.fileName}) 中未检索到 3D 料号 [${fileCodes.join('/')}]`);
    }
    if (code2DMismatch) {
      status = 'FAIL';
      issues.push(`2D 图栏编号 [${code2D.join('/')}] 与 3D 料号 [${fileCodes.join('/')}] 不匹配`);
    }

    checks.push({
      ruleId: 'R-3D-01',
      title: '2D / 3D / DFM 料号与 STEP 内部 PRODUCT 属性一致性',
      status,
      actualValue: `3D文件名:${fileCodes.join('/') || '未标'} · 3D内部PRODUCT:${prodId || '空'}${hasDFM ? ` · DFM:${dfmData.moldNo || ''} ${dfmCodes.join('/') || '(未写零件号)'}` : ''}${has2D ? ` · 2D:${code2D.join('/') || '未标'}` : ''}`,
      detail: issues.length ? issues.join('；') : '3D 文件名、内部 PRODUCT 实体与配套文档料号一致。',
      suggestion: status === 'PASS' ? '无需整改' : '导出 STEP 前请在 CAD (NX/Inventor) 模型属性中同步更新正式料号与版本，并在 DFM 封面明确受控零件号。'
    });
  }

  // R-3D-02: Timestamp & Revision Sync across 3D / DFM / 2D
  if (has3D) {
    const d3d = stepData.header.isoDate;
    const dDfm = dfmData?.date || '';
    const d2d = extractIsoDate(meta2D?.date || '');
    const gapDfm = (d3d && dDfm) ? daysBetweenIso(d3d, dDfm) : null;

    let status = 'PASS';
    let detail = `3D 导出时间 ${d3d || '未记录'}（${stepData.header.originatingSystem || 'CAD'}）`;
    let suggestion = '无需整改';
    if (gapDfm !== null && gapDfm > 7) {
      status = (dfmData?.changeProposals?.length || dfmData?.openConfirmCount) ? 'FAIL' : 'WARNING';
      detail = `3D 数模 (${d3d}) 晚于 DFM ${dfmData.rev || ''} (${dDfm}) 共 ${gapDfm} 天，且 DFM 中存在 ${dfmData.changeProposals.length} 项结构/公差修改建议与 ${dfmData.openConfirmCount} 处待确认/空白签批；须验证新数模是否已闭环落实并升版 DFM。`;
      suggestion = '请对照 DFM 提出的修改建议（圆角/倒角/筋位/拔模）逐项复核新版 3D 数模，并要求模厂基于最新数模发布 DFM V02 闭环版。';
    } else if (gapDfm !== null && gapDfm < -14) {
      status = 'WARNING';
      detail = `DFM (${dDfm}) 晚于 3D 数模 (${d3d}) ${Math.abs(gapDfm)} 天（属于基于旧数模开模评估），且含 ${dfmData.changeProposals.length} 项修改建议待回写 3D。`;
      suggestion = '请在确认 DFM 修改意见后及时更新 3D 数模并同步升版 2D 工程图。';
    } else if (!hasDFM && !has2D) {
      status = 'INFO';
      detail += '；尚未挂载配套 2D 图纸或 DFM 报告进行跨源时间线对账。';
      suggestion = '可在上方挂载配套 DFM (.pptx/.ppt) 或 2D PDF 执行三源时间线同步核查。';
    }
    checks.push({
      ruleId: 'R-3D-02',
      title: '3D 数模与 DFM / 2D 图纸时间线及修改闭环同步校验',
      status,
      actualValue: `3D:${d3d || '—'}${hasDFM ? ` · DFM:${dDfm || '—'}(${dfmData.rev || '无版次'})` : ''}${d2d ? ` · 2D:${d2d}` : ''}`,
      detail,
      suggestion
    });
  }

  // R-3D-03: 3D Exact Bounding Box vs DFM Nominal Dimensions
  if (has3D) {
    const s3 = stepData.bbox.sorted;
    if (hasDFM && dfmData.nominalDims) {
      const sd = dfmData.nominalDims;
      const diffs = [0, 1, 2].map(i => +(s3[i] - sd[i]).toFixed(2));
      const maxAbs = Math.max(...diffs.map(Math.abs));
      const exactAxes = diffs.filter(d => Math.abs(d) <= 0.3).length;
      let status = 'PASS';
      let detail = `三轴外形包络与 DFM 标称尺寸高度吻合（最大偏差 ${maxAbs} mm）。`;
      let suggestion = '无需整改';
      if (maxAbs > 5.0) {
        status = 'FAIL';
        detail = `3D 实际包络 (${s3.join(' × ')} mm) 与 DFM 标称 (${sd.join(' × ')} mm) 在单轴存在显著差异 (${diffs.map(d => (d >= 0 ? '+' : '') + d).join(' / ')} mm，其中 ${exactAxes}/3 轴精确吻合)；高度疑似 3D 已包含中心柱/加长特征或数模与 DFM 所用版本不同！`;
        suggestion = '请核查最大偏差轴是否源于中心柱/安装耳/版本结构变更，确保模架厚度、滑块行程与最新 3D 包络一致。';
      } else if (maxAbs > 1.0) {
        status = 'WARNING';
        detail = `3D 顶点/圆环包络 (${s3.join(' × ')} mm) 与 DFM 标称 (${sd.join(' × ')} mm) 存在 ${maxAbs} mm 偏差（各轴差：${diffs.map(d => (d >= 0 ? '+' : '') + d).join(' / ')} mm），可能因含多实体中心柱或自由曲面弧顶外凸所致。`;
        suggestion = '建议在 CAD 中复核两版外形包络尺寸（尤其是装配高度与模架排位余量）。';
      }
      checks.push({
        ruleId: 'R-3D-03',
        title: '3D 实体包络尺寸 (L×W×H) 与 DFM 标称外形尺寸对账',
        status,
        actualValue: `3D实测: ${s3.join(' × ')} mm ｜ DFM标称: ${sd.join(' × ')} mm`,
        detail,
        suggestion
      });
    } else {
      checks.push({
        ruleId: 'R-3D-03',
        title: '3D 实体几何包络尺寸 (L×W×H) 自动测量',
        status: 'INFO',
        actualValue: `${s3.join(' × ')} ${stepData.lengthUnit}（X:${stepData.bbox.size[0]} / Y:${stepData.bbox.size[1]} / Z:${stepData.bbox.size[2]}）`,
        detail: `已基于 ${stepData.topology.vertices} 个 B-Rep 顶点与封闭圆环精确计算外形包络；挂载 DFM 报告后可自动执行三轴尺寸偏差对账。`,
        suggestion: '挂载 DFM (.pptx/.ppt) 后可自动比对 3D 包络与模厂标称外形尺寸。'
      });
    }
  }

  // R-3D-04: B-Rep Watertightness, Multi-Body Structure & Modeling Tolerance
  if (has3D) {
    const t = stepData.topology;
    const isOnePieceClaim = /一体式/.test(stepData.fileName);
    const isMultiClaim = /含中心柱|组件|总成|ASSY/i.test(stepData.fileName);
    let status = 'PASS';
    const notes = [];
    if (t.openShells > 0) {
      status = 'FAIL';
      notes.push(`检出 ${t.openShells} 个开放破面壳 (OPEN_SHELL)，存在非水密破面风险，模具分型可能失败`);
    }
    if (t.solidBodies > 1) {
      if (isOnePieceClaim) {
        status = 'FAIL';
        notes.push(`文件名声明“一体式”，但 STEP 实际包含 ${t.solidBodies} 个独立实体 (MANIFOLD_SOLID_BREP)`);
      } else {
        if (status === 'PASS') status = 'WARNING';
        const bodyDesc = (stepData.solidDetails || []).map(sd => `${sd.name}(${sd.sortedSize.join('×')}mm/${sd.faceCount}面)`).join('、');
        notes.push(`包含 ${t.solidBodies} 个独立封闭实体（${bodyDesc || stepData.solids.map(s => s.name).join('、')}${isMultiClaim ? '，与文件名含中心柱吻合' : ''}），开模/分型前须确认是否为嵌件注塑或需布尔合并`);
      }
    }
    if (stepData.uncertaintyMm != null && stepData.uncertaintyMm >= 0.05) {
      if (status === 'PASS') status = 'WARNING';
      notes.push(`STEP 建模容差偏粗 (${stepData.uncertaintyMm} mm，常规精密注塑件宜 ≤0.01 mm)`);
    }
    checks.push({
      ruleId: 'R-3D-04',
      title: '3D 实体水密性、多体拓扑与建模容差健康检查',
      status,
      actualValue: `实体:${t.solidBodies} · 封闭壳:${t.closedShells} · 破面壳:${t.openShells} · 总面:${t.advancedFaces} · 圆锥/拔模面:${t.cones} · 容差:${stepData.uncertaintyMm ?? '默认'}mm`,
      detail: notes.length ? notes.join('；') : `单实体完全水密封闭（${t.advancedFaces} 个面，含 ${t.cylinders} 个圆柱面、${t.cones} 个圆锥/拔模面、${t.toroids} 个环面圆角）。`,
      suggestion: status === 'PASS' ? '无需整改' : '请检查多体装配关系（是否含嵌件/独立中心柱），并在导出 STEP 时将几何容差控制在 ≤0.01 mm。'
    });
  }

  // R-3D-05: Claimed Hole Diameters vs Classified 3D Internal Holes + 3D PMI Check
  if (has3D) {
    const f3 = stepData.features3D || {};
    const holes = f3.internalHoles || [];
    const bosses = f3.externalBosses || [];
    const claimed = [...new Set([...stepData.claimedHoles, ...(dfmData?.targetDiameters || []).filter(d => d >= 3 && d <= 12).slice(0, 2)])];
    const allCylDias = stepData.majorCylinders.map(c => c.diameter);
    const matched = [], missing = [];
    for (const d of claimed) {
      const holeHit = holes.find(h => Math.abs(h.diameter - d) <= 0.15);
      const anyHit = allCylDias.find(cd => Math.abs(cd - d) <= 0.15);
      if (holeHit) matched.push(`⌀${d}(命中内孔⌀${holeHit.diameter}, 深${holeHit.lengthMm}mm)`);
      else if (anyHit != null) matched.push(`⌀${d}(命中圆柱面⌀${anyHit})`);
      else missing.push(`⌀${d}`);
    }
    let status = stepData.hasPMI ? 'PASS' : 'WARNING';
    const notes = [];
    if (matched.length) notes.push(`关键特征孔径核验命中：${matched.join('、')}`);
    if (missing.length) {
      status = 'WARNING';
      notes.push(`文件/DFM 提及孔径 ${missing.join('、')} 未在圆柱面中直接命中（可能为异形孔/锥孔或已变更）`);
    }
    notes.push(`B-Rep 法向自动分离：独立内孔 ${holes.length} 处 · 外凸台/柱 ${bosses.length} 处`);
    if (!stepData.hasPMI) {
      notes.push('该 STEP 为纯几何数模（不含 3D PMI 公差标注），须与受控 2D 图纸联合作为制造检验依据');
    }
    checks.push({
      ruleId: 'R-3D-05',
      title: '3D 内孔/凸台法向分类自检与 PMI (MBD) 完备性核查',
      status,
      actualValue: `内孔:${holes.length}处 · 外凸台:${bosses.length}处 · 微圆角:${stepData.microFillets.length}种 · 3D PMI:${stepData.hasPMI ? '含' : '无'}`,
      detail: notes.join('；'),
      suggestion: stepData.hasPMI ? '无需整改' : '纯几何 STEP 无法独立传递尺寸公差与形位公差，发包开模时务必绑定最新受控 2D PDF 图纸。'
    });
  }

  // R-3D-06: Material / Shrinkage / Mold Steel & DFM Change Closure
  if (hasDFM) {
    const matDfm = dfmData.materialNorm || dfmData.materialRaw;
    const mat2D = has2D ? normMaterialTag(meta2D.material || '') : '';
    const matConflict = mat2D && matDfm && mat2D !== matDfm;
    const isGf30 = /GF\s*30/i.test(matDfm);
    const shrinkNum = parseFloat(dfmData.shrinkage);
    const shrinkBad = isGf30 && Number.isFinite(shrinkNum) && (shrinkNum < 1.003 || shrinkNum > 1.008);
    const steelOk = /STAVAX|S136|H13|NAK80/i.test(dfmData.steelSpec);

    let status = 'PASS';
    const notes = [];
    if (matConflict) {
      status = 'FAIL';
      notes.push(`2D 图纸材料 (${meta2D.material}) 与 DFM 材料 (${dfmData.materialRaw}) 不一致`);
    }
    if (shrinkBad) {
      status = 'FAIL';
      notes.push(`PBT/PA+GF30% 收缩率 ${dfmData.shrinkage} 超出常规经验窗 (1.004~1.007)`);
    }
    if (isGf30 && dfmData.steelSpec && !steelOk) {
      status = 'WARNING';
      notes.push(`含 30% 玻纤高磨损材料，模仁钢材 (${dfmData.steelSpec}) 建议采用淬硬耐蚀钢 (如 STAVAX/S136 HRC50~54)`);
    }
    if (dfmData.changeProposals.length || dfmData.openConfirmCount) {
      if (status === 'PASS') status = 'WARNING';
      notes.push(`DFM 存在 ${dfmData.changeProposals.length} 项结构/拔模/公差变更建议及 ${dfmData.openConfirmCount} 处待签批/Open 项，须形成闭环记录`);
    }
    checks.push({
      ruleId: 'R-3D-06',
      title: '注塑材料、收缩率、模仁钢材与 DFM 变更待确认闭环核查',
      status,
      actualValue: `材料:${dfmData.materialRaw || '未标'} · 收缩率:${dfmData.shrinkage || '未标'} · 钢材:${dfmData.steelSpec || '未标'} · 变更项:${dfmData.changeProposals.length}`,
      detail: notes.length ? notes.join('；') : '材料牌号、收缩率及淬硬模仁钢材配置合理，无未决结构变更项。',
      suggestion: status === 'PASS' ? '无需整改' : '请逐条审核下方 DFM 变更建议（取消圆角/取消筋位/公差放宽/拔模方向），确认后同步更新 3D 数模与 2D 检验图。'
    });
  }

  // R-3D-07: 2D <-> 3D Geometric Feature-Instance Cross-Check (when both 2D & 3D are loaded!)
  if (has3D && has2D && dims2D.length > 0) {
    const f3 = stepData.features3D || {};
    const all3DDias = [
      ...(f3.internalHoles || []).map(h => ({ dia: h.exactDia, kind: '内孔', len: h.lengthMm })),
      ...(f3.externalBosses || []).map(b => ({ dia: b.exactDia, kind: '外圆柱', len: b.lengthMm })),
      ...stepData.majorCylinders.map(c => ({ dia: c.diameter, kind: '圆柱面', len: null }))
    ];
    const dims2DDia = dims2D.filter(d => d.prefix === '⌀' && d.nominal >= 2.0 && d.tolType !== 'reference');
    const matched2D = [], missed2D = [];
    for (const d of dims2DDia) {
      const hit = all3DDias.find(c => Math.abs(c.dia - d.nominal) <= Math.max(0.15, (d.bandwidth || 0) * 1.5));
      if (hit) matched2D.push(`2D ⌀${d.nominal} ↔ 3D ${hit.kind}⌀${hit.dia}`);
      else missed2D.push(`⌀${d.nominal}`);
    }
    // Check 2D largest linear dimensions against 3D envelope L/W/H
    const max2DLin = Math.max(0, ...dims2D.filter(d => !d.isAngular && d.prefix !== 'R' && d.prefix !== 'M').map(d => d.nominal));
    const max3DL = stepData.bbox.sorted[0] || 0;
    const envMismatch = max2DLin > 0 && max3DL > 0 && Math.abs(max2DLin - max3DL) > max3DL * 0.25 && max2DLin > max3DL * 1.15;

    let status = 'PASS';
    const notes = [];
    if (dims2DDia.length > 0) {
      const hitRate = Math.round((matched2D.length / dims2DDia.length) * 100);
      if (matched2D.length === 0) {
        status = 'FAIL';
        notes.push(`2D 标注的 ${dims2DDia.length} 处主要直径 (${missed2D.slice(0, 5).join('、')}) 在 3D STEP 圆柱面中 0 命中，高度疑似 2D 与 3D 并非同一零件或尺寸已发生重大变更！`);
      } else if (missed2D.length > 0) {
        status = hitRate < 60 ? 'FAIL' : 'WARNING';
        notes.push(`2D/3D 直径特征命中率 ${hitRate}%（命中 ${matched2D.length}/${dims2DDia.length}：${matched2D.slice(0, 3).join('；')}；未在 3D 直接命中：${missed2D.slice(0, 4).join('、')}）`);
      } else {
        notes.push(`2D 全部 ${dims2DDia.length} 处直径特征在 3D B-Rep 圆柱面中 100% 匹配命中（${matched2D.slice(0, 4).join('；')}）`);
      }
    }
    if (envMismatch) {
      status = 'FAIL';
      notes.push(`2D 最大标注尺寸 (${max2DLin} mm) 超出 3D 最大外形包络 (${max3DL} mm) 超过 15%，存在 2D 改数未同步 3D 或跨图错配风险`);
    }
    if (notes.length) {
      checks.push({
        ruleId: 'R-3D-07',
        title: '2D 工程图 ↔ 3D B-Rep 特征实例级尺寸一致性对账',
        status,
        actualValue: `2D直径:${dims2DDia.length}处 · 命中:${matched2D.length} · 2D最大尺寸:${max2DLin || '—'}mm vs 3D最大包络:${max3DL}mm`,
        detail: notes.join('；'),
        suggestion: status === 'PASS' ? '无需整改' : '请核查未命中直径或包络偏差特征，确认是否存在 2D 手动覆盖尺寸、未关联升版或加载了非配套零件数模。'
      });
    }
  }

  // R-3D-08: 3D Draft Angle & Side-Action / Undercut DFM Check
  if (has3D && stepData.features3D?.draft) {
    const dr = stepData.features3D.draft.axes[activePullAxis];
    const sideCount = dr.sideActionHoles.length;
    const zeroCount = dr.zeroDraftTotal;
    const lowCount = dr.lowDraftTotal;
    let status = 'PASS';
    const notes = [];
    if (zeroCount > 0) {
      status = isGfPlastic ? (zeroCount >= 8 ? 'FAIL' : 'WARNING') : 'INFO';
      notes.push(`沿 ${activePullAxis} 轴脱模方向检出 ${zeroCount} 处近似 0° 零拔模面/直壁（平面 ${dr.zeroDraftPlanes} 处 + 顺轴直孔/柱 ${dr.zeroDraftCyls} 处）${isGfPlastic ? '，玻纤增强塑料易产生顶出拉伤、粘模或顶白' : ''}`);
    }
    if (lowCount > 0) {
      if (status === 'PASS' && isGfPlastic) status = 'WARNING';
      notes.push(`检出 ${lowCount} 处小拔模角面 (0.5°~1.5°)，含玻纤/咬花表面建议 ≥ 1.0°~1.5°`);
    }
    if (sideCount > 0) {
      if (status === 'PASS') status = 'WARNING';
      const sampleSide = dr.sideActionHoles.slice(0, 4).map(h => `⌀${h.diameter}(${h.axisTag})`).join('、');
      notes.push(`检出 ${sideCount} 处垂直于 ${activePullAxis} 脱模轴的侧向孔/倒扣特征（如 ${sampleSide}），模具需设计滑块/斜顶抽芯机构`);
    }
    if (dr.draftedCones + dr.goodDraftPlanes > 0) {
      notes.push(`已识别 ${dr.goodDraftPlanes} 处合规斜壁平面与 ${dr.draftedCones} 处圆锥拔模面`);
    }
    checks.push({
      ruleId: 'R-3D-08',
      title: `3D 脱模拔模角与侧向抽芯/倒扣 DFM 检查（${activePullAxis} 轴主脱模）`,
      status,
      actualValue: `零拔模(<0.5°):${zeroCount} · 偏小(0.5°~1.5°):${lowCount} · 合规斜/锥面:${dr.goodDraftPlanes + dr.draftedCones} · 侧孔/滑块:${sideCount}`,
      detail: notes.join('；') || `沿 ${activePullAxis} 轴脱模拔模条件良好，未检出显著零拔模壁或侧向抽芯孔。`,
      suggestion: status === 'PASS' || status === 'INFO'
        ? '可切换上方 X/Y/Z 脱模轴进一步复核不同分型方案'
        : '建议对主要立壁与加强筋补充 1°~1.5° 拔模斜度（玻纤件/咬花面 ≥ 1.5°），并复核侧向孔滑块抽芯空间与分型线。'
    });
  }

  // R-3D-09: 3D Opposing-Plane Wall Thickness Uniformity & Sink-Mark Risk Check
  if (has3D && stepData.features3D?.wallThickness?.sampleCount > 0) {
    const wt = stepData.features3D.wallThickness;
    let status = 'PASS';
    const notes = [];
    if (wt.minMm < 0.8 && isGfPlastic) {
      status = 'FAIL';
      notes.push(`检出极薄壁/薄筋区 ${wt.minMm} mm（< 0.8 mm，共 ${wt.thinCount} 处 <1.0mm），玻纤料充模困难易短射或翘曲`);
    } else if (wt.thinCount > 0) {
      status = 'WARNING';
      notes.push(`检出 ${wt.thinCount} 处薄壁区（最小 ${wt.minMm} mm < 1.0 mm），需评估流动充填与强度`);
    }
    if (wt.thickCount > 0 && isGfPlastic) {
      if (status === 'PASS') status = 'WARNING';
      notes.push(`检出 ${wt.thickCount} 处局部厚壁区（> 4.5 mm，最大 ${wt.maxMm} mm），存在注塑缩痕、真空泡与冷却周期拉长风险`);
    }
    if (wt.uniformityRatio != null && wt.uniformityRatio > 2.2) {
      if (status === 'PASS') status = 'WARNING';
      notes.push(`壁厚均匀比 P90/中位 = ${wt.uniformityRatio}（> 2.2），厚薄过渡较大易引起不均收缩变形`);
    }
    checks.push({
      ruleId: 'R-3D-09',
      title: '3D 壁厚分布均匀性、薄壁短射与厚壁缩痕 DFM 检查',
      status,
      actualValue: `最小:${wt.minMm}mm · 中位:${wt.nominalMm}mm · P90:${wt.p90Mm}mm · 最大:${wt.maxMm}mm · 均匀比:${wt.uniformityRatio ?? '—'} (${wt.sampleCount}组对置面)`,
      detail: notes.length ? notes.join('；') : `对置平行面采样 ${wt.sampleCount} 组，主体壁厚中位 ${wt.nominalMm} mm（P10~P90: ${wt.p10Mm}~${wt.p90Mm} mm），均匀性良好。`,
      suggestion: status === 'PASS'
        ? '无需整改'
        : '注塑件主体壁厚宜控制在 1.5~3.2 mm 且加强筋厚 ≤ 0.6×主壁厚；厚壁区建议掏胶减重防缩痕，极薄壁区核查模流填充压力。'
    });
  }

  // R-3D-10: 3D Deep-Hole L/D Ratio, Slender Pillars & Multi-Body Spatial Overlap Check
  if (has3D) {
    const f3 = stepData.features3D || {};
    const deepHoles = f3.deepHoles || [];
    const slenderBosses = f3.slenderBosses || [];
    const overlaps = stepData.bodyOverlaps || [];
    if (deepHoles.length > 0 || slenderBosses.length > 0 || overlaps.length > 0 || stepData.topology.solidBodies > 1) {
      let status = 'PASS';
      const notes = [];
      if (deepHoles.length > 0) {
        status = 'WARNING';
        notes.push(`检出 ${deepHoles.length} 处高深径比深孔 (L/D > 4)：${deepHoles.slice(0, 3).map(h => `⌀${h.diameter}×深${h.lengthMm}mm (L/D=${h.ldRatio})`).join('、')}，型芯细长易偏心折弯或钻孔排屑困难`);
      }
      if (slenderBosses.length > 0) {
        if (status === 'PASS') status = 'WARNING';
        notes.push(`检出 ${slenderBosses.length} 处细长凸柱 (H/D > 4.5)：${slenderBosses.slice(0, 3).map(b => `⌀${b.diameter}×高${b.lengthMm}mm (H/D=${b.ldRatio})`).join('、')}，建议根部加筋或圆角防根部断裂`);
      }
      if (overlaps.length > 0) {
        if (status === 'PASS') status = 'WARNING';
        notes.push(`多实体包围盒空间重叠 ${overlaps.length} 对：${overlaps.slice(0, 2).map(o => `${o.bodyA} ∩ ${o.bodyB} (${o.overlapBoxMm.join('×')}mm)`).join('；')}，须确认系嵌套嵌件还是干涉/未布尔合并`);
      }
      checks.push({
        ruleId: 'R-3D-10',
        title: '3D 深窄孔/细长凸柱 (L/D) 可制造性与多实体干涉初检',
        status,
        actualValue: `深孔(L/D>4):${deepHoles.length}处 · 细长柱(H/D>4.5):${slenderBosses.length}处 · 多体空间重叠:${overlaps.length}对`,
        detail: notes.length ? notes.join('；') : '内孔深径比与凸台高径比均在常规可制造窗口内，多实体无包围盒重叠干涉。',
        suggestion: status === 'PASS' ? '无需整改' : '对 L/D > 4 的小孔建议评估台阶孔或两端对穿型芯；多实体重叠请核实是否需布尔合并或定义金属嵌件配合间隙。'
      });
    }
  }

  const counts = { PASS: 0, WARNING: 0, FAIL: 0, INFO: 0 };
  for (const c of checks) counts[c.status] = (counts[c.status] || 0) + 1;

  // Side-by-side comparison matrix
  const wt = stepData?.features3D?.wallThickness;
  const dr = activePullAxis ? stepData?.features3D?.draft?.axes?.[activePullAxis] : null;
  const matrix = [
    {
      field: '文件 / 模号',
      v2d: has2D ? (edm2D.rawDoc?.name || meta2D.drawingNo || '—') : '未挂载',
      v3d: has3D ? stepData.fileName : '未挂载',
      vDfm: hasDFM ? `${dfmData.moldNo ? `[${dfmData.moldNo}] ` : ''}${dfmData.fileName}` : '未挂载'
    },
    {
      field: '料号 / PRODUCT',
      v2d: has2D ? ([meta2D.partCode, meta2D.drawingNo].filter(Boolean).join(' / ') || '—') : '—',
      v3d: has3D ? `文件名:${stepData.filePartCodes.join('/') || '—'} ｜ 内部:${stepData.primaryProduct?.id || '—'}` : '—',
      vDfm: hasDFM ? (dfmData.partCodes.join(' / ') || '未标零件号') : '—'
    },
    {
      field: '日期 / 版本',
      v2d: has2D ? (`2D:${meta2D.revision || '—'} / 3D:${meta2D.rev3D || '—'} ${meta2D.date || ''}`).trim() : '—',
      v3d: has3D ? `${stepData.header.isoDate || '—'} (${stepData.header.originatingSystem || 'CAD'})` : '—',
      vDfm: hasDFM ? `${dfmData.date || '—'} ${dfmData.rev || ''}`.trim() : '—'
    },
    {
      field: '外形包络 (L×W×H)',
      v2d: has2D ? (dims2D.length ? `提取 ${dims2D.length} 处尺寸（最大 ${Math.max(0, ...dims2D.filter(d => !d.isAngular).map(d => d.nominal))}mm）` : '以 2D 视图为准') : '—',
      v3d: has3D ? `${stepData.bbox.sorted.join(' × ')} ${stepData.lengthUnit}` : '—',
      vDfm: hasDFM ? (dfmData.nominalDimsRaw || '未标') : '—'
    },
    {
      field: '材料 / 工艺 / 3D-DFM',
      v2d: has2D ? (meta2D.material || '—') : '—',
      v3d: has3D ? `内孔:${stepData.features3D?.internalHoles?.length ?? 0} · 凸台:${stepData.features3D?.externalBosses?.length ?? 0} · 壁厚中位:${wt?.nominalMm ?? '—'}mm · 零拔模(${activePullAxis}):${dr?.zeroDraftTotal ?? '—'}` : '—',
      vDfm: hasDFM ? `${dfmData.materialRaw || '—'} / 收缩${dfmData.shrinkage || '—'} / ${dfmData.steelSpec || '—'}` : '—'
    }
  ];

  return { checks, counts, matrix, activePullAxis };
}

// --- 4.5 3D-to-3D STEP Revision Comparison Engine ---
export function compareStepModels(stepA, stepB) {
  if (!stepA || !stepB) return null;
  const sA = stepA.bbox.sorted, sB = stepB.bbox.sorted;
  const envDelta = [0, 1, 2].map(i => +(sB[i] - sA[i]).toFixed(2));
  const faceDelta = stepB.topology.advancedFaces - stepA.topology.advancedFaces;
  const solidDelta = stepB.topology.solidBodies - stepA.topology.solidBodies;

  const holesA = stepA.features3D?.internalHoles || [];
  const holesB = stepB.features3D?.internalHoles || [];
  const addedHoles = holesB.filter(hb => !holesA.some(ha => Math.abs(ha.diameter - hb.diameter) <= 0.15 && ha.axisTag === hb.axisTag));
  const removedHoles = holesA.filter(ha => !holesB.some(hb => Math.abs(ha.diameter - hb.diameter) <= 0.15 && ha.axisTag === hb.axisTag));

  const wtA = stepA.features3D?.wallThickness?.nominalMm ?? null;
  const wtB = stepB.features3D?.wallThickness?.nominalMm ?? null;
  const drA = stepA.features3D?.draft?.axes?.[stepA.features3D.draft.defaultPullAxis]?.zeroDraftTotal ?? null;
  const drB = stepB.features3D?.draft?.axes?.[stepB.features3D.draft.defaultPullAxis]?.zeroDraftTotal ?? null;

  const summary = [];
  if (Math.max(...envDelta.map(Math.abs)) > 0.2) {
    summary.push(`包络变化 [${envDelta.map(d => (d >= 0 ? '+' : '') + d).join(' / ')}] mm`);
  } else {
    summary.push('三轴包络尺寸基本一致');
  }
  if (solidDelta !== 0) summary.push(`实体数 ${stepA.topology.solidBodies} → ${stepB.topology.solidBodies}`);
  summary.push(`总面数 ${stepA.topology.advancedFaces} → ${stepB.topology.advancedFaces} (${faceDelta >= 0 ? '+' : ''}${faceDelta})`);
  if (addedHoles.length) summary.push(`新增内孔类型 ${addedHoles.length} 处`);
  if (removedHoles.length) summary.push(`减少内孔类型 ${removedHoles.length} 处`);

  return {
    fileA: stepA.fileName,
    fileB: stepB.fileName,
    envA: sA,
    envB: sB,
    envDelta,
    solidDelta,
    faceDelta,
    addedHoles: addedHoles.slice(0, 10),
    removedHoles: removedHoles.slice(0, 10),
    wallMedianDelta: (wtA != null && wtB != null) ? +(wtB - wtA).toFixed(2) : null,
    zeroDraftDelta: (drA != null && drB != null) ? (drB - drA) : null,
    summary: summary.join('；')
  };
}

// --- 5. Zero-Dependency Interactive HTML5 Canvas 3D CAD & DFM Heatmap Viewer ---
export function createStepWireframeViewer(canvas, stepData) {
  if (!canvas || !stepData?.wireframe) return null;
  const ctx = canvas.getContext('2d');
  const { center, radius, segments } = stepData.wireframe;
  const [cx, cy, cz] = center;
  const scaleNorm = radius > 0 ? 1 / radius : 1;

  const segCount = segments.length;
  const buf = new Float32Array(segCount * 6);
  const circleFlags = new Uint8Array(segCount);
  const dfmFlags = new Uint8Array(segCount);
  const featFlags = new Uint8Array(segCount);
  for (let i = 0; i < segCount; i++) {
    const s = segments[i];
    const o = i * 6;
    buf[o] = (s[0] - cx) * scaleNorm;
    buf[o + 1] = (s[1] - cy) * scaleNorm;
    buf[o + 2] = (s[2] - cz) * scaleNorm;
    buf[o + 3] = (s[3] - cx) * scaleNorm;
    buf[o + 4] = (s[4] - cy) * scaleNorm;
    buf[o + 5] = (s[5] - cz) * scaleNorm;
    circleFlags[i] = s[6] ? 1 : 0;
    dfmFlags[i] = s[7] || 0;
    featFlags[i] = s[8] || 0;
  }

  const bMin = stepData.bbox.min.map((v, i) => (v - center[i]) * scaleNorm);
  const bMax = stepData.bbox.max.map((v, i) => (v - center[i]) * scaleNorm);
  const boxCorners = [
    [bMin[0], bMin[1], bMin[2]], [bMax[0], bMin[1], bMin[2]],
    [bMax[0], bMax[1], bMin[2]], [bMin[0], bMax[1], bMin[2]],
    [bMin[0], bMin[1], bMax[2]], [bMax[0], bMin[1], bMax[2]],
    [bMax[0], bMax[1], bMax[2]], [bMin[0], bMax[1], bMax[2]]
  ];
  const boxEdges = [[0,1],[1,2],[2,3],[3,0],[4,5],[5,6],[6,7],[7,4],[0,4],[1,5],[2,6],[3,7]];

  let yaw = 0.65, pitch = 0.45, zoom = 1.0, showBox = true;
  let colorMode = 'cad'; // 'cad' | 'dfm' | 'features'
  let dragging = false, lastX = 0, lastY = 0;

  const project = (x, y, z, cosY, sinY, cosP, sinP, W, H, sc) => {
    const x1 = x * cosY + z * sinY;
    const z1 = -x * sinY + z * cosY;
    const y2 = y * cosP - z1 * sinP;
    const z2 = y * sinP + z1 * cosP;
    const persp = 3.6 / (3.6 - z2 * 0.65);
    return [W / 2 + x1 * sc * persp, H / 2 - y2 * sc * persp, z2];
  };

  function draw() {
    const rect = canvas.getBoundingClientRect();
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const W = Math.max(260, Math.round(rect.width || canvas.width || 560));
    const H = Math.max(220, Math.round(rect.height || canvas.height || 340));
    if (canvas.width !== Math.round(W * dpr) || canvas.height !== Math.round(H * dpr)) {
      canvas.width = Math.round(W * dpr);
      canvas.height = Math.round(H * dpr);
    }
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    const bg = ctx.createLinearGradient(0, 0, 0, H);
    bg.addColorStop(0, '#f5f8f7');
    bg.addColorStop(1, '#e8f0ee');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, W, H);

    const cosY = Math.cos(yaw), sinY = Math.sin(yaw);
    const cosP = Math.cos(pitch), sinP = Math.sin(pitch);
    const sc = Math.min(W, H) * 0.41 * zoom;

    if (showBox) {
      const pc = boxCorners.map(c => project(c[0], c[1], c[2], cosY, sinY, cosP, sinP, W, H, sc));
      ctx.save();
      ctx.strokeStyle = 'rgba(22, 101, 52, 0.35)';
      ctx.setLineDash([4, 4]);
      ctx.lineWidth = 1;
      ctx.beginPath();
      for (const [a, b] of boxEdges) {
        ctx.moveTo(pc[a][0], pc[a][1]);
        ctx.lineTo(pc[b][0], pc[b][1]);
      }
      ctx.stroke();
      ctx.restore();
    }

    const backPath = new Path2D();
    const frontPath = new Path2D();
    const accent1 = new Path2D(); // circle / zeroDraft(red) / hole(blue)
    const accent2 = new Path2D(); // lowDraft(amber) / boss(emerald)
    const accent3 = new Path2D(); // sideAction(purple)

    for (let i = 0; i < segCount; i++) {
      const o = i * 6;
      const p1 = project(buf[o], buf[o + 1], buf[o + 2], cosY, sinY, cosP, sinP, W, H, sc);
      const p2 = project(buf[o + 3], buf[o + 4], buf[o + 5], cosY, sinY, cosP, sinP, W, H, sc);
      const zm = (p1[2] + p2[2]) * 0.5;
      if (colorMode === 'dfm') {
        const dt = dfmFlags[i];
        if (dt === 4) { accent3.moveTo(p1[0], p1[1]); accent3.lineTo(p2[0], p2[1]); }
        else if (dt === 2) { accent1.moveTo(p1[0], p1[1]); accent1.lineTo(p2[0], p2[1]); }
        else if (dt === 3) { accent2.moveTo(p1[0], p1[1]); accent2.lineTo(p2[0], p2[1]); }
        else if (zm >= 0) { frontPath.moveTo(p1[0], p1[1]); frontPath.lineTo(p2[0], p2[1]); }
        else { backPath.moveTo(p1[0], p1[1]); backPath.lineTo(p2[0], p2[1]); }
      } else if (colorMode === 'features') {
        const ft = featFlags[i];
        if (ft === 5) { accent1.moveTo(p1[0], p1[1]); accent1.lineTo(p2[0], p2[1]); }
        else if (ft === 6) { accent2.moveTo(p1[0], p1[1]); accent2.lineTo(p2[0], p2[1]); }
        else if (zm >= 0) { frontPath.moveTo(p1[0], p1[1]); frontPath.lineTo(p2[0], p2[1]); }
        else { backPath.moveTo(p1[0], p1[1]); backPath.lineTo(p2[0], p2[1]); }
      } else {
        if (circleFlags[i] && zm > -0.15) {
          accent1.moveTo(p1[0], p1[1]);
          accent1.lineTo(p2[0], p2[1]);
        } else if (zm >= 0) {
          frontPath.moveTo(p1[0], p1[1]);
          frontPath.lineTo(p2[0], p2[1]);
        } else {
          backPath.moveTo(p1[0], p1[1]);
          backPath.lineTo(p2[0], p2[1]);
        }
      }
    }

    ctx.lineCap = 'round';
    ctx.strokeStyle = colorMode === 'cad' ? 'rgba(100, 126, 122, 0.34)' : 'rgba(120, 138, 134, 0.22)';
    ctx.lineWidth = 0.7;
    ctx.stroke(backPath);

    ctx.strokeStyle = colorMode === 'cad' ? 'rgba(20, 56, 53, 0.85)' : 'rgba(65, 92, 88, 0.45)';
    ctx.lineWidth = colorMode === 'cad' ? 1.05 : 0.85;
    ctx.stroke(frontPath);

    if (colorMode === 'dfm') {
      ctx.strokeStyle = 'rgba(217, 119, 6, 0.88)'; ctx.lineWidth = 1.3; ctx.stroke(accent2);
      ctx.strokeStyle = 'rgba(220, 38, 38, 0.90)'; ctx.lineWidth = 1.45; ctx.stroke(accent1);
      ctx.strokeStyle = 'rgba(147, 51, 234, 0.92)'; ctx.lineWidth = 1.6; ctx.stroke(accent3);
    } else if (colorMode === 'features') {
      ctx.strokeStyle = 'rgba(22, 163, 74, 0.88)'; ctx.lineWidth = 1.35; ctx.stroke(accent2);
      ctx.strokeStyle = 'rgba(37, 99, 235, 0.92)'; ctx.lineWidth = 1.4; ctx.stroke(accent1);
    } else {
      ctx.strokeStyle = 'rgba(37, 99, 235, 0.78)'; ctx.lineWidth = 1.0; ctx.stroke(accent1);
    }

    // XYZ triad
    const ox = 38, oy = H - 34, al = 20;
    const axes = [
      { v: [1, 0, 0], c: '#dc2626', t: 'X' },
      { v: [0, 1, 0], c: '#16a34a', t: 'Y' },
      { v: [0, 0, 1], c: '#2563eb', t: 'Z' }
    ];
    ctx.font = '600 11px system-ui, sans-serif';
    for (const ax of axes) {
      const x1 = ax.v[0] * cosY + ax.v[2] * sinY;
      const z1 = -ax.v[0] * sinY + ax.v[2] * cosY;
      const y2 = ax.v[1] * cosP - z1 * sinP;
      ctx.strokeStyle = ax.c;
      ctx.fillStyle = ax.c;
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      ctx.moveTo(ox, oy);
      ctx.lineTo(ox + x1 * al, oy - y2 * al);
      ctx.stroke();
      ctx.fillText(ax.t, ox + x1 * (al + 8) - 3, oy - y2 * (al + 8) + 4);
    }

    // HUD summary top-left + mode legend bottom-right
    ctx.fillStyle = 'rgba(24, 36, 37, 0.82)';
    ctx.font = '600 11px system-ui, sans-serif';
    ctx.fillText(`包络 ${stepData.bbox.sorted.join(' × ')} ${stepData.lengthUnit} · ${stepData.topology.advancedFaces} 面 · ${segCount} 边（拖拽旋转 / 滚轮缩放）`, 12, 20);

    if (colorMode === 'dfm') {
      ctx.fillStyle = 'rgba(255,255,255,0.86)';
      ctx.fillRect(W - 235, H - 28, 224, 20);
      ctx.fillStyle = '#dc2626'; ctx.fillText('■ 零拔模', W - 228, H - 14);
      ctx.fillStyle = '#d97706'; ctx.fillText('■ 偏小拔模', W - 168, H - 14);
      ctx.fillStyle = '#9333ea'; ctx.fillText('■ 侧孔/滑块', W - 96, H - 14);
    } else if (colorMode === 'features') {
      ctx.fillStyle = 'rgba(255,255,255,0.86)';
      ctx.fillRect(W - 180, H - 28, 170, 20);
      ctx.fillStyle = '#2563eb'; ctx.fillText('■ 内孔特征', W - 172, H - 14);
      ctx.fillStyle = '#16a34a'; ctx.fillText('■ 外凸台/柱', W - 94, H - 14);
    }
  }

  const onDown = e => {
    dragging = true;
    lastX = e.clientX;
    lastY = e.clientY;
    canvas.setPointerCapture?.(e.pointerId);
    canvas.style.cursor = 'grabbing';
  };
  const onMove = e => {
    if (!dragging) return;
    yaw += (e.clientX - lastX) * 0.01;
    pitch = Math.max(-1.45, Math.min(1.45, pitch + (e.clientY - lastY) * 0.01));
    lastX = e.clientX;
    lastY = e.clientY;
    draw();
  };
  const onUp = () => { dragging = false; canvas.style.cursor = 'grab'; };
  const onWheel = e => {
    e.preventDefault();
    zoom = Math.max(0.45, Math.min(4.5, zoom * Math.exp(-e.deltaY * 0.0012)));
    draw();
  };
  const onDbl = () => { yaw = 0.65; pitch = 0.45; zoom = 1.0; draw(); };

  canvas.style.cursor = 'grab';
  canvas.addEventListener('pointerdown', onDown);
  canvas.addEventListener('pointermove', onMove);
  canvas.addEventListener('pointerup', onUp);
  canvas.addEventListener('pointercancel', onUp);
  canvas.addEventListener('wheel', onWheel, { passive: false });
  canvas.addEventListener('dblclick', onDbl);
  const ro = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(draw) : null;
  ro?.observe(canvas);

  draw();

  return {
    setView(preset) {
      if (preset === 'iso') { yaw = 0.65; pitch = 0.45; }
      else if (preset === 'front') { yaw = 0; pitch = 0; }
      else if (preset === 'top') { yaw = 0; pitch = Math.PI / 2 - 0.01; }
      else if (preset === 'side') { yaw = Math.PI / 2; pitch = 0; }
      draw();
    },
    setColorMode(mode) {
      if (['cad', 'dfm', 'features'].includes(mode)) {
        colorMode = mode;
        draw();
      }
      return colorMode;
    },
    toggleBox() { showBox = !showBox; draw(); return showBox; },
    reset() { yaw = 0.65; pitch = 0.45; zoom = 1.0; colorMode = 'cad'; draw(); },
    destroy() {
      canvas.removeEventListener('pointerdown', onDown);
      canvas.removeEventListener('pointermove', onMove);
      canvas.removeEventListener('pointerup', onUp);
      canvas.removeEventListener('pointercancel', onUp);
      canvas.removeEventListener('wheel', onWheel);
      canvas.removeEventListener('dblclick', onDbl);
      ro?.disconnect();
    }
  };
}
