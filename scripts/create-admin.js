require('dotenv').config();
const bcrypt = require('bcryptjs'), { Pool } = require('pg');
const [nome, email, senha] = process.argv.slice(2);
if (!nome || !email || !senha || senha.length < 8) {
  console.log('Uso: npm run admin:create -- "Nome" email@exemplo.com senhaComMin8Chars'); process.exit(1);
}
(async () => {
  const pool = new Pool({ connectionString: process.env.DATABASE_URL });
  const hash = await bcrypt.hash(senha, 12);
  await pool.query(`INSERT INTO usuarios (nome,email,senha_hash) VALUES ($1,$2,$3)
    ON CONFLICT (email) DO UPDATE SET nome=$1, senha_hash=$3`, [nome, email.toLowerCase(), hash]);
  console.log('Administrador criado/atualizado:', email);
  await pool.end();
})().catch(e => { console.error(e.message); process.exit(1); });
