require('dotenv').config();
const express = require('express'), { Pool } = require('pg'), bcrypt = require('bcryptjs'),
  jwt = require('jsonwebtoken'), cookieParser = require('cookie-parser'), helmet = require('helmet'),
  rateLimit = require('express-rate-limit'), path = require('path');

if (!process.env.JWT_SECRET || process.env.JWT_SECRET.length < 16) { console.error('Defina JWT_SECRET no .env'); process.exit(1); }
const prod = process.env.NODE_ENV === 'production';
const pool = new Pool({ connectionString: process.env.DATABASE_URL, ssl: process.env.DB_SSL === 'true' ? { rejectUnauthorized: false } : undefined });
const app = express();
app.set('trust proxy', 1); // atrás do proxy HTTPS do Render: cookie secure e rate limit por IP real
pool.query('SELECT 1').catch(e => { console.error('\n[ERRO] Não foi possível conectar ao PostgreSQL: ' + e.message + '\nConfira DATABASE_URL no .env (ou rode: bash setup.sh)\n'); process.exit(1); });

app.use(helmet({ contentSecurityPolicy: { directives: {
  defaultSrc: ["'self'"],
  scriptSrc: ["'self'", 'https://unpkg.com'],
  styleSrc: ["'self'", "'unsafe-inline'", 'https://unpkg.com'],
  imgSrc: ["'self'", 'data:', 'https://tile.openstreetmap.org', 'https://*.tile.openstreetmap.org', 'https://unpkg.com'],
  upgradeInsecureRequests: null,
  connectSrc: ["'self'"], objectSrc: ["'none'"], frameAncestors: ["'none'"]
} }, referrerPolicy: { policy: 'strict-origin-when-cross-origin' } }));
app.use(express.json({ limit: '50kb' }));
app.use(cookieParser());

const wrap = fn => (req, res) => fn(req, res).catch(e => {
  console.error(e);
  if (e.code === '23503') return res.status(409).json({ erro: 'Registro possui coletas vinculadas. Desative-o em vez de excluir.' });
  if (e.code === '23505') return res.status(409).json({ erro: 'Já existe um registro com esse valor.' });
  res.status(500).json({ erro: 'Erro interno do servidor.' });
});
const bad = (res, msg) => res.status(400).json({ erro: msg });
const str = (v, max) => (typeof v === 'string' ? v.trim().slice(0, max) : '');

// ---------- Auth ----------
function auth(req, res, next) {
  try { req.user = jwt.verify(req.cookies.token, process.env.JWT_SECRET); next(); }
  catch { res.status(401).json({ erro: 'Não autenticado.' }); }
}
const loginLimiter = rateLimit({ windowMs: 15 * 60 * 1000, max: 10, message: { erro: 'Muitas tentativas. Aguarde 15 minutos.' } });

app.post('/api/auth/login', loginLimiter, wrap(async (req, res) => {
  const email = str(req.body.email, 160).toLowerCase(), senha = str(req.body.senha, 200);
  const { rows } = await pool.query('SELECT * FROM usuarios WHERE email=$1', [email]);
  const u = rows[0];
  const ok = u && await bcrypt.compare(senha, u.senha_hash);
  if (!ok) return res.status(401).json({ erro: 'E-mail ou senha inválidos.' });
  const token = jwt.sign({ id: u.id, nome: u.nome }, process.env.JWT_SECRET, { expiresIn: '8h' });
  res.cookie('token', token, { httpOnly: true, sameSite: 'strict', secure: prod, maxAge: 8 * 3600 * 1000 });
  res.json({ nome: u.nome });
}));
app.post('/api/auth/logout', (req, res) => { res.clearCookie('token'); res.json({ ok: true }); });
app.get('/api/auth/me', auth, (req, res) => res.json({ nome: req.user.nome }));

// ---------- Público ----------
app.get('/api/config', (req, res) => res.json({
  cidade: process.env.CIDADE_NOME || 'Quixeramobim',
  lat: parseFloat(process.env.CIDADE_LAT) || -5.1993, lng: parseFloat(process.env.CIDADE_LNG) || -39.2927
}));
const SQL_PONTOS = `SELECT p.id,p.nome,p.endereco,p.latitude,p.longitude,p.horario,p.telefone,p.ativo,
  COALESCE(json_agg(json_build_object('id',c.id,'nome',c.nome) ORDER BY c.nome) FILTER (WHERE c.id IS NOT NULL),'[]') AS materiais
  FROM pontos_coleta p LEFT JOIN pontos_categorias pc ON pc.ponto_id=p.id LEFT JOIN categorias c ON c.id=pc.categoria_id`;
app.get('/api/pontos', wrap(async (req, res) => {
  const { rows } = await pool.query(`${SQL_PONTOS} GROUP BY p.id ORDER BY p.nome`);
  res.json(rows);
}));
app.get('/api/categorias', wrap(async (req, res) => {
  const { rows } = await pool.query('SELECT * FROM categorias ORDER BY nome');
  res.json(rows);
}));

// ---------- Admin: pontos ----------
function validaPonto(b) {
  const p = { nome: str(b.nome, 160), endereco: str(b.endereco, 255), horario: str(b.horario, 200),
    telefone: str(b.telefone, 40), latitude: Number(b.latitude), longitude: Number(b.longitude),
    ativo: b.ativo !== false, categorias: Array.isArray(b.categorias) ? b.categorias.map(Number).filter(Number.isInteger) : [] };
  if (!p.nome || !p.endereco) return { erro: 'Nome e endereço são obrigatórios.' };
  if (!Number.isFinite(p.latitude) || !Number.isFinite(p.longitude) || Math.abs(p.latitude) > 90 || Math.abs(p.longitude) > 180)
    return { erro: 'Localização no mapa inválida.' };
  return { p };
}
async function salvaPonto(id, p) {
  const c = await pool.connect();
  try {
    await c.query('BEGIN');
    if (id) {
      const r = await c.query(`UPDATE pontos_coleta SET nome=$1,endereco=$2,latitude=$3,longitude=$4,horario=$5,telefone=$6,ativo=$7 WHERE id=$8 RETURNING id`,
        [p.nome, p.endereco, p.latitude, p.longitude, p.horario, p.telefone, p.ativo, id]);
      if (!r.rowCount) { await c.query('ROLLBACK'); return null; }
    } else {
      const r = await c.query(`INSERT INTO pontos_coleta (nome,endereco,latitude,longitude,horario,telefone,ativo) VALUES ($1,$2,$3,$4,$5,$6,$7) RETURNING id`,
        [p.nome, p.endereco, p.latitude, p.longitude, p.horario, p.telefone, p.ativo]);
      id = r.rows[0].id;
    }
    await c.query('DELETE FROM pontos_categorias WHERE ponto_id=$1', [id]);
    for (const cat of [...new Set(p.categorias)])
      await c.query('INSERT INTO pontos_categorias VALUES ($1,$2)', [id, cat]);
    await c.query('COMMIT');
    return id;
  } catch (e) { await c.query('ROLLBACK'); throw e; } finally { c.release(); }
}
app.post('/api/admin/pontos', auth, wrap(async (req, res) => {
  const { p, erro } = validaPonto(req.body); if (erro) return bad(res, erro);
  res.status(201).json({ id: await salvaPonto(null, p) });
}));
app.put('/api/admin/pontos/:id', auth, wrap(async (req, res) => {
  const { p, erro } = validaPonto(req.body); if (erro) return bad(res, erro);
  const id = await salvaPonto(+req.params.id, p);
  id ? res.json({ id }) : res.status(404).json({ erro: 'Ponto não encontrado.' });
}));
app.patch('/api/admin/pontos/:id/status', auth, wrap(async (req, res) => {
  const r = await pool.query('UPDATE pontos_coleta SET ativo=$1 WHERE id=$2', [!!req.body.ativo, +req.params.id]);
  r.rowCount ? res.json({ ok: true }) : res.status(404).json({ erro: 'Ponto não encontrado.' });
}));
app.delete('/api/admin/pontos/:id', auth, wrap(async (req, res) => {
  await pool.query('DELETE FROM pontos_coleta WHERE id=$1', [+req.params.id]); res.json({ ok: true });
}));

// ---------- Admin: categorias ----------
app.post('/api/admin/categorias', auth, wrap(async (req, res) => {
  const nome = str(req.body.nome, 100); if (!nome) return bad(res, 'Nome é obrigatório.');
  const r = await pool.query('INSERT INTO categorias (nome,descricao) VALUES ($1,$2) RETURNING id', [nome, str(req.body.descricao, 255)]);
  res.status(201).json(r.rows[0]);
}));
app.put('/api/admin/categorias/:id', auth, wrap(async (req, res) => {
  const nome = str(req.body.nome, 100); if (!nome) return bad(res, 'Nome é obrigatório.');
  await pool.query('UPDATE categorias SET nome=$1,descricao=$2 WHERE id=$3', [nome, str(req.body.descricao, 255), +req.params.id]);
  res.json({ ok: true });
}));
app.delete('/api/admin/categorias/:id', auth, wrap(async (req, res) => {
  await pool.query('DELETE FROM categorias WHERE id=$1', [+req.params.id]); res.json({ ok: true });
}));

// ---------- Admin: coletas ----------
app.get('/api/admin/coletas', auth, wrap(async (req, res) => {
  const { rows } = await pool.query(`SELECT c.id, p.nome AS ponto, g.nome AS categoria, c.quantidade_kg::float AS kg,
    to_char(c.data_coleta,'YYYY-MM-DD') AS data, u.nome AS responsavel, c.parceiro_destino AS parceiro, c.observacao
    FROM coletas c JOIN pontos_coleta p ON p.id=c.ponto_id JOIN categorias g ON g.id=c.categoria_id JOIN usuarios u ON u.id=c.usuario_id
    ORDER BY c.data_coleta DESC, c.id DESC LIMIT 500`);
  res.json(rows);
}));
app.post('/api/admin/coletas', auth, wrap(async (req, res) => {
  const b = req.body, kg = Number(b.quantidade_kg), data = str(b.data_coleta, 10);
  if (!(kg > 0) || kg > 100000) return bad(res, 'Quantidade em kg inválida.');
  if (!/^\d{4}-\d{2}-\d{2}$/.test(data)) return bad(res, 'Data inválida.');
  const ok = await pool.query('SELECT 1 FROM pontos_categorias WHERE ponto_id=$1 AND categoria_id=$2', [+b.ponto_id, +b.categoria_id]);
  if (!ok.rowCount) return bad(res, 'Este ponto não aceita essa categoria de material.');
  await pool.query(`INSERT INTO coletas (ponto_id,categoria_id,quantidade_kg,data_coleta,usuario_id,parceiro_destino,observacao)
    VALUES ($1,$2,$3,$4,$5,$6,$7)`, [+b.ponto_id, +b.categoria_id, kg, data, req.user.id, str(b.parceiro_destino, 160), str(b.observacao, 255)]);
  res.status(201).json({ ok: true });
}));
app.delete('/api/admin/coletas/:id', auth, wrap(async (req, res) => {
  await pool.query('DELETE FROM coletas WHERE id=$1', [+req.params.id]); res.json({ ok: true });
}));

// ---------- Admin: dashboard e relatórios ----------
app.get('/api/admin/dashboard', auth, wrap(async (req, res) => {
  const t = await pool.query(`SELECT
    (SELECT count(*) FROM pontos_coleta)::int AS total, (SELECT count(*) FROM pontos_coleta WHERE ativo)::int AS ativos,
    (SELECT count(*) FROM pontos_coleta WHERE NOT ativo)::int AS inativos,
    (SELECT COALESCE(sum(quantidade_kg),0) FROM coletas)::float AS kg, (SELECT count(*) FROM coletas)::int AS coletas`);
  const u = await pool.query(`SELECT p.nome AS ponto, g.nome AS categoria, c.quantidade_kg::float AS kg,
    to_char(c.data_coleta,'YYYY-MM-DD') AS data, u.nome AS responsavel
    FROM coletas c JOIN pontos_coleta p ON p.id=c.ponto_id JOIN categorias g ON g.id=c.categoria_id JOIN usuarios u ON u.id=c.usuario_id
    ORDER BY c.criado_em DESC LIMIT 8`);
  res.json({ ...t.rows[0], ultimas: u.rows });
}));
app.get('/api/admin/relatorios', auth, wrap(async (req, res) => {
  const ini = /^\d{4}-\d{2}-\d{2}$/.test(req.query.inicio) ? req.query.inicio : '1900-01-01';
  const fim = /^\d{4}-\d{2}-\d{2}$/.test(req.query.fim) ? req.query.fim : '2999-12-31';
  const q = (sql) => pool.query(sql, [ini, fim]).then(r => r.rows);
  const [total, categoria, ponto, historico] = await Promise.all([
    q(`SELECT COALESCE(sum(quantidade_kg),0)::float AS kg, count(*)::int AS n FROM coletas WHERE data_coleta BETWEEN $1 AND $2`),
    q(`SELECT g.nome, sum(c.quantidade_kg)::float AS kg FROM coletas c JOIN categorias g ON g.id=c.categoria_id WHERE c.data_coleta BETWEEN $1 AND $2 GROUP BY g.nome ORDER BY kg DESC`),
    q(`SELECT p.nome, sum(c.quantidade_kg)::float AS kg FROM coletas c JOIN pontos_coleta p ON p.id=c.ponto_id WHERE c.data_coleta BETWEEN $1 AND $2 GROUP BY p.nome ORDER BY kg DESC`),
    q(`SELECT to_char(c.data_coleta,'YYYY-MM-DD') AS data, p.nome AS ponto, g.nome AS categoria, c.quantidade_kg::float AS kg, c.parceiro_destino AS parceiro
       FROM coletas c JOIN pontos_coleta p ON p.id=c.ponto_id JOIN categorias g ON g.id=c.categoria_id WHERE c.data_coleta BETWEEN $1 AND $2 ORDER BY c.data_coleta DESC, c.id DESC`)
  ]);
  res.json({ total: total[0], categoria, ponto, historico });
}));

// ---------- Páginas ----------
app.get('/admin', (req, res) => {
  try { jwt.verify(req.cookies.token, process.env.JWT_SECRET); res.sendFile(path.join(__dirname, 'views/painel.html')); }
  catch { res.redirect('/admin/login.html'); }
});
app.use(express.static(path.join(__dirname, 'public')));
app.use('/api', (req, res) => res.status(404).json({ erro: 'Rota não encontrada.' }));

app.listen(process.env.PORT || 3000, () => console.log('ecoRota rodando na porta ' + (process.env.PORT || 3000)));
