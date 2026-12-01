#!/usr/bin/env python3
"""One-click local launcher for the integrated CAD Parsing + V2 Knowledge Graph + LLM Review Workbench."""
from __future__ import annotations

import argparse
import functools
import http.server
import socketserver
import webbrowser
from pathlib import Path

WORKBENCH_DOCS = Path(__file__).resolve().parent / "docs"


def main() -> None:
    parser = argparse.ArgumentParser(description="启动图析 · CAD 图纸解析与知识图谱大模型审图工作台")
    parser.add_argument("--port", type=int, default=8176, help="本地监听端口 (默认: 8176)")
    parser.add_argument("--no-open", action="store_true", help="仅启动服务，不自动打开浏览器")
    args = parser.parse_args()

    handler = functools.partial(http.server.SimpleHTTPRequestHandler, directory=str(WORKBENCH_DOCS))
    socketserver.TCPServer.allow_reuse_address = True
    with socketserver.TCPServer(("127.0.0.1", args.port), handler) as httpd:
        url = f"http://127.0.0.1:{args.port}/"
        print(f"🚀 图析工作台已启动: {url}")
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
