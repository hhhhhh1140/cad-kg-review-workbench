#!/usr/bin/env python3
"""Parse CAD PDF drawings with V2 Engineering Ontology multi-hop enrichment & TBox validation.

Usage:
    python3 parse_cad_with_kg.py [pdf_or_dir ...]
"""
from __future__ import annotations

import json
import subprocess
import sys
import tempfile
from datetime import datetime, timedelta, timezone
from pathlib import Path

ROOT = Path(__file__).resolve().parent
KG_PATH = ROOT / "data" / "unified_kg_v2.json"
OUT_JSON = ROOT / "data" / "cad_parsed_subgraphs_v2.json"
OUT_MD = ROOT / "reports" / "CAD图纸本体增强解析报告.md"
DEFAULT_PBC_DIR = ROOT.parent / "docs" / "sample"
WORKBENCH_EVAL = ROOT.parent / "scripts" / "evaluate.mjs"


def validate_subgraph_against_tbox(subgraph: dict, kg: dict, doc_name: str) -> dict:
    """Strictly verify all dynamically extracted CAD subgraph nodes & edges against V2 TBox."""
    classes = {c["id"]: c for c in kg["tbox"]["classes"]}
    relations = {r["id"]: r for r in kg["tbox"]["relations"]}

    def is_subclass(actual: str, expected: str) -> bool:
        return actual == expected or any(is_subclass(p, expected) for p in classes[actual]["parent_ids"])

    node_map = {}
    for n in subgraph["nodes"]:
        cid = n["class_id"]
        if cid not in classes:
            raise ValueError(f"[{doc_name}] Unknown TBox class_id '{cid}' on node {n['id']}")
        node_map[n["id"]] = n

    checked_edges = 0
    for e in subgraph["edges"]:
        s, p, o = e["subject_id"], e["predicate_id"], e["object_id"]
        if p not in relations:
            raise ValueError(f"[{doc_name}] Unknown TBox predicate_id '{p}'")
        if s not in node_map or o not in node_map:
            raise ValueError(f"[{doc_name}] Dangling edge endpoint on {e['id']}: {s} -> {o}")
        rel = relations[p]
        sc, oc = node_map[s]["class_id"], node_map[o]["class_id"]
        if not any(is_subclass(sc, d) for d in rel["domain"]):
            raise ValueError(f"[{doc_name}] Domain violation: {s}({sc}) --{p}--> {o}({oc}), expected {rel['domain']}")
        if not any(is_subclass(oc, r) for r in rel["range"]):
            raise ValueError(f"[{doc_name}] Range violation: {s}({sc}) --{p}--> {o}({oc}), expected {rel['range']}")
        checked_edges += 1

    return {"status": "PASS", "verified_nodes": len(node_map), "verified_edges": checked_edges}


def collect_pdfs(args: list[str]) -> list[Path]:
    targets = [Path(a).resolve() for a in args] if args else [DEFAULT_PBC_DIR]
    pdfs: list[Path] = []
    for t in targets:
        if t.is_dir():
            pdfs.extend(sorted(t.glob("*.pdf")))
        elif t.is_file() and t.suffix.lower() == ".pdf":
            pdfs.append(t)
    return pdfs


def main() -> None:
    if not WORKBENCH_EVAL.exists():
        raise FileNotFoundError(f"CAD parser CLI not found at {WORKBENCH_EVAL}")
    kg = json.loads(KG_PATH.read_text(encoding="utf-8"))
    pdfs = collect_pdfs(sys.argv[1:])
    if not pdfs:
        raise FileNotFoundError("No CAD PDF files found to parse.")

    parsed_records = []
    total_nodes = 0
    total_edges = 0

    with tempfile.TemporaryDirectory() as tmpdir:
        for pdf in pdfs:
            tmp_out = Path(tmpdir) / f"{pdf.stem}.json"
            proc = subprocess.run(
                ["node", str(WORKBENCH_EVAL), str(pdf), "--out", str(tmp_out)],
                capture_output=True,
                text=True,
                check=True,
            )
            data = json.loads(tmp_out.read_text(encoding="utf-8"))
            ont = data.get("本体图谱增强_V2") or {}
            sg = ont.get("subgraph") or {"nodes": [], "edges": []}
            tbox_check = validate_subgraph_against_tbox(sg, kg, pdf.name)
            total_nodes += tbox_check["verified_nodes"]
            total_edges += tbox_check["verified_edges"]

            parsed_records.append({
                "drawing_file": pdf.name,
                "pages": data.get("页数", 1),
                "preflight": data.get("预检信息"),
                "extracted_item_count": len(data.get("items", [])),
                "tbox_validation": tbox_check,
                "ontology_enrichment": ont,
                "review_summary": data.get("评审报告"),
                "cli_stdout_excerpt": [ln for ln in proc.stdout.splitlines() if not ln.startswith("Warning:")],
            })
            print(
                f"[OK] {pdf.name}: {len(data.get('items', []))} items | "
                f"TBox {tbox_check['status']} ({tbox_check['verified_nodes']} nodes, {tbox_check['verified_edges']} edges)"
            )

    now = datetime.now(timezone(timedelta(hours=8))).isoformat(timespec="seconds")
    bundle = {
        "schema_version": "ontology_v2.0",
        "generated_at": now,
        "knowledge_graph_base": {
            "entities": len(kg["entities"]),
            "edges": len(kg["edges"]),
            "terms": len(kg["terms"]),
            "rules": len(kg["rules"]),
        },
        "summary": {
            "drawings_parsed": len(parsed_records),
            "total_dynamic_nodes": total_nodes,
            "total_dynamic_edges": total_edges,
            "all_tbox_domain_range_valid": True,
        },
        "drawings": parsed_records,
    }
    OUT_JSON.write_text(json.dumps(bundle, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")

    # Render Markdown Engineering Summary Report
    md = [
        "# 基于 V2 工程本体的 CAD 图纸增强解析与多跳关联报告",
        "",
        f"生成时间：{now} ｜ 底座图谱：`unified_kg_v2.json`（{len(kg['entities'])} 实体 · {len(kg['edges'])} 关系 · 37 本体类 · 44 语义关系）",
        "",
        "## 一、总体解析与本体增强概览",
        "",
        "| 图纸文件 | 提取标注项 | 本体分类与主零件对齐 | 产品系列与 BOM 槽位 | 料号变体展开 | 动态 V2 子图 (TBox 校验) | 评审状态分布 |",
        "| --- | ---: | --- | --- | --- | --- | --- |",
    ]
    for rec in parsed_records:
        ont = rec["ontology_enrichment"]
        ident = ont.get("identity") or {}
        st = rec["review_summary"]["状态统计"]
        fam_txt = f"{ident.get('familyId') or '—'} ({ident.get('familyStatus')})"
        if ont.get("bomOccurrences"):
            fam_txt += f" · `{','.join(ont['bomOccurrences'])}`"
        var_txt = " / ".join(v["code"] for v in ont.get("variants", [])) or "单料号"
        tb = rec["tbox_validation"]
        md.append(
            f"| `{rec['drawing_file']}` | {rec['extracted_item_count']} | "
            f"`{ident.get('ontologyClass')}` → {ident.get('masterPartLabel') or '动态节点'} | "
            f"{fam_txt} | {var_txt} | "
            f"**{tb['verified_nodes']}** 节点 / **{tb['verified_edges']}** 边 (`{tb['status']}`) | "
            f"PASS={st['PASS']} / FAIL={st['FAIL']} / WARN={st['WARNING']} / UNK={st['UNKNOWN']} / NA={st['NOT_APPLICABLE']} |"
        )

    md.extend(["", "## 二、单图多跳语义增强明细", ""])
    for idx, rec in enumerate(parsed_records, 1):
        ont = rec["ontology_enrichment"]
        ident = ont.get("identity") or {}
        md.append(f"### 2.{idx} `{rec['drawing_file']}`")
        md.append("")
        md.append(
            f"- **本体身份与系列归属**：本体类 `{ident.get('ontologyClass')}` → 主零件 `{ident.get('masterPartLabel')} ({ident.get('masterPartId')})` ｜ "
            f"产品系列：`{ident.get('familyId')}`（状态 `{ident.get('familyStatus')}`：{ident.get('familyReason')}） ｜ "
            f"受控材料节点：`{ident.get('controlledMaterialId')}`"
        )
        if ont.get("variants"):
            md.append("- **一图多料号变体与参数公差展开 (`hasVariant`)**：")
            for v in ont["variants"]:
                dims = "；".join(f"`{d['param']}={d['rawVal']}` ({d['tolDesc']})" for d in v.get("resolvedDims", [])) or "继承主视图公共公差"
                legacy = f"（历史切换：`{v['legacyCode']} → {v['code']}`）" if v.get("legacyCode") else ""
                md.append(f"  - `{v['code']}` {v.get('style') or ''} {legacy}：{dims}")
        if ont.get("oRingAnalysis"):
            oa = ont["oRingAnalysis"]
            md.append(
                f"- **O形圈预拉伸率与轴颈窗口核算 (`DRB §5.7.4`)**：线径 `{oa['wireRaw']}` ｜ 内径 `{oa['innerRaw']}` ｜ "
                f"{oa['tierLabel']}（允许预拉伸 `0%~{oa['allowedStretchPct'][1]}%`）"
                + (f" ｜ 反推对偶轴颈窗口 **`[{oa['recommendedJournalWindowMm'][0]} ~ {oa['recommendedJournalWindowMm'][1]}] mm`**" if oa.get("recommendedJournalWindowMm") else "")
            )
            if oa.get("matingEstimate"):
                md.append(f"  - 跨图耦合验算：{oa['matingEstimate']['summary']}")
        if ont.get("matingInterfaces"):
            for mi in ont["matingInterfaces"]:
                md.append(
                    f"- **跨图配合关系 (`matesWith`)**：`{mi['localFeature']}`（角色：{'/'.join(mi['roles']) or '配合面'}） ↔ "
                    f"对偶件 `{mi['partnerOwnerPart']} · {mi['partnerId']}` [`{mi['status']}`] — {mi['note']}"
                )
        if ont.get("directCases") or ont.get("materialTaboos"):
            for tb in ont.get("materialTaboos", []):
                md.append(f"- **材料禁忌护栏 (`{tb['ruleId']}`)**：`{tb['part']}` 严禁使用 `{tb['prohibited']}`（当前触发：{tb['triggered']}）")
            for dc in ont.get("directCases", []):
                ecns = "、".join(f"{e['code']}({e['state']})" for e in dc.get("ecns", []))
                md.append(f"- **历史失效关联预警 (`{dc['id']}`)**：{dc['label']} — 教训：{dc['lesson']}（关联 ECN：`{ecns}`）")
        if ont.get("blockedMissingEvidence"):
            md.append(
                "- **缺证阻断雷达 (`blockedMissingEvidence`)**："
                + "；".join(f"{g['type']}（{g['target']}）" for g in ont["blockedMissingEvidence"])
            )
        md.append("")

    OUT_MD.parent.mkdir(parents=True, exist_ok=True)
    OUT_MD.write_text("\n".join(md) + "\n", encoding="utf-8")
    print(f"Saved subgraphs -> {OUT_JSON}")
    print(f"Saved report    -> {OUT_MD}")


if __name__ == "__main__":
    main()
