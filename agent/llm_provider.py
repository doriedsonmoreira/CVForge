"""
Módulo 1.2: Conector Universal de IA — BYOK (Bring Your Own Key)
----------------------------------------------------------------
CONCEITO DE AGENTE DE IA:
Para que o seu Agente seja independente de um único fornecedor e permita que
qualquer pessoa conecte a própria conta de IA (Gemini, OpenAI ou Ollama local),
criamos uma camada adaptadora (LLM Provider Adapter).

O Agente envia sempre:
- system_prompt (A personalidade, regras XYZ e estado da memória)
- messages (O histórico da conversa ou tarefa atual)
- optional image/pdf bytes (Para quando você subir um print de um currículo novo
  para o Agente aprender um formato novo!)

E recebe um JSON estruturado limpo.
"""

from __future__ import annotations
import asyncio
import base64
import json
import os
from pathlib import Path
import random
import re
import shutil
import socket
import subprocess
import tempfile
import time
import urllib.error
import urllib.request
from typing import Any, Dict, List, Optional, Tuple


class LLMProviderError(Exception):
    """Erro amigável quando a chave de API está ausente ou ocorre erro na chamada."""


_CV_SCHEMA_MARKERS = (
    '"header"',
    '"updated_master_profile"',
    '"updated_tailored_cv"',
    '"section_order"',
    '"contact_line_1"',
    '"experiences"',
)


def _looks_like_raw_json_dump(text: str) -> bool:
    stripped = text.strip()
    if stripped.startswith("{") and any(k in stripped for k in _CV_SCHEMA_MARKERS):
        return True
    if "```json" in stripped.lower() and any(k in stripped for k in _CV_SCHEMA_MARKERS):
        return True
    return False


def _try_parse_json_lenient(candidate: str) -> Optional[Dict[str, Any]]:
    for attempt in (
        candidate,
        re.sub(r",\s*([}\]])", r"\1", candidate),
    ):
        try:
            parsed = json.loads(attempt, strict=False)
            if isinstance(parsed, dict):
                return parsed
        except Exception:
            pass
    return None


def _normalize_parsed_agent_dict(parsed: Dict[str, Any]) -> Dict[str, Any]:
    """
    Se o LLM tiver retornado acidentalmente o próprio objeto de currículo na raiz
    (ex: `{"header": {...}, "experiences": [...]}`) sem o envelope `{"reply": ...}`,
    resgata o currículo em `_bare_cv_object` e gera uma mensagem humana limpa.
    """
    if "reply" not in parsed and isinstance(parsed.get("header"), dict) and (
        "experiences" in parsed or "projects" in parsed or "education" in parsed
    ):
        return {
            "reply": "Pronto! Atualizei as informações diretamente no seu currículo ao lado.",
            "agent_thought": "Currículo estruturado atualizado na memória.",
            "updated_master_profile": None,
            "updated_tailored_cv": None,
            "job_analysis": None,
            "learned_guideline": None,
            "_bare_cv_object": parsed,
        }
    return parsed


def _recover_reply_from_broken_json(raw: str) -> Optional[str]:
    match = re.search(r'"reply"\s*:\s*"((?:\\.|[^"\\])*)', raw, flags=re.DOTALL)
    if not match:
        return None
    frag = match.group(1)
    frag = (
        frag.replace("\\n", "\n")
        .replace("\\r", "")
        .replace("\\t", " ")
        .replace('\\"', '"')
        .replace("\\\\", "\\")
        .strip()
    )
    return frag or None


def extract_json_from_text(text: str) -> Dict[str, Any]:
    """
    Extrai o bloco JSON da resposta do modelo mesmo se vier envolto em ```json ... ```,
    com quebras de linha literais ou truncado, garantindo que JSON bruto do currículo
    NUNCA vaze como texto de chat para o usuário.
    """
    cleaned = text.strip()

    parsed = _try_parse_json_lenient(cleaned)
    if parsed is not None:
        return _normalize_parsed_agent_dict(parsed)

    fence_match = re.search(r"```(?:json)?\s*(\{.*\})\s*```", cleaned, flags=re.DOTALL)
    if fence_match:
        parsed = _try_parse_json_lenient(fence_match.group(1))
        if parsed is not None:
            return _normalize_parsed_agent_dict(parsed)

    start = cleaned.find("{")
    end = cleaned.rfind("}")
    if start != -1 and end != -1 and end > start:
        parsed = _try_parse_json_lenient(cleaned[start : end + 1])
        if parsed is not None:
            return _normalize_parsed_agent_dict(parsed)

    # Se o JSON veio truncado/inválido (ex: corte de tokens no meio do currículo),
    # resgata apenas o campo "reply" conversacional e impede despejar JSON no chat!
    recovered_reply = _recover_reply_from_broken_json(cleaned)
    if recovered_reply:
        return {
            "reply": recovered_reply,
            "updated_master_profile": None,
            "updated_tailored_cv": None,
            "job_analysis": None,
            "learned_guideline": None,
        }

    if _looks_like_raw_json_dump(cleaned):
        return {
            "reply": "Recebi sua mensagem, mas a resposta estruturada da IA veio incompleta. Pode enviar novamente ou detalhar o ajuste desejado?",
            "updated_master_profile": None,
            "updated_tailored_cv": None,
            "job_analysis": None,
            "learned_guideline": None,
        }

    return {
        "reply": cleaned,
        "updated_master_profile": None,
        "updated_tailored_cv": None,
        "job_analysis": None,
        "learned_guideline": None,
    }


def _find_agy_binary() -> Optional[str]:
    found = shutil.which("agy")
    if found:
        return found
    for candidate in (
        Path.home() / ".local" / "bin" / "agy",
        Path("/usr/local/bin/agy"),
        Path("/usr/bin/agy"),
    ):
        if candidate.is_file() and os.access(candidate, os.X_OK):
            return str(candidate)
    return None


def list_available_models(config: Dict[str, Any]) -> List[Dict[str, str]]:
    """
    Consulta a API do provedor (ex: Google AI Studio ou Antigravity CLI) para listar
    os modelos reais disponíveis na conta do usuário.
    """
    provider = (config.get("provider") or "gemini").lower().strip()
    api_key = (config.get("api_key") or "").strip()

    if provider == "antigravity":
        agy_bin = _find_agy_binary()
        if agy_bin:
            try:
                res = subprocess.run(
                    [agy_bin, "models"],
                    capture_output=True,
                    text=True,
                    timeout=12,
                )
                if res.returncode == 0 and res.stdout.strip():
                    out = []
                    for line in res.stdout.splitlines():
                        clean = line.strip()
                        if not clean or clean.lower().startswith(("available", "model", "---", "usage")):
                            continue
                        model_id = clean.split()[0].strip()
                        if model_id and re.match(r"^[a-zA-Z0-9._-]+$", model_id):
                            out.append({"id": model_id, "label": clean})
                    if out:
                        return out
            except Exception:
                pass
        return []

    if provider == "gemini" and api_key:
        url = f"https://generativelanguage.googleapis.com/v1beta/models?key={api_key}"
        req = urllib.request.Request(url, method="GET")
        try:
            with urllib.request.urlopen(req, timeout=15) as resp:
                body = json.loads(resp.read().decode("utf-8"))
                models_out = []
                for m in body.get("models") or []:
                    methods = m.get("supportedGenerationMethods") or []
                    if "generateContent" not in methods:
                        continue
                    raw_name = str(m.get("name") or "").replace("models/", "")
                    if not raw_name.startswith("gemini"):
                        continue
                    disp = m.get("displayName") or raw_name
                    models_out.append({"id": raw_name, "label": f"{raw_name} ({disp})"})
                if models_out:
                    return models_out
        except Exception:
            pass

    return []


PROVIDER_DEFAULT_URLS: Dict[str, str] = {
    "openai": "https://api.openai.com/v1/chat/completions",
    "groq": "https://api.groq.com/openai/v1/chat/completions",
    "openrouter": "https://openrouter.ai/api/v1/chat/completions",
    "deepseek": "https://api.deepseek.com/chat/completions",
    "xai": "https://api.x.ai/v1/chat/completions",
    "mistral": "https://api.mistral.ai/v1/chat/completions",
}


def call_llm_json(
    config: Dict[str, Any],
    system_prompt: str,
    messages: List[Dict[str, str]],
    media_attachment: Optional[Dict[str, str]] = None,
) -> Dict[str, Any]:
    """
    Chama o provedor configurado pelo usuário:
    - Google Gemini (gemini)
    - Anthropic Claude (anthropic)
    - OpenAI (openai)
    - Groq (groq)
    - OpenRouter (openrouter)
    - DeepSeek (deepseek)
    - xAI Grok (xai)
    - Mistral AI (mistral)
    - Ollama Local (ollama)
    - Qualquer outro provedor customizado compatível com OpenAI (custom)
    """
    provider = (config.get("provider") or "gemini").lower().strip()
    model = (config.get("model") or "gemini-3.5-flash").strip()
    api_key = (config.get("api_key") or "").strip()
    base_url = (config.get("base_url") or "").strip()

    if provider not in ("ollama", "custom", "antigravity") and not api_key:
        raise LLMProviderError(
            f"Sua chave de API ({provider.upper()}) ainda não foi configurada. "
            "Clique no botão '⚙️ Configurar IA (BYOK)' no topo da janela e cole sua API Key!"
        )

    fallback_used: Optional[str] = None

    if provider == "antigravity":
        raw_text = _call_antigravity(
            model=model,
            system_prompt=system_prompt,
            messages=messages,
        )
    elif provider == "gemini":
        raw_text, used_model = _call_gemini_with_fallback(
            api_key=api_key,
            model=model,
            system_prompt=system_prompt,
            messages=messages,
            media_attachment=media_attachment,
        )
        if used_model != model:
            fallback_used = used_model
    elif provider == "anthropic":
        raw_text = _call_anthropic(
            api_key=api_key,
            model=model or "claude-3-7-sonnet-latest",
            system_prompt=system_prompt,
            messages=messages,
            media_attachment=media_attachment,
        )
    elif provider in PROVIDER_DEFAULT_URLS:
        endpoint = PROVIDER_DEFAULT_URLS[provider]
        raw_text = _call_openai_compatible(
            url=endpoint,
            api_key=api_key,
            model=model,
            system_prompt=system_prompt,
            messages=messages,
            use_json_format=(provider in ("openai", "groq", "deepseek", "mistral")),
        )
    elif provider == "ollama":
        ollama_url = (base_url or "http://localhost:11434").rstrip("/")
        raw_text = _call_ollama(
            base_url=ollama_url,
            model=model or "llama3.1",
            system_prompt=system_prompt,
            messages=messages,
        )
    elif provider == "custom":
        if not base_url:
            raise LLMProviderError(
                "Para usar um Provedor Customizado, informe a URL do endpoint (ex: https://.../v1/chat/completions)."
            )
        endpoint = base_url.rstrip("/")
        if not endpoint.endswith("/chat/completions"):
            if endpoint.endswith("/v1"):
                endpoint += "/chat/completions"
        raw_text = _call_openai_compatible(
            url=endpoint,
            api_key=api_key,
            model=model,
            system_prompt=system_prompt,
            messages=messages,
            use_json_format=False,
        )
    else:
        raise LLMProviderError(f"Provedor desconhecido: {provider}")

    parsed = extract_json_from_text(raw_text)
    if fallback_used and isinstance(parsed, dict):
        parsed["_fallback_model"] = fallback_used
    return parsed


GEMINI_FALLBACK_ORDER = [
    "gemini-3.8-flash",
    "gemini-3.5-flash-lite",
    "gemini-3.5-flash",
    "gemini-2.5-flash",
    "gemini-2.0-flash",
]

RETRYABLE_HTTP_CODES = {408, 429, 500, 502, 503, 504}


def _is_transient_gemini_error(code: int, message: str) -> bool:
    if code in RETRYABLE_HTTP_CODES:
        return True
    low = (message or "").lower()
    return any(
        tok in low
        for tok in ("high demand", "overloaded", "unavailable", "try again", "resource_exhausted", "deadline")
    )


def _call_gemini_with_fallback(
    api_key: str,
    model: str,
    system_prompt: str,
    messages: List[Dict[str, str]],
    media_attachment: Optional[Dict[str, str]] = None,
) -> Tuple[str, str]:
    """
    Executa chamada ao Gemini com:
    1. Timeout enxuto por tentativa (evita travar 90s em conexões presas).
    2. Retry automático com backoff curto em picos momentâneos (503 / timeout).
    3. Fallback automático em cascata para modelos irmãos saudáveis quando o modelo
       escolhido estiver com erro 503 (high demand) ou limite 429!
    """
    candidates_chain = [model] + [m for m in GEMINI_FALLBACK_ORDER if m != model]
    req_timeout = 60 if media_attachment else 38
    last_error: Optional[Exception] = None

    for idx, candidate_model in enumerate(candidates_chain):
        attempts_for_model = 2 if idx == 0 else 1
        for attempt in range(attempts_for_model):
            try:
                text = _call_gemini_once(
                    api_key=api_key,
                    model=candidate_model,
                    system_prompt=system_prompt,
                    messages=messages,
                    media_attachment=media_attachment,
                    timeout_sec=req_timeout,
                )
                return text, candidate_model
            except _RetryableProviderHTTPError as e:
                last_error = LLMProviderError(f"Erro na API do Gemini ({e.code}): {e.msg}")
                if attempt + 1 < attempts_for_model:
                    time.sleep(1.1 + random.uniform(0.1, 0.5))
                    continue
                # Passa imediatamente para o próximo modelo disponível na cascata!
                break
            except _RetryableNetworkError as e:
                last_error = LLMProviderError(str(e))
                if attempt + 1 < attempts_for_model:
                    time.sleep(1.0)
                    continue
                break
            except LLMProviderError as e:
                # Se o modelo específico não existir na chave (404), tenta o próximo da cascata
                if "(404)" in str(e) and idx + 1 < len(candidates_chain):
                    last_error = e
                    break
                raise

    if last_error:
        raise last_error
    raise LLMProviderError("Todos os modelos Gemini estão temporariamente sobrecarregados. Tente novamente em instantes.")


class _RetryableProviderHTTPError(Exception):
    def __init__(self, code: int, msg: str) -> None:
        super().__init__(msg)
        self.code = code
        self.msg = msg


class _RetryableNetworkError(Exception):
    pass


def _call_antigravity(
    model: str,
    system_prompt: str,
    messages: List[Dict[str, str]],
) -> str:
    """
    Integra oficialmente o CVForge aos modelos do Google Antigravity do usuário via:
    1. SDK Python Oficial (`google-antigravity`), caso instalado no ambiente; ou
    2. Antigravity CLI Oficial (`agy --print`), instalado localmente pelo Antigravity.
    """
    conversation_lines: List[str] = []
    for msg in messages:
        role_lbl = "ASSISTENTE" if msg.get("role") in ("assistant", "model") else "USUÁRIO"
        conversation_lines.append(f"[{role_lbl}]:\n{msg.get('content', '')}")

    combined_prompt = (
        f"{system_prompt}\n\n"
        "=== HISTÓRICO RECENTE E MENSAGEM ATUAL ===\n"
        + "\n\n".join(conversation_lines)
        + "\n\nIMPORTANTE: Não execute comandos de terminal nem edite arquivos diretamente. "
        "Responda APENAS com o objeto JSON válido especificado no CONTRATO OBRIGATÓRIO DE SAÍDA."
    )

    # 1. Tenta SDK Python oficial `google-antigravity` se disponível
    try:
        from google.antigravity import Agent, LocalAgentConfig  # type: ignore

        async def _run_sdk() -> str:
            cfg = LocalAgentConfig(system_instructions=system_prompt)
            chunks: List[str] = []
            async with Agent(cfg) as ag_agent:
                resp = await ag_agent.chat("\n\n".join(conversation_lines))
                async for tok in resp:
                    chunks.append(str(tok))
            return "".join(chunks)

        out_sdk = asyncio.run(_run_sdk())
        if out_sdk.strip():
            return out_sdk
    except ImportError:
        pass
    except Exception:
        pass

    # 2. Usa a CLI oficial `agy` (`agy --print`)
    agy_bin = _find_agy_binary()
    if not agy_bin:
        raise LLMProviderError(
            "O binário 'agy' (Antigravity CLI) não foi encontrado no sistema nem o pacote 'google-antigravity'. "
            "Instale a CLI pelo Antigravity ou execute 'pip install google-antigravity'."
        )

    if len(combined_prompt.encode("utf-8")) > 110_000:
        combined_prompt = combined_prompt[:95_000]

    cmd = [
        agy_bin,
        "--disable-slash-commands",
        "--output-format=text",
    ]
    clean_model = (model or "").strip()
    if clean_model and clean_model.lower() not in ("default", "auto"):
        cmd.append(f"--model={clean_model}")
    cmd.append(f"--print={combined_prompt}")

    with tempfile.TemporaryDirectory() as isolated_dir:
        try:
            res = subprocess.run(
                cmd,
                cwd=isolated_dir,
                stdin=subprocess.DEVNULL,
                capture_output=True,
                text=True,
                timeout=120,
            )
        except subprocess.TimeoutExpired as e:
            raise LLMProviderError(
                "A resposta via Antigravity CLI excedeu o tempo limite (120s). Tente selecionar o modelo 'flash' ou 'gemini-4-hydrogen'."
            ) from e

    stdout_str = (res.stdout or "").strip()
    stderr_str = (res.stderr or "").strip()

    if res.returncode != 0 or not stdout_str:
        low_err = (stderr_str + " " + stdout_str).lower()
        if any(k in low_err for k in ("login", "auth", "unauthenticated", "sign in", "credentials")):
            raise LLMProviderError(
                "Sua CLI do Antigravity ('agy') precisa de login inicial. "
                "Abra seu terminal uma única vez, digite 'agy' para autenticar sua conta e depois volte ao CVForge!"
            )
        detail = stderr_str.splitlines()[-1] if stderr_str else "sem saída retornada"
        raise LLMProviderError(
            f"Não foi possível obter resposta do Antigravity CLI ({detail}). "
            "Verifique no terminal se o comando 'agy -p \"Oi\"' responde normalmente."
        )

    return stdout_str


def _call_gemini_once(
    api_key: str,
    model: str,
    system_prompt: str,
    messages: List[Dict[str, str]],
    media_attachment: Optional[Dict[str, str]] = None,
    timeout_sec: int = 38,
) -> str:
    url = f"https://generativelanguage.googleapis.com/v1beta/models/{model}:generateContent?key={api_key}"

    contents: List[Dict[str, Any]] = []
    for msg in messages:
        role = "model" if msg.get("role") in ("assistant", "model") else "user"
        contents.append({
            "role": role,
            "parts": [{"text": msg.get("content", "")}],
        })

    if not contents:
        contents.append({"role": "user", "parts": [{"text": "Olá"}]})

    if media_attachment and media_attachment.get("base64") and media_attachment.get("mime_type"):
        contents[-1]["parts"].append({
            "inline_data": {
                "mime_type": media_attachment["mime_type"],
                "data": media_attachment["base64"],
            }
        })

    payload: Dict[str, Any] = {
        "system_instruction": {
            "parts": [{"text": system_prompt}],
        },
        "contents": contents,
        "generationConfig": {
            "temperature": 0.35,
            "maxOutputTokens": 8192,
            "responseMimeType": "application/json",
        },
    }

    req = urllib.request.Request(
        url,
        data=json.dumps(payload).encode("utf-8"),
        headers={"Content-Type": "application/json"},
        method="POST",
    )
    try:
        with urllib.request.urlopen(req, timeout=timeout_sec) as resp:
            body = json.loads(resp.read().decode("utf-8"))
    except urllib.error.HTTPError as e:
        err_body = e.read().decode("utf-8", errors="replace")
        try:
            err_json = json.loads(err_body)
            msg = err_json.get("error", {}).get("message", err_body)
        except Exception:
            msg = err_body
        if _is_transient_gemini_error(e.code, msg):
            raise _RetryableProviderHTTPError(e.code, msg) from e
        raise LLMProviderError(f"Erro na API do Gemini ({e.code}): {msg}") from e
    except (TimeoutError, socket.timeout) as e:
        raise _RetryableNetworkError(f"Tempo limite excedido no modelo {model} ({timeout_sec}s).") from e
    except urllib.error.URLError as e:
        if isinstance(getattr(e, "reason", None), (TimeoutError, socket.timeout)):
            raise _RetryableNetworkError(f"Tempo limite de conexão no modelo {model}.") from e
        raise LLMProviderError(f"Falha de conexão com a API do Gemini: {e.reason}") from e

    candidates = body.get("candidates") or []
    if not candidates:
        raise LLMProviderError("O Gemini não retornou resposta (verifique o modelo ou filtros).")
    parts = candidates[0].get("content", {}).get("parts") or []
    return "\n".join(p.get("text", "") for p in parts if "text" in p)


def _call_anthropic(
    api_key: str,
    model: str,
    system_prompt: str,
    messages: List[Dict[str, str]],
    media_attachment: Optional[Dict[str, str]] = None,
) -> str:
    """Conector nativo para a API da Anthropic (Claude) com suporte a imagens e PDFs."""
    url = "https://api.anthropic.com/v1/messages"
    anth_messages: List[Dict[str, Any]] = []

    for msg in messages:
        role = "assistant" if msg.get("role") in ("assistant", "model") else "user"
        content_text = msg.get("content", "") or "..."
        if anth_messages and anth_messages[-1]["role"] == role:
            anth_messages[-1]["content"][0]["text"] += "\n\n" + content_text
        else:
            anth_messages.append({
                "role": role,
                "content": [{"type": "text", "text": content_text}],
            })

    if not anth_messages or anth_messages[0]["role"] != "user":
        anth_messages.insert(0, {"role": "user", "content": [{"type": "text", "text": "Olá"}]})

    if media_attachment and media_attachment.get("base64") and media_attachment.get("mime_type"):
        mime = media_attachment["mime_type"].lower()
        b64 = media_attachment["base64"]
        if "pdf" in mime:
            anth_messages[-1]["content"].append({
                "type": "document",
                "source": {"type": "base64", "media_type": "application/pdf", "data": b64},
            })
        elif mime.startswith("image/"):
            anth_messages[-1]["content"].append({
                "type": "image",
                "source": {"type": "base64", "media_type": mime, "data": b64},
            })

    payload = {
        "model": model,
        "max_tokens": 8192,
        "temperature": 0.35,
        "system": system_prompt,
        "messages": anth_messages,
    }

    last_err: Optional[Exception] = None
    for attempt in range(2):
        req = urllib.request.Request(
            url,
            data=json.dumps(payload).encode("utf-8"),
            headers={
                "Content-Type": "application/json",
                "x-api-key": api_key,
                "anthropic-version": "2023-06-01",
            },
            method="POST",
        )
        try:
            with urllib.request.urlopen(req, timeout=55) as resp:
                body = json.loads(resp.read().decode("utf-8"))
                blocks = body.get("content") or []
                return "\n".join(b.get("text", "") for b in blocks if b.get("type") == "text")
        except urllib.error.HTTPError as e:
            err_body = e.read().decode("utf-8", errors="replace")
            last_err = LLMProviderError(f"Erro na API da Anthropic/Claude ({e.code}): {err_body}")
            if e.code in RETRYABLE_HTTP_CODES and attempt == 0:
                time.sleep(1.3)
                continue
            raise last_err from e
        except (TimeoutError, socket.timeout, urllib.error.URLError) as e:
            last_err = LLMProviderError(f"Tempo limite ou falha de conexão com a Anthropic: {e}")
            if attempt == 0:
                time.sleep(1.2)
                continue
            raise last_err from e
    raise last_err or LLMProviderError("Falha ao comunicar com a Anthropic.")


def _call_openai_compatible(
    url: str,
    api_key: str,
    model: str,
    system_prompt: str,
    messages: List[Dict[str, str]],
    use_json_format: bool = True,
) -> str:
    oa_messages = [{"role": "system", "content": system_prompt}]
    for msg in messages:
        role = "assistant" if msg.get("role") in ("assistant", "model") else "user"
        oa_messages.append({"role": role, "content": msg.get("content", "")})

    payload: Dict[str, Any] = {
        "model": model,
        "messages": oa_messages,
        "temperature": 0.35,
    }
    if use_json_format:
        payload["response_format"] = {"type": "json_object"}

    headers = {
        "Content-Type": "application/json",
        "HTTP-Referer": "http://localhost:8765",
        "X-Title": "CVForge AI Agent",
    }
    if api_key:
        headers["Authorization"] = f"Bearer {api_key}"

    last_err: Optional[Exception] = None
    for attempt in range(2):
        req = urllib.request.Request(
            url,
            data=json.dumps(payload).encode("utf-8"),
            headers=headers,
            method="POST",
        )
        try:
            with urllib.request.urlopen(req, timeout=50) as resp:
                body = json.loads(resp.read().decode("utf-8"))
                return body["choices"][0]["message"]["content"]
        except urllib.error.HTTPError as e:
            err_body = e.read().decode("utf-8", errors="replace")
            last_err = LLMProviderError(f"Erro na API ({e.code}): {err_body}")
            if e.code in RETRYABLE_HTTP_CODES and attempt == 0:
                time.sleep(1.3)
                continue
            raise last_err from e
        except (TimeoutError, socket.timeout, urllib.error.URLError) as e:
            last_err = LLMProviderError(f"Tempo limite ou falha de conexão com o provedor: {e}")
            if attempt == 0:
                time.sleep(1.2)
                continue
            raise last_err from e
    raise last_err or LLMProviderError("Falha ao comunicar com o provedor.")


def _call_ollama(
    base_url: str,
    model: str,
    system_prompt: str,
    messages: List[Dict[str, str]],
) -> str:
    url = f"{base_url}/api/chat"
    ol_messages = [{"role": "system", "content": system_prompt}]
    for msg in messages:
        role = "assistant" if msg.get("role") in ("assistant", "model") else "user"
        ol_messages.append({"role": role, "content": msg.get("content", "")})

    payload = {
        "model": model,
        "messages": ol_messages,
        "stream": False,
        "format": "json",
    }
    req = urllib.request.Request(
        url,
        data=json.dumps(payload).encode("utf-8"),
        headers={"Content-Type": "application/json"},
        method="POST",
    )
    try:
        with urllib.request.urlopen(req, timeout=120) as resp:
            body = json.loads(resp.read().decode("utf-8"))
            return body.get("message", {}).get("content", "{}")
    except Exception as e:
        raise LLMProviderError(f"Erro ao conectar ao Ollama em {base_url}: {e}") from e
