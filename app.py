#!/usr/bin/env python3
"""
CVForge — Aplicativo Desktop Local & Servidor do Agente de IA (Multi-OS)
------------------------------------------------------------------------
Compatível com Linux, Windows e macOS (100% Python Standard Library).

Recursos de Segurança & UX:
- Escuta exclusivamente em `127.0.0.1` (localhost), invisível para a rede externa.
- Nunca expõe a `api_key` salva nos endpoints GET.
- Proteção contra Path Traversal e limite de tamanho de requisição.
- Se o servidor já estiver rodando quando você clicar no ícone da barra de tarefas,
  ele apenas abre uma nova janela do aplicativo sem dar erro de porta ocupada!
"""

from __future__ import annotations
import argparse
import json
import mimetypes
import os
import platform
import shutil
import socket
import subprocess
import sys
import threading
import time
import webbrowser
from http import HTTPStatus
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from typing import Any, Dict

from agent.llm_provider import LLMProviderError, list_available_models
from agent.orchestrator import get_app_state, reset_chat_history, run_agent_turn
from agent.pdf_exporter import find_chromium_binary, generate_pdf_bytes, render_sarah_chen_html
from agent.schemas import (
    CHAT_HISTORY_PATH,
    ensure_data_files,
    get_guidelines,
    load_json,
    normalize_cv_dict,
    save_config,
    save_guidelines,
    save_json,
    save_master_profile,
)

ROOT_DIR = Path(__file__).resolve().parent
UI_DIR = ROOT_DIR / "ui"
MAX_BODY_BYTES = 25 * 1024 * 1024  # 25 MB


class CVForgeHandler(BaseHTTPRequestHandler):
    def log_message(self, fmt: str, *args: Any) -> None:
        sys.stderr.write(f"[CVForge] {self.address_string()} - {fmt % args}\n")

    def _send_json(self, data: Any, status: int = 200) -> None:
        payload = json.dumps(data, ensure_ascii=False).encode("utf-8")
        self.send_response(status)
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.send_header("X-Content-Type-Options", "nosniff")
        self.send_header("Content-Length", str(len(payload)))
        self.end_headers()
        self.wfile.write(payload)

    def _read_json_body(self) -> Dict[str, Any]:
        length = int(self.headers.get("Content-Length", "0"))
        if length <= 0:
            return {}
        if length > MAX_BODY_BYTES:
            raise ValueError("Arquivo ou requisição excede o limite de 25 MB.")
        raw = self.rfile.read(length).decode("utf-8")
        return json.loads(raw)

    def do_GET(self) -> None:
        clean_path = self.path.split("?")[0]
        if clean_path in ("/", "/index.html"):
            self._serve_file(UI_DIR / "index.html")
            return
        if clean_path == "/favicon.ico":
            png_icon = UI_DIR / "cvforge-icon.png"
            self._serve_file(png_icon if png_icon.is_file() else (UI_DIR / "cvforge-icon.svg"))
            return
        if clean_path == "/manifest.json":
            self._send_json({
                "name": "CVForge AI Agent",
                "short_name": "CVForge",
                "start_url": "/",
                "display": "standalone",
                "background_color": "#0a0b0d",
                "theme_color": "#0a0b0d",
                "icons": [
                    {"src": "/ui/cvforge-icon.png", "sizes": "256x256", "type": "image/png"},
                    {"src": "/ui/cvforge-icon-48.png", "sizes": "48x48", "type": "image/png"},
                    {"src": "/ui/cvforge-icon.svg", "sizes": "any", "type": "image/svg+xml"}
                ]
            })
            return
        if clean_path.startswith("/ui/"):
            rel = clean_path[len("/ui/") :]
            target = (UI_DIR / rel).resolve()
            if target.is_relative_to(UI_DIR.resolve()) and target.is_file():
                self._serve_file(target)
                return
        if clean_path == "/api/state":
            self._send_json(get_app_state())
            return
        if clean_path == "/api/models":
            from agent.schemas import get_config
            self._send_json({"models": list_available_models(get_config())})
            return

        self.send_error(HTTPStatus.NOT_FOUND, "Recurso não encontrado")

    def do_POST(self) -> None:
        try:
            if self.path == "/api/config":
                body = self._read_json_body()
                save_config(body)
                self._send_json(get_app_state())
                return

            if self.path == "/api/profile":
                body = self._read_json_body()
                target = body.get("target", "master")
                cv_obj = body.get("cv") or {}
                if target == "tailored":
                    history_data = load_json(CHAT_HISTORY_PATH, {})
                    history_data["active_tailored_cv"] = normalize_cv_dict(cv_obj)
                    save_json(CHAT_HISTORY_PATH, history_data)
                else:
                    save_master_profile(cv_obj)
                self._send_json(get_app_state())
                return

            if self.path == "/api/guidelines/add":
                body = self._read_json_body()
                rule = str(body.get("rule") or "").strip()
                if rule:
                    g = get_guidelines()
                    g.setdefault("core_rules", []).append(rule)
                    save_guidelines(g)
                self._send_json(get_app_state())
                return

            if self.path == "/api/chat/reset":
                body = self._read_json_body()
                scope = body.get("scope", "all")
                self._send_json(reset_chat_history(scope))
                return

            if self.path == "/api/chat":
                body = self._read_json_body()
                state = run_agent_turn(
                    mode=body.get("mode", "master_builder"),
                    user_message=body.get("message", ""),
                    attachment_base64=body.get("attachment_base64"),
                    attachment_mime=body.get("attachment_mime"),
                    attachment_name=body.get("attachment_name"),
                )
                self._send_json(state)
                return

            if self.path == "/api/export/pdf":
                body = self._read_json_body()
                cv_obj = normalize_cv_dict(body.get("cv") or {})
                lang = body.get("lang", "pt-BR")
                pdf_bytes = generate_pdf_bytes(cv_obj, lang=lang)
                self.send_response(200)
                self.send_header("Content-Type", "application/pdf")
                self.send_header("Content-Disposition", 'attachment; filename="Curriculo.pdf"')
                self.send_header("Content-Length", str(len(pdf_bytes)))
                self.end_headers()
                self.wfile.write(pdf_bytes)
                return

            if self.path == "/api/export/html":
                body = self._read_json_body()
                cv_obj = normalize_cv_dict(body.get("cv") or {})
                lang = body.get("lang", "pt-BR")
                html_str = render_sarah_chen_html(cv_obj, lang=lang)
                payload = html_str.encode("utf-8")
                self.send_response(200)
                self.send_header("Content-Type", "text/html; charset=utf-8")
                self.send_header("Content-Length", str(len(payload)))
                self.end_headers()
                self.wfile.write(payload)
                return

            self.send_error(HTTPStatus.NOT_FOUND, "Endpoint não encontrado")
        except LLMProviderError as e:
            self._send_json({"error": str(e)}, status=400)
        except Exception as e:
            self._send_json({"error": f"Erro interno: {e}"}, status=500)

    def _serve_file(self, path: Path) -> None:
        content = path.read_bytes()
        mime, _ = mimetypes.guess_type(str(path))
        self.send_response(200)
        self.send_header("Content-Type", f"{mime or 'text/plain'}; charset=utf-8")
        self.send_header("X-Content-Type-Options", "nosniff")
        self.send_header("Content-Length", str(len(content)))
        self.end_headers()
        self.wfile.write(content)


def is_port_in_use(port: int) -> bool:
    with socket.socket(socket.AF_INET, socket.SOCK_STREAM) as s:
        return s.connect_ex(("127.0.0.1", port)) == 0


def launch_desktop_window(url: str) -> None:
    """Abre o CVForge como uma janela dedicada de aplicativo Desktop em Linux, Windows ou macOS."""
    time.sleep(0.4)
    chromium_exe = find_chromium_binary()
    if chromium_exe:
        try:
            proc = subprocess.Popen(
                [
                    chromium_exe,
                    f"--app={url}",
                    "--class=CVForge",
                    "--user-data-dir=" + str(ROOT_DIR / "data" / "chrome_profile"),
                    "--new-window",
                    "--window-size=1440,900",
                ],
                stdout=subprocess.DEVNULL,
                stderr=subprocess.DEVNULL,
            )
            time.sleep(0.35)
            if proc.poll() is None or proc.returncode == 0:
                return
        except Exception:
            pass

    if platform.system().lower() == "linux":
        firefox_exe = shutil.which("firefox")
        if firefox_exe:
            try:
                subprocess.Popen(
                    [firefox_exe, "--new-window", url],
                    stdout=subprocess.DEVNULL,
                    stderr=subprocess.DEVNULL,
                )
                return
            except Exception:
                pass

    webbrowser.open(url)


def main() -> None:
    parser = argparse.ArgumentParser(description="CVForge AI Agent Desktop Studio")
    parser.add_argument("--port", type=int, default=8765, help="Porta local do servidor")
    parser.add_argument("--no-window", action="store_true", help="Não abrir a janela desktop automaticamente")
    args = parser.parse_args()

    ensure_data_files()
    url = f"http://127.0.0.1:{args.port}"

    # Se já estiver rodando em background (ex: usuário clicou no ícone da barra de tarefas), apenas abre a janela!
    if is_port_in_use(args.port):
        print(f"⚡ CVForge já está ativo em {url}. Abrindo janela do aplicativo...")
        if not args.no_window:
            launch_desktop_window(url)
        return

    server = ThreadingHTTPServer(("127.0.0.1", args.port), CVForgeHandler)
    print(f"⚡ CVForge AI Agent Studio rodando em: {url}")
    if not args.no_window:
        threading.Thread(target=launch_desktop_window, args=(url,), daemon=True).start()

    try:
        server.serve_forever()
    except KeyboardInterrupt:
        print("\nEncerrando CVForge...")
        server.server_close()


if __name__ == "__main__":
    main()
