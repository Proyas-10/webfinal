// Run: node server.js   (kono npm install lagbe na)
const http = require('http');
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const database = require('./database');
const { read, write } = database;

const PORT = process.env.PORT || 8765;

// Shudu ei file gulo browser e jabe (db.json ba server.js na)
const files = {
  '/': 'index.html', '/index.html': 'index.html', '/app.js': 'app.js',
  '/property': 'property.html', '/property.js': 'property.js',
  '/admin': 'admin.html', '/admin.html': 'admin.html', '/admin.js': 'admin.js'
};

const categoriesOf = db => db.categories || ['residential', 'commercial'];
// Homepage slider: admin set na kora porjonto ei default chobi
const HERO = 'https://images.unsplash.com/photo-1634007626524-f47fa37810a7?w=1920&q=75';
const slidesOf = db => db.settings?.slides ||
  [HERO, ...db.properties.slice(0, 2).map(p => p.image.replace(/([?&])w=\d+/, '$1w=1920'))];
const validImage = url => /^https?:\/\//.test(url);
// video: khali, YouTube link, ba .mp4/.webm link
const validVideo = url => !url || YOUTUBE_URL.test(url) || /^https?:\/\/\S+\.(mp4|webm)(\?\S*)?$/i.test(url);
const nextId = list => Math.max(0, ...list.map(x => x.id)) + 1;

function send(res, status, data) {
  res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8' });
  res.end(JSON.stringify(data));
}

function body(req) {
  return new Promise((resolve, reject) => {
    let text = '';
    req.on('data', chunk => {
      text += chunk;
      if (text.length > 100000) req.destroy();
    });
    req.on('end', () => {
      try { resolve(JSON.parse(text) || {}); } catch (e) { reject(e); }
    });
  });
}

// Form theke asha data check kora
function cleanProperty(input, db) {
  const str = key => String(input[key] ?? '').trim();
  const num = key => Math.max(Number(input[key]) || 0, 0);
  const p = {
    title: str('title'), type: str('type'), category: str('category'), location: str('location'),
    price: num('price'), beds: num('beds'), baths: num('baths'), area: num('area'),
    agent: str('agent'), description: str('description'),
    status: ['sold', 'rented'].includes(str('status')) ? str('status') : 'available',
    featured: Boolean(input.featured),
    images: Array.isArray(input.images) ? input.images.map(String) : [],
    video: str('video')
  };
  p.image = p.images[0]; // prothom chobi = cover
  const ok = p.title && p.location && p.price > 0 &&
    ['sale', 'rent'].includes(p.type) &&
    categoriesOf(db).includes(p.category) &&
    Object.hasOwn(db.agents, p.agent) &&
    p.images.length >= 1 && p.images.length <= 10 &&
    p.images.every(validImage) && validVideo(p.video);
  return ok ? p : null;
}

// Login: password hash hoye db.json e thake, session cookie 8 ghonta chole
const SESSION_MS = 8 * 60 * 60 * 1000;
const sessions = new Map();
let failed = 0, lockedUntil = 0;

const hash = (password, salt) => crypto.scryptSync(password, salt, 64).toString('hex');
const token = req => /(?:^|; )session=([a-f0-9]+)/.exec(req.headers.cookie || '')?.[1];
const loggedIn = req => sessions.get(token(req)) > Date.now();

function setCookie(res, value, maxAge) {
  res.setHeader('Set-Cookie', `session=${value}; HttpOnly; SameSite=Strict; Path=/; Max-Age=${maxAge}`);
}

function startSession(res) {
  const value = crypto.randomBytes(32).toString('hex');
  sessions.set(value, Date.now() + SESSION_MS);
  setCookie(res, value, SESSION_MS / 1000);
  send(res, 200, { ok: true });
}

async function auth(req, res, action) {
  if (action === 'me') return send(res, 200, { setup: !read().admin, loggedIn: loggedIn(req), database: database.name() });
  if (req.method !== 'POST' || req.headers['content-type'] !== 'application/json') {
    return send(res, 400, { error: 'Bad request' });
  }
  if (action === 'logout') {
    sessions.delete(token(req));
    setCookie(res, '', 0);
    return send(res, 200, { ok: true });
  }

  const input = await body(req);
  const email = String(input.email ?? '').trim().toLowerCase();
  const password = String(input.password ?? '');
  const db = read();

  // Prothom bar: admin account toiri (ekbar e hoy)
  if (action === 'setup') {
    if (db.admin) return send(res, 403, { error: 'Admin account already exists' });
    if (!/^\S+@\S+\.\S+$/.test(email) || password.length < 8) {
      return send(res, 400, { error: 'Enter a valid email and at least 8 characters' });
    }
    const salt = crypto.randomBytes(16).toString('hex');
    db.admin = { email, salt, hash: hash(password, salt) };
    await write(db);
    return startSession(res);
  }

  // Login: 5 bar bhul hole 1 minute bondho
  if (Date.now() < lockedUntil) return send(res, 429, { error: 'Too many attempts. Try again in a minute.' });
  const ok = db.admin && email === db.admin.email &&
    crypto.timingSafeEqual(Buffer.from(hash(password, db.admin.salt)), Buffer.from(db.admin.hash));
  if (!ok) {
    if (++failed >= 5) { failed = 0; lockedUntil = Date.now() + 60000; }
    return send(res, 401, { error: 'Wrong email or password' });
  }
  failed = 0;
  startSession(res);
}

async function api(req, res, url) {
  const [, , resource, id] = url.split('/');
  const method = req.method;
  const db = read();

  if (['me', 'setup', 'login', 'logout'].includes(resource)) return auth(req, res, resource);

  // Public
  if (resource === 'data' && method === 'GET') {
    return send(res, 200, { agents: db.agents, properties: db.properties, settings: db.settings || {}, categories: categoriesOf(db), slides: slidesOf(db) });
  }
  if (resource === 'messages' && method === 'POST') {
    const input = await body(req);
    const [name, email, message] = ['name', 'email', 'message'].map(k => String(input[k] ?? '').trim().slice(0, 2000));
    if (!name || !email || !message) return send(res, 400, { error: 'All fields are required' });
    const fresh = read();
    fresh.messages.push({ id: nextId(fresh.messages), name, email, message, date: new Date().toISOString() });
    await write(fresh);
    return send(res, 201, { ok: true });
  }

  // Admin
  if (!loggedIn(req)) return send(res, 401, { error: 'Please log in' });

  if (resource === 'messages' && method === 'GET') return send(res, 200, db.messages);

  // Message status
  if (resource === 'messages' && method === 'PUT') {
    const { status } = await body(req);
    const fresh = read();
    const message = fresh.messages.find(x => x.id === Number(id));
    if (!message || !['new', 'contacted', 'closed'].includes(status)) return send(res, 400, { error: 'Bad request' });
    message.status = status;
    await write(fresh);
    return send(res, 200, { ok: true });
  }

  // Agents
  if (resource === 'agents' && (method === 'POST' || method === 'PUT')) {
    const input = await body(req);
    const [name, role, phone, email] = ['name', 'role', 'phone', 'email'].map(k => String(input[k] ?? '').trim());
    if (!name || !phone || !email) return send(res, 400, { error: 'Name, phone and email are required' });
    const fresh = read();
    if (method === 'PUT' && !Object.hasOwn(fresh.agents, id)) return send(res, 404, { error: 'Not found' });
    fresh.agents[method === 'PUT' ? id : 'agent' + Date.now()] = { name, role, phone, email };
    await write(fresh);
    return send(res, 200, { ok: true });
  }
  if (resource === 'agents' && method === 'DELETE') {
    if (db.properties.some(p => p.agent === id)) {
      return send(res, 400, { error: 'This agent has properties. Assign them to another agent first.' });
    }
    delete db.agents[id];
    await write(db);
    return send(res, 200, { ok: true });
  }

  // Categories
  if (resource === 'categories' && method === 'POST') {
    const input = await body(req);
    const name = String(input.name ?? '').trim().replace(/\s+/g, ' ').toLowerCase().slice(0, 30);
    const fresh = read();
    const list = categoriesOf(fresh);
    if (!name) return send(res, 400, { error: 'Enter a category name' });
    if (list.includes(name)) return send(res, 400, { error: 'This category already exists' });
    fresh.categories = [...list, name];
    await write(fresh);
    return send(res, 201, { ok: true });
  }
  if (resource === 'categories' && method === 'DELETE') {
    const name = decodeURIComponent(id || '');
    if (db.properties.some(p => p.category === name)) {
      return send(res, 400, { error: 'This category has properties. Change their category first.' });
    }
    const left = categoriesOf(db).filter(c => c !== name);
    if (!left.length) return send(res, 400, { error: 'Keep at least one category' });
    db.categories = left;
    await write(db);
    return send(res, 200, { ok: true });
  }

  // Homepage text
  if (resource === 'settings' && method === 'PUT') {
    const input = await body(req);
    const fresh = read();
    fresh.settings = {
      ...fresh.settings,
      heroTitle: String(input.heroTitle ?? '').trim().slice(0, 200),
      heroText: String(input.heroText ?? '').trim().slice(0, 500)
    };
    await write(fresh);
    return send(res, 200, { ok: true });
  }

  // Homepage slider
  if (resource === 'slides' && method === 'PUT') {
    const input = await body(req);
    const slides = Array.isArray(input.slides) ? input.slides.map(String) : [];
    if (slides.length < 1 || slides.length > 8 || !slides.every(validImage)) {
      return send(res, 400, { error: 'Keep 1 to 8 valid images' });
    }
    const fresh = read();
    fresh.settings = { ...fresh.settings, slides };
    await write(fresh);
    return send(res, 200, { ok: true });
  }

  // Password change
  if (resource === 'password' && method === 'POST') {
    const input = await body(req);
    const current = String(input.current ?? ''), next = String(input.next ?? '');
    const fresh = read();
    const { salt, hash: saved } = fresh.admin;
    if (!crypto.timingSafeEqual(Buffer.from(hash(current, salt)), Buffer.from(saved))) {
      return send(res, 400, { error: 'Current password is wrong' });
    }
    if (next.length < 8) return send(res, 400, { error: 'New password needs at least 8 characters' });
    fresh.admin.salt = crypto.randomBytes(16).toString('hex');
    fresh.admin.hash = hash(next, fresh.admin.salt);
    await write(fresh);
    for (const key of sessions.keys()) if (key !== token(req)) sessions.delete(key);
    return send(res, 200, { ok: true });
  }

  if (resource === 'properties' && (method === 'POST' || method === 'PUT')) {
    const input = await body(req);
    const fresh = read();
    const property = cleanProperty(input, fresh);
    if (!property) return send(res, 400, { error: 'Please fill all required fields correctly' });
    if (method === 'POST') {
      fresh.properties.push({ id: nextId(fresh.properties), ...property });
    } else {
      const i = fresh.properties.findIndex(x => x.id === Number(id));
      if (i < 0) return send(res, 404, { error: 'Not found' });
      fresh.properties[i] = { id: Number(id), ...property };
    }
    await write(fresh);
    return send(res, 200, { ok: true });
  }

  if (method === 'DELETE' && (resource === 'properties' || resource === 'messages')) {
    db[resource] = db[resource].filter(x => x.id !== Number(id));
    await write(db);
    return send(res, 200, { ok: true });
  }

  send(res, 404, { error: 'Not found' });
}

const server = http.createServer(async (req, res) => {
  const url = req.url.split('?')[0];
  try {
    if (url.startsWith('/api/')) return await api(req, res, url);
    const file = Object.hasOwn(files, url) && files[url];
    if (!file) return send(res, 404, { error: 'Not found' });
    const type = file.endsWith('.js') ? 'text/javascript' : 'text/html';
    res.writeHead(200, { 'Content-Type': type + '; charset=utf-8' });
    res.end(fs.readFileSync(path.join(__dirname, file)));
  } catch (error) {
    console.error(error);
    send(res, 400, { error: 'Request failed' });
  }
});

database.init().then(name => server.listen(PORT, '127.0.0.1', () => {
  console.log(`Database: ${name}`);
  (() => console.log(`Site: http://localhost:${PORT}   Admin: http://localhost:${PORT}/admin`))();
})).catch(error => {
  console.error('Database chalu holo na:', error.message);
  process.exit(1);
});
