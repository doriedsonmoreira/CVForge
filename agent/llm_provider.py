"""
Módulo 1.2: Conector Universal de IA — BYOK (Bring Your Own Key)
----------------------------------------------------------------
CONCEITO DE AGENTE DE IA:
Para que o seu Agente seja independente de um único fornecedor e permita que
qualquer pessoa conecte a própria conta de IA (Gemini, OpenAI ou Ollama local),
criamos uma camada adaptadora (LLM Provider Adapter).

O Agente envia sempre:
- system_prompt (A personalidade, regras STAR/XYZ e estado da memória)
- messages (O histórico da conversa ou tarefa atual)
- optional image/pdf bytes (Para quando você subir um print de um currículo novo
  para o Agente aprender um formato novo!)

E recebe um JSON estruturado limpo.
"""

from __future__ import annotations
import base64
import json
import re
import urllib.error
import urllib.request
from typing import Any, Dict, List, Optional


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


def list_available_models(config: Dict[str, Any]) -> List[Dict[str, str]]:
    """
    Consulta a API do provedor (ex: Google AI Studio) para listar os modelos
    reais que a chave de API do usuário suporta usar com generateContent.
    """
    provider = (config.get("provider") or "gemini").lower().strip()
    api_key = (config.get("api_key") or "").strip()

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

    if provider not in ("ollama", "custom") and not api_key:
        raise LLMProviderError(
            f"Sua chave de API ({provider.upper()}) ainda não foi configurada. "
            "Clique no botão '⚙️ Configurar IA (BYOK)' no topo da janela e cole sua API Key!"
        )

    if provider == "gemini":
        raw_text = _call_gemini(
            api_key=api_key,
            model=model,
            system_prompt=system_prompt,
            messages=messages,
            media_attachment=media_attachment,
        )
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

    return extract_json_from_text(raw_text)


def _call_gemini(
    api_key: str,
    model: str,
    system_prompt: str,
    messages: List[Dict[str, str]],
    media_attachment: Optional[Dict[str, str]] = None,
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
        with urllib.request.urlopen(req, timeout=90) as resp:
            body = json.loads(resp.read().decode("utf-8"))
    except urllib.error.HTTPError as e:
        err_body = e.read().decode("utf-8", errors="replace")
        try:
            err_json = json.loads(err_body)
            msg = err_json.get("error", {}).get("message", err_body)
        except Exception:
            msg = err_body
        raise LLMProviderError(f"Erro na API do Gemini ({e.code}): {msg}") from e
    except urllib.error.URLError as e:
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
        with urllib.request.urlopen(req, timeout=90) as resp:
            body = json.loads(resp.read().decode("utf-8"))
            blocks = body.get("content") or []
            return "\n".join(b.get("text", "") for b in blocks if b.get("type") == "text")
    except urllib.error.HTTPError as e:
        err_body = e.read().decode("utf-8", errors="replace")
        raise LLMProviderError(f"Erro na API da Anthropic/Claude ({e.code}): {err_body}") from e
    except urllib.error.URLError as e:
        raise LLMProviderError(f"Falha de conexão com a Anthropic: {e.reason}") from e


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

    req = urllib.request.Request(
        url,
        data=json.dumps(payload).encode("utf-8"),
        headers=headers,
        method="POST",
    )
    try:
        with urllib.request.urlopen(req, timeout=90) as resp:
            body = json.loads(resp.read().decode("utf-8"))
            return body["choices"][0]["message"]["content"]
    except urllib.error.HTTPError as e:
        err_body = e.read().decode("utf-8", errors="replace")
        raise LLMProviderError(f"Erro na API ({e.code}): {err_body}") from e
    except urllib.error.URLError as e:
        raise LLMProviderError(f"Falha de conexão com o provedor: {e.reason}") from e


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
