const $ = id => document.getElementById(id);
const esc = s => String(s).replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);
const money = p => '$' + p.price.toLocaleString('en-US') + (p.type === 'rent' ? '/mo' : '');
const form = $('form');
let setup = false;
let properties = [], messages = [], agents = {}, settings = {}, categories = [], slides = [];
let page = 'dashboard';
let images = []; // open form er chobi gulo

function renderThumbs() {
  $('thumbs').innerHTML = images.map((url, i) => `
    <div class="w-28">
      <img src="${esc(url)}" alt="Image ${i + 1}" class="w-28 h-20 object-cover rounded-md border border-slate-200">
      <div class="flex justify-between text-xs mt-1">
        ${i ? `<button type="button" data-cover="${i}" class="text-teal-700">Set cover</button>` : '<span class="text-slate-500">Cover</span>'}
        <button type="button" data-remove="${i}" class="text-red-600">Remove</button>
      </div>
    </div>`).join('');
}

$('thumbs').addEventListener('click', e => {
  const { cover, remove } = e.target.dataset;
  if (cover) images.unshift(...images.splice(Number(cover), 1));
  if (remove) images.splice(Number(remove), 1);
  if (cover || remove) renderThumbs();
});

$('files').addEventListener('change', async e => {
  const target = images;
  $('saveBtn').disabled = true;
  $('formError').textContent = '';
  for (const file of e.target.files) {
    if (target.length >= 10) { $('formError').textContent = 'Maximum 10 images'; break; }
    try {
      const res = await fetch('/api/upload', { method: 'POST', headers: { 'Content-Type': file.type }, body: file });
      const result = await res.json();
      if (res.status === 401) showLogin();
      if (!res.ok) throw new Error(result.error);
      target.push(result.url);
      renderThumbs();
    } catch (error) {
      $('formError').textContent = `${file.name}: ${error.message}`;
    }
  }
  e.target.value = '';
  $('saveBtn').disabled = false;
});

$('videoFile').addEventListener('change', async e => {
  const file = e.target.files[0];
  if (!file) return;
  const field = form.elements.video;
  $('saveBtn').disabled = true;
  $('formError').textContent = '';
  $('videoNote').textContent = 'Uploading video...';
  try {
    if (file.size > 50 * 1024 * 1024) throw new Error('Video must be 50 MB or smaller');
    const res = await fetch('/api/upload', { method: 'POST', headers: { 'Content-Type': file.type }, body: file });
    const result = await res.json();
    if (res.status === 401) showLogin();
    if (!res.ok) throw new Error(result.error);
    if (!/\.(mp4|webm)$/.test(result.url)) throw new Error('Choose an MP4 or WEBM video');
    field.value = result.url;
    $('videoNote').textContent = 'Video uploaded. Press Save.';
  } catch (error) {
    $('videoNote').textContent = '';
    $('formError').textContent = `${file.name}: ${error.message}`;
  }
  e.target.value = '';
  $('saveBtn').disabled = false;
});
$('removeVideo').addEventListener('click', () => {
  form.elements.video.value = '';
  $('videoNote').textContent = 'Video removed. Press Save.';
});

$('addUrl').addEventListener('click', () => {
  const url = $('imageUrl').value.trim();
  if (!/^https?:\/\//.test(url) || images.length >= 10) {
    $('formError').textContent = images.length >= 10 ? 'Maximum 10 images' : 'Enter a link that starts with http';
    return;
  }
  images.push(url);
  $('imageUrl').value = '';
  $('formError').textContent = '';
  renderThumbs();
});

async function api(url, method = 'GET', data) {
  const res = await fetch(url, {
    method,
    headers: { 'Content-Type': 'application/json' },
    body: data && JSON.stringify(data)
  });
  const result = await res.json();
  if (res.status === 401 && url !== '/api/login') showLogin();
  if (!res.ok) throw new Error(result.error);
  return result;
}

function showLogin() {
  $('loginHint').textContent = setup ? 'First time: create your admin account' : 'Sign in to the admin panel';
  $('loginBtn').textContent = setup ? 'Create account' : 'Log in';
  $('confirmBox').hidden = !setup;
  $('confirm').required = setup;
  $('password').minLength = setup ? 8 : 0;
  $('password').value = $('confirm').value = '';
  $('modal').close();
  $('agentModal').close();
  $('app').hidden = true;
  $('loginView').hidden = false;
}

async function load() {
  messages = (await api('/api/messages')).reverse();
  ({ properties, agents, settings, categories, slides } = await api('/api/data'));
  const options = categories.map(c => `<option value="${esc(c)}">${esc(c)}</option>`).join('');
  const picked = $('filterCategory').value;
  $('filterCategory').innerHTML = '<option value="">All categories</option>' + options;
  $('filterCategory').value = categories.includes(picked) ? picked : '';
  form.elements.category.innerHTML = options;
  for (const key of ['heroTitle', 'heroText']) $('settingsForm').elements[key].value = settings[key] || '';
  $('loginView').hidden = true;
  $('app').hidden = false;
  form.elements.agent.innerHTML = Object.entries(agents)
    .map(([key, a]) => `<option value="${esc(key)}">${esc(a.name)}</option>`).join('');
  render();
}

function showPage(name) {
  page = name;
  $('status').textContent = '';
  $('pageTitle').textContent = name[0].toUpperCase() + name.slice(1);
  $('addBtn').hidden = ['messages', 'settings', 'categories', 'slider'].includes(name);
  $('addBtn').textContent = name === 'agents' ? '+ Add agent' : '+ Add property';
  document.querySelectorAll('[data-view]').forEach(el => el.hidden = el.dataset.view !== name);
  document.querySelectorAll('[data-page]').forEach(el =>
    el.dataset.page === name ? el.setAttribute('aria-current', 'page') : el.removeAttribute('aria-current'));
}

const messageHtml = (m, canDelete) => `
  <div class="flex justify-between gap-4">
    <div class="min-w-0">
      <p class="text-sm"><b>${esc(m.name)}</b> · <a href="mailto:${esc(m.email)}" class="text-teal-700">${esc(m.email)}</a></p>
      <p class="mt-1 text-sm break-words">${esc(m.message)}</p>
      <p class="text-xs text-slate-400 mt-1">${new Date(m.date).toLocaleString()} · ${m.status || 'new'}</p>
    </div>
    ${canDelete ? `<div class="flex items-start gap-3 shrink-0">
      <select data-status="${m.id}" aria-label="Message status" class="border border-slate-300 rounded-lg text-sm px-2 py-1">
        ${['new', 'contacted', 'closed'].map(s => `<option ${(m.status || 'new') === s ? 'selected' : ''}>${s}</option>`).join('')}
      </select>
      <button data-delete="messages/${m.id}" class="text-sm text-red-600">Delete</button>
    </div>` : ''}
  </div>`;

function render() {
  // Dashboard
  $('stats').innerHTML = [
    ['Total properties', properties.length],
    ['For sale', properties.filter(p => p.type === 'sale').length],
    ['For rent', properties.filter(p => p.type === 'rent').length],
    ['Sold / Rented', properties.filter(p => p.status === 'sold' || p.status === 'rented').length],
    ['Featured', properties.filter(p => p.featured).length],
    ['Agents', Object.keys(agents).length],
    ['Messages', messages.length],
    ['New messages', messages.filter(m => (m.status || 'new') === 'new').length]
  ].map(([label, value]) => `
    <div class="card p-5">
      <p class="text-sm text-slate-500">${label}</p>
      <p class="text-3xl font-semibold mt-2">${value}</p>
    </div>`).join('');
  $('recent').innerHTML = messages.slice(0, 3).map(m => `<div class="py-3">${messageHtml(m)}</div>`).join('')
    || '<p class="text-sm text-slate-500 py-3">No messages yet.</p>';

  // Messages
  $('messages').innerHTML = messages.map(m => `<div class="card p-4">${messageHtml(m, true)}</div>`).join('')
    || '<p class="card p-5 text-sm text-slate-500">No messages yet.</p>';

  $('agentList').innerHTML = Object.entries(agents).map(([key, a]) => `
    <div class="card p-5">
      <p class="font-semibold">${esc(a.name)}</p>
      <p class="text-sm text-slate-500">${esc(a.role)}</p>
      <p class="text-sm mt-2">${esc(a.phone)}<br>${esc(a.email)}</p>
      <p class="text-sm text-slate-500 mt-2">${properties.filter(p => p.agent === key).length} properties</p>
      <div class="mt-3 text-sm font-medium">
        <button data-agent="${esc(key)}" class="text-teal-700 mr-3">Edit</button>
        <button data-delete="agents/${esc(key)}" class="text-red-600">Delete</button>
      </div>
    </div>`).join('') || '<p class="text-sm text-slate-500">No agents yet.</p>';

  $('categoryList').innerHTML = categories.map(c => `
    <div class="flex items-center justify-between gap-3 px-4 py-3">
      <p><span class="font-medium capitalize">${esc(c)}</span>
        <span class="text-sm text-slate-500 ml-2">${properties.filter(p => p.category === c).length} properties</span></p>
      <button data-delete="categories/${encodeURIComponent(c)}" class="text-sm text-red-600">Delete</button>
    </div>`).join('');

  $('slideList').innerHTML = slides.map((url, i) => `
    <div class="card overflow-hidden">
      <img src="${esc(url)}" alt="Slide ${i + 1}" class="w-full h-32 object-cover">
      <div class="flex items-center justify-between p-3 text-sm font-medium">
        <span class="text-slate-500">Slide ${i + 1}</span>
        <span>
          ${i ? `<button data-up="${i}" class="text-teal-700 mr-3">Move left</button>` : ''}
          <button data-drop="${i}" class="text-red-600">Remove</button>
        </span>
      </div>
    </div>`).join('');

  renderRows();
}

function renderRows() {
  const word = $('filterText').value.trim().toLowerCase();
  const type = $('filterType').value;
  const category = $('filterCategory').value;
  const list = properties.filter(p =>
    (!category || p.category === category) && (!type || p.type === type) && `${p.title} ${p.location}`.toLowerCase().includes(word));

  $('rows').innerHTML = list.map(p => `
    <tr class="hover:bg-slate-50">
      <td class="px-4 py-3">
        <div class="flex items-center gap-3">
          <img src="${esc(p.image)}" alt="" class="w-16 h-12 rounded-md object-cover shrink-0">
          <div><p class="font-medium">${p.featured ? '★ ' : ''}${esc(p.title)}</p><p class="text-slate-500">${esc(p.location)}</p></div>
        </div>
      </td>
      <td class="px-4 py-3">
        <span class="rounded-full px-2.5 py-1 text-xs font-medium ${p.type === 'sale' ? 'bg-emerald-100 text-emerald-800' : 'bg-amber-100 text-amber-800'}">${p.type === 'sale' ? 'Sale' : 'Rent'}</span>
      </td>
      <td class="px-4 py-3 whitespace-nowrap">${money(p)}</td>
      <td class="px-4 py-3">${esc(agents[p.agent]?.name || '')}</td>
      <td class="px-4 py-3 capitalize">${esc(p.status || 'available')}</td>
      <td class="px-4 py-3 text-right whitespace-nowrap">
        <button data-edit="${p.id}" class="text-teal-700 font-medium mr-3">Edit</button>
        <button data-delete="properties/${p.id}" class="text-red-600 font-medium">Delete</button>
      </td>
    </tr>`).join('') || '<tr><td colspan="6" class="px-4 py-8 text-center text-slate-500">No property found.</td></tr>';
}

function openForm(property) {
  form.reset();
  form.elements.id.value = '';
  $('formError').textContent = '';
  $('videoNote').textContent = '';
  $('formTitle').textContent = property ? 'Edit property' : 'Add property';
  for (const [key, value] of Object.entries(property || {})) {
    if (form.elements[key]) form.elements[key].value = value;
  }
  form.elements.featured.checked = Boolean(property?.featured);
  images = property ? [...(property.images || [property.image])] : [];
  $('saveBtn').disabled = false;
  renderThumbs();
  $('modal').showModal();
}

function notify(text, isError) {
  $('status').textContent = text;
  $('status').className = 'text-sm mt-2 min-h-5 ' + (isError ? 'text-red-600' : 'text-emerald-700');
}

$('login').addEventListener('submit', async e => {
  e.preventDefault();
  $('loginError').textContent = '';
  if (setup && $('password').value !== $('confirm').value) {
    $('loginError').textContent = 'Passwords do not match';
    return;
  }
  try {
    await api(setup ? '/api/setup' : '/api/login', 'POST', { email: $('email').value, password: $('password').value });
    setup = false;
    $('password').value = $('confirm').value = '';
    await load();
  } catch (error) {
    $('loginError').textContent = error.message;
  }
});

$('logout').addEventListener('click', async () => {
  await api('/api/logout', 'POST');
  showLogin();
});

function openAgent(key) {
  const f = $('agentForm');
  f.reset();
  f.elements.key.value = key || '';
  $('agentError').textContent = '';
  $('agentTitle').textContent = key ? 'Edit agent' : 'Add agent';
  for (const [name, value] of Object.entries(agents[key] || {})) {
    if (f.elements[name]) f.elements[name].value = value;
  }
  $('agentModal').showModal();
}

$('addBtn').addEventListener('click', () => page === 'agents' ? openAgent() : openForm());
$('agentCancel').addEventListener('click', () => $('agentModal').close());

$('agentForm').addEventListener('submit', async e => {
  e.preventDefault();
  const data = Object.fromEntries(new FormData(e.target));
  try {
    await api(data.key ? `/api/agents/${data.key}` : '/api/agents', data.key ? 'PUT' : 'POST', data);
    $('agentModal').close();
    await load();
    notify('Agent saved.');
  } catch (error) {
    $('agentError').textContent = error.message;
  }
});

$('settingsForm').addEventListener('submit', async e => {
  e.preventDefault();
  try {
    await api('/api/settings', 'PUT', Object.fromEntries(new FormData(e.target)));
    await load();
    notify('Homepage text saved.');
  } catch (error) {
    notify(error.message, true);
  }
});

$('passwordForm').addEventListener('submit', async e => {
  e.preventDefault();
  const f = e.target;
  try {
    await api('/api/password', 'POST', Object.fromEntries(new FormData(f)));
    f.reset();
    notify('Password changed.');
  } catch (error) {
    notify(error.message, true);
  }
});

$('messages').addEventListener('change', async e => {
  if (!e.target.dataset.status) return;
  try {
    await api(`/api/messages/${e.target.dataset.status}`, 'PUT', { status: e.target.value });
    await load();
  } catch (error) {
    notify(error.message, true);
  }
});
$('cancel').addEventListener('click', () => $('modal').close());
$('filterText').addEventListener('input', renderRows);
$('filterType').addEventListener('change', renderRows);
$('filterCategory').addEventListener('change', renderRows);
$('categoryForm').addEventListener('submit', async e => {
  e.preventDefault();
  const f = e.target;
  try {
    await api('/api/categories', 'POST', Object.fromEntries(new FormData(f)));
    f.reset();
    await load();
    notify('Category added.');
  } catch (error) {
    notify(error.message, true);
  }
});

async function saveSlides(list) {
  try {
    await api('/api/slides', 'PUT', { slides: list });
    await load();
    notify('Slider saved.');
  } catch (error) {
    notify(error.message, true);
  }
}

$('slideList').addEventListener('click', e => {
  const { up, drop } = e.target.dataset;
  const list = [...slides];
  if (up) list.splice(up - 1, 0, ...list.splice(Number(up), 1));
  else if (drop) {
    if (list.length === 1) return notify('Keep at least one image.', true);
    if (!confirm('Remove this slide?')) return;
    list.splice(Number(drop), 1);
  } else return;
  saveSlides(list);
});

$('slideForm').addEventListener('submit', async e => {
  e.preventDefault();
  const f = e.target;
  if (slides.length >= 8) return notify('Maximum 8 images.', true);
  await saveSlides([...slides, f.elements.url.value.trim()]);
  f.reset();
});

$('slideFiles').addEventListener('change', async e => {
  const input = e.target;
  const added = [];
  let problem = '';
  input.disabled = true;
  notify('Uploading...');
  for (const file of input.files) {
    if (slides.length + added.length >= 8) { problem = 'Maximum 8 images.'; break; }
    try {
      const res = await fetch('/api/upload', { method: 'POST', headers: { 'Content-Type': file.type }, body: file });
      const result = await res.json();
      if (res.status === 401) showLogin();
      if (!res.ok) throw new Error(result.error);
      added.push(result.url);
    } catch (error) {
      problem = `${file.name}: ${error.message}`;
    }
  }
  if (added.length) await saveSlides([...slides, ...added]);
  if (problem) notify(problem, true);
  else if (!added.length) notify('');
  input.value = '';
  input.disabled = false;
});

form.addEventListener('submit', async e => {
  e.preventDefault();
  const data = { ...Object.fromEntries(new FormData(form)), images };
  if (!images.length) { $('formError').textContent = 'Add at least one image'; return; }
  try {
    await api(data.id ? `/api/properties/${data.id}` : '/api/properties', data.id ? 'PUT' : 'POST', data);
    $('modal').close();
    await load();
    notify('Property saved.');
  } catch (error) {
    $('formError').textContent = error.message;
  }
});

$('app').addEventListener('click', async e => {
  const { page: next, edit, agent, delete: target } = e.target.dataset;
  if (agent) openAgent(agent);
  if (next) showPage(next);
  if (edit) openForm(properties.find(p => p.id === Number(edit)));
  if (target && confirm('Delete this item? This cannot be undone.')) {
    try {
      await api(`/api/${target}`, 'DELETE');
      await load();
      notify('Deleted.');
    } catch (error) {
      notify(error.message, true);
    }
  }
});

showPage(page);
api('/api/me').then(me => {
  setup = me.setup;
  $('dbName').textContent = 'Database: ' + me.database;
  if (me.loggedIn) return load();
  showLogin();
});
