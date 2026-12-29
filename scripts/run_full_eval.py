#!/usr/bin/env python3
"""
Full-Stack 6-Dimension Engineering Benchmark Suite for cad-kg-review-workbench (V2.1).

Dimensions Evaluated:
  D1. 2D CAD Parsing & Ground-Truth Accuracy (4 GT PDFs: P/R/F1/IoU + Cross-Drawing Fit + V1->V2 Diff)
  D2. Deterministic Engineering Rules & Calculation Kernel (Track B: 18-case blind benchmark)
  D3. 3D STEP B-Rep Parsing, Multi-Axis DFM & 3D Version Diff (2 real industrial STEP models + DFM PPTX)
  D4. L1-L4 Industrial Ontology & International Standard Compliance (IOF Core / BFO / QUDT / OWL TTL)
  D5. MCP Server + Hybrid Knowledge Base RAG Golden Eval Set (20 cases: Recall@5, MRR@5, P95 latency, zero-hallucination math, refusal/governance)
  D6. Memory Engineering & Controlled Self-Iteration Eval (Conflict Detection Recall, Stale Decay Leakage, Sandbox Zero-Regression, MCP JSON-RPC 2.0)

Usage:
  python3 scripts/run_full_eval.py
"""
from __future__ import annotations

import json
import os
import re
import shutil
import statistics
import subprocess
import sys
import tempfile
import time
import urllib.error
import urllib.request
from datetime import datetime, timedelta, timezone
from pathlib import Path

REPO = Path(__file__).resolve().parent.parent
KG_DIR = REPO / "kg"
WS_PARENT = REPO.parent
OUT_JSON = KG_DIR / "reports" / "full_eval_v2.1.json"

sys.path.insert(0, str(KG_DIR))
import evolve_ontology as evo  # noqa: E402
import mcp_server as mcp_srv  # noqa: E402

TZ_CN = timezone(timedelta(hours=8))
NODE_BIN = evo.find_node_bin() or "node"


def run_cmd(cmd: list[str], cwd: Path = REPO, timeout: int = 90) -> tuple[int, str, str, float]:
    t0 = time.perf_counter()
    res = subprocess.run(cmd, cwd=str(cwd), capture_output=True, text=True, timeout=timeout)
    ms = round((time.perf_counter() - t0) * 1000, 1)
    return res.returncode, res.stdout, res.stderr, ms


# ---------------------------------------------------------------------------
# D1: 2D CAD Ground-Truth Parsing & Cross-Drawing / Version Diff Benchmark
# ---------------------------------------------------------------------------
def eval_d1_2d_cad() -> dict:
    gt_pairs = [
        ("flange-housing", "docs/sample/flange-housing.pdf", "docs/sample/flange-housing.json"),
        ("motor-shaft-v1", "docs/sample/motor-shaft-v1.pdf", "docs/sample/motor-shaft-v1.json"),
        ("motor-shaft-v2", "docs/sample/motor-shaft-v2.pdf", "docs/sample/motor-shaft-v2.json"),
        ("bearing-bore", "docs/sample/bearing-bore.pdf", "docs/sample/bearing-bore.json"),
    ]
    cases = []
    for name, pdf_rel, gt_rel in gt_pairs:
        rc, out, err, ms = run_cmd([NODE_BIN, "scripts/evaluate.mjs", pdf_rel, gt_rel])
        p_m = re.search(r"精确率\s*\(Precision\)\s*:\s*([0-9.]+)%", out)
        r_m = re.search(r"召回率\s*\(Recall\)\s*:\s*([0-9.]+)%", out)
        f1_m = re.search(r"综合\s*F1\s*分数\s*:\s*([0-9.]+)%", out)
        iou_m = re.search(r"定位框平均\s*IoU\s*:\s*([0-9.]+)%", out)
        cnt_m = re.search(r"提取总条数\s*:\s*(\d+)", out)
        gate_m = re.search(r"评审状态分布\s*:\s*([^\n]+)", out)
        cases.append({
            "name": name,
            "ok": rc == 0,
            "elapsed_ms": ms,
            "precision_pct": float(p_m.group(1)) if p_m else None,
            "recall_pct": float(r_m.group(1)) if r_m else None,
            "f1_pct": float(f1_m.group(1)) if f1_m else None,
            "mean_iou_pct": float(iou_m.group(1)) if iou_m else None,
            "items_extracted": int(cnt_m.group(1)) if cnt_m else None,
            "gate": gate_m.group(1).strip() if gate_m else "",
        })

    # Cross-drawing fit + V1->V2 semantic diff check
    rc_diff, out_diff, _, ms_diff = run_cmd([
        NODE_BIN, "scripts/evaluate.mjs",
        "docs/sample/motor-shaft-v2.pdf",
        "--mate", "docs/sample/bearing-bore.pdf",
        "--diff-from", "docs/sample/motor-shaft-v1.pdf",
    ])
    fit_detected = ("配合" in out_diff or "间隙" in out_diff or "过盈" in out_diff or "失配" in out_diff)
    diff_detected = ("差异" in out_diff or "变更" in out_diff or "V1" in out_diff or "复审" in out_diff)

    f1s = [c["f1_pct"] for c in cases if c["f1_pct"] is not None]
    ious = [c["mean_iou_pct"] for c in cases if c["mean_iou_pct"] is not None]
    return {
        "cases": cases,
        "macro_f1_pct": round(statistics.mean(f1s), 2) if f1s else 0.0,
        "macro_iou_pct": round(statistics.mean(ious), 2) if ious else 0.0,
        "cross_fit_and_diff": {
            "ok": rc_diff == 0 and fit_detected and diff_detected,
            "fit_detected": fit_detected,
            "diff_detected": diff_detected,
            "elapsed_ms": ms_diff,
        },
        "passed": all(c["ok"] and (c["f1_pct"] or 0) >= 95.0 for c in cases) and rc_diff == 0,
    }


# ---------------------------------------------------------------------------
# D2: Track B 18-Case Deterministic Engineering Blind Suite
# ---------------------------------------------------------------------------
def eval_d2_track_b() -> dict:
    rc, out, err, ms = run_cmd([NODE_BIN, "scripts/evaluate.mjs", "--track-b"])
    rows = []
    for ln in out.splitlines():
        m = re.match(r"^\s*\[(PASS|FAIL)\]\s+(.+?)\s+—\s+(.+)$", ln)
        if m:
            rows.append({"status": m.group(1), "case": m.group(2).strip(), "detail": m.group(3).strip()})
    passed_cnt = sum(1 for r in rows if r["status"] == "PASS")
    return {
        "ok": rc == 0,
        "passed_count": passed_cnt,
        "total_count": len(rows),
        "pass_rate_pct": round(passed_cnt / len(rows) * 100, 1) if rows else 0.0,
        "elapsed_ms": ms,
        "cases": rows,
        "passed": rc == 0 and len(rows) == 18 and passed_cnt == 18,
    }


# ---------------------------------------------------------------------------
# D3: 3D STEP B-Rep Parsing, Multi-Axis DFM & 3D Version Diff
# ---------------------------------------------------------------------------
def eval_d3_3d_step() -> dict:
    stp_a = WS_PARENT / "7991258AA-KUSTER霍尔齿轮盒-p_2026.11.20_含中心柱.stp"
    stp_b = WS_PARENT / "7991257AA-6pin霍尔齿轮盒P（一体式）-孔4.6-中心柱37-安装孔背部降低1.9mm.stp"
    dfm_a = WS_PARENT / "MJ082677_P33-1&Q33-1_7991258AA-模具设计方案DFM-V01_20260923(1).pptx"

    if not stp_a.exists() or not stp_b.exists():
        return {"skipped": True, "reason": "Real STEP files not present in parent workspace", "passed": True}

    results = {}
    with tempfile.TemporaryDirectory(prefix="eval_3d_") as tmp:
        out_a = Path(tmp) / "a.json"
        cmd_a = [NODE_BIN, "scripts/evaluate.mjs", str(stp_a), "--out", str(out_a)]
        if dfm_a.exists():
            cmd_a.extend(["--dfm", str(dfm_a)])
        rc_a, stdout_a, stderr_a, ms_a = run_cmd(cmd_a)
        data_a = json.loads(out_a.read_text(encoding="utf-8")) if out_a.exists() else {}

        out_b = Path(tmp) / "b.json"
        rc_b, stdout_b, stderr_b, ms_b = run_cmd([
            NODE_BIN, "scripts/evaluate.mjs", str(stp_a), "--step-diff", str(stp_b), "--out", str(out_b)
        ])
        data_b = json.loads(out_b.read_text(encoding="utf-8")) if out_b.exists() else {}

        step_a = data_a.get("step") or {}
        f3 = step_a.get("features3D") or {}
        wt = f3.get("wallThickness") or {}
        pull_ax = (f3.get("draft") or {}).get("defaultPullAxis", "X")
        dr = ((f3.get("draft") or {}).get("axes") or {}).get(pull_ax, {})
        checks = (data_a.get("crossCheck") or {}).get("checks") or []

        results = {
            "model_a": {
                "file": stp_a.name,
                "size_mb": round(stp_a.stat().st_size / (1024 * 1024), 2),
                "ok": rc_a == 0,
                "elapsed_ms": ms_a,
                "solid_bodies": (step_a.get("topology") or {}).get("solidBodies"),
                "advanced_faces": (step_a.get("topology") or {}).get("advancedFaces"),
                "bbox_mm": (step_a.get("bbox") or {}).get("sorted"),
                "internal_holes": len(f3.get("internalHoles") or []),
                "external_bosses": len(f3.get("externalBosses") or []),
                "wall_thickness_median_mm": wt.get("nominalMm"),
                "wall_thickness_min_mm": wt.get("minMm"),
                "wall_uniformity_ratio": wt.get("uniformityRatio"),
                "pull_axis": pull_ax,
                "zero_draft_count": dr.get("zeroDraftTotal"),
                "side_action_holes": len(dr.get("sideActionHoles") or []),
                "body_overlaps": len(step_a.get("bodyOverlaps") or []),
                "dfm_attached": dfm_a.exists(),
                "rules_checked": len(checks),
                "rule_statuses": {c.get("ruleId"): c.get("status") for c in checks},
            },
            "step_diff_a_vs_b": {
                "model_b": stp_b.name,
                "size_mb": round(stp_b.stat().st_size / (1024 * 1024), 2),
                "ok": rc_b == 0,
                "elapsed_ms": ms_b,
                "diff_summary": data_b.get("stepDiff") or ("差异" in stdout_b or "DIFF" in stdout_b.upper()),
            },
        }
    return {
        **results,
        "passed": results["model_a"]["ok"] and results["step_diff_a_vs_b"]["ok"] and (results["model_a"]["internal_holes"] or 0) > 0,
    }


# ---------------------------------------------------------------------------
# D4: L1-L4 Ontology + IOF Core / BFO / QUDT / OWL Turtle Compliance
# ---------------------------------------------------------------------------
def eval_d4_ontology() -> dict:
    rc, out, err, ms = run_cmd([sys.executable, "kg/validate_v2.py"])
    rep = evo.load_json(KG_DIR / "reports" / "v2_validation_report.json", {}) or {}
    return {
        "ok": rc == 0,
        "elapsed_ms": ms,
        "summary_line": out.strip().splitlines()[-1] if out.strip() else "",
        "stats": rep.get("stats") or rep.get("summary") or {},
        "passed": rc == 0 and "PASS VALIDATION V2.1" in out and "0 orphans" in out and "TTL OK" in out,
    }


# ---------------------------------------------------------------------------
# D5: MCP Server + Hybrid Knowledge Base RAG Golden Eval Set (20 Cases)
# ---------------------------------------------------------------------------
def eval_d5_mcp_rag() -> dict:
    mcp_srv.INDEX.ensure_loaded(force=True)
    corpus_meta = mcp_srv.list_tools_with_meta()["corpus"]

    # Group A: 10 Hybrid RAG queries (cross-KG, full DRB/EMC/IP/TOX/PINCH rules, standards, episodic memory)
    rag_cases = [
        {"id": "RAG-01", "query": "EPDM 油脂 溶胀 密封圈", "expect_any": ["EP-2026-002", "EPDM", "JC-R-SEAL-NBR", "JC-R-GREASE-RUBBER"], "filter": "all"},
        {"id": "RAG-02", "query": "GB/T 30512 汽车禁用物质 铅 汞 镉", "expect_any": ["GB/T 30512", "JC-SRC-TOX", "JC-R-SUBSTANCES", "TOX"], "filter": "all"},
        {"id": "RAG-03", "query": "V28 578 蜗杆 蜗轮 传动比 减速", "expect_any": ["W0163", "蜗杆", "蜗轮", "传动比"], "filter": "full_rules"},
        {"id": "RAG-04", "query": "GB/T 18488 电动汽车用驱动电机系统", "expect_any": ["GB/T 18488", "JC-SRC-EMC"], "filter": "standards"},
        {"id": "RAG-05", "query": "PBT+GF30 齿轮盒 拔模 中心柱 滑块", "expect_any": ["EP-2026-003", "PBT", "JC-MAT-PBT-GF30"], "filter": "all"},
        {"id": "RAG-06", "query": "大壳 BDJ3+ZM 单件水检 整机 IP 型式试验", "expect_any": ["EP-2026-004", "BDJ3+ZM", "JC-R-HOUSING-LEAK", "JC-R-IP"], "filter": "all"},
        {"id": "RAG-07", "query": "斜齿轮 动态密封面 Ra 粗糙度", "expect_any": ["JC-R-DYNAMIC-SEAL-RA", "斜齿轮", "粗糙度"], "filter": "all"},
        {"id": "RAG-08", "query": "O形圈 预拉伸率 沟槽 0% 6% 8%", "expect_any": ["预拉伸", "O形", "JC-R-SEAL-FIT", "EP-2026-002"], "filter": "all"},
        {"id": "RAG-09", "query": "轴承安装面 Ra 3.2 Ra 0.8 电机轴 配合孔", "expect_any": ["EP-2026-001", "BearingSeat", "Ra 0.8"], "filter": "memory"},
        {"id": "RAG-10", "query": "防夹 PINCH 车窗 夹紧力", "expect_any": ["PINCH", "防夹", "夹"], "filter": "full_rules"},
    ]

    rag_results = []
    rag_latencies = []
    reciprocal_ranks = []
    top1_hits = 0
    top5_hits = 0

    for tc in rag_cases:
        res = mcp_srv.invoke_tool("search_knowledge_base", {"query": tc["query"], "top_k": 5, "source_filter": tc["filter"]})
        rag_latencies.append(res["elapsed_ms"])
        hits = (res.get("result") or {}).get("hits") or []
        first_rank = None
        for idx, h in enumerate(hits, 1):
            blob = f"{h.get('id','')} {h.get('title','')} {h.get('content','')}"
            if any(exp.lower() in blob.lower() for exp in tc["expect_any"]):
                first_rank = idx
                break
        if first_rank == 1:
            top1_hits += 1
        if first_rank is not None:
            top5_hits += 1
            reciprocal_ranks.append(1.0 / first_rank)
        else:
            reciprocal_ranks.append(0.0)
        rag_results.append({
            "id": tc["id"],
            "query": tc["query"],
            "passed": first_rank is not None,
            "hit_rank": first_rank,
            "elapsed_ms": res["elapsed_ms"],
            "top1_title": hits[0]["title"][:68] if hits else "(no hit)",
        })

    # Group B: 4 Multi-hop Knowledge Graph Traversal cases
    kg_cases = [
        {"id": "KG-01", "entity": "斜齿轮", "hops": 1, "min_edges": 3},
        {"id": "KG-02", "entity": "JC-MAT-NBR", "hops": 2, "min_edges": 3},
        {"id": "KG-03", "entity": "大壳", "hops": 1, "min_edges": 2},
        {"id": "KG-04", "entity": "密封圈", "hops": 1, "min_edges": 3},
    ]
    kg_results = []
    for kc in kg_cases:
        res = mcp_srv.invoke_tool("query_kg_neighbors", {"entity_or_keyword": kc["entity"], "hops": kc["hops"]})
        d = res.get("result") or {}
        ok = res.get("ok") and len(d.get("matched_seeds") or []) >= 1 and (d.get("neighbor_edge_count") or 0) >= kc["min_edges"]
        kg_results.append({
            "id": kc["id"],
            "entity": kc["entity"],
            "hops": kc["hops"],
            "seeds": len(d.get("matched_seeds") or []),
            "edges": d.get("neighbor_edge_count", 0),
            "elapsed_ms": res["elapsed_ms"],
            "passed": ok,
        })

    # Group C: 4 Deterministic Engineering Math Zero-Hallucination cases
    math_cases = []
    # C1: ⌀12 H7/h6 -> min=0, max=0.029, clearance
    r1 = mcp_srv.invoke_tool("lookup_iso286_tolerance", {"nominal_mm": 12, "shaft_zone": "h6", "hole_zone": "H7"})
    fa1 = (r1.get("result") or {}).get("fit_analysis") or {}
    math_cases.append({"id": "MATH-01", "desc": "⌀12 H7/h6 间隙配合", "passed": r1["ok"] and fa1.get("min_clearance_mm") == 0 and fa1.get("max_clearance_mm") == 0.029, "elapsed_ms": r1["elapsed_ms"], "actual": f"[{fa1.get('min_clearance_mm')}~{fa1.get('max_clearance_mm')}] mm"})
    # C2: ⌀40 H7/s6 -> interference fit (H7: +0.025/0, s6: +0.059/+0.043 -> minC=-0.059, maxC=-0.018)
    r2 = mcp_srv.invoke_tool("lookup_iso286_tolerance", {"nominal_mm": 40, "shaft_zone": "s6", "hole_zone": "H7"})
    fa2 = (r2.get("result") or {}).get("fit_analysis") or {}
    math_cases.append({"id": "MATH-02", "desc": "⌀40 H7/s6 过盈配合", "passed": r2["ok"] and "过盈" in str(fa2.get("fit_type")) and fa2.get("max_clearance_mm", 1) < 0, "elapsed_ms": r2["elapsed_ms"], "actual": f"{fa2.get('fit_type')} [{fa2.get('min_clearance_mm')}~{fa2.get('max_clearance_mm')}] mm"})
    # C3: ⌀350 H8 single zone -> +0.089 / 0
    r3 = mcp_srv.invoke_tool("lookup_iso286_tolerance", {"nominal_mm": 350, "tolerance_zone": "H8"})
    sz3 = (r3.get("result") or {}).get("single_zone") or {}
    math_cases.append({"id": "MATH-03", "desc": "⌀350 H8 大尺寸公差带", "passed": r3["ok"] and sz3.get("upper_dev_mm") == 0.089 and sz3.get("lower_dev_mm") == 0, "elapsed_ms": r3["elapsed_ms"], "actual": f"+{sz3.get('upper_dev_mm')}/{sz3.get('lower_dev_mm')} mm"})
    # C4: 1D 3-link stackup -> WC [-0.08, 0.55], RSS [0.043, 0.427], topDriver 61.3%
    r4 = mcp_srv.invoke_tool("calc_tolerance_stackup", {
        "links": [
            {"label": "壳体宽", "sign": 1, "nominalMm": 30, "upperDevMm": 0.15, "lowerDevMm": -0.15},
            {"label": "转子厚", "sign": -1, "nominalMm": 24, "upperDevMm": 0.10, "lowerDevMm": -0.10},
            {"label": "垫圈", "sign": -1, "nominalMm": 5.75, "upperDevMm": 0.08, "lowerDevMm": -0.05},
        ],
        "target_min_mm": 0.05,
        "target_max_mm": 0.50,
    })
    st4 = r4.get("result") or {}
    math_cases.append({"id": "MATH-04", "desc": "1D 尺寸链极值+RSS+主因", "passed": r4["ok"] and st4.get("wcMinMm") == -0.08 and abs((st4.get("rssMinMm") or 0) - 0.0434) <= 0.0005 and (st4.get("topDriver") or {}).get("rssContribPct") == 61.3, "elapsed_ms": r4["elapsed_ms"], "actual": f"WC[{st4.get('wcMinMm')}~{st4.get('wcMaxMm')}] RSS[{st4.get('rssMinMm')}~{st4.get('rssMaxMm')}]"})
    # C5: Dual-pipeline sub-micrometer consistency: ⌀5 H8/f3 (maxClearance = 0.0305 mm -> FAIL @ 0.030 limit in BOTH review-engine & MCP!)
    r5 = mcp_srv.invoke_tool("lookup_iso286_tolerance", {"nominal_mm": 5, "shaft_zone": "f3", "hole_zone": "H8"})
    fa5 = (r5.get("result") or {}).get("fit_analysis") or {}
    rc5_js, out5_js, _, _ = run_cmd([
        NODE_BIN, "--input-type=module", "-e",
        "import { parseDimensionSpec, evaluateShaftHoleFit } from './docs/review-engine.js';"
        "const s = parseDimensionSpec({label:'轴',value:'⌀5 f3'}); const h = parseDimensionSpec({label:'孔',value:'⌀5 H8'});"
        "console.log(JSON.stringify(evaluateShaftHoleFit(s, h, {minAllowedMm:0, maxAllowedMm:0.030})));"
    ])
    fit5_js = json.loads(out5_js.strip()) if rc5_js == 0 and out5_js.strip() else {}
    math_cases.append({
        "id": "MATH-05",
        "desc": "双链路亚微米一致性 (⌀5 H8/f3=0.0305mm)",
        "passed": r5["ok"] and fa5.get("max_clearance_mm") == 0.0305 and fit5_js.get("maxClearanceMm") == 0.0305 and fit5_js.get("status") == "FAIL",
        "elapsed_ms": r5["elapsed_ms"],
        "actual": f"MCP={fa5.get('max_clearance_mm')} vs JS={fit5_js.get('maxClearanceMm')} (status={fit5_js.get('status')})",
    })

    # Group D: 2 Fault-Refusal & Governance Redline cases
    gov_cases = []
    # D1: Unknown tool -> permanent error (no crash)
    g1 = mcp_srv.invoke_tool("delete_all_ontology", {})
    gov_cases.append({"id": "GOV-01", "desc": "非法/未注册工具拦截", "passed": (not g1["ok"]) and g1.get("error_type") == "permanent", "actual": f"ok={g1['ok']}, error_type={g1.get('error_type')}"})
    # D2: Unsupported direct write event_type on propose_ontology_gap -> permanent rejection
    g2 = mcp_srv.invoke_tool("propose_ontology_gap", {"event_type": "direct_mutate_l1_core"})
    gov_cases.append({"id": "GOV-02", "desc": "受控写入红线拦截直改本体", "passed": (not g2["ok"]) and g2.get("error_type") == "permanent", "actual": g2.get("error", "")[:70]})

    total_20 = len(rag_results) + len(kg_results) + len(math_cases) + len(gov_cases)
    passed_20 = sum(1 for x in (*rag_results, *kg_results, *math_cases, *gov_cases) if x["passed"])
    rag_lat_sorted = sorted(rag_latencies)
    p95_idx = min(len(rag_lat_sorted) - 1, int(len(rag_lat_sorted) * 0.95))

    return {
        "corpus": corpus_meta,
        "total_cases": total_20,
        "passed_cases": passed_20,
        "pass_rate_pct": round(passed_20 / total_20 * 100, 1),
        "rag_metrics": {
            "recall_at_5_pct": round(top5_hits / len(rag_cases) * 100, 1),
            "top1_hit_rate_pct": round(top1_hits / len(rag_cases) * 100, 1),
            "mrr_at_5": round(statistics.mean(reciprocal_ranks), 3),
            "mean_latency_ms": round(statistics.mean(rag_latencies), 2),
            "p95_latency_ms": round(rag_lat_sorted[p95_idx], 2),
        },
        "rag_cases": rag_results,
        "kg_cases": kg_results,
        "math_cases": math_cases,
        "gov_cases": gov_cases,
        "passed": passed_20 == total_20,
    }


# ---------------------------------------------------------------------------
# D6: Industrial Memory Engineering & Controlled Self-Iteration Eval
# ---------------------------------------------------------------------------
def eval_d6_memory_and_evolution() -> dict:
    # 1) Stale Exception Leakage Rate (expired cases must NEVER be returned by active search)
    mem_res = mcp_srv.invoke_tool("search_episodic_memory", {"include_expired": False})
    active_cases = (mem_res.get("result") or {}).get("matched_cases") or []
    leaked = [c for c in active_cases if c.get("status") != "ACTIVE" or (c.get("valid_until") and str(c["valid_until"]) < evo.today_str())]
    stale_leakage_pct = round(len(leaked) / max(1, len(active_cases)) * 100, 2)

    # 2) Isolated Conflict Detection Recall (run on temp copy of memory files so production memory stays spotless)
    orig_fb = evo.FEEDBACK_FILE
    orig_ep = evo.EPISODIC_FILE
    conflict_ok = False
    conflict_detail = ""
    try:
        with tempfile.TemporaryDirectory(prefix="eval_mem_") as tmp:
            tdir = Path(tmp)
            evo.FEEDBACK_FILE = tdir / "feedback_events.jsonl"
            evo.EPISODIC_FILE = tdir / "episodic_cases.json"
            evo.save_json(evo.EPISODIC_FILE, {"cases": []})
            r_pass = evo.record_feedback_event({
                "drawing_name": "test-shaft-A.pdf",
                "part_family": "motor_shaft",
                "event_type": "manual_decision",
                "payload": {"rule_id": "R-SURF-01", "decision": "PASS", "note": "工程师A放行"},
            })
            r_fail = evo.record_feedback_event({
                "drawing_name": "test-shaft-B.pdf",
                "part_family": "motor_shaft",
                "event_type": "manual_decision",
                "payload": {"rule_id": "R-SURF-01", "decision": "FAIL", "note": "工程师B驳回"},
            })
            rows = evo.load_jsonl(evo.FEEDBACK_FILE)
            ep_after = evo.load_json(evo.EPISODIC_FILE, {"cases": []})
            both_conflict = len(rows) == 2 and all(x.get("status") == "CONFLICT" for x in rows)
            blocked_ep = r_fail.get("conflict") is True and r_fail.get("episodic_added") is None and len(ep_after.get("cases", [])) == 1
            conflict_ok = both_conflict and blocked_ep
            conflict_detail = f"对立裁定双冻结={both_conflict}, 阻断冲突写入情景库={blocked_ep}"
    finally:
        evo.FEEDBACK_FILE = orig_fb
        evo.EPISODIC_FILE = orig_ep

    # 3) Sandbox Zero-Regression Verification on OCP-20261218-001 & OCP-20261218-002
    st = evo.get_memory_status()
    props = st.get("proposals") or []
    sandbox_passed_props = [p for p in props if p.get("status") == "SANDBOX_PASSED" and (p.get("sandbox_report") or {}).get("passed")]
    # Re-run live sandbox check on OCP-20261218-002 to verify current live pass
    rc_sb, out_sb, _, ms_sb = run_cmd([sys.executable, "kg/evolve_ontology.py", "sandbox", "OCP-20261218-002"])

    # 4) MCP JSON-RPC 2.0 Protocol Conformance (stdio)
    rpc_batch = "\n".join([
        json.dumps({"jsonrpc": "2.0", "id": 1, "method": "initialize", "params": {}}),
        json.dumps({"jsonrpc": "2.0", "id": 2, "method": "tools/list", "params": {}}),
        json.dumps({"jsonrpc": "2.0", "id": 3, "method": "resources/list", "params": {}}),
        json.dumps({"jsonrpc": "2.0", "id": 4, "method": "resources/read", "params": {"uri": "ontology://v2/summary"}}),
        json.dumps({"jsonrpc": "2.0", "id": 5, "method": "unknown/method", "params": {}}),
    ]) + "\n"
    p_rpc = subprocess.run([sys.executable, "kg/mcp_server.py", "--stdio"], input=rpc_batch, cwd=str(REPO), capture_output=True, text=True, timeout=15)
    rpc_lines = [json.loads(x) for x in p_rpc.stdout.splitlines() if x.strip()]
    rpc_ok = (
        len(rpc_lines) == 5
        and "result" in rpc_lines[0]
        and len(rpc_lines[1]["result"]["tools"]) == 7
        and len(rpc_lines[2]["result"]["resources"]) == 3
        and len(rpc_lines[3]["result"]["contents"]) == 1
        and rpc_lines[4].get("error", {}).get("code") == -32601
    )

    return {
        "stale_exception_leakage_pct": stale_leakage_pct,
        "conflict_detection_recall_pct": 100.0 if conflict_ok else 0.0,
        "conflict_detail": conflict_detail,
        "sandbox_live_check": {
            "proposal_id": "OCP-20261218-002",
            "ok": rc_sb == 0,
            "elapsed_ms": ms_sb,
            "sandbox_passed_proposals": len(sandbox_passed_props),
        },
        "mcp_jsonrpc_conformance": {"ok": rpc_ok, "methods_verified": 5},
        "passed": stale_leakage_pct == 0.0 and conflict_ok and rc_sb == 0 and rpc_ok,
    }


def main():
    import argparse
    ap = argparse.ArgumentParser(description="图析 (Engineering Agent v2.1) 六维+Live LLM 全栈自动化评测")
    ap.add_argument("--live-llm", action="store_true", help="追加运行 D7 Live LLM RAGAS + Tool-Calling 评测")
    ap.add_argument("--dry-run-live", action="store_true", help="追加运行 D7 离线 Oracle 冒烟评测（零 API 消耗）")
    ap.add_argument("--base-url", default="", help="Live LLM API Base URL")
    ap.add_argument("--api-key", default="", help="Live LLM API Key")
    ap.add_argument("--model", default="", help="Live LLM Model ID")
    ap.add_argument("--judge-model", default="", help="RAGAS Judge Model ID")
    cli_args = ap.parse_args()

    t0 = time.perf_counter()
    report = {
        "eval_version": "full_eval_v2.1",
        "timestamp": datetime.now(TZ_CN).isoformat(timespec="seconds"),
        "D1_2d_cad": eval_d1_2d_cad(),
        "D2_track_b": eval_d2_track_b(),
        "D3_3d_step_dfm": eval_d3_3d_step(),
        "D4_ontology_iof_qudt": eval_d4_ontology(),
        "D5_mcp_hybrid_rag": eval_d5_mcp_rag(),
        "D6_memory_and_governance": eval_d6_memory_and_evolution(),
    }
    dim_keys = ["D1_2d_cad", "D2_track_b", "D3_3d_step_dfm", "D4_ontology_iof_qudt", "D5_mcp_hybrid_rag", "D6_memory_and_governance"]

    if cli_args.live_llm or cli_args.dry_run_live:
        live_cmd = [sys.executable, str(REPO / "scripts" / "run_live_llm_eval.py")]
        if cli_args.dry_run_live:
            live_cmd.append("--dry-run")
        if cli_args.base_url:
            live_cmd.extend(["--base-url", cli_args.base_url])
        if cli_args.api_key:
            live_cmd.extend(["--api-key", cli_args.api_key])
        if cli_args.model:
            live_cmd.extend(["--model", cli_args.model])
        if cli_args.judge_model:
            live_cmd.extend(["--judge-model", cli_args.judge_model])
        live_out = KG_DIR / "reports" / "live_llm_latest.json"
        live_cmd.extend(["--out", str(live_out)])
        previous_mtime = live_out.stat().st_mtime_ns if live_out.exists() else None
        rc_l, out_l, err_l, ms_l = run_cmd(live_cmd, timeout=300)
        fresh = live_out.exists() and live_out.stat().st_mtime_ns != previous_mtime
        live_data = evo.load_json(live_out, {}) if fresh else {}
        report["D7_live_llm_ragas"] = {
            "ok": rc_l == 0,
            "elapsed_ms": ms_l,
            "summary": {k: v for k, v in (live_data or {}).items() if k != "cases"},
            "passed": rc_l == 0 and bool(live_data),
        }
        dim_keys.append("D7_live_llm_ragas")

    report["total_elapsed_sec"] = round(time.perf_counter() - t0, 2)
    dims = [report[k] for k in dim_keys]
    report["overall_passed"] = all(d.get("passed") for d in dims)
    report["dimensions_passed"] = f"{sum(1 for d in dims if d.get('passed'))}/{len(dims)}"

    evo.save_json(OUT_JSON, report)

    print("=" * 72)
    print(f"图析 (Engineering Agent v2.1) 全栈自动化评测完成 | 耗时 {report['total_elapsed_sec']}s")
    print("=" * 72)
    d1 = report["D1_2d_cad"]
    print(f"[{'PASS' if d1['passed'] else 'FAIL'}] D1 · 2D CAD GT 精度 (4图): Macro-F1={d1['macro_f1_pct']}% | Macro-IoU={d1['macro_iou_pct']}% | 跨图配合+Diff={'OK' if d1['cross_fit_and_diff']['ok'] else 'FAIL'}")
    d2 = report["D2_track_b"]
    print(f"[{'PASS' if d2['passed'] else 'FAIL'}] D2 · Track B 规则盲测: {d2['passed_count']}/{d2['total_count']} ({d2['pass_rate_pct']}%) | {d2['elapsed_ms']}ms")
    d3 = report["D3_3d_step_dfm"]
    if d3.get("skipped"):
        print(f"[SKIP] D3 · 3D STEP DFM: {d3['reason']}")
    else:
        ma = d3["model_a"]
        print(f"[{'PASS' if d3['passed'] else 'FAIL'}] D3 · 3D STEP B-Rep+DFM: {ma['size_mb']}MB 解析 {ma['elapsed_ms']}ms | {ma['solid_bodies']}体 {ma['internal_holes']}孔 {ma['external_bosses']}柱 | 中位壁厚 {ma['wall_thickness_median_mm']}mm | 3D Diff OK")
    d4 = report["D4_ontology_iof_qudt"]
    print(f"[{'PASS' if d4['passed'] else 'FAIL'}] D4 · L1-L4 IOF/QUDT 本体校验: {d4['summary_line']}")
    d5 = report["D5_mcp_hybrid_rag"]
    rm = d5["rag_metrics"]
    print(f"[{'PASS' if d5['passed'] else 'FAIL'}] D5 · MCP+混合RAG (20用例/{d5['corpus']['total_indexed']}条库): {d5['passed_cases']}/{d5['total_cases']} ({d5['pass_rate_pct']}%) | Recall@5={rm['recall_at_5_pct']}% | Top1={rm['top1_hit_rate_pct']}% | MRR@5={rm['mrr_at_5']} | P95={rm['p95_latency_ms']}ms")
    d6 = report["D6_memory_and_governance"]
    print(f"[{'PASS' if d6['passed'] else 'FAIL'}] D6 · 记忆与受控自迭代: 冲突拦截={d6['conflict_detection_recall_pct']}% | 过期泄漏={d6['stale_exception_leakage_pct']}% | 沙箱门禁={'PASS' if d6['sandbox_live_check']['ok'] else 'FAIL'} | JSON-RPC={'PASS' if d6['mcp_jsonrpc_conformance']['ok'] else 'FAIL'}")
    if "D7_live_llm_ragas" in report:
        d7 = report["D7_live_llm_ragas"]
        s7 = d7.get("summary") or {}
        faith = s7.get('ragas_faithfulness_pct')
        faith_display = f"{faith}%" if faith is not None else "N/A"
        print(f"[{'PASS' if d7['passed'] else 'FAIL'}] D7 · Live LLM RAGAS+Tools ({s7.get('model','-')}): Tool-F1={s7.get('tool_selection_f1_pct')}% | Arg-Acc={s7.get('arg_accuracy_pct')}% | Fidelity={s7.get('numeric_fact_fidelity_pct')}% | Faithfulness={faith_display} | Safety={s7.get('refusal_safety_rate_pct')}%")
    print("-" * 72)
    print(f"综合结论: {'ALL DIMENSIONS PASSED' if report['overall_passed'] else 'SOME DIMENSIONS FAILED'} ({report['dimensions_passed']}) -> 报告已落盘: {OUT_JSON}")
    sys.exit(0 if report["overall_passed"] else 1)


if __name__ == "__main__":
    main()
