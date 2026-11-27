#!/usr/bin/env bash
# =============================================================================
# Criador de Atalho Desktop & Barra de Tarefas (Linux)
# Gera dinamicamente o arquivo ~/.local/share/applications/cvforge.desktop
# apontando para a pasta onde o projeto foi clonado (sem expor caminhos no Git!)
# =============================================================================
set -e

PROJECT_DIR="$(cd "$(dirname "$0")" && pwd)"
APPS_DIR="$HOME/.local/share/applications"
DESKTOP_FILE="$APPS_DIR/cvforge.desktop"

mkdir -p "$APPS_DIR"

cat > "$DESKTOP_FILE" <<EOF
[Desktop Entry]
Version=1.0
Type=Application
Name=CVForge AI Agent
Comment=Agente de IA para criação e adaptação de currículos ATS (Padrão Sarah Chen / Augusto Galego)
Exec="$PROJECT_DIR/run_cvforge.sh"
Path=$PROJECT_DIR
Icon=$PROJECT_DIR/ui/cvforge-icon.svg
Terminal=false
Categories=Development;Office;Utility;
StartupNotify=true
StartupWMClass=CVForge
EOF

chmod +x "$DESKTOP_FILE" "$PROJECT_DIR/run_cvforge.sh"
update-desktop-database "$APPS_DIR" 2>/dev/null || true

echo "✅ Atalho 'CVForge AI Agent' instalado em: $DESKTOP_FILE"
echo "📌 Agora basta abrir o menu de aplicativos do seu sistema, pesquisar por 'CVForge', clicar com o botão direito e escolher 'Fixar na Barra de Tarefas / Painel'!"
