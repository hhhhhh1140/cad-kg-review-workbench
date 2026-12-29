#!/usr/bin/env python3
"""One-click local launcher for the integrated CAD Parsing + V2.1 IOF/QUDT KG + Memory & Self-Iteration Workbench."""
from __future__ import annotations

import argparse
import http.server
import json
import socketserver
import sys
import webbrowser
from pathlib import Path
from urllib.parse import urlparse

REPO_ROOT = Path(__file__).resolve().parent
WORKBENCH_DOCS = REPO_ROOT / "docs"
DEMO_CONFIG_PATH = REPO_ROOT / "kg" / "demo_config.json"
sys.path.insert(0, str(REPO_ROOT / "kg"))

import evolve_ontology as evo  # noqa: E402
import mcp_server as mcp_srv  # noqa: E402


def load_demo_config() -> dict:
    if DEMO_CONFIG_PATH.exists():
        return json.loads(DEMO_CONFIG_PATH.read_text(encoding="utf-8"))
    return {"active_preset": "client_showcase"}


def save_demo_config(cfg: dict) -> dict:
    merged = load_demo_config()
    merged.update(cfg or {})
    merged["updated_at"] = evo.now_iso()
    DEMO_CONFIG_PATH.parent.mkdir(parents=True, exist_ok=True)
    DEMO_CONFIG_PATH.write_text(json.dumps(merged, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    return merged


class WorkbenchHandler(http.server.SimpleHTTPRequestHandler):
    def __init__(self, *args, **kwargs):
        super().__init__(*args, directory=str(WORKBENCH_DOCS), **kwargs)

    def _send_json(self, obj: dict, status: int = 200):
        body = json.dumps(obj, ensure_ascii=False).encode("utf-8")
        self.send_response(status)
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.send_header("Content-Length", str(len(body)))
        self.send_header("Cache-Control", "no-store")
        self.end_headers()
        self.wfile.write(body)

    def _read_json_body(self) -> dict:
        length = int(self.headers.get("Content-Length", "0") or "0")
        if length <= 0:
            return {}
        raw = self.rfile.read(min(length, 5 * 1024 * 1024))
        return json.loads(raw.decode("utf-8"))

    def do_GET(self):
        parsed = urlparse(self.path)
        if parsed.path == "/api/memory/status":
            try:
                self._send_json({"ok": True, "mode": "local_server", **evo.get_memory_status()})
            except Exception as exc:
                self._send_json({"ok": False, "error": str(exc)}, status=500)
            return
        if parsed.path == "/api/demo/config":
            try:
                self._send_json({"ok": True, "mode": "local_server", "config": load_demo_config()})
            except Exception as exc:
                self._send_json({"ok": False, "error": str(exc)}, status=500)
            return
        if parsed.path == "/api/mcp/tools":
            try:
                self._send_json({"ok": True, "mode": "mcp_server", **mcp_srv.list_tools_with_meta()})
            except Exception as exc:
                self._send_json({"ok": False, "error": str(exc)}, status=500)
            return
        super().do_GET()

    def do_POST(self):
        parsed = urlparse(self.path)
        try:
            body = self._read_json_body()
            if parsed.path == "/api/memory/feedback":
                res = evo.record_feedback_event(body)
                self._send_json({"ok": True, **res, "status": evo.get_memory_status()})
                return
            if parsed.path == "/api/memory/decay":
                res = evo.run_memory_decay()
                self._send_json({"ok": True, "decay": res, "status": evo.get_memory_status()})
                return
            if parsed.path == "/api/ontology/propose":
                created = evo.generate_proposals()
                self._send_json({"ok": True, "created": created, "status": evo.get_memory_status()})
                return
            if parsed.path == "/api/ontology/sandbox":
                pid = body.get("proposal_id")
                if not pid:
                    self._send_json({"ok": False, "error": "缺少 proposal_id"}, status=400)
                    return
                prop = evo.run_sandbox_gatekeeper(pid)
                self._send_json({"ok": True, "proposal": prop, "status": evo.get_memory_status()})
                return
            if parsed.path == "/api/ontology/approve":
                pid = body.get("proposal_id")
                if not pid:
                    self._send_json({"ok": False, "error": "缺少 proposal_id"}, status=400)
                    return
                prop = evo.approve_proposal(pid, actor=body.get("actor") or "领域专家", note=body.get("note") or "")
                self._send_json({"ok": True, "proposal": prop, "status": evo.get_memory_status()})
                return
            if parsed.path == "/api/ontology/reject":
                pid = body.get("proposal_id")
                if not pid:
                    self._send_json({"ok": False, "error": "缺少 proposal_id"}, status=400)
                    return
                prop = evo.reject_proposal(pid, actor=body.get("actor") or "领域专家", reason=body.get("reason") or "")
                self._send_json({"ok": True, "proposal": prop, "status": evo.get_memory_status()})
                return
            if parsed.path == "/api/demo/config":
                saved = save_demo_config(body.get("config", body))
                self._send_json({"ok": True, "config": saved})
                return
            if parsed.path == "/api/mcp/call":
                tname = body.get("name") or body.get("tool")
                if not tname:
                    self._send_json({"ok": False, "error": "缺少 name 工具名"}, status=400)
                    return
                res = mcp_srv.invoke_tool(tname, body.get("arguments") or body.get("args") or {})
                status = 200 if res.get("ok") else (404 if "Unknown MCP tool" in str(res.get("error", "")) else 400)
                self._send_json(res, status=status)
                return
            if parsed.path == "/mcp":
                if isinstance(body, list):
                    responses = [r for r in (mcp_srv.handle_jsonrpc(item) for item in body) if r is not None]
                    self._send_json(responses)
                else:
                    resp = mcp_srv.handle_jsonrpc(body)
                    self._send_json(resp if resp is not None else {"jsonrpc": "2.0", "result": "ok"})
                return
            self._send_json({"ok": False, "error": f"Unknown API endpoint: {parsed.path}"}, status=404)
        except Exception as exc:
            self._send_json({"ok": False, "error": str(exc)}, status=400)


class ReusableTCPServer(socketserver.ThreadingMixIn, socketserver.TCPServer):
    allow_reuse_address = True
    daemon_threads = True


def main() -> None:
    parser = argparse.ArgumentParser(description="启动图析 · CAD 图纸解析、知识图谱与本地自迭代工作台")
    parser.add_argument("--port", type=int, default=8176, help="本地监听端口 (默认: 8176)")
    parser.add_argument("--no-open", action="store_true", help="仅启动服务，不自动打开浏览器")
    args = parser.parse_args()

    with ReusableTCPServer(("127.0.0.1", args.port), WorkbenchHandler) as httpd:
        url = f"http://127.0.0.1:{args.port}/"
        print(f"🚀 图析工作台已启动 (含本地记忆 / 本体自迭代 / MCP Server API): {url}")
        print(f"🔌 MCP JSON-RPC 2.0 端点: {url}mcp | 工具清单: {url}api/mcp/tools")
        print(f"📂 静态目录: {WORKBENCH_DOCS}")
        print("💡 按 Ctrl+C 停止服务")
        if not args.no_open:
            webbrowser.open(url)
        try:
            httpd.serve_forever()
        except KeyboardInterrupt:
            print("\n已停止工作台服务。")


if __name__ == "__main__":
    main()
