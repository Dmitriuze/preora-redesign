#!/usr/bin/env bash
# Автозапуск Ollama + приложения при каждом старте GitHub Codespace.
# Скрипт НЕ запускает остановленный Codespace: это делает пользователь кнопкой Start.
set -euo pipefail

cd "$(dirname "$0")/.."
LOG_DIR="${TMPDIR:-/tmp}/preora-ai"
mkdir -p "$LOG_DIR"

echo "[preora-ai] Подготовка зависимостей..."
if [ ! -d node_modules ]; then
  npm ci --no-audit --no-fund
fi
if [ ! -f dist/index.html ]; then
  npm run build
fi

if ! command -v ollama >/dev/null 2>&1; then
  echo "[preora-ai] Устанавливаю Ollama..."
  curl -fsSL https://ollama.com/install.sh | sh
fi

if ! ollama list 2>/dev/null | awk '{print $1}' | grep -qx 'qwen2.5:3b'; then
  echo "[preora-ai] Скачиваю модель qwen2.5:3b (~1,9 ГБ)..."
  ollama pull qwen2.5:3b
fi

if ! curl -fsS --max-time 3 http://127.0.0.1:11434/api/tags >/dev/null 2>&1; then
  echo "[preora-ai] Запускаю Ollama..."
  nohup env OLLAMA_CONTEXT_LENGTH=8192 OLLAMA_KEEP_ALIVE=15m ollama serve >"$LOG_DIR/ollama.log" 2>&1 &
  for _ in $(seq 1 60); do
    if curl -fsS --max-time 2 http://127.0.0.1:11434/api/tags >/dev/null 2>&1; then
      break
    fi
    sleep 1
  done
fi

if command -v pkill >/dev/null 2>&1; then
  pkill -f 'node server/index.mjs' 2>/dev/null || true
fi

echo "[preora-ai] Запускаю сайт на порту 8787..."
nohup env NODE_ENV=production HOST=0.0.0.0 PORT=8787 \
  LLM_PROVIDER=ollama \
  LLM_BASE_URL=http://127.0.0.1:11434/v1 \
  LLM_MODEL=qwen2.5:3b \
  node server/index.mjs >"$LOG_DIR/app.log" 2>&1 &

for _ in $(seq 1 30); do
  if curl -fsS --max-time 2 http://127.0.0.1:8787/api/health >"$LOG_DIR/health.json" 2>/dev/null; then
    break
  fi
  sleep 1
done

echo "[preora-ai] Готово. Локально: http://127.0.0.1:8787. Снаружи: вкладка Ports → порт 8787 → Public."
echo "[preora-ai] Логи: $LOG_DIR/ollama.log и $LOG_DIR/app.log"
if [ -f "$LOG_DIR/health.json" ]; then
  cat "$LOG_DIR/health.json"
  echo
fi
