"""
Módulo 1: Memória Estruturada e Schemas do Agente (CVForge)
-----------------------------------------------------------
CONCEITO DE AGENTE DE IA:
Um agente não guarda memórias como um texto solto bagunçado. Ele usa um
"Schema Estruturado" (a Fonte da Verdade) para armazenar:
1. O Perfil Mestre (MasterProfile) estruturado com a fórmula XYZ do Google + Tech Stack.
2. As Diretrizes e Ensinamentos Dinâmicos (AgentGuidelines) que podem evoluir
   quando você adiciona novos currículos de referência.
3. O Formato de Resposta Estruturada do Agente (AgentTurnResponse), que permite
   ao LLM conversar com você E atualizar a memória ao mesmo tempo (Tool/State Update).
"""

from __future__ import annotations
import json
import os
from pathlib import Path
from typing import Any, Dict, List, Optional

DATA_DIR = Path(__file__).resolve().parent.parent / "data"
TAILORED_DIR = DATA_DIR / "tailored_cvs"
MASTER_PROFILE_PATH = DATA_DIR / "master_profile.json"
GUIDELINES_PATH = DATA_DIR / "guidelines.json"
CONFIG_PATH = DATA_DIR / "config.json"
CHAT_HISTORY_PATH = DATA_DIR / "chat_history.json"


DEFAULT_LAYOUT_SETTINGS: Dict[str, float] = {
    "font_pt": 10.0,
    "margin_y_mm": 14.0,
    "margin_x_mm": 16.0,
    "line_spacing": 1.38,
}


def normalize_layout_settings(raw: Any) -> Dict[str, float]:
    out = dict(DEFAULT_LAYOUT_SETTINGS)
    if not isinstance(raw, dict):
        return out
    bounds = {
        "font_pt": (8.0, 12.0),
        "margin_y_mm": (6.0, 25.0),
        "margin_x_mm": (8.0, 26.0),
        "line_spacing": (1.12, 1.60),
    }
    for key, (lo, hi) in bounds.items():
        if key in raw and raw[key] is not None:
            try:
                val = float(raw[key])
                out[key] = round(max(lo, min(hi, val)), 2)
            except (TypeError, ValueError):
                pass
    return out


DEFAULT_MASTER_PROFILE: Dict[str, Any] = {
    "header": {
        "full_name": "Seu Nome Completo",
        "target_role": "Software Engineer",
        "email": "seu.email@exemplo.com",
        "location": "Brasil (Remoto)",
        "linkedin": "linkedin.com/in/seu-perfil",
        "github": "github.com/seu-usuario",
        "phone": "+55 (11) 99999-9999",
        "contact_line_1": "Email: seu.email@exemplo.com | Brasil (Remoto) | Contato: +55 (11) 99999-9999",
        "contact_line_2": "LinkedIn: linkedin.com/in/seu-perfil | GitHub: github.com/seu-usuario",
    },
    "summary": {
        "enabled": False,
        "text": "",
    },
    "experiences": [
        {
            "id": "exp-exemplo-1",
            "role": "Software Engineer",
            "company": "Empresa Exemplo (Edite ou inicie entrevista com o Agente)",
            "period": "Janeiro 2025 - Presente",
            "bullets": [
                "Reduziu a latência de processamento de requisições em 35% ao refatorar consultas críticas no banco de dados e implementar cache com Redis, melhorando a experiência em endpoints de alto tráfego.",
                "Automatizou o fluxo de validação e deploy contínuo utilizando GitHub Actions e Docker, eliminando etapas manuais de publicação e reduzindo falhas em produção.",
            ],
            "tech_stack": ["Python", "FastAPI", "PostgreSQL", "Redis", "Docker", "GitHub Actions"],
        }
    ],
    "projects": [
        {
            "id": "proj-cvforge",
            "name": "CVForge — AI Agent for ATS Resume Engineering",
            "role_or_context": "Projeto Autoral / Open Source",
            "period": "Janeiro 2026 - Março 2026",
            "bullets": [
                "Reduziu o tempo de adaptação de currículos por vaga de horas para minutos ao construir um Agente de IA local (arquitetura BYOK com Gemini/Claude/OpenAI/Ollama) e memória evolutiva em JSON estruturado com fórmula XYZ.",
                "Garantiu 100% de compatibilidade com robôs ATS em 1 única página A4 ao implementar motor de análise de lacunas (Gap Analysis) e compilação vetorial para PDF via Chromium Headless.",
            ],
            "tech_stack": ["Python", "Google Gemini API", "JSON Schema", "HTML5/CSS3", "Chromium Headless PDF"],
        }
    ],
    "education": [
        {
            "id": "edu-1",
            "degree": "Bacharelado em Engenharia de Software",
            "institution": "Sua Instituição de Ensino",
            "period": "Julho 2028",
            "details": "Disciplinas Relevantes: Estruturas de Dados, Algoritmos, Arquitetura de Software, Banco de Dados",
        }
    ],
    "language_line": "Inglês: Nível A2",
    "section_order": ["summary", "experiences", "projects", "education"],
    "layout_settings": dict(DEFAULT_LAYOUT_SETTINGS),
    "raw_notes": [],
}


DEFAULT_GUIDELINES: Dict[str, Any] = {
    "active_template": "ats_xyz",
    "core_rules": [
        "LIMITE ESTRITO DE 1 PÁGINA (ONE-PAGE RESUME): O currículo NUNCA pode passar de 1 única folha A4. Selecione apenas as experiências e projetos de maior impacto (com 2 a 3 bullets concisos de até 2 linhas cada) para caber perfeitamente em uma página.",
        "Preferir sempre bullet points objetivos (2 a 3 por experiência/projeto) em vez de parágrafos longos.",
        "OBRIGAÇÃO ABSOLUTA DO FORMATO XYZ DO GOOGLE EM 100% DOS BULLETS (ORDEM ESTRITA X → Y → Z): Todo bullet point DEVE começar com [Verbo de ação de impacto + Resultado/Objetivo atingido (X)] + [Medido por métrica, escala real de impacto ou contexto prático honesto (Y)] + [Explicando exatamente COMO resolveu e com qual TECNOLOGIA específica (Z)]. Proibido abrir bullets pela tarefa ou ferramenta (ex: 'Desenvolveu...', 'Construiu...', 'Criou...', 'Participou de...', 'Responsável por...').",
        "NUNCA inventar métricas ou tecnologias falsas. Se o usuário não souber uma porcentagem exata, fazer perguntas para estimar escala real (tempo economizado, volume de dados/usuários, eliminação de trabalho manual, frequência da tarefa).",
        "Incluir obrigatoriamente a linha 'Tech Stack:' em itálico logo abaixo dos bullets de cada Experiência e de cada Projeto, listando as tecnologias específicas ligadas àquela entrega.",
        "Não usar seção de Skills solta redundante; as palavras-chave técnicas devem brilhar nos bullets e na linha Tech Stack de cada experiência/projeto.",
        "Manter todas as datas de experiências e projetos no padrão 'Mês Ano - Mês Ano' ou 'Mês Ano - Presente' (ex: 'Janeiro 2026 - Presente') sempre no campo period (alinhado à direita), sem abreviar meses e sem colocar datas dentro do título.",
        "Manter apenas UMA única linha direta para idioma no final do currículo (ex: 'Inglês: Nível A2').",
        "O Resumo Profissional (2 a 3 linhas) é opcional e focado no recrutador humano para dar contexto rápido do profissional quando a vaga pedir.",
    ],
    "few_shot_examples": [
        {
            "source": "Fórmula XYZ do Google (Com métrica exata — ordem estrita X → Y → Z)",
            "bad_bullet": "Desenvolveu API de pagamentos em Python e mexeu no banco de dados PostgreSQL.",
            "good_bullet": "Reduziu a latência de processamento de pagamentos em 40% (elevando a conversão do checkout em 12%) ao redesenhar o schema do banco de dados PostgreSQL e implementar cache com Redis.",
            "tech_stack_line": "Python, Go, PostgreSQL, Redis, Kubernetes, AWS, GraphQL",
        },
        {
            "source": "Fórmula XYZ do Google (Sem porcentagem exata — escala real na ordem X → Y → Z)",
            "bad_bullet": "Construiu um painel de monitoramento em React para a equipe acompanhar erros.",
            "good_bullet": "Acelerou o tempo de resposta a incidentes críticos de produção para uma equipe de 8 engenheiros ao construir um dashboard de monitoramento em tempo real com React, TypeScript e AWS CloudWatch.",
            "tech_stack_line": "TypeScript, React, AWS Lambda, DynamoDB, CloudWatch",
        },
        {
            "source": "Fórmula XYZ do Google (Projeto técnico — contexto prático de impacto na ordem X → Y → Z)",
            "bad_bullet": "Desenvolveu API REST segura em Node.js e TypeScript com PostgreSQL.",
            "good_bullet": "Garantiu privacidade Zero-Knowledge e proteção de ponta a ponta para credenciais sensíveis ao arquitetar uma API REST criptografada em Node.js, TypeScript e PostgreSQL conteinerizada com Docker.",
            "tech_stack_line": "Node.js, TypeScript, PostgreSQL, Docker, JWT",
        },
    ],
    "custom_references": [],
}


DEFAULT_CONFIG: Dict[str, Any] = {
    "provider": "gemini",
    "model": "gemini-3.5-flash",
    "api_key": "",
    "base_url": "http://localhost:11434",
    "language": "pt-BR",
}


def ensure_data_files() -> None:
    """Garante que a pasta data/ e os arquivos JSON de memória existam."""
    DATA_DIR.mkdir(parents=True, exist_ok=True)
    TAILORED_DIR.mkdir(parents=True, exist_ok=True)

    if not MASTER_PROFILE_PATH.exists():
        save_json(MASTER_PROFILE_PATH, DEFAULT_MASTER_PROFILE)
    if not GUIDELINES_PATH.exists():
        save_json(GUIDELINES_PATH, DEFAULT_GUIDELINES)
    if not CONFIG_PATH.exists():
        env_key = os.environ.get("GEMINI_API_KEY", "") or os.environ.get("GOOGLE_API_KEY", "")
        cfg = dict(DEFAULT_CONFIG)
        if env_key:
            cfg["api_key"] = env_key
        save_json(CONFIG_PATH, cfg)
    if not CHAT_HISTORY_PATH.exists():
        save_json(CHAT_HISTORY_PATH, {"master_chat": [], "job_chat": [], "last_job_analysis": None})


def load_json(path: Path, default: Any = None) -> Any:
    ensure_data_files()
    try:
        with open(path, "r", encoding="utf-8") as f:
            return json.load(f)
    except Exception:
        return default


def save_json(path: Path, data: Any) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    with open(path, "w", encoding="utf-8") as f:
        json.dump(data, f, ensure_ascii=False, indent=2)


def get_master_profile() -> Dict[str, Any]:
    return load_json(MASTER_PROFILE_PATH, DEFAULT_MASTER_PROFILE)


def save_master_profile(profile: Dict[str, Any]) -> Dict[str, Any]:
    """Valida e salva o Master Profile garantindo todos os campos esperados."""
    normalized = normalize_cv_dict(profile)
    save_json(MASTER_PROFILE_PATH, normalized)
    return normalized


def normalize_cv_dict(cv: Dict[str, Any]) -> Dict[str, Any]:
    """Garante que o dicionário do currículo nunca quebre a interface ou o gerador de PDF."""
    base = json.loads(json.dumps(DEFAULT_MASTER_PROFILE))
    if not isinstance(cv, dict):
        return base

    header = cv.get("header")
    if isinstance(header, dict):
        for k, v in header.items():
            if v is not None:
                base["header"][k] = str(v).strip()

        # Se contact_line_1 / contact_line_2 não vieram preenchidas, monta no padrão compacto de 2 linhas (Email | Cidade | Tel na linha 1; LinkedIn | GitHub na linha 2)
        if not header.get("contact_line_1"):
            p1 = []
            if base["header"].get("email"):
                p1.append(f"Email: {base['header']['email']}")
            if base["header"].get("location"):
                p1.append(base["header"]["location"])
            if base["header"].get("phone"):
                p1.append(f"Contato: {base['header']['phone']}")
            base["header"]["contact_line_1"] = " | ".join(p1)
        if not header.get("contact_line_2"):
            p2 = []
            if base["header"].get("linkedin"):
                p2.append(f"LinkedIn: {base['header']['linkedin']}")
            if base["header"].get("github"):
                p2.append(f"GitHub: {base['header']['github']}")
            base["header"]["contact_line_2"] = " | ".join(p2)

    summary = cv.get("summary")
    if isinstance(summary, dict):
        base["summary"]["enabled"] = bool(summary.get("enabled", False))
        base["summary"]["text"] = str(summary.get("text", "") or "").strip()

    if isinstance(cv.get("experiences"), list):
        exps = []
        for idx, item in enumerate(cv["experiences"]):
            if not isinstance(item, dict):
                continue
            bullets = [str(b).strip() for b in (item.get("bullets") or []) if str(b).strip()]
            tech_stack = item.get("tech_stack") or []
            if isinstance(tech_stack, str):
                tech_stack = [t.strip() for t in tech_stack.split(",") if t.strip()]
            else:
                tech_stack = [str(t).strip() for t in tech_stack if str(t).strip()]
            exps.append({
                "id": str(item.get("id") or f"exp-{idx+1}"),
                "role": str(item.get("role") or "Cargo").strip(),
                "company": str(item.get("company") or "Empresa").strip(),
                "period": str(item.get("period") or "").strip(),
                "bullets": bullets,
                "tech_stack": tech_stack,
            })
        base["experiences"] = exps

    if isinstance(cv.get("projects"), list):
        projs = []
        for idx, item in enumerate(cv["projects"]):
            if not isinstance(item, dict):
                continue
            bullets = [str(b).strip() for b in (item.get("bullets") or []) if str(b).strip()]
            tech_stack = item.get("tech_stack") or []
            if isinstance(tech_stack, str):
                tech_stack = [t.strip() for t in tech_stack.split(",") if t.strip()]
            else:
                tech_stack = [str(t).strip() for t in tech_stack if str(t).strip()]
            projs.append({
                "id": str(item.get("id") or f"proj-{idx+1}"),
                "name": str(item.get("name") or "Projeto").strip(),
                "role_or_context": str(item.get("role_or_context") or "Projeto").strip(),
                "period": str(item.get("period") or "").strip(),
                "bullets": bullets,
                "tech_stack": tech_stack,
            })
        base["projects"] = projs

    if isinstance(cv.get("education"), list):
        edus = []
        for idx, item in enumerate(cv["education"]):
            if not isinstance(item, dict):
                continue
            edus.append({
                "id": str(item.get("id") or f"edu-{idx+1}"),
                "degree": str(item.get("degree") or "").strip(),
                "institution": str(item.get("institution") or "").strip(),
                "period": str(item.get("period") or "").strip(),
                "details": str(item.get("details") or "").strip(),
            })
        base["education"] = edus

    if "language_line" in cv and cv["language_line"] is not None:
        base["language_line"] = str(cv["language_line"]).strip()

    valid_sections = ["summary", "experiences", "projects", "education"]
    raw_order = cv.get("section_order")
    if isinstance(raw_order, list):
        ordered = [s for s in raw_order if s in valid_sections]
        for s in valid_sections:
            if s not in ordered:
                ordered.append(s)
        base["section_order"] = ordered

    has_explicit_layout = isinstance(cv.get("layout_settings"), dict)
    if has_explicit_layout:
        base["layout_settings"] = normalize_layout_settings(cv.get("layout_settings"))

    if isinstance(cv.get("raw_notes"), list):
        base["raw_notes"] = [str(n) for n in cv["raw_notes"] if str(n).strip()]
        for note in base["raw_notes"]:
            if note.startswith("__LAYOUT_META__:"):
                try:
                    meta = json.loads(note[len("__LAYOUT_META__:") :])
                    if isinstance(meta, dict):
                        if meta.get("contact_line_1"):
                            base["header"]["contact_line_1"] = str(meta["contact_line_1"]).strip()
                        if meta.get("contact_line_2"):
                            base["header"]["contact_line_2"] = str(meta["contact_line_2"]).strip()
                        if isinstance(meta.get("section_order"), list):
                            base["section_order"] = [s for s in meta["section_order"] if s in valid_sections]
                        if not has_explicit_layout and isinstance(meta.get("layout_settings"), dict):
                            base["layout_settings"] = normalize_layout_settings(meta["layout_settings"])
                except Exception:
                    pass

    return base


def get_guidelines() -> Dict[str, Any]:
    return load_json(GUIDELINES_PATH, DEFAULT_GUIDELINES)


def save_guidelines(guidelines: Dict[str, Any]) -> Dict[str, Any]:
    save_json(GUIDELINES_PATH, guidelines)
    return guidelines


def get_config() -> Dict[str, Any]:
    cfg = load_json(CONFIG_PATH, DEFAULT_CONFIG)
    if not cfg.get("api_key"):
        env_key = os.environ.get("GEMINI_API_KEY", "") or os.environ.get("GOOGLE_API_KEY", "")
        if env_key:
            cfg["api_key"] = env_key
    return cfg


def save_config(new_cfg: Dict[str, Any]) -> Dict[str, Any]:
    current = get_config()
    current.update(new_cfg)
    save_json(CONFIG_PATH, current)
    try:
        if os.name == "posix" and CONFIG_PATH.exists():
            os.chmod(CONFIG_PATH, 0o600)
    except Exception:
        pass
    return current
