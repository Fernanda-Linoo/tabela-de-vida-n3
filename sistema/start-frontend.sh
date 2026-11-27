#!/usr/bin/env bash
# Inicializa o frontend Angular (porta 4200). O backend precisa estar rodando na porta 3000.
set -e
cd "$(dirname "$0")/tabela-de-vida"

if [ ! -d node_modules ]; then
  echo "→ Instalando dependências do frontend…"
  npm install
fi

echo "→ Subindo Angular em http://localhost:4200"
npx ng serve --port 4200 --open
