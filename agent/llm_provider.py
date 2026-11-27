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


def extract_json_from_text(text: str) -> Dict[str, Any]:
    """
    Extrai o bloco JSON da resposta do modelo mesmo se vier envolto em ```json ... ```.
    Conceito de Agente: Output Parsing Resiliente.
    """
    cleaned = text.strip()
    try:
        return json.loads(cleaned)
    except Exception:
        pass

    fence_match = re.search(r"```(?:json)?\s*(\{.*?\})\s*```", cleaned, flags=re.DOTALL)
    if fence_match:
        try:
            return json.loads(fence_match.group(1))
        except Exception:
            pass

    start = cleaned.find("{")
    end = cleaned.rfind("}")
    if start != -1 and end != -1 and end > start:
        candidate = cleaned[start : end + 1]
        try:
            return json.loads(candidate)
        except Exception:
            pass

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


def call_llm_json(
    config: Dict[str, Any],
    system_prompt: str,
    messages: List[Dict[str, str]],
    media_attachment: Optional[Dict[str, str]] = None,
) -> Dict[str, Any]:
    """
    Chama o provedor configurado pelo usuário (Gemini, OpenAI ou Ollama)
    usando apenas biblioteca padrão Python (urllib) para ter zero risco de
    incompatibilidade com qualquer versão do Python (incluindo Python 3.14+).
    """
    provider = (config.get("provider") or "gemini").lower().strip()
    model = (config.get("model") or "gemini-3.5-flash").strip()
    api_key = (config.get("api_key") or "").strip()

    if provider in ("gemini", "openai") and not api_key:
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
    elif provider == "openai":
        raw_text = _call_openai_compatible(
            url="https://api.openai.com/v1/chat/completions",
            api_key=api_key,
            model=model or "gpt-4o-mini",
            system_prompt=system_prompt,
            messages=messages,
        )
    elif provider == "ollama":
        base_url = (config.get("base_url") or "http://localhost:11434").rstrip("/")
        raw_text = _call_ollama(
            base_url=base_url,
            model=model or "llama3.1",
            system_prompt=system_prompt,
            messages=messages,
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


def _call_openai_compatible(
    url: str,
    api_key: str,
    model: str,
    system_prompt: str,
    messages: List[Dict[str, str]],
) -> str:
    oa_messages = [{"role": "system", "content": system_prompt}]
    for msg in messages:
        role = "assistant" if msg.get("role") in ("assistant", "model") else "user"
        oa_messages.append({"role": role, "content": msg.get("content", "")})

    payload = {
        "model": model,
        "messages": oa_messages,
        "temperature": 0.35,
        "response_format": {"type": "json_object"},
    }
    req = urllib.request.Request(
        url,
        data=json.dumps(payload).encode("utf-8"),
        headers={
            "Content-Type": "application/json",
            "Authorization": f"Bearer {api_key}",
        },
        method="POST",
    )
    try:
        with urllib.request.urlopen(req, timeout=90) as resp:
            body = json.loads(resp.read().decode("utf-8"))
            return body["choices"][0]["message"]["content"]
    except urllib.error.HTTPError as e:
        err_body = e.read().decode("utf-8", errors="replace")
        raise LLMProviderError(f"Erro na API OpenAI ({e.code}): {err_body}") from e
    except urllib.error.URLError as e:
        raise LLMProviderError(f"Falha de conexão com OpenAI: {e.reason}") from e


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
