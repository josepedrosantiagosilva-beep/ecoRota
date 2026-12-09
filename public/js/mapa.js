let map, pontos = [], marcadores = {}, minha = null, minhaMarca = null;
const km = (a, b, c, d) => {
  const R = 6371, r = x => x * Math.PI / 180, dLa = r(c - a), dLo = r(d - b);
  const h = Math.sin(dLa / 2) ** 2 + Math.cos(r(a)) * Math.cos(r(c)) * Math.sin(dLo / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(h));
};
const dist = p => minha ? km(minha[0], minha[1], p.latitude, p.longitude) : null;
const fmt = d => d == null ? '' : d < 1 ? `~${Math.round(d * 1000)} m` : `~${d.toFixed(1)} km`;

function detalhe(p) {
  const d = dist(p);
  return `<b>${esc(p.nome)}</b><br>${esc(p.endereco)}<br>
  🕒 ${esc(p.horario || 'Horário não informado')}${p.telefone ? '<br>📞 ' + esc(p.telefone) : ''}<br>
  Status: <span class="${p.ativo ? 'on' : 'off'}">${p.ativo ? 'Em funcionamento' : 'Inativo'}</span>
  ${d != null ? '<br>Distância: ' + fmt(d) : ''}<br>
  <div>${p.materiais.map(m => `<span class="tag">${esc(m.nome)}</span>`).join('') || '<small>Materiais não informados</small>'}</div>
  <a target="_blank" rel="noopener" href="https://www.openstreetmap.org/directions?to=${p.latitude},${p.longitude}">Como chegar</a>`;
}

function render() {
  const ord = [...pontos].sort((a, b) => minha ? dist(a) - dist(b) : a.nome.localeCompare(b.nome));
  document.getElementById('lista').innerHTML = ord.map(p => `<div class="item" data-id="${p.id}">
    <h4>${esc(p.nome)}</h4><small>${esc(p.endereco)}</small><br>
    <span class="${p.ativo ? 'on' : 'off'}">${p.ativo ? '● Ativo' : '● Inativo'}</span> <small>${fmt(dist(p))}</small>
    <div>${p.materiais.map(m => `<span class="tag">${esc(m.nome)}</span>`).join('')}</div></div>`).join('')
    || '<p>Nenhum ponto cadastrado ainda.</p>';
  Object.values(marcadores).forEach(m => m.setPopupContent(detalhe(pontos.find(p => p.id === m.pid))));
}

(async () => {
  const cfg = await (await fetch('/api/config')).json();
  map = L.map('mapa').setView([cfg.lat, cfg.lng], 12);
  L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', { maxZoom: 19, attribution: '© OpenStreetMap' }).addTo(map);
  pontos = await (await fetch('/api/pontos')).json();
  pontos.forEach(p => {
    const m = L.marker([p.latitude, p.longitude], { opacity: p.ativo ? 1 : .5 }).addTo(map).bindPopup(detalhe(p));
    m.pid = p.id; marcadores[p.id] = m;
  });
  render();
  if (pontos.length) map.fitBounds(L.latLngBounds(pontos.map(p => [p.latitude, p.longitude])).pad(.2), { maxZoom: 15 });
})().catch(() => document.getElementById('lista').textContent = 'Erro ao carregar os pontos.');

document.getElementById('lista').addEventListener('click', e => {
  const it = e.target.closest('.item'); if (!it) return;
  const m = marcadores[it.dataset.id]; map.setView(m.getLatLng(), 16); m.openPopup();
});
document.getElementById('btnLoc').addEventListener('click', () => {
  if (!navigator.geolocation) return alert('Geolocalização indisponível neste navegador.');
  navigator.geolocation.getCurrentPosition(pos => {
    minha = [pos.coords.latitude, pos.coords.longitude];
    if (minhaMarca) map.removeLayer(minhaMarca);
    minhaMarca = L.circleMarker(minha, { radius: 8, color: '#2563eb' }).addTo(map).bindPopup('Você está aqui');
    render();
  }, () => alert('Não foi possível obter sua localização.'));
});
