# ecoRota – tecnologia e sustentabilidade
MVP de coleta de lixo eletrônico em Quixeramobim (CE).

Plataforma web (pública + painel administrativo) para localizar pontos de coleta, consultar materiais aceitos e registrar coletas.

**Stack:** HTML/CSS/JS · Node.js + Express · PostgreSQL · Leaflet + OpenStreetMap

## Como rodar (Linux — automático)
```
bash setup.sh
```
O script cria usuário/banco no PostgreSQL, gera o `.env`, instala dependências, cria as tabelas, pede o e-mail/senha do administrador e inicia o sistema. Nas próximas vezes: `npm start`.

## Como rodar (manual)
1. Requisitos: Node 18+ e PostgreSQL.
2. `createdb ecorota` (ou crie o banco pelo seu cliente).
3. `npm install`
4. Edite o `.env` (copie de `.env.example`): `DATABASE_URL`, `JWT_SECRET` (aleatório e longo), cidade e coordenadas do centro do mapa.
5. `npm run db:init` — cria as tabelas e as categorias iniciais.
6. `npm run admin:create -- "Seu Nome" voce@email.com SenhaForte123`
7. `npm start` → site em http://localhost:3000 · painel em http://localhost:3000/admin

## Estrutura
- `server.js` — API REST, autenticação (JWT em cookie httpOnly), validações
- `db/schema.sql` — usuários, pontos, categorias, pontos_categorias, coletas
- `public/` — site público (início, mapa, guia) e login admin
- `views/painel.html` + `public/js/admin.js` — painel (dashboard, pontos, materiais, coletas, relatórios)
- `scripts/` — inicialização do banco e criação de administrador

## Segurança implementada
Senhas com bcrypt · cookie httpOnly + SameSite=Strict · rate limit no login · Helmet/CSP · consultas parametrizadas · escape de HTML no front · painel e rotas `/api/admin/*` exigem login.
Em produção: `NODE_ENV=production`, use HTTPS (cookie `secure`) e um proxy reverso.

## Processo de encaminhamento dos resíduos (critério do MVP)
1. **Recebimento** no ponto: conferir se o material consta nos aceitos (o sistema bloqueia registro de categoria não aceita no ponto).
2. **Registro** no painel: ponto, categoria, kg, data; o responsável é o usuário logado.
3. **Acúmulo e segregação** por categoria; pilhas/baterias separadas e só em pontos com estrutura adequada.
4. **Encaminhamento**: retirada por recicladora/parceiro licenciado, com comprovante (MTR/nota, conforme exigência local).
5. **Fechamento**: informar o "Parceiro de destino" no registro da coleta; conferir pelos relatórios.
> Formalize ao menos um parceiro licenciado antes do lançamento e valide as exigências legais do seu município/estado.

## Fora do MVP
App mobile, cadastro de população, recompensas, IA, coleta domiciliar, rastreamento, notificações, integração com recicladoras, pagamentos.
