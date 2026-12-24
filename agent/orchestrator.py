"""
Módulo 2.2: O Orquestrador do Agente (agent/orchestrator.py)
------------------------------------------------------------
CONCEITO DE AGENTE DE IA:
O Orquestrador é o "Loop de Execução" (Runtime) do Agente. Ele:
1. Recebe o input do usuário (mensagem de chat, arquivo PDF/Imagem de currículo
   ou descrição de vaga).
2. Carrega a Memória de Longo Prazo (`master_profile.json` e `guidelines.json`).
3. Monta o contexto cognitivo (`build_system_prompt`).
4. Chama o motor LLM escolhido via BYOK (`call_llm_json`).
5. Executa as "Tools / State Updates" retornadas pelo LLM:
   - Salva atualizações no `Master Profile` (Memória Evolutiva)
   - Salva novos ensinamentos em `guidelines.json`
   - Salva o currículo adaptado da vaga atual
6. Devolve o estado atualizado para a interface Desktop.
"""

from __future__ import annotations
import base64
import json
import re
import subprocess
import tempfile
from datetime import datetime
import hashlib
from pathlib import Path
from typing import Any, Dict, List, Optional

from agent.llm_provider import LLMProviderError, call_llm_json
from agent.prompts import build_system_prompt
from agent.speech_transcriber import get_speech_status
from agent.schemas import (
    CHAT_HISTORY_PATH,
    TAILORED_DIR,
    get_config,
    get_guidelines,
    get_master_profile,
    load_json,
    normalize_cv_dict,
    save_guidelines,
    save_json,
    save_master_profile,
)


def sanitize_agent_reply(reply_text: str) -> str:
    """Remove qualquer JSON bruto de currículo que o LLM tente infiltrar dentro de `reply`."""
    cleaned = str(reply_text or "").strip()
    if not cleaned:
        return "Pronto! Atualizei as informações."

    cv_keys = (
        '"header"',
        '"updated_master_profile"',
        '"updated_tailored_cv"',
        '"section_order"',
        '"contact_line_1"',
        '"experiences"',
    )

    if cleaned.startswith("{") and any(k in cleaned for k in cv_keys):
        try:
            nested = json.loads(cleaned, strict=False)
            if isinstance(nested, dict):
                inner_reply = str(nested.get("reply") or "").strip()
                if inner_reply and not inner_reply.startswith("{"):
                    cleaned = inner_reply
                else:
                    return "Pronto! Atualizei as informações diretamente no currículo ao lado."
        except Exception:
            m = re.search(r'"reply"\s*:\s*"((?:\\.|[^"\\])*)', cleaned, flags=re.DOTALL)
            if m and m.group(1).strip():
                cleaned = (
                    m.group(1)
                    .replace("\\n", "\n")
                    .replace('\\"', '"')
                    .replace("\\\\", "\\")
                    .strip()
                )
            else:
                return "Pronto! Atualizei as informações diretamente no currículo ao lado."

    def _strip_cv_fence(match: re.Match[str]) -> str:
        block = match.group(1) or ""
        if any(k in block for k in cv_keys):
            return ""
        return match.group(0)

    cleaned = re.sub(r"```(?:json)?\s*([\s\S]*?)```", _strip_cv_fence, cleaned, flags=re.IGNORECASE).strip()
    return cleaned or "Pronto! Atualizei as informações diretamente no currículo ao lado."


def extract_text_from_pdf_bytes(pdf_bytes: bytes) -> str:
    """
    Tenta extrair texto localmente caso `pdftotext` esteja disponível no Linux;
    caso contrário (ou em complemento), enviamos o próprio PDF em base64 direto
    para a visão multimodal do Gemini!
    """
    try:
        with tempfile.NamedTemporaryFile(suffix=".pdf", delete=True) as tmp:
            tmp.write(pdf_bytes)
            tmp.flush()
            res = subprocess.run(
                ["pdftotext", tmp.name, "-"],
                capture_output=True,
                text=True,
                timeout=10,
            )
            if res.returncode == 0 and res.stdout.strip():
                return res.stdout.strip()
    except Exception:
        pass
    return ""


def compute_server_build_hash() -> str:
    """Calcula hash do código Python atual para detectar e reiniciar servidores antigos automaticamente."""
    root = Path(__file__).resolve().parent.parent
    h = hashlib.sha256()
    targets = [root / "app.py"] + sorted((root / "agent").glob("*.py"))
    for p in targets:
        if p.is_file():
            h.update(p.name.encode("utf-8"))
            h.update(p.read_bytes())
    return h.hexdigest()[:12]


SERVER_BUILD_HASH = compute_server_build_hash()


def get_app_state() -> Dict[str, Any]:
    """Retorna todo o estado atual do Agente para a interface Desktop (mascarando a API Key)."""
    config = get_config()
    masked_config = dict(config)
    masked_config["has_api_key"] = bool(config.get("api_key"))
    masked_config.pop("api_key", None)

    history_data = load_json(
        CHAT_HISTORY_PATH,
        {
            "master_chat": [],
            "job_chat": [],
            "last_job_analysis": None,
            "active_tailored_cv": None,
        },
    )
    return {
        "server_version": SERVER_BUILD_HASH,
        "config": masked_config,
        "master_profile": get_master_profile(),
        "guidelines": get_guidelines(),
        "chat_history": history_data,
        "speech": get_speech_status(),
    }


def reset_chat_history(scope: str = "all") -> Dict[str, Any]:
    history_data = load_json(
        CHAT_HISTORY_PATH,
        {
            "master_chat": [],
            "job_chat": [],
            "last_job_analysis": None,
            "active_tailored_cv": None,
        },
    )
    if scope in ("all", "master"):
        history_data["master_chat"] = []
    if scope in ("all", "job"):
        history_data["job_chat"] = []
        history_data["last_job_analysis"] = None
        history_data["active_tailored_cv"] = None
    save_json(CHAT_HISTORY_PATH, history_data)
    return get_app_state()


def run_agent_turn(
    mode: str,
    user_message: str,
    attachment_base64: Optional[str] = None,
    attachment_mime: Optional[str] = None,
    attachment_name: Optional[str] = None,
) -> Dict[str, Any]:
    """
    Executa um turno completo do Agente CVForge.
    Modos suportados:
    - 'master_builder': Construção/entrevista do Currículo Mestre (do zero ou importando CV antigo)
    - 'add_item': Entrevista focada para adicionar um novo Projeto ou Experiência recém-concluída
    - 'job_tailor': Análise de vaga, perguntas de lacunas, retroalimentação do Master Profile e CV adaptado
    - 'learn_reference': Aprender novo currículo/formato de referência e salvar no Playbook
    """
    config = get_config()
    master_profile = get_master_profile()
    guidelines = get_guidelines()
    history_data = load_json(
        CHAT_HISTORY_PATH,
        {
            "master_chat": [],
            "job_chat": [],
            "last_job_analysis": None,
            "active_tailored_cv": None,
        },
    )

    chat_key = "job_chat" if mode == "job_tailor" else "master_chat"
    chat_list: List[Dict[str, str]] = history_data.get(chat_key) or []

    media_attachment: Optional[Dict[str, str]] = None
    enriched_user_message = user_message.strip()

    if attachment_base64 and attachment_mime:
        if "pdf" in attachment_mime.lower():
            try:
                raw_bytes = base64.b64decode(attachment_base64)
                extracted_text = extract_text_from_pdf_bytes(raw_bytes)
                if extracted_text:
                    enriched_user_message += (
                        f"\n\n[CONTEÚDO EXTRAÍDO DO PDF '{attachment_name or 'curriculo.pdf'}']:\n"
                        f"{extracted_text}"
                    )
            except Exception:
                pass
        media_attachment = {
            "base64": attachment_base64,
            "mime_type": attachment_mime,
        }

    system_prompt = build_system_prompt(
        mode=mode,
        master_profile=master_profile,
        guidelines=guidelines,
        active_tailored_cv=history_data.get("active_tailored_cv"),
        last_job_analysis=history_data.get("last_job_analysis"),
    )

    recent_context = chat_list[-12:] + [{"role": "user", "content": enriched_user_message}]

    llm_result = call_llm_json(
        config=config,
        system_prompt=system_prompt,
        messages=recent_context,
        media_attachment=media_attachment,
    )

    bare_cv = llm_result.get("_bare_cv_object")
    if isinstance(bare_cv, dict) and bare_cv.get("header"):
        if mode == "job_tailor" and not llm_result.get("updated_tailored_cv"):
            llm_result["updated_tailored_cv"] = bare_cv
        elif not llm_result.get("updated_master_profile"):
            llm_result["updated_master_profile"] = bare_cv

    reply_text = sanitize_agent_reply(
        str(llm_result.get("reply") or "Pronto! Atualizei as informações.")
    )
    agent_thought = str(llm_result.get("agent_thought") or "").strip()

    memory_actions: List[str] = []
    if llm_result.get("_fallback_model"):
        memory_actions.append(f"Anti-503 ativo: respondido via {llm_result['_fallback_model']}")

    # 1. Verifica se o Agente atualizou o Master Profile (Inclusive Retroalimentação em vagas!)
    updated_master = llm_result.get("updated_master_profile")
    if isinstance(updated_master, dict) and updated_master.get("header"):
        if "layout_settings" not in updated_master and isinstance(master_profile.get("layout_settings"), dict):
            updated_master["layout_settings"] = master_profile["layout_settings"]
        master_profile = save_master_profile(updated_master)
        memory_actions.append("Master Profile atualizado na memória permanente")

    # 2. Verifica se o Agente gerou ou atualizou o Currículo Adaptado para a Vaga
    updated_tailored = llm_result.get("updated_tailored_cv")
    if isinstance(updated_tailored, dict) and updated_tailored.get("header"):
        prev_tailored = history_data.get("active_tailored_cv") or {}
        if "layout_settings" not in updated_tailored:
            inherited_layout = prev_tailored.get("layout_settings") or master_profile.get("layout_settings")
            if isinstance(inherited_layout, dict):
                updated_tailored["layout_settings"] = inherited_layout
        normalized_tailored = normalize_cv_dict(updated_tailored)
        history_data["active_tailored_cv"] = normalized_tailored
        _save_tailored_snapshot(normalized_tailored, llm_result.get("job_analysis"))
        memory_actions.append("Currículo adaptado para a vaga atualizado no Live Preview")

    # 3. Verifica se o Agente retornou uma Análise de Vaga (Gap Analysis)
    job_analysis = llm_result.get("job_analysis")
    if isinstance(job_analysis, dict):
        history_data["last_job_analysis"] = job_analysis
        memory_actions.append(f"Diagnóstico da vaga calculado (Match: {job_analysis.get('match_score', '?')}%)")

    # 4. Verifica se o Agente aprendeu uma nova Diretriz/Referência para o Playbook
    learned_guideline = llm_result.get("learned_guideline")
    if isinstance(learned_guideline, dict) and learned_guideline.get("rule"):
        custom_refs = guidelines.get("custom_references") or []
        custom_refs.append({
            "source": learned_guideline.get("source") or "Nova Referência",
            "rule": learned_guideline.get("rule"),
            "good_bullet_example": learned_guideline.get("good_bullet_example") or "",
            "tech_stack_example": learned_guideline.get("tech_stack_example") or "",
            "added_at": datetime.now().strftime("%Y-%m-%d %H:%M"),
        })
        guidelines["custom_references"] = custom_refs
        if learned_guideline.get("rule") not in guidelines.get("core_rules", []):
            guidelines.setdefault("core_rules", []).append(learned_guideline["rule"])
        save_guidelines(guidelines)
        memory_actions.append("Novo ensinamento adicionado ao Playbook do Agente")

    display_user_msg = user_message.strip()
    if attachment_name:
        display_user_msg = f"📎 [{attachment_name}] {display_user_msg}".strip()

    chat_list.append({"role": "user", "content": display_user_msg})
    chat_list.append({
        "role": "assistant",
        "content": reply_text,
        "thought": agent_thought,
        "actions": memory_actions,
        "mode": mode,
    })
    history_data[chat_key] = chat_list
    save_json(CHAT_HISTORY_PATH, history_data)

    state = get_app_state()
    state["last_turn"] = {
        "reply": reply_text,
        "thought": agent_thought,
        "actions": memory_actions,
    }
    return state


def _save_tailored_snapshot(cv_data: Dict[str, Any], job_analysis: Optional[Dict[str, Any]]) -> None:
    TAILORED_DIR.mkdir(parents=True, exist_ok=True)
    title = "vaga"
    if isinstance(job_analysis, dict) and job_analysis.get("job_title"):
        raw_title = str(job_analysis["job_title"]).lower()
        title = "".join(c if c.isalnum() else "_" for c in raw_title).strip("_")[:40] or "vaga"
    stamp = datetime.now().strftime("%Y%m%d_%H%M%S")
    path = TAILORED_DIR / f"cv_{title}_{stamp}.json"
    save_json(path, {"cv": cv_data, "job_analysis": job_analysis})
