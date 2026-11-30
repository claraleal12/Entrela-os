'use strict';
const config = window.APP_CONFIG || {};
const $ = id => document.getElementById(id);
const events = [
  { id: 1, title: 'Inteligência artificial: do conceito à prática', art: 'O futuro<br>se constrói.', category: 'Tecnologia', campus: 'Mossoró', modality: 'Presencial', date: '2026-11-12', time: '14h às 18h', place: 'Auditório do CCEN', seats: 80, symbol: '✳', bg: '#d9e5ce', fg: '#35533d', description: 'Uma introdução aos fundamentos da inteligência artificial, com aplicações e uma conversa sobre seu impacto na universidade e na sociedade.' },
  { id: 2, title: 'Semana de ciência e inovação no Semiárido', art: 'Ciência que<br>transforma.', category: 'Ciência', campus: 'Angicos', modality: 'Híbrido', date: '2026-11-16', time: '8h às 17h', place: 'Bloco de aulas e transmissão online', seats: 120, symbol: '◉', bg: '#eadfca', fg: '#7d6240', description: 'Encontros, palestras e apresentações de projetos sobre pesquisa e inovação, conectando os desafios da região às novas descobertas.' },
  { id: 3, title: 'Encontro de arte e cultura da comunidade', art: 'Cultura<br>em movimento.', category: 'Cultura', campus: 'Caraúbas', modality: 'Presencial', date: '2026-11-19', time: '17h às 21h', place: 'Praça de convivência', seats: 150, symbol: '✺', bg: '#e1dce9', fg: '#69567f', description: 'Um espaço para a música, a literatura e as expressões artísticas da comunidade acadêmica e externa. Venha compartilhar novos olhares.' },
  { id: 4, title: 'Oficina de desenvolvimento web e nuvem', art: 'Da ideia<br>ao primeiro deploy.', category: 'Tecnologia', campus: 'Pau dos Ferros', modality: 'Remoto', date: '2026-11-23', time: '14h às 17h', place: 'Sala virtual', seats: 45, symbol: '↗', bg: '#d9e5e8', fg: '#426c78', description: 'Oficina prática sobre interfaces web e os primeiros passos para disponibilizar uma aplicação na nuvem. Conhecimentos básicos de HTML são recomendados.' },
  { id: 5, title: 'Extensão e sustentabilidade: caminhos possíveis', art: 'Pequenas ações.<br>Novos caminhos.', category: 'Extensão', campus: 'Mossoró', modality: 'Presencial', date: '2026-11-25', time: '9h às 12h', place: 'Centro de convivência', seats: 60, symbol: '❋', bg: '#e3e8c7', fg: '#6c793d', description: 'Uma roda de conversa sobre iniciativas de sustentabilidade e o papel da extensão universitária na aproximação entre universidade e comunidade.' },
  { id: 6, title: 'Carreira e propósito: seu próximo passo', art: 'Seu próximo<br>capítulo.', category: 'Carreira', campus: 'Angicos', modality: 'Híbrido', date: '2026-11-27', time: '15h às 18h', place: 'Auditório principal e sala virtual', seats: 90, symbol: '↗', bg: '#eedcd4', fg: '#94634e', description: 'Converse sobre trajetórias profissionais, oportunidades de estágio e planejamento de carreira. Uma atividade aberta a todos os cursos.' },
];
function readList(key) { try { const value = JSON.parse(localStorage.getItem(key) || '[]'); return new Set(Array.isArray(value) ? value.filter(Number.isInteger) : []); } catch { return new Set(); } }
const favorites = readList('entrelacos.favorites');
const registrations = new Set(); // servidor DynamoDB
let view = 'all', category = '', socket = null, token = null, expiration = 0, expiryTimer, pendingTimer, toastTimer, pendingId = null;
const dateLabel = date => new Date(date + 'T12:00:00').toLocaleDateString('pt-BR', { day: '2-digit', month: 'short' }).replace('.', '');
function toast(text) { $('toast').textContent = text; $('toast').hidden = false; clearTimeout(toastTimer); toastTimer = setTimeout(() => $('toast').hidden = true, 4500); }
function saveList(key, value) { try { localStorage.setItem(key, JSON.stringify([...value])); } catch { toast('Não foi possível salvar neste navegador.'); } }
function renderEvents() {
  const query = $('search').value.trim().normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
  const filtered = events.filter(event => {
    const text = `${event.title} ${event.description} ${event.category} ${event.campus}`.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
    return text.includes(query) && (!category || category === event.category) && (!$('campus').value || $('campus').value === event.campus) && (!$('modality').value || $('modality').value === event.modality) && (view !== 'favorites' || favorites.has(event.id)) && (view !== 'registered' || registrations.has(event.id));
  });
  $('count').textContent = `${filtered.length} evento${filtered.length === 1 ? '' : 's'} encontrado${filtered.length === 1 ? '' : 's'}`;
  $('events').innerHTML = filtered.map(e => `<article class="card"><div class="art" style="--art-bg:${e.bg};--art-fg:${e.fg}"><span class="art-label">ENCONTROS UFERSA · 2026</span><strong>${e.art}</strong><span class="art-symbol" aria-hidden="true">${e.symbol}</span><button class="favorite" data-favorite="${e.id}" aria-label="${favorites.has(e.id) ? 'Remover dos' : 'Adicionar aos'} favoritos: ${e.title}" aria-pressed="${favorites.has(e.id)}">${favorites.has(e.id) ? '♥' : '♡'}</button></div><div class="card-body"><div class="card-meta"><span class="tag">${e.category}</span><span class="mode">${e.modality}</span></div><h3>${e.title}</h3><div class="info">◷ &nbsp; ${dateLabel(e.date)} · ${e.time}<br>⌖ &nbsp; Campus ${e.campus}</div><div class="card-bottom"><small>${registrations.has(e.id) ? '✓ Inscrição de demonstração' : `${e.seats} vagas · Gratuito`}</small><button class="detail-button" data-details="${e.id}">Ver evento ↗</button></div></div></article>`).join('') || '<div class="empty"><strong>Nenhum evento por aqui.</strong>Experimente outros filtros ou explore a agenda para salvar seus eventos.</div>';
}
function openDetails(id) {
  const e = events.find(event => event.id === id); if (!e) return;
  $('detail-content').innerHTML = `<span class="tag">${e.category} · Evento ilustrativo</span><h2>${e.title}</h2><p>${e.description}</p><dl><dt>Quando</dt><dd>${dateLabel(e.date)} de 2026 · ${e.time}</dd><dt>Onde</dt><dd>${e.place} · ${e.campus}</dd><dt>Modalidade</dt><dd>${e.modality}</dd><dt>Participação</dt><dd>Gratuita · ${e.seats} vagas</dd></dl><p><small>Esta inscrição é uma demonstração local e não reserva uma vaga real na UFERSA.</small></p><button class="primary" id="register">${registrations.has(id) ? 'Cancelar inscrição de demonstração' : 'Experimentar inscrição'}</button>`;
  $('register').onclick = async () => { await setRegistration(id, !registrations.has(id)); };
  $('details').showModal();
}
$('events').onclick = event => { const favorite = event.target.closest('[data-favorite]'); const detail = event.target.closest('[data-details]'); if (favorite) { const id = Number(favorite.dataset.favorite); favorites.has(id) ? favorites.delete(id) : favorites.add(id); saveList('entrelacos.favorites', favorites); renderEvents(); } if (detail) openDetails(Number(detail.dataset.details)); };
$('close-details').onclick = () => $('details').close();
for (const id of ['search', 'campus', 'modality']) $(id).addEventListener(id === 'search' ? 'input' : 'change', renderEvents);
document.querySelectorAll('[data-category]').forEach(button => button.onclick = () => { category = button.dataset.category; document.querySelectorAll('[data-category]').forEach(b => b.classList.toggle('active', b === button)); renderEvents(); });
document.querySelectorAll('[data-view]').forEach(button => button.onclick = () => { view = button.dataset.view; document.querySelectorAll('[data-view]').forEach(b => b.classList.toggle('active', b === button)); $('view-title').textContent = { all: 'Explore os próximos eventos', registered: 'Minhas inscrições', favorites: 'Seus eventos favoritos' }[view]; renderEvents(); $('explorar').scrollIntoView({ behavior: 'smooth' }); });
function openChat() { $('chat').hidden = false; $('chat-launch').hidden = true; $('question').focus(); }
for (const id of ['chat-launch', 'side-chat']) $(id).onclick = openChat;
$('close-chat').onclick = () => { $('chat').hidden = true; $('chat-launch').hidden = false; $('chat-launch').focus(); };
function addMessage(text, role = 'assistant') { const el = document.createElement('div'); el.className = `bubble ${role}`; el.textContent = text; $('messages').append(el); $('messages').scrollTop = $('messages').scrollHeight; }
function connectionStatus(text) { $('connection').textContent = text; }
function finishPending() { clearTimeout(pendingTimer); pendingId = null; $('send').disabled = !socket || socket.readyState !== WebSocket.OPEN; }
function closeSocket() { if (socket) { const old = socket; socket = null; old.close(1000, 'Sessão encerrada'); } finishPending(); }
function endSession() { token = null; expiration = 0; clearTimeout(expiryTimer); closeSocket(); $('login').textContent = 'Entrar com Cognito ↗'; connectionStatus('Entre para conversar'); document.dispatchEvent(new Event('entrelacos:session')); }
function redirectUri() { return config.redirectUri || location.origin + location.pathname; }
function cognitoOrigin() { const url = new URL(config.cognitoDomain); if (url.protocol !== 'https:' || url.username || url.password || url.search || url.hash || url.pathname !== '/') throw new Error('O domínio Cognito deve ser uma origem HTTPS, sem caminhos.'); return url.origin; }
const base64url = bytes => btoa(String.fromCharCode(...bytes)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
async function login() {
  if (!config.cognitoDomain || !config.clientId) { openChat(); addMessage('O login ainda não foi configurado. Preencha cognitoDomain e clientId em config.js.', 'system'); return; }
  try {
    const origin = cognitoOrigin(); const verifier = base64url(crypto.getRandomValues(new Uint8Array(48))); const state = base64url(crypto.getRandomValues(new Uint8Array(24)));
    const challenge = base64url(new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(verifier))));
    sessionStorage.setItem('entrelacos.oauth', JSON.stringify({ verifier, state, created: Date.now(), redirect: redirectUri() }));
    const url = new URL('/oauth2/authorize', origin); url.search = new URLSearchParams({ client_id: config.clientId, response_type: 'code', scope: 'openid email profile', redirect_uri: redirectUri(), state, code_challenge_method: 'S256', code_challenge: challenge }); location.assign(url);
  } catch { toast('Não foi possível iniciar o login. Confira config.js e use HTTPS ou localhost.'); }
}
async function callback() {
  const params = new URLSearchParams(location.search); if (!params.has('code') && !params.has('error')) return;
  openChat();
  try {
    const transaction = JSON.parse(sessionStorage.getItem('entrelacos.oauth') || 'null'); sessionStorage.removeItem('entrelacos.oauth');
    if (!transaction || params.get('state') !== transaction.state || Date.now() - transaction.created > 600000) throw new Error('Não foi possível validar o retorno do login. Entre novamente.');
    if (params.has('error')) throw new Error('O login foi cancelado ou recusado pelo Cognito.');
    const response = await fetch(new URL('/oauth2/token', cognitoOrigin()), { method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, body: new URLSearchParams({ grant_type: 'authorization_code', client_id: config.clientId, code: params.get('code'), redirect_uri: transaction.redirect, code_verifier: transaction.verifier }) });
    if (!response.ok) throw new Error('Não foi possível obter os tokens. Verifique o app client e a URL de retorno no Cognito.');
    const data = await response.json(); if (!data.access_token || !Number.isFinite(Number(data.expires_in)) || Number(data.expires_in) <= 0) throw new Error('Resposta de autenticação inválida.');
    token = data.access_token; expiration = Date.now() + Number(data.expires_in) * 1000;
    expiryTimer = setTimeout(() => { endSession(); addMessage('Sua sessão expirou. Entre novamente para continuar.', 'system'); }, Math.min(Number(data.expires_in) * 1000, 2147483647));
    $('login').textContent = 'Sair da conta ↗'; $('chat-hint').textContent = 'Sessão autenticada com Cognito.'; connectionStatus('Autenticado'); connectSocket(); document.dispatchEvent(new Event('entrelacos:session'));
  } catch (error) { addMessage(error.message, 'system'); connectionStatus('Falha na autenticação'); }
  finally { const clean = new URL(location.href); for (const key of ['code', 'state', 'error', 'error_description']) clean.searchParams.delete(key); history.replaceState(null, '', clean.pathname + clean.search + clean.hash); }
}
$('login').onclick = async () => { if (!token) return login(); endSession(); try { const url = new URL('/logout', cognitoOrigin()); url.search = new URLSearchParams({ client_id: config.clientId, logout_uri: config.logoutUri || redirectUri() }); location.assign(url); } catch { toast('Sessão local encerrada.'); } };
function connectSocket() {
  if (!token || Date.now() >= expiration) { connectionStatus('Entre para conversar'); addMessage('Entre com Cognito para abrir uma conexão autenticada.', 'system'); return; }
  if (socket && [WebSocket.OPEN, WebSocket.CONNECTING].includes(socket.readyState)) return;
  if (!config.websocketUrl) { addMessage('Preencha websocketUrl em config.js com o domínio da sua API.', 'system'); connectionStatus('API não configurada'); return; }
  try {
    const url = new URL(config.websocketUrl); if (url.protocol !== 'wss:' || url.username || url.password || url.hash) throw new Error('Use uma URL WebSocket segura (wss://).');
    url.searchParams.set(config.tokenQueryParam || 'token', token);
    const ws = new WebSocket(url); socket = ws; connectionStatus('Conectando…'); $('connect').disabled = true;
    ws.onopen = () => { if (socket !== ws) return; connectionStatus('WebSocket conectado'); $('chat-hint').textContent = 'Conexão autenticada aberta.'; $('connect').disabled = false; $('send').disabled = false; };
    ws.onmessage = event => {
      if (socket !== ws) return;
      try {
        const payload = JSON.parse(event.data); if (payload.requestId && pendingId && payload.requestId !== pendingId) return;
        const answer = typeof payload === 'string' ? payload : payload.answer ?? payload.message ?? payload.response ?? payload.error;
        if (typeof answer !== 'string' || !answer.trim()) { addMessage('A API retornou um formato não reconhecido. Consulte o contrato no README.', 'system'); } else { addMessage(answer, payload.error ? 'system' : 'assistant'); }
      } catch { addMessage(typeof event.data === 'string' ? event.data : 'A API retornou dados não textuais.'); }
      finishPending();
    };
    ws.onerror = () => { if (socket !== ws) return; connectionStatus('Falha na conexão'); $('chat-hint').textContent = 'Confira DNS, certificado e authorizer de $connect.'; };
    ws.onclose = () => { if (socket !== ws) return; socket = null; const waiting = pendingId; finishPending(); $('connect').disabled = false; connectionStatus('WebSocket desconectado'); if (waiting) addMessage('A conexão foi encerrada antes da resposta. Reconecte e tente novamente.', 'system'); };
  } catch (error) { connectionStatus('Falha na conexão'); addMessage(error.message, 'system'); $('connect').disabled = false; }
}
$('connect').onclick = () => token ? connectSocket() : login();
$('chat-form').onsubmit = event => {
  event.preventDefault(); const message = $('question').value.trim(); if (!message || pendingId) return;
  if (!token || Date.now() >= expiration) { endSession(); addMessage('Sua sessão expirou. Entre novamente.', 'system'); return; }
  if (!socket || socket.readyState !== WebSocket.OPEN) { addMessage('Conecte o chat antes de enviar.', 'system'); return; }
  const requestId = crypto.randomUUID();
  try { socket.send(JSON.stringify({ message, requestId })); pendingId = requestId; addMessage(message, 'user'); $('question').value = ''; $('send').disabled = true; pendingTimer = setTimeout(() => { finishPending(); addMessage('A resposta demorou mais que o esperado. Verifique a execução da Lambda antes de reenviar.', 'system'); }, 45000); } catch { finishPending(); addMessage('Não foi possível enviar a mensagem. Reconecte e tente novamente.', 'system'); }
};
window.addEventListener('pagehide', closeSocket);
renderEvents();
if (config.cognitoDomain && config.clientId) { connectionStatus('Entre para conversar'); $('chat-hint').textContent = 'Faça login para conectar.'; }
callback();


// Inscricoes demonstrativas persistidas por usuario no DynamoDB.
// Este catalogo e ilustrativo e nao efetiva inscricao oficial na UFERSA.
function registrationsEndpoint() {
  const base = config.profileApiUrl;
  if (!base) throw new Error('API de inscrições indisponível.');
  const url = new URL('/registrations', base);
  if (url.protocol !== 'https:') throw new Error('A API exige HTTPS.');
  return url;
}
async function registrationsRequest(method, body = null) {
  if (!token || Date.now() >= expiration) throw new Error('Entre com o Cognito para fazer inscrições.');
  const response = await fetch(registrationsEndpoint(), {
    method,
    headers: {
      Authorization: 'Bearer ' + token,
      ...(body ? {'Content-Type': 'application/json'} : {}),
    },
    ...(body ? {body: JSON.stringify(body)} : {}),
    signal: AbortSignal.timeout(15000),
  });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(data.message || `Falha na API de inscrições (HTTP ${response.status}).`);
  return data;
}
async function loadRegistrations() {
  registrations.clear();
  renderEvents();
  if (!token || Date.now() >= expiration) return;
  try {
    const data = await registrationsRequest('GET');
    if (!Array.isArray(data.eventIds)) throw new Error('Resposta inesperada da API de inscrições.');
    // Pode ter ocorrido logout enquanto a chamada estava em andamento.
    if (!token || Date.now() >= expiration) return;
    for (const id of data.eventIds) if (Number.isInteger(id)) registrations.add(id);
    renderEvents();
  } catch (error) {
    toast('Não foi possível carregar suas inscrições: ' + error.message);
  }
}
async function setRegistration(eventId, registered) {
  if (!token || Date.now() >= expiration) {
    toast('Entre com o Cognito antes de se inscrever.');
    login();
    return;
  }
  const button = $('register');
  if (button) button.disabled = true;
  try {
    await registrationsRequest('PUT', {eventId, registered});
    if (registered) registrations.add(eventId);
    else registrations.delete(eventId);
    $('details').close();
    renderEvents();
    toast(registered ? 'Inscrição demonstrativa salva na sua conta.' : 'Inscrição cancelada.');
  } catch (error) {
    toast('Não foi possível alterar a inscrição: ' + error.message);
  } finally {
    if (button) button.disabled = false;
  }
}
document.addEventListener('entrelacos:session', loadRegistrations);
