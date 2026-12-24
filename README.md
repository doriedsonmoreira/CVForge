# ⚡ CVForge — AI Agent Studio para Currículos ATS

Ferramenta e Agente de IA local multi-plataforma (**Linux, Windows e macOS**) com arquitetura **BYOK — Bring Your Own Key** para construção de um **Currículo Mestre** forte e adaptação inteligente para vagas específicas seguindo a **fórmula XYZ do Google + Tech Stack vinculada por experiência**.

---

## 🧠 Como este Agente de IA funciona por dentro (Guia Didático)

Este projeto demonstra os pilares reais da engenharia de Agentes de IA modernos usando **100% Biblioteca Padrão Python** no núcleo (com suporte opcional a transcrição de voz 100% offline via `faster-whisper`):

1. **Memória Estruturada & Evolutiva ([agent/schemas.py](agent/schemas.py)):**
   - `data/master_profile.json`: A Fonte da Verdade da sua carreira (gerada localmente na primeira execução e ignorada pelo Git para proteger seus dados pessoais).
   - `data/guidelines.json`: O **Playbook Cognitivo** do Agente, contendo as regras imutáveis e os exemplos *Few-Shot* que ensinam o modelo a escrever bullets de alto impacto.
2. **Adaptador Multi-IA BYOK ([agent/llm_provider.py](agent/llm_provider.py)):**
   - Suporte integrado a **Google Gemini** (`gemini-3.5-flash`, `gemini-3.8-flash`, Série Gemini 4), **Anthropic Claude**, **OpenAI**, **Groq**, **DeepSeek**, **OpenRouter**, **xAI (Grok)**, **Mistral**, **Ollama Local** e **Endpoints Customizados** (LM Studio, vLLM, Azure).
   - Suporta **visão multimodal nativa** (Gemini e Claude) para ler seu currículo antigo em PDF ou aprender com prints de novos currículos de referência.
3. **Engenharia Cognitiva & 4 Modos de Operação ([agent/prompts.py](agent/prompts.py)):**
   - **Modo 1 (`master_builder`)**: Importa seu currículo atual ou entrevista você do zero aplicando a fórmula XYZ do Google (ordem estrita X → Y → Z) e ajudando a estimar métricas honestas de escala.
   - **Modo 2 (`add_item`)**: Entrevista focada incremental para quando você finaliza um projeto novo e quer destrinchá-lo em bullets + `Tech Stack:`.
   - **Modo 3 (`job_tailor`)**: Faz o *Gap Analysis* da vaga, pergunta sobre lacunas plausíveis, **retroalimenta o `Master Profile` permanentemente** quando você confirma uma experiência e gera o currículo adaptado.
   - **Modo 4 (`learn_reference`)**: Aprende novos padrões de escrita a partir de currículos de referência enviados pelo usuário.
4. **Live Preview A4 em Tempo Real & Compilador PDF ATS ([agent/orchestrator.py](agent/orchestrator.py) e [agent/pdf_exporter.py](agent/pdf_exporter.py)):**
   - Medidor ao vivo de limite de 1 página A4 (`297 mm`) com linha guia visual de corte, controles em tempo real de fonte, bordas e espaçamento (**Ajustar Folha**) e botão de **Auto-encaixar em 1 página**.
   - Gera PDFs vetoriais A4 de coluna única 100% legíveis por sistemas ATS em qualquer sistema operacional (`Chromium/Edge/Chrome/Brave Headless`, `PangoCairo` no Linux, ou o motor PDF 1.4 em Python Puro como fallback universal).
5. **Transcrição de Voz Offline Opcional ([agent/speech_transcriber.py](agent/speech_transcriber.py)):**
   - Permite responder às entrevistas do agente por áudio usando `faster-whisper` localmente sem gastar tokens de API.

---

## 🚀 Como Executar em Qualquer Sistema Operacional

Pré-requisito: **Python 3.9+** instalado.

*(Opcional para entrada por voz offline)*:
```bash
python3 -m venv .venv
.venv/bin/pip install -r requirements.txt
```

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
- Sua chave de API, histórico de conversas e seus currículos ficam salvos exclusivamente na pasta local `data/` (com permissão restrita `0600` em sistemas UNIX) e estão protegidos no [.gitignore](.gitignore) para nunca vazarem em commits do GitHub.
