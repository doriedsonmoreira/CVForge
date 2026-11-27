# ⚡ CVForge — AI Agent Studio para Currículos ATS

Ferramenta e Agente de IA local multi-plataforma (**Linux, Windows e macOS**) com arquitetura **BYOK — Bring Your Own Key** para construção de um **Currículo Mestre** forte e adaptação inteligente para vagas específicas seguindo o padrão de referência **Sarah Chen / Augusto Galego** (Metodologias **STAR + XYZ + Tech Stack vinculada**).

---

## 🧠 Como este Agente de IA funciona por dentro (Guia Didático)

Este projeto demonstra os 4 pilares reais da engenharia de Agentes de IA modernos usando **100% Biblioteca Padrão Python** (zero dependências externas obrigatórias):

1. **Memória Estruturada & Evolutiva ([agent/schemas.py](file:///home/doriedsonm/Documentos/Projects/CVForge/agent/schemas.py)):**
   - `data/master_profile.json`: A Fonte da Verdade da sua carreira (gerada localmente e ignorada pelo Git para proteger seus dados pessoais).
   - `data/guidelines.json`: O **Playbook Cognitivo** do Agente, contendo as regras imutáveis e os exemplos *Few-Shot* que ensinam o modelo a escrever bullets de alto impacto.
2. **Adaptador Multi-IA BYOK ([agent/llm_provider.py](file:///home/doriedsonm/Documentos/Projects/CVForge/agent/llm_provider.py)):**
   - Permite conectar sua conta do **Google Gemini** (`gemini-2.5-flash` / `gemini-2.5-pro`), **OpenAI** (`gpt-4o`) ou **Ollama Local** direto na interface.
   - Suporta **visão multimodal nativa** no Gemini para ler seu currículo antigo em PDF ou aprender com prints de novos currículos de referência.
3. **Engenharia Cognitiva & 4 Modos de Operação ([agent/prompts.py](file:///home/doriedsonm/Documentos/Projects/CVForge/agent/prompts.py)):**
   - **Modo 1 (`master_builder`)**: Importa seu currículo atual ou entrevista você do zero aplicando STAR/XYZ e ajudando a estimar métricas honestas de escala.
   - **Modo 2 (`add_item`)**: Entrevista focada incremental para quando você finaliza um projeto novo e quer destrinchá-lo em bullets + `Tech Stack:`.
   - **Modo 3 (`job_tailor`)**: Faz o *Gap Analysis* da vaga, pergunta sobre lacunas plausíveis, **retroalimenta o `Master Profile` permanentemente** quando você confirma uma experiência e gera o currículo adaptado (em PT ou EN).
   - **Modo 4 (`learn_reference`)**: Aprende novos padrões de escrita a partir de currículos de referência enviados pelo usuário.
4. **Orquestrador & Compilador Multi-Motor de PDF ATS ([agent/orchestrator.py](file:///home/doriedsonm/Documentos/Projects/CVForge/agent/orchestrator.py) e [agent/pdf_exporter.py](file:///home/doriedsonm/Documentos/Projects/CVForge/agent/pdf_exporter.py)):**
   - Gera PDFs vetoriais A4 de coluna única 100% legíveis por sistemas ATS em qualquer sistema operacional (usando `PangoCairo` no Linux, `Chrome/Edge/Brave Headless` no Windows/macOS/Linux, ou o motor PDF 1.4 em Python Puro como fallback universal).

---

## 🚀 Como Executar em Qualquer Sistema Operacional

Pré-requisito único: **Python 3.9+** instalado.

### 🐧 Linux & 🍎 macOS
```bash
./run_cvforge.sh
```
*(No Linux, para instalar o ícone no menu do sistema e fixar na barra de tarefas, rode `./install_shortcut.sh`)*

### 🪟 Windows
Basta dar dois cliques em **`run_cvforge.bat`** ou rodar no terminal:
```cmd
python app.py
```

---

## 🔒 Segurança & Privacidade
- O servidor local roda estritamente em `127.0.0.1` (inacessível pela rede externa).
- Sua chave de API e seus currículos ficam salvos exclusivamente na pasta local `data/` (com permissão restrita `0600` em sistemas UNIX) e estão protegidos no [.gitignore](file:///home/doriedsonm/Documentos/Projects/CVForge/.gitignore) para nunca vazarem em commits do GitHub.
