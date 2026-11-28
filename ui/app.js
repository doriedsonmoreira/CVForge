/*
 * Módulo 3.3: Lógica Interativa da Janela Desktop (ui/app.js)
 * Conecta o Chat do Agente, o Live Preview Editável (STAR + XYZ + Tech Stack) e o Exportador PDF ATS.
 * Refatorado com Design System Industrial Utilitário & Forja (Figma Tela 1) e Lucide SVG Icons.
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

/* LUCIDE & BRAND SVG ICON PRIMITIVES (Opção E: Folha + Bigorna + Faísca Âmbar) */
const ICONS = {
  sparkAgent: `<svg class="icon-svg" width="16" height="16" viewBox="0 0 256 256" fill="none" xmlns="http://www.w3.org/2000/svg" aria-hidden="true"><path d="M160 44H86C70.536 44 58 56.536 58 72V188C58 203.464 70.536 216 86 216H170C185.464 216 198 203.464 198 188V94" stroke="#F2F3F5" stroke-width="18" stroke-linecap="round" stroke-linejoin="round"/><line x1="88" y1="84" x2="144" y2="84" stroke="#A1A5AE" stroke-width="14" stroke-linecap="round"/><path d="M76 140L102 133H176V146H160C150 149 147 160 155 172H167V185H137L132 177H114L109 185H85V172H97C105 160 102 150 91 147L76 140Z" fill="#F2F3F5"/><path d="M194 30L202 52L224 60L202 68L194 90L186 68L164 60L186 52L194 30Z" fill="#F59E0B"/></svg>`,
  trash: `<svg class="icon-svg" width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 6h18"/><path d="M19 6v14c0 1-1 2-2 2H7c-1 0-2-1-2-2V6"/><path d="M8 6V4c0-1 1-2 2-2h4c1 0 2 1 2 2v2"/></svg>`,
  sendUp: `<svg class="icon-svg" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m5 12 7-7 7 7"/><path d="M12 19V5"/></svg>`,
  download: `<svg class="icon-svg" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="7 10 12 15 17 10"/><line x1="12" x2="12" y1="15" y2="3"/></svg>`,
  chevronDown: `<svg class="icon-svg custom-select-chevron" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m6 9 6 6 6-6"/></svg>`,
  check: `<svg class="icon-svg opt-check" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M20 6 9 17l-5-5"/></svg>`,
};

document.addEventListener("DOMContentLoaded", () => {
  initCustomSelects();
  fetchState();

  document.addEventListener("click", (e) => {
    const wrap = document.getElementById("addDropdownWrap");
    const menu = document.getElementById("addDropdownMenu");
    const btn = document.getElementById("btnAddDropdown");
    if (wrap && menu && !wrap.contains(e.target)) {
      menu.classList.add("hidden");
      if (btn) btn.setAttribute("aria-expanded", "false");
    }

    document.querySelectorAll(".custom-select.open").forEach((cs) => {
      if (!cs.contains(e.target)) {
        closeCustomSelect(cs);
      }
    });
  });
});

function initCustomSelects() {
  ["jobLangSelect", "cfgProvider", "cfgModelSelect"].forEach((id) => {
    syncCustomSelect(id);
  });
}

function closeCustomSelect(wrapper) {
  wrapper.classList.remove("open");
  const menu = wrapper.querySelector(".custom-select-menu");
  const trig = wrapper.querySelector(".custom-select-trigger");
  if (menu) menu.classList.add("hidden");
  if (trig) trig.setAttribute("aria-expanded", "false");
}

function syncCustomSelect(selectId) {
  const selectEl = document.getElementById(selectId);
  if (!selectEl) return;

  let wrapper = selectEl.closest(".custom-select");
  if (!wrapper) {
    wrapper = document.createElement("div");
    wrapper.className = "custom-select";
    wrapper.dataset.selectId = selectId;
    selectEl.parentNode.insertBefore(wrapper, selectEl);
    wrapper.appendChild(selectEl);
    selectEl.classList.add("custom-select-native");
    selectEl.tabIndex = -1;

    const trigger = document.createElement("button");
    trigger.type = "button";
    trigger.className = "custom-select-trigger";
    trigger.setAttribute("aria-haspopup", "listbox");
    trigger.setAttribute("aria-expanded", "false");
    trigger.innerHTML = `<span class="custom-select-label"></span>${ICONS.chevronDown}`;
    trigger.addEventListener("click", (e) => {
      e.stopPropagation();
      const isOpen = wrapper.classList.contains("open");
      document.querySelectorAll(".custom-select.open").forEach((other) => {
        if (other !== wrapper) closeCustomSelect(other);
      });
      if (isOpen) {
        closeCustomSelect(wrapper);
      } else {
        wrapper.classList.add("open");
        menu.classList.remove("hidden");
        trigger.setAttribute("aria-expanded", "true");
      }
    });

    const menu = document.createElement("div");
    menu.className = "custom-select-menu hidden";
    menu.setAttribute("role", "listbox");

    wrapper.appendChild(trigger);
    wrapper.appendChild(menu);
  }

  const triggerLabel = wrapper.querySelector(".custom-select-label");
  const menu = wrapper.querySelector(".custom-select-menu");
  menu.innerHTML = "";

  const options = Array.from(selectEl.options);
  const selectedOpt = options.find((o) => o.value === selectEl.value) || options[0];
  if (triggerLabel) {
    triggerLabel.textContent = selectedOpt ? selectedOpt.textContent : "";
  }

  options.forEach((opt) => {
    const item = document.createElement("button");
    item.type = "button";
    const isSelected = opt.value === selectEl.value;
    item.className = "custom-select-option" + (isSelected ? " selected" : "");
    item.setAttribute("role", "option");
    item.setAttribute("aria-selected", String(isSelected));
    item.innerHTML = `<span class="opt-text">${escapeHtml(opt.textContent)}</span>${ICONS.check}`;
    item.addEventListener("click", (e) => {
      e.stopPropagation();
      selectEl.value = opt.value;
      closeCustomSelect(wrapper);
      syncCustomSelect(selectId);
      selectEl.dispatchEvent(new Event("change", { bubbles: true }));
    });
    menu.appendChild(item);
  });
}

function toggleAddDropdown(event) {
  event.stopPropagation();
  const menu = document.getElementById("addDropdownMenu");
  const btn = document.getElementById("btnAddDropdown");
  if (!menu) return;
  const isHidden = menu.classList.toggle("hidden");
  if (btn) btn.setAttribute("aria-expanded", String(!isHidden));
}

function handleAddMenuSelect(section) {
  const menu = document.getElementById("addDropdownMenu");
  const btn = document.getElementById("btnAddDropdown");
  if (menu) menu.classList.add("hidden");
  if (btn) btn.setAttribute("aria-expanded", "false");
  addManualItem(section);
}

async function fetchState() {
  try {
    const res = await fetch("/api/state");
    const data = await res.json();
    applyBackendState(data);
  } catch (err) {
    showToast("Erro ao carregar estado do agente: " + err.message);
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
  if (!dot) return;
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
    label.textContent = "Conversa com o agente entrevistador";
    switchPreviewSource("master");
  } else if (mode === "add_item") {
    label.textContent = "Entrevista focada (Novo projeto ou experiência)";
    switchPreviewSource("master");
  } else if (mode === "job_tailor") {
    label.textContent = "Conversa com o estrategista de vagas";
    if (appState.chat_history.active_tailored_cv) {
      switchPreviewSource("tailored");
    }
  } else if (mode === "learn_reference") {
    label.textContent = "Ensinar novo formato de referência ao agente";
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

function createAssistantEntryElement(innerHtml) {
  const entry = document.createElement("div");
  entry.className = "msg-entry";
  entry.innerHTML = `
    <div class="msg-avatar" aria-hidden="true">${ICONS.sparkAgent}</div>
    <div class="msg-body">
      <div class="msg-author">CVForge</div>
      ${innerHtml}
    </div>
  `;
  return entry;
}

let userToggledTopPanel = null; // null = auto, true = collapsed, false = expanded

function toggleTopModePanel() {
  const activePanel = document.getElementById("panel-" + appState.currentMode);
  if (!activePanel) return;
  const isCurrentlyHidden = activePanel.classList.contains("hidden");
  userToggledTopPanel = !isCurrentlyHidden;
  activePanel.classList.toggle("hidden", userToggledTopPanel);
  updateToggleTopPanelLabel(!userToggledTopPanel);
}

function updateToggleTopPanelLabel(isPanelVisible) {
  const lbl = document.getElementById("lblToggleTopPanel");
  if (!lbl) return;
  lbl.textContent = isPanelVisible ? "Recolher topo" : "Mostrar atalhos";
}

function formatAgentMarkdown(rawText) {
  let safe = escapeHtml(rawText || "");
  safe = safe.replace(/^---$/gm, '<hr class="msg-divider" />');
  safe = safe.replace(/^#{1,4}\s+(.+)$/gm, '<h4 class="msg-heading">$1</h4>');
  safe = safe.replace(/\*\*([^*]+)\*\*/g, "<strong>$1</strong>");
  safe = safe.replace(/\*([^*\n]+)\*/g, "<em>$1</em>");
  safe = safe.replace(/`([^`\n]+)`/g, "<code>$1</code>");
  return safe;
}

/* RENDER CHAT MESSAGES (Figma Tela 1 Editorial Style) */
function renderChatMessages() {
  const container = document.getElementById("chatMessages");
  container.innerHTML = "";

  const isJobMode = appState.currentMode === "job_tailor";
  const messages = isJobMode
    ? appState.chat_history.job_chat || []
    : appState.chat_history.master_chat || [];

  const activePanel = document.getElementById("panel-" + appState.currentMode);
  if (activePanel && (appState.currentMode === "master_builder" || appState.currentMode === "add_item")) {
    const shouldCollapse = userToggledTopPanel !== null ? userToggledTopPanel : messages.length > 0;
    activePanel.classList.toggle("hidden", shouldCollapse);
    updateToggleTopPanelLabel(!shouldCollapse);
  } else if (activePanel) {
    updateToggleTopPanelLabel(!activePanel.classList.contains("hidden"));
  }

  if (messages.length === 0) {
    let bodyHtml = "";
    if (appState.currentMode === "master_builder") {
      bodyHtml = `
        <div class="msg-text">Olá, eu sou o agente CVForge. Estou configurado com a metodologia STAR + XYZ + Tech Stack por experiência (recomendada por Augusto Galego) para alta aprovação em ATS.</div>
        <div class="msg-text"><strong>Como você prefere começar a consolidar o seu Currículo Mestre?</strong></div>
        <div class="msg-steps">
          <div class="msg-step-row">
            <span class="step-badge">1</span>
            <span>Clique em <strong>Importar currículo atual (PDF)</strong> ou cole o texto aqui no chat para eu auditar e te entrevistar.</span>
          </div>
          <div class="msg-step-row">
            <span class="step-badge">2</span>
            <span>Ou clique em <strong>Entrevista guiada do zero</strong> para construirmos passo a passo.</span>
          </div>
        </div>
      `;
    } else if (appState.currentMode === "add_item") {
      bodyHtml = `
        <div class="msg-text"><strong>Modo Incremental: Novo Projeto ou Experiência</strong></div>
        <div class="msg-text">Conte livremente sobre um projeto finalizado ou uma experiência profissional. Farei 2 ou 3 perguntas objetivas para extrair tecnologias específicas e métricas reais em formato STAR/XYZ.</div>
      `;
    } else if (appState.currentMode === "job_tailor") {
      bodyHtml = `
        <div class="msg-text"><strong>Modo Estrategista de Vagas</strong></div>
        <div class="msg-text">Cole a descrição da vaga no painel acima e selecione <strong>Analisar Vaga e Adaptar</strong>. Vou cruzar com seu Currículo Mestre, perguntar sobre requisitos ainda não documentados e gerar a versão otimizada para ATS.</div>
      `;
    } else {
      bodyHtml = `
        <div class="msg-text"><strong>Modo Aprendiz de Referências (Playbook)</strong></div>
        <div class="msg-text">Envie um currículo de referência em PDF/imagem no botão acima ou descreva uma diretriz de recrutamento aqui no chat para atualizar o Playbook permanente.</div>
      `;
    }
    container.appendChild(createAssistantEntryElement(bodyHtml));
    return;
  }

  messages.forEach((m) => {
    if (m.role === "user") {
      const bubble = document.createElement("div");
      bubble.className = "msg-bubble msg-user";
      bubble.textContent = m.content;
      container.appendChild(bubble);
      return;
    }

    const entry = createAssistantEntryElement(`<div class="msg-text"></div>`);
    const textEl = entry.querySelector(".msg-text");
    textEl.innerHTML = formatAgentMarkdown(m.content);

    if (m.thought || (m.actions && m.actions.length > 0)) {
      const telemetry = document.createElement("div");
      telemetry.className = "agent-telemetry";
      if (m.thought) {
        const t = document.createElement("div");
        t.textContent = "Raciocínio: " + m.thought;
        telemetry.appendChild(t);
      }
      if (m.actions && m.actions.length > 0) {
        m.actions.forEach((act) => {
          const a = document.createElement("div");
          a.className = "telemetry-action";
          a.textContent = "Ação executada: " + act;
          telemetry.appendChild(a);
        });
      }
      entry.querySelector(".msg-body").appendChild(telemetry);
    }
    container.appendChild(entry);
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

function cleanTextForDisplay(str) {
  return String(str || "").replace(/\s*—\s*/g, " : ");
}

function formatObjectiveEduPeriod(raw) {
  let s = cleanTextForDisplay(raw || "");
  if (!s) return "";
  const parenMatch = s.match(/(?:conclus[aã]o|previs[aã]o|expected|graduation)\s*:?\s*([A-Za-zÀ-ÿ]+)\s*[/de\s-]*(\d{4})/i);
  if (parenMatch) {
    return `${parenMatch[1]} ${parenMatch[2]}`;
  }
  s = s
    .replace(/\(.*?(?:previs[aã]o|conclus[aã]o).*?\)/gi, "")
    .replace(/^(?:previs[aã]o de conclus[aã]o|conclus[aã]o|expected)\s*:?\s*/i, "")
    .replace(/([A-Za-zÀ-ÿ]+)\/(\d{4})/, "$1 $2")
    .trim();
  return s;
}

function getLayoutMetaFromCv(cv) {
  if (!cv || !Array.isArray(cv.raw_notes)) return {};
  const metaNote = cv.raw_notes.find((n) => typeof n === "string" && n.startsWith("__LAYOUT_META__:"));
  if (!metaNote) return {};
  try {
    return JSON.parse(metaNote.slice("__LAYOUT_META__:".length));
  } catch (e) {
    return {};
  }
}

/* RENDER LIVE EDITABLE ATS A4 SHEET */
function renderResumeSheet() {
  const sheet = document.getElementById("cvPaperSheet");
  const cv = getActiveCvObject();
  if (!cv) return;

  const header = cv.header || {};
  const layoutMeta = getLayoutMetaFromCv(cv);
  if (layoutMeta.contact_line_1 !== undefined && !header.contact_line_1) {
    header.contact_line_1 = layoutMeta.contact_line_1;
  }
  if (layoutMeta.contact_line_2 !== undefined && !header.contact_line_2) {
    header.contact_line_2 = layoutMeta.contact_line_2;
  }
  if (Array.isArray(layoutMeta.section_order) && (!cv.section_order || cv.section_order.length === 0)) {
    cv.section_order = layoutMeta.section_order;
  }
  const summary = cv.summary || { enabled: false, text: "" };
  document.getElementById("toggleSummaryCheckbox").checked = Boolean(summary.enabled);

  const defaultLine1 = [
    header.email ? `Email: ${header.email}` : "",
    header.location || "",
    header.phone ? `Contato: ${header.phone}` : "",
  ]
    .filter(Boolean)
    .join(" | ");
  const defaultLine2 = [
    header.linkedin ? `LinkedIn: ${header.linkedin}` : "",
    header.github ? `GitHub: ${header.github}` : "",
  ]
    .filter(Boolean)
    .join(" | ");

  const contactLine1 =
    header.contact_line_1 !== undefined && header.contact_line_1 !== ""
      ? header.contact_line_1
      : defaultLine1;
  const contactLine2 =
    header.contact_line_2 !== undefined && header.contact_line_2 !== ""
      ? header.contact_line_2
      : defaultLine2;

  let html = `
    <header class="sc-header">
      <div class="sc-name" contenteditable="true" data-field="header.full_name">${escapeHtml(cleanTextForDisplay(header.full_name || "Seu Nome Completo"))}</div>
      <div class="sc-role" contenteditable="true" data-field="header.target_role">${escapeHtml(cleanTextForDisplay(header.target_role || "Software Engineer"))}</div>
      <div class="sc-contact-line" contenteditable="true" data-field="header.contact_line_1" title="Clique para editar ou mover itens livremente entre as linhas 1 e 2">${escapeHtml(cleanTextForDisplay(contactLine1))}</div>
      <div class="sc-contact-line" contenteditable="true" data-field="header.contact_line_2" title="Clique para editar ou mover itens livremente entre as linhas 1 e 2">${escapeHtml(cleanTextForDisplay(contactLine2))}</div>
    </header>
  `;

  if (summary.enabled) {
    html += `
      <section class="sc-section">
        <div class="sc-section-title" style="display:flex;justify-content:space-between;align-items:center;">
          <span>RESUMO PROFISSIONAL</span>
          <span class="sc-section-controls">
            <button type="button" class="btn-mini-ctrl" onclick="moveSection('summary', -1)" title="Mover seção para cima">↑ Seção</button>
            <button type="button" class="btn-mini-ctrl" onclick="moveSection('summary', 1)" title="Mover seção para baixo">↓ Seção</button>
          </span>
        </div>
        <p contenteditable="true" data-field="summary.text">${escapeHtml(cleanTextForDisplay(summary.text || "Clique para editar seu resumo de 2 a 3 linhas focado no recrutador humano..."))}</p>
      </section>
    `;
  }

  const sectionOrder = Array.isArray(cv.section_order) && cv.section_order.length > 0
    ? cv.section_order
    : ["summary", "experiences", "projects", "education"];

  const sectionsHtmlMap = {};
  if (summary.enabled) {
    sectionsHtmlMap["summary"] = html.split("</header>")[1];
    html = html.split("</header>")[0] + "</header>";
  }

  /* EXPERIENCES */
  const exps = cv.experiences || [];
  if (exps.length > 0) {
    let expHtml = `<section class="sc-section">
      <div class="sc-section-title" style="display:flex;justify-content:space-between;align-items:center;">
        <span>EXPERIÊNCIA</span>
        <span class="sc-section-controls">
          <button type="button" class="btn-mini-ctrl" onclick="moveSection('experiences', -1)" title="Mover seção para cima">↑ Seção</button>
          <button type="button" class="btn-mini-ctrl" onclick="moveSection('experiences', 1)" title="Mover seção para baixo">↓ Seção</button>
        </span>
      </div>`;
    exps.forEach((exp, idx) => {
      const bulletsHtml = (exp.bullets || [])
        .map(
          (b, bIdx) =>
            `<li contenteditable="true" data-exp-idx="${idx}" data-bullet-idx="${bIdx}">${escapeHtml(cleanTextForDisplay(b))}</li>`
        )
        .join("");
      const techStr = (exp.tech_stack || []).join(", ");
      expHtml += `
        <div class="sc-entry">
          <div class="sc-entry-controls">
            <button type="button" class="btn-mini-ctrl" onclick="moveItemInCv('experiences', ${idx}, -1)" title="Subir experiência">↑</button>
            <button type="button" class="btn-mini-ctrl" onclick="moveItemInCv('experiences', ${idx}, 1)" title="Descer experiência">↓</button>
            <button type="button" class="btn-mini-ctrl" onclick="addBulletToItem('experiences', ${idx})" title="Adicionar bullet">+ Bullet</button>
            <button type="button" class="btn-mini-ctrl" onclick="removeItemFromCv('experiences', ${idx})" title="Remover experiência" aria-label="Remover experiência">${ICONS.trash}</button>
          </div>
          <div class="sc-entry-header">
            <div class="sc-entry-title">
              <span contenteditable="true" data-exp-idx="${idx}" data-exp-field="role">${escapeHtml(cleanTextForDisplay(exp.role))}</span> -
              <span contenteditable="true" data-exp-idx="${idx}" data-exp-field="company">${escapeHtml(cleanTextForDisplay(exp.company))}</span>
            </div>
            <div class="sc-entry-period" contenteditable="true" data-exp-idx="${idx}" data-exp-field="period">${escapeHtml(cleanTextForDisplay(exp.period))}</div>
          </div>
          <ul class="sc-bullets">${bulletsHtml}</ul>
          <div class="sc-tech-stack">
            Tech Stack: <span contenteditable="true" data-exp-idx="${idx}" data-exp-field="tech_stack">${escapeHtml(techStr)}</span>
          </div>
        </div>
      `;
    });
    expHtml += `</section>`;
    sectionsHtmlMap["experiences"] = expHtml;
  }

  /* PROJECTS */
  const projs = cv.projects || [];
  if (projs.length > 0) {
    let projHtml = `<section class="sc-section">
      <div class="sc-section-title" style="display:flex;justify-content:space-between;align-items:center;">
        <span>PROJETOS</span>
        <span class="sc-section-controls">
          <button type="button" class="btn-mini-ctrl" onclick="moveSection('projects', -1)" title="Mover seção para cima">↑ Seção</button>
          <button type="button" class="btn-mini-ctrl" onclick="moveSection('projects', 1)" title="Mover seção para baixo">↓ Seção</button>
        </span>
      </div>`;
    projs.forEach((proj, idx) => {
      const bulletsHtml = (proj.bullets || [])
        .map(
          (b, bIdx) =>
            `<li contenteditable="true" data-proj-idx="${idx}" data-bullet-idx="${bIdx}">${escapeHtml(cleanTextForDisplay(b))}</li>`
        )
        .join("");
      const techStr = (proj.tech_stack || []).join(", ");
      projHtml += `
        <div class="sc-entry">
          <div class="sc-entry-controls">
            <button type="button" class="btn-mini-ctrl" onclick="moveItemInCv('projects', ${idx}, -1)" title="Subir projeto">↑</button>
            <button type="button" class="btn-mini-ctrl" onclick="moveItemInCv('projects', ${idx}, 1)" title="Descer projeto">↓</button>
            <button type="button" class="btn-mini-ctrl" onclick="addBulletToItem('projects', ${idx})" title="Adicionar bullet">+ Bullet</button>
            <button type="button" class="btn-mini-ctrl" onclick="removeItemFromCv('projects', ${idx})" title="Remover projeto" aria-label="Remover projeto">${ICONS.trash}</button>
          </div>
          <div class="sc-entry-header">
            <div class="sc-entry-title">
              <span contenteditable="true" data-proj-idx="${idx}" data-proj-field="name">${escapeHtml(cleanTextForDisplay(proj.name))}</span> -
              <span contenteditable="true" data-proj-idx="${idx}" data-proj-field="role_or_context">${escapeHtml(cleanTextForDisplay(proj.role_or_context))}</span>
            </div>
            <div class="sc-entry-period" contenteditable="true" data-proj-idx="${idx}" data-proj-field="period">${escapeHtml(cleanTextForDisplay(proj.period))}</div>
          </div>
          <ul class="sc-bullets">${bulletsHtml}</ul>
          <div class="sc-tech-stack">
            Tech Stack: <span contenteditable="true" data-proj-idx="${idx}" data-proj-field="tech_stack">${escapeHtml(techStr)}</span>
          </div>
        </div>
      `;
    });
    projHtml += `</section>`;
    sectionsHtmlMap["projects"] = projHtml;
  }

  /* EDUCATION & 1-LINE LANGUAGE */
  const edus = cv.education || [];
  let eduHtml = `<section class="sc-section">
    <div class="sc-section-title" style="display:flex;justify-content:space-between;align-items:center;">
      <span>EDUCAÇÃO</span>
      <span class="sc-section-controls">
        <button type="button" class="btn-mini-ctrl" onclick="moveSection('education', -1)" title="Mover seção para cima">↑ Seção</button>
        <button type="button" class="btn-mini-ctrl" onclick="moveSection('education', 1)" title="Mover seção para baixo">↓ Seção</button>
      </span>
    </div>`;
  edus.forEach((edu, idx) => {
    eduHtml += `
      <div class="sc-entry">
        <div class="sc-entry-controls">
          <button type="button" class="btn-mini-ctrl" onclick="moveItemInCv('education', ${idx}, -1)" title="Subir formação">↑</button>
          <button type="button" class="btn-mini-ctrl" onclick="moveItemInCv('education', ${idx}, 1)" title="Descer formação">↓</button>
          <button type="button" class="btn-mini-ctrl" onclick="removeItemFromCv('education', ${idx})" title="Remover formação" aria-label="Remover formação">${ICONS.trash}</button>
        </div>
        <div>
          <strong contenteditable="true" data-edu-idx="${idx}" data-edu-field="degree">${escapeHtml(cleanTextForDisplay(edu.degree))}</strong> -
          <span contenteditable="true" data-edu-idx="${idx}" data-edu-field="institution">${escapeHtml(cleanTextForDisplay(edu.institution))}</span> -
          <span contenteditable="true" data-edu-idx="${idx}" data-edu-field="period">${escapeHtml(formatObjectiveEduPeriod(edu.period))}</span>
        </div>
        <div class="sc-contact-line" contenteditable="true" data-edu-idx="${idx}" data-edu-field="details">${escapeHtml(cleanTextForDisplay(edu.details || ""))}</div>
      </div>
    `;
  });
  eduHtml += `
    <div class="sc-language-line" contenteditable="true" data-field="language_line">${escapeHtml(cleanTextForDisplay(cv.language_line || "Inglês: Nível A2"))}</div>
  </section>`;
  sectionsHtmlMap["education"] = eduHtml;

  sectionOrder.forEach((secKey) => {
    if (sectionsHtmlMap[secKey]) {
      html += sectionsHtmlMap[secKey];
    }
  });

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

  // Sincroniza contact_line_1 e contact_line_2 com os campos legados de header
  // para funcionar 100% no Salvar e no PDF mesmo sem reiniciar o servidor Python!
  if (cv.header && cv.header.contact_line_1 !== undefined) {
    const l1Parts = cv.header.contact_line_1.split("|").map((s) => s.trim()).filter(Boolean);
    if (l1Parts.length > 0 && /^e-?mail\s*:/i.test(l1Parts[0])) {
      cv.header.email = l1Parts[0].replace(/^e-?mail\s*:\s*/i, "").trim();
      cv.header.location = l1Parts.slice(1).join(" | ");
    } else {
      cv.header.email = "";
      cv.header.location = cv.header.contact_line_1;
    }
  }
  if (cv.header && cv.header.contact_line_2 !== undefined) {
    const l2Parts = cv.header.contact_line_2.split("|").map((s) => s.trim()).filter(Boolean);
    let newLinkedin = "";
    let newGithub = "";
    let newPhone = "";
    l2Parts.forEach((p) => {
      if (/^linkedin\s*:/i.test(p)) {
        newLinkedin = p.replace(/^linkedin\s*:\s*/i, "").trim();
      } else if (/^github\s*:/i.test(p)) {
        newGithub = p.replace(/^github\s*:\s*/i, "").trim();
      } else if (/^(phone|tel|telefone|cel|contato)\s*:/i.test(p)) {
        newPhone = p.replace(/^(phone|tel|telefone|cel|contato)\s*:\s*/i, "").trim();
      } else if (!newGithub) {
        newGithub = p;
      } else {
        newPhone = p;
      }
    });
    cv.header.linkedin = newLinkedin;
    cv.header.github = newGithub;
    cv.header.phone = newPhone;
  }

  // Salva backup das linhas customizadas de cabeçalho e ordem de seções em raw_notes
  // para garantir 100% de persistência mesmo se o servidor Python antigo não tiver sido reiniciado!
  const notes = Array.isArray(cv.raw_notes)
    ? cv.raw_notes.filter((n) => typeof n === "string" && !n.startsWith("__LAYOUT_META__:"))
    : [];
  notes.push(
    "__LAYOUT_META__:" +
      JSON.stringify({
        contact_line_1: cv.header.contact_line_1 || "",
        contact_line_2: cv.header.contact_line_2 || "",
        section_order: cv.section_order || ["summary", "experiences", "projects", "education"],
      })
  );
  cv.raw_notes = notes;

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
    showToast("Alterações salvas na memória do agente.");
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
      company: "Organização",
      period: "Jan 2026 - Presente",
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
      details: "Destaques: Estruturas de Dados, Algoritmos, Engenharia de Software",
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

function moveItemInCv(section, idx, direction) {
  const cv = collectSheetIntoCvObject();
  const list = cv[section];
  if (!Array.isArray(list)) return;
  const newIdx = idx + direction;
  if (newIdx < 0 || newIdx >= list.length) return;
  const temp = list[idx];
  list[idx] = list[newIdx];
  list[newIdx] = temp;

  if (appState.previewSource === "tailored" && appState.chat_history.active_tailored_cv) {
    appState.chat_history.active_tailored_cv = cv;
  } else {
    appState.master_profile = cv;
  }
  renderResumeSheet();
  saveManualEdits();
}

function moveSection(sectionKey, direction) {
  const cv = collectSheetIntoCvObject();
  const order = Array.isArray(cv.section_order) && cv.section_order.length > 0
    ? [...cv.section_order]
    : ["summary", "experiences", "projects", "education"];
  const idx = order.indexOf(sectionKey);
  if (idx === -1) return;
  const newIdx = idx + direction;
  if (newIdx < 0 || newIdx >= order.length) return;
  const temp = order[idx];
  order[idx] = order[newIdx];
  order[newIdx] = temp;
  cv.section_order = order;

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
    "Estou anexando meu currículo atual. Extraia todas as minhas informações para o Currículo Mestre ao lado, faça uma auditoria sincera do que precisa melhorar para passar no ATS (metodologia STAR + XYZ + Tech Stack por experiência) e comece a me entrevistar!"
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
  document.getElementById("attachmentName").textContent = file.name;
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
    showToast("Cole a descrição da vaga antes de analisar.");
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
  btn.innerHTML = `<span>Processando...</span>`;

  const attachment = appState.pendingAttachment;
  clearPendingAttachment();

  const container = document.getElementById("chatMessages");
  const userBubble = document.createElement("div");
  userBubble.className = "msg-bubble msg-user";
  userBubble.textContent = (attachment ? `[Anexo: ${attachment.name}] ` : "") + messageText;
  container.appendChild(userBubble);

  // Skeleton shimmer state while agent processes
  const loadingEntry = createAssistantEntryElement(`
    <div class="msg-skeleton" aria-busy="true" aria-label="O agente CVForge está processando">
      <div class="skeleton-line w-85"></div>
      <div class="skeleton-line w-65"></div>
      <div class="skeleton-line w-45"></div>
    </div>
  `);
  container.appendChild(loadingEntry);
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
      throw new Error(data.error || "Falha ao chamar o agente");
    }
    applyBackendState(data);
    if (data.last_turn && data.last_turn.actions && data.last_turn.actions.length > 0) {
      showToast(data.last_turn.actions.join(" | "));
    }
  } catch (err) {
    const bodyEl = loadingEntry.querySelector(".msg-body");
    if (bodyEl) {
      bodyEl.innerHTML = `
        <div class="msg-author">CVForge</div>
        <div class="msg-text">${escapeHtml(err.message)}</div>
      `;
    }
    showToast(err.message);
    if (err.message.includes("API") || err.message.includes("BYOK")) {
      openConfigModal();
    }
  } finally {
    btn.disabled = false;
    btn.innerHTML = `${ICONS.sendUp}<span>Enviar</span>`;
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
  showToast("Histórico do chat limpo. Seu Currículo Mestre permanece salvo.");
}

async function resetEverythingToZero() {
  const confirmed = window.confirm(
    "Tem certeza que deseja ZERAR TUDO?\n\nIsso vai apagar o histórico de conversas e deixar o modelo de currículo em branco para você começar 100% do zero (sua chave de API continuará salva)."
  );
  if (!confirmed) return;

  const blankProfile = {
    header: {
      full_name: "Seu Nome Completo",
      target_role: "Seu Cargo / Área",
      email: "seu.email@exemplo.com",
      location: "Cidade, UF | Contato: (00) 00000-0000",
      linkedin: "linkedin.com/in/seu-perfil",
      github: "github.com/seu-usuario",
      phone: "",
      contact_line_1: "Email: seu.email@exemplo.com | Cidade, UF | Contato: (00) 00000-0000",
      contact_line_2: "LinkedIn: linkedin.com/in/seu-perfil | GitHub: github.com/seu-usuario",
    },
    summary: {
      enabled: false,
      text: "",
    },
    experiences: [],
    projects: [],
    education: [],
    language_line: "Inglês: Nível A2",
    section_order: ["summary", "experiences", "projects", "education"],
    raw_notes: [
      '__LAYOUT_META__:{"contact_line_1":"Email: seu.email@exemplo.com | Cidade, UF | Contato: (00) 00000-0000","contact_line_2":"LinkedIn: linkedin.com/in/seu-perfil | GitHub: github.com/seu-usuario","section_order":["summary","experiences","projects","education"]}',
    ],
  };

  try {
    await fetch("/api/chat/reset", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ scope: "all" }),
    });
    const res = await fetch("/api/profile", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ target: "master", cv: blankProfile }),
    });
    const data = await res.json();
    switchPreviewSource("master");
    applyBackendState(data);
    const jdInput = document.getElementById("jobDescriptionInput");
    if (jdInput) jdInput.value = "";
    showToast("Histórico apagado e currículo zerado para começar do zero!");
  } catch (err) {
    showToast("Erro ao zerar dados: " + err.message);
  }
}

/* EXPORT ATS PDF */
async function exportAtsPdf() {
  const btn = document.getElementById("btnDownloadPdf");
  btn.disabled = true;
  btn.innerHTML = `<span>Gerando PDF...</span>`;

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
    a.download = `${safeName}_CV.pdf`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    window.URL.revokeObjectURL(url);
    showToast("Currículo em PDF baixado com sucesso.");
  } catch (err) {
    showToast("Aviso PDF: " + err.message);
  } finally {
    btn.disabled = false;
    btn.innerHTML = `${ICONS.download}<span>Baixar PDF</span>`;
  }
}

const PROVIDER_PRESET_MODELS = {
  gemini: [
    { id: "gemini-3.5-flash", label: "gemini-3.5-flash (Recomendado : Rápido, Multimodal e Nível Gratuito)" },
    { id: "gemini-3.8-flash", label: "gemini-3.8-flash (Novo Padrão Flash : Alta performance p/ Agentes)" },
    { id: "gemini-3.5-flash-lite", label: "gemini-3.5-flash-lite (Ultra Rápido : Substituto oficial da linha 2.5)" },
    { id: "gemini-4-argon", label: "gemini-4-argon (Série Gemini 4 : Raciocínio Frontier eficiente)" },
    { id: "gemini-4-hydrogen", label: "gemini-4-hydrogen (Série Gemini 4 : Velocidade máxima para Agentes)" },
    { id: "gemini-4-neon", label: "gemini-4-neon (Série Gemini 4 : Inteligência Frontier rápida)" },
    { id: "gemini-4-carbon", label: "gemini-4-carbon (Série Gemini 4 : Raciocínio profundo de Engenharia)" },
    { id: "gemini-3.1-pro-preview", label: "gemini-3.1-pro-preview (Série Gemini 3 Pro : Raciocínio Avançado)" },
    { id: "gemini-2.5-flash", label: "gemini-2.5-flash [Legado -> redireciona p/ 3.5]" },
  ],
  anthropic: [
    { id: "claude-sonnet-4-5", label: "claude-sonnet-4-5 (Recomendado : Melhor equilíbrio p/ Currículos e Agentes)" },
    { id: "claude-3-7-sonnet-latest", label: "claude-3-7-sonnet-latest (Claude 3.7 Sonnet : Raciocínio híbrido)" },
    { id: "claude-3-5-sonnet-latest", label: "claude-3-5-sonnet-latest (Claude 3.5 Sonnet : Clássico estável)" },
    { id: "claude-3-5-haiku-latest", label: "claude-3-5-haiku-latest (Claude 3.5 Haiku : Ultra rápido e econômico)" },
    { id: "claude-opus-4-1", label: "claude-opus-4-1 (Claude Opus : Raciocínio profundo máximo)" },
  ],
  openai: [
    { id: "gpt-4.1-mini", label: "gpt-4.1-mini (Recomendado : Rápido e econômico)" },
    { id: "gpt-4.1", label: "gpt-4.1 (Modelo principal completo)" },
    { id: "gpt-4o", label: "gpt-4o (Multimodal completo)" },
    { id: "gpt-4o-mini", label: "gpt-4o-mini (Legado econômico)" },
    { id: "o3-mini", label: "o3-mini (Raciocínio rápido)" },
  ],
  groq: [
    { id: "llama-3.3-70b-versatile", label: "llama-3.3-70b-versatile (Recomendado : Gratuito e ultra-rápido na Groq)" },
    { id: "deepseek-r1-distill-llama-70b", label: "deepseek-r1-distill-llama-70b (Raciocínio rápido na Groq)" },
    { id: "llama-3.1-8b-instant", label: "llama-3.1-8b-instant (Velocidade instantânea)" },
    { id: "mixtral-8x7b-32768", label: "mixtral-8x7b-32768 (Mistral na Groq)" },
  ],
  deepseek: [
    { id: "deepseek-chat", label: "deepseek-chat (DeepSeek-V3 : Excelente custo-benefício)" },
    { id: "deepseek-reasoner", label: "deepseek-reasoner (DeepSeek-R1 : Raciocínio profundo)" },
  ],
  openrouter: [
    { id: "anthropic/claude-sonnet-4.5", label: "anthropic/claude-sonnet-4.5 (Claude via OpenRouter)" },
    { id: "google/gemini-3.5-flash", label: "google/gemini-3.5-flash (Gemini via OpenRouter)" },
    { id: "openai/gpt-4.1-mini", label: "openai/gpt-4.1-mini (OpenAI via OpenRouter)" },
    { id: "deepseek/deepseek-chat", label: "deepseek/deepseek-chat (DeepSeek V3 via OpenRouter)" },
    { id: "meta-llama/llama-3.3-70b-instruct:free", label: "meta-llama/llama-3.3-70b-instruct:free (Gratuito no OpenRouter)" },
  ],
  xai: [
    { id: "grok-3-mini", label: "grok-3-mini (Rápido e eficiente)" },
    { id: "grok-3", label: "grok-3 (Modelo principal da xAI)" },
    { id: "grok-2-latest", label: "grok-2-latest (Grok 2 estável)" },
  ],
  mistral: [
    { id: "mistral-large-latest", label: "mistral-large-latest (Modelo principal da Mistral)" },
    { id: "mistral-small-latest", label: "mistral-small-latest (Rápido e econômico)" },
    { id: "codestral-latest", label: "codestral-latest (Especialista em tecnologia e código)" },
  ],
  ollama: [
    { id: "llama3.1", label: "llama3.1 (Meta Llama 3.1 Local)" },
    { id: "qwen2.5", label: "qwen2.5 (Excelente para JSON estruturado)" },
    { id: "mistral", label: "mistral (Rápido e leve)" },
    { id: "deepseek-r1", label: "deepseek-r1 (Raciocínio Local)" },
  ],
  custom: [],
};

/* BYOK CONFIG MODAL */
function openConfigModal() {
  const cfg = appState.config || {};
  document.getElementById("cfgProvider").value = cfg.provider || "gemini";
  document.getElementById("cfgApiKey").value = "";
  document.getElementById("cfgApiKey").placeholder = cfg.has_api_key
    ? "•••••••••••••••• (Já configurada : digite apenas se quiser trocar)"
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
  customOpt.textContent = "Outro modelo (digitar manualmente)...";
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
  syncCustomSelect("cfgProvider");
  syncCustomSelect("cfgModelSelect");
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
  const apiKeyLabel = document.getElementById("apiKeyLabel");
  const ollamaGroup = document.getElementById("ollamaUrlGroup");
  const baseUrlInput = document.getElementById("cfgBaseUrl");
  const baseUrlLabel = document.getElementById("baseUrlLabel");
  const baseUrlHint = document.getElementById("baseUrlHint");
  const hint = document.getElementById("modelHint");

  const presetList = PROVIDER_PRESET_MODELS[provider] || [];
  const defaultModel =
    preferredModel || (presetList.length > 0 ? presetList[0].id : "");

  populateModelSelect(provider, defaultModel);

  if (provider === "ollama") {
    apiKeyGroup.classList.add("hidden");
    ollamaGroup.classList.remove("hidden");
    if (baseUrlLabel) baseUrlLabel.textContent = "URL do Ollama Local";
    if (!baseUrlInput.value || !baseUrlInput.value.includes("11434")) {
      baseUrlInput.value = "http://localhost:11434";
    }
    if (baseUrlHint) baseUrlHint.innerHTML = "Padrão local: <code>http://localhost:11434</code>";
    hint.innerHTML = "Certifique-se de que o Ollama está rodando localmente (ex: <code>ollama run llama3.1</code>).";
  } else if (provider === "custom") {
    apiKeyGroup.classList.remove("hidden");
    if (apiKeyLabel) apiKeyLabel.textContent = "Sua API Key (Opcional para servidores locais como LM Studio)";
    ollamaGroup.classList.remove("hidden");
    if (baseUrlLabel) baseUrlLabel.textContent = "URL do Endpoint Compatível com OpenAI (/v1/chat/completions)";
    if (baseUrlInput.value === "http://localhost:11434") {
      baseUrlInput.value = "http://localhost:1234/v1/chat/completions";
    }
    if (baseUrlHint) {
      baseUrlHint.innerHTML =
        "Exemplos: LM Studio (<code>http://localhost:1234/v1/chat/completions</code>), Together AI, Fireworks, Azure, vLLM.";
    }
    hint.innerHTML = "Digite acima a URL do provedor e abaixo o ID do modelo que deseja utilizar.";
  } else {
    apiKeyGroup.classList.remove("hidden");
    if (apiKeyLabel) apiKeyLabel.textContent = `Sua API Key (${provider.toUpperCase()})`;
    ollamaGroup.classList.add("hidden");

    const providerHints = {
      gemini: "Linha 3.5/3.8 (<code>gemini-3.5-flash</code> / <code>gemini-3.8-flash</code>) e Série 4 (<code>gemini-4-argon</code>).",
      anthropic: "Suporta leitura direta de PDF e imagem via Claude Sonnet / Haiku / Opus (chaves <code>sk-ant-...</code>).",
      openai: "Escolha um modelo oficial da OpenAI (chaves <code>sk-...</code>) ou selecione 'Outro modelo'.",
      groq: "A Groq oferece inferência ultra-rápida e tier gratuito generoso em <code>console.groq.com</code> (chaves <code>gsk_...</code>).",
      deepseek: "Use sua chave da plataforma oficial DeepSeek (<code>platform.deepseek.com</code>).",
      openrouter: "Com uma única chave do <code>openrouter.ai</code> você pode rodar qualquer modelo (Claude, Gemini, GPT, Llama).",
      xai: "Use sua chave do console da xAI (<code>console.x.ai</code>) para rodar o Grok.",
      mistral: "Use sua chave de <code>console.mistral.ai</code> para rodar Mistral Large ou Codestral.",
    };
    hint.innerHTML = providerHints[provider] || "Selecione um modelo da lista ou digite manualmente.";
  }
}

async function detectModelsFromApi() {
  showToast("Consultando modelos disponíveis na sua chave de API...");
  try {
    const res = await fetch("/api/models");
    const data = await res.json();
    if (data.models && data.models.length > 0) {
      const provider = document.getElementById("cfgProvider").value;
      const current = getSelectedModelValue();
      populateModelSelect(provider, current, data.models);
      showToast(`${data.models.length} modelos compatíveis encontrados na sua chave.`);
    } else {
      showToast("Salve sua API Key primeiro para detectar modelos automaticamente.");
    }
  } catch (err) {
    showToast("Não foi possível listar modelos da API: " + err.message);
  }
}

function getSelectedModelValue() {
  const selectEl = document.getElementById("cfgModelSelect");
  const customInput = document.getElementById("cfgModelCustom");
  if (selectEl.value === "__custom__") {
    return customInput.value.trim() || "gemini-3.5-flash";
  }
  return selectEl.value || "gemini-3.5-flash";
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
  showToast(`IA conectada com o modelo ${model}.`);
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
    div.textContent = `${idx + 1}. ${cleanTextForDisplay(rule)}`;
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
  showToast("Nova diretriz adicionada ao Playbook do agente.");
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
