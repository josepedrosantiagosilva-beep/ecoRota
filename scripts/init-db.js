require('dotenv').config();
const fs = require('fs'), path = require('path'), { Pool } = require('pg');
(async () => {
  const pool = new Pool({ connectionString: process.env.DATABASE_URL });
  await pool.query(fs.readFileSync(path.join(__dirname, '../db/schema.sql'), 'utf8'));
  console.log('Banco inicializado com sucesso.');
  await pool.end();
})().catch(e => { console.error(e.message); process.exit(1); });
