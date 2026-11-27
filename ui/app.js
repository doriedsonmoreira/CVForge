/*
 * Módulo 3.3: Lógica Interativa da Janela Desktop (ui/app.js)
 * Conecta o Chat do Agente, o Live Preview Editável no padrão Sarah Chen e o Exportador PDF ATS.
 */

let appState = {
  currentMode: "master_builder",
  previewSource: "master", // 'master' ou 'tailored'
  config: {},
  master_profile: null,
  guidelines: null,
  chat_history: {
    master_chat: [],
    job_chat: [],
    last_job_analysis: null,
    active_tailored_cv: null,
  },
  pendingAttachment: null, // { base64, mime, name }
};

document.addEventListener("DOMContentLoaded", () => {
  fetchState();
});

async function fetchState() {
  try {
    const res = await fetch("/api/state");
    const data = await res.json();
    applyBackendState(data);
  } catch (err) {
    showToast("Erro ao carregar estado do Agente: " + err.message);
  }
}

function applyBackendState(data) {
  if (data.config) appState.config = data.config;
  if (data.master_profile) appState.master_profile = data.master_profile;
  if (data.guidelines) appState.guidelines = data.guidelines;
  if (data.chat_history) appState.chat_history = data.chat_history;

  updateConfigIndicator();
  renderChatMessages();
  renderJobAnalysisCard();
  renderResumeSheet();
}

function updateConfigIndicator() {
  const dot = document.getElementById("apiStatusDot");
  const provider = appState.config.provider || "gemini";
  if (provider === "ollama" || appState.config.has_api_key) {
    dot.classList.add("connected");
  } else {
    dot.classList.remove("connected");
  }
}

function switchMode(mode) {
  appState.currentMode = mode;
  document.querySelectorAll(".mode-tab").forEach((btn) => {
    btn.classList.toggle("active", btn.dataset.mode === mode);
  });
  ["master_builder", "add_item", "job_tailor", "learn_reference"].forEach((m) => {
    const panel = document.getElementById("panel-" + m);
    if (panel) panel.classList.toggle("hidden", m !== mode);
  });

  const label = document.getElementById("chatContextLabel");
  if (mode === "master_builder") {
    label.textContent = "💬 Conversa com o Agente Entrevistador (Currículo Mestre)";
    switchPreviewSource("master");
  } else if (mode === "add_item") {
    label.textContent = "💬 Entrevista Focada (+ Novo Projeto ou Experiência)";
    switchPreviewSource("master");
  } else if (mode === "job_tailor") {
    label.textContent = "🎯 Conversa com o Agente Estrategista de Vagas";
    if (appState.chat_history.active_tailored_cv) {
      switchPreviewSource("tailored");
    }
  } else if (mode === "learn_reference") {
    label.textContent = "📚 Ensinar Novo Currículo/Formato de Referência ao Agente";
  }
  renderChatMessages();
}

function switchPreviewSource(source) {
  appState.previewSource = source;
  document.getElementById("tabViewMaster").classList.toggle("active", source === "master");
  document.getElementById("tabViewTailored").classList.toggle("active", source === "tailored");
  renderResumeSheet();
}

function getActiveCvObject() {
  if (appState.previewSource === "tailored" && appState.chat_history.active_tailored_cv) {
    return appState.chat_history.active_tailored_cv;
  }
  return appState.master_profile;
}

/* RENDER CHAT MESSAGES */
function renderChatMessages() {
  const container = document.getElementById("chatMessages");
  container.innerHTML = "";

  const isJobMode = appState.currentMode === "job_tailor";
  const messages = isJobMode
    ? appState.chat_history.job_chat || []
    : appState.chat_history.master_chat || [];

  if (messages.length === 0) {
    const welcome = document.createElement("div");
    welcome.className = "msg-bubble msg-assistant";
    if (appState.currentMode === "master_builder") {
      welcome.innerHTML =
        "👋 <strong>Olá! Eu sou o seu Agente CVForge.</strong>\n\n" +
        "Estou treinado no padrão <strong>Sarah Chen / Augusto Galego (STAR + XYZ + Tech Stack por experiência)</strong>.\n\n" +
        "Como você prefere começar a consolidar o seu <strong>Currículo Mestre</strong> hoje?\n" +
        "1️⃣ Clicar em <strong>Importar Currículo Atual (PDF)</strong> aqui em cima (ou colar o texto dele aqui no chat) para eu auditar e te entrevistar.\n" +
        "2️⃣ Ou clicar em <strong>Entrevista 100% do Zero</strong> para construirmos passo a passo!";
    } else if (appState.currentMode === "add_item") {
      welcome.innerHTML =
        "➕ <strong>Modo Incremental: Novo Projeto ou Experiência</strong>\n\n" +
        "Me conte livremente sobre um projeto que você finalizou ou uma experiência profissional. Eu vou te fazer 2 ou 3 perguntas rápidas para extrair as tecnologias específicas e métricas reais e transformar em bullets de alto impacto!";
    } else if (appState.currentMode === "job_tailor") {
      welcome.innerHTML =
        "🎯 <strong>Modo Estrategista de Vagas</strong>\n\n" +
        "Cole a descrição da vaga na caixa acima e clique em <strong>Analisar Vaga & Adaptar Currículo</strong>. Vou cruzar com seu Currículo Mestre, perguntar sobre qualquer requisito que ainda não esteja documentado (e salvar o que você responder para sempre!) e gerar seu PDF.";
    } else {
      welcome.innerHTML =
        "📚 <strong>Modo Aprendiz de Referências (Playbook)</strong>\n\n" +
        "Viu um currículo incrível na internet ou recebeu uma dica nova de recrutador? Suba o print/PDF no botão acima ou me explique o formato aqui no chat que eu adiciono aos meus ensinamentos permanentes!";
    }
    container.appendChild(welcome);
    return;
  }

  messages.forEach((m) => {
    const bubble = document.createElement("div");
    bubble.className = "msg-bubble " + (m.role === "user" ? "msg-user" : "msg-assistant");
    bubble.textContent = m.content;

    if (m.role === "assistant" && (m.thought || (m.actions && m.actions.length > 0))) {
      const telemetry = document.createElement("div");
      telemetry.className = "agent-telemetry";
      if (m.thought) {
        const t = document.createElement("div");
        t.textContent = "🧠 Raciocínio do Agente: " + m.thought;
        telemetry.appendChild(t);
      }
      if (m.actions && m.actions.length > 0) {
        m.actions.forEach((act) => {
          const a = document.createElement("div");
          a.className = "telemetry-action";
          a.textContent = "⚡ Tool Executada: " + act;
          telemetry.appendChild(a);
        });
      }
      bubble.appendChild(telemetry);
    }
    container.appendChild(bubble);
  });

  container.scrollTop = container.scrollHeight;
}

/* RENDER JOB ANALYSIS CARD */
function renderJobAnalysisCard() {
  const card = document.getElementById("jobAnalysisCard");
  const analysis = appState.chat_history.last_job_analysis;
  if (!analysis) {
    card.classList.add("hidden");
    return;
  }
  card.classList.remove("hidden");
  document.getElementById("analysisJobTitle").textContent = analysis.job_title || "Vaga Analisada";
  document.getElementById("analysisScoreBadge").textContent =
    (analysis.match_score !== undefined ? analysis.match_score : "--") + "% Match ATS";

  const matchedEl = document.getElementById("matchedKeywordsList");
  matchedEl.innerHTML = "";
  (analysis.matched_keywords || []).forEach((kw) => {
    const span = document.createElement("span");
    span.className = "tag-match";
    span.textContent = kw;
    matchedEl.appendChild(span);
  });

  const gapsEl = document.getElementById("gapKeywordsList");
  gapsEl.innerHTML = "";
  (analysis.missing_or_investigable_gaps || []).forEach((gw) => {
    const span = document.createElement("span");
    span.className = "tag-gap";
    span.textContent = gw;
    gapsEl.appendChild(span);
  });
}

/* RENDER LIVE EDITABLE SARAH CHEN A4 SHEET */
function renderResumeSheet() {
  const sheet = document.getElementById("cvPaperSheet");
  const cv = getActiveCvObject();
  if (!cv) return;

  const header = cv.header || {};
  const summary = cv.summary || { enabled: false, text: "" };
  document.getElementById("toggleSummaryCheckbox").checked = Boolean(summary.enabled);

  let html = `
    <header class="sc-header">
      <div class="sc-name" contenteditable="true" data-field="header.full_name">${escapeHtml(header.full_name || "Seu Nome")}</div>
      <div class="sc-role" contenteditable="true" data-field="header.target_role">${escapeHtml(header.target_role || "Software Engineer")}</div>
      <div class="sc-contact-line">
        Email: <span contenteditable="true" data-field="header.email">${escapeHtml(header.email || "")}</span> |
        <span contenteditable="true" data-field="header.location">${escapeHtml(header.location || "")}</span>
      </div>
      <div class="sc-contact-line">
        LinkedIn: <span contenteditable="true" data-field="header.linkedin">${escapeHtml(header.linkedin || "")}</span> |
        GitHub: <span contenteditable="true" data-field="header.github">${escapeHtml(header.github || "")}</span> |
        Phone: <span contenteditable="true" data-field="header.phone">${escapeHtml(header.phone || "")}</span>
      </div>
    </header>
  `;

  if (summary.enabled) {
    html += `
      <section class="sc-section">
        <div class="sc-section-title">RESUMO PROFISSIONAL</div>
        <p contenteditable="true" data-field="summary.text">${escapeHtml(summary.text || "Clique para editar seu resumo de 2 a 3 linhas focado no recrutador humano...")}</p>
      </section>
    `;
  }

  /* EXPERIENCES */
  const exps = cv.experiences || [];
  if (exps.length > 0) {
    html += `<section class="sc-section"><div class="sc-section-title">EXPERIENCE</div>`;
    exps.forEach((exp, idx) => {
      const bulletsHtml = (exp.bullets || [])
        .map(
          (b, bIdx) =>
            `<li contenteditable="true" data-exp-idx="${idx}" data-bullet-idx="${bIdx}">${escapeHtml(b)}</li>`
        )
        .join("");
      const techStr = (exp.tech_stack || []).join(", ");
      html += `
        <div class="sc-entry">
          <div class="sc-entry-controls">
            <button class="btn-mini-ctrl" onclick="addBulletToItem('experiences', ${idx})" title="Adicionar bullet">+ Bullet</button>
            <button class="btn-mini-ctrl" onclick="removeItemFromCv('experiences', ${idx})" title="Remover experiência">🗑️</button>
          </div>
          <div class="sc-entry-header">
            <div class="sc-entry-title">
              <span contenteditable="true" data-exp-idx="${idx}" data-exp-field="role">${escapeHtml(exp.role)}</span> -
              <span contenteditable="true" data-exp-idx="${idx}" data-exp-field="company">${escapeHtml(exp.company)}</span>
            </div>
            <div class="sc-entry-period" contenteditable="true" data-exp-idx="${idx}" data-exp-field="period">${escapeHtml(exp.period)}</div>
          </div>
          <ul class="sc-bullets">${bulletsHtml}</ul>
          <div class="sc-tech-stack">
            Tech Stack: <span contenteditable="true" data-exp-idx="${idx}" data-exp-field="tech_stack">${escapeHtml(techStr)}</span>
          </div>
        </div>
      `;
    });
    html += `</section>`;
  }

  /* PROJECTS */
  const projs = cv.projects || [];
  if (projs.length > 0) {
    html += `<section class="sc-section"><div class="sc-section-title">PROJECTS</div>`;
    projs.forEach((proj, idx) => {
      const bulletsHtml = (proj.bullets || [])
        .map(
          (b, bIdx) =>
            `<li contenteditable="true" data-proj-idx="${idx}" data-bullet-idx="${bIdx}">${escapeHtml(b)}</li>`
        )
        .join("");
      const techStr = (proj.tech_stack || []).join(", ");
      html += `
        <div class="sc-entry">
          <div class="sc-entry-controls">
            <button class="btn-mini-ctrl" onclick="addBulletToItem('projects', ${idx})" title="Adicionar bullet">+ Bullet</button>
            <button class="btn-mini-ctrl" onclick="removeItemFromCv('projects', ${idx})" title="Remover projeto">🗑️</button>
          </div>
          <div class="sc-entry-header">
            <div class="sc-entry-title">
              <span contenteditable="true" data-proj-idx="${idx}" data-proj-field="name">${escapeHtml(proj.name)}</span> -
              <span contenteditable="true" data-proj-idx="${idx}" data-proj-field="role_or_context">${escapeHtml(proj.role_or_context)}</span>
            </div>
            <div class="sc-entry-period" contenteditable="true" data-proj-idx="${idx}" data-proj-field="period">${escapeHtml(proj.period)}</div>
          </div>
          <ul class="sc-bullets">${bulletsHtml}</ul>
          <div class="sc-tech-stack">
            Tech Stack: <span contenteditable="true" data-proj-idx="${idx}" data-proj-field="tech_stack">${escapeHtml(techStr)}</span>
          </div>
        </div>
      `;
    });
    html += `</section>`;
  }

  /* EDUCATION & 1-LINE LANGUAGE */
  const edus = cv.education || [];
  html += `<section class="sc-section"><div class="sc-section-title">EDUCATION</div>`;
  edus.forEach((edu, idx) => {
    html += `
      <div class="sc-entry">
        <div class="sc-entry-controls">
          <button class="btn-mini-ctrl" onclick="removeItemFromCv('education', ${idx})" title="Remover formação">🗑️</button>
        </div>
        <div>
          <strong contenteditable="true" data-edu-idx="${idx}" data-edu-field="degree">${escapeHtml(edu.degree)}</strong> -
          <span contenteditable="true" data-edu-idx="${idx}" data-edu-field="institution">${escapeHtml(edu.institution)}</span> -
          <span contenteditable="true" data-edu-idx="${idx}" data-edu-field="period">${escapeHtml(edu.period)}</span>
        </div>
        <div style="font-size:9.5pt;color:#222;" contenteditable="true" data-edu-idx="${idx}" data-edu-field="details">${escapeHtml(edu.details || "")}</div>
      </div>
    `;
  });
  html += `
    <div class="sc-language-line" contenteditable="true" data-field="language_line">${escapeHtml(cv.language_line || "Inglês: Nível A2")}</div>
  </section>`;

  sheet.innerHTML = html;
}

/* COLLECT MANUAL EDITS FROM THE LIVE SHEET */
function collectSheetIntoCvObject() {
  const cv = JSON.parse(JSON.stringify(getActiveCvObject()));
  const sheet = document.getElementById("cvPaperSheet");

  sheet.querySelectorAll("[data-field]").forEach((el) => {
    const path = el.dataset.field.split(".");
    if (path.length === 2) {
      cv[path[0]][path[1]] = el.innerText.trim();
    } else if (path.length === 1) {
      cv[path[0]] = el.innerText.trim();
    }
  });

  sheet.querySelectorAll("[data-exp-idx]").forEach((el) => {
    const idx = parseInt(el.dataset.expIdx, 10);
    if (!cv.experiences[idx]) return;
    if (el.dataset.expField) {
      const f = el.dataset.expField;
      if (f === "tech_stack") {
        cv.experiences[idx].tech_stack = el.innerText
          .split(",")
          .map((s) => s.trim())
          .filter(Boolean);
      } else {
        cv.experiences[idx][f] = el.innerText.trim();
      }
    } else if (el.dataset.bulletIdx !== undefined) {
      const bIdx = parseInt(el.dataset.bulletIdx, 10);
      cv.experiences[idx].bullets[bIdx] = el.innerText.trim();
    }
  });

  sheet.querySelectorAll("[data-proj-idx]").forEach((el) => {
    const idx = parseInt(el.dataset.projIdx, 10);
    if (!cv.projects[idx]) return;
    if (el.dataset.projField) {
      const f = el.dataset.projField;
      if (f === "tech_stack") {
        cv.projects[idx].tech_stack = el.innerText
          .split(",")
          .map((s) => s.trim())
          .filter(Boolean);
      } else {
        cv.projects[idx][f] = el.innerText.trim();
      }
    } else if (el.dataset.bulletIdx !== undefined) {
      const bIdx = parseInt(el.dataset.bulletIdx, 10);
      cv.projects[idx].bullets[bIdx] = el.innerText.trim();
    }
  });

  sheet.querySelectorAll("[data-edu-idx]").forEach((el) => {
    const idx = parseInt(el.dataset.eduIdx, 10);
    if (!cv.education[idx]) return;
    const f = el.dataset.eduField;
    if (f) cv.education[idx][f] = el.innerText.trim();
  });

  return cv;
}

async function saveManualEdits() {
  const updatedCv = collectSheetIntoCvObject();
  try {
    const res = await fetch("/api/profile", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        target: appState.previewSource,
        cv: updatedCv,
      }),
    });
    const data = await res.json();
    applyBackendState(data);
    showToast("✅ Alterações salvas na memória do Agente!");
  } catch (err) {
    showToast("Erro ao salvar edições: " + err.message);
  }
}

function toggleSummarySection(checked) {
  const cv = collectSheetIntoCvObject();
  cv.summary = cv.summary || {};
  cv.summary.enabled = checked;
  if (checked && !cv.summary.text) {
    cv.summary.text =
      "Software Engineer com foco em construção de sistemas escaláveis, automação e entrega de impacto mensurável.";
  }
  if (appState.previewSource === "tailored" && appState.chat_history.active_tailored_cv) {
    appState.chat_history.active_tailored_cv = cv;
  } else {
    appState.master_profile = cv;
  }
  renderResumeSheet();
  saveManualEdits();
}

function addManualItem(section) {
  const cv = collectSheetIntoCvObject();
  if (section === "experiences") {
    cv.experiences.unshift({
      id: "exp-" + Date.now(),
      role: "Novo Cargo",
      company: "Nome da Empresa",
      period: "Mês Ano - Presente",
      bullets: [
        "Descreva o impacto atingido (X), medido por métrica/escala (Y), utilizando a tecnologia específica (Z).",
      ],
      tech_stack: ["Python", "PostgreSQL", "Docker"],
    });
  } else if (section === "projects") {
    cv.projects.unshift({
      id: "proj-" + Date.now(),
      name: "Nome do Projeto",
      role_or_context: "Projeto Autoral",
      period: "2026",
      bullets: [
        "Resolveu o problema X desenvolvendo a solução Y com as tecnologias Z.",
      ],
      tech_stack: ["Python", "FastAPI"],
    });
  } else if (section === "education") {
    cv.education.push({
      id: "edu-" + Date.now(),
      degree: "Curso / Formação",
      institution: "Instituição",
      period: "2026",
      details: "Matérias relevantes: Estruturas de Dados, Algoritmos, Engenharia de Software",
    });
  }
  if (appState.previewSource === "tailored" && appState.chat_history.active_tailored_cv) {
    appState.chat_history.active_tailored_cv = cv;
  } else {
    appState.master_profile = cv;
  }
  renderResumeSheet();
  saveManualEdits();
}

function addBulletToItem(section, idx) {
  const cv = collectSheetIntoCvObject();
  if (cv[section] && cv[section][idx]) {
    cv[section][idx].bullets.push(
      "Novo bullet no padrão STAR/XYZ: Verbo de ação + resultado + tecnologia específica."
    );
  }
  if (appState.previewSource === "tailored" && appState.chat_history.active_tailored_cv) {
    appState.chat_history.active_tailored_cv = cv;
  } else {
    appState.master_profile = cv;
  }
  renderResumeSheet();
}

function removeItemFromCv(section, idx) {
  const cv = collectSheetIntoCvObject();
  if (cv[section]) {
    cv[section].splice(idx, 1);
  }
  if (appState.previewSource === "tailored" && appState.chat_history.active_tailored_cv) {
    appState.chat_history.active_tailored_cv = cv;
  } else {
    appState.master_profile = cv;
  }
  renderResumeSheet();
  saveManualEdits();
}

/* SENDING MESSAGES & FILES TO THE AGENT */
function handleChatKeydown(e) {
  if (e.key === "Enter" && !e.shiftKey) {
    e.preventDefault();
    sendChatMessage();
  }
}

function prefillChat(text) {
  const input = document.getElementById("chatInput");
  input.value = text;
  input.focus();
}

async function startMasterFromScratch() {
  await sendTurnToAgent(
    "master_builder",
    "Quero construir meu Currículo Mestre 100% do zero com sua ajuda! Me faça as primeiras perguntas (meus dados de cabeçalho, minha formação/inglês A2 e minha principal experiência ou projeto) para começarmos."
  );
}

async function handleOldCvUpload(event) {
  const file = event.target.files[0];
  if (!file) return;
  const b64 = await fileToBase64(file);
  appState.pendingAttachment = {
    base64: b64,
    mime: file.type || "application/pdf",
    name: file.name,
  };
  event.target.value = "";
  await sendTurnToAgent(
    "master_builder",
    "Estou anexando meu currículo atual. Extraia todas as minhas informações para o Currículo Mestre ao lado, faça uma auditoria sincera do que precisa melhorar para passar no ATS (padrão Sarah Chen / STAR / XYZ / Tech Stack) e comece a me entrevistar!"
  );
}

async function handleReferenceUpload(event) {
  const file = event.target.files[0];
  if (!file) return;
  const b64 = await fileToBase64(file);
  appState.pendingAttachment = {
    base64: b64,
    mime: file.type || "application/pdf",
    name: file.name,
  };
  event.target.value = "";
  await sendTurnToAgent(
    "learn_reference",
    "Analise este currículo de referência que anexei. Extraia o padrão de escrita dos bullets, estrutura de impacto e tecnologias, e salve como um novo ensinamento permanente no seu Playbook!"
  );
}

async function handleChatFileSelect(event) {
  const file = event.target.files[0];
  if (!file) return;
  const b64 = await fileToBase64(file);
  appState.pendingAttachment = {
    base64: b64,
    mime: file.type || "application/pdf",
    name: file.name,
  };
  document.getElementById("attachmentName").textContent = "📎 " + file.name;
  document.getElementById("attachmentBar").classList.remove("hidden");
  event.target.value = "";
}

function clearPendingAttachment() {
  appState.pendingAttachment = null;
  document.getElementById("attachmentBar").classList.add("hidden");
}

async function submitJobDescription() {
  const jd = document.getElementById("jobDescriptionInput").value.trim();
  const lang = document.getElementById("jobLangSelect").value;
  if (!jd) {
    showToast("Cole a descrição da vaga antes de analisar!");
    return;
  }
  const msg =
    `Analise esta vaga e adapte meu currículo no idioma ${lang}.\n` +
    `Faça o Gap Analysis cruzando com meu Master Profile, me faça de 1 a 3 perguntas cirúrgicas sobre requisitos da vaga que eu possa ter experiência mas ainda não documentei, e já gere a versão inicial do currículo adaptado:\n\n` +
    jd;
  await sendTurnToAgent("job_tailor", msg);
  switchPreviewSource("tailored");
}

async function sendChatMessage() {
  const input = document.getElementById("chatInput");
  const text = input.value.trim();
  if (!text && !appState.pendingAttachment) return;
  input.value = "";
  await sendTurnToAgent(appState.currentMode, text || "Analise o arquivo anexado.");
}

async function sendTurnToAgent(mode, messageText) {
  const btn = document.getElementById("btnSendChat");
  btn.disabled = true;
  btn.textContent = "Pensando...";

  const attachment = appState.pendingAttachment;
  clearPendingAttachment();

  // Optimistic message in UI
  const container = document.getElementById("chatMessages");
  const userBubble = document.createElement("div");
  userBubble.className = "msg-bubble msg-user";
  userBubble.textContent = (attachment ? `📎 [${attachment.name}] ` : "") + messageText;
  container.appendChild(userBubble);

  const loadingBubble = document.createElement("div");
  loadingBubble.className = "msg-bubble msg-assistant";
  loadingBubble.textContent = "⚡ O Agente CVForge está analisando sua memória e processando...";
  container.appendChild(loadingBubble);
  container.scrollTop = container.scrollHeight;

  try {
    const res = await fetch("/api/chat", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        mode: mode,
        message: messageText,
        attachment_base64: attachment ? attachment.base64 : null,
        attachment_mime: attachment ? attachment.mime : null,
        attachment_name: attachment ? attachment.name : null,
      }),
    });
    const data = await res.json();
    if (!res.ok || data.error) {
      throw new Error(data.error || "Falha ao chamar o Agente");
    }
    applyBackendState(data);
    if (data.last_turn && data.last_turn.actions && data.last_turn.actions.length > 0) {
      showToast("⚡ " + data.last_turn.actions.join(" • "));
    }
  } catch (err) {
    loadingBubble.textContent = "⚠️ " + err.message;
    showToast(err.message);
    if (err.message.includes("API") || err.message.includes("BYOK")) {
      openConfigModal();
    }
  } finally {
    btn.disabled = false;
    btn.textContent = "Enviar ➤";
  }
}

async function clearCurrentChat() {
  const scope = appState.currentMode === "job_tailor" ? "job" : "master";
  const res = await fetch("/api/chat/reset", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ scope }),
  });
  const data = await res.json();
  applyBackendState(data);
  showToast("Histórico do chat limpo (seu Currículo Mestre continua salvo!).");
}

/* EXPORT ATS PDF */
async function exportAtsPdf() {
  const btn = document.getElementById("btnDownloadPdf");
  btn.disabled = true;
  btn.textContent = "Gerando PDF...";

  const currentCv = collectSheetIntoCvObject();
  const lang = document.getElementById("jobLangSelect")
    ? document.getElementById("jobLangSelect").value
    : "pt-BR";

  try {
    const res = await fetch("/api/export/pdf", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ cv: currentCv, lang: lang }),
    });
    if (!res.ok) {
      const errData = await res.json();
      throw new Error(errData.error || "Erro ao gerar PDF");
    }
    const blob = await res.blob();
    const url = window.URL.createObjectURL(blob);
    const a = document.createElement("a");
    const safeName = (currentCv.header.full_name || "Curriculo")
      .replace(/[^a-zA-Z0-9_-]/g, "_")
      .replace(/__+/g, "_");
    a.href = url;
    a.download = `${safeName}_CV_ATS.pdf`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    window.URL.revokeObjectURL(url);
    showToast("📥 PDF Vetorial ATS (Padrão Sarah Chen) baixado com sucesso!");
  } catch (err) {
    showToast("Aviso PDF: " + err.message);
  } finally {
    btn.disabled = false;
    btn.textContent = "📥 Baixar PDF (ATS)";
  }
}

const PROVIDER_PRESET_MODELS = {
  gemini: [
    { id: "gemini-3.5-flash", label: "gemini-3.5-flash (Recomendado • Rápido, Multimodal e funciona no Nível Gratuito)" },
    { id: "gemini-3.8-flash", label: "gemini-3.8-flash (Novo Padrão Flash • Alta performance p/ Agentes)" },
    { id: "gemini-3.5-flash-lite", label: "gemini-3.5-flash-lite (Ultra Rápido • Substituto oficial da linha 2.5)" },
    { id: "gemini-4-argon", label: "gemini-4-argon (Série Gemini 4 • Raciocínio Frontier eficiente)" },
    { id: "gemini-4-hydrogen", label: "gemini-4-hydrogen (Série Gemini 4 • Velocidade máxima para Agentes)" },
    { id: "gemini-4-neon", label: "gemini-4-neon (Série Gemini 4 • Inteligência Frontier rápida)" },
    { id: "gemini-4-carbon", label: "gemini-4-carbon (Série Gemini 4 • Raciocínio profundo de Engenharia)" },
    { id: "gemini-3.1-pro-preview", label: "gemini-3.1-pro-preview (Série Gemini 3 Pro • Raciocínio Avançado)" },
    { id: "gemini-2.5-flash", label: "gemini-2.5-flash [Legado / Em descontinuação -> redireciona p/ 3.5]" },
  ],
  openai: [
    { id: "gpt-4.1-mini", label: "gpt-4.1-mini (Recomendado • Rápido e econômico)" },
    { id: "gpt-4.1", label: "gpt-4.1 (Modelo principal completo)" },
    { id: "gpt-4o-mini", label: "gpt-4o-mini (Legado econômico)" },
    { id: "gpt-4o", label: "gpt-4o (Legado completo)" },
  ],
  ollama: [
    { id: "llama3.1", label: "llama3.1 (Meta Llama 3.1 Local)" },
    { id: "qwen2.5", label: "qwen2.5 (Excelente para JSON estruturado)" },
    { id: "mistral", label: "mistral (Rápido e leve)" },
    { id: "deepseek-r1", label: "deepseek-r1 (Raciocínio Local)" },
  ],
};

/* BYOK CONFIG MODAL */
function openConfigModal() {
  const cfg = appState.config || {};
  document.getElementById("cfgProvider").value = cfg.provider || "gemini";
  document.getElementById("cfgApiKey").value = "";
  document.getElementById("cfgApiKey").placeholder = cfg.has_api_key
    ? "•••••••••••••••• (Já configurada — digite apenas se quiser trocar)"
    : "Cole sua chave AIzaSy... ou sk-...";
  document.getElementById("cfgBaseUrl").value = cfg.base_url || "http://localhost:11434";
  onProviderChange(cfg.model || "gemini-3.5-flash");
  document.getElementById("configModal").classList.remove("hidden");
}

function closeConfigModal() {
  document.getElementById("configModal").classList.add("hidden");
}

function populateModelSelect(provider, currentModel, dynamicModels = null) {
  const selectEl = document.getElementById("cfgModelSelect");
  const customInput = document.getElementById("cfgModelCustom");
  selectEl.innerHTML = "";

  const list = dynamicModels && dynamicModels.length > 0
    ? dynamicModels
    : (PROVIDER_PRESET_MODELS[provider] || []);

  let foundInList = false;
  list.forEach((m) => {
    const opt = document.createElement("option");
    opt.value = m.id;
    opt.textContent = m.label;
    if (m.id === currentModel) {
      opt.selected = true;
      foundInList = true;
    }
    selectEl.appendChild(opt);
  });

  const customOpt = document.createElement("option");
  customOpt.value = "__custom__";
  customOpt.textContent = "✏️ Outro modelo (digitar manualmente)...";
  selectEl.appendChild(customOpt);

  if (currentModel && !foundInList) {
    selectEl.value = "__custom__";
    customInput.value = currentModel;
    customInput.classList.remove("hidden");
  } else {
    if (!foundInList && list.length > 0) {
      selectEl.value = list[0].id;
    }
    customInput.value = "";
    customInput.classList.add("hidden");
  }
}

function onModelSelectChange() {
  const selectEl = document.getElementById("cfgModelSelect");
  const customInput = document.getElementById("cfgModelCustom");
  if (selectEl.value === "__custom__") {
    customInput.classList.remove("hidden");
    customInput.focus();
  } else {
    customInput.classList.add("hidden");
  }
}

function onProviderChange(preferredModel = null) {
  const provider = document.getElementById("cfgProvider").value;
  const apiKeyGroup = document.getElementById("apiKeyGroup");
  const ollamaGroup = document.getElementById("ollamaUrlGroup");
  const hint = document.getElementById("modelHint");

  const defaultModel =
    preferredModel ||
    (provider === "gemini"
      ? "gemini-3.5-flash"
      : provider === "openai"
      ? "gpt-4.1-mini"
      : "llama3.1");

  populateModelSelect(provider, defaultModel);

  if (provider === "gemini") {
    apiKeyGroup.classList.remove("hidden");
    ollamaGroup.classList.add("hidden");
    hint.innerHTML =
      "💡 Linha 3.5/3.8 (<code>gemini-3.5-flash</code> / <code>gemini-3.8-flash</code>) e Série 4 (<code>gemini-4-argon</code>, sem '.0').";
  } else if (provider === "openai") {
    apiKeyGroup.classList.remove("hidden");
    ollamaGroup.classList.add("hidden");
    hint.innerHTML = "Escolha um modelo oficial da OpenAI ou selecione 'Outro modelo' para digitar.";
  } else {
    apiKeyGroup.classList.add("hidden");
    ollamaGroup.classList.remove("hidden");
    hint.innerHTML = "Certifique-se de que o Ollama está rodando localmente (ex: <code>ollama run llama3.1</code>).";
  }
}

async function detectModelsFromApi() {
  showToast("🔄 Consultando modelos disponíveis na sua chave de API...");
  try {
    const res = await fetch("/api/models");
    const data = await res.json();
    if (data.models && data.models.length > 0) {
      const provider = document.getElementById("cfgProvider").value;
      const current = getSelectedModelValue();
      populateModelSelect(provider, current, data.models);
      showToast(`✅ ${data.models.length} modelos compatíveis encontrados na sua chave!`);
    } else {
      showToast("Salve sua API Key primeiro para detectar modelos automaticamente, ou use a lista padrão.");
    }
  } catch (err) {
    showToast("Não foi possível listar modelos da API: " + err.message);
  }
}

function getSelectedModelValue() {
  const selectEl = document.getElementById("cfgModelSelect");
  const customInput = document.getElementById("cfgModelCustom");
  if (selectEl.value === "__custom__") {
    return customInput.value.trim() || "gemini-2.5-flash";
  }
  return selectEl.value || "gemini-2.5-flash";
}

async function saveAiConfig() {
  const provider = document.getElementById("cfgProvider").value;
  const model = getSelectedModelValue();
  const apiKey = document.getElementById("cfgApiKey").value.trim();
  const baseUrl = document.getElementById("cfgBaseUrl").value.trim();

  const payload = { provider, model, base_url: baseUrl };
  if (apiKey) payload.api_key = apiKey;

  const res = await fetch("/api/config", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
  const data = await res.json();
  applyBackendState(data);
  closeConfigModal();
  showToast(`✅ IA conectada com o modelo ${model}!`);
}

/* GUIDELINES PLAYBOOK MODAL */
function openGuidelinesModal() {
  renderGuidelinesList();
  document.getElementById("guidelinesModal").classList.remove("hidden");
}

function closeGuidelinesModal() {
  document.getElementById("guidelinesModal").classList.add("hidden");
}

function renderGuidelinesList() {
  const container = document.getElementById("guidelinesListContainer");
  container.innerHTML = "";
  const rules = (appState.guidelines && appState.guidelines.core_rules) || [];
  rules.forEach((rule, idx) => {
    const div = document.createElement("div");
    div.className = "guideline-item";
    div.textContent = `${idx + 1}. ${rule}`;
    container.appendChild(div);
  });
}

async function addManualRule() {
  const input = document.getElementById("newRuleInput");
  const rule = input.value.trim();
  if (!rule) return;
  input.value = "";

  const res = await fetch("/api/guidelines/add", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ rule }),
  });
  const data = await res.json();
  applyBackendState(data);
  renderGuidelinesList();
  showToast("📚 Nova diretriz adicionada ao Playbook do Agente!");
}

/* HELPERS */
function fileToBase64(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const result = reader.result;
      const base64 = result.split(",")[1];
      resolve(base64);
    };
    reader.onerror = reject;
    reader.readAsDataURL(file);
  });
}

function escapeHtml(str) {
  return String(str || "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function showToast(msg) {
  const container = document.getElementById("toastContainer");
  const t = document.createElement("div");
  t.className = "toast";
  t.textContent = msg;
  container.appendChild(t);
  setTimeout(() => t.remove(), 4200);
}
