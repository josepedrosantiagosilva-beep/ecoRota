#!/usr/bin/env bash
# Configuração automática do ecoRota (Linux): cria usuário/banco, .env, tabelas e admin.
set -e
cd "$(dirname "$0")"
command -v node >/dev/null || { echo "Instale o Node.js 18+ primeiro."; exit 1; }
command -v psql >/dev/null || { echo "Instale o PostgreSQL primeiro (sudo apt install postgresql)."; exit 1; }
sudo systemctl start postgresql 2>/dev/null || true

DB=ecorota; DBUSER=ecorota
DBPASS=$(node -e "console.log(require('crypto').randomBytes(12).toString('hex'))")
JWT=$(node -e "console.log(require('crypto').randomBytes(48).toString('hex'))")

echo ">> Criando usuário e banco no PostgreSQL (pode pedir sua senha do sudo)..."
sudo -u postgres psql -v ON_ERROR_STOP=1 <<SQL
DO \$\$ BEGIN
  IF NOT EXISTS (SELECT FROM pg_roles WHERE rolname='$DBUSER') THEN CREATE ROLE $DBUSER LOGIN PASSWORD '$DBPASS';
  ELSE ALTER ROLE $DBUSER PASSWORD '$DBPASS'; END IF;
END \$\$;
SQL
sudo -u postgres psql -tAc "SELECT 1 FROM pg_database WHERE datname='$DB'" | grep -q 1 || sudo -u postgres createdb -O $DBUSER $DB

[ -f .env ] && cp .env .env.bak
cat > .env <<ENVF
PORT=3000
NODE_ENV=development
DATABASE_URL=postgresql://$DBUSER:$DBPASS@localhost:5432/$DB
JWT_SECRET=$JWT
CIDADE_NOME=Quixeramobim
CIDADE_LAT=-5.1993
CIDADE_LNG=-39.2927
ENVF

echo ">> Instalando dependências..."
npm install --no-audit --no-fund
echo ">> Criando tabelas..."
npm run db:init

read -p "E-mail do administrador: " EMAIL
while true; do
  read -s -p "Senha do administrador (mín. 8 caracteres): " SENHA; echo
  [ ${#SENHA} -ge 8 ] && break || echo "Senha curta demais."
done
node scripts/create-admin.js "Administrador" "$EMAIL" "$SENHA"

echo; echo "Pronto! Abra http://localhost:3000  |  Painel: http://localhost:3000/admin"
exec npm start
