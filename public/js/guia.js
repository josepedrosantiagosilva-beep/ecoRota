fetch('/api/categorias').then(r => r.json()).then(cs => {
  document.getElementById('aceitos').innerHTML = cs.map(c =>
    `<span class="tag" title="${esc(c.descricao)}">${esc(c.nome)}</span>`).join('') || 'Nenhuma categoria cadastrada.';
}).catch(() => document.getElementById('aceitos').textContent = 'Não foi possível carregar.');
