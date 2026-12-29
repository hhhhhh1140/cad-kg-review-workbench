#!/usr/bin/env python3
"""
Local Enterprise MCP Server & Hybrid Knowledge Base RAG Engine (V2.2).

Inspired by enterprise multi-agent M10 MCP architecture:
  - Standard MCP JSON-RPC 2.0 protocol (initialize / tools/list / tools/call / resources/list / resources/read)
  - Dual transport:
      1) Mounted HTTP JSON-RPC 2.0 endpoint (/mcp) & REST bridge (/api/mcp/tools, /api/mcp/call) via start_workbench.py
      2) Standard stdio MCP server (`python3 kg/mcp_server.py --stdio`) for external MCP clients
  - Zero external Python dependencies (pure stdlib BM25 + graph traversal + deterministic engineering math)
  - Multi-source Hybrid RAG Corpus:
      * V2.1 L1-L4 Ontology (265 entities, 382 edges, 70 standardized terms, 11 ontology rules)
      * Four-layer Local Memory (episodic precedents, semantic aliases, feedback & conflict log)
      * Enterprise PoC Knowledge Base full-text rules & standards (DRB / EMC / IP / TOX / PINCH) when present on disk
  - Controlled governance: write tool (`propose_ontology_gap`) ONLY writes to feedback candidate pool, never mutates L1-L4 directly.
"""
from __future__ import annotations

import argparse
import json
import math
import re
import subprocess
import sys
import threading
import time
import uuid
from collections import Counter, defaultdict
from dataclasses import dataclass
from pathlib import Path
from typing import Any

ROOT = Path(__file__).resolve().parent           # .../cad-kg-review-workbench/kg
REPO = ROOT.parent                               # .../cad-kg-review-workbench
DATA_DIR = ROOT / "data"
MEMORY_DIR = ROOT / "memory"

sys.path.insert(0, str(ROOT))
import evolve_ontology as evo  # noqa: E402
try:
    import dense_retriever as dense_ret  # noqa: E402
except Exception:  # pragma: no cover
    dense_ret = None  # type: ignore

MCP_PROTOCOL_VERSION = "2024-11-05"
SERVER_INFO = {"name": "tuxi-cad-kg-mcp", "version": "2.3.0"}


# ---------------------------------------------------------------------------
# 1. Zero-Dependency Bilingual Engineering Tokenizer, Synonym Expansion & Confidence-Gated BM25
# ---------------------------------------------------------------------------
_TOKEN_RE = re.compile(r"[A-Za-z0-9]+(?:[._/\-+][A-Za-z0-9]+)*|[\u4e00-\u9fff]+")
_ALPHA_NUM_SPLIT_RE = re.compile(r"(?<=[a-z])(?=\d)|(?<=\d)(?=[a-z])")

# General Chinese filler/function bigrams (never domain-specific hard-negative words!)
_ZH_STOP_BIGRAMS = {
    "什么", "怎么", "如何", "是否", "可以", "需要", "不能", "没有", "应该", "哪些",
    "一下", "一个", "这个", "那个", "多少", "能否", "时候", "如果", "以及", "或者",
    "进行", "处理", "使用", "通过", "属于", "里面", "上面", "下面", "之间", "产生",
    "不会", "相关", "对应", "主要", "为什", "什么", "还是", "或者", "一般", "目前",
    "的话", "怎么", "要求", "规定", "标准", "国家", "行业", "测试", "方法", "问题",
    "企业", "产品", "材料", "系统", "控制", "设计", "限制", "必须", "不得", "不能",
    "允许", "最大", "最小", "多少", "哪一", "一项", "哪种", "怎么", "才不", "才能",
}

# General bilingual mechanical/automotive engineering linguistic synonym rules ONLY
# (NEVER hard-map generic nouns to customer-specific grades/diameters like PBT/GF30, BDJ3, or φ27!)
_DOMAIN_SYNONYM_RULES: list[tuple[re.Pattern, list[str]]] = [
    (re.compile(r"三元乙丙|epdn|\bepdm\b", re.I), ["epdm", "三元乙丙"]),
    (re.compile(r"丁腈|丁晴|\bnbr\b", re.I), ["nbr", "丁腈"]),
    (re.compile(r"黄油|润滑脂|润滑油|grease", re.I), ["油脂", "润滑"]),
    (re.compile(r"发胀|swelling|swell|(?:油脂|橡胶|密封).*膨胀", re.I), ["溶胀"]),
    (re.compile(r"橡皮圈|胶圈|o圈|o-?ring|rubber.*seal", re.I), ["o形圈", "密封圈"]),
    (re.compile(r"拉长|pre-?stretch|stretch", re.I), ["预拉伸", "拉伸"]),
    (re.compile(r"斜度|拉毛|draft\s*angle|\bdraft\b", re.I), ["拔模", "脱模"]),
    (re.compile(r"侧边.*孔|垂直.*孔|侧向.*孔|\bslider\b|抽芯", re.I), ["滑块", "抽芯", "侧孔"]),
    (re.compile(r"缩水|凹坑|料厚|打不满", re.I), ["缩痕", "壁厚", "短射"]),
    (re.compile(r"内部凸起|乘员.*碰撞|碰撞.*划伤|凸出物", re.I), ["凸出物", "11552"]),
    (re.compile(r"夹手|夹伤|夹到|夹力|\bpinch\b", re.I), ["防夹", "pinch"]),
    (re.compile(r"铅镉|六价铬|有毒重金属|\brohs\b|prohibited\s*substances", re.I), ["禁用物质", "30512", "tox"]),
    (re.compile(r"防水|防尘|waterproof|冒泡|检漏", re.I), ["ip", "4208", "水检", "漏气"]),
    (re.compile(r"电磁干扰|电磁兼容|\bemc\b|收音机.*干扰", re.I), ["emc", "电磁"]),
    (re.compile(r"helical|斜齿", re.I), ["斜齿轮", "齿轮"]),
    (re.compile(r"dynamic\s*seal|油封.*动态", re.I), ["动态密封", "粗糙度"]),
    (re.compile(r"bearing\s*seat|光洁度", re.I), ["粗糙度", "ra", "轴承"]),
]

_STD_PATTERN = re.compile(
    r"(?:^|[^A-Za-z0-9])(GB/T|GB|ISO|IEC|QC/T|DIN)\s*([0-9]{3,6})(?:\s*[.\-]\s*([0-9]{1,2})(?![0-9]))?(?:(?:\s*[-—–‑－:：]\s*|\s+)((?:19|20)\d{2}))?(?![0-9]|\s*&)",
    re.I,
)
_YEAR_TOKEN_RE = re.compile(r"^(?:19[7-9]\d|20[0-3]\d)$")
_DIAMETER_RE = re.compile(r"(?:直径|外径|内径|孔径|轴径|[⌀∅φΦØø])\s*(?:为|是|[=：:])?\s*(\d+(?:\.\d+)?)\s*(cm|mm|μm|µm|um|厘米|毫米|微米)?", re.I)


def _norm_std_family(sys_str: str) -> str:
    s = str(sys_str or "").upper().strip()
    if s in ("GB", "GB/T"):
        return "GB"
    return s


def _extract_diameters_mm(text: str) -> tuple[float, ...]:
    vals: set[float] = set()
    text = re.sub(r"(\d+(?:\.\d+)?)\s*(cm|mm|μm|µm|um|厘米|毫米|微米)\s*(直径|外径|内径|孔径|轴径)",
                  r"\3\1\2", str(text or ""), flags=re.I)
    for dm in _DIAMETER_RE.finditer(text):
        try:
            v = float(dm.group(1))
        except ValueError:
            continue
        unit = (dm.group(2) or "mm").lower()
        if unit in ("cm", "厘米"):
            v *= 10.0
        elif unit in ("μm", "µm", "um", "微米"):
            v /= 1000.0
        vals.add(round(v, 4))
    return tuple(sorted(vals))


def _extract_std_refs(text: str) -> tuple[tuple[str, str, str, str], ...]:
    refs: set[tuple[str, str, str, str]] = set()
    for m in _STD_PATTERN.finditer(str(text or "")):
        refs.add((_norm_std_family(m.group(1)), m.group(2), m.group(3) or "", m.group(4) or ""))
    return tuple(sorted(refs))


def _norm_compact(s: str) -> str:
    return re.sub(r"[\s\-_()（）【】\[\]·:：,，/]+", "", str(s or "").lower())


def parse_structured_query(query: str) -> dict[str, Any]:
    """Extract structured standard citations (system, main, part, year) and normalized mm diameters."""
    std_refs = _extract_std_refs(query)
    std_main_nums = {r[1] for r in std_refs}
    std_years = {r[3] for r in std_refs if r[3]}
    diameters = list(_extract_diameters_mm(query))
    return {
        "std_refs": std_refs,
        "std_main_nums": std_main_nums,
        "std_years": std_years,
        "diameters": diameters,
    }


@dataclass(frozen=True)
class _IndexSnapshot:
    docs: tuple[dict[str, Any], ...]
    df: dict[str, int]
    doc_tfs: tuple[dict[str, int], ...]
    doc_lens: tuple[int, ...]
    doc_diameters: tuple[tuple[float, ...], ...]
    doc_std_refs: tuple[tuple[tuple[str, str, str, str], ...], ...]
    doc_compact_keys: tuple[tuple[str, ...], ...]
    avg_dl: float
    source_stats: dict[str, int]
    kg_cache: dict[str, Any]
    kg_mtime: float
    loaded_at: float
    poc_kb_mounted: bool
    dense_embs: Any = None
    dense_enabled: bool = False


def tokenize_engineering(text: str, *, filter_stops: bool = False) -> list[str]:
    """Tokenize mixed Chinese + CAD codes WITHOUT single-character Chinese unigram pollution."""
    if not text:
        return []
    out: list[str] = []
    for raw in _TOKEN_RE.findall(str(text)):
        if re.match(r"^[\u4e00-\u9fff]+$", raw):
            n = len(raw)
            if n == 1:
                if not filter_stops:
                    out.append(raw)
            else:
                for i in range(n - 1):
                    bg = raw[i:i + 2]
                    if filter_stops and bg in _ZH_STOP_BIGRAMS:
                        continue
                    out.append(bg)
                if 2 <= n <= 4 and not (filter_stops and raw in _ZH_STOP_BIGRAMS):
                    out.append(raw)
        else:
            low = raw.lower()
            out.append(low)
            parts = re.split(r"[-_/+.]", low)
            for p in parts:
                if not p:
                    continue
                if p != low and len(p) >= 2:
                    out.append(p)
                sub = _ALPHA_NUM_SPLIT_RE.split(p)
                if len(sub) > 1:
                    for s in sub:
                        if len(s) >= 2:
                            out.append(s)
    return out


def expand_engineering_query(query: str) -> tuple[list[str], list[str]]:
    """Return (primary_tokens, expanded_synonym_tokens). Expanded tokens aid ranking ONLY."""
    primary = tokenize_engineering(query, filter_stops=True)
    if not primary:
        primary = tokenize_engineering(query, filter_stops=False)
    expanded: list[str] = []
    for pat, syns in _DOMAIN_SYNONYM_RULES:
        if pat.search(query):
            for s in syns:
                expanded.extend(tokenize_engineering(s, filter_stops=False))
    prim_set = set(primary)
    exp_unique = [t for t in dict.fromkeys(expanded) if t not in prim_set]
    return primary, exp_unique


class HybridKnowledgeIndex:
    """Thread-safe Copy-On-Write BM25 + structured-guard index over V2 KG, Local Memory, and PoC Rules."""

    def __init__(self):
        self._lock = threading.RLock()
        self._snapshot: _IndexSnapshot | None = None

    @property
    def docs(self) -> tuple[dict[str, Any], ...]:
        snap = self._snapshot
        return snap.docs if snap else ()

    @property
    def source_stats(self) -> dict[str, int]:
        snap = self._snapshot
        return snap.source_stats if snap else {}

    @property
    def _kg_cache(self) -> dict[str, Any]:
        snap = self._snapshot
        return snap.kg_cache if snap else {}

    def _find_poc_kb_dir(self) -> Path | None:
        for cand in (REPO / "PoC知识库", REPO.parent / "PoC知识库"):
            if cand.exists() and cand.is_dir():
                return cand
        return None

    def ensure_loaded(self, force: bool = False) -> _IndexSnapshot:
        kg_path = DATA_DIR / "unified_kg_v2.json"
        mtime = kg_path.stat().st_mtime if kg_path.exists() else 0.0
        snap = self._snapshot
        if not force and snap is not None and snap.kg_mtime == mtime and (time.time() - snap.loaded_at) < 120:
            return snap
        with self._lock:
            snap = self._snapshot
            if not force and snap is not None and snap.kg_mtime == mtime and (time.time() - snap.loaded_at) < 120:
                return snap
            new_snap = self._build_snapshot(kg_path, mtime)
            self._snapshot = new_snap
            return new_snap

    def rebuild(self) -> _IndexSnapshot:
        return self.ensure_loaded(force=True)

    def _build_snapshot(self, kg_path: Path, mtime: float) -> _IndexSnapshot:
        docs: list[dict[str, Any]] = []
        seen_ids: set[str] = set()
        df: Counter[str] = Counter()
        doc_tfs: list[dict[str, int]] = []
        doc_lens: list[int] = []
        doc_diameters: list[tuple[float, ...]] = []
        doc_std_refs: list[tuple[tuple[str, str, str, str], ...]] = []
        doc_compact_keys: list[tuple[str, ...]] = []
        source_stats: dict[str, int] = defaultdict(int)

        kg = evo.load_json(kg_path, {}) or {}

        def add_doc(
            doc_id: str,
            source_type: str,
            title: str,
            content: str,
            meta: dict | None = None,
            authority: float = 1.0,
            compact_keys: list[str] | None = None,
        ):
            if not doc_id or "None" in doc_id:
                raise ValueError(f"Invalid index doc_id: {doc_id!r}")
            if doc_id in seen_ids:
                raise ValueError(f"Duplicate index doc_id detected: {doc_id}")
            if not str(title or "").strip():
                raise ValueError(f"Empty index title for {doc_id}")
            text = f"{title}\n{content}".strip()
            toks = tokenize_engineering(text)
            if not toks:
                return
            seen_ids.add(doc_id)
            tf = dict(Counter(toks))
            diams = _extract_diameters_mm(text)
            srefs = _extract_std_refs(text)
            ckeys = tuple(sorted({_norm_compact(k) for k in (compact_keys or []) if len(_norm_compact(k)) >= 2}))
            docs.append({
                "id": doc_id,
                "source_type": source_type,
                "title": title,
                "content": content[:1400],
                "meta": meta or {},
                "authority": authority,
            })
            doc_tfs.append(tf)
            doc_lens.append(len(toks))
            doc_diameters.append(diams)
            doc_std_refs.append(srefs)
            doc_compact_keys.append(ckeys)
            for t in tf.keys():
                df[t] += 1
            source_stats[source_type] += 1

        # 1) V2.1 Ontology Entities (265+)
        for ent in kg.get("entities", []):
            eid = ent.get("id")
            elabel = ent.get("label") or eid
            attrs = ent.get("attributes") or {}
            attr_str = "；".join(f"{k}={v}" for k, v in attrs.items() if v not in (None, "", [], {}))
            aliases_list = list(ent.get("aliases") or [])
            aliases = " / ".join(aliases_list)
            qudt = ent.get("qudt_quantity")
            qudt_str = f"QUDT={qudt.get('value')} {qudt.get('unit_curie')} (SI={qudt.get('si_value')} {qudt.get('si_unit')})" if isinstance(qudt, dict) else ""
            body = " | ".join(x for x in [
                f"ID={eid}",
                f"类={ent.get('class_id')}",
                f"复用层={ent.get('reuse_level', 'L4')}",
                f"别名={aliases}" if aliases else "",
                f"IOF={ent.get('iof_uri')}" if ent.get("iof_uri") else "",
                qudt_str,
                attr_str,
            ] if x)
            is_review_rule = ent.get("class_id") == "ReviewRule"
            ent_approval = (
                attrs.get("approval_status") or "CANDIDATE_PENDING_REVIEW"
                if is_review_rule
                else ("CONFIRMED_ONTOLOGY_ENTITY" if ent.get("origin") == "confirmed" else "EXTRACTED_ONTOLOGY_ENTITY")
            )
            rule_badge = f" · {ent_approval} v{attrs.get('source_rule_version', '0.2.0')}" if is_review_rule and ent_approval != "APPROVED_RELEASED_RULE" else ""
            add_doc(
                doc_id=f"KG::{eid}",
                source_type="kg_entity",
                title=f"[{eid}] {elabel} ({ent.get('class_id', '')}{rule_badge})",
                content=body,
                meta={
                    "entity_id": eid,
                    "class_id": ent.get("class_id"),
                    "reuse_level": ent.get("reuse_level"),
                    "approval_status": ent_approval,
                    **({
                        "release_state": attrs.get("release_state", "unreleased"),
                        "authorization": attrs.get("authorization", "candidate_only"),
                        "source_rule_version": attrs.get("source_rule_version", "0.2.0"),
                        "source_rule_file": attrs.get("source_rule_file", ""),
                        "executable_in_poc_kb": bool(attrs.get("executable_in_poc_kb", False)),
                        "governance_issues": attrs.get("governance_issues") or [],
                    } if is_review_rule else {}),
                },
                authority=1.25 if not is_review_rule else (1.25 if ent_approval == "APPROVED_RELEASED_RULE" else 1.15),
                compact_keys=[eid, elabel, *aliases_list],
            )

        # 2) V2.1 Standardized Engineering Terms (70) — exact schema: id, label, aliases, domain, definition, source_record_id
        for term in kg.get("terms", []):
            tid = term.get("id") or term.get("label")
            tlabel = term.get("label") or term.get("term_zh") or tid
            taliases = list(term.get("aliases") or term.get("synonyms") or [])
            add_doc(
                doc_id=f"TERM::{tid}",
                source_type="kg_term",
                title=f"标准术语 · {tlabel}" + (f" ({'/'.join(taliases[:2])})" if taliases else ""),
                content=f"定义：{term.get('definition', '')} | 领域：{term.get('domain', '')} | 别名：{'/'.join(taliases)} | 来源记录：{term.get('source_record_id', '')}",
                meta={
                    "term_id": tid,
                    "label": tlabel,
                    "domain": term.get("domain"),
                    "source_record_id": term.get("source_record_id"),
                    "approval_status": "APPROVED_TERM",
                },
                authority=1.15,
                compact_keys=[tid, tlabel, *taliases],
            )

        # 3) V2.1 Core Ontology Rules (11+) — truthful governance status from PoC知识库/rules/*.json + release manifest
        for rule in kg.get("rules", []):
            rid = rule.get("rule_id") or rule.get("id")
            rlabel = rule.get("label") or rule.get("name") or rid
            r_approval = rule.get("approval_status") or "CANDIDATE_PENDING_REVIEW"
            r_ver = rule.get("source_rule_version") or "0.2.0"
            r_rel = rule.get("release_state") or "unreleased"
            r_file = rule.get("source_rule_file") or ""
            r_badge = "" if r_approval == "APPROVED_RELEASED_RULE" else f" (待审未发布 · v{r_ver})"
            add_doc(
                doc_id=f"KGRULE::{rid}",
                source_type="kg_rule",
                title=f"[{rid}] {rlabel}{r_badge}",
                content=" | ".join(x for x in [
                    f"治理状态={r_approval} (release={r_rel}, auth={rule.get('authorization', 'candidate_only')}, v{r_ver}, enabled={bool(rule.get('executable_in_poc_kb', False))})",
                    f"规则出处={r_file}" if r_file else "",
                    f"依据节点={rule.get('source_node')}" if rule.get("source_node") else "",
                    f"系列={rule.get('family_id')}" if rule.get("family_id") else "",
                    f"目标类={rule.get('target_class')}" if rule.get("target_class") else "",
                    f"期望材料={rule.get('expected_grade')}" if rule.get("expected_grade") else "",
                    f"执行模式={rule.get('mode')}" if rule.get("mode") else "",
                    f"规则逻辑={rule.get('scope_desc') or rule.get('description') or ''}",
                    f"待决事项={'；'.join(rule.get('governance_issues') or [])}" if rule.get("governance_issues") else "",
                ] if x),
                meta={
                    "rule_id": rid,
                    "source_node": rule.get("source_node"),
                    "mode": rule.get("mode"),
                    "approval_status": r_approval,
                    "release_state": r_rel,
                    "authorization": rule.get("authorization", "candidate_only"),
                    "source_rule_version": r_ver,
                    "source_rule_file": r_file,
                    "executable_in_poc_kb": bool(rule.get("executable_in_poc_kb", False)),
                    "governance_issues": rule.get("governance_issues") or [],
                },
                authority=1.35 if r_approval == "APPROVED_RELEASED_RULE" else 1.2,
                compact_keys=[rid, rlabel],
            )

        # 4) Four-Layer Local Memory: Active Episodic Precedents
        ep = evo.load_json(MEMORY_DIR / "episodic_cases.json", {"cases": []}) or {"cases": []}
        for c in ep.get("cases", []):
            if c.get("status", "ACTIVE") != "ACTIVE":
                continue
            cid = c.get("case_id")
            kw_str = "、".join(c.get("keywords") or [])
            add_doc(
                doc_id=f"MEM::{cid}",
                source_type="episodic_memory",
                title=f"历史判例 [{cid}] {c.get('title', '')}",
                content=(
                    f"零件族={c.get('part_family')} | 材料={c.get('material')} | 关联规则={','.join(c.get('rule_ids') or [])} "
                    f"| 裁定={c.get('decision')} | 处置方案={c.get('resolution')} | ECN={c.get('ecn_ref', '')}"
                    + (f" | 关键词={kw_str}" if kw_str else "")
                ),
                meta={
                    "case_id": cid,
                    "reuse_level": c.get("reuse_level"),
                    "decision": c.get("decision"),
                    "keywords": c.get("keywords") or [],
                    "resolution": c.get("resolution") or "",
                    "approval_status": "EPISODIC_REFERENCE_ONLY",
                },
                authority=1.2,
                compact_keys=[cid, *(c.get("rule_ids") or [])],
            )

        # 5) Enterprise PoC Knowledge Base (Standards, Historical Cases, Full-Text Candidate Rules)
        poc_dir = self._find_poc_kb_dir()
        if poc_dir:
            # 5a. Standards Registry
            std_file = poc_dir / "knowledge" / "standards.json"
            if std_file.exists():
                sdata = evo.load_json(std_file, {}) or {}
                for st in sdata.get("standards", []):
                    sid = st.get("source_id")
                    std_code = st.get("standard") or sid
                    stitle = st.get("title") or std_code
                    add_doc(
                        doc_id=f"STD::{sid}",
                        source_type="standards",
                        title=f"标准注册表 [{std_code}] {stitle}",
                        content=f"类型={st.get('source_type')} | 版本={st.get('edition')} | 页数={st.get('pages')} | 文件={', '.join(st.get('files') or [])} | 授权状态={st.get('authorization')} | 适用确认={st.get('applicability')}",
                        meta={
                            "source_id": sid,
                            "standard": std_code,
                            "edition": st.get("edition"),
                            "approval_status": st.get("authorization") or "candidate_only",
                        },
                        authority=1.3,
                        compact_keys=[sid, std_code, stitle],
                    )

            # 5b. Historical Cases — exact schema: id, series, symptom, cause, action, lesson, verification_reference, source_evidence_ref
            hc_file = poc_dir / "knowledge" / "historical_cases.json"
            if hc_file.exists():
                hcdata = evo.load_json(hc_file, {}) or {}
                for hc in hcdata.get("cases", hcdata.get("historical_cases", [])) if isinstance(hcdata, dict) else []:
                    if not isinstance(hc, dict):
                        continue
                    cid = hc.get("id") or hc.get("case_id") or "HC"
                    symptom = str(hc.get("symptom") or "").replace("\n", " ").strip()
                    cause = str(hc.get("cause") or "").replace("\n", " ").strip()
                    action = str(hc.get("action") or "").replace("\n", " ").strip()
                    lesson = str(hc.get("lesson") or "").replace("\n", " ").strip()
                    vref = hc.get("verification_reference") or hc.get("ecn") or ""
                    htitle = f"企业失效案例 [{cid}] {hc.get('series') or ''} · {(lesson or symptom)[:60]}".strip()
                    body = " | ".join(x for x in [
                        f"系列={hc.get('series')}" if hc.get("series") else "",
                        f"现象={symptom}" if symptom else "",
                        f"根因={cause}" if cause else "",
                        f"措施={action}" if action else "",
                        f"教训={lesson}" if lesson else "",
                        f"验证/ECN={vref}" if vref else "",
                    ] if x)
                    add_doc(
                        doc_id=f"POCHC::{cid}",
                        source_type="historical_case",
                        title=htitle,
                        content=body,
                        meta={
                            "case_id": cid,
                            "series": hc.get("series"),
                            "verification_reference": vref,
                            "source_evidence_ref": hc.get("source_evidence_ref"),
                            "approval_status": "CONFIRMED_HISTORY",
                        },
                        authority=1.25,
                        compact_keys=[cid],
                    )

            # 5c. Full-Text Enterprise Rules (DRB / EMC / IP / TOX / PINCH) — explicitly tagged CANDIDATE_PENDING_REVIEW
            full_rules_dir = poc_dir / "全文规则" / "rules"
            if full_rules_dir.exists():
                for rf in sorted(full_rules_dir.glob("*.json")):
                    rdata = evo.load_json(rf, {}) or {}
                    rs_id = rdata.get("rule_set_id") or rf.stem
                    for r in rdata.get("rules", []):
                        rid = r.get("rule_id") or ""
                        name = r.get("name") or ""
                        stmt = (r.get("constraint") or {}).get("statement") or ""
                        scope = (r.get("target") or {}).get("scope") or ""
                        cls = (r.get("target") or {}).get("class_id") or ""
                        src = (r.get("source") or {}).get("source_id") or rs_id
                        src_ver = (r.get("source") or {}).get("source_version") or ""
                        if not rid or not (stmt or name):
                            continue
                        add_doc(
                            doc_id=f"FULLRULE::{rid}",
                            source_type="full_rules",
                            title=f"[{rid}] ({rs_id} · 待审候选) {(name or stmt)[:100]}",
                            content=f"审批状态=CANDIDATE_PENDING_REVIEW(不可自动判退) | 来源={src}({src_ver}) | 对象类={cls} | 适用范围={scope} | 条款原文={stmt}",
                            meta={
                                "rule_id": rid,
                                "rule_set": rs_id,
                                "source_id": src,
                                "source_version": src_ver,
                                "file": rf.name,
                                "approval_status": "CANDIDATE_PENDING_REVIEW",
                                "executable": False,
                            },
                            authority=1.05,
                            compact_keys=[rid],
                        )

        # Build clean, boilerplate-free, 1-hop KG-enriched semantic texts for optional local dense encoder
        dense_embs = None
        dense_enabled = False
        enc = dense_ret.get_dense_encoder(REPO) if dense_ret is not None else None
        if enc is not None and docs:
            try:
                embed_texts = self._build_clean_embed_texts(docs, kg)
                dense_embs = dense_ret.load_or_build_doc_embeddings(
                    [d["id"] for d in docs],
                    embed_texts,
                    DATA_DIR / "bge_doc_embeddings.npz",
                    enc,
                    max_length=224,
                )
                dense_enabled = dense_embs is not None and len(dense_embs) == len(docs)
            except Exception:
                dense_embs = None
                dense_enabled = False

        avg_dl = (sum(doc_lens) / len(doc_lens)) if doc_lens else 1.0
        return _IndexSnapshot(
            docs=tuple(docs),
            df=dict(df),
            doc_tfs=tuple(doc_tfs),
            doc_lens=tuple(doc_lens),
            doc_diameters=tuple(doc_diameters),
            doc_std_refs=tuple(doc_std_refs),
            doc_compact_keys=tuple(doc_compact_keys),
            avg_dl=avg_dl,
            source_stats=dict(source_stats),
            kg_cache=kg,
            kg_mtime=mtime,
            loaded_at=time.time(),
            poc_kb_mounted=poc_dir is not None,
            dense_embs=dense_embs,
            dense_enabled=dense_enabled,
        )

    @staticmethod
    def _build_clean_embed_texts(docs: list[dict[str, Any]], kg: dict[str, Any]) -> list[str]:
        """Construct clean semantic prose + 1-hop ontology graph neighborhood (stripping shared governance boilerplate)."""
        ent_map = {e["id"]: e for e in kg.get("entities", [])}
        rel_labels = {r["id"]: r.get("label_zh", r["id"]) for r in kg.get("tbox", {}).get("relations", [])}
        adj_clean: dict[str, list[str]] = defaultdict(list)
        for ed in kg.get("edges", []):
            s, p, o = ed["subject_id"], ed["predicate_id"], ed["object_id"]
            if p in ("hasUnit", "hasAnnotation", "hasSheet"):
                continue
            pl = rel_labels.get(p, p)
            sl = ent_map.get(s, {}).get("label", s)
            ol = ent_map.get(o, {}).get("label", o)
            note = str(ed.get("note") or "").strip()
            adj_clean[s].append(f"{pl}{ol}" + (f"（{note[:48]}）" if note else ""))
            adj_clean[o].append(f"{sl}{pl}" + (f"（{note[:48]}）" if note else ""))

        out: list[str] = []
        for d in docs:
            st = d["source_type"]
            meta = d.get("meta") or {}
            title_clean = re.sub(r"\[[^\]]+\]", "", d["title"])
            title_clean = re.sub(
                r"\([^)]*(?:CANDIDATE|PENDING|UNRELEASED|ReviewRule|PartOccurrence|Concept|待审|未发布|JC-FULL)[^)]*\)",
                "",
                title_clean,
                flags=re.I,
            )
            title_clean = re.sub(r"\s+", " ", title_clean).strip()

            if st == "kg_entity":
                eid = meta.get("entity_id")
                ent = ent_map.get(eid, {})
                attrs = ent.get("attributes") or {}
                keep = [
                    str(attrs[k])
                    for k in ("summary", "condition", "scope", "role", "note", "risk", "lesson", "symptom", "method", "level", "family", "nominal_dia")
                    if attrs.get(k)
                ]
                als = "、".join(ent.get("aliases") or [])
                gctx = "；".join(adj_clean.get(eid, [])[:5]) if eid else ""
                parts = [ent.get("label", title_clean)]
                if als:
                    parts.append(f"别名：{als}")
                if keep:
                    parts.append("；".join(keep))
                if gctx:
                    parts.append(f"关联：{gctx}")
                out.append("。".join(parts)[:320])
            elif st == "kg_rule":
                rid = meta.get("rule_id")
                ent = ent_map.get(rid, {})
                attrs = ent.get("attributes") or {}
                gctx = "；".join(adj_clean.get(rid, [])[:5]) if rid else ""
                parts = [title_clean, str(attrs.get("condition") or ""), str(attrs.get("scope") or "")]
                if gctx:
                    parts.append(f"关联：{gctx}")
                out.append("。".join(p for p in parts if p)[:320])
            elif st == "episodic_memory":
                res_txt = str(meta.get("resolution") or "").strip()
                kw_txt = "、".join(meta.get("keywords") or [])
                parts = [title_clean, res_txt]
                if kw_txt:
                    parts.append(f"关键词：{kw_txt}")
                out.append("。".join(p for p in parts if p)[:320])
            elif st == "full_rules":
                c = d["content"]
                scope_m = re.search(r"适用范围=([^|]+)", c)
                body_m = re.search(r"条款原文=(.+)", c)
                parts = []
                if scope_m:
                    parts.append(scope_m.group(1).strip())
                if body_m:
                    parts.append(body_m.group(1).strip())
                out.append(("。".join(parts) or title_clean)[:320])
            elif st == "kg_term":
                c = re.sub(r"\|\s*来源记录：.*", "", d["content"]).strip()
                out.append(f"{title_clean}。{c}"[:300])
            elif st == "standards":
                out.append(f"{title_clean}。{meta.get('standard', '')} {meta.get('edition', '')}"[:300])
            else:
                out.append(f"{title_clean}。{d['content'][:280]}")
        return out

    def search(self, query: str, top_k: int = 8, source_filter: str = "all") -> dict[str, Any]:
        snap = self.ensure_loaded()
        primary_tokens, expanded_tokens = expand_engineering_query(query)
        q_struct = parse_structured_query(query)
        q_compact = _norm_compact(query)
        # Attribute questions can mention a whole entity without being exact lookups.
        entity_subject = re.sub(r"的?(?:材料|材质|牌号|图号|规格|尺寸|型号)[?？]?$", "", q_compact)
        glass_fraction = re.search(r"gf\s*(\d+(?:\.\d+)?)(?![\d.])", query, re.I)
        n_docs = len(snap.docs)

        if (not primary_tokens and len(q_compact) < 2) or not snap.docs:
            return {
                "query": query,
                "source_filter": source_filter,
                "total_indexed": n_docs,
                "retrieval_mode": "hybrid_bm25_bge_dense_kg" if snap.dense_enabled else "bm25_only",
                "low_confidence": True,
                "abstention_reason": "查询词为空或不包含有效检索词元",
                "hits": [],
            }

        q_low = query.strip().lower()
        k1, b = 1.5, 0.75
        filter_map = {
            "kg": {"kg_entity", "kg_term", "kg_rule"},
            "full_rules": {"full_rules"},
            "standards": {"standards", "kg_rule"},
            "memory": {"episodic_memory", "historical_case"},
        }
        allowed = filter_map.get(source_filter)

        prim_unique = list(dict.fromkeys(primary_tokens))
        exp_unique = list(dict.fromkeys(expanded_tokens))
        std_refs = q_struct["std_refs"]
        std_years = q_struct["std_years"]
        q_diams = q_struct["diameters"]

        def token_idf(tok: str) -> float:
            df_t = snap.df.get(tok, 0)
            return math.log(1.0 + (n_docs - df_t + 0.5) / (df_t + 0.5))

        total_prim_idf = sum(token_idf(t) for t in prim_unique) or 1.0
        # Standard years (e.g. 2024/2017/2014/2009) are NEVER accepted as standard/part identifier codes!
        query_codes = {
            t for t in prim_unique
            if re.search(r"[a-z0-9]{3,}", t)
            and t not in ("iso", "gbt", "gb/t")
            and not _YEAR_TOKEN_RE.match(t)
            and t not in std_years
        }

        # Strict identifier/grade/series lookup guard:
        # Standalone ASCII codes like "HNBR", "V280", "PBT+GF3", "Q235B" MUST NEVER be rescued by dense cosine!
        zh_chars = re.findall(r"[\u4e00-\u9fff]", query)
        unknown_explicit_codes = {
            c for c in query_codes
            if snap.df.get(c, 0) == 0
            and not re.match(r"^(?:epdn|gb\d{3,6}|o-?ring|pre-?stretch|rohs)$", c)
            and re.search(r"^[a-z]{2,}\d*$|^[a-z]+\d+[a-z]*$|^v\d{2,}$", c)
        }
        is_strict_code_query = (len(zh_chars) <= 2 and bool(query_codes)) or (bool(unknown_explicit_codes) and len(zh_chars) <= 5)

        # Compute dense cosine vector ONCE for the query (pure NumPy ~25-35 ms, zero network)
        dense_sims = None
        dense_p90 = 0.0
        dense_active = False
        if snap.dense_enabled and snap.dense_embs is not None and dense_ret is not None and not is_strict_code_query:
            enc = dense_ret.get_dense_encoder(REPO)
            if enc is not None:
                try:
                    import numpy as _np
                    q_vec = enc.encode_single(query, is_query=True, max_length=128)
                    dense_sims = snap.dense_embs @ q_vec
                    dense_p90 = float(_np.percentile(dense_sims, 90))
                    dense_active = True
                except Exception:
                    dense_sims = None
                    dense_active = False

        # Candidate tuples: (idx, bm25_tot, bm25_prim, prim_cov, p_cnt, e_cnt, code_hit, exact_hit, subj_hit, d_match, d_cos, d_margin, doc)
        eligible: list[tuple[int, float, float, float, int, int, bool, bool, bool, bool, float, float, dict[str, Any]]] = []
        related_version_refs: list[dict[str, Any]] = []
        diameter_conflict_count = 0

        for idx, doc in enumerate(snap.docs):
            if allowed and doc["source_type"] not in allowed:
                continue

            if glass_fraction:
                fractions = re.findall(r"gf\s*(\d+(?:\.\d+)?)", doc["title"] + " " + doc["content"], re.I)
                if glass_fraction[1] not in fractions:
                    continue
            # 1) Structured Standard Citation Guard (system + whole-number main + part + edition year!)
            if std_refs:
                doc_blob = f"{doc['title']} {doc['content']}"
                d_srefs = snap.doc_std_refs[idx]
                any_exact_std = False
                any_same_main_diff_year = False
                for q_sys, q_main, q_part, q_year in std_refs:
                    main_re = rf"(?<![0-9]){re.escape(q_main)}(?![0-9])"
                    if not re.search(main_re, doc_blob):
                        continue
                    matching_refs = [r for r in d_srefs if r[1] == q_main]
                    if matching_refs:
                        refs = [r for r in matching_refs if r[0] == q_sys and (not q_part or r[2] == q_part)]
                        if any(not q_year or r[3] == q_year for r in refs):
                            any_exact_std = True
                        elif q_year and any(r[3] for r in refs):
                            any_same_main_diff_year = True
                if not any_exact_std:
                    if any_same_main_diff_year and len(related_version_refs) < 5:
                        related_version_refs.append({
                            "id": doc["id"],
                            "title": doc["title"],
                            "approval_status": doc["meta"].get("approval_status", "REFERENCE_ONLY"),
                            "note": "同主号但版本不一致（仅供参考，非所查版次）",
                        })
                    continue

            # 2) Strict Diameter Conflict Guard (unified Ø/⌀/φ/直径/mm; equal normalized nominal diameters)
            doc_has_diam_match = False
            if q_diams:
                d_diams = snap.doc_diameters[idx]
                if d_diams:
                    if any(qd == dd for qd in q_diams for dd in d_diams):
                        doc_has_diam_match = True
                    else:
                        diameter_conflict_count += 1
                        continue

            tf = snap.doc_tfs[idx]
            dl = snap.doc_lens[idx]
            prim_score = 0.0
            exp_score = 0.0
            matched_prim_idf = 0.0
            matched_prim_cnt = 0
            matched_exp_cnt = 0
            code_hit = False

            for t in prim_unique:
                f = tf.get(t, 0)
                if f <= 0:
                    continue
                matched_prim_cnt += 1
                idf = token_idf(t)
                matched_prim_idf += idf
                if t in query_codes:
                    code_hit = True
                prim_score += idf * (f * (k1 + 1.0)) / (f + k1 * (1.0 - b + b * dl / snap.avg_dl))

            for t in exp_unique:
                f = tf.get(t, 0)
                if f <= 0:
                    continue
                matched_exp_cnt += 1
                idf = token_idf(t)
                exp_score += 0.65 * idf * (f * (k1 + 1.0)) / (f + k1 * (1.0 - b + b * dl / snap.avg_dl))

            # Only a full canonical identifier may bypass the confidence gate.
            exact_entity_hit = len(q_compact) >= 2 and q_compact in snap.doc_compact_keys[idx]
            subject_hit = entity_subject != q_compact and entity_subject in snap.doc_compact_keys[idx]

            total_score = prim_score + exp_score
            if subject_hit:
                total_score += 16.0
                prim_score += 16.0
                matched_prim_cnt = max(1, matched_prim_cnt)
                matched_prim_idf = max(matched_prim_idf, total_prim_idf * 0.5)
            if exact_entity_hit:
                total_score = max(total_score, 18.0) + 12.0
                prim_score = max(prim_score, 16.0)
                matched_prim_cnt = max(matched_prim_cnt, 1)

            d_cos = float(dense_sims[idx]) if dense_active and dense_sims is not None else 0.0
            d_margin = (d_cos - dense_p90) if dense_active else 0.0

            if total_score <= 0 and not (dense_active and d_cos >= 0.50):
                continue

            if len(q_low) >= 2 and (q_low in doc["title"].lower() or q_low in doc["content"].lower()):
                total_score *= 1.45
                prim_score *= 1.35

            total_score *= doc.get("authority", 1.0)
            prim_score *= doc.get("authority", 1.0)
            prim_cov = min(1.0, matched_prim_idf / total_prim_idf) if not exact_entity_hit else max(0.5, min(1.0, matched_prim_idf / total_prim_idf))
            eligible.append((
                idx, total_score, prim_score, prim_cov, matched_prim_cnt, matched_exp_cnt,
                code_hit, exact_entity_hit, subject_hit, doc_has_diam_match, d_cos, d_margin, doc,
            ))

        if q_diams and not std_refs:
            eligible = [row for row in eligible if row[9]]

        # Hybrid RRF (Reciprocal Rank Fusion) combining BM25 + BGE-small-zh Dense + Authority
        bm25_ranked = sorted([r for r in eligible if r[1] > 0], key=lambda x: x[1], reverse=True)
        bm25_rank_map = {r[0]: rk for rk, r in enumerate(bm25_ranked, 1)}
        dense_ranked = sorted([r for r in eligible if dense_active and r[10] >= 0.48], key=lambda x: x[10], reverse=True)
        dense_rank_map = {r[0]: rk for rk, r in enumerate(dense_ranked, 1)}

        fused: list[tuple[float, tuple[Any, ...]]] = []
        rrf_k = 25.0
        for row in eligible:
            idx, bm25_tot, bm25_prim, p_cov, p_cnt, e_cnt, chit, ex_hit, subj_hit, d_match, d_cos, d_margin, doc = row
            auth = float(doc.get("authority", 1.0))
            if dense_active:
                rb = bm25_rank_map.get(idx)
                rd = dense_rank_map.get(idx)
                rrf = (1.0 / (rrf_k + rb) if rb is not None else 0.0) + (1.15 / (rrf_k + rd) if rd is not None else 0.0)
                # Blend RRF with cosine tie-breaker and authority; pin exact entity hits to top
                h_score = (rrf * 1000.0 + max(0.0, d_cos - 0.40) * 45.0) * (0.7 + 0.3 * auth)
                if ex_hit:
                    h_score += 200.0
                elif subj_hit:
                    h_score += 120.0
            else:
                h_score = bm25_tot
            fused.append((h_score, row))

        fused.sort(key=lambda x: x[0], reverse=True)
        top_k = max(1, min(int(top_k or 8), 20))

        # Dual-Signal Calibrated Confidence Gate (Lexical BM25 + Dense Semantic + Near-Domain Anti-Noise):
        def is_confident(row: tuple[Any, ...]) -> bool:
            _idx, tot_sc, p_sc, p_cov, p_cnt, e_cnt, chit, ex_hit, subj_hit, d_match, d_cos, d_margin, _doc = row
            exp_sc_only = tot_sc - p_sc
            if ex_hit or subj_hit:
                return True
            # 1) Explicit structured diameter match corroborated by >=2 lexical tokens (e.g. "斜齿轮" + "Ø27")
            if d_match and p_cnt >= 2 and p_sc >= 12.0:
                return True
            # 2) Strong lexical evidence
            if chit and p_sc >= 8.5:
                return True
            if p_cov >= 0.25 and p_sc >= 11.5:
                # Guard against space-tokenized near-domain accidental substring overlap (e.g. "镀锌钢" / "铜管 钎焊")
                # where moderate BM25 coverage occurs alongside clearly unrelated dense cosine (<0.50).
                if not dense_active or p_cov >= 0.45 or (d_cos >= 0.50 and d_margin >= 0.08):
                    return True
            # 3) Low/moderate-coverage multi-token BM25 hit (e.g. "建筑镀锌钢管焊接" matching only 镀锌/锌钢):
            #    When dense encoder is active, REQUIRE high coverage (>=0.45) or semantic corroboration!
            if p_cnt >= 2 and p_sc >= 18.0:
                if not dense_active:
                    return True
                if p_cov >= 0.45 or (d_cos >= 0.565 and d_margin >= 0.105):
                    return True
            # 4) Short term + synonym corroboration
            if len(prim_unique) <= 5 and p_cnt >= 1 and e_cnt >= 1 and p_cov >= 0.15 and tot_sc >= 11.0:
                if not dense_active or d_cos >= 0.50:
                    return True
            if p_cnt >= 1 and e_cnt >= 1 and p_sc >= 5.5 and tot_sc >= 22.0 and p_cov >= 0.05:
                if not dense_active or d_cos >= 0.52:
                    return True
            # 5) Hybrid BM25 + Dense dual-corroboration:
            #    Requires >=2 primary hits with >=10% coverage (blocks single-bigram or ultra-generic coincidences like ND01/ND08),
            #    OR >=2 linguistic synonym tokens corroborated by solid above-p90 dense similarity (colloquial engineering paraphrases).
            if dense_active and p_cnt >= 2 and p_sc >= 11.0 and p_cov >= 0.10 and d_cos >= 0.555 and d_margin >= 0.100:
                return True
            if dense_active and e_cnt >= 2 and exp_sc_only >= 9.5 and d_cos >= 0.515 and d_margin >= 0.035:
                return True
            # 6) Pure Dense Semantic Generalization Gate (colloquial paraphrases with 0 lexical overlap,
            #    calibrated strictly above Far-OOD ceiling (<=0.552) and Near-Domain ceiling (cos<=0.595, m90<=0.147))
            if dense_active and (
                (d_cos >= 0.590 and d_margin >= 0.150)
                or (d_cos >= 0.597 and d_margin >= 0.130)
                or (d_cos >= 0.630 and d_margin >= 0.105)
            ):
                return True
            return False

        unfiltered_top = fused[0] if fused else None
        confident_fused = [(hsc, row) for hsc, row in fused if is_confident(row)]
        # When top-1 clearly passes the pure semantic gate on a colloquial query, also keep tight semantic neighbors (within 0.05 cos)
        if confident_fused and dense_active and len(confident_fused) < top_k:
            top_cos = max(r[10] for _, r in confident_fused)
            seen_i = {r[0] for _, r in confident_fused}
            for hsc, row in fused:
                if row[0] in seen_i:
                    continue
                if row[10] >= max(0.565, top_cos - 0.05) and row[11] >= 0.105:
                    confident_fused.append((hsc, row))
                    seen_i.add(row[0])
                if len(confident_fused) >= top_k:
                    break
            confident_fused.sort(key=lambda x: x[0], reverse=True)

        low_confidence = len(confident_fused) == 0

        hits = []
        for hsc, row in confident_fused[:top_k]:
            _idx, tot_sc, p_sc, p_cov, p_cnt, _ecnt, _chit, ex_hit, _sh, _dm, d_cos, d_margin, d = row
            hits.append({
                "id": d["id"],
                "source_type": d["source_type"],
                "approval_status": d["meta"].get("approval_status", "CANDIDATE_PENDING_REVIEW"),
                "score": round(hsc, 3),
                "bm25_score": round(tot_sc, 3),
                "primary_score": round(p_sc, 3),
                "primary_coverage": round(p_cov, 3),
                "dense_cosine": round(d_cos, 4) if dense_active else None,
                "dense_margin_p90": round(d_margin, 4) if dense_active else None,
                "matched_primary_tokens": p_cnt,
                "exact_entity_hit": ex_hit,
                "title": d["title"],
                "content": d["content"],
                "meta": d["meta"],
            })

        abstention_reason = None
        if low_confidence:
            if related_version_refs and not eligible and not diameter_conflict_count:
                abstention_reason = "知识库未收录所查询的标准版次，以下 related_version_references 仅列示库内其他相关版本供参考，不可直接作为所查版次依据。"
            elif q_diams and diameter_conflict_count > 0:
                abstention_reason = f"查询指定名义直径 ({', '.join(f'Ø{d:g}mm' for d in q_diams)}) 与库内已有受控条款名义直径冲突，库中无适用于该名义直径的直接证据，已触发防错配拒答。"
            else:
                abstention_reason = "知识库中未检索到与当前问题核心工程概念/标准编号充分匹配的记录（词面与语义双重置信度均低于阈值，或存在标准号/尺寸冲突），已触发防幻觉拒答保护。"

        return {
            "query": query,
            "source_filter": source_filter,
            "total_indexed": n_docs,
            "corpus_breakdown": dict(snap.source_stats),
            "retrieval_mode": "hybrid_bm25_bge_dense_kg" if dense_active else "bm25_only",
            "low_confidence": low_confidence,
            "top_coverage": round(unfiltered_top[1][3], 3) if unfiltered_top else 0.0,
            "top_dense_cosine": round(unfiltered_top[1][10], 4) if (unfiltered_top and dense_active) else None,
            "unfiltered_top_score": round(unfiltered_top[0], 3) if unfiltered_top else 0.0,
            "abstention_reason": abstention_reason,
            "related_version_references": related_version_refs if low_confidence else [],
            "hits": hits,
        }


INDEX = HybridKnowledgeIndex()


# ---------------------------------------------------------------------------
# 2. Deterministic Engineering Calculators (ISO 286-1 + 1D Tolerance Stackup)
# ---------------------------------------------------------------------------
def _run_node_eval(js_snippet: str) -> dict[str, Any]:
    """Execute deterministic calculation using the authoritative docs/review-engine.js (single source of truth)."""
    node_bin = evo.find_node_bin()
    if not node_bin:
        raise RuntimeError("Node.js 未安装，无法执行精确 ISO 286 / 尺寸链计算")
    res = subprocess.run(
        [node_bin, "--input-type=module", "-e", js_snippet],
        cwd=str(REPO),
        capture_output=True,
        text=True,
        timeout=10,
    )
    if res.returncode != 0:
        raise RuntimeError((res.stderr or res.stdout or "Node calculation error").strip()[:300])
    return json.loads(res.stdout.strip())


def tool_lookup_iso286_tolerance(args: dict[str, Any]) -> dict[str, Any]:
    raw_nom = args.get("nominal_mm", args.get("nominal"))
    if raw_nom is None or str(raw_nom).strip() == "":
        raise ValueError("请提供基本尺寸 nominal_mm（单位 mm）")
    nominal = float(raw_nom)
    zone = str(args.get("tolerance_zone") or args.get("fit") or "").strip()
    shaft_zone = str(args.get("shaft_zone") or "").strip()
    hole_zone = str(args.get("hole_zone") or "").strip()

    # Accept combined fit notation like "H7/h6" or "h6/H7" in tolerance_zone / fit
    if "/" in zone and not (shaft_zone and hole_zone):
        parts = [p.strip() for p in zone.split("/") if p.strip()]
        if len(parts) == 2:
            a, b = parts
            if a[0].isupper() and b[0].islower():
                hole_zone, shaft_zone = hole_zone or a, shaft_zone or b
                zone = ""
            elif a[0].islower() and b[0].isupper():
                hole_zone, shaft_zone = hole_zone or b, shaft_zone or a
                zone = ""

    # Normalize swapped case when both hole_zone and shaft_zone are supplied
    if hole_zone and shaft_zone and hole_zone[0].islower() and shaft_zone[0].isupper():
        hole_zone, shaft_zone = shaft_zone, hole_zone

    # If caller supplied only hole_zone or only shaft_zone, treat it as a single_zone query
    # instead of silently returning an empty result object.
    if not zone:
        if hole_zone and not shaft_zone:
            zone, hole_zone = hole_zone, ""
        elif shaft_zone and not hole_zone:
            zone, shaft_zone = shaft_zone, ""

    if not zone and not (shaft_zone and hole_zone):
        raise ValueError("请至少提供 tolerance_zone（单个公差带如 'H7' 或配合如 'H7/h6'），或提供 hole_zone / shaft_zone")

    payload = json.dumps({"nominal": nominal, "zone": zone, "shaft_zone": shaft_zone, "hole_zone": hole_zone})
    js = f"""
import {{ lookupISOTolerance }} from './docs/review-engine.js';
const p = {payload};
const out = {{ nominal_mm: p.nominal, standard: 'ISO 286-1 / GB/T 1800.1-1800.2' }};
if (p.zone) {{
  const r = lookupISOTolerance(p.nominal, p.zone);
  if (!r || !r.supported) throw new Error('无法解析公差带: ' + p.zone + ' @ ' + p.nominal + 'mm');
  out.single_zone = {{
    zone: p.zone,
    kind: r.isHole ? 'hole' : 'shaft',
    upper_dev_mm: r.upperDevMm,
    lower_dev_mm: r.lowerDevMm,
    min_limit_mm: r.minLimitMm,
    max_limit_mm: r.maxLimitMm,
    tolerance_width_mm: r.bandwidthMm,
    source: r.lookupSource
  }};
}}
if (p.shaft_zone && p.hole_zone) {{
  const s = lookupISOTolerance(p.nominal, p.shaft_zone);
  const h = lookupISOTolerance(p.nominal, p.hole_zone);
  if (!s || !s.supported) throw new Error('无法解析轴公差带: ' + p.shaft_zone);
  if (!h || !h.supported) throw new Error('无法解析孔公差带: ' + p.hole_zone);
  const minClearance = +(h.lowerDevMm - s.upperDevMm).toFixed(4);
  const maxClearance = +(h.upperDevMm - s.lowerDevMm).toFixed(4);
  const fitType = minClearance >= 0 ? '间隙配合 (Clearance Fit)' : (maxClearance <= 0 ? '过盈配合 (Interference Fit)' : '过渡配合 (Transition Fit)');
  out.fit_analysis = {{
    fit_designation: `⌀${{p.nominal}} ${{p.hole_zone}}/${{p.shaft_zone}}`,
    hole: {{ zone: p.hole_zone, upper_mm: h.upperDevMm, lower_mm: h.lowerDevMm, min_mm: h.minLimitMm, max_mm: h.maxLimitMm }},
    shaft: {{ zone: p.shaft_zone, upper_mm: s.upperDevMm, lower_mm: s.lowerDevMm, min_mm: s.minLimitMm, max_mm: s.maxLimitMm }},
    min_clearance_mm: minClearance,
    max_clearance_mm: maxClearance,
    fit_type: fitType
  }};
}}
console.log(JSON.stringify(out));
"""
    return _run_node_eval(js)


def tool_calc_tolerance_stackup(args: dict[str, Any]) -> dict[str, Any]:
    links = args.get("links") or []
    if not isinstance(links, list) or len(links) < 2:
        raise ValueError("links 至少需要包含 2 个组成环，每环含 label, sign (+1/-1), nominalMm, upperDevMm, lowerDevMm")
    target_min = args.get("target_min_mm")
    target_max = args.get("target_max_mm")
    sigma = float(args.get("sigma", 3.0))
    payload = json.dumps({"links": links, "targetMin": target_min, "targetMax": target_max, "sigma": sigma})
    js = f"""
import {{ evaluateToleranceStackup }} from './docs/review-engine.js';
const p = {payload};
const res = evaluateToleranceStackup(p.links, {{
  minAllowedMm: p.targetMin == null ? 0.0 : +p.targetMin,
  maxAllowedMm: p.targetMax == null ? 0.5 : +p.targetMax,
  kSigma: p.sigma
}});
console.log(JSON.stringify(res));
"""
    return _run_node_eval(js)


# ---------------------------------------------------------------------------
# 3. Knowledge Graph Multi-Hop Traversal & Memory Tools
# ---------------------------------------------------------------------------
def tool_query_kg_neighbors(args: dict[str, Any]) -> dict[str, Any]:
    snap = INDEX.ensure_loaded()
    kg = snap.kg_cache
    query = str(args.get("entity_or_keyword") or "").strip()
    hops = max(1, min(int(args.get("hops") or 1), 2))
    if not query:
        raise ValueError("缺少 entity_or_keyword 参数")

    entities = kg.get("entities", [])
    edges = kg.get("edges", [])
    ent_by_id = {e["id"]: e for e in entities}

    q_low = query.lower()
    seeds = []
    for e in entities:
        hay = " ".join([e.get("id", ""), e.get("label", ""), *(e.get("aliases") or [])]).lower()
        if e.get("id", "").lower() == q_low:
            seeds.insert(0, e["id"])
        elif q_low in hay:
            seeds.append(e["id"])
    seeds = seeds[:5]
    if not seeds:
        return {"query": query, "matched_seeds": [], "message": "在 265 个本体实体中未找到直接匹配节点，建议改用 search_knowledge_base 检索"}

    visited = set(seeds)
    frontier = set(seeds)
    collected_edges = []
    seen_edges = set()

    for _ in range(hops):
        next_frontier = set()
        for ed in edges:
            s, p, o = ed.get("subject_id"), ed.get("predicate_id"), ed.get("object_id")
            if s in frontier or o in frontier:
                sig = (s, p, o)
                if sig not in seen_edges:
                    seen_edges.add(sig)
                    collected_edges.append({
                        "subject": f"{s} ({ent_by_id.get(s, {}).get('label', s)})",
                        "predicate": p,
                        "object": f"{o} ({ent_by_id.get(o, {}).get('label', o)})",
                        "status": ed.get("validation_status", "CONFIRMED"),
                        "note": ed.get("note", ""),
                    })
                if s in frontier and o not in visited:
                    next_frontier.add(o)
                if o in frontier and s not in visited:
                    next_frontier.add(s)
        visited |= next_frontier
        frontier = next_frontier
        if len(collected_edges) >= 45:
            break

    seed_details = []
    for sid in seeds:
        e = ent_by_id[sid]
        seed_details.append({
            "id": e["id"],
            "label": e.get("label"),
            "class_id": e.get("class_id"),
            "reuse_level": e.get("reuse_level"),
            "iof_uri": e.get("iof_uri"),
            "bfo_uri": e.get("bfo_uri"),
            "qudt_quantity": e.get("qudt_quantity"),
            "aliases": e.get("aliases", []),
            "attributes": e.get("attributes", {}),
        })

    return {
        "query": query,
        "hops": hops,
        "matched_seeds": seed_details,
        "neighbor_edge_count": len(collected_edges),
        "edges": collected_edges[:40],
    }


def tool_search_episodic_memory(args: dict[str, Any]) -> dict[str, Any]:
    keyword = str(args.get("keyword") or "").strip().lower()
    part_family = str(args.get("part_family") or "").strip().lower()
    include_expired = bool(args.get("include_expired", False))

    st = evo.get_memory_status()
    cases = st.get("episodic_cases", [])
    matched = []
    for c in cases:
        if not include_expired and c.get("status", "ACTIVE") != "ACTIVE":
            continue
        if part_family and part_family not in str(c.get("part_family", "")).lower():
            continue
        if keyword:
            blob = json.dumps(c, ensure_ascii=False).lower()
            if keyword not in blob:
                continue
        matched.append(c)

    aliases = st.get("semantic_aliases", {})
    matched_aliases = []
    if keyword:
        for grp in ("material_aliases", "qudt_unit_aliases", "title_field_aliases"):
            for item in aliases.get(grp, []):
                if keyword in json.dumps(item, ensure_ascii=False).lower():
                    matched_aliases.append({"group": grp, **item})

    return {
        "counts": st.get("counts"),
        "matched_cases": matched[:10],
        "matched_aliases": matched_aliases[:10],
    }


def tool_get_ontology_evolution_status(_args: dict[str, Any]) -> dict[str, Any]:
    st = evo.get_memory_status()
    return {
        "ontology_meta": st.get("ontology_meta"),
        "counts": st.get("counts"),
        "proposals": [
            {
                "proposal_id": p.get("proposal_id"),
                "title": p.get("title"),
                "status": p.get("status"),
                "target_level": p.get("target_level"),
                "target_module": p.get("target_module"),
                "sandbox_passed": (p.get("sandbox_report") or {}).get("passed"),
            }
            for p in st.get("proposals", [])
        ],
        "recent_changelog": st.get("changelog", [])[:5],
    }


def tool_propose_ontology_gap(args: dict[str, Any]) -> dict[str, Any]:
    event_type = str(args.get("event_type") or "unmapped_material").strip()
    if event_type not in ("unmapped_material", "material_alias_candidate", "unmapped_unit"):
        raise ValueError("受控红线：对话中仅允许提交 unmapped_material / material_alias_candidate / unmapped_unit 至候选池，不可直接修改本体")
    drawing_name = str(args.get("drawing_name") or "AI对话上报").strip()
    note = str(args.get("note") or "").strip()
    payload: dict[str, Any] = {"note": note}
    if event_type == "unmapped_material":
        raw_mat = str(args.get("raw_material") or "").strip()
        if not raw_mat:
            raise ValueError("缺少 raw_material")
        payload.update({"raw_material": raw_mat, "suggested_family": args.get("suggested_family") or "工程材料", "suggested_level": args.get("suggested_level") or "L3"})
    elif event_type == "material_alias_candidate":
        raw_mat = str(args.get("raw_material") or "").strip()
        cid = str(args.get("canonical_id") or "").strip()
        if not raw_mat or not cid:
            raise ValueError("缺少 raw_material 或 canonical_id")
        payload.update({"raw_material": raw_mat, "canonical_id": cid, "suggested_level": "L3"})
    elif event_type == "unmapped_unit":
        raw_u = str(args.get("raw_unit") or "").strip()
        qudt = str(args.get("target_qudt_curie") or "unit:MilliM").strip()
        if not raw_u:
            raise ValueError("缺少 raw_unit")
        payload.update({"raw_unit": raw_u, "target_qudt_curie": qudt})

    res = evo.record_feedback_event({
        "drawing_name": drawing_name,
        "part_family": args.get("part_family") or "general_machined",
        "event_type": event_type,
        "evidence_ref": f"{drawing_name}#mcp-chat",
        "payload": payload,
    })
    return {
        "governance_notice": "已写入本地程序记忆候选池 (feedback_events.jsonl)，未直接改动受控本体；需后续聚类生成 OCP 并通过三道沙箱门禁及专家审批后方可生效。",
        **res,
    }


# ---------------------------------------------------------------------------
# 4. MCP Tool & Resource Registry
# ---------------------------------------------------------------------------
MCP_TOOLS: list[dict[str, Any]] = [
    {
        "name": "search_knowledge_base",
        "description": "在全量工业知识库中执行 BM25 + BGE 语义向量 + KG 图谱混合 RAG 检索（覆盖 265 个 V2.1 IOF/QUDT 本体实体与已确认标准条款、70 个标准术语、企业 DRB/EMC/IP/TOX/PINCH 全文规则库、国标注册表与历史失效判例）。当用户询问当前图纸之外的零件、标准条款、DRB 要求、材料规范或历史案例时优先调用，默认使用 source_filter='all' 检索全库以免遗漏已确认权威条款。",
        "inputSchema": {
            "type": "object",
            "properties": {
                "query": {"type": "string", "description": "检索关键词或工程问题，如 'V28 斜齿轮 蜗杆'、'GB/T 30512 禁用物质'、'电动车窗防夹最大允许力'、'EPDM 溶胀'"},
                "top_k": {"type": "integer", "description": "返回结果数（1-15，默认 6）", "default": 6},
                "source_filter": {
                    "type": "string",
                    "enum": ["all", "kg", "full_rules", "standards", "memory"],
                    "description": "限定知识库范围（推荐默认保持 all 全库，可同时命中已确认权威条款与全文细则）：all=全库（默认首选），kg=本体实体/已确认条款/术语/核心规则，full_rules=DRB/EMC/IP/TOX/PINCH全文原文切块（多为待审候选），standards=标准注册表，memory=历史判例",
                    "default": "all",
                },
            },
            "required": ["query"],
        },
        "annotations": {"readOnlyHint": True, "idempotentHint": True},
    },
    {
        "name": "query_kg_neighbors",
        "description": "在 V2.1 L1–L4 工业本体知识图谱中按实体 ID 或名称执行 1~2 跳多跳邻居遍历，返回该实体的 IOF/BFO 对齐、QUDT 物理量与上下游 BOM/配合(matesWith)/失效/标准关系边。",
        "inputSchema": {
            "type": "object",
            "properties": {
                "entity_or_keyword": {"type": "string", "description": "实体 ID（如 JC-MAT-NBR、JC-CASE-001）或中文名称（如 '斜齿轮'、'大壳'、'O形圈'）"},
                "hops": {"type": "integer", "description": "遍历跳数（1 或 2，默认 1）", "default": 1},
            },
            "required": ["entity_or_keyword"],
        },
        "annotations": {"readOnlyHint": True, "idempotentHint": True},
    },
    {
        "name": "lookup_iso286_tolerance",
        "description": "确定性 ISO 286-1 / GB/T 1800.1-1800.2 公差带查表与轴—孔配合间隙/过盈精确计算器（0~500mm，IT01~IT18，全偏差代号）。计算轴孔配合（如 ⌀12 H7/h6）时，请单次调用同时传入 nominal_mm + hole_zone='H7' + shaft_zone='h6'（或直接传 tolerance_zone='H7/h6'），一次返回孔轴极限偏差、极限尺寸与最大/最小间隙/过盈，无需拆分多次调用。严禁心算。",
        "inputSchema": {
            "type": "object",
            "properties": {
                "nominal_mm": {"type": "number", "description": "基本尺寸（mm），例如 12、20、40"},
                "tolerance_zone": {"type": "string", "description": "单个公差带（如 'H7'、'h6'）或直接传轴孔配合代号（如 'H7/h6'）"},
                "shaft_zone": {"type": "string", "description": "轴孔配合计算时的轴公差带（小写），如 'h6'、'g6'、'k6'"},
                "hole_zone": {"type": "string", "description": "轴孔配合计算时的孔公差带（大写），如 'H7'、'JS7'"},
            },
            "required": ["nominal_mm"],
        },
        "annotations": {"readOnlyHint": True, "idempotentHint": True},
    },
    {
        "name": "calc_tolerance_stackup",
        "description": "确定性 1D 装配尺寸链公差叠加计算器（微米级整数运算），同时输出极值法 (Worst-Case)、统计法 (RSS 3σ) 封闭环上下限及各组成环方差贡献占比排名。",
        "inputSchema": {
            "type": "object",
            "properties": {
                "links": {
                    "type": "array",
                    "description": "尺寸链组成环列表（至少 2 个）",
                    "items": {
                        "type": "object",
                        "properties": {
                            "label": {"type": "string", "description": "组成环名称"},
                            "sign": {"type": "integer", "enum": [1, -1], "description": "1 表示增环，-1 表示减环"},
                            "nominalMm": {"type": "number", "description": "基本尺寸 mm"},
                            "upperDevMm": {"type": "number", "description": "上偏差 mm"},
                            "lowerDevMm": {"type": "number", "description": "下偏差 mm"},
                        },
                        "required": ["label", "sign", "nominalMm", "upperDevMm", "lowerDevMm"],
                    },
                },
                "target_min_mm": {"type": "number", "description": "封闭环允许下限 mm（可选）"},
                "target_max_mm": {"type": "number", "description": "封闭环允许上限 mm（可选）"},
                "sigma": {"type": "number", "description": "RSS 置信系数，默认 3", "default": 3},
            },
            "required": ["links"],
        },
        "annotations": {"readOnlyHint": True, "idempotentHint": True},
    },
    {
        "name": "search_episodic_memory",
        "description": "检索本地四层记忆库中的情景记忆历史判例、已确认语义别名库（材料/单位/标题栏）以及当前反馈冲突与衰减统计。",
        "inputSchema": {
            "type": "object",
            "properties": {
                "keyword": {"type": "string", "description": "检索关键词（可选），如 '轴承'、'EPDM'、'拔模'、'PBT'"},
                "part_family": {"type": "string", "description": "零件语义族过滤（可选），如 'motor_shaft'、'plastic_housing'、'elastomer_seal'、'housing_cover'"},
                "include_expired": {"type": "boolean", "description": "是否包含已过期归档案例，默认 false", "default": False},
            },
        },
        "annotations": {"readOnlyHint": True, "idempotentHint": True},
    },
    {
        "name": "get_ontology_evolution_status",
        "description": "查询当前 L1–L4 工程本体版本号、规模统计、待审批 OCP 本体变更提案队列、沙箱三道门禁状态与演进变更审计记录。",
        "inputSchema": {"type": "object", "properties": {}},
        "annotations": {"readOnlyHint": True, "idempotentHint": True},
    },
    {
        "name": "propose_ontology_gap",
        "description": "受控写入工具：当发现图纸或用户提及的新材料牌号、材料别名或非标 QUDT 单位尚未被本体收录时，将其提交到程序记忆候选池（不会直接改本体，须经沙箱三门禁与专家审批）。",
        "inputSchema": {
            "type": "object",
            "properties": {
                "event_type": {"type": "string", "enum": ["unmapped_material", "material_alias_candidate", "unmapped_unit"]},
                "drawing_name": {"type": "string", "description": "来源图纸或场景名称"},
                "raw_material": {"type": "string", "description": "未收录材料或别名原文"},
                "canonical_id": {"type": "string", "description": "material_alias_candidate 时必填的标准实体 ID"},
                "suggested_family": {"type": "string", "description": "建议材料大类，如 铝合金 / 工程塑料"},
                "raw_unit": {"type": "string", "description": "unmapped_unit 时的非标单位原文"},
                "target_qudt_curie": {"type": "string", "description": "目标 QUDT 单位 CURIE，如 unit:MilliM"},
                "note": {"type": "string", "description": "补充说明"},
            },
            "required": ["event_type"],
        },
        "annotations": {"readOnlyHint": False, "idempotentHint": True},
    },
]

TOOL_HANDLERS = {
    "search_knowledge_base": lambda a: INDEX.search(
        query=str(a.get("query") or ""),
        top_k=int(a.get("top_k") or 6),
        source_filter=str(a.get("source_filter") or "all"),
    ),
    "query_kg_neighbors": tool_query_kg_neighbors,
    "lookup_iso286_tolerance": tool_lookup_iso286_tolerance,
    "calc_tolerance_stackup": tool_calc_tolerance_stackup,
    "search_episodic_memory": tool_search_episodic_memory,
    "get_ontology_evolution_status": tool_get_ontology_evolution_status,
    "propose_ontology_gap": tool_propose_ontology_gap,
}

MCP_RESOURCES = [
    {"uri": "ontology://v2/summary", "name": "V2.1 L1-L4 本体摘要与语料统计", "mimeType": "application/json"},
    {"uri": "ontology://v2/turtle", "name": "工业本体 OWL 2 / RDF Turtle 原文", "mimeType": "text/turtle"},
    {"uri": "memory://episodic/active", "name": "活跃情景记忆历史判例库", "mimeType": "application/json"},
]


def list_tools_with_meta() -> dict[str, Any]:
    snap = INDEX.ensure_loaded()
    return {
        "protocolVersion": MCP_PROTOCOL_VERSION,
        "serverInfo": SERVER_INFO,
        "tools": MCP_TOOLS,
        "corpus": {
            "total_indexed": len(snap.docs),
            "breakdown": dict(snap.source_stats),
            "poc_kb_mounted": snap.poc_kb_mounted,
        },
    }


def invoke_tool(name: str, arguments: dict[str, Any] | None = None) -> dict[str, Any]:
    trace_id = f"mcp-{uuid.uuid4().hex[:8]}"
    t0 = time.perf_counter()
    if name not in TOOL_HANDLERS:
        return {
            "ok": False,
            "trace_id": trace_id,
            "error_type": "permanent",
            "error": f"Unknown MCP tool: {name}",
            "elapsed_ms": round((time.perf_counter() - t0) * 1000, 1),
        }
    try:
        data = TOOL_HANDLERS[name](arguments or {})
        elapsed = round((time.perf_counter() - t0) * 1000, 1)
        return {
            "ok": True,
            "trace_id": trace_id,
            "tool": name,
            "elapsed_ms": elapsed,
            "result": data,
            "text": json.dumps(data, ensure_ascii=False),
        }
    except (ValueError, KeyError, TypeError) as exc:
        return {
            "ok": False,
            "trace_id": trace_id,
            "tool": name,
            "error_type": "permanent",
            "error": str(exc),
            "elapsed_ms": round((time.perf_counter() - t0) * 1000, 1),
        }
    except Exception as exc:
        return {
            "ok": False,
            "trace_id": trace_id,
            "tool": name,
            "error_type": "transient",
            "error": str(exc),
            "elapsed_ms": round((time.perf_counter() - t0) * 1000, 1),
        }


def read_resource(uri: str) -> dict[str, Any]:
    if uri == "ontology://v2/summary":
        return {"uri": uri, "mimeType": "application/json", "text": json.dumps(list_tools_with_meta()["corpus"], ensure_ascii=False, indent=2)}
    if uri == "ontology://v2/turtle":
        ttl = DATA_DIR / "industrial_ontology_v2.ttl"
        return {"uri": uri, "mimeType": "text/turtle", "text": ttl.read_text(encoding="utf-8") if ttl.exists() else ""}
    if uri == "memory://episodic/active":
        ep = evo.load_json(MEMORY_DIR / "episodic_cases.json", {"cases": []})
        return {"uri": uri, "mimeType": "application/json", "text": json.dumps(ep, ensure_ascii=False, indent=2)}
    raise ValueError(f"Unknown MCP resource URI: {uri}")


# ---------------------------------------------------------------------------
# 5. Standard MCP JSON-RPC 2.0 Dispatcher (HTTP /mcp & stdio)
# ---------------------------------------------------------------------------
def handle_jsonrpc(req: dict[str, Any]) -> dict[str, Any] | None:
    req_id = req.get("id")
    method = req.get("method", "")
    params = req.get("params") or {}

    if method == "notifications/initialized":
        return None

    def ok(result: Any) -> dict[str, Any]:
        return {"jsonrpc": "2.0", "id": req_id, "result": result}

    def err(code: int, message: str) -> dict[str, Any]:
        return {"jsonrpc": "2.0", "id": req_id, "error": {"code": code, "message": message}}

    if method == "initialize":
        return ok({
            "protocolVersion": MCP_PROTOCOL_VERSION,
            "capabilities": {"tools": {"listChanged": False}, "resources": {"listChanged": False}},
            "serverInfo": SERVER_INFO,
        })
    if method == "ping":
        return ok({})
    if method == "tools/list":
        return ok({"tools": MCP_TOOLS})
    if method == "tools/call":
        name = params.get("name", "")
        arguments = params.get("arguments") or {}
        res = invoke_tool(name, arguments)
        if not res["ok"]:
            return ok({
                "isError": True,
                "content": [{"type": "text", "text": json.dumps({"error": res["error"], "error_type": res.get("error_type")}, ensure_ascii=False)}],
                "_meta": {"trace_id": res["trace_id"], "elapsed_ms": res["elapsed_ms"]},
            })
        return ok({
            "isError": False,
            "content": [{"type": "text", "text": res["text"]}],
            "_meta": {"trace_id": res["trace_id"], "elapsed_ms": res["elapsed_ms"]},
        })
    if method == "resources/list":
        return ok({"resources": MCP_RESOURCES})
    if method == "resources/read":
        try:
            r = read_resource(params.get("uri", ""))
            return ok({"contents": [r]})
        except Exception as exc:
            return err(-32602, str(exc))
    return err(-32601, f"Method not found: {method}")


def run_stdio_server():
    """Run standard MCP JSON-RPC 2.0 over stdin/stdout (newline-delimited JSON)."""
    INDEX.ensure_loaded()
    for raw_line in sys.stdin:
        line = raw_line.strip()
        if not line:
            continue
        try:
            req = json.loads(line)
            resp = handle_jsonrpc(req)
            if resp is not None:
                sys.stdout.write(json.dumps(resp, ensure_ascii=False) + "\n")
                sys.stdout.flush()
        except Exception as exc:
            sys.stdout.write(json.dumps({"jsonrpc": "2.0", "id": None, "error": {"code": -32700, "message": str(exc)}}) + "\n")
            sys.stdout.flush()


def main():
    parser = argparse.ArgumentParser(description="图析本地 MCP Server 与混合知识库 RAG 引擎")
    parser.add_argument("--stdio", action="store_true", help="启动标准 MCP stdio 协议服务")
    parser.add_argument("--list-tools", action="store_true", help="列出全部 MCP 工具与知识库索引统计")
    parser.add_argument("--call", type=str, help="命令行直接调用某个 MCP 工具名")
    parser.add_argument("--args", type=str, default="{}", help="JSON 格式工具入参")
    args = parser.parse_args()

    if args.stdio:
        run_stdio_server()
        return
    if args.list_tools:
        meta = list_tools_with_meta()
        print(f"MCP Server: {meta['serverInfo']['name']} v{meta['serverInfo']['version']} | 索引总条目: {meta['corpus']['total_indexed']} | PoC知识库挂载: {meta['corpus']['poc_kb_mounted']}")
        print(f"语料构成: {json.dumps(meta['corpus']['breakdown'], ensure_ascii=False)}")
        for t in meta["tools"]:
            print(f"  - {t['name']}: {t['description'][:90]}...")
        return
    if args.call:
        out = invoke_tool(args.call, json.loads(args.args))
        print(json.dumps(out, ensure_ascii=False, indent=2))
        sys.exit(0 if out.get("ok") else 1)
    parser.print_help()


if __name__ == "__main__":
    main()
