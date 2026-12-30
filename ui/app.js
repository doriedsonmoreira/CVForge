/*
 * Módulo 3.3: Lógica Interativa da Janela Desktop (ui/app.js)
 * Conecta o Chat do Agente, o Live Preview Editável (XYZ + Tech Stack) e o Exportador PDF ATS.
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
  speech: { available: true, engine: "faster-whisper", model: "small", model_cached: false },
};

/* LUCIDE & BRAND SVG ICON PRIMITIVES (Opção E: Folha + Bigorna + Faísca Âmbar) */
const ICONS = {
  sparkAgent: `<svg class="icon-svg" width="16" height="16" viewBox="0 0 256 256" fill="none" xmlns="http://www.w3.org/2000/svg" aria-hidden="true"><path d="M160 44H86C70.536 44 58 56.536 58 72V188C58 203.464 70.536 216 86 216H170C185.464 216 198 203.464 198 188V94" stroke="#F2F3F5" stroke-width="18" stroke-linecap="round" stroke-linejoin="round"/><line x1="88" y1="84" x2="144" y2="84" stroke="#A1A5AE" stroke-width="14" stroke-linecap="round"/><path d="M76 140L102 133H176V146H160C150 149 147 160 155 172H167V185H137L132 177H114L109 185H85V172H97C105 160 102 150 91 147L76 140Z" fill="#F2F3F5"/><path d="M194 30L202 52L224 60L202 68L194 90L186 68L164 60L186 52L194 30Z" fill="#F59E0B"/></svg>`,
  gripVertical: `<svg class="icon-svg" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="9" cy="12" r="1"/><circle cx="9" cy="5" r="1"/><circle cx="9" cy="19" r="1"/><circle cx="15" cy="12" r="1"/><circle cx="15" cy="5" r="1"/><circle cx="15" cy="19" r="1"/></svg>`,
  arrowUp: `<svg class="icon-svg" width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m5 12 7-7 7 7"/><path d="M12 19V5"/></svg>`,
  arrowDown: `<svg class="icon-svg" width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 5v14"/><path d="m19 12-7 7-7-7"/></svg>`,
  plus: `<svg class="icon-svg" width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 12h14"/><path d="M12 5v14"/></svg>`,
  trash: `<svg class="icon-svg" width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 6h18"/><path d="M19 6v14c0 1-1 2-2 2H7c-1 0-2-1-2-2V6"/><path d="M8 6V4c0-1 1-2 2-2h4c1 0 2 1 2 2v2"/></svg>`,
  sendUp: `<svg class="icon-svg" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m5 12 7-7 7 7"/><path d="M12 19V5"/></svg>`,
  download: `<svg class="icon-svg" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="7 10 12 15 17 10"/><line x1="12" x2="12" y1="15" y2="3"/></svg>`,
  chevronDown: `<svg class="icon-svg custom-select-chevron" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m6 9 6 6 6-6"/></svg>`,
  check: `<svg class="icon-svg opt-check" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M20 6 9 17l-5-5"/></svg>`,
};

document.addEventListener("DOMContentLoaded", () => {
  initCustomSelects();
  initComposerResize();
  initSheetPageObserver();
  fetchState();
  startLiveDiskSync();

  document.addEventListener("click", (e) => {
    const wrap = document.getElementById("addDropdownWrap");
    const menu = document.getElementById("addDropdownMenu");
    const btn = document.getElementById("btnAddDropdown");
    if (wrap && menu && !wrap.contains(e.target)) {
      menu.classList.add("hidden");
      if (btn) btn.setAttribute("aria-expanded", "false");
    }

    const layoutWrap = document.getElementById("layoutPopoverWrap");
    const layoutPop = document.getElementById("layoutPopover");
    const layoutBtn = document.getElementById("btnPageLayout");
    if (layoutWrap && layoutPop && !layoutWrap.contains(e.target)) {
      layoutPop.classList.add("hidden");
      if (layoutBtn) layoutBtn.setAttribute("aria-expanded", "false");
    }

    document.querySelectorAll(".custom-select.open").forEach((cs) => {
      if (!cs.contains(e.target)) {
        closeCustomSelect(cs);
      }
    });

    document.querySelectorAll(".sc-gutter-wrap.open").forEach((gw) => {
      if (!gw.contains(e.target)) {
        closeGutterMenu(gw);
      }
    });
  });

  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape") {
      if (voiceState.isRecording && !voiceState.isTranscribing) {
        e.preventDefault();
        cancelVoiceRecording();
        return;
      }
      closeAllGutterMenus();
      closeLayoutPopover();
      closeOverflowDownloadModal();
    }
  });
});

function closeGutterMenu(wrap) {
  wrap.classList.remove("open", "flip-up");
  const menu = wrap.querySelector(".sc-block-menu");
  const btn = wrap.querySelector(".sc-gutter-btn");
  if (menu) menu.classList.add("hidden");
  if (btn) btn.setAttribute("aria-expanded", "false");
}

function closeAllGutterMenus() {
  document.querySelectorAll(".sc-gutter-wrap.open").forEach((gw) => closeGutterMenu(gw));
}

function toggleGutterMenu(event, btnEl) {
  event.stopPropagation();
  const wrap = btnEl.closest(".sc-gutter-wrap");
  if (!wrap) return;
  const menu = wrap.querySelector(".sc-block-menu");
  const isOpen = wrap.classList.contains("open");

  closeAllGutterMenus();
  if (isOpen) return;

  wrap.classList.add("open");
  if (menu) {
    menu.classList.remove("hidden");
    const rect = menu.getBoundingClientRect();
    if (rect.bottom > window.innerHeight - 16) {
      wrap.classList.add("flip-up");
    }
  }
  btnEl.setAttribute("aria-expanded", "true");
}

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

function startLiveDiskSync() {
  setInterval(async () => {
    const btnSend = document.getElementById("btnSendChat");
    if (btnSend && btnSend.disabled) return;
    const activeEl = document.activeElement;
    if (activeEl && activeEl.closest && activeEl.closest("#cvPaperSheet")) return;
    try {
      const res = await fetch("/api/state");
      if (!res.ok) return;
      const data = await res.json();
      const prevMaster = JSON.stringify(appState.master_profile || {});
      const nextMaster = JSON.stringify(data.master_profile || {});
      const prevTailored = JSON.stringify((appState.chat_history || {}).active_tailored_cv || {});
      const nextTailored = JSON.stringify((data.chat_history || {}).active_tailored_cv || {});
      if (prevMaster !== nextMaster || prevTailored !== nextTailored) {
        applyBackendState(data);
      }
    } catch (_) {
      // Ignora silenciosamente se o servidor estiver reiniciando
    }
  }, 3500);
}

function applyBackendState(data) {
  appState.serverVersion = data.server_version || null;
  if (data.config) appState.config = data.config;
  if (data.master_profile) appState.master_profile = data.master_profile;
  if (data.guidelines) appState.guidelines = data.guidelines;
  if (data.chat_history) appState.chat_history = data.chat_history;
  if (data.speech) appState.speech = data.speech;

  updateConfigIndicator();
  renderChatMessages();
  renderJobAnalysisCard();
  renderResumeSheet();
}

function updateConfigIndicator() {
  const dot = document.getElementById("apiStatusDot");
  if (!dot) return;
  const provider = appState.config.provider || "gemini";
  if (provider === "ollama" || provider === "antigravity" || appState.config.has_api_key) {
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

function sanitizeDisplayReply(rawText) {
  let text = String(rawText || "").trim();
  if (!text) return "";

  const looksLikeCvJson = (s) =>
    /"(?:header|updated_master_profile|updated_tailored_cv|section_order|contact_line_1|experiences)"\s*:/.test(s);

  if (text.startsWith("{") && looksLikeCvJson(text)) {
    try {
      const parsed = JSON.parse(text);
      if (parsed && typeof parsed.reply === "string" && parsed.reply.trim()) {
        text = parsed.reply.trim();
      } else {
        return "Pronto! Atualizei as informações diretamente no currículo ao lado.";
      }
    } catch (_) {
      const m = text.match(/"reply"\s*:\s*"((?:\\.|[^"\\])*)/);
      if (m && m[1]) {
        text = m[1]
          .replace(/\\n/g, "\n")
          .replace(/\\"/g, '"')
          .replace(/\\\\/g, "\\")
          .trim();
      } else {
        return "Pronto! Atualizei as informações diretamente no currículo ao lado.";
      }
    }
  }

  text = text.replace(/```(?:json)?\s*([\s\S]*?)```/gi, (full, inner) =>
    looksLikeCvJson(inner) ? "" : full
  );

  return text.trim() || "Pronto! Atualizei as informações diretamente no currículo ao lado.";
}

function formatAgentMarkdown(rawText) {
  let safe = escapeHtml(sanitizeDisplayReply(rawText));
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
        <div class="msg-text">Olá, eu sou o agente CVForge. Estou configurado com a fórmula XYZ do Google (X → Y → Z) + Tech Stack por experiência para alta aprovação em ATS.</div>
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
        <div class="msg-text">Conte livremente sobre um projeto finalizado ou uma experiência profissional. Farei 2 ou 3 perguntas objetivas para extrair tecnologias específicas e métricas reais na fórmula XYZ do Google.</div>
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

function formatObjectivePeriod(raw) {
  let s = cleanTextForDisplay(raw || "").trim();
  if (!s) return "";

  const monthsFull = {
    jan: "Janeiro", janeiro: "Janeiro",
    fev: "Fevereiro", feb: "Fevereiro", fevereiro: "Fevereiro",
    mar: "Março", marco: "Março", "março": "Março",
    abr: "Abril", apr: "Abril", abril: "Abril",
    mai: "Maio", may: "Maio", maio: "Maio",
    jun: "Junho", junho: "Junho",
    jul: "Julho", julho: "Julho",
    ago: "Agosto", aug: "Agosto", agosto: "Agosto",
    set: "Setembro", sep: "Setembro", setembro: "Setembro",
    out: "Outubro", oct: "Outubro", outubro: "Outubro",
    nov: "Novembro", novembro: "Novembro",
    dez: "Dezembro", dec: "Dezembro", dezembro: "Dezembro",
  };

  const expandToken = (token) => {
    let t = token.trim();
    if (/^(atual|atualmente|present|presente|current|hoje)$/i.test(t)) {
      return "Presente";
    }
    const mmYyyy = t.match(/^(\d{1,2})\/(\d{4})$/);
    if (mmYyyy) {
      const idx = parseInt(mmYyyy[1], 10);
      const byNum = [
        "", "Janeiro", "Fevereiro", "Março", "Abril", "Maio", "Junho",
        "Julho", "Agosto", "Setembro", "Outubro", "Novembro", "Dezembro",
      ];
      if (idx >= 1 && idx <= 12) return `${byNum[idx]} ${mmYyyy[2]}`;
    }
    t = t.replace(/\b([A-Za-zÀ-ÿ]+)\.?[\s/de-]*(\d{4})\b/gi, (_, m, y) => {
      const key = m.toLowerCase();
      return `${monthsFull[key] || m} ${y}`;
    });
    return t;
  };

  if (/\s+[-–—]\s+/.test(s)) {
    const parts = s.split(/\s+[-–—]\s+/);
    return parts.map(expandToken).join(" - ");
  }
  return expandToken(s);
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

  const sectionOrder = Array.isArray(cv.section_order) && cv.section_order.length > 0
    ? cv.section_order
    : ["summary", "experiences", "projects", "education"];

  const exps = cv.experiences || [];
  const projs = cv.projects || [];
  const edus = cv.education || [];

  const visibleSections = sectionOrder.filter((key) => {
    if (key === "summary") return Boolean(summary.enabled);
    if (key === "experiences") return exps.length > 0;
    if (key === "projects") return projs.length > 0;
    if (key === "education") return true;
    return false;
  });

  const renderSectionGutter = (secKey, label) => {
    const vIdx = visibleSections.indexOf(secKey);
    const isFirst = vIdx <= 0;
    const isLast = vIdx === -1 || vIdx >= visibleSections.length - 1;
    return `
      <div class="sc-gutter-wrap sc-gutter-section" contenteditable="false">
        <button type="button" class="sc-gutter-btn" onclick="toggleGutterMenu(event, this)" title="Opções da seção ${label}" aria-label="Opções da seção ${label}" aria-haspopup="menu" aria-expanded="false">
          ${ICONS.gripVertical}
        </button>
        <div class="sc-block-menu hidden" role="menu">
          <div class="sc-menu-label">Seção : ${label}</div>
          <button type="button" class="sc-menu-item" role="menuitem" ${isFirst ? "disabled" : ""} onclick="closeAllGutterMenus(); moveSection('${secKey}', -1)">
            ${ICONS.arrowUp}<span>Mover seção p/ cima</span>
          </button>
          <button type="button" class="sc-menu-item" role="menuitem" ${isLast ? "disabled" : ""} onclick="closeAllGutterMenus(); moveSection('${secKey}', 1)">
            ${ICONS.arrowDown}<span>Mover seção p/ baixo</span>
          </button>
        </div>
      </div>
    `;
  };

  const renderEntryGutter = (section, idx, total, itemLabel, allowBullets) => {
    const isFirst = idx <= 0;
    const isLast = idx >= total - 1;
    const bulletBtn = allowBullets
      ? `<button type="button" class="sc-menu-item" role="menuitem" onclick="closeAllGutterMenus(); addBulletToItem('${section}', ${idx})">
           ${ICONS.plus}<span>Adicionar tópico (bullet)</span>
         </button>`
      : "";
    return `
      <div class="sc-gutter-wrap sc-gutter-entry" contenteditable="false">
        <button type="button" class="sc-gutter-btn" onclick="toggleGutterMenu(event, this)" title="Ações deste item" aria-label="Ações de ${itemLabel}" aria-haspopup="menu" aria-expanded="false">
          ${ICONS.gripVertical}
        </button>
        <div class="sc-block-menu hidden" role="menu">
          <button type="button" class="sc-menu-item" role="menuitem" ${isFirst ? "disabled" : ""} onclick="closeAllGutterMenus(); moveItemInCv('${section}', ${idx}, -1)">
            ${ICONS.arrowUp}<span>Subir posição</span>
          </button>
          <button type="button" class="sc-menu-item" role="menuitem" ${isLast ? "disabled" : ""} onclick="closeAllGutterMenus(); moveItemInCv('${section}', ${idx}, 1)">
            ${ICONS.arrowDown}<span>Descer posição</span>
          </button>
          ${bulletBtn}
          <div class="sc-menu-sep" role="separator"></div>
          <button type="button" class="sc-menu-item danger" role="menuitem" onclick="closeAllGutterMenus(); removeItemFromCv('${section}', ${idx})">
            ${ICONS.trash}<span>Remover ${itemLabel}</span>
          </button>
        </div>
      </div>
    `;
  };

  const sectionsHtmlMap = {};

  if (summary.enabled) {
    sectionsHtmlMap["summary"] = `
      <section class="sc-section">
        <div class="sc-section-title">
          ${renderSectionGutter("summary", "Resumo")}
          <span>RESUMO PROFISSIONAL</span>
        </div>
        <p contenteditable="true" data-field="summary.text">${escapeHtml(cleanTextForDisplay(summary.text || "Clique para editar seu resumo de 2 a 3 linhas focado no recrutador humano..."))}</p>
      </section>
    `;
  }

  /* EXPERIENCES */
  if (exps.length > 0) {
    let expHtml = `<section class="sc-section">
      <div class="sc-section-title">
        ${renderSectionGutter("experiences", "Experiência")}
        <span>EXPERIÊNCIA</span>
      </div>`;
    exps.forEach((exp, idx) => {
      const bulletsHtml = (exp.bullets || [])
        .map(
          (b, bIdx) =>
            `<li class="sc-bullet-item"><span class="sc-bullet-text" contenteditable="true" data-exp-idx="${idx}" data-bullet-idx="${bIdx}" onkeydown="handleBulletKeydown(event, 'experiences', ${idx}, ${bIdx})">${escapeHtml(cleanTextForDisplay(b))}</span><span class="sc-bullet-actions" contenteditable="false"><button type="button" class="sc-bullet-del-btn" onclick="removeBulletFromItem('experiences', ${idx}, ${bIdx})" title="Remover este tópico (bullet)" aria-label="Remover este tópico">${ICONS.trash}</button></span></li>`
        )
        .join("");
      const techStr = (exp.tech_stack || []).join(", ");
      expHtml += `
        <div class="sc-entry">
          ${renderEntryGutter("experiences", idx, exps.length, "experiência", true)}
          <div class="sc-entry-header">
            <div class="sc-entry-title">
              <span contenteditable="true" data-exp-idx="${idx}" data-exp-field="role">${escapeHtml(cleanTextForDisplay(exp.role))}</span> -
              <span contenteditable="true" data-exp-idx="${idx}" data-exp-field="company">${escapeHtml(cleanTextForDisplay(exp.company))}</span>
            </div>
            <div class="sc-entry-period" contenteditable="true" data-exp-idx="${idx}" data-exp-field="period">${escapeHtml(formatObjectivePeriod(exp.period))}</div>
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
  if (projs.length > 0) {
    let projHtml = `<section class="sc-section">
      <div class="sc-section-title">
        ${renderSectionGutter("projects", "Projetos")}
        <span>PROJETOS</span>
      </div>`;
    projs.forEach((proj, idx) => {
      const bulletsHtml = (proj.bullets || [])
        .map(
          (b, bIdx) =>
            `<li class="sc-bullet-item"><span class="sc-bullet-text" contenteditable="true" data-proj-idx="${idx}" data-bullet-idx="${bIdx}" onkeydown="handleBulletKeydown(event, 'projects', ${idx}, ${bIdx})">${escapeHtml(cleanTextForDisplay(b))}</span><span class="sc-bullet-actions" contenteditable="false"><button type="button" class="sc-bullet-del-btn" onclick="removeBulletFromItem('projects', ${idx}, ${bIdx})" title="Remover este tópico (bullet)" aria-label="Remover este tópico">${ICONS.trash}</button></span></li>`
        )
        .join("");
      const techStr = (proj.tech_stack || []).join(", ");
      projHtml += `
        <div class="sc-entry">
          ${renderEntryGutter("projects", idx, projs.length, "projeto", true)}
          <div class="sc-entry-header">
            <div class="sc-entry-title">
              <span contenteditable="true" data-proj-idx="${idx}" data-proj-field="name">${escapeHtml(cleanTextForDisplay(proj.name))}</span> -
              <span contenteditable="true" data-proj-idx="${idx}" data-proj-field="role_or_context">${escapeHtml(cleanTextForDisplay(proj.role_or_context))}</span>
            </div>
            <div class="sc-entry-period" contenteditable="true" data-proj-idx="${idx}" data-proj-field="period">${escapeHtml(formatObjectivePeriod(proj.period))}</div>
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
  let eduHtml = `<section class="sc-section">
    <div class="sc-section-title">
      ${renderSectionGutter("education", "Educação")}
      <span>EDUCAÇÃO</span>
    </div>`;
  edus.forEach((edu, idx) => {
    eduHtml += `
      <div class="sc-entry">
        ${renderEntryGutter("education", idx, edus.length, "formação", false)}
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

  sheet.innerHTML = `<div class="sc-sheet-content" id="cvSheetContent">${html}</div>`;
  const activeLayout = getActiveLayoutSettings(cv);
  applyLayoutSettingsToSheet(activeLayout);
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

  // Salva backup das linhas customizadas de cabeçalho, ordem de seções e layout da folha em raw_notes
  const activeLayout = getCurrentSliderLayoutSettings();
  cv.layout_settings = activeLayout;

  const notes = Array.isArray(cv.raw_notes)
    ? cv.raw_notes.filter((n) => typeof n === "string" && !n.startsWith("__LAYOUT_META__:"))
    : [];
  notes.push(
    "__LAYOUT_META__:" +
      JSON.stringify({
        contact_line_1: cv.header.contact_line_1 || "",
        contact_line_2: cv.header.contact_line_2 || "",
        section_order: cv.section_order || ["summary", "experiences", "projects", "education"],
        layout_settings: activeLayout,
      })
  );
  cv.raw_notes = notes;

  return cv;
}

async function saveManualEdits(silent = false) {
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
    if (!silent) {
      showToast("Alterações salvas na memória do agente.");
    }
  } catch (err) {
    if (!silent) {
      showToast("Erro ao salvar edições: " + err.message);
    }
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
      period: "Janeiro 2026 - Presente",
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
      period: "Janeiro 2026 - Março 2026",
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
      period: "Julho 2028",
      details: "Disciplinas Relevantes: Estruturas de Dados, Algoritmos, Engenharia de Software",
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

async function addBulletToItem(section, idx) {
  const cv = collectSheetIntoCvObject();
  let newBulletIdx = 0;
  if (cv[section] && cv[section][idx]) {
    cv[section][idx].bullets.push(
      "Novo bullet na ordem X → Y → Z: Verbo de impacto + resultado/métrica + como resolveu com tecnologia específica."
    );
    newBulletIdx = cv[section][idx].bullets.length - 1;
  }
  if (appState.previewSource === "tailored" && appState.chat_history.active_tailored_cv) {
    appState.chat_history.active_tailored_cv = cv;
  } else {
    appState.master_profile = cv;
  }
  renderResumeSheet();
  await saveManualEdits();
  const attrPrefix = section === "experiences" ? "exp" : "proj";
  const targetLi = document.querySelector(`[data-${attrPrefix}-idx="${idx}"][data-bullet-idx="${newBulletIdx}"]`);
  if (targetLi) {
    targetLi.focus();
  }
}

async function removeBulletFromItem(section, idx, bulletIdx) {
  const cv = collectSheetIntoCvObject();
  if (cv[section] && cv[section][idx] && Array.isArray(cv[section][idx].bullets)) {
    cv[section][idx].bullets.splice(bulletIdx, 1);
  }
  if (appState.previewSource === "tailored" && appState.chat_history.active_tailored_cv) {
    appState.chat_history.active_tailored_cv = cv;
  } else {
    appState.master_profile = cv;
  }
  renderResumeSheet();
  await saveManualEdits(true);
  showToast("Tópico removido.");
}

function handleBulletKeydown(event, section, idx, bulletIdx) {
  if (event.key === "Backspace" || event.key === "Delete") {
    const textNow = (event.currentTarget.innerText || "").trim();
    if (textNow.length === 0) {
      event.preventDefault();
      const prevIdx = Math.max(0, bulletIdx - 1);
      removeBulletFromItem(section, idx, bulletIdx).then(() => {
        const attrPrefix = section === "experiences" ? "exp" : "proj";
        const prevEl = document.querySelector(`[data-${attrPrefix}-idx="${idx}"][data-bullet-idx="${prevIdx}"]`);
        if (prevEl) prevEl.focus();
      });
    }
  }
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

  const isVisible = (k) => {
    if (k === "summary") return Boolean(cv.summary && cv.summary.enabled);
    if (k === "experiences") return Array.isArray(cv.experiences) && cv.experiences.length > 0;
    if (k === "projects") return Array.isArray(cv.projects) && cv.projects.length > 0;
    if (k === "education") return true;
    return false;
  };

  const idx = order.indexOf(sectionKey);
  if (idx === -1) return;

  let targetIdx = idx + direction;
  while (targetIdx >= 0 && targetIdx < order.length && !isVisible(order[targetIdx])) {
    targetIdx += direction;
  }
  if (targetIdx < 0 || targetIdx >= order.length) return;

  const temp = order[idx];
  order[idx] = order[targetIdx];
  order[targetIdx] = temp;
  cv.section_order = order;

  if (appState.previewSource === "tailored" && appState.chat_history.active_tailored_cv) {
    appState.chat_history.active_tailored_cv = cv;
  } else {
    appState.master_profile = cv;
  }
  renderResumeSheet();
  saveManualEdits();
}

/* COMPOSER EXPAND & AUTO-RESIZE */
let composerPinnedHeight = null;

function autoResizeChatInput() {
  const input = document.getElementById("chatInput");
  if (!input || composerPinnedHeight !== null) return;
  input.style.height = "auto";
  const maxAuto = Math.min(280, Math.floor(window.innerHeight * 0.45));
  input.style.height = Math.max(56, Math.min(input.scrollHeight, maxAuto)) + "px";
}

function toggleExpandComposer() {
  const input = document.getElementById("chatInput");
  const btn = document.getElementById("btnExpandComposer");
  if (!input) return;

  if (composerPinnedHeight !== null) {
    composerPinnedHeight = null;
    input.style.height = "56px";
    autoResizeChatInput();
    if (btn) btn.classList.remove("active");
  } else {
    composerPinnedHeight = Math.min(320, Math.floor(window.innerHeight * 0.48));
    input.style.height = composerPinnedHeight + "px";
    if (btn) btn.classList.add("active");
  }
  input.focus();
}

function initComposerResize() {
  const handle = document.getElementById("composerResizeHandle");
  const input = document.getElementById("chatInput");
  if (!handle || !input) return;

  let startY = 0;
  let startH = 0;

  const onMouseMove = (e) => {
    const deltaY = startY - e.clientY;
    const maxH = Math.floor(window.innerHeight * 0.6);
    const nextH = Math.max(56, Math.min(maxH, startH + deltaY));
    composerPinnedHeight = nextH > 64 ? nextH : null;
    input.style.height = nextH + "px";
  };

  const onMouseUp = () => {
    document.removeEventListener("mousemove", onMouseMove);
    document.removeEventListener("mouseup", onMouseUp);
    document.body.style.userSelect = "";
    document.body.style.cursor = "";
  };

  handle.addEventListener("mousedown", (e) => {
    e.preventDefault();
    startY = e.clientY;
    startH = input.getBoundingClientRect().height;
    document.body.style.userSelect = "none";
    document.body.style.cursor = "ns-resize";
    document.addEventListener("mousemove", onMouseMove);
    document.addEventListener("mouseup", onMouseUp);
  });
}

/* SENDING MESSAGES & FILES TO THE AGENT */
function handleChatKeydown(e) {
  if (voiceState.isRecording) {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      confirmVoiceRecording();
    }
    return;
  }
  if (e.key === "Enter" && !e.shiftKey) {
    e.preventDefault();
    sendChatMessage();
  }
}

/* OFFLINE VOICE RECORDING & TRANSCRIPTION (FASTER-WHISPER) */
const voiceState = {
  isRecording: false,
  isTranscribing: false,
  discardOnStop: false,
  mediaRecorder: null,
  mediaStream: null,
  audioChunks: [],
  mimeType: "audio/webm",
  audioContext: null,
  analyser: null,
  rafId: null,
  timerId: null,
  startedAt: 0,
};

function pickSupportedAudioMime() {
  if (typeof MediaRecorder === "undefined") return "";
  const candidates = [
    "audio/webm;codecs=opus",
    "audio/webm",
    "audio/ogg;codecs=opus",
    "audio/ogg",
    "audio/mp4",
  ];
  for (const mime of candidates) {
    try {
      if (MediaRecorder.isTypeSupported && MediaRecorder.isTypeSupported(mime)) {
        return mime;
      }
    } catch (_) {
      // ignore unsupported check
    }
  }
  return "";
}

function formatVoiceDuration(sec) {
  const mins = String(Math.floor(sec / 60)).padStart(2, "0");
  const secs = String(sec % 60).padStart(2, "0");
  return `${mins}:${secs}`;
}

function stopVoiceMeterAndStream() {
  if (voiceState.rafId) {
    cancelAnimationFrame(voiceState.rafId);
    voiceState.rafId = null;
  }
  if (voiceState.timerId) {
    clearInterval(voiceState.timerId);
    voiceState.timerId = null;
  }
  if (voiceState.audioContext) {
    try {
      voiceState.audioContext.close();
    } catch (_) {}
    voiceState.audioContext = null;
    voiceState.analyser = null;
  }
  if (voiceState.mediaStream) {
    voiceState.mediaStream.getTracks().forEach((track) => track.stop());
    voiceState.mediaStream = null;
  }
  const bars = document.querySelectorAll("#voiceBars .voice-bar");
  bars.forEach((bar) => {
    bar.style.height = "4px";
    bar.style.opacity = "0.75";
  });
}

function resetVoiceComposerUi() {
  const box = document.getElementById("composerBox");
  const bar = document.getElementById("voiceRecorderBar");
  const actions = document.getElementById("composerActions");
  const cancelBtn = document.getElementById("btnVoiceCancel");
  const confirmBtn = document.getElementById("btnVoiceConfirm");
  const confirmText = document.getElementById("voiceConfirmText");
  const statusLabel = document.getElementById("voiceStatusLabel");
  const timerEl = document.getElementById("voiceTimer");

  if (box) box.classList.remove("is-recording");
  if (bar) {
    bar.classList.add("hidden");
    bar.classList.remove("is-transcribing");
    bar.removeAttribute("aria-busy");
  }
  if (actions) actions.classList.remove("hidden");
  if (cancelBtn) cancelBtn.disabled = false;
  if (confirmBtn) confirmBtn.disabled = false;
  if (confirmText) confirmText.textContent = "Transcrever";
  if (statusLabel) statusLabel.textContent = "Gravando";
  if (timerEl) {
    timerEl.textContent = "00:00";
    timerEl.classList.remove("hidden");
  }
}

function startLiveAudioVisualizer(stream) {
  const prefersReduced =
    window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  if (prefersReduced) return;

  const AudioCtx = window.AudioContext || window.webkitAudioContext;
  if (!AudioCtx) return;

  try {
    const ctx = new AudioCtx();
    const source = ctx.createMediaStreamSource(stream);
    const analyser = ctx.createAnalyser();
    analyser.fftSize = 64;
    analyser.smoothingTimeConstant = 0.72;
    source.connect(analyser);

    voiceState.audioContext = ctx;
    voiceState.analyser = analyser;

    const bars = Array.from(document.querySelectorAll("#voiceBars .voice-bar"));
    const freqData = new Uint8Array(analyser.frequencyBinCount);

    const tick = () => {
      if (!voiceState.isRecording || !voiceState.analyser) return;
      voiceState.analyser.getByteFrequencyData(freqData);
      for (let i = 0; i < bars.length; i++) {
        const idx = Math.min(freqData.length - 1, i + 1);
        const val = freqData[idx] / 255;
        const heightPx = Math.max(4, Math.round(4 + val * 16));
        bars[i].style.height = `${heightPx}px`;
        bars[i].style.opacity = String((0.45 + val * 0.55).toFixed(2));
      }
      voiceState.rafId = requestAnimationFrame(tick);
    };
    voiceState.rafId = requestAnimationFrame(tick);
  } catch (_) {
    // Visualizer is optional; recording still proceeds
  }
}

async function startVoiceRecording() {
  if (voiceState.isRecording || voiceState.isTranscribing) return;

  if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia || typeof MediaRecorder === "undefined") {
    showToast("Seu navegador não suporta gravação de áudio (MediaRecorder).");
    return;
  }

  try {
    const stream = await navigator.mediaDevices.getUserMedia({
      audio: {
        echoCancellation: true,
        noiseSuppression: true,
        autoGainControl: true,
      },
    });

    const chosenMime = pickSupportedAudioMime();
    const recorder = chosenMime
      ? new MediaRecorder(stream, { mimeType: chosenMime })
      : new MediaRecorder(stream);

    voiceState.mediaStream = stream;
    voiceState.mediaRecorder = recorder;
    voiceState.audioChunks = [];
    voiceState.mimeType = recorder.mimeType || chosenMime || "audio/webm";
    voiceState.discardOnStop = false;
    voiceState.isRecording = true;
    voiceState.startedAt = Date.now();

    recorder.ondataavailable = (ev) => {
      if (ev.data && ev.data.size > 0) {
        voiceState.audioChunks.push(ev.data);
      }
    };

    recorder.onstop = async () => {
      const shouldDiscard = voiceState.discardOnStop;
      const chunks = voiceState.audioChunks.slice();
      const mimeType = voiceState.mimeType;

      voiceState.mediaRecorder = null;
      voiceState.audioChunks = [];
      voiceState.isRecording = false;
      stopVoiceMeterAndStream();

      if (shouldDiscard) {
        resetVoiceComposerUi();
        return;
      }

      const blob = new Blob(chunks, { type: mimeType });
      await submitAudioForTranscription(blob, mimeType);
    };

    recorder.start(200);

    const box = document.getElementById("composerBox");
    const bar = document.getElementById("voiceRecorderBar");
    const actions = document.getElementById("composerActions");
    const timerEl = document.getElementById("voiceTimer");
    const confirmBtn = document.getElementById("btnVoiceConfirm");

    if (box) box.classList.add("is-recording");
    if (actions) actions.classList.add("hidden");
    if (bar) bar.classList.remove("hidden");
    if (timerEl) timerEl.textContent = "00:00";

    voiceState.timerId = setInterval(() => {
      const elapsed = Math.floor((Date.now() - voiceState.startedAt) / 1000);
      if (timerEl) timerEl.textContent = formatVoiceDuration(elapsed);
    }, 500);

    startLiveAudioVisualizer(stream);
    if (confirmBtn) confirmBtn.focus();
  } catch (err) {
    stopVoiceMeterAndStream();
    resetVoiceComposerUi();
    const msg =
      err && (err.name === "NotAllowedError" || err.name === "PermissionDeniedError")
        ? "Permissão do microfone negada. Libere o acesso ao microfone no navegador."
        : err && err.name === "NotFoundError"
        ? "Nenhum microfone foi encontrado neste dispositivo."
        : "Não foi possível acessar o microfone: " + (err ? err.message : "erro desconhecido");
    showToast(msg);
  }
}

function cancelVoiceRecording() {
  if (!voiceState.isRecording || voiceState.isTranscribing) return;
  voiceState.discardOnStop = true;
  if (voiceState.mediaRecorder && voiceState.mediaRecorder.state !== "inactive") {
    voiceState.mediaRecorder.stop();
  } else {
    voiceState.isRecording = false;
    stopVoiceMeterAndStream();
    resetVoiceComposerUi();
  }
}

function confirmVoiceRecording() {
  if (!voiceState.isRecording || voiceState.isTranscribing) return;
  voiceState.discardOnStop = false;
  if (voiceState.mediaRecorder && voiceState.mediaRecorder.state !== "inactive") {
    voiceState.mediaRecorder.stop();
  }
}

function insertTranscriptIntoChatInput(transcript) {
  const input = document.getElementById("chatInput");
  if (!input || !transcript) return;

  const start = typeof input.selectionStart === "number" ? input.selectionStart : input.value.length;
  const end = typeof input.selectionEnd === "number" ? input.selectionEnd : input.value.length;
  const before = input.value.slice(0, start);
  const after = input.value.slice(end);
  const needsLeadingSpace = before.length > 0 && !/\s$/.test(before);
  const needsTrailingSpace = after.length > 0 && !/^\s/.test(after);
  const insertion = `${needsLeadingSpace ? " " : ""}${transcript}${needsTrailingSpace ? " " : ""}`;

  input.value = before + insertion + after;
  const caretPos = before.length + insertion.length;
  autoResizeChatInput();
  input.focus();
  try {
    input.setSelectionRange(caretPos, caretPos);
  } catch (_) {}
}

async function submitAudioForTranscription(blob, mimeType) {
  if (!blob || blob.size < 256) {
    resetVoiceComposerUi();
    showToast("Áudio muito curto. Fale um pouco mais perto do microfone.");
    return;
  }

  voiceState.isTranscribing = true;
  const bar = document.getElementById("voiceRecorderBar");
  const statusLabel = document.getElementById("voiceStatusLabel");
  const timerEl = document.getElementById("voiceTimer");
  const cancelBtn = document.getElementById("btnVoiceCancel");
  const confirmBtn = document.getElementById("btnVoiceConfirm");
  const confirmText = document.getElementById("voiceConfirmText");

  if (bar) {
    bar.classList.add("is-transcribing");
    bar.setAttribute("aria-busy", "true");
  }
  if (statusLabel) {
    statusLabel.textContent = "Transcrevendo...";
  }
  if (timerEl) timerEl.classList.add("hidden");
  if (cancelBtn) cancelBtn.disabled = true;
  if (confirmBtn) confirmBtn.disabled = true;
  if (confirmText) confirmText.textContent = "Aguarde...";

  try {
    const res = await fetch("/api/transcribe?lang=pt", {
      method: "POST",
      headers: {
        "Content-Type": mimeType || "audio/webm",
      },
      body: blob,
    });
    const rawBody = await res.text();
    let data = null;
    try {
      data = JSON.parse(rawBody);
    } catch (_) {
      throw new Error(
        "O servidor em segundo plano ainda era da versão anterior. Reinicie o CVForge (./run_cvforge.sh) e tente novamente."
      );
    }
    if (!res.ok || data.error) {
      throw new Error(data.error || "Falha ao transcrever o áudio localmente.");
    }
    if (appState.speech) {
      appState.speech.model_cached = true;
    }
    const text = String(data.text || "").trim();
    resetVoiceComposerUi();
    if (!text) {
      showToast("Nenhuma fala foi detectada na gravação.");
      const input = document.getElementById("chatInput");
      if (input) input.focus();
      return;
    }
    insertTranscriptIntoChatInput(text);
  } catch (err) {
    resetVoiceComposerUi();
    showToast(err.message || "Erro ao transcrever o áudio.");
  } finally {
    voiceState.isTranscribing = false;
  }
}

function prefillChat(text) {
  const input = document.getElementById("chatInput");
  input.value = text;
  autoResizeChatInput();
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
    "Estou anexando meu currículo atual. Extraia todas as minhas informações para o Currículo Mestre ao lado, faça uma auditoria sincera do que precisa melhorar para passar no ATS (fórmula XYZ do Google na ordem X → Y → Z + Tech Stack por experiência) e comece a me entrevistar!"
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
  if (composerPinnedHeight === null) {
    input.style.height = "56px";
  }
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

/* ==========================================================================
   REAL-TIME A4 PAGE METER, SHEET LAYOUT SLIDERS & SMART 1-PAGE AUTO-FIT
   ========================================================================== */
const DEFAULT_LAYOUT_SETTINGS = {
  font_pt: 10.0,
  margin_y_mm: 14.0,
  margin_x_mm: 16.0,
  line_spacing: 1.38,
};

function clampLayoutSettings(raw) {
  const src = raw && typeof raw === "object" ? raw : {};
  const num = (v, fb) => {
    const n = parseFloat(v);
    return Number.isFinite(n) ? n : fb;
  };
  return {
    font_pt: Math.round(Math.max(8.4, Math.min(11.2, num(src.font_pt, DEFAULT_LAYOUT_SETTINGS.font_pt))) * 10) / 10,
    margin_y_mm: Math.round(Math.max(7.0, Math.min(22.0, num(src.margin_y_mm, DEFAULT_LAYOUT_SETTINGS.margin_y_mm))) * 2) / 2,
    margin_x_mm: Math.round(Math.max(8.0, Math.min(24.0, num(src.margin_x_mm, DEFAULT_LAYOUT_SETTINGS.margin_x_mm))) * 2) / 2,
    line_spacing: Math.round(Math.max(1.15, Math.min(1.50, num(src.line_spacing, DEFAULT_LAYOUT_SETTINGS.line_spacing))) * 100) / 100,
  };
}

function getActiveLayoutSettings(cv) {
  if (cv && cv.layout_settings && typeof cv.layout_settings === "object") {
    return clampLayoutSettings(cv.layout_settings);
  }
  const meta = getLayoutMetaFromCv(cv);
  if (meta && meta.layout_settings) {
    return clampLayoutSettings(meta.layout_settings);
  }
  return { ...DEFAULT_LAYOUT_SETTINGS };
}

function getCurrentSliderLayoutSettings() {
  const fEl = document.getElementById("sliderFontPt");
  const myEl = document.getElementById("sliderMarginY");
  const mxEl = document.getElementById("sliderMarginX");
  const lsEl = document.getElementById("sliderLineSpacing");
  if (!fEl || !myEl || !mxEl || !lsEl) {
    return getActiveLayoutSettings(getActiveCvObject());
  }
  return clampLayoutSettings({
    font_pt: fEl.value,
    margin_y_mm: myEl.value,
    margin_x_mm: mxEl.value,
    line_spacing: lsEl.value,
  });
}

function applyLayoutSettingsToSheet(rawSettings) {
  const settings = clampLayoutSettings(rawSettings);
  const sheet = document.getElementById("cvPaperSheet");
  if (sheet) {
    const fScale = settings.font_pt / 10.0;
    const gapScale = Math.max(0.55, Math.min(1.30, 1.0 - (1.38 - settings.line_spacing) * 1.6));
    sheet.style.setProperty("--cv-font-scale", fScale.toFixed(4));
    sheet.style.setProperty("--cv-margin-y", `${settings.margin_y_mm}mm`);
    sheet.style.setProperty("--cv-margin-x", `${settings.margin_x_mm}mm`);
    sheet.style.setProperty("--cv-line-height", settings.line_spacing.toFixed(2));
    sheet.style.setProperty("--cv-gap-scale", gapScale.toFixed(4));
  }

  const fEl = document.getElementById("sliderFontPt");
  const myEl = document.getElementById("sliderMarginY");
  const mxEl = document.getElementById("sliderMarginX");
  const lsEl = document.getElementById("sliderLineSpacing");
  if (fEl) fEl.value = settings.font_pt;
  if (myEl) myEl.value = settings.margin_y_mm;
  if (mxEl) mxEl.value = settings.margin_x_mm;
  if (lsEl) lsEl.value = settings.line_spacing;

  const vf = document.getElementById("valFontPt");
  const vmy = document.getElementById("valMarginY");
  const vmx = document.getElementById("valMarginX");
  const vls = document.getElementById("valLineSpacing");
  if (vf) vf.textContent = `${settings.font_pt.toFixed(1)} pt`;
  if (vmy) vmy.textContent = `${settings.margin_y_mm} mm`;
  if (vmx) vmx.textContent = `${settings.margin_x_mm} mm`;
  if (vls) vls.textContent = `${settings.line_spacing.toFixed(2)}x`;

  const cv = getActiveCvObject();
  if (cv) {
    cv.layout_settings = settings;
  }

  fitPaperStageToPane();
  updatePageFitMeter();
}

function fitPaperStageToPane() {
  const scrollEl = document.getElementById("paperScroll");
  const stageEl = document.getElementById("paperStage");
  const sheetEl = document.getElementById("cvPaperSheet");
  if (!scrollEl || !stageEl || !sheetEl) return;

  const availW = scrollEl.clientWidth - 48;
  stageEl.style.zoom = "1";
  const naturalW = sheetEl.offsetWidth || 794;
  if (availW > 200 && availW < naturalW) {
    const z = Math.max(0.38, Math.min(1, availW / naturalW));
    stageEl.style.zoom = z.toFixed(3);
  }
}

function measureSheetOverflow() {
  const sheet = document.getElementById("cvPaperSheet");
  const content = document.getElementById("cvSheetContent");
  const ruler = document.getElementById("a4PageRuler");
  if (!sheet || !ruler) {
    return { fitsOnePage: true, usedPx: 0, pagePx: 1122, percent: 0, overflowPx: 0, overflowMm: 0, pages: 1 };
  }

  const pagePx = ruler.offsetHeight || 1122.5;
  const cs = window.getComputedStyle(sheet);
  const padTop = parseFloat(cs.paddingTop) || 0;
  const padBottom = parseFloat(cs.paddingBottom) || 0;
  const usedPx = content ? content.offsetHeight + padTop + padBottom : sheet.scrollHeight;
  const overflowPx = usedPx - pagePx;
  const fitsOnePage = overflowPx <= 1.5;
  const percent = Math.max(1, Math.round((usedPx / pagePx) * 100));
  const overflowMm = fitsOnePage ? 0 : Math.max(1, Math.round((overflowPx / pagePx) * 297));
  const pages = fitsOnePage ? 1 : Math.max(2, Math.ceil((usedPx - 1.5) / pagePx));

  return { fitsOnePage, usedPx, pagePx, percent, overflowPx, overflowMm, pages };
}

function updatePageFitMeter() {
  const m = measureSheetOverflow();
  const badge = document.getElementById("pageFitBadge");
  const badgeText = document.getElementById("pageFitText");
  const popStatus = document.getElementById("layoutPopoverStatus");
  const guide = document.getElementById("pageBreakGuide");
  const guideLabel = document.getElementById("pageBreakLabel");
  const shade = document.getElementById("pageOverflowShade");

  if (m.fitsOnePage) {
    if (badge) badge.classList.remove("is-overflow");
    if (badgeText) badgeText.textContent = `1 pág · ${m.percent}%`;
    if (popStatus) {
      popStatus.classList.remove("is-overflow");
      popStatus.textContent = `Cabe em 1 pág (${m.percent}%)`;
    }
    if (guide) guide.classList.add("hidden");
    if (shade) shade.classList.add("hidden");
  } else {
    if (badge) badge.classList.add("is-overflow");
    if (badgeText) badgeText.textContent = `${m.pages} págs · +${m.overflowMm}mm`;
    if (popStatus) {
      popStatus.classList.add("is-overflow");
      popStatus.textContent = `Passando +${m.overflowMm} mm (${m.pages} págs)`;
    }
    if (guide) guide.classList.remove("hidden");
    if (shade) shade.classList.remove("hidden");
    if (guideLabel) {
      guideLabel.textContent = `Fim da Página 1 (297 mm) · +${m.overflowMm} mm na Página 2`;
    }
  }
}

function initSheetPageObserver() {
  const sheet = document.getElementById("cvPaperSheet");
  const scrollEl = document.getElementById("paperScroll");
  if (sheet) {
    sheet.addEventListener("input", () => {
      updatePageFitMeter();
    });
  }
  if (typeof ResizeObserver !== "undefined") {
    const ro = new ResizeObserver(() => {
      fitPaperStageToPane();
      updatePageFitMeter();
    });
    if (scrollEl) ro.observe(scrollEl);
    if (sheet) ro.observe(sheet);
  } else {
    window.addEventListener("resize", () => {
      fitPaperStageToPane();
      updatePageFitMeter();
    });
  }
}

function toggleLayoutPopover(event) {
  if (event) event.stopPropagation();
  const pop = document.getElementById("layoutPopover");
  const btn = document.getElementById("btnPageLayout");
  if (!pop) return;
  const isHidden = pop.classList.contains("hidden");
  if (isHidden) {
    pop.classList.remove("hidden");
    if (btn) btn.setAttribute("aria-expanded", "true");
    updatePageFitMeter();
  } else {
    closeLayoutPopover();
  }
}

function closeLayoutPopover() {
  const pop = document.getElementById("layoutPopover");
  const btn = document.getElementById("btnPageLayout");
  if (pop) pop.classList.add("hidden");
  if (btn) btn.setAttribute("aria-expanded", "false");
}

function onLayoutSliderInput() {
  const s = getCurrentSliderLayoutSettings();
  applyLayoutSettingsToSheet(s);
}

let layoutCommitTimer = null;
function onLayoutSliderCommit() {
  const s = getCurrentSliderLayoutSettings();
  applyLayoutSettingsToSheet(s);
  clearTimeout(layoutCommitTimer);
  layoutCommitTimer = setTimeout(() => {
    saveManualEdits(true);
  }, 220);
}

async function resetLayoutSettings() {
  applyLayoutSettingsToSheet(DEFAULT_LAYOUT_SETTINGS);
  await saveManualEdits(true);
  showToast("Bordas, fonte e espaçamento restaurados para o padrão.");
}

async function autoFitSheetToOnePage(silentToast = false) {
  const initial = measureSheetOverflow();
  if (initial.fitsOnePage) {
    if (!silentToast) showToast("O currículo já cabe perfeitamente dentro de 1 página!");
    return true;
  }

  const cur = getCurrentSliderLayoutSettings();
  const candidates = [];

  // Fase 1: Ajusta primeiro bordas e espaçamento mantendo a fonte atual intacta
  for (let step = 1; step <= 8; step++) {
    const t = step / 8;
    candidates.push({
      font_pt: cur.font_pt,
      margin_y_mm: Math.min(cur.margin_y_mm, 14 - t * 5),
      margin_x_mm: Math.min(cur.margin_x_mm, 16 - t * 5),
      line_spacing: Math.min(cur.line_spacing, 1.38 - t * 0.16),
    });
  }

  // Fase 2: Reduz gradualmente a fonte em 0.1pt combinada com margens e entrelinha enxutas
  const startFont = Math.min(cur.font_pt, 10.0);
  for (let f = startFont - 0.1; f >= 8.4 - 0.001; f -= 0.1) {
    const progress = (startFont - f) / Math.max(0.2, startFont - 8.4);
    candidates.push({
      font_pt: f,
      margin_y_mm: 9.5 - progress * 2.5,
      margin_x_mm: 11.5 - progress * 3.5,
      line_spacing: 1.24 - progress * 0.09,
    });
  }

  let fittedSettings = null;
  for (const cand of candidates) {
    applyLayoutSettingsToSheet(cand);
    const m = measureSheetOverflow();
    if (m.usedPx <= m.pagePx - 2) {
      fittedSettings = getCurrentSliderLayoutSettings();
      break;
    }
  }

  await saveManualEdits(true);

  if (fittedSettings) {
    if (!silentToast) {
      showToast(
        `Encaixado em 1 página (${fittedSettings.font_pt.toFixed(1)} pt · bordas ${fittedSettings.margin_y_mm}/${fittedSettings.margin_x_mm} mm).`
      );
    }
    return true;
  }

  const rem = measureSheetOverflow();
  if (!silentToast) {
    showToast(
      `Ajustado ao mínimo legível, mas ainda restam +${rem.overflowMm} mm. Enxugue alguns bullets para caber em 1 página.`
    );
  }
  return false;
}

function openOverflowDownloadModal(metrics) {
  const modal = document.getElementById("overflowDownloadModal");
  const desc = document.getElementById("overflowModalDesc");
  if (desc && metrics) {
    desc.innerHTML =
      `O conteúdo atual ultrapassa o limite de 1 folha A4 em <strong>+${metrics.overflowMm} mm</strong> (ocupando <strong>${metrics.percent}%</strong> · <strong>${metrics.pages} páginas</strong>). ` +
      `Você pode encaixar automaticamente em 1 página antes de gerar ou baixar com ${metrics.pages} páginas mesmo assim.`;
  }
  if (modal) modal.classList.remove("hidden");
}

function closeOverflowDownloadModal() {
  const modal = document.getElementById("overflowDownloadModal");
  if (modal) modal.classList.add("hidden");
}

function buildSuggestedPdfFilename(cv) {
  const rawName = (cv && cv.header && cv.header.full_name) || "Curriculo";
  const cleanName = rawName
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-zA-Z0-9]+/g, "_")
    .replace(/^_+|_+$/g, "");

  let suffix = "CV";
  if (
    appState.previewSource === "tailored" &&
    appState.chat_history &&
    appState.chat_history.last_job_analysis &&
    appState.chat_history.last_job_analysis.job_title
  ) {
    const cleanJob = String(appState.chat_history.last_job_analysis.job_title)
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .replace(/[^a-zA-Z0-9]+/g, "_")
      .replace(/^_+|_+$/g, "")
      .slice(0, 36);
    if (cleanJob) suffix = cleanJob;
  }
  return `${cleanName || "Curriculo"}_${suffix}.pdf`;
}

async function promptBrowserFileHandle(suggestedName) {
  if (typeof window.showSaveFilePicker !== "function") {
    return { supported: false, handle: null, cancelled: false };
  }
  try {
    const handle = await window.showSaveFilePicker({
      suggestedName: suggestedName,
      id: "cvforge_pdf_export",
      types: [
        {
          description: "Currículo em PDF (*.pdf)",
          accept: { "application/pdf": [".pdf"] },
        },
      ],
    });
    return { supported: true, handle: handle, cancelled: false };
  } catch (err) {
    if (err && err.name === "AbortError") {
      return { supported: true, handle: null, cancelled: true };
    }
    return { supported: false, handle: null, cancelled: false };
  }
}

async function confirmOverflowDownload(shouldAutoFit) {
  closeOverflowDownloadModal();
  const previewCv = collectSheetIntoCvObject();
  const suggestedName = buildSuggestedPdfFilename(previewCv);
  const pickerResult = await promptBrowserFileHandle(suggestedName);
  if (pickerResult.cancelled) return;

  if (shouldAutoFit) {
    await autoFitSheetToOnePage(true);
    const mAfter = measureSheetOverflow();
    await performPdfDownload(mAfter.fitsOnePage, pickerResult.handle, suggestedName);
  } else {
    await performPdfDownload(false, pickerResult.handle, suggestedName);
  }
}

/* EXPORT ATS PDF */
async function exportAtsPdf() {
  if (!appState.serverVersion) {
    showToast(
      "Servidor local desatualizado em segundo plano! Abra o terminal e rode ./run_cvforge.sh (ou clique no ícone do app) para ativar o novo motor de PDF."
    );
  }
  const m = measureSheetOverflow();
  if (!m.fitsOnePage) {
    openOverflowDownloadModal(m);
    return;
  }
  const previewCv = collectSheetIntoCvObject();
  const suggestedName = buildSuggestedPdfFilename(previewCv);
  const pickerResult = await promptBrowserFileHandle(suggestedName);
  if (pickerResult.cancelled) return;
  await performPdfDownload(true, pickerResult.handle, suggestedName);
}

async function performPdfDownload(singlePageFlag, preselectedHandle = null, preSuggestedName = null) {
  const btn = document.getElementById("btnDownloadPdf");
  btn.disabled = true;
  btn.innerHTML = `<span>Salvando PDF...</span>`;

  const currentCv = collectSheetIntoCvObject();
  const suggestedName = preSuggestedName || buildSuggestedPdfFilename(currentCv);
  const lang = document.getElementById("jobLangSelect")
    ? document.getElementById("jobLangSelect").value
    : "pt-BR";

  try {
    // Caminho 1: Se o navegador abriu a janela nativa via File System Access API (Chrome/Brave/Edge)
    if (preselectedHandle) {
      const res = await fetch("/api/export/pdf", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ cv: currentCv, lang: lang, single_page: Boolean(singlePageFlag) }),
      });
      if (!res.ok) {
        const errData = await res.json();
        throw new Error(errData.error || "Erro ao gerar PDF");
      }
      const blob = await res.blob();
      const writable = await preselectedHandle.createWritable();
      await writable.write(blob);
      await writable.close();
      showToast(`Salvo com sucesso como "${preselectedHandle.name}".`);
      return;
    }

    // Caminho 2: Abre janela nativa "Salvar como..." pelo Sistema Operacional no backend (Firefox/KDE/GNOME/Windows/macOS)
    const saveAsRes = await fetch("/api/export/save-as", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        cv: currentCv,
        lang: lang,
        single_page: Boolean(singlePageFlag),
        suggested_name: suggestedName,
      }),
    });
    if (saveAsRes.ok) {
      const saveAsData = await saveAsRes.json();
      if (saveAsData.cancelled) {
        return;
      }
      if (saveAsData.saved) {
        showToast(`Salvo em: ${saveAsData.path}`);
        return;
      }
    }

    // Caminho 3: Fallback universal para download padrão caso nenhum seletor nativo esteja disponível
    const res = await fetch("/api/export/pdf", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ cv: currentCv, lang: lang, single_page: Boolean(singlePageFlag) }),
    });
    if (!res.ok) {
      const errData = await res.json();
      throw new Error(errData.error || "Erro ao gerar PDF");
    }
    const blob = await res.blob();
    const url = window.URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = suggestedName;
    document.body.appendChild(a);
    a.click();
    a.remove();
    window.URL.revokeObjectURL(url);
    showToast(`PDF baixado como "${suggestedName}".`);
  } catch (err) {
    showToast("Aviso PDF: " + err.message);
  } finally {
    btn.disabled = false;
    btn.innerHTML = `${ICONS.download}<span>Baixar PDF</span>`;
  }
}

const PROVIDER_PRESET_MODELS = {
  antigravity: [
    { id: "flash", label: "flash (Recomendado : Modelo rápido padrão do seu Antigravity)" },
    { id: "gemini-4-hydrogen", label: "gemini-4-hydrogen (Gemini 4 Hydrogen : Alta velocidade p/ Agentes)" },
    { id: "gemini-4-argon", label: "gemini-4-argon (Gemini 4 Argon : Raciocínio Frontier eficiente)" },
    { id: "gemini-4-neon", label: "gemini-4-neon (Gemini 4 Neon : Inteligência Frontier rápida)" },
    { id: "gemini-4-carbon", label: "gemini-4-carbon (Gemini 4 Carbon : Raciocínio profundo máximo)" },
    { id: "pro", label: "pro (Modelo Pro padrão do seu Antigravity)" },
    { id: "default", label: "default (Usar modelo configurado no seu Antigravity)" },
  ],
  gemini: [
    { id: "gemini-3.8-flash", label: "gemini-3.8-flash (Recomendado : Mais estável contra erro 503)" },
    { id: "gemini-3.5-flash", label: "gemini-3.5-flash (Multimodal + Fallback Anti-503 automático)" },
    { id: "gemini-3.5-flash-lite", label: "gemini-3.5-flash-lite (Ultra Rápido : Menor fila e baixa latência)" },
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

  if (provider === "antigravity") {
    apiKeyGroup.classList.add("hidden");
    ollamaGroup.classList.add("hidden");
    hint.innerHTML =
      "Usa sua assinatura do Antigravity via CLI oficial (<code>agy</code>). Não precisa de API Key (basta ter autenticado o comando <code>agy</code> uma vez no terminal).";
  } else if (provider === "ollama") {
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

let editingGuidelineIdx = null;

function renderGuidelinesList() {
  const container = document.getElementById("guidelinesListContainer");
  container.innerHTML = "";
  const rules = (appState.guidelines && appState.guidelines.core_rules) || [];

  rules.forEach((rule, idx) => {
    const div = document.createElement("div");
    div.className = "guideline-item";

    if (editingGuidelineIdx === idx) {
      div.classList.add("is-editing");
      div.innerHTML = `
        <div class="guideline-edit-row">
          <textarea class="guideline-edit-input" id="guidelineEditInput-${idx}" rows="3">${escapeHtml(rule)}</textarea>
          <div class="guideline-edit-actions">
            <button type="button" class="btn-primary btn-xs" onclick="saveEditedRule(${idx})">Salvar</button>
            <button type="button" class="btn-ghost btn-xs" onclick="cancelEditRule()">Cancelar</button>
          </div>
        </div>
      `;
    } else {
      div.innerHTML = `
        <span class="guideline-text"><strong>${idx + 1}.</strong> ${escapeHtml(cleanTextForDisplay(rule))}</span>
        <div class="guideline-actions">
          <button type="button" class="guideline-action-btn" title="Editar regra" aria-label="Editar regra ${idx + 1}" onclick="startEditRule(${idx})">
            <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
              <path d="M17 3a2.85 2.83 0 1 1 4 4L7.5 20.5 2 22l1.5-5.5Z"/>
            </svg>
          </button>
          <button type="button" class="guideline-action-btn is-danger" title="Excluir regra" aria-label="Excluir regra ${idx + 1}" onclick="deleteManualRule(${idx})">
            <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
              <path d="M3 6h18"/><path d="M19 6v14c0 1-1 2-2 2H7c-1 0-2-1-2-2V6"/><path d="M8 6V4c0-1 1-2 2-2h4c1 0 2 1 2 2v2"/>
            </svg>
          </button>
        </div>
      `;
    }
    container.appendChild(div);
  });

  if (editingGuidelineIdx !== null) {
    const textarea = document.getElementById(`guidelineEditInput-${editingGuidelineIdx}`);
    if (textarea) {
      textarea.focus();
      textarea.setSelectionRange(textarea.value.length, textarea.value.length);
    }
  }
}

function startEditRule(idx) {
  editingGuidelineIdx = idx;
  renderGuidelinesList();
}

function cancelEditRule() {
  editingGuidelineIdx = null;
  renderGuidelinesList();
}

async function saveEditedRule(idx) {
  const textarea = document.getElementById(`guidelineEditInput-${idx}`);
  if (!textarea) return;
  const rule = textarea.value.trim();
  if (!rule) {
    showToast("A regra não pode ficar vazia.");
    return;
  }
  const res = await fetch("/api/guidelines/update", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ index: idx, rule }),
  });
  const data = await res.json();
  editingGuidelineIdx = null;
  applyBackendState(data);
  renderGuidelinesList();
  showToast(`Regra ${idx + 1} atualizada no Playbook.`);
}

async function deleteManualRule(idx) {
  const res = await fetch("/api/guidelines/delete", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ index: idx }),
  });
  const data = await res.json();
  if (editingGuidelineIdx === idx) editingGuidelineIdx = null;
  applyBackendState(data);
  renderGuidelinesList();
  showToast("Regra removida do Playbook.");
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
