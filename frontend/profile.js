'use strict';
(() => {
  const fields = ['displayName', 'email', 'course', 'campus', 'bio'];
  let profile = null, selectedPhoto = null, previewUrl = null, loading = false;
  const nav = document.createElement('button');
  nav.className = 'nav'; nav.id = 'profile-nav'; nav.textContent = '◎  Meu perfil';
  document.querySelector('nav[aria-label="Menu principal"]').append(nav);
  const section = document.createElement('section');
  section.id = 'profile-view'; section.hidden = true;
  section.innerHTML = `<div class="profile-heading"><div class="eyebrow">SUA CONTA · SUA COMUNIDADE</div><h1>Um pouco mais<br>sobre <em>você.</em></h1><p>Atualize seus dados e escolha a foto que combina com seu momento.</p></div>
    <div id="profile-signin" class="profile-signin"><p>Entre na sua conta para consultar e editar seu perfil.</p><button type="button" class="primary" id="profile-login">Entrar com Cognito ↗</button></div>
    <form id="profile-form" hidden><fieldset id="profile-fields"><div class="profile-layout"><aside class="profile-card"><div class="profile-avatar"><span id="profile-initials">◎</span><img id="profile-image" alt="Foto do perfil" hidden></div><h2 id="profile-card-name">Seu perfil</h2><p id="profile-card-course">Comunidade UFERSA</p><label class="profile-file-label" for="profile-photo">Escolher nova foto ↗</label><input id="profile-photo" type="file" accept="image/jpeg,image/png,image/webp"><small>JPEG, PNG ou WebP · até 2 MB</small><p class="profile-photo-note" id="profile-photo-note">Sua nova foto será salva junto com os dados.</p></aside>
    <div class="profile-data"><div class="section-heading"><h2>Dados do perfil</h2><span class="tag">Sua conta</span></div><div class="profile-inputs"><label>Nome completo<input id="profile-displayName" name="displayName" maxlength="120" required autocomplete="name"></label><label>E-mail de contato<input id="profile-email" name="email" type="email" maxlength="254" autocomplete="email"></label><label>Curso<input id="profile-course" name="course" maxlength="120" placeholder="Seu curso na UFERSA"></label><label>Campus<select id="profile-campus" name="campus"><option value="">Selecione seu campus</option><option>Mossoró</option><option>Angicos</option><option>Caraúbas</option><option>Pau dos Ferros</option></select></label><label class="profile-wide">Sobre você<textarea id="profile-bio" name="bio" maxlength="500" rows="3" placeholder="Interesses, projetos e o que conecta você à comunidade."></textarea></label></div><div class="profile-form-footer"><small id="profile-updated">Seus dados ficam vinculados à sua conta.</small><button class="primary" id="profile-save" type="submit">Salvar alterações ↗</button></div></div></div></fieldset></form><div class="profile-status" id="profile-status" role="status" aria-live="polite"></div><button type="button" id="profile-reload" class="detail-button" hidden>Recarregar perfil</button>`;
  document.querySelector('main').append(section);
  const el = id => document.getElementById(id);
  const signedIn = () => Boolean(token && Date.now() < expiration);
  function status(message, error = false) { el('profile-status').textContent = message; el('profile-status').classList.toggle('error', error); }
  function image(url) { el('profile-image').hidden = !url; el('profile-initials').hidden = Boolean(url); if (url) el('profile-image').src = url; else el('profile-image').removeAttribute('src'); }
  function disposePreview() { if (previewUrl) URL.revokeObjectURL(previewUrl); previewUrl = null; }
  function paint(data) {
    for (const field of fields) el('profile-' + field).value = data[field] || '';
    el('profile-card-name').textContent = data.displayName || 'Seu perfil';
    el('profile-card-course').textContent = [data.course, data.campus].filter(Boolean).join(' · ') || 'Comunidade UFERSA';
    el('profile-initials').textContent = (data.displayName || 'Seu Perfil').split(/\s+/).filter(Boolean).slice(0, 2).map(p => p[0]).join('').toUpperCase();
    image(data.photoUrl);
    el('profile-updated').textContent = data.updatedAt ? 'Atualizado em ' + new Date(data.updatedAt).toLocaleString('pt-BR') : 'Seus dados ficam vinculados à sua conta.';
    selectedPhoto = null; el('profile-photo').value = ''; disposePreview();
  }
  async function api(method, body) {
    if (!signedIn()) throw new Error('Sua sessão expirou. Entre novamente.');
    if (!config.profileApiUrl) throw new Error('O serviço de perfil ainda está sendo configurado.');
    const endpoint = new URL('/profile', config.profileApiUrl);
    if (endpoint.protocol !== 'https:') throw new Error('O serviço de perfil precisa usar HTTPS.');
    const response = await fetch(endpoint, {method, headers: {Authorization: 'Bearer ' + token, ...(body ? {'Content-Type': 'application/json'} : {})}, ...(body ? {body: JSON.stringify(body)} : {}), signal: AbortSignal.timeout(25000)});
    const data = await response.json();
    if (!response.ok) { if (response.status === 401) endSession(); throw new Error(data.message || 'Não foi possível acessar seu perfil.'); }
    return data;
  }
  async function load() {
    el('profile-signin').hidden = signedIn(); el('profile-form').hidden = !signedIn();
    if (!signedIn() || loading) return;
    loading = true; el('profile-fields').disabled = true; el('profile-reload').hidden = true; status('Carregando seu perfil…');
    try {
      profile = await api('GET');
      if (!profile.version) {
        try {
          const response = await fetch(new URL('/oauth2/userInfo', cognitoOrigin()), {headers: {Authorization: 'Bearer ' + token}, signal: AbortSignal.timeout(10000)});
          if (response.ok) { const user = await response.json(); profile.displayName = user.name || ''; profile.email = user.email || ''; if (typeof user.picture === 'string' && user.picture.startsWith('https://')) profile.photoUrl = user.picture; }
        } catch { /* Dados cadastrais podem ser preenchidos manualmente. */ }
      }
      if (!signedIn()) return;
      paint(profile); el('profile-fields').disabled = false; status(profile.version ? 'Perfil carregado.' : 'Complete seus dados e escolha sua nova foto.');
    } catch (error) { status(error.message, true); el('profile-reload').hidden = false; }
    finally { loading = false; }
  }
  function open() {
    for (const child of document.querySelector('main').children) child.hidden = child !== section;
    document.querySelectorAll('.nav').forEach(button => button.classList.toggle('active', button === nav));
    section.hidden = false; history.replaceState(null, '', location.pathname + location.search + '#perfil');
    document.querySelector('.breadcrumb strong').textContent = 'Meu perfil';
    el('chat').hidden = true; el('chat-launch').hidden = false;
    window.scrollTo({top: 0, behavior: 'smooth'}); load();
  }
  nav.onclick = open;
  document.querySelectorAll('[data-view]').forEach(button => button.addEventListener('click', () => {
    for (const child of document.querySelector('main').children) child.hidden = child === section;
    nav.classList.remove('active'); document.querySelector('.breadcrumb strong').textContent = 'Eventos universitários';
    history.replaceState(null, '', location.pathname + location.search + '#explorar');
  }));
  el('profile-login').onclick = () => { sessionStorage.setItem('entrelacos.returnView', 'profile'); login(); };
  el('profile-reload').onclick = load;
  el('profile-photo').onchange = async () => {
    const file = el('profile-photo').files[0]; selectedPhoto = null;
    if (!file) { disposePreview(); image(profile?.photoUrl); return; }
    if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type) || file.size > 2 * 1024 * 1024) { el('profile-photo').value = ''; status('Escolha uma foto JPEG, PNG ou WebP de até 2 MB.', true); return; }
    try { const bitmap = await createImageBitmap(file); bitmap.close(); }
    catch { el('profile-photo').value = ''; status('Não foi possível abrir essa imagem. Escolha outra foto.', true); return; }
    selectedPhoto = file; disposePreview(); previewUrl = URL.createObjectURL(file); image(previewUrl);
    status('Nova foto selecionada. Clique em Salvar alterações para atualizar seu perfil.');
  };
  el('profile-form').onsubmit = async event => {
    event.preventDefault(); if (!profile || loading) return;
    loading = true; el('profile-fields').disabled = true; status('Salvando seu perfil…');
    try {
      const body = Object.fromEntries(fields.map(field => [field, el('profile-' + field).value.trim()])); body.version = profile.version || 0;
      if (selectedPhoto) {
        const file = selectedPhoto;
        const dataUrl = await new Promise((resolve, reject) => { const reader = new FileReader(); reader.onload = () => resolve(reader.result); reader.onerror = reject; reader.readAsDataURL(file); });
        body.photo = {contentType: file.type, base64: dataUrl.split(',')[1]};
      }
      profile = await api('PUT', body); paint(profile); status('Perfil atualizado! Seus dados e sua foto foram salvos.'); toast('Perfil salvo com sucesso.');
    } catch (error) { status(error.message || 'Não foi possível salvar o perfil.', true); el('profile-reload').hidden = false; }
    finally { loading = false; el('profile-fields').disabled = !signedIn(); }
  };
  document.addEventListener('entrelacos:session', () => {
    if (!signedIn()) { profile = null; selectedPhoto = null; disposePreview(); el('profile-form').reset(); image(null); el('profile-form').hidden = true; el('profile-signin').hidden = false; status('Entre para acessar seu perfil.'); }
    else if (!section.hidden || sessionStorage.getItem('entrelacos.returnView') === 'profile') { sessionStorage.removeItem('entrelacos.returnView'); open(); }
  });
  if (location.hash === '#perfil' || sessionStorage.getItem('entrelacos.returnView') === 'profile') open();
})();
