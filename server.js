// Run: node server.js
const http = require('http');
const fs = require('fs');
const path = require('path');

const PORT = process.env.PORT || 8765;
const DB = path.join(__dirname, 'db.json');
const HERO = 'https://images.unsplash.com/photo-1634007626524-f47fa37810a7?w=1920&q=75';

// Shudu ei file gulo browser e jabe
const files = {
  '/': 'index.html', '/index.html': 'index.html', '/app.js': 'app.js',
  '/property': 'property.html', '/property.js': 'property.js'
};

const read = () => JSON.parse(fs.readFileSync(DB, 'utf8'));
const write = db => fs.writeFileSync(DB, JSON.stringify(db, null, 2) + '\n');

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

const server = http.createServer(async (req, res) => {
  const url = req.url.split('?')[0];
  try {
    if (url === '/api/data' && req.method === 'GET') {
      const db = read();
      return send(res, 200, {
        agents: db.agents,
        properties: db.properties,
        settings: db.settings || {},
        categories: db.categories || ['residential', 'commercial'],
        slides: [HERO, ...db.properties.slice(0, 2).map(p => p.image.replace(/([?&])w=\d+/, '$1w=1920'))]
      });
    }
    if (url === '/api/messages' && req.method === 'POST') {
      const input = await body(req);
      const [name, email, message] = ['name', 'email', 'message'].map(k => String(input[k] ?? '').trim().slice(0, 2000));
      if (!name || !email || !message) return send(res, 400, { error: 'All fields are required' });
      const db = read();
      const id = Math.max(0, ...db.messages.map(m => m.id)) + 1;
      db.messages.push({ id, name, email, message, date: new Date().toISOString() });
      write(db);
      return send(res, 201, { ok: true });
    }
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

server.listen(PORT, '127.0.0.1', () => console.log(`Site: http://localhost:${PORT}`));
