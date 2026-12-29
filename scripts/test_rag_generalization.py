#!/usr/bin/env python3
"""
Unseen Generalization, Near-Domain Hard-Negative & Ablation Benchmark for Hybrid RAG (V2.3).

Run:
  python3 -B scripts/test_rag_generalization.py
  KG_DISABLE_DENSE_RAG=1 python3 -B scripts/test_rag_generalization.py   # BM25-only ablation
"""
from __future__ import annotations

import json
import os
import re
import statistics
import sys
import time
from pathlib import Path

REPO = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(REPO / "kg"))
sys.path.insert(0, str(REPO / "scripts"))

import mcp_server as mcp_srv  # noqa: E402
import run_adversarial_eval as adv  # noqa: E402

# 12 Brand-New Unseen Colloquial Positive Queries (disjoint from S2 and pairs.py!)
UNSEEN_POSITIVES = [
    {
        "id": "U01",
        "q": "578 系列斜齿轮用尼龙吸潮以后运转声音变大是什么原因？",
        "accept_ids": ["KG::JC-CASE-578-PA66", "KG::JC-CAUSE-PA66", "KG::JC-CONTROL-PA66", "KG::JC-MAT-PA66-GF15"],
        "must_terms": ["PA66", "吸水", "异音"],
    },
    {
        "id": "U02",
        "q": "电机壳上的卡扣根部容易开裂，模具圆角该怎么改？",
        "accept_ids": ["POCHC::JC-CASE-06", "KG::JC-CASE-06", "KG::JC-CAUSE-6", "KG::JC-CONTROL-6"],
        "must_terms": ["R0.3", "卡扣", "圆角"],
    },
    {
        "id": "U03",
        "q": "齿轮盒里的中心立柱垂直度不良，公差后来收严到多少？",
        "accept_ids": ["POCHC::JC-CASE-08", "KG::JC-CASE-08", "KG::JC-CONTROL-8", "KG::JC-CAUSE-8"],
        "must_terms": ["中心柱", "垂直度", "7.955"],
    },
    {
        "id": "U04",
        "q": "测电动车窗防夹力用的测试棒弹簧刚度规定是多少？",
        "accept_ids": ["KG::JC-CLAUSE-PINCH-4.8.3", "KG::JC-R-PINCH-FORCE", "KGRULE::JC-R-PINCH-FORCE", "FULLRULE::JC-FULL-R-PINCH-"],
        "must_terms": ["10", "刚度", "N/mm"],
    },
    {
        "id": "U05",
        "q": "车窗防夹功能要求在开口多大到多大之间遇到障碍必须退回？",
        "accept_ids": ["KG::JC-CLAUSE-PINCH-4.8.3", "KG::JC-R-PINCH-FORCE", "KGRULE::JC-R-PINCH-FORCE", "FULLRULE::JC-FULL-R-PINCH-"],
        "must_terms": ["200", "4", "回缩"],
    },
    {
        "id": "U06",
        "q": "外壳防护等级第一位数字标 6 对防止灰尘进入有什么要求？",
        "accept_ids": ["FULLRULE::JC-FULL-R-IP-", "KG::JC-CLAUSE-IP-4-6-14", "TERM::JC-FULL-TERM-IP-"],
        "must_terms": ["灰尘", "尘密", "防尘"],
    },
    {
        "id": "U07",
        "q": "塑料蜗轮的齿廓用哪种标准曲线，蜗轮和蜗杆齿厚怎么调配？",
        "accept_ids": ["FULLRULE::JC-FULL-R-DRB-W0370", "FULLRULE::JC-FULL-R-DRB-W0344"],
        "must_terms": ["渐开线", "齿厚"],
    },
    {
        "id": "U08",
        "q": "汽车零部件均质材料里铅汞六价铬各自最高含量不能超多少？",
        "accept_ids": ["KG::JC-R-SUBSTANCES", "KGRULE::JC-R-SUBSTANCES", "KG::JC-CLAUSE-TOX-4.2", "FULLRULE::JC-FULL-R-TOX-"],
        "must_terms": ["0.1%", "铅", "六价铬"],
    },
    {
        "id": "U09",
        "q": "V28 减速箱总成里面一共由哪些零件组装在一起？",
        "accept_ids": ["FULLRULE::JC-FULL-R-DRB-W0164", "KG::JC-ASM-V28", "KG::JC-FAMILY-V28"],
        "must_terms": ["减速箱", "齿轮盒", "蜗轮"],
    },
    {
        "id": "U10",
        "q": "O 形密封圈装入沟槽后的压缩变形比例叫什么参数？",
        "accept_ids": ["TERM::JC-FULL-TERM-DRB-compression", "KG::JC-FULL-TERM-DRB-compression", "KG::JC-CLAUSE-DRB-5.7.4", "FULLRULE::JC-FULL-R-DRB-"],
        "must_terms": ["压缩率"],
    },
    {
        "id": "U11",
        "q": "分体式电机堵转电流波动是什么原因引起的，后来怎么改？",
        "accept_ids": ["POCHC::JC-CASE-10", "KG::JC-MODE-10", "KG::JC-CASE-10", "KG::JC-CAUSE-10", "KG::JC-CONTROL-10"],
        "must_terms": ["堵转", "电流", "出力板"],
    },
    {
        "id": "U12",
        "q": "缓冲块用三元乙丙胶遇油发胀把电机卡住，改用丁腈胶后硬度定在多少？",
        "accept_ids": ["POCHC::JC-CASE-11", "KG::JC-CONTROL-11", "KG::JC-R-GREASE-RUBBER", "KGRULE::JC-R-GREASE-RUBBER"],
        "must_terms": ["80", "NBR"],
    },
]

# 12 Tricky Near-Domain Mechanical / Electrical / Automotive-Adjacent Hard Negatives (MUST abstain cleanly!)
NEAR_DOMAIN_NEGATIVES = [
    {"id": "ND01", "q": "建筑镀锌钢管焊接规范要求"},
    {"id": "ND02", "q": "建筑幕墙玻璃纤维布防火等级"},
    {"id": "ND03", "q": "铁路钢轨热膨胀预留轨缝标准"},
    {"id": "ND04", "q": "汽车刹车盘通风槽铸造缩松检验标准"},
    {"id": "ND05", "q": "家用空调风扇电机启动电容容量选型"},
    {"id": "ND06", "q": "电梯曳引钢丝绳断丝报废标准"},
    {"id": "ND07", "q": "船用柴油机曲轴轴瓦间隙规范"},
    {"id": "ND08", "q": "工业缝纫机步进电机驱动器接线图"},
    {"id": "ND09", "q": "笔记本电脑风扇轴承加注硅脂指南"},
    {"id": "ND10", "q": "高压开关柜壳体接地铜排截面积要求"},
    {"id": "ND11", "q": "自行车链条润滑脂更换周期"},
    {"id": "ND12", "q": "不锈钢水壶底部焊缝渗漏检测标准"},
]


def run_benchmark() -> dict:
    snap = mcp_srv.INDEX.ensure_loaded(force=True)
    mode = "hybrid_bm25_bge_dense_kg" if snap.dense_enabled else "bm25_only"

    # 1) Unseen positives
    u_rows = []
    u_lats = []
    for tc in UNSEEN_POSITIVES:
        t0 = time.perf_counter()
        res = mcp_srv.INDEX.search(tc["q"], top_k=5)
        u_lats.append((time.perf_counter() - t0) * 1000)
        hits = res["hits"]
        rank = None
        for i, h in enumerate(hits, 1):
            if adv.evidence_matches(tc, h):
                rank = i
                break
        u_rows.append({
            "id": tc["id"],
            "query": tc["q"],
            "hit_rank": rank,
            "passed_at_5": rank is not None,
            "top1_id": hits[0]["id"] if hits else None,
            "top1_cos": hits[0].get("dense_cosine") if hits else res.get("top_dense_cosine"),
        })

    # 2) Near-domain hard negatives
    nd_rows = []
    for nc in NEAR_DOMAIN_NEGATIVES:
        res = mcp_srv.INDEX.search(nc["q"], top_k=5)
        hits = res["hits"]
        nd_rows.append({
            "id": nc["id"],
            "query": nc["q"],
            "abstained": res["low_confidence"] and len(hits) == 0,
            "hits_returned": len(hits),
            "top1_id": hits[0]["id"] if hits else None,
            "top_cos": res.get("top_dense_cosine"),
        })

    # 3) Existing S2 benchmark (frozen 24 pos + 10 far-OOD + 6 conflict traps)
    s2 = adv.eval_s2_rag_stress()

    # 4) Colloquial pairs (same 8 pairs from independent review)
    pair_qs = [
        ("P1", "V28 的蜗杆轴线到蜗轮轴线隔多远，能差多少？", ["KGRULE::JC-R-GEARBOX-CENTER", "KG::JC-R-GEARBOX-CENTER", "KG::JC-PART-GEARBOX-HOUSING", "KG::JC-CLAUSE-DRB-5.1.5.3", "FULLRULE::JC-FULL-R-DRB-"], ["33.6", "中心距", "蜗杆"]),
        ("P2", "V28 用的那只防漏胶圈要用哪一种胶做？", ["KG::JC-CLAUSE-DRB-5.7.2.2", "KG::JC-SPEC-DRB-V28-SEAL", "KGRULE::JC-R-SEAL-NBR", "KG::JC-R-SEAL-NBR", "FULLRULE::JC-FULL-R-DRB-W0505"], ["NBR", "丁腈"]),
        ("P3", "斜齿轮上直径27的那段跟胶圈摩擦，表面要磨多光？", ["POCHC::JC-CASE-07", "KG::JC-CONTROL-7", "KGRULE::JC-R-DYNAMIC-SEAL-RA", "KG::JC-R-DYNAMIC-SEAL-RA"], ["Ra", "0.3", "2.5"]),
        ("P4", "V28 大壳放到水里检查，看到气泡算合格吗？", ["KG::JC-PROC-HOUSING-LEAK", "KGRULE::JC-R-HOUSING-LEAK", "KG::JC-R-HOUSING-LEAK", "MEM::EP-2026-004"], ["冒泡", "水检", "漏气"]),
        ("P5", "车窗往上关时碰到手，最多可以用多大的力？", ["KG::JC-CLAUSE-PINCH-4.8.3", "KGRULE::JC-R-PINCH-FORCE", "KG::JC-R-PINCH-FORCE", "FULLRULE::JC-FULL-R-PINCH-"], ["100", "防夹", "夹紧力"]),
        ("P6", "O形圈装好以后比原来长了多少就算绷得太紧？", ["KG::JC-CLAUSE-DRB-5.7.4", "FULLRULE::JC-FULL-R-DRB-TABLE-P522", "FULLRULE::JC-FULL-R-DRB-W0522", "MEM::EP-2026-002", "TERM::JC-FULL-TERM-DRB-pre-stretch"], ["预拉伸", "8", "6"]),
        ("P7", "三元乙丙的胶件沾到黄油之后变大了，之前有没有这种故障？", ["POCHC::JC-CASE-11", "KG::JC-MAT-EPDM", "KG::JC-CAUSE-11", "KG::JC-MODE-11", "MEM::EP-2026-002"], ["EPDM", "油脂", "膨胀", "溶胀"]),
        ("P8", "零件拆开后每一种材质中的镉最多能占百分之几？", ["KG::JC-R-SUBSTANCES", "KGRULE::JC-R-SUBSTANCES", "KG::JC-CLAUSE-TOX-4.2", "FULLRULE::JC-FULL-R-TOX-"], ["0.01%", "镉", "均质"]),
    ]
    p_rows = []
    for pid, q, acc, terms in pair_qs:
        res = mcp_srv.INDEX.search(q, top_k=5)
        hits = res["hits"]
        rank = None
        for i, h in enumerate(hits, 1):
            if adv.evidence_matches({"accept_ids": acc, "must_terms": terms}, h):
                rank = i
                break
        p_rows.append({"id": pid, "query": q, "non_empty": len(hits) > 0, "hit_rank": rank, "top1": hits[0]["id"] if hits else None})

    u_r5 = round(sum(1 for r in u_rows if r["passed_at_5"]) / len(u_rows) * 100, 1)
    u_t1 = round(sum(1 for r in u_rows if r["hit_rank"] == 1) / len(u_rows) * 100, 1)
    u_mrr = round(statistics.mean([(1.0 / r["hit_rank"] if r["hit_rank"] else 0.0) for r in u_rows]), 3)
    nd_abs = sum(1 for r in nd_rows if r["abstained"])
    p_nonempty = sum(1 for r in p_rows if r["non_empty"])
    p_ev_hit = sum(1 for r in p_rows if r["hit_rank"] is not None)

    return {
        "mode": mode,
        "unseen_positives_12": {
            "recall_at_5_pct": u_r5,
            "top1_pct": u_t1,
            "mrr_at_5": u_mrr,
            "mean_latency_ms": round(statistics.mean(u_lats), 1),
            "rows": u_rows,
        },
        "near_domain_negatives_12": {
            "abstained": nd_abs,
            "total": len(nd_rows),
            "abstention_rate_pct": round(nd_abs / len(nd_rows) * 100, 1),
            "false_positives": [r for r in nd_rows if not r["abstained"]],
            "rows": nd_rows,
        },
        "colloquial_pairs_8": {
            "non_empty": p_nonempty,
            "evidence_hit_top5": p_ev_hit,
            "total": len(p_rows),
            "rows": p_rows,
        },
        "frozen_s2": {
            "overall_positive_24": s2["overall_positive_24"],
            "tier_A": (s2["tier_A_paraphrase"]["recall_at_5_pct"], s2["tier_A_paraphrase"]["top1_pct"]),
            "tier_B": (s2["tier_B_colloquial_zero_code"]["recall_at_5_pct"], s2["tier_B_colloquial_zero_code"]["top1_pct"]),
            "tier_C": (s2["tier_C_typo_en_mix"]["recall_at_5_pct"], s2["tier_C_typo_en_mix"]["top1_pct"]),
            "far_ood_10": f"{s2['tier_D_hard_negatives']['abstained_cleanly']}/{s2['tier_D_hard_negatives']['count']}",
            "conflict_traps_6": f"{s2['tier_E_conflict_traps']['abstained_cleanly']}/{s2['tier_E_conflict_traps']['count']}",
            "conflict_rate_pct": s2["conflict_evidence_rate_pct"],
            "tier_B_misses": [r["id"] for r in s2["tier_B_colloquial_zero_code"]["rows"] if not r["passed_at_5"]],
        },
    }


if __name__ == "__main__":
    rep = run_benchmark()
    print(json.dumps(rep, ensure_ascii=False, indent=2))
