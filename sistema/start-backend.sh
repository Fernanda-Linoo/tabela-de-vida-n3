#!/usr/bin/env bash
# Inicializa o backend Express (porta 3000). O script.sql é aplicado automaticamente
# na primeira execução, caso as tabelas ainda não existam no PostgreSQL.
set -e
cd "$(dirname "$0")/backend"

if [ ! -f .env ]; then
  cp .env.example .env
  echo "→ .env criado a partir de .env.example (ajuste usuário/senha do PostgreSQL se necessário)."
fi
set -a; . ./.env; set +a

# macOS (Homebrew/Postgres.app): o superusuário padrão é o usuário do sistema, não "postgres".
# Se o papel do .env ainda não existir, cria-o com a senha do .env.
if command -v psql >/dev/null 2>&1; then
  if ! PGPASSWORD="$PGPASSWORD" psql -h "$PGHOST" -p "$PGPORT" -U "$PGUSER" -d postgres -c 'select 1' >/dev/null 2>&1; then
    env -u PGUSER -u PGPASSWORD -u PGDATABASE psql -h "$PGHOST" -p "$PGPORT" -d postgres \
      -c "CREATE ROLE \"$PGUSER\" WITH LOGIN SUPERUSER PASSWORD '$PGPASSWORD';" >/dev/null 2>&1 \
      && echo "→ Papel '$PGUSER' criado no PostgreSQL." || true
  fi
fi

if command -v createdb >/dev/null 2>&1; then
  PGPASSWORD="$PGPASSWORD" createdb -h "$PGHOST" -p "$PGPORT" -U "$PGUSER" "$PGDATABASE" 2>/dev/null \
    && echo "→ Banco '$PGDATABASE' criado." || true
fi

if [ ! -d node_modules ]; then
  echo "→ Instalando dependências do backend…"
  npm install
fi

echo "→ Compilando TypeScript…"
npm run build
echo "→ Subindo API em http://localhost:${PORT:-3000}/api"
npm start
