#!/usr/bin/env bash
# =============================================================================
# Criador de Atalho Desktop & Barra de Tarefas (Linux)
# Gera dinamicamente o arquivo ~/.local/share/applications/cvforge.desktop
# apontando para a pasta onde o projeto foi clonado (sem expor caminhos no Git!)
# =============================================================================
set -e

PROJECT_DIR="$(cd "$(dirname "$0")" && pwd)"
APPS_DIR="$HOME/.local/share/applications"
ICONS_DIR="$HOME/.local/share/icons/hicolor/256x256/apps"
DESKTOP_FILE="$APPS_DIR/cvforge.desktop"

mkdir -p "$APPS_DIR" "$ICONS_DIR"

if command -v rsvg-convert >/dev/null 2>&1; then
  rsvg-convert -w 256 -h 256 "$PROJECT_DIR/ui/cvforge-icon.svg" -o "$PROJECT_DIR/ui/cvforge-icon.png"
  rsvg-convert -w 48 -h 48 "$PROJECT_DIR/ui/cvforge-icon.svg" -o "$PROJECT_DIR/ui/cvforge-icon-48.png"
fi

if [ -f "$PROJECT_DIR/ui/cvforge-icon.png" ]; then
  cp "$PROJECT_DIR/ui/cvforge-icon.png" "$ICONS_DIR/cvforge.png"
  ICON_PATH="$PROJECT_DIR/ui/cvforge-icon.png"
else
  ICON_PATH="$PROJECT_DIR/ui/cvforge-icon.svg"
fi

cat > "$DESKTOP_FILE" <<EOF
[Desktop Entry]
Version=1.0
Type=Application
Name=CVForge AI Agent
Comment=Agente de IA para criação e adaptação de currículos ATS (STAR + XYZ + Tech Stack)
Exec="$PROJECT_DIR/run_cvforge.sh"
Path=$PROJECT_DIR
Icon=$ICON_PATH
Terminal=false
Categories=Development;Office;Utility;
StartupNotify=true
StartupWMClass=CVForge
EOF

chmod +x "$DESKTOP_FILE" "$PROJECT_DIR/run_cvforge.sh"
update-desktop-database "$APPS_DIR" 2>/dev/null || true

echo "✅ Atalho 'CVForge AI Agent' instalado em: $DESKTOP_FILE"
echo "📌 Agora basta abrir o menu de aplicativos do seu sistema, pesquisar por 'CVForge', clicar com o botão direito e escolher 'Fixar na Barra de Tarefas / Painel'!"
