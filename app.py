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
import base64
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
import urllib.parse
import urllib.request
import webbrowser
from http import HTTPStatus
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from typing import Any, Dict

ROOT_DIR = Path(__file__).resolve().parent


def _ensure_local_venv() -> None:
    """Reexecuta automaticamente com o `.venv` local se existir, habilitando o faster-whisper."""
    if os.environ.get("CVFORGE_NO_VENV_REEXEC") == "1":
        return
    if os.name == "nt":
        venv_py = ROOT_DIR / ".venv" / "Scripts" / "python.exe"
    else:
        venv_py = ROOT_DIR / ".venv" / "bin" / "python"
    if not venv_py.is_file():
        return
    try:
        if Path(sys.executable).resolve() != venv_py.resolve():
            os.environ["CVFORGE_NO_VENV_REEXEC"] = "1"
            if os.name == "nt":
                sys.exit(subprocess.call([str(venv_py), *sys.argv]))
            os.execv(str(venv_py), [str(venv_py), *sys.argv])
    except Exception:
        pass


_ensure_local_venv()

from agent.llm_provider import LLMProviderError, list_available_models
from agent.orchestrator import compute_server_build_hash, get_app_state, reset_chat_history, run_agent_turn
from agent.pdf_exporter import find_chromium_binary, generate_pdf_bytes, render_sarah_chen_html
from agent.speech_transcriber import SpeechTranscriptionError, get_speech_status, transcribe_audio_bytes
from agent.schemas import (
    CHAT_HISTORY_PATH,
    DATA_DIR,
    ensure_data_files,
    get_guidelines,
    load_json,
    normalize_cv_dict,
    save_config,
    save_guidelines,
    save_json,
    save_master_profile,
)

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

    def _read_raw_body(self) -> bytes:
        length = int(self.headers.get("Content-Length", "0"))
        if length <= 0:
            return b""
        if length > MAX_BODY_BYTES:
            raise ValueError("Arquivo ou requisição excede o limite de 25 MB.")
        return self.rfile.read(length)

    def _read_json_body(self) -> Dict[str, Any]:
        raw_bytes = self._read_raw_body()
        if not raw_bytes:
            return {}
        return json.loads(raw_bytes.decode("utf-8"))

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

        if clean_path.startswith("/api/"):
            self._send_json({"error": f"Endpoint não encontrado: {clean_path}"}, status=404)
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

            if self.path == "/api/guidelines/update":
                body = self._read_json_body()
                idx = body.get("index")
                rule = str(body.get("rule") or "").strip()
                g = get_guidelines()
                rules = g.setdefault("core_rules", [])
                if isinstance(idx, int) and 0 <= idx < len(rules) and rule:
                    rules[idx] = rule
                    save_guidelines(g)
                self._send_json(get_app_state())
                return

            if self.path == "/api/guidelines/delete":
                body = self._read_json_body()
                idx = body.get("index")
                g = get_guidelines()
                rules = g.setdefault("core_rules", [])
                if isinstance(idx, int) and 0 <= idx < len(rules):
                    rules.pop(idx)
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

            parsed_url = urllib.parse.urlsplit(self.path)
            clean_post_path = parsed_url.path

            if clean_post_path == "/api/transcribe":
                content_type = self.headers.get("Content-Type", "audio/webm")
                query_params = urllib.parse.parse_qs(parsed_url.query)
                lang = (query_params.get("lang") or ["pt"])[0]

                if content_type.lower().startswith("application/json"):
                    body = self._read_json_body()
                    b64_audio = str(body.get("audio_base64") or "").strip()
                    audio_bytes = base64.b64decode(b64_audio) if b64_audio else b""
                    mime_type = str(body.get("mime_type") or "audio/webm")
                    lang = str(body.get("language") or lang)
                else:
                    audio_bytes = self._read_raw_body()
                    mime_type = content_type

                result = transcribe_audio_bytes(
                    audio_bytes=audio_bytes,
                    mime_type=mime_type,
                    language=lang,
                )
                self._send_json(result)
                return

            if self.path == "/api/export/pdf":
                body = self._read_json_body()
                cv_obj = normalize_cv_dict(body.get("cv") or {})
                lang = body.get("lang", "pt-BR")
                single_page = bool(body.get("single_page", False))
                pdf_bytes = generate_pdf_bytes(cv_obj, lang=lang, single_page=single_page)
                self.send_response(200)
                self.send_header("Content-Type", "application/pdf")
                self.send_header("Content-Disposition", 'attachment; filename="Curriculo.pdf"')
                self.send_header("Content-Length", str(len(pdf_bytes)))
                self.end_headers()
                self.wfile.write(pdf_bytes)
                return

            if self.path == "/api/export/save-as":
                from agent.schemas import get_config
                body = self._read_json_body()
                cv_obj = normalize_cv_dict(body.get("cv") or {})
                lang = body.get("lang", "pt-BR")
                single_page = bool(body.get("single_page", False))
                suggested_name = str(body.get("suggested_name") or "Curriculo.pdf").strip()
                if not suggested_name.lower().endswith(".pdf"):
                    suggested_name += ".pdf"

                cfg = get_config()
                initial_dir = str(cfg.get("last_export_dir") or Path.home())
                if not Path(initial_dir).is_dir():
                    initial_dir = str(Path.home())

                dialog_status, chosen_path = open_native_save_dialog(suggested_name, initial_dir)
                if dialog_status == "cancelled":
                    self._send_json({"cancelled": True})
                    return
                if dialog_status == "unavailable" or not chosen_path:
                    self._send_json({"fallback_browser": True})
                    return

                out_path = Path(chosen_path)
                if out_path.suffix.lower() != ".pdf":
                    out_path = out_path.with_suffix(".pdf")
                out_path.parent.mkdir(parents=True, exist_ok=True)
                pdf_bytes = generate_pdf_bytes(cv_obj, lang=lang, single_page=single_page)
                out_path.write_bytes(pdf_bytes)
                save_config({"last_export_dir": str(out_path.parent)})
                self._send_json({"saved": True, "path": str(out_path), "filename": out_path.name})
                return

            if self.path == "/api/export/html":
                body = self._read_json_body()
                cv_obj = normalize_cv_dict(body.get("cv") or {})
                lang = body.get("lang", "pt-BR")
                single_page = bool(body.get("single_page", False))
                html_str = render_sarah_chen_html(cv_obj, lang=lang, single_page=single_page)
                payload = html_str.encode("utf-8")
                self.send_response(200)
                self.send_header("Content-Type", "text/html; charset=utf-8")
                self.send_header("Content-Length", str(len(payload)))
                self.end_headers()
                self.wfile.write(payload)
                return

            if clean_post_path.startswith("/api/"):
                self._send_json({"error": f"Endpoint não encontrado: {clean_post_path}"}, status=404)
                return

            self.send_error(HTTPStatus.NOT_FOUND, "Endpoint não encontrado")
        except (LLMProviderError, SpeechTranscriptionError) as e:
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


def open_native_save_dialog(suggested_name: str, initial_dir: str) -> tuple[str, str]:
    """
    Abre a janela nativa 'Salvar como...' do Sistema Operacional (Linux KDE/GNOME,
    Windows Explorer ou macOS Finder). Retorna ('ok', caminho), ('cancelled', '')
    ou ('unavailable', '').
    """
    default_full = str(Path(initial_dir) / suggested_name)
    sys_name = platform.system().lower()

    if sys_name == "linux":
        desktop_env = (os.environ.get("XDG_CURRENT_DESKTOP") or "").lower()
        kdialog_bin = shutil.which("kdialog")
        zenity_bin = shutil.which("zenity")

        # Prioriza kdialog no KDE Plasma, senão zenity (GTK), ou qualquer um disponível
        tools_order = (
            [("kdialog", kdialog_bin), ("zenity", zenity_bin)]
            if "kde" in desktop_env
            else [("zenity", zenity_bin), ("kdialog", kdialog_bin)]
        )
        for kind, exe in tools_order:
            if not exe:
                continue
            try:
                if kind == "kdialog":
                    res = subprocess.run(
                        [exe, "--title", "Salvar currículo em PDF", "--getsavefilename", default_full, "application/pdf"],
                        capture_output=True,
                        text=True,
                        timeout=300,
                    )
                else:
                    res = subprocess.run(
                        [
                            exe,
                            "--file-selection",
                            "--save",
                            "--confirm-overwrite",
                            "--title=Salvar currículo em PDF",
                            f"--filename={default_full}",
                            "--file-filter=Arquivos PDF (*.pdf) | *.pdf",
                        ],
                        capture_output=True,
                        text=True,
                        timeout=300,
                    )
                if res.returncode == 0 and res.stdout.strip():
                    return ("ok", res.stdout.strip().splitlines()[-1].strip())
                return ("cancelled", "")
            except Exception:
                continue
        return ("unavailable", "")

    if sys_name == "windows":
        ps_script = (
            "Add-Type -AssemblyName System.Windows.Forms; "
            "$dlg = New-Object System.Windows.Forms.SaveFileDialog; "
            "$dlg.Title = 'Salvar currículo em PDF'; "
            "$dlg.Filter = 'Documento PDF (*.pdf)|*.pdf'; "
            f"$dlg.InitialDirectory = {json.dumps(initial_dir)}; "
            f"$dlg.FileName = {json.dumps(suggested_name)}; "
            "if ($dlg.ShowDialog() -eq [System.Windows.Forms.DialogResult]::OK) { Write-Output $dlg.FileName }"
        )
        try:
            res = subprocess.run(
                ["powershell", "-NoProfile", "-STA", "-Command", ps_script],
                capture_output=True,
                text=True,
                timeout=300,
            )
            if res.returncode == 0 and res.stdout.strip():
                return ("ok", res.stdout.strip().splitlines()[-1].strip())
            return ("cancelled", "")
        except Exception:
            return ("unavailable", "")

    if sys_name == "darwin":
        osa = (
            f'POSIX path of (choose file name with prompt "Salvar currículo em PDF:" '
            f'default name {json.dumps(suggested_name)} default location POSIX file {json.dumps(initial_dir)})'
        )
        try:
            res = subprocess.run(["osascript", "-e", osa], capture_output=True, text=True, timeout=300)
            if res.returncode == 0 and res.stdout.strip():
                return ("ok", res.stdout.strip())
            return ("cancelled", "")
        except Exception:
            return ("unavailable", "")

    return ("unavailable", "")


def is_port_in_use(port: int) -> bool:
    with socket.socket(socket.AF_INET, socket.SOCK_STREAM) as s:
        return s.connect_ex(("127.0.0.1", port)) == 0


def _is_running_server_current(port: int) -> bool:
    """Verifica se o servidor ativo na porta já está rodando a versão exata do código em disco."""
    try:
        opener = urllib.request.build_opener(urllib.request.ProxyHandler({}))
        with opener.open(f"http://127.0.0.1:{port}/api/state", timeout=2.0) as resp:
            data = json.loads(resp.read().decode("utf-8"))
        if data.get("server_version") != compute_server_build_hash():
            return False
        remote_speech = data.get("speech")
        if not isinstance(remote_speech, dict):
            return False
        local_speech = get_speech_status()
        if local_speech.get("available") and not remote_speech.get("available"):
            return False
        return True
    except Exception:
        return False


def _stop_stale_server_on_port(port: int) -> bool:
    """Encerra uma instância antiga do próprio CVForge na porta informada para permitir atualização."""
    import re
    import signal

    my_pids = {os.getpid(), os.getppid()}
    candidate_pids: set[int] = set()

    pid_file = DATA_DIR / "server.pid"
    if pid_file.is_file():
        try:
            old_pid = int(pid_file.read_text(encoding="utf-8").strip())
            if old_pid not in my_pids:
                candidate_pids.add(old_pid)
        except Exception:
            pass

    if os.name != "nt":
        lsof_exe = shutil.which("lsof")
        if lsof_exe:
            try:
                res = subprocess.run(
                    [lsof_exe, "-ti", f"tcp:{port}", "-sTCP:LISTEN"],
                    capture_output=True,
                    text=True,
                    timeout=3,
                )
                for tok in res.stdout.split():
                    if tok.isdigit():
                        candidate_pids.add(int(tok))
            except Exception:
                pass

        ss_exe = shutil.which("ss")
        if ss_exe and not candidate_pids:
            try:
                res = subprocess.run(
                    [ss_exe, "-tlnp", f"sport = :{port}"],
                    capture_output=True,
                    text=True,
                    timeout=3,
                )
                for m in re.findall(r"pid=(\d+)", res.stdout):
                    candidate_pids.add(int(m))
            except Exception:
                pass

        pgrep_exe = shutil.which("pgrep")
        if pgrep_exe and not candidate_pids:
            try:
                res = subprocess.run(
                    [pgrep_exe, "-f", "app.py"],
                    capture_output=True,
                    text=True,
                    timeout=3,
                )
                for tok in res.stdout.split():
                    if tok.isdigit():
                        candidate_pids.add(int(tok))
            except Exception:
                pass

        targets = candidate_pids - my_pids
        for pid in targets:
            try:
                os.kill(pid, signal.SIGTERM)
            except Exception:
                pass

        for _ in range(12):
            if not is_port_in_use(port):
                return True
            time.sleep(0.15)

        for pid in targets:
            try:
                os.kill(pid, signal.SIGKILL)
            except Exception:
                pass

    for _ in range(15):
        if not is_port_in_use(port):
            return True
        time.sleep(0.15)
    return not is_port_in_use(port)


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
    parser.add_argument("--restart", action="store_true", help="Reinicia o servidor local caso já esteja em execução")
    args = parser.parse_args()

    ensure_data_files()
    url = f"http://127.0.0.1:{args.port}"

    # Se já estiver rodando em background, verifica se está atualizado; se for versão antiga, atualiza sozinho!
    if is_port_in_use(args.port):
        if not args.restart and _is_running_server_current(args.port):
            print(f"⚡ CVForge já está ativo em {url}. Abrindo janela do aplicativo...")
            if not args.no_window:
                launch_desktop_window(url)
            return
        print(f"♻️ Atualizando servidor local do CVForge na porta {args.port}...")
        if not _stop_stale_server_on_port(args.port):
            print(f"⚠️ Não foi possível liberar a porta {args.port} automaticamente.")
            if not args.no_window:
                launch_desktop_window(url)
            return

    server = ThreadingHTTPServer(("127.0.0.1", args.port), CVForgeHandler)
    try:
        (DATA_DIR / "server.pid").write_text(str(os.getpid()), encoding="utf-8")
    except Exception:
        pass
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
