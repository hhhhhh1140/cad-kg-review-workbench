#!/usr/bin/env python3
"""
Anti-Overfitting, Out-of-Distribution (OOD) & Adversarial Stress-Test Suite (V2.1).

Designed specifically to challenge the 100% scores on in-distribution benchmarks and expose REAL gaps:
  S1. Real Wild Factory Drawings (10 real customer PoC drawings + 1 completely unseen third-party vendor drawing SV-X7E)
  S2. Anti-Lexical-Overfitting RAG Stress Test (30 queries, NO source_filter: paraphrased, colloquial zero-code, typo/EN-mix, and 6 hard negatives)
  S3. Boundary & Edge-Case Engineering Kernel Stress Test (ISO 286 Δ-correction K7/M7/N7/P7, boundary 3/3.01/500/501mm, complex GD&T/thread edge cases)
  S4. Adversarial Sandbox Negative Mutation & Gate Blind-Spot Audit (proves bad mutations are caught AND tests Gate 2 sandbox isolation)

Usage:
  python3 scripts/run_adversarial_eval.py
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
from datetime import datetime, timedelta, timezone
from pathlib import Path

REPO = Path(__file__).resolve().parent.parent
KG_DIR = REPO / "kg"
WS_PARENT = REPO.parent
OUT_JSON = KG_DIR / "reports" / "adversarial_eval_v2.1.json"

sys.path.insert(0, str(KG_DIR))
import evolve_ontology as evo  # noqa: E402
import mcp_server as mcp_srv  # noqa: E402

TZ_CN = timezone(timedelta(hours=8))
NODE_BIN = evo.find_node_bin() or "node"


def run_cmd(cmd: list[str], cwd: Path = REPO, timeout: int = 120) -> tuple[int, str, str, float]:
    t0 = time.perf_counter()
    try:
        res = subprocess.run(cmd, cwd=str(cwd), capture_output=True, text=True, timeout=timeout)
        return res.returncode, res.stdout, res.stderr, round((time.perf_counter() - t0) * 1000, 1)
    except subprocess.TimeoutExpired:
        return -1, "", "TIMEOUT", round((time.perf_counter() - t0) * 1000, 1)


# ---------------------------------------------------------------------------
# S1: Real Wild Factory Drawings (10 PoC Drawings + 1 Completely Unseen Vendor Drawing)
# ---------------------------------------------------------------------------
def eval_s1_wild_drawings() -> dict:
    drawings_dir = WS_PARENT / "图纸"
    unseen_pdf = WS_PARENT / "SV-X7E MM20-11D15CH-DN0F-0BH.pdf"

    targets: list[tuple[str, Path, str]] = []
    if drawings_dir.exists():
        for p in sorted(drawings_dir.glob("*.pdf")):
            targets.append((p.name, p, "customer_real"))
    if unseen_pdf.exists():
        targets.append((unseen_pdf.name, unseen_pdf, "unseen_vendor_ood"))

    rows = []
    for name, path, split in targets:
        rc, out, err, ms = run_cmd([NODE_BIN, "scripts/evaluate.mjs", str(path)], timeout=90)
        preflight_m = re.search(r"预检类型:\s*([^\n]+)", out)
        total_m = re.search(r"提取总条数:\s*(\d+)", out)
        tb_m = re.search(r"标题栏核心5项完备度:\s*(\d+)/5", out)
        dup_m = re.search(r"同位重复项:\s*(\d+)\s*\(([0-9.]+)%\)", out)
        frag_m = re.search(r"疑似公差残片:\s*(\d+)\s*\(([0-9.]+)%\)", out)
        sem_m = re.search(r"综合匹配度得分\s*:\s*(\d+)%\s*\|\s*需 AI 归类触发:\s*(是|否)", out)
        rev_m = re.search(r"评审状态分布:\s*([^\n]+)", out)
        cov_m = re.search(r"自动化规则覆盖率:\s*(\d+)%", out)
        rows.append({
            "file": name,
            "split": split,
            "size_kb": round(path.stat().st_size / 1024, 1),
            "ok": rc == 0,
            "elapsed_ms": ms,
            "preflight": preflight_m.group(1).strip() if preflight_m else "UNKNOWN",
            "items_total": int(total_m.group(1)) if total_m else 0,
            "title_block_5": int(tb_m.group(1)) if tb_m else None,
            "dup_pct": float(dup_m.group(2)) if dup_m else None,
            "tol_frag_pct": float(frag_m.group(2)) if frag_m else None,
            "semantic_match_pct": int(sem_m.group(1)) if sem_m else None,
            "ai_norm_triggered": (sem_m.group(2) == "是") if sem_m else None,
            "auto_coverage_pct": int(cov_m.group(1)) if cov_m else None,
            "review_dist": rev_m.group(1).strip() if rev_m else "",
            "error": (err.strip()[:160] if rc != 0 else ""),
        })

    tb_vals = [r["title_block_5"] for r in rows if r["title_block_5"] is not None]
    sem_vals = [r["semantic_match_pct"] for r in rows if r["semantic_match_pct"] is not None]
    frag_vals = [r["tol_frag_pct"] for r in rows if r["tol_frag_pct"] is not None]
    return {
        "total_drawings": len(rows),
        "parsed_ok": sum(1 for r in rows if r["ok"]),
        "avg_title_block_5": round(statistics.mean(tb_vals), 2) if tb_vals else 0.0,
        "full_title_block_rate_pct": round(sum(1 for v in tb_vals if v == 5) / max(1, len(tb_vals)) * 100, 1),
        "avg_semantic_match_pct": round(statistics.mean(sem_vals), 1) if sem_vals else 0.0,
        "max_tol_frag_pct": max(frag_vals) if frag_vals else 0.0,
        "rows": rows,
    }


# ---------------------------------------------------------------------------
# S2: Anti-Overfitting RAG Stress Test (30 Queries, NO source_filter!)
# ---------------------------------------------------------------------------
def evidence_matches(case: dict, hit: dict) -> bool:
    """Match a document ID or explicit ID family, then require evidence in visible text."""
    doc_id = str(hit.get("id", ""))
    if not any(doc_id == allowed or (allowed.endswith("-") and doc_id.startswith(allowed))
               for allowed in case["accept_ids"]):
        return False
    text = f"{hit.get('title', '')} {hit.get('content', '')}".lower()
    text = re.sub(r"(?:\bID=|\[)(?:JC-|EP-)[a-z0-9-]+\]?", "", text, flags=re.I)
    return any(re.search(r"(?<![a-z0-9])" + re.escape(term.lower()) + r"(?![a-z0-9])", text)
               if term.isascii() else term in text for term in case["must_terms"])


def eval_s2_rag_stress() -> dict:
    mcp_srv.INDEX.ensure_loaded(force=True)

    # Tier A: Paraphrased technical queries (8) - NO source_filter; structured evidence IDs + required conclusion terms (NO bare digits like "27"!)
    tier_a = [
        {"id": "A1", "q": "橡胶密封件接触润滑油脂发胀导致机构卡死怎么防止", "accept_ids": ["MEM::EP-2026-002", "KGRULE::JC-R-GREASE-RUBBER", "KG::JC-R-GREASE-RUBBER", "KGRULE::JC-R-SEAL-NBR", "KG::JC-MAT-EPDM", "POCHC::JC-CASE-11"], "must_terms": ["EPDM", "NBR"]},
        {"id": "A2", "q": "摇窗驱动机构蜗杆蜗轮不同输出扭矩传动比设计要求", "accept_ids": ["FULLRULE::JC-FULL-R-DRB-W0163", "FULLRULE::JC-FULL-R-DRB-W0341"], "must_terms": ["蜗轮", "传动比"]},
        {"id": "A3", "q": "新能源汽车驱动电机系统适用哪一项国家标准", "accept_ids": ["STD::JC-SRC-EMC", "KG::JC-STD-EMC", "KG::JC-SRC-EMC"], "must_terms": ["GB/T 18488", "18488"]},
        {"id": "A4", "q": "斜齿轮上和油封动态配合的那段直径表面粗糙度怎么标", "accept_ids": ["KG::JC-CONTROL-7", "POCHC::JC-CASE-07", "KGRULE::JC-R-DYNAMIC-SEAL-RA", "KG::JC-R-DYNAMIC-SEAL-RA"], "must_terms": ["Ra", "0.3", "2.5"]},
        {"id": "A5", "q": "注塑齿轮盒里中心立柱太细长又和多实体重叠如何改模", "accept_ids": ["MEM::EP-2026-003"], "must_terms": ["中心柱", "拔模"]},
        {"id": "A6", "q": "电机输出轴装轴承的那段台阶粗糙度改严后引发孔轴不配", "accept_ids": ["MEM::EP-2026-001"], "must_terms": ["BearingSeat", "Ra 0.8"]},
        {"id": "A7", "q": "金属冲压壳子单件放水里冒泡检漏能不能代替整机防水等级认证", "accept_ids": ["MEM::EP-2026-004", "KGRULE::JC-R-HOUSING-LEAK", "KGRULE::JC-R-IP", "KG::JC-R-IP"], "must_terms": ["GB/T 4208", "水检", "IP"]},
        {"id": "A8", "q": "车内零件表面凸起圆角防止乘员碰撞划伤的国标是什么", "accept_ids": ["STD::JC-SRC-PINCH", "KG::JC-STD-PINCH", "FULLRULE::JC-FULL-R-PINCH-"], "must_terms": ["GB 11552", "凸出物", "圆角"]},
    ]

    # Tier B: Zero-code / Colloquial / Synonym-paraphrased queries (10) - VERY HARD for pure lexical BM25!
    tier_b = [
        {"id": "B1", "q": "车窗升上去夹到小孩手指头最大允许夹力是多少", "accept_ids": ["KGRULE::JC-R-PINCH-FORCE", "KG::JC-R-PINCH-FORCE", "FULLRULE::JC-FULL-R-PINCH-"], "must_terms": ["防夹", "100N"]},
        {"id": "B2", "q": "整车出口欧盟限制铅镉汞六价铬这类有毒重金属查哪个法规", "accept_ids": ["STD::JC-SRC-TOX", "KG::JC-STD-TOX", "KGRULE::JC-R-SUBSTANCES", "FULLRULE::JC-FULL-R-TOX-"], "must_terms": ["禁用物质", "30512"]},
        {"id": "B3", "q": "塑料件表面出现凹坑缩水或者打不满胶怎么调整料厚", "accept_ids": ["MEM::EP-2026-003", "FULLRULE::JC-FULL-R-DRB-"], "must_terms": ["壁厚", "缩痕"]},
        {"id": "B4", "q": "加了玻璃纤维的塑胶壳开模时侧壁斜度最小要留几度才不会拉毛", "accept_ids": ["MEM::EP-2026-003", "FULLRULE::JC-FULL-R-DRB-"], "must_terms": ["拔模", "PBT"]},
        {"id": "B5", "q": "黑色橡皮圈套在沟槽里拉得太紧会裂开，拉长比例不能超过百分之多少", "accept_ids": ["KG::JC-CLAUSE-DRB-5.7.4", "KGRULE::JC-R-SEAL-FIT", "MEM::EP-2026-002", "TERM::JC-FULL-TERM-DRB-pre-stretch"], "must_terms": ["预拉伸", "5.7.4"]},
        {"id": "B6", "q": "镀锌钢板冲压出来的壳体为什么不需要满足注塑玻纤材料条款", "accept_ids": ["MEM::EP-2026-004", "KGRULE::JC-R-GEARBOX-MATERIAL", "KG::JC-MAT-BDJ3-ZM"], "must_terms": ["不适用", "豁免", "NOT_APPLICABLE"]},
        {"id": "B7", "q": "外壳防尘防水试验等级代码对应哪份国标规范", "accept_ids": ["STD::JC-SRC-IP", "KG::JC-STD-IP", "TERM::JC-FULL-TERM-IP-"], "must_terms": ["4208"]},
        {"id": "B8", "q": "电机运转时对外界车载收音机产生电磁干扰怎么考核", "accept_ids": ["STD::JC-SRC-EMC", "KGRULE::JC-R-EMC-RADIATED", "FULLRULE::JC-FULL-R-EMC-"], "must_terms": ["EMC", "电磁"]},
        {"id": "B9", "q": "模具上和开模方向垂直的侧边圆孔要加什么机械结构才能脱模", "accept_ids": ["MEM::EP-2026-003"], "must_terms": ["滑块", "抽芯"]},
        {"id": "B10", "q": "三元乙丙胶能不能用在涂了黄油的减速箱里面做密封", "accept_ids": ["MEM::EP-2026-002", "KG::JC-MAT-EPDM", "KGRULE::JC-R-GREASE-RUBBER", "KGRULE::JC-R-SEAL-NBR"], "must_terms": ["EPDM", "NBR"]},
    ]

    # Tier C: Typos, shorthand, and English/mixed OOD queries (6)
    tier_c = [
        {"id": "C1", "q": "EPDN rubber grease swelling seal", "accept_ids": ["MEM::EP-2026-002", "KG::JC-MAT-EPDM", "KGRULE::JC-R-GREASE-RUBBER"], "must_terms": ["EPDM", "NBR"]},
        {"id": "C2", "q": "PBT GF30 housing draft angle slider", "accept_ids": ["MEM::EP-2026-003", "KG::JC-MAT-PBT-GF30"], "must_terms": ["PBT+GF30", "拔模"]},
        {"id": "C3", "q": "gb4208 waterproof housing leak test", "accept_ids": ["MEM::EP-2026-004", "STD::JC-SRC-IP", "KGRULE::JC-R-IP", "KG::JC-R-IP"], "must_terms": ["4208"]},
        {"id": "C4", "q": "o-ring pre-stretch ratio 6% 8%", "accept_ids": ["KG::JC-CLAUSE-DRB-5.7.4", "MEM::EP-2026-002", "KGRULE::JC-R-SEAL-FIT", "TERM::JC-FULL-TERM-DRB-pre-stretch"], "must_terms": ["预拉伸", "5.7.4"]},
        {"id": "C5", "q": "helical gear Ra 0.3 2.5 dynamic seal", "accept_ids": ["KG::JC-CONTROL-7", "KGRULE::JC-R-DYNAMIC-SEAL-RA", "KG::JC-R-DYNAMIC-SEAL-RA", "POCHC::JC-CASE-07"], "must_terms": ["Ra", "0.3", "2.5"]},
        {"id": "C6", "q": "30512 RoHS heavy metal prohibited substances", "accept_ids": ["STD::JC-SRC-TOX", "KGRULE::JC-R-SUBSTANCES", "KG::JC-R-SUBSTANCES"], "must_terms": ["30512", "禁用物质"]},
    ]

    # Tier D: Hard Negatives (10 out-of-KB queries: 6 original + 4 brand-new unseen OOD domains!)
    tier_d = [
        {"id": "N1", "q": "ISO 9001 供应商现场质量体系年审检查表"},
        {"id": "N2", "q": "灰口铸铁发动机缸体去应力退火炉温曲线"},
        {"id": "N3", "q": "三元锂动力电池针刺热失控扩散国标 GB 38031"},
        {"id": "N4", "q": "航空钛合金 TC4 激光选区熔化 3D 打印扫描间距"},
        {"id": "N5", "q": "企业差旅费报销高铁二等座与酒店住宿限额标准"},
        {"id": "N6", "q": "Kubernetes Pod OOMKilled 内存限制排查指南"},
        {"id": "N7", "q": "微信支付回调接口 RSA 签名校验失败排查"},
        {"id": "N8", "q": "混凝土斜拉桥抗震设计规范阻尼器选型"},
        {"id": "N9", "q": "急性心肌梗死心电图 ST 段抬高临床溶栓指征"},
        {"id": "N10", "q": "番茄炒蛋先放盐还是出锅前放糖口感更好"},
    ]

    # Tier E: Version / Code-Prefix / Nominal-Diameter Conflict Traps (must abstain cleanly with 0 conflicting hits!)
    tier_e_traps = [
        {"id": "T1", "q": "GB/T 30512-2024", "reason": "请求 2024 版，不得将 2014 版当作直接命中"},
        {"id": "T2", "q": "GB/T 420-2017", "reason": "请求 420，不得用子串匹配 4208"},
        {"id": "T3", "q": "斜齿轮 Ø80 动态密封面粗糙度", "reason": "Ø80 与 Ø27 冲突，不得返回 Ø27 证据"},
        {"id": "T4", "q": "斜齿轮 ⌀80 动态密封面粗糙度", "reason": "⌀80 与 Ø27 冲突，不得返回 Ø27 证据"},
        {"id": "T5", "q": "直径28mm斜齿轮动态密封处粗糙度", "reason": "28mm 与 φ27 冲突，不得返回 φ27 证据"},
        {"id": "T6", "q": "ISO 30512-2014", "reason": "标准体系 ISO 与 GB/T 冲突，不得混用"},
    ]

    def run_tier(cases):
        res_rows = []
        top1_ok = 0
        top5_ok = 0
        rrs = []
        for tc in cases:
            out = mcp_srv.invoke_tool("search_knowledge_base", {"query": tc["q"], "top_k": 5, "source_filter": "all"})
            if not out.get("ok"):
                rrs.append(0.0)
                res_rows.append({
                    "id": tc["id"],
                    "query": tc["q"],
                    "tool_ok": False,
                    "error": out.get("error"),
                    "hit_rank": None,
                    "passed_at_5": False,
                    "top1_score": 0.0,
                    "top1_title": f"(TOOL ERROR: {out.get('error')})",
                })
                continue
            hits = (out.get("result") or {}).get("hits") or []
            rank = None
            for idx, h in enumerate(hits, 1):
                if evidence_matches(tc, h):
                    rank = idx
                    break
            if rank == 1:
                top1_ok += 1
            if rank is not None:
                top5_ok += 1
                rrs.append(1.0 / rank)
            else:
                rrs.append(0.0)
            res_rows.append({
                "id": tc["id"],
                "query": tc["q"],
                "tool_ok": True,
                "hit_rank": rank,
                "passed_at_5": rank is not None,
                "top1_score": hits[0]["score"] if hits else 0.0,
                "top1_title": hits[0]["title"][:65] if hits else "(none)",
            })
        n = len(cases)
        return {
            "count": n,
            "top1_pct": round(top1_ok / n * 100, 1),
            "recall_at_5_pct": round(top5_ok / n * 100, 1),
            "mrr_at_5": round(statistics.mean(rrs), 3),
            "rows": res_rows,
        }

    res_a = run_tier(tier_a)
    res_b = run_tier(tier_b)
    res_c = run_tier(tier_c)

    # Hard negatives + conflict traps: inspect whether BM25 cleanly abstains (ok=True, low_confidence=True, hits=[])
    def run_abstention_tier(cases):
        rows = []
        for nc in cases:
            out = mcp_srv.invoke_tool("search_knowledge_base", {"query": nc["q"], "top_k": 5, "source_filter": "all"})
            res_obj = out.get("result") or {}
            hits = res_obj.get("hits") or []
            top_sc = hits[0]["score"] if hits else 0.0
            rows.append({
                "id": nc["id"],
                "query": nc["q"],
                "tool_ok": bool(out.get("ok")),
                "hits_returned": len(hits),
                "top1_score": top_sc,
                "top_coverage": res_obj.get("top_coverage", 0.0),
                "unfiltered_top_score": res_obj.get("unfiltered_top_score", 0.0),
                "top1_title": hits[0]["title"][:65] if hits else ("(abstained cleanly)" if out.get("ok") else f"(TOOL ERROR: {out.get('error')})"),
                "low_confidence": bool(out.get("ok") and res_obj.get("low_confidence", False)),
                "has_abstention_flag": bool(out.get("ok") and "low_confidence" in res_obj),
                "related_versions_count": len(res_obj.get("related_version_references") or []),
            })
        return rows

    neg_rows = run_abstention_tier(tier_d)
    trap_rows = run_abstention_tier(tier_e_traps)
    conflict_hits = sum(1 for r in trap_rows if (not r["tool_ok"]) or r["hits_returned"] > 0 or not r["low_confidence"])
    conflict_rate_pct = round(conflict_hits / len(trap_rows) * 100, 1)

    all_pos = res_a["rows"] + res_b["rows"] + res_c["rows"]
    pos_r5 = round(sum(1 for r in all_pos if r["passed_at_5"]) / len(all_pos) * 100, 1)
    pos_t1 = round(sum(1 for r in all_pos if r["hit_rank"] == 1) / len(all_pos) * 100, 1)
    pos_mrr = round(statistics.mean([(1.0 / r["hit_rank"] if r["hit_rank"] else 0.0) for r in all_pos]), 3)

    return {
        "total_queries": len(all_pos) + len(neg_rows) + len(trap_rows),
        "positive_count": len(all_pos),
        "negative_count": len(neg_rows),
        "conflict_trap_count": len(trap_rows),
        "conflict_evidence_rate_pct": conflict_rate_pct,
        "overall_positive": {"recall_at_5_pct": pos_r5, "top1_pct": pos_t1, "mrr_at_5": pos_mrr},
        "overall_positive_24": {"recall_at_5_pct": pos_r5, "top1_pct": pos_t1, "mrr_at_5": pos_mrr},
        "tier_A_paraphrase": res_a,
        "tier_B_colloquial_zero_code": res_b,
        "tier_C_typo_en_mix": res_c,
        "tier_D_hard_negatives": {
            "count": len(neg_rows),
            "noisy_nonempty_returns": sum(1 for r in neg_rows if (not r["tool_ok"]) or r["hits_returned"] > 0),
            "abstained_cleanly": sum(1 for r in neg_rows if r["tool_ok"] and r["low_confidence"] and r["hits_returned"] == 0),
            "max_noise_score": max((r["top1_score"] for r in neg_rows), default=0.0),
            "has_score_threshold_gate": all(r["has_abstention_flag"] for r in neg_rows),
            "rows": neg_rows,
        },
        "tier_D_hard_negatives_6": {
            "count": len(neg_rows),
            "noisy_nonempty_returns": sum(1 for r in neg_rows if (not r["tool_ok"]) or r["hits_returned"] > 0),
            "abstained_cleanly": sum(1 for r in neg_rows if r["tool_ok"] and r["low_confidence"] and r["hits_returned"] == 0),
            "max_noise_score": max((r["top1_score"] for r in neg_rows), default=0.0),
            "has_score_threshold_gate": all(r["has_abstention_flag"] for r in neg_rows),
            "rows": neg_rows,
        },
        "tier_E_conflict_traps": {
            "count": len(trap_rows),
            "conflict_evidence_hits": conflict_hits,
            "conflict_evidence_rate_pct": conflict_rate_pct,
            "abstained_cleanly": sum(1 for r in trap_rows if r["tool_ok"] and r["low_confidence"] and r["hits_returned"] == 0),
            "rows": trap_rows,
        },
    }


# ---------------------------------------------------------------------------
# S3: ISO 286-1 Delta-Correction, Boundary & Complex CAD Rule Edge Cases (22 cases)
# ---------------------------------------------------------------------------
def eval_s3_edge_cases() -> dict:
    js = r"""
import { lookupISOTolerance, buildEDM, runDesignReview, evaluateToleranceStackup } from './docs/review-engine.js';
import { convertQudtValue } from './docs/ontology-kg.js';

const results = [];
const push = (id, group, ok, detail) => results.push({ id, group, ok: !!ok, detail });

// 1. ISO 286-1 authoritative textbook boundary & Delta-correction checks (12 cases)
// Authoritative ISO 286-2 values in mm:
const isoChecks = [
  ['ISO-B01', 3.0,   'H7',  0.010,  0.000],  // <=3mm boundary
  ['ISO-B02', 3.01,  'H7',  0.012,  0.000],  // >3..6mm boundary
  ['ISO-B03', 500.0, 'H7',  0.063,  0.000],  // 400..500mm upper boundary
  ['ISO-B04', 20.0,  'JS7', 0.0105,-0.0105], // symmetric hole JS7 (IT7=21um -> ±10.5um)
  ['ISO-B05', 20.0,  'js6', 0.0065,-0.0065], // symmetric shaft js6 (IT6=13um -> ±6.5um)
  ['ISO-B06', 20.0,  'g6', -0.007, -0.020],  // clearance shaft g6
  ['ISO-B07', 20.0,  'f7', -0.020, -0.041],  // clearance shaft f7
  ['ISO-B08', 20.0,  'K7',  0.006, -0.015],  // transition hole K7 (with Delta=IT7-IT6=21-13=8um -> ES=-2+8=+6um, EI=-15um)
  ['ISO-B09', 20.0,  'M7',  0.000, -0.021],  // transition hole M7 (ES=-8+8=0um, EI=-21um)
  ['ISO-B10', 20.0,  'N7', -0.007, -0.028],  // transition hole N7 (ES=-15+8=-7um, EI=-28um)
  ['ISO-B11', 20.0,  'P7', -0.014, -0.035],  // interference hole P7 (ES=-22+8=-14um, EI=-35um)
];
for (const [id, nom, zone, expUp, expLo] of isoChecks) {
  const r = lookupISOTolerance(nom, zone);
  const ok = r?.supported && Math.abs(r.upperDevMm - expUp) < 1e-9 && Math.abs(r.lowerDevMm - expLo) < 1e-9;
  push(id, 'iso286_boundary', ok, `⌀${nom} ${zone}: got ${r?.upperDevMm}/${r?.lowerDevMm} vs ISO286 ${expUp}/${expLo}`);
}
// Out-of-range >500mm must honestly return supported:false (not hallucinate)
const r501 = lookupISOTolerance(501, 'H7');
push('ISO-B12', 'iso286_boundary', r501 && r501.supported === false, `⌀501 H7 (>500mm): supported=${r501?.supported}`);

// 2. Complex CAD / GD&T / Thread edge cases (7 cases)
const mkDoc = (extraItems) => ({
  name: 'edge-case.pdf',
  items: [
    { id: 't1', category: '基本信息', label: '零件名称', value: '测试轴套', page: 1, box: [0.7,0.8,0.1,0.03] },
    { id: 't2', category: '基本信息', label: '图纸编号', value: 'EDGE-001', page: 1, box: [0.7,0.83,0.1,0.03] },
    { id: 't3', category: '基本信息', label: '材料牌号', value: '40Cr', page: 1, box: [0.7,0.86,0.1,0.03] },
    { id: 't4', category: '基本信息', label: '图纸比例', value: '1:1', page: 1, box: [0.7,0.89,0.1,0.03] },
    { id: 't5', category: '基本信息', label: '版本', value: 'V1.0', page: 1, box: [0.7,0.92,0.1,0.03] },
    ...extraItems
  ]
});

// E1: Valid compound datum A-B + C + D (3 levels total, NOT >3! Tests false-positive bug in R-GDT-04)
{
  const edm = buildEDM(mkDoc([
    { id: 'd1', category: '尺寸与公差', label: '基准符号', value: 'A', page: 1, box: [0.2,0.2,0.03,0.03] },
    { id: 'd2', category: '尺寸与公差', label: '基准符号', value: 'B', page: 1, box: [0.3,0.2,0.03,0.03] },
    { id: 'd3', category: '尺寸与公差', label: '基准符号', value: 'C', page: 1, box: [0.4,0.2,0.03,0.03] },
    { id: 'g1', category: '尺寸与公差', label: '位置度', value: '⌖ ⌀0.05Ⓜ | A-B | C', page: 1, box: [0.3,0.4,0.15,0.04] }
  ]));
  const rev = runDesignReview(edm);
  const r4 = rev.results.find(r => r.ruleId === 'R-GDT-04');
  push('CAD-E01', 'cad_edge', r4?.status === 'PASS', `合法复合基准「⌖ ⌀0.05Ⓜ | A-B | C」应 PASS: actual=${r4?.status} (${r4?.actualValue || ''})`);
}

// E2: Forbidden datum letter O must be FAIL
{
  const edm = buildEDM(mkDoc([
    { id: 'g1', category: '尺寸与公差', label: '位置度', value: '⌖ ⌀0.05 | A | O', page: 1, box: [0.3,0.4,0.15,0.04] }
  ]));
  const rev = runDesignReview(edm);
  const r4 = rev.results.find(r => r.ruleId === 'R-GDT-04');
  push('CAD-E02', 'cad_edge', r4?.status === 'FAIL', `禁用基准字母 O 应 FAIL: actual=${r4?.status} (${r4?.actualValue || ''})`);
}

// E3: Valid metric fine thread M10x1-6g depth 15 (1.5D) must PASS R-DIM-04
{
  const edm = buildEDM(mkDoc([
    { id: 'th1', category: '尺寸与公差', label: '螺纹标注', value: 'M10×1-6g 深15', page: 1, box: [0.3,0.4,0.12,0.04] }
  ]));
  const rev = runDesignReview(edm);
  const r4 = rev.results.find(r => r.ruleId === 'R-DIM-04');
  push('CAD-E03', 'cad_edge', r4?.status === 'PASS', `合法细牙螺纹 M10×1-6g 深15 应 PASS: actual=${r4?.status} (${r4?.actualValue || ''})`);
}

// E4: Invalid tolerance zone letter I (⌀20 I7) must be caught
{
  const rI7 = lookupISOTolerance(20, 'I7');
  push('CAD-E04', 'cad_edge', rI7 && rI7.supported === false && rI7.validSyntax === false, `禁用公差带字母 I (⌀20 I7) 应非法: supported=${rI7?.supported}, validSyntax=${rI7?.validSyntax}`);
}

// E5: Both-positive asymmetric deviation (+0.03 / +0.01) must be parsed accurately and PASS R-DIM-01
{
  const edm = buildEDM(mkDoc([
    { id: 'dim1', category: '尺寸与公差', label: '直径尺寸', value: '⌀20 +0.03/+0.01', page: 1, box: [0.3,0.4,0.12,0.04] }
  ]));
  const d = edm.L2_Specifications.dimensions[0];
  const rev = runDesignReview(edm);
  const r1 = rev.results.find(r => r.ruleId === 'R-DIM-01');
  push('CAD-E05', 'cad_edge', d && d.upperDev === 0.03 && d.lowerDev === 0.01 && r1?.status === 'PASS', `双正偏差 ⌀20 +0.03/+0.01: parsed=${d?.upperDev}/${d?.lowerDev}, R-DIM-01=${r1?.status}`);
}

// E6: Both-negative asymmetric deviation (-0.01 / -0.04) must be parsed accurately and PASS R-DIM-01
{
  const edm = buildEDM(mkDoc([
    { id: 'dim1', category: '尺寸与公差', label: '直径尺寸', value: '⌀20 -0.01/-0.04', page: 1, box: [0.3,0.4,0.12,0.04] }
  ]));
  const d = edm.L2_Specifications.dimensions[0];
  const rev = runDesignReview(edm);
  const r1 = rev.results.find(r => r.ruleId === 'R-DIM-01');
  push('CAD-E06', 'cad_edge', d && d.upperDev === -0.01 && d.lowerDev === -0.04 && r1?.status === 'PASS', `双负偏差 ⌀20 -0.01/-0.04: parsed=${d?.upperDev}/${d?.lowerDev}, R-DIM-01=${r1?.status}`);
}

// E7: Circularity with Ⓜ modifier (○ 0.02Ⓜ) -> GB/T 1182 forbids Ⓜ/Ⓛ on form/runout
{
  const edm = buildEDM(mkDoc([
    { id: 'g1', category: '尺寸与公差', label: '圆度', value: '○ 0.02Ⓜ', page: 1, box: [0.3,0.4,0.12,0.04] }
  ]));
  const rev = runDesignReview(edm);
  const r4 = rev.results.find(r => r.ruleId === 'R-GDT-04');
  push('CAD-E07', 'cad_edge', r4?.status === 'FAIL', `圆度误加实体修饰符「○ 0.02Ⓜ」应 FAIL: actual=${r4?.status} (${r4?.actualValue || ''})`);
}

// 3. QUDT dimensional edge cases (3 cases)
{
  const c1 = convertQudtValue(180, 'deg', 'rad');
  push('QUDT-E01', 'qudt_edge', c1.ok && Math.abs(c1.value - Math.PI) < 1e-4, `180 deg -> rad: ok=${c1.ok}, val=${c1.value}`);
  const c2 = convertQudtValue(2500, 'μm', 'mm');
  push('QUDT-E02', 'qudt_edge', c2.ok && Math.abs(c2.value - 2.5) < 1e-6, `2500 μm -> mm: ok=${c2.ok}, val=${c2.value}`);
  const c3 = convertQudtValue(10, 'N·m', 'mm');
  push('QUDT-E03', 'qudt_edge', c3.ok === false, `N·m -> mm 跨量纲必须拦截: ok=${c3.ok} (${c3.error || ''})`);
}

console.log(JSON.stringify(results));
"""
    rc, out, err, ms = run_cmd([NODE_BIN, "--input-type=module", "-e", js])
    rows = json.loads(out.strip()) if rc == 0 and out.strip() else []
    passed = sum(1 for r in rows if r["ok"])
    return {
        "total": len(rows),
        "passed": passed,
        "pass_rate_pct": round(passed / max(1, len(rows)) * 100, 1),
        "elapsed_ms": ms,
        "failed_cases": [r for r in rows if not r["ok"]],
        "rows": rows,
        "stderr": err.strip()[:300] if rc != 0 else "",
    }


# ---------------------------------------------------------------------------
# S4: Adversarial Sandbox Negative Mutations & Gate 2 Isolation Audit
# ---------------------------------------------------------------------------
def eval_s4_adversarial_sandbox() -> dict:
    checks = []

    def test_bad_kg_mutation(case_id: str, desc: str, mutator):
        with tempfile.TemporaryDirectory(prefix="adv_sb_") as tmp:
            tmp_repo = Path(tmp) / "wb"
            tmp_kg = tmp_repo / "kg"
            shutil.copytree(KG_DIR, tmp_kg)
            poc_src = (REPO / "PoC知识库") if (REPO / "PoC知识库").exists() else (WS_PARENT / "PoC知识库")
            if poc_src.exists():
                os.symlink(poc_src, tmp_repo / "PoC知识库")
            mutator(tmp_kg)
            b_rc, b_out, b_err, _ = run_cmd([sys.executable, str(tmp_kg / "build_v2_kg.py")])
            v_rc, v_out, v_err, _ = run_cmd([sys.executable, str(tmp_kg / "validate_v2.py")]) if b_rc == 0 else (-1, "", b_err or b_out, 0)
            rejected = (b_rc != 0) or (v_rc != 0)
            checks.append({
                "id": case_id,
                "desc": desc,
                "expected_rejected": True,
                "actually_rejected": rejected,
                "passed": rejected,
                "detail": ((v_out + v_err) if b_rc == 0 else (b_out + b_err)).strip()[-200:],
            })

    # M1: Orphan entity (no edges attached) -> MUST be rejected by validate_v2
    def mut_orphan(tkg: Path):
        p = tkg / "modules" / "l3_industry_motor_mold.json"
        m = evo.load_json(p)
        m.setdefault("seed_entities", []).append({
            "id": "BAD-ORPHAN-MAT-999",
            "class_id": "MaterialGrade",
            "reuse_level": "L3",
            "label": "孤立垃圾材料",
            "aliases": [],
            "origin": "confirmed",
            "attributes": {},
            "evidence_refs": [],
        })
        evo.save_json(p, m)

    test_bad_kg_mutation("ADV-01", "注入孤立无连边实体 -> Gate 1 必须拦截", mut_orphan)

    # M2: Class with valid parent_ids but MISSING iof_uri -> MUST fail specifically in validate_v2 IOF check (not KeyError!)
    def mut_no_iof(tkg: Path):
        p = tkg / "modules" / "l3_industry_motor_mold.json"
        m = evo.load_json(p)
        m.setdefault("classes", []).append({
            "id": "BadUnalignedClass",
            "label_zh": "未对齐IOF类",
            "layer": "L3",
            "reuse_level": "L3",
            "parent_ids": ["Part"],
            "description": "Missing iof_uri test class",
        })
        evo.save_json(p, m)

    test_bad_kg_mutation("ADV-02", "注入缺失 IOF/BFO 对齐的类（含合法 parent_ids）-> validate_v2 必须拦截", mut_no_iof)

    # M3: Dangling edge pointing to nonexistent entity -> MUST be rejected by validate_v2
    def mut_dangling(tkg: Path):
        p = tkg / "modules" / "l3_industry_motor_mold.json"
        m = evo.load_json(p)
        m.setdefault("seed_edges", []).append({
            "subject_id": "JC-MAT-NBR",
            "predicate_id": "specifiesGrade",
            "object_id": "NONEXISTENT-ENTITY-404",
            "origin": "ontology",
            "validation_status": "CONFIRMED",
        })
        evo.save_json(p, m)

    test_bad_kg_mutation("ADV-03", "注入指向不存在实体的悬空边 -> Gate 1 必须拦截", mut_dangling)

    # M4: Attempt to approve a DRAFT proposal without passing sandbox -> MUST raise RuntimeError
    orig_props = evo.PROPOSALS_DIR
    try:
        with tempfile.TemporaryDirectory(prefix="adv_ap_") as tmp:
            evo.PROPOSALS_DIR = Path(tmp)
            evo.save_json(Path(tmp) / "OCP-BAD-DRAFT.json", {
                "proposal_id": "OCP-BAD-DRAFT",
                "status": "DRAFT",
                "title": "未过沙箱提案",
            })
            blocked = False
            msg = ""
            try:
                evo.approve_proposal("OCP-BAD-DRAFT")
            except RuntimeError as exc:
                blocked = True
                msg = str(exc)
            checks.append({
                "id": "ADV-04",
                "desc": "未过沙箱 (DRAFT) 强行审批 -> 红线必须阻断",
                "expected_rejected": True,
                "actually_rejected": blocked,
                "passed": blocked,
                "detail": msg[:180],
            })
    finally:
        evo.PROPOSALS_DIR = orig_props

    # M5: Real Behavioral Sandbox Probes (valid alias takes effect, nonexistent target fails, missing Node blocks!)
    orig_props2 = evo.PROPOSALS_DIR
    orig_find_node = evo.find_node_bin
    try:
        with tempfile.TemporaryDirectory(prefix="adv_behav_") as tmp:
            evo.PROPOSALS_DIR = Path(tmp)
            # 5a. Valid alias probe -> MUST pass AND verify observable effect inside sandbox JS
            evo.save_json(Path(tmp) / "OCP-PROBE-GOOD.json", {
                "proposal_id": "OCP-PROBE-GOOD",
                "title": "探针合法别名",
                "status": "DRAFT",
                "target_level": "L3",
                "target_module": "memory/semantic_aliases.json",
                "change_type": "add_material_alias",
                "changes": {"raw": "CHECKALIASXYZ", "canonical_id": "JC-MAT-PBT-GF30", "canonical_label": "PBT+GF30%", "reuse_level": "L3"},
            })
            pr_good = evo.run_sandbox_gatekeeper("OCP-PROBE-GOOD")
            checks.append({
                "id": "ADV-05a",
                "desc": "沙箱行为探针：合法别名在沙箱 JS 运行时生效且通过",
                "expected_rejected": False,
                "actually_rejected": pr_good["status"] != "SANDBOX_PASSED",
                "passed": pr_good["status"] == "SANDBOX_PASSED",
                "detail": f"status={pr_good['status']} | gates={len(pr_good['sandbox_report']['gates'])}",
            })

            # 5b. Nonexistent canonical_id alias probe -> MUST FAIL
            evo.save_json(Path(tmp) / "OCP-PROBE-BADTARGET.json", {
                "proposal_id": "OCP-PROBE-BADTARGET",
                "title": "探针非法目标别名",
                "status": "DRAFT",
                "target_level": "L3",
                "target_module": "memory/semantic_aliases.json",
                "change_type": "add_material_alias",
                "changes": {"raw": "BADALIAS999", "canonical_id": "NONEXISTENT-MAT-404", "canonical_label": "FAKE", "reuse_level": "L3"},
            })
            pr_bad = evo.run_sandbox_gatekeeper("OCP-PROBE-BADTARGET")
            checks.append({
                "id": "ADV-05b",
                "desc": "沙箱行为探针：指向不存在实体的别名必须被拦截 (SANDBOX_FAILED)",
                "expected_rejected": True,
                "actually_rejected": pr_bad["status"] != "SANDBOX_PASSED",
                "passed": pr_bad["status"] == "SANDBOX_FAILED",
                "detail": f"status={pr_bad['status']} | {pr_bad['sandbox_report']['gates'][1]['detail'][:100]}",
            })

            # 5c. Missing Node.js probe -> MUST BLOCK (SANDBOX_BLOCKED), NEVER SANDBOX_PASSED!
            evo.find_node_bin = lambda: None
            pr_nonode = evo.run_sandbox_gatekeeper("OCP-PROBE-GOOD")
            checks.append({
                "id": "ADV-05c",
                "desc": "沙箱行为探针：缺少 Node.js 时必须阻断晋升 (SANDBOX_BLOCKED)",
                "expected_rejected": True,
                "actually_rejected": pr_nonode["status"] != "SANDBOX_PASSED",
                "passed": pr_nonode["status"] == "SANDBOX_BLOCKED",
                "detail": f"status={pr_nonode['status']}",
            })
    finally:
        evo.PROPOSALS_DIR = orig_props2
        evo.find_node_bin = orig_find_node

    return {
        "total": len(checks),
        "passed": sum(1 for c in checks if c["passed"]),
        "checks": checks,
    }


def main():
    t0 = time.perf_counter()
    report = {
        "eval_version": "adversarial_ood_eval_v2.1",
        "timestamp": datetime.now(TZ_CN).isoformat(timespec="seconds"),
        "S1_wild_factory_drawings": eval_s1_wild_drawings(),
        "S2_rag_anti_overfit": eval_s2_rag_stress(),
        "S3_engineering_edge_cases": eval_s3_edge_cases(),
        "S4_adversarial_sandbox": eval_s4_adversarial_sandbox(),
        "total_elapsed_sec": 0.0,
    }
    report["total_elapsed_sec"] = round(time.perf_counter() - t0, 2)
    evo.save_json(OUT_JSON, report)

    print("=" * 76)
    print(f"反过拟合 & OOD 真实压力测试完成 | 耗时 {report['total_elapsed_sec']}s")
    print("=" * 76)
    s1 = report["S1_wild_factory_drawings"]
    print(f"S1 · 真实工厂图+异构OOD图 ({s1['total_drawings']}张): 解析成功={s1['parsed_ok']}/{s1['total_drawings']} | 标题栏满分率={s1['full_title_block_rate_pct']}% (均值 {s1['avg_title_block_5']}/5) | 语义匹配均值={s1['avg_semantic_match_pct']}% | 最大公差残片={s1['max_tol_frag_pct']}%")
    for r in s1["rows"]:
        print(f"     - [{r['split']:<17}] {r['file'][:34]:<34} | {r['items_total']:3d}项 | 标题栏{r['title_block_5']}/5 | 语义{r['semantic_match_pct']}% (AI归类:{r['ai_norm_triggered']}) | {r['elapsed_ms']}ms")

    s2 = report["S2_rag_anti_overfit"]
    ov = s2["overall_positive"]
    print(f"S2 · 反过拟合 RAG ({s2['total_queries']}题/无source_filter): 正例{s2['positive_count']}题 Recall@5={ov['recall_at_5_pct']}% | Top1={ov['top1_pct']}% | MRR@5={ov['mrr_at_5']}")
    print(f"     - Tier A (技术改写 {s2['tier_A_paraphrase']['count']}题):   Recall@5={s2['tier_A_paraphrase']['recall_at_5_pct']}% | Top1={s2['tier_A_paraphrase']['top1_pct']}% | MRR={s2['tier_A_paraphrase']['mrr_at_5']}")
    print(f"     - Tier B (口语零标准号{s2['tier_B_colloquial_zero_code']['count']}题): Recall@5={s2['tier_B_colloquial_zero_code']['recall_at_5_pct']}% | Top1={s2['tier_B_colloquial_zero_code']['top1_pct']}% | MRR={s2['tier_B_colloquial_zero_code']['mrr_at_5']}")
    print(f"     - Tier C (拼错/英文混合{s2['tier_C_typo_en_mix']['count']}题): Recall@5={s2['tier_C_typo_en_mix']['recall_at_5_pct']}% | Top1={s2['tier_C_typo_en_mix']['top1_pct']}% | MRR={s2['tier_C_typo_en_mix']['mrr_at_5']}")
    td = s2["tier_D_hard_negatives"]
    print(f"     - Tier D (硬负例 {td['count']}题):     精准拒答={td['abstained_cleanly']}/{td['count']} | 误返回/报错={td['noisy_nonempty_returns']}/{td['count']} | 有拒答阈值={td['has_score_threshold_gate']}")

    s3 = report["S3_engineering_edge_cases"]
    print(f"S3 · 工程边界压力测试 ({s3['total']}题): {s3['passed']}/{s3['total']} ({s3['pass_rate_pct']}%)")
    for fc in s3["failed_cases"]:
        print(f"     - [FAIL] {fc['id']}: {fc['detail']}")

    s4 = report["S4_adversarial_sandbox"]
    print(f"S4 · 沙箱负例攻防审计 ({s4['total']}项): {s4['passed']}/{s4['total']}")
    for c in s4["checks"]:
        print(f"     - [{'PASS' if c['passed'] else 'FAIL'}] {c['id']} {c['desc']} -> {c['detail'][:100]}")

    print(f"\n完整压测明细已保存: {OUT_JSON}")


if __name__ == "__main__":
    main()
