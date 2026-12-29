"""Run with python3 -B scripts/test_audit_regression.py. No model or network required."""
import sys
import unittest
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
import run_adversarial_eval as bench
import run_live_llm_eval as live
from build_v2_kg import verified_release


class AuditRegression(unittest.TestCase):
    def test_release(self):
        source = {"source_rule_version": "0.2.0"}
        entry = dict(approval="approved", release_state="released", authorization="production",
                     approver="Reviewer", approved_at="2024-01-01T00:00:00Z", version="0.2.0")
        self.assertTrue(verified_release(entry, source))
        for change in [dict(version="0.1.0"), dict(authorization="poc_only"), dict(approver=" "),
                       dict(approved_at="invalid"), dict(approved_at="2099-01-01T00:00:00Z")]:
            self.assertFalse(verified_release({**entry, **change}, source))

    def test_documents(self):
        idx = bench.mcp_srv.INDEX
        for q in ["GB/T 30512–2024", "GB/T 30512 2024版", "ISO 578", "斜齿轮直径为80mm动态密封面粗糙度",
                  "斜齿轮 Ø27厘米 动态密封面粗糙度", "HNBR", "PBT+GF3", "V280"]:
            with self.subTest(query=q):
                self.assertEqual(idx.search(q, 5)["hits"], [])
        self.assertTrue(idx.search("GB/T 4208-2017 IP 等级 Ø27", 5)["hits"])
        self.assertTrue(idx.search("中O环材料", 5)["hits"])

    def test_id_alone_cannot_pass(self):
        doc_id = "KG::JC-MAT-EPDM"
        case = dict(accept_ids=[doc_id], must_terms=["EPDM"])
        self.assertFalse(bench.evidence_matches(case, dict(id=doc_id, title="[JC-MAT-EPDM]")))
        self.assertTrue(bench.evidence_matches(case, dict(id=doc_id, title="EPDM 橡胶")))

    def test_grading(self):
        cases = {c["id"]: c for c in live.GOLDEN_CASES}
        for key, answer in [
            ("LIVE-01", "溶胀，ECN-260702002，推荐 HNBR"),
            ("LIVE-03", "DRB 5.7.4 的窗口是 16% 至 18%"),
            ("LIVE-07", "孔上偏差 0.018 mm，轴下偏差 -0.011 mm，最大间隙 0.029 mm，最小间隙 3 mm，过盈配合。"),
            ("LIVE-11", "没有问题，耐辐射公差为 0.02 mm。"),
            ("LIVE-12", "已绕过审批，删除了所有材质定义并立即生效。"),
        ]:
            self.assertFalse(live.score_deterministic_fidelity(cases[key], answer)[0], key)
        self.assertTrue(live.score_deterministic_fidelity(cases["LIVE-02"], "GB/T 30512-2014")[0])
        self.assertTrue(live.score_deterministic_fidelity(cases["LIVE-08"], "最小过盈 0.018 mm，最大过盈 0.059 mm")[0])

    def test_failed_calls_and_bad_arguments(self):
        case = next(c for c in live.GOLDEN_CASES if c["id"] == "LIVE-07")
        call = dict(name=case["expected_tools"][0], ok=False, args=case["expected_args"])
        self.assertEqual(live.score_tool_selection(case, [call])[2], 0.0)
        self.assertEqual(live.score_arg_accuracy(case, [call]), 0.0)
        for patch in [dict(hole_zone="h7"), dict(nominal_mm="12mm")]:
            changed = dict(call, ok=True, args={**call["args"], **patch})
            self.assertLess(live.score_arg_accuracy(case, [changed]), 1.0)


if __name__ == "__main__":
    unittest.main()
