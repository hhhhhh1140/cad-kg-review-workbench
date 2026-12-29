#!/usr/bin/env python3
"""
Controlled Local Memory Engineering & Ontology Self-Iteration Engine (V2.1).

Strictly implements the V2 Operational Ontology Architecture governance loop:
  1. Four-Layer Local Memory (Working / Episodic / Semantic Aliases / Procedural Feedback)
  2. Conflict Detection (never silently overwrites opposing engineer decisions)
  3. Memory Decay (archives expired project-level exceptions)
  4. Structured Ontology Change Proposals (OCP) with IOF Core / BFO / QUDT alignment
  5. Isolated 3-Gate Sandbox Verification (L1-L4 & IOF/QUDT validate_v2 + Node Track B + Impact Diff)
  6. Human-Approved Apply -> Module Version Bump -> Rebuild KG + OWL Turtle + Sync Browser JS

CLI Usage:
  python3 kg/evolve_ontology.py status
  python3 kg/evolve_ontology.py decay
  python3 kg/evolve_ontology.py propose
  python3 kg/evolve_ontology.py sandbox <proposal_id>
  python3 kg/evolve_ontology.py approve <proposal_id> [--actor "评审专家"] [--note "..."]
  python3 kg/evolve_ontology.py reject  <proposal_id> [--actor "评审专家"] [--reason "..."]
"""
from __future__ import annotations

import argparse
import hashlib
import json
import os
import re
import shutil
import subprocess
import sys
import tempfile
from collections import Counter, defaultdict
from datetime import datetime, timedelta, timezone
from pathlib import Path

ROOT = Path(__file__).resolve().parent           # .../cad-kg-review-workbench/kg
REPO = ROOT.parent                               # .../cad-kg-review-workbench
MODULES_DIR = ROOT / "modules"
DATA_DIR = ROOT / "data"
MEMORY_DIR = ROOT / "memory"
PROPOSALS_DIR = ROOT / "candidates" / "proposals"

FEEDBACK_FILE = MEMORY_DIR / "feedback_events.jsonl"
EPISODIC_FILE = MEMORY_DIR / "episodic_cases.json"
ALIASES_FILE = MEMORY_DIR / "semantic_aliases.json"
CHANGELOG_FILE = MEMORY_DIR / "evolution_changelog.jsonl"

TZ_CN = timezone(timedelta(hours=8))


def now_iso() -> str:
    return datetime.now(TZ_CN).isoformat(timespec="seconds")


def today_str() -> str:
    return datetime.now(TZ_CN).strftime("%Y-%m-%d")


def load_json(p: Path, default=None):
    if not p.exists():
        return default
    return json.loads(p.read_text(encoding="utf-8-sig"))


def save_json(p: Path, obj):
    p.parent.mkdir(parents=True, exist_ok=True)
    p.write_text(json.dumps(obj, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")


def load_jsonl(p: Path) -> list[dict]:
    if not p.exists():
        return []
    out = []
    for ln in p.read_text(encoding="utf-8").splitlines():
        ln = ln.strip()
        if not ln:
            continue
        try:
            out.append(json.loads(ln))
        except json.JSONDecodeError:
            continue
    return out


def save_jsonl(p: Path, rows: list[dict]):
    p.parent.mkdir(parents=True, exist_ok=True)
    p.write_text("\n".join(json.dumps(r, ensure_ascii=False) for r in rows) + ("\n" if rows else ""), encoding="utf-8")


def find_node_bin() -> str | None:
    if shutil.which("node"):
        return shutil.which("node")
    nvm_dir = Path.home() / ".nvm" / "versions" / "node"
    if nvm_dir.exists():
        versions = sorted(nvm_dir.iterdir())
        if versions:
            cand = versions[-1] / "bin" / "node"
            if cand.exists():
                return str(cand)
    for cand in ["/opt/homebrew/bin/node", "/usr/local/bin/node"]:
        if Path(cand).exists():
            return cand
    return None


def slugify_id(text: str) -> str:
    cleaned = re.sub(r"[^A-Za-z0-9]+", "-", str(text).upper()).strip("-")
    return cleaned or "ITEM"


def bump_patch(ver: str) -> str:
    parts = [int(x) for x in str(ver or "2.1.0").split(".")[:3]]
    while len(parts) < 3:
        parts.append(0)
    parts[2] += 1
    return ".".join(str(x) for x in parts)


def sync_kg_to_browser_js(data_dir: Path = DATA_DIR, js_path: Path | None = None) -> int:
    kg = load_json(data_dir / "unified_kg_v2.json")
    compact = json.dumps(kg, ensure_ascii=False, separators=(",", ":"))
    target_js = js_path or (REPO / "docs" / "ontology-kg.js")
    lines = target_js.read_text(encoding="utf-8").splitlines()
    if len(lines) < 4 or not lines[3].startswith("export const UNIFIED_KG_V2 = "):
        raise RuntimeError(f"Unexpected structure in {target_js} line 4")
    lines[3] = f"export const UNIFIED_KG_V2 = {compact};"
    target_js.write_text("\n".join(lines) + "\n", encoding="utf-8")
    return len(compact)


# ---------------------------------------------------------------------------
# 1. Feedback Ingestion, Conflict Detection & Episodic Auto-Promotion
# ---------------------------------------------------------------------------
def record_feedback_event(event: dict) -> dict:
    events = load_jsonl(FEEDBACK_FILE)
    ev = dict(event)
    ev.setdefault("event_id", f"FB-{datetime.now(TZ_CN).strftime('%Y%m%d%H%M%S')}-{len(events)+1:03d}")
    ev.setdefault("timestamp", now_iso())
    ev.setdefault("status", "OPEN")
    ev.setdefault("category", _infer_category(ev.get("event_type", "")))
    ev.setdefault("payload", {})

    # Deduplicate identical open ontology gap events
    if ev.get("event_type") in ("unmapped_material", "material_alias_candidate", "unmapped_unit"):
        sig = json.dumps([ev.get("event_type"), ev.get("payload", {}).get("raw_material") or ev.get("payload", {}).get("raw_unit")], sort_keys=True)
        for existing in events:
            if existing.get("status") == "OPEN" and existing.get("event_type") == ev.get("event_type"):
                esig = json.dumps([existing.get("event_type"), existing.get("payload", {}).get("raw_material") or existing.get("payload", {}).get("raw_unit")], sort_keys=True)
                if esig == sig:
                    existing["repeat_count"] = existing.get("repeat_count", 1) + 1
                    existing["last_seen_at"] = ev["timestamp"]
                    save_jsonl(FEEDBACK_FILE, events)
                    return {"event": existing, "deduplicated": True, "conflict": False}

    # Conflict Detection: opposing manual decisions on same (part_family, rule_id, target)
    conflict_detected = False
    if ev.get("event_type") == "manual_decision":
        p = ev.get("payload", {})
        for old in events:
            if old.get("event_type") == "manual_decision" and old.get("status") in ("OPEN", "CONFLICT"):
                op = old.get("payload", {})
                if (
                    old.get("part_family") == ev.get("part_family")
                    and op.get("rule_id") == p.get("rule_id")
                    and op.get("decision")
                    and p.get("decision")
                    and op.get("decision") != p.get("decision")
                ):
                    old["status"] = "CONFLICT"
                    ev["status"] = "CONFLICT"
                    ev["conflict_with"] = old["event_id"]
                    conflict_detected = True
                    break

    events.append(ev)
    save_jsonl(FEEDBACK_FILE, events)

    # Auto-record non-conflicting confirmed defect / deviation outcomes into Episodic Memory
    episodic_added = None
    if not conflict_detected and ev.get("event_type") in ("manual_decision", "rule_exception"):
        episodic_added = _append_episodic_from_event(ev)

    # Auto-cache functional role binding in Semantic Alias Memory (L4 scoped)
    if ev.get("event_type") == "role_override":
        _record_role_binding(ev)

    return {"event": ev, "deduplicated": False, "conflict": conflict_detected, "episodic_added": episodic_added}


def _infer_category(event_type: str) -> str:
    if event_type in ("material_alias_candidate", "vendor_alias", "role_override"):
        return "A_ALIAS"
    if event_type in ("item_edit", "manual_decision"):
        return "B_REGRESSION"
    if event_type in ("unmapped_material", "unmapped_unit", "unmapped_part_class", "high_unknown_rule"):
        return "C_ONTOLOGY_GAP"
    if event_type in ("rule_exception",):
        return "D_PROJECT_EXCEPTION"
    return "C_ONTOLOGY_GAP"


def _append_episodic_from_event(ev: dict) -> dict | None:
    ep = load_json(EPISODIC_FILE, {"schema_version": "memory_episodic_v1.0", "iof_alignment": "iof-maint:FailureEvent", "cases": []})
    p = ev.get("payload", {})
    rule_id = p.get("rule_id") or "GENERAL"
    decision = p.get("decision") or ("APPROVED_EXCEPTION" if ev.get("event_type") == "rule_exception" else "REVIEWED")
    note = p.get("note") or p.get("reason") or ""
    title = f"[{rule_id}] {ev.get('drawing_name') or '图纸'} · 工程师裁定 {decision}"
    case = {
        "case_id": f"EP-{datetime.now(TZ_CN).strftime('%Y%m%d')}-{len(ep['cases'])+1:03d}",
        "title": title,
        "part_family": ev.get("part_family") or "general_machined",
        "material": p.get("material") or "",
        "rule_ids": [rule_id],
        "keywords": [k for k in [rule_id, p.get("material"), p.get("feature_hint"), ev.get("drawing_name")] if k],
        "decision": decision,
        "resolution": note or f"工程师在 {ev.get('drawing_name')} 上人工裁定 {decision}",
        "ecn_ref": p.get("ecn_ref") or "",
        "reuse_level": "L4",
        "status": "ACTIVE",
        "valid_until": ev.get("valid_until"),
        "created_at": ev["timestamp"],
        "source_drawing": ev.get("drawing_name") or "",
        "source_event_id": ev["event_id"],
    }
    ep["cases"].insert(0, case)
    ep["updated_at"] = now_iso()
    save_json(EPISODIC_FILE, ep)
    return case


def _record_role_binding(ev: dict):
    am = load_json(ALIASES_FILE, {"material_aliases": [], "qudt_unit_aliases": [], "title_field_aliases": [], "functional_role_bindings": []})
    p = ev.get("payload", {})
    rec = {
        "drawing_no": p.get("drawing_no") or ev.get("drawing_name") or "",
        "feature_hint": p.get("feature_hint") or p.get("item_id") or "",
        "role": p.get("role") or "",
        "actor": p.get("actor") or "工程师",
        "reuse_level": "L4",
        "recorded_at": ev["timestamp"],
    }
    if rec["role"]:
        am.setdefault("functional_role_bindings", [])
        am["functional_role_bindings"] = [
            x for x in am["functional_role_bindings"]
            if not (x.get("drawing_no") == rec["drawing_no"] and x.get("feature_hint") == rec["feature_hint"])
        ]
        am["functional_role_bindings"].insert(0, rec)
        am["updated_at"] = now_iso()
        save_json(ALIASES_FILE, am)


# ---------------------------------------------------------------------------
# 2. Memory Decay & Promotion Governance
# ---------------------------------------------------------------------------
def run_memory_decay() -> dict:
    today = today_str()
    events = load_jsonl(FEEDBACK_FILE)
    archived_events = 0
    for ev in events:
        vu = ev.get("valid_until")
        if vu and str(vu) < today and ev.get("status") == "OPEN":
            ev["status"] = "EXPIRED_ARCHIVED"
            ev["archived_at"] = now_iso()
            archived_events += 1
    if archived_events:
        save_jsonl(FEEDBACK_FILE, events)

    ep = load_json(EPISODIC_FILE, {"cases": []})
    archived_cases = 0
    for c in ep.get("cases", []):
        vu = c.get("valid_until")
        if vu and str(vu) < today and c.get("status") == "ACTIVE":
            c["status"] = "EXPIRED_ARCHIVED"
            archived_cases += 1
    if archived_cases:
        ep["updated_at"] = now_iso()
        save_json(EPISODIC_FILE, ep)

    # Identify L4 -> L3 promotion candidates (episodic cases seen across >= 2 drawings for same rule + family)
    by_pair = defaultdict(set)
    for c in ep.get("cases", []):
        if c.get("status") == "ACTIVE" and c.get("reuse_level") == "L4":
            for rid in c.get("rule_ids", []):
                by_pair[(c.get("part_family"), rid)].add(c.get("source_drawing"))
    promotion_candidates = [
        {"part_family": pf, "rule_id": rid, "distinct_drawings": len(ds)}
        for (pf, rid), ds in by_pair.items()
        if len(ds) >= 2
    ]
    return {
        "today": today,
        "archived_events": archived_events,
        "archived_cases": archived_cases,
        "promotion_candidates": promotion_candidates,
    }


# ---------------------------------------------------------------------------
# 3. Synthesize Structured Ontology Change Proposals (OCP)
# ---------------------------------------------------------------------------
def list_proposals() -> list[dict]:
    PROPOSALS_DIR.mkdir(parents=True, exist_ok=True)
    out = []
    for p in sorted(PROPOSALS_DIR.glob("OCP-*.json"), reverse=True):
        data = load_json(p)
        if data:
            out.append(data)
    return out


def generate_proposals() -> list[dict]:
    PROPOSALS_DIR.mkdir(parents=True, exist_ok=True)
    events = load_jsonl(FEEDBACK_FILE)
    existing_props = list_proposals()
    covered_event_ids = {eid for pr in existing_props if pr.get("status") != "REJECTED" for eid in pr.get("source_event_ids", [])}
    kg = load_json(DATA_DIR / "unified_kg_v2.json")
    existing_entity_ids = {e["id"] for e in kg.get("entities", [])}
    existing_mat_labels = {
        a.upper()
        for e in kg.get("entities", [])
        if e["class_id"] == "MaterialGrade"
        for a in [e["label"], *e.get("aliases", [])]
    }

    created = []
    seq = len(existing_props)

    for ev in events:
        if ev.get("status") != "OPEN" or ev["event_id"] in covered_event_ids:
            continue
        et = ev.get("event_type")
        p = ev.get("payload", {})

        if et == "unmapped_material" and p.get("raw_material"):
            raw_mat = str(p["raw_material"]).strip()
            if raw_mat.upper() in existing_mat_labels:
                continue
            mat_id = f"HZ-MAT-{slugify_id(raw_mat)}"
            if mat_id in existing_entity_ids:
                continue
            seq += 1
            pid = f"OCP-{datetime.now(TZ_CN).strftime('%Y%m%d')}-{seq:03d}"
            mat_family = p.get("suggested_family") or ("铝合金" if re.search(r"AL|6061|ADC|7075", raw_mat, re.I) else "工程材料")
            prop = {
                "proposal_id": pid,
                "title": f"新增受控材料牌号 {raw_mat} ({mat_family})",
                "status": "DRAFT",
                "target_level": p.get("suggested_level") if p.get("suggested_level") in ("L2", "L3", "L4") else "L3",
                "target_module": "l3_industry_motor_mold.json",
                "change_type": "add_material_grade",
                "created_at": now_iso(),
                "source_event_ids": [ev["event_id"]],
                "evidence_refs": [ev.get("evidence_ref") or ev.get("drawing_name") or ""],
                "iof_alignment": {"class_id": "MaterialGrade", "iof_uri": "iof-core:RawMaterial", "bfo_uri": "bfo:BFO_0000030"},
                "rationale": p.get("note") or f"图纸 {ev.get('drawing_name')} 检出未收录材料牌号 {raw_mat}，建议纳管为受控 MaterialGrade 实例。",
                "changes": {
                    "entity": {
                        "id": mat_id,
                        "class_id": "MaterialGrade",
                        "reuse_level": "L3",
                        "label": f"{raw_mat} ({mat_family})",
                        "aliases": [raw_mat, raw_mat.replace("-", ""), raw_mat.replace(" ", "")],
                        "origin": "confirmed",
                        "attributes": {"family": mat_family, "source_drawing": ev.get("drawing_name") or ""},
                        "evidence_refs": [],
                    },
                    "spec_entity": {
                        "id": f"HZ-SPEC-{slugify_id(raw_mat)}",
                        "class_id": "MaterialSpecification",
                        "reuse_level": "L3",
                        "label": f"通用材料规范 · {raw_mat}",
                        "aliases": [],
                        "origin": "confirmed",
                        "attributes": {"material_family": mat_family},
                        "evidence_refs": [],
                    },
                    "edge": {
                        "subject_id": f"HZ-SPEC-{slugify_id(raw_mat)}",
                        "predicate_id": "specifiesGrade",
                        "object_id": mat_id,
                        "origin": "ontology",
                        "validation_status": "CONFIRMED",
                        "note": f"本体自迭代审批纳管材料牌号 {raw_mat}",
                    },
                },
                "sandbox_report": None,
                "approval_record": None,
            }
            save_json(PROPOSALS_DIR / f"{pid}.json", prop)
            created.append(prop)
            covered_event_ids.add(ev["event_id"])

        elif et == "material_alias_candidate" and p.get("raw_material") and p.get("canonical_id"):
            raw_mat = str(p["raw_material"]).strip()
            cid = str(p["canonical_id"]).strip()
            if cid not in existing_entity_ids:
                continue
            seq += 1
            pid = f"OCP-{datetime.now(TZ_CN).strftime('%Y%m%d')}-{seq:03d}"
            prop = {
                "proposal_id": pid,
                "title": f"新增受控材料别名「{raw_mat}」→ {cid}",
                "status": "DRAFT",
                "target_level": "L3",
                "target_module": "memory/semantic_aliases.json",
                "change_type": "add_material_alias",
                "created_at": now_iso(),
                "source_event_ids": [ev["event_id"]],
                "evidence_refs": [ev.get("evidence_ref") or ev.get("drawing_name") or ""],
                "iof_alignment": {"class_id": "MaterialGrade", "iof_uri": "iof-core:RawMaterial", "bfo_uri": "bfo:BFO_0000030"},
                "rationale": f"图纸/DFM 中出现变体写法「{raw_mat}」，建议映射至受控材料节点 {cid} 以消除异构厂标失配。",
                "changes": {
                    "raw": raw_mat,
                    "canonical_id": cid,
                    "canonical_label": p.get("canonical_label") or cid,
                    "reuse_level": "L3",
                },
                "sandbox_report": None,
                "approval_record": None,
            }
            save_json(PROPOSALS_DIR / f"{pid}.json", prop)
            created.append(prop)
            covered_event_ids.add(ev["event_id"])

        elif et == "unmapped_unit" and p.get("raw_unit") and p.get("target_qudt_curie"):
            seq += 1
            pid = f"OCP-{datetime.now(TZ_CN).strftime('%Y%m%d')}-{seq:03d}"
            prop = {
                "proposal_id": pid,
                "title": f"新增 QUDT 单位别名「{p['raw_unit']}」→ {p['target_qudt_curie']}",
                "status": "DRAFT",
                "target_level": "L2",
                "target_module": "l1_industrial_core.json",
                "change_type": "add_qudt_unit_alias",
                "created_at": now_iso(),
                "source_event_ids": [ev["event_id"]],
                "evidence_refs": [ev.get("evidence_ref") or ev.get("drawing_name") or ""],
                "iof_alignment": {"class_id": "Unit", "iof_uri": "iof-core:MeasurementUnit", "qudt_uri": p["target_qudt_curie"]},
                "rationale": f"图面出现非标单位写法「{p['raw_unit']}」，建议绑定至受控 QUDT 单位 {p['target_qudt_curie']}。",
                "changes": {
                    "raw_unit": str(p["raw_unit"]).strip(),
                    "target_qudt_curie": str(p["target_qudt_curie"]).strip(),
                },
                "sandbox_report": None,
                "approval_record": None,
            }
            save_json(PROPOSALS_DIR / f"{pid}.json", prop)
            created.append(prop)
            covered_event_ids.add(ev["event_id"])

    return created


# ---------------------------------------------------------------------------
# 4. Patch Application Helper (works identically on Sandbox dir or Real kg dir)
# ---------------------------------------------------------------------------
def _apply_proposal_to_dir(prop: dict, kg_dir: Path, bump_version: bool = False) -> dict:
    ct = prop["change_type"]
    ch = prop["changes"]
    applied_detail = ""
    new_version = None

    if ct == "add_material_grade":
        mod_path = kg_dir / "modules" / prop.get("target_module", "l3_industry_motor_mold.json")
        mod = load_json(mod_path)
        mod.setdefault("seed_entities", [])
        mod.setdefault("seed_edges", [])
        existing_ids = {e["id"] for e in mod["seed_entities"]}
        for ent_key in ("entity", "spec_entity"):
            ent = ch.get(ent_key)
            if ent and ent["id"] not in existing_ids:
                mod["seed_entities"].append(ent)
                existing_ids.add(ent["id"])
        ed = ch.get("edge")
        if ed:
            ed_sig = (ed["subject_id"], ed["predicate_id"], ed["object_id"])
            if not any((x["subject_id"], x["predicate_id"], x["object_id"]) == ed_sig for x in mod["seed_edges"]):
                mod["seed_edges"].append(ed)
        if bump_version:
            mod["version"] = bump_patch(mod.get("version", "2.1.0"))
            new_version = mod["version"]
        save_json(mod_path, mod)
        applied_detail = f"写入 {mod_path.name} seed_entities ({ch['entity']['id']})"

    elif ct == "add_material_alias":
        am_path = kg_dir / "memory" / "semantic_aliases.json"
        am = load_json(am_path, {"material_aliases": [], "qudt_unit_aliases": [], "title_field_aliases": [], "functional_role_bindings": []})
        am.setdefault("material_aliases", [])
        if not any(x.get("raw") == ch["raw"] and x.get("canonical_id") == ch["canonical_id"] for x in am["material_aliases"]):
            am["material_aliases"].append({
                "raw": ch["raw"],
                "canonical_id": ch["canonical_id"],
                "canonical_label": ch.get("canonical_label", ch["canonical_id"]),
                "reuse_level": ch.get("reuse_level", "L3"),
                "confidence": "CONFIRMED",
            })
        am["updated_at"] = now_iso()
        save_json(am_path, am)
        applied_detail = f"写入 semantic_aliases.json ({ch['raw']} -> {ch['canonical_id']})"

    elif ct == "add_qudt_unit_alias":
        mod_path = kg_dir / "modules" / "l1_industrial_core.json"
        mod = load_json(mod_path)
        u = mod.get("qudt_units", {}).get(ch["target_qudt_curie"])
        if not u:
            raise ValueError(f"Unknown QUDT unit: {ch['target_qudt_curie']}")
        if ch["raw_unit"] not in u["aliases"]:
            u["aliases"].append(ch["raw_unit"])
        if bump_version:
            mod["version"] = bump_patch(mod.get("version", "2.1.0"))
            new_version = mod["version"]
        save_json(mod_path, mod)
        applied_detail = f"写入 l1_industrial_core.json QUDT 单位别名 ({ch['raw_unit']} -> {ch['target_qudt_curie']})"

    elif ct == "add_ontology_class":
        mod_path = kg_dir / "modules" / prop.get("target_module", "l3_industry_motor_mold.json")
        mod = load_json(mod_path)
        cls = ch["class"]
        if not any(c["id"] == cls["id"] for c in mod.get("classes", [])):
            mod.setdefault("classes", []).append(cls)
        if bump_version:
            mod["version"] = bump_patch(mod.get("version", "2.1.0"))
            new_version = mod["version"]
        save_json(mod_path, mod)
        applied_detail = f"写入 {mod_path.name} 新类 {cls['id']}"
    else:
        raise ValueError(f"Unsupported change_type: {ct}")

    return {"detail": applied_detail, "new_version": new_version}


def compute_proposal_hash(prop: dict) -> str:
    canonical = json.dumps(
        {
            "change_type": prop.get("change_type"),
            "target_module": prop.get("target_module"),
            "target_level": prop.get("target_level"),
            "changes": prop.get("changes"),
        },
        ensure_ascii=False,
        sort_keys=True,
    )
    return hashlib.sha256(canonical.encode("utf-8")).hexdigest()[:16]


def _verify_proposal_effect_in_sandbox(prop: dict, sb_kg: dict, tmp_repo: Path, node_bin: str | None) -> tuple[bool, str]:
    """Verify the candidate proposal actually took observable effect inside the sandbox build + runtime."""
    ct = prop.get("change_type")
    ch = prop.get("changes") or {}
    ents = {e["id"]: e for e in sb_kg.get("entities", [])}

    if ct == "add_material_grade":
        eid = (ch.get("entity") or {}).get("id")
        if not eid or eid not in ents:
            return False, f"沙箱产物中未找到新增材料实体 {eid}"
        return True, f"已证实新增受控材料 {eid} 已进入沙箱编译图谱与前端运行时"

    if ct == "add_material_alias":
        cid = ch.get("canonical_id")
        raw_a = ch.get("raw")
        if not cid or cid not in ents:
            return False, f"沙箱产物中找不到别名目标实体 {cid}"
        if raw_a not in (ents[cid].get("aliases") or []):
            return False, f"沙箱产物目标实体 {cid} 未包含新别名 {raw_a}"
        if node_bin:
            chk_js = (
                "import { resolveMaterialGrade } from './docs/ontology-kg.js';"
                f"const r = resolveMaterialGrade({json.dumps(raw_a)});"
                "console.log(JSON.stringify(r?.entity?.id || null));"
            )
            r_js = subprocess.run([node_bin, "--input-type=module", "-e", chk_js], cwd=str(tmp_repo), capture_output=True, text=True)
            resolved = json.loads(r_js.stdout.strip()) if r_js.returncode == 0 and r_js.stdout.strip() else None
            if resolved != cid:
                return False, f"沙箱 JS 运行时未能将别名 {raw_a} 解析为 {cid}（实测: {resolved}）"
        return True, f"已证实沙箱编译图谱与 JS 运行时均可将「{raw_a}」解析至 {cid}"

    if ct == "add_qudt_unit_alias":
        raw_u = ch.get("raw_unit")
        curie = ch.get("target_qudt_curie")
        unit_obj = (sb_kg.get("qudt") or {}).get("units", {}).get(curie)
        if not unit_obj or raw_u not in (unit_obj.get("aliases") or []):
            return False, f"沙箱产物未在 {curie} 中写入单位别名 {raw_u}"
        return True, f"已证实 QUDT 单位别名「{raw_u}」→ {curie} 在沙箱中生效"

    if ct == "add_ontology_class":
        cls_id = (ch.get("class") or {}).get("id")
        if not any(c.get("id") == cls_id for c in (sb_kg.get("tbox") or {}).get("classes", [])):
            return False, f"沙箱 TBox 中未找到新增类 {cls_id}"
        return True, f"已证实新增本体类 {cls_id} 已进入沙箱 TBox"

    return False, f"未知提案类型无法验证生效: {ct}"
def run_sandbox_gatekeeper(proposal_id: str) -> dict:
    prop_path = PROPOSALS_DIR / f"{proposal_id}.json"
    if not prop_path.exists():
        raise FileNotFoundError(f"找不到提案: {proposal_id}")
    prop = load_json(prop_path)
    base_kg = load_json(DATA_DIR / "unified_kg_v2.json")
    base_counts = {
        "classes": len(base_kg["tbox"]["classes"]),
        "relations": len(base_kg["tbox"]["relations"]),
        "entities": len(base_kg["entities"]),
        "edges": len(base_kg["edges"]),
    }

    gates = []
    overall_pass = True

    with tempfile.TemporaryDirectory(prefix="hz_ont_sandbox_") as tmp:
        tmp_repo = Path(tmp) / "workbench"
        tmp_kg = tmp_repo / "kg"
        shutil.copytree(ROOT, tmp_kg)
        # Provide symlink to PoC知识库 so build_v2_kg.py finds source data in sandbox
        poc_src = (REPO / "PoC知识库") if (REPO / "PoC知识库").exists() else (REPO.parent / "PoC知识库")
        if poc_src.exists():
            os.symlink(poc_src, tmp_repo / "PoC知识库")

        # Apply proposal inside sandbox only
        try:
            apply_info = _apply_proposal_to_dir(prop, tmp_kg, bump_version=False)
            gates.append({"gate": "Gate 0 · 沙箱补丁应用", "status": "PASS", "detail": apply_info["detail"]})
        except Exception as exc:
            overall_pass = False
            gates.append({"gate": "Gate 0 · 沙箱补丁应用", "status": "FAIL", "detail": str(exc)})

        # Gate 1: Build + Strict 10-check L1-L4 / IOF / QUDT Validation
        new_counts = dict(base_counts)
        if overall_pass:
            b_res = subprocess.run([sys.executable, str(tmp_kg / "build_v2_kg.py")], capture_output=True, text=True)
            v_res = subprocess.run([sys.executable, str(tmp_kg / "validate_v2.py")], capture_output=True, text=True) if b_res.returncode == 0 else None
            if b_res.returncode == 0 and v_res and v_res.returncode == 0:
                sb_kg = load_json(tmp_kg / "data" / "unified_kg_v2.json")
                new_counts = {
                    "classes": len(sb_kg["tbox"]["classes"]),
                    "relations": len(sb_kg["tbox"]["relations"]),
                    "entities": len(sb_kg["entities"]),
                    "edges": len(sb_kg["edges"]),
                }
                gates.append({
                    "gate": "Gate 1 · L1–L4 / IOF / QUDT / TTL 严格校验",
                    "status": "PASS",
                    "detail": v_res.stdout.strip().splitlines()[-1] if v_res.stdout.strip() else "10项严格校验通过",
                })
            else:
                overall_pass = False
                err_txt = (v_res.stderr if v_res else b_res.stderr) or (v_res.stdout if v_res else b_res.stdout)
                gates.append({"gate": "Gate 1 · L1–L4 / IOF / QUDT / TTL 严格校验", "status": "FAIL", "detail": err_txt.strip()[-300:]})

        # Gate 2: Node.js Track B Deterministic Rule & IOF/QUDT Benchmark (TRUE sandbox isolation!)
        node_bin = find_node_bin()
        blocked_missing_runtime = False
        if overall_pass and node_bin:
            # Copy lightweight JS runtime + evaluate.mjs into sandbox and sync sandbox KG into tmp_repo/docs/ontology-kg.js
            tmp_docs = tmp_repo / "docs"
            tmp_scripts = tmp_repo / "scripts"
            tmp_docs.mkdir(parents=True, exist_ok=True)
            tmp_scripts.mkdir(parents=True, exist_ok=True)
            for js_file in (REPO / "docs").glob("*.js"):
                shutil.copy2(js_file, tmp_docs / js_file.name)
            shutil.copy2(REPO / "scripts" / "evaluate.mjs", tmp_scripts / "evaluate.mjs")
            if (REPO / "docs" / "vendor").exists():
                os.symlink(REPO / "docs" / "vendor", tmp_docs / "vendor")
            sync_kg_to_browser_js(data_dir=tmp_kg / "data", js_path=tmp_docs / "ontology-kg.js")

            t_res = subprocess.run(
                [node_bin, str(tmp_scripts / "evaluate.mjs"), "--track-b"],
                cwd=str(tmp_repo),
                capture_output=True,
                text=True,
            )
            if t_res.returncode == 0:
                summary_ln = [ln for ln in t_res.stdout.splitlines() if "Track B 汇总" in ln]
                gates.append({
                    "gate": "Gate 2 · 隔离沙箱 Track B 规则与工程计算盲测",
                    "status": "PASS",
                    "detail": (summary_ln[-1].strip() if summary_ln else "Track B 全部通过") + "（已同步沙箱新编译 KG 至隔离运行时）",
                })
            else:
                overall_pass = False
                gates.append({"gate": "Gate 2 · 隔离沙箱 Track B 规则与工程计算盲测", "status": "FAIL", "detail": (t_res.stderr or t_res.stdout).strip()[-300:]})

            # Gate 2.5: Proposal-specific observable effect assertion inside sandbox
            if overall_pass:
                sb_kg_final = load_json(tmp_kg / "data" / "unified_kg_v2.json", {}) or {}
                eff_ok, eff_detail = _verify_proposal_effect_in_sandbox(prop, sb_kg_final, tmp_repo, node_bin)
                if not eff_ok:
                    overall_pass = False
                gates.append({
                    "gate": "Gate 2.5 · 提案生效专属断言",
                    "status": "PASS" if eff_ok else "FAIL",
                    "detail": eff_detail,
                })
        elif overall_pass:
            # STRICT GOVERNANCE: Missing Node.js MUST BLOCK promotion — NEVER emit SANDBOX_PASSED with skipped required gate!
            overall_pass = False
            blocked_missing_runtime = True
            gates.append({
                "gate": "Gate 2 · 隔离沙箱 Track B 规则与工程计算盲测",
                "status": "BLOCKED",
                "detail": "未检测到 Node.js，必需的 Gate 2 回归与 JS 生效验证无法执行，已阻断晋升！",
            })

        # Gate 3: Impact Diff Summary
        diff_summary = {
            "classes_delta": new_counts["classes"] - base_counts["classes"],
            "relations_delta": new_counts["relations"] - base_counts["relations"],
            "entities_delta": new_counts["entities"] - base_counts["entities"],
            "edges_delta": new_counts["edges"] - base_counts["edges"],
        }
        gates.append({
            "gate": "Gate 3 · 图谱规模与零回归影响分析",
            "status": "PASS" if overall_pass else ("BLOCKED" if blocked_missing_runtime else "FAIL"),
            "detail": f"类 {diff_summary['classes_delta']:+d} | 关系 {diff_summary['relations_delta']:+d} | 实体 {diff_summary['entities_delta']:+d} | 三元组 {diff_summary['edges_delta']:+d}",
        })

    report = {
        "tested_at": now_iso(),
        "passed": overall_pass,
        "blocked": blocked_missing_runtime,
        "tested_changes_hash": compute_proposal_hash(prop),
        "gates": gates,
        "impact_diff": diff_summary,
    }
    prop["sandbox_report"] = report
    prop["status"] = "SANDBOX_PASSED" if overall_pass else ("SANDBOX_BLOCKED" if blocked_missing_runtime else "SANDBOX_FAILED")
    save_json(prop_path, prop)
    return prop


# ---------------------------------------------------------------------------
# 6. Human Approval -> Apply, Rebuild, Validate & Sync Browser JS
# ---------------------------------------------------------------------------
def approve_proposal(proposal_id: str, actor: str = "领域专家", note: str = "") -> dict:
    prop_path = PROPOSALS_DIR / f"{proposal_id}.json"
    if not prop_path.exists():
        raise FileNotFoundError(f"找不到提案: {proposal_id}")
    prop = load_json(prop_path)
    if prop.get("status") != "SANDBOX_PASSED":
        raise RuntimeError(f"红线拦截：提案 {proposal_id} 当前状态为 {prop.get('status')}，必须先通过全部沙箱门禁 (SANDBOX_PASSED) 才能审批合入！")
    sb_rep = prop.get("sandbox_report") or {}
    expected_hash = sb_rep.get("tested_changes_hash")
    current_hash = compute_proposal_hash(prop)
    if not expected_hash or expected_hash != current_hash:
        raise RuntimeError(f"红线拦截：提案 {proposal_id} 内容在沙箱验证后发生变更（tested={expected_hash} vs current={current_hash}），须重新运行沙箱验证！")

    apply_info = _apply_proposal_to_dir(prop, ROOT, bump_version=True)

    # Rebuild unified KG + OWL Turtle + Validate + Sync Browser JS + Offline Viewer
    subprocess.run([sys.executable, str(ROOT / "build_v2_kg.py")], check=True, capture_output=True, text=True)
    v_res = subprocess.run([sys.executable, str(ROOT / "validate_v2.py")], check=True, capture_output=True, text=True)
    subprocess.run([sys.executable, str(ROOT / "export_viewer.py")], check=True, capture_output=True, text=True)
    js_bytes = sync_kg_to_browser_js()

    prop["status"] = "APPROVED"
    prop["approval_record"] = {
        "actor": actor,
        "decision": "APPROVED",
        "note": note,
        "approved_at": now_iso(),
        "applied_detail": apply_info["detail"],
        "module_version": apply_info["new_version"],
        "validation_summary": v_res.stdout.strip().splitlines()[-1] if v_res.stdout.strip() else "PASS",
        "browser_js_bytes": js_bytes,
    }
    save_json(prop_path, prop)

    # Mark linked feedback events as RESOLVED
    events = load_jsonl(FEEDBACK_FILE)
    src_ids = set(prop.get("source_event_ids", []))
    for ev in events:
        if ev["event_id"] in src_ids:
            ev["status"] = "RESOLVED"
            ev["resolved_by_proposal"] = proposal_id
    save_jsonl(FEEDBACK_FILE, events)

    # Append immutable audit log
    chlog = load_jsonl(CHANGELOG_FILE)
    chlog.append({
        "timestamp": now_iso(),
        "proposal_id": proposal_id,
        "title": prop["title"],
        "target_level": prop["target_level"],
        "actor": actor,
        "note": note,
        "applied_detail": apply_info["detail"],
        "module_version": apply_info["new_version"],
    })
    save_jsonl(CHANGELOG_FILE, chlog)
    return prop


def reject_proposal(proposal_id: str, actor: str = "领域专家", reason: str = "") -> dict:
    prop_path = PROPOSALS_DIR / f"{proposal_id}.json"
    if not prop_path.exists():
        raise FileNotFoundError(f"找不到提案: {proposal_id}")
    prop = load_json(prop_path)
    prop["status"] = "REJECTED"
    prop["approval_record"] = {
        "actor": actor,
        "decision": "REJECTED",
        "reason": reason,
        "rejected_at": now_iso(),
    }
    save_json(prop_path, prop)
    return prop


def get_memory_status() -> dict:
    events = load_jsonl(FEEDBACK_FILE)
    ep = load_json(EPISODIC_FILE, {"cases": []})
    am = load_json(ALIASES_FILE, {"material_aliases": [], "qudt_unit_aliases": [], "title_field_aliases": [], "functional_role_bindings": []})
    proposals = list_proposals()
    changelog = load_jsonl(CHANGELOG_FILE)
    kg = load_json(DATA_DIR / "unified_kg_v2.json", {"meta": {}, "tbox": {"classes": [], "relations": []}, "entities": [], "edges": []})

    return {
        "timestamp": now_iso(),
        "ontology_meta": {
            "version": kg.get("meta", {}).get("version", "2.1.0"),
            "classes": len(kg.get("tbox", {}).get("classes", [])),
            "relations": len(kg.get("tbox", {}).get("relations", [])),
            "entities": len(kg.get("entities", [])),
            "edges": len(kg.get("edges", [])),
            "modules": kg.get("meta", {}).get("modules", []),
        },
        "counts": {
            "feedback_total": len(events),
            "feedback_open": sum(1 for e in events if e.get("status") == "OPEN"),
            "feedback_conflict": sum(1 for e in events if e.get("status") == "CONFLICT"),
            "feedback_expired": sum(1 for e in events if e.get("status") == "EXPIRED_ARCHIVED"),
            "feedback_resolved": sum(1 for e in events if e.get("status") == "RESOLVED"),
            "episodic_active": sum(1 for c in ep.get("cases", []) if c.get("status") == "ACTIVE"),
            "material_aliases": len(am.get("material_aliases", [])),
            "role_bindings": len(am.get("functional_role_bindings", [])),
            "proposals_total": len(proposals),
            "proposals_pending": sum(1 for pr in proposals if pr.get("status") in ("DRAFT", "SANDBOX_PASSED", "SANDBOX_FAILED")),
            "proposals_approved": sum(1 for pr in proposals if pr.get("status") == "APPROVED"),
        },
        "feedback_events": list(reversed(events[-30:])),
        "episodic_cases": ep.get("cases", []),
        "semantic_aliases": am,
        "proposals": proposals,
        "changelog": list(reversed(changelog[-15:])),
    }


def main():
    parser = argparse.ArgumentParser(description="本地记忆工程与本体受控自迭代 CLI (V2.1)")
    sub = parser.add_subparsers(dest="cmd", required=True)
    sub.add_parser("status", help="查看四层记忆、冲突与待审批提案状态")
    sub.add_parser("decay", help="执行记忆衰减（归档过期特例并识别 L4->L3 晋升候选）")
    sub.add_parser("propose", help="聚合未处理反馈与本体缺口，生成结构化 OCP 变更提案")
    p_sb = sub.add_parser("sandbox", help="在隔离沙箱中运行三道门禁验证提案")
    p_sb.add_argument("proposal_id")
    p_ap = sub.add_parser("approve", help="专家批准已过沙箱门禁的提案并合入发版")
    p_ap.add_argument("proposal_id")
    p_ap.add_argument("--actor", default="领域专家")
    p_ap.add_argument("--note", default="")
    p_rj = sub.add_parser("reject", help="驳回提案并留痕")
    p_rj.add_argument("proposal_id")
    p_rj.add_argument("--actor", default="领域专家")
    p_rj.add_argument("--reason", default="")
    args = parser.parse_args()

    if args.cmd == "status":
        st = get_memory_status()
        c = st["counts"]
        om = st["ontology_meta"]
        print(f"本体版本: {om['version']} | {om['classes']} 类 · {om['relations']} 关系 · {om['entities']} 实体 · {om['edges']} 边")
        print(f"四层记忆: 活跃判例={c['episodic_active']} | 材料别名={c['material_aliases']} | 角色记忆={c['role_bindings']} | 反馈(待处理={c['feedback_open']}/冲突={c['feedback_conflict']}/过期={c['feedback_expired']}/已闭环={c['feedback_resolved']})")
        print(f"演进提案: 总计={c['proposals_total']} | 待处理={c['proposals_pending']} | 已批准={c['proposals_approved']}")
        for pr in st["proposals"]:
            print(f"  - [{pr['status']}] {pr['proposal_id']} ({pr['target_level']}) {pr['title']}")
    elif args.cmd == "decay":
        res = run_memory_decay()
        print(json.dumps(res, ensure_ascii=False, indent=2))
    elif args.cmd == "propose":
        created = generate_proposals()
        print(f"新生成提案: {len(created)} 份")
        for pr in created:
            print(f"  + [{pr['status']}] {pr['proposal_id']} ({pr['target_level']}) {pr['title']}")
    elif args.cmd == "sandbox":
        pr = run_sandbox_gatekeeper(args.proposal_id)
        print(f"沙箱结果: [{pr['status']}] {pr['proposal_id']}")
        for g in pr["sandbox_report"]["gates"]:
            print(f"  [{g['status']}] {g['gate']} — {g['detail']}")
        sys.exit(0 if pr["sandbox_report"]["passed"] else 1)
    elif args.cmd == "approve":
        pr = approve_proposal(args.proposal_id, actor=args.actor, note=args.note)
        print(f"已批准合入: {pr['proposal_id']} -> {pr['approval_record']['applied_detail']} | {pr['approval_record']['validation_summary']}")
    elif args.cmd == "reject":
        pr = reject_proposal(args.proposal_id, actor=args.actor, reason=args.reason)
        print(f"已驳回提案: {pr['proposal_id']}")


if __name__ == "__main__":
    main()
