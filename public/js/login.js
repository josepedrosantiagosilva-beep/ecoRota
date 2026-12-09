const entrar = async () => {
  const msg = document.getElementById('msg'); msg.className = ''; msg.textContent = '';
  const r = await fetch('/api/auth/login', { method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email: email.value, senha: senha.value }) });
  if (r.ok) return location = '/admin';
  const d = await r.json().catch(() => ({})); msg.className = 'msg erro'; msg.textContent = d.erro || 'Erro ao entrar.';
};
document.getElementById('entrar').addEventListener('click', entrar);
document.getElementById('senha').addEventListener('keydown', e => e.key === 'Enter' && entrar());
