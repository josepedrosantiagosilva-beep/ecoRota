// Executa a cada inicialização (ex.: Render grátis, sem terminal):
// 1) cria tabelas e as categorias iniciais do schema (idempotente); 2) cria o admin se ADMIN_EMAIL/ADMIN_PASSWORD existirem.
// Nenhum dado fictício é criado: pontos, materiais e coletas são cadastrados pelo painel.
require('dotenv').config();
const fs = require('fs'), path = require('path'), bcrypt = require('bcryptjs'), { Pool } = require('pg');
(async () => {
  const pool = new Pool({ connectionString: process.env.DATABASE_URL, ssl: process.env.DB_SSL === 'true' ? { rejectUnauthorized: false } : undefined });
  await pool.query(fs.readFileSync(path.join(__dirname, '../db/schema.sql'), 'utf8'));
  console.log('[bootstrap] tabelas ok');

  const email = (process.env.ADMIN_EMAIL || '').trim().toLowerCase(), senha = process.env.ADMIN_PASSWORD || '';
  if (email && senha.length >= 8) {
    const hash = await bcrypt.hash(senha, 12);
    await pool.query(`INSERT INTO usuarios (nome,email,senha_hash) VALUES ($1,$2,$3)
      ON CONFLICT (email) DO UPDATE SET senha_hash=$3`, [process.env.ADMIN_NOME || 'Administrador', email, hash]);
    console.log('[bootstrap] administrador pronto:', email);
  } else console.log('[bootstrap] ADMIN_EMAIL/ADMIN_PASSWORD (mín. 8) não definidos: admin não criado');

  await pool.end();
})().catch(e => { console.error('[bootstrap] erro:', e.message); process.exit(1); });
