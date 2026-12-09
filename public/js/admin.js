const $ = s => document.querySelector(s), C = () => $('#conteudo');
const hoje = () => new Date().toISOString().slice(0, 10);
const nf = n => Number(n).toLocaleString('pt-BR', { maximumFractionDigits: 2 });
const br = d => d ? d.split('-').reverse().join('/') : '';
let cats = [], pontos = [], mapaAdm, marcaAdm, cfg = { lat: -5.1993, lng: -39.2927 };

async function api(url, method = 'GET', body) {
  const r = await fetch(url, { method, headers: { 'Content-Type': 'application/json' }, body: body ? JSON.stringify(body) : undefined });
  if (r.status === 401) { location = '/admin/login.html'; throw new Error('Sessão expirada'); }
  const d = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(d.erro || 'Erro');
  return d;
}
function aviso(t, tipo = 'ok') { $('#msg').innerHTML = `<div class="msg ${tipo}">${esc(t)}</div>`; setTimeout(() => $('#msg').innerHTML = '', 5000); }
const tentar = fn => async (...a) => { try { await fn(...a); } catch (e) { aviso(e.message, 'erro'); } };
async function carregaBase() { [cats, pontos] = await Promise.all([api('/api/categorias'), api('/api/pontos')]); }

const views = {
  async dashboard() {
    const d = await api('/api/admin/dashboard');
    C().innerHTML = `<h2>Dashboard</h2><div class="kpis">
      <div class="kpi"><b>${d.total}</b>Pontos cadastrados</div><div class="kpi"><b>${d.ativos}</b>Pontos ativos</div>
      <div class="kpi"><b>${d.inativos}</b>Pontos inativos</div><div class="kpi"><b>${nf(d.kg)} kg</b>Resíduos coletados</div>
      <div class="kpi"><b>${d.coletas}</b>Coletas registradas</div></div>
      <h3>Últimas movimentações</h3><div class="scroll"><table class="tabela"><tr><th>Data</th><th>Ponto</th><th>Material</th><th>Kg</th><th>Responsável</th></tr>
      ${d.ultimas.map(u => `<tr><td>${br(u.data)}</td><td>${esc(u.ponto)}</td><td>${esc(u.categoria)}</td><td>${nf(u.kg)}</td><td>${esc(u.responsavel)}</td></tr>`).join('') || '<tr><td colspan=5>Sem registros.</td></tr>'}</table></div>`;
  },

  async pontos() {
    await carregaBase();
    cfg = await (await fetch('/api/config')).json();
    C().innerHTML = `<h2>Pontos de coleta</h2><div class="cols"><div class="card"><h3 id="tituloForm">Novo ponto</h3>
      <input type="hidden" id="pid"><label>Nome</label><input id="pnome" maxlength="160">
      <label>Endereço completo</label><input id="pend" maxlength="255"><label>Horário de funcionamento</label><input id="phor" maxlength="200" placeholder="Seg a Sex, 8h–17h">
      <label>Telefone</label><input id="ptel" maxlength="40">
      <label>Localização (clique no mapa)</label><div id="mapaAdmin"></div>
      <div style="display:flex;gap:8px"><input id="plat" placeholder="Latitude"><input id="plng" placeholder="Longitude"></div>
      <label>Materiais aceitos</label><div class="checks" id="pcats">${cats.map(c => `<label><input type="checkbox" value="${c.id}">${esc(c.nome)}</label>`).join('') || '<small>Cadastre categorias primeiro.</small>'}</div>
      <label><input type="checkbox" id="pativo" checked> Ponto ativo</label>
      <p><button class="btn" id="psalvar">Salvar</button> <button class="btn sec" id="pcancel">Limpar</button></p></div>
      <div class="scroll"><table class="tabela"><tr><th>Nome</th><th>Status</th><th>Ações</th></tr>
      ${pontos.map(p => `<tr><td><b>${esc(p.nome)}</b><br><small>${esc(p.endereco)}</small></td><td class="${p.ativo ? 'on' : 'off'}">${p.ativo ? 'Ativo' : 'Inativo'}</td>
      <td><button class="btn peq sec" data-a="edit" data-id="${p.id}">Editar</button> <button class="btn peq sec" data-a="tog" data-id="${p.id}">${p.ativo ? 'Desativar' : 'Ativar'}</button> <button class="btn peq perigo" data-a="del" data-id="${p.id}">Excluir</button></td></tr>`).join('') || '<tr><td colspan=3>Nenhum ponto.</td></tr>'}</table></div></div>`;
    mapaAdm = L.map('mapaAdmin').setView([cfg.lat, cfg.lng], 12); marcaAdm = null;
    L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', { maxZoom: 19, attribution: '© OpenStreetMap' }).addTo(mapaAdm);
    const marca = (la, lo) => { if (marcaAdm) mapaAdm.removeLayer(marcaAdm); marcaAdm = L.marker([la, lo]).addTo(mapaAdm); $('#plat').value = (+la).toFixed(6); $('#plng').value = (+lo).toFixed(6); };
    mapaAdm.on('click', e => marca(e.latlng.lat, e.latlng.lng));
    const limpa = () => { ['pid', 'pnome', 'pend', 'phor', 'ptel', 'plat', 'plng'].forEach(i => $('#' + i).value = ''); $('#pativo').checked = true;
      document.querySelectorAll('#pcats input').forEach(c => c.checked = false); if (marcaAdm) mapaAdm.removeLayer(marcaAdm); marcaAdm = null; $('#tituloForm').textContent = 'Novo ponto'; };
    $('#pcancel').onclick = limpa;
    $('#psalvar').onclick = tentar(async () => {
      const b = { nome: $('#pnome').value, endereco: $('#pend').value, horario: $('#phor').value, telefone: $('#ptel').value,
        latitude: $('#plat').value, longitude: $('#plng').value, ativo: $('#pativo').checked,
        categorias: [...document.querySelectorAll('#pcats input:checked')].map(c => +c.value) };
      const id = $('#pid').value; await api(id ? '/api/admin/pontos/' + id : '/api/admin/pontos', id ? 'PUT' : 'POST', b);
      aviso('Ponto salvo.'); views.pontos();
    });
    C().onclick = tentar(async e => {
      const bt = e.target.closest('button[data-a]'); if (!bt) return; const p = pontos.find(x => x.id == bt.dataset.id);
      if (bt.dataset.a === 'edit') {
        $('#pid').value = p.id; $('#pnome').value = p.nome; $('#pend').value = p.endereco; $('#phor').value = p.horario || ''; $('#ptel').value = p.telefone || '';
        $('#pativo').checked = p.ativo; $('#tituloForm').textContent = 'Editar ponto';
        document.querySelectorAll('#pcats input').forEach(c => c.checked = p.materiais.some(m => m.id == c.value));
        marca(p.latitude, p.longitude); mapaAdm.setView([p.latitude, p.longitude], 15); scrollTo(0, 0);
      } else if (bt.dataset.a === 'tog') { await api(`/api/admin/pontos/${p.id}/status`, 'PATCH', { ativo: !p.ativo }); views.pontos(); }
      else if (bt.dataset.a === 'del' && confirm(`Excluir o ponto "${p.nome}"?`)) { await api('/api/admin/pontos/' + p.id, 'DELETE'); aviso('Ponto excluído.'); views.pontos(); }
    });
  },

  async categorias() {
    await carregaBase();
    C().innerHTML = `<h2>Categorias de materiais</h2><div class="cols"><div class="card"><h3 id="tc">Nova categoria</h3><input type="hidden" id="cid">
      <label>Nome</label><input id="cnome" maxlength="100"><label>Descrição</label><input id="cdesc" maxlength="255">
      <p><button class="btn" id="csalvar">Salvar</button> <button class="btn sec" id="ccancel">Limpar</button></p></div>
      <div class="scroll"><table class="tabela"><tr><th>Categoria</th><th>Ações</th></tr>
      ${cats.map(c => `<tr><td><b>${esc(c.nome)}</b><br><small>${esc(c.descricao)}</small></td><td><button class="btn peq sec" data-a="edit" data-id="${c.id}">Editar</button> <button class="btn peq perigo" data-a="del" data-id="${c.id}">Excluir</button></td></tr>`).join('')}</table></div></div>
      <p><small>A definição de quais materiais cada ponto aceita é feita na tela “Pontos”.</small></p>`;
    $('#ccancel').onclick = () => { cid.value = cnome.value = cdesc.value = ''; $('#tc').textContent = 'Nova categoria'; };
    $('#csalvar').onclick = tentar(async () => {
      const id = $('#cid').value; await api(id ? '/api/admin/categorias/' + id : '/api/admin/categorias', id ? 'PUT' : 'POST', { nome: cnome.value, descricao: cdesc.value });
      aviso('Categoria salva.'); views.categorias();
    });
    C().onclick = tentar(async e => {
      const bt = e.target.closest('button[data-a]'); if (!bt) return; const c = cats.find(x => x.id == bt.dataset.id);
      if (bt.dataset.a === 'edit') { cid.value = c.id; cnome.value = c.nome; cdesc.value = c.descricao || ''; $('#tc').textContent = 'Editar categoria'; }
      else if (confirm(`Excluir a categoria "${c.nome}"?`)) { await api('/api/admin/categorias/' + c.id, 'DELETE'); aviso('Categoria excluída.'); views.categorias(); }
    });
  },

  async coletas() {
    await carregaBase(); const hist = await api('/api/admin/coletas');
    C().innerHTML = `<h2>Registro de coletas</h2><div class="cols"><div class="card"><h3>Nova coleta</h3>
      <label>Ponto de coleta</label><select id="kponto"><option value="">Selecione…</option>${pontos.map(p => `<option value="${p.id}">${esc(p.nome)}</option>`).join('')}</select>
      <label>Categoria do material</label><select id="kcat"><option value="">Selecione o ponto primeiro</option></select>
      <label>Quantidade (kg)</label><input id="kkg" type="number" min="0.01" step="0.01">
      <label>Data da coleta</label><input id="kdata" type="date" value="${hoje()}">
      <label>Parceiro de destino (recicladora)</label><input id="kparc" maxlength="160" placeholder="Para onde o resíduo foi encaminhado">
      <label>Observação</label><input id="kobs" maxlength="255">
      <p><small>Responsável: usuário logado.</small></p><button class="btn" id="ksalvar">Registrar</button></div>
      <div class="scroll"><table class="tabela"><tr><th>Data</th><th>Ponto</th><th>Material</th><th>Kg</th><th>Responsável</th><th>Destino</th><th></th></tr>
      ${hist.map(h => `<tr><td>${br(h.data)}</td><td>${esc(h.ponto)}</td><td>${esc(h.categoria)}</td><td>${nf(h.kg)}</td><td>${esc(h.responsavel)}</td><td>${esc(h.parceiro)}</td>
      <td><button class="btn peq perigo" data-id="${h.id}">×</button></td></tr>`).join('') || '<tr><td colspan=7>Sem coletas.</td></tr>'}</table></div></div>`;
    $('#kponto').onchange = () => { const p = pontos.find(x => x.id == kponto.value);
      kcat.innerHTML = p && p.materiais.length ? p.materiais.map(m => `<option value="${m.id}">${esc(m.nome)}</option>`).join('') : '<option value="">Sem materiais definidos</option>'; };
    $('#ksalvar').onclick = tentar(async () => {
      await api('/api/admin/coletas', 'POST', { ponto_id: kponto.value, categoria_id: kcat.value, quantidade_kg: kkg.value, data_coleta: kdata.value, parceiro_destino: kparc.value, observacao: kobs.value });
      aviso('Coleta registrada.'); views.coletas();
    });
    C().onclick = tentar(async e => { const bt = e.target.closest('button[data-id]');
      if (bt && confirm('Excluir este registro de coleta?')) { await api('/api/admin/coletas/' + bt.dataset.id, 'DELETE'); views.coletas(); } });
  },

  async relatorios() {
    C().innerHTML = `<h2>Relatórios</h2><div class="card"><div style="display:flex;gap:12px;flex-wrap:wrap;align-items:end">
      <div><label>De</label><input type="date" id="rini"></div><div><label>Até</label><input type="date" id="rfim"></div>
      <button class="btn" id="rgo">Filtrar</button><button class="btn sec" id="rcsv">Exportar CSV</button></div></div><div id="rres"></div>`;
    let dados;
    const barras = (t, arr) => { const mx = Math.max(1, ...arr.map(a => a.kg)); return `<div class="card"><h3>${t}</h3>${arr.map(a =>
      `<div style="margin:8px 0"><small>${esc(a.nome)} — <b>${nf(a.kg)} kg</b></small><div class="barra"><i style="width:${a.kg / mx * 100}%"></i></div></div>`).join('') || '<small>Sem dados.</small>'}</div>`; };
    const go = tentar(async () => {
      dados = await api(`/api/admin/relatorios?inicio=${rini.value}&fim=${rfim.value}`);
      $('#rres').innerHTML = `<div class="kpis" style="margin-top:16px"><div class="kpi"><b>${nf(dados.total.kg)} kg</b>Total no período</div><div class="kpi"><b>${dados.total.n}</b>Registros</div></div>
        <div class="cols">${barras('Por categoria', dados.categoria)}${barras('Por ponto de coleta', dados.ponto)}</div>
        <h3>Histórico</h3><div class="scroll"><table class="tabela"><tr><th>Data</th><th>Ponto</th><th>Material</th><th>Kg</th><th>Destino</th></tr>
        ${dados.historico.map(h => `<tr><td>${br(h.data)}</td><td>${esc(h.ponto)}</td><td>${esc(h.categoria)}</td><td>${nf(h.kg)}</td><td>${esc(h.parceiro)}</td></tr>`).join('') || '<tr><td colspan=5>Sem registros.</td></tr>'}</table></div>`;
    });
    $('#rgo').onclick = go;
    $('#rcsv').onclick = () => { if (!dados) return aviso('Filtre primeiro.', 'erro');
      const cel = v => '"' + String(v ?? '').replace(/"/g, '""').replace(/^([=+\-@])/, "'$1") + '"';
      const csv = 'Data;Ponto;Material;Kg;Destino\n' + dados.historico.map(h => [h.data, h.ponto, h.categoria, h.kg, h.parceiro].map(cel).join(';')).join('\n');
      const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob(['\ufeff' + csv], { type: 'text/csv' })); a.download = 'relatorio-coletas.csv'; a.click(); };
    go();
  }
};

function ir(v) { document.querySelectorAll('#nav button[data-v]').forEach(b => b.classList.toggle('ativo', b.dataset.v === v)); C().onclick = null;
  if (mapaAdm) { mapaAdm.remove(); mapaAdm = null; } tentar(views[v])(); }
$('#nav').addEventListener('click', e => { const v = e.target.dataset.v; if (v) ir(v); });
$('#sair').addEventListener('click', async () => { await fetch('/api/auth/logout', { method: 'POST' }); location = '/admin/login.html'; });
api('/api/auth/me').then(u => $('#usuario').textContent = u.nome);
ir('dashboard');
