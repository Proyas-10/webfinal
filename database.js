// Database: age MySQL (mysql.json), connect na hole SQLite (data.sqlite)
const fs = require('fs');
const path = require('path');

const CONFIG = path.join(__dirname, 'mysql.json');
const SQLITE = path.join(__dirname, 'data.sqlite');
const SEED = path.join(__dirname, 'db.json'); // prothom bar ekhan theke data ashe

const SCHEMA = {
  admin: 'email VARCHAR(190) PRIMARY KEY, salt TEXT, hash TEXT',
  agents: 'id VARCHAR(64) PRIMARY KEY, position INT, name TEXT, role TEXT, phone TEXT, email TEXT',
  categories: 'position INT PRIMARY KEY, name TEXT',
  properties: 'id BIGINT PRIMARY KEY, title TEXT, type TEXT, category TEXT, location TEXT, price DOUBLE, beds DOUBLE, baths DOUBLE, area DOUBLE, agent TEXT, description TEXT, status TEXT, featured INT, video TEXT',
  property_images: 'property_id BIGINT, position INT, url TEXT, PRIMARY KEY (property_id, position)',
  messages: 'id BIGINT PRIMARY KEY, name TEXT, email TEXT, message TEXT, date TEXT, status TEXT',
  settings: 'name VARCHAR(40) PRIMARY KEY, content TEXT',
  slides: 'position INT PRIMARY KEY, url TEXT'
};

async function openMysql() {
  if (!fs.existsSync(CONFIG)) {
    fs.writeFileSync(CONFIG, JSON.stringify({ host: '127.0.0.1', port: 3306, user: 'root', password: '', database: 'meridian' }, null, 2));
  }
  const { database = 'meridian', ...server } = JSON.parse(fs.readFileSync(CONFIG, 'utf8'));
  if (!/^\w+$/.test(database)) throw new Error('mysql.json: database name e shudhu letter, number, _ cholbe');
  const mysql = require('mysql2/promise'); // npm install mysql2
  // MySQL 8 er login: public key chawa shudhu ei PC r MySQL er jonno allow (network e noy)
  if (['127.0.0.1', 'localhost', '::1'].includes(server.host)) server.allowPublicKeyRetrieval = true;

  const setup = await mysql.createConnection({ ...server, connectTimeout: 4000 });
  await setup.query(`CREATE DATABASE IF NOT EXISTS \`${database}\` CHARACTER SET utf8mb4`);
  await setup.end();
  const pool = mysql.createPool({ ...server, database, charset: 'utf8mb4', connectionLimit: 2 });

  return {
    name: 'MySQL',
    run: sql => pool.query(sql),
    all: async sql => (await pool.query(sql))[0],
    async transaction(work) {
      const connection = await pool.getConnection();
      try {
        await connection.beginTransaction();
        await work((sql, values) => connection.execute(sql, values));
        await connection.commit();
      } catch (error) {
        await connection.rollback();
        throw error;
      } finally {
        connection.release();
      }
    }
  };
}

function openSqlite() {
  const { DatabaseSync } = require('node:sqlite'); // Node 22.5+ e built-in
  const db = new DatabaseSync(SQLITE);
  return {
    name: 'SQLite',
    run: async sql => db.exec(sql),
    all: async sql => db.prepare(sql).all(),
    async transaction(work) {
      db.exec('BEGIN');
      try {
        await work(async (sql, values) => db.prepare(sql).run(...values));
        db.exec('COMMIT');
      } catch (error) {
        db.exec('ROLLBACK');
        throw error;
      }
    }
  };
}

async function createTables(store) {
  for (const [table, columns] of Object.entries(SCHEMA)) await store.run(`CREATE TABLE IF NOT EXISTS ${table} (${columns})`);
}

const isFilled = async store => (await store.all("SELECT name FROM settings WHERE name = 'initialized'")).length > 0;

// Table theke server er object banano
async function load(store) {
  const rows = (table, order) => store.all(`SELECT * FROM ${table} ORDER BY ${order}`);
  const db = { agents: {}, properties: [], messages: [] };

  const [admin] = await store.all('SELECT * FROM admin');
  if (admin) db.admin = { email: admin.email, salt: admin.salt, hash: admin.hash };
  for (const { id, position, ...agent } of await rows('agents', 'position')) db.agents[id] = { ...agent };

  const categories = (await rows('categories', 'position')).map(c => c.name);
  if (categories.length) db.categories = categories;

  const images = await rows('property_images', 'property_id, position');
  db.properties = (await rows('properties', 'id')).map(p => {
    const list = images.filter(i => Number(i.property_id) === Number(p.id)).map(i => i.url);
    return { ...p, id: Number(p.id), featured: Boolean(p.featured), images: list, image: list[0] };
  });
  db.messages = (await rows('messages', 'id')).map(({ status, ...m }) => ({ ...m, id: Number(m.id), ...(status && { status }) }));

  const settings = {};
  for (const s of await rows('settings', 'name')) if (s.name !== 'initialized') settings[s.name] = s.content;
  const slides = (await rows('slides', 'position')).map(s => s.url);
  if (slides.length) settings.slides = slides;
  db.settings = settings;
  return db;
}

// Sob table notun kore lekha (ekta transaction e, majhe bhul hole kichui bodlay na)
async function save(store, db) {
  await store.transaction(async run => {
    for (const table of Object.keys(SCHEMA)) await run(`DELETE FROM ${table}`, []);
    const insert = (table, row) => run(
      `INSERT INTO ${table} (${Object.keys(row).join(', ')}) VALUES (${Object.keys(row).map(() => '?').join(', ')})`,
      Object.values(row).map(v => typeof v === 'boolean' ? Number(v) : v ?? null));

    if (db.admin) await insert('admin', { email: db.admin.email, salt: db.admin.salt, hash: db.admin.hash });
    for (const [position, [id, a]] of Object.entries(db.agents).entries()) {
      await insert('agents', { id, position, name: a.name, role: a.role, phone: a.phone, email: a.email });
    }
    for (const [position, name] of (db.categories || []).entries()) await insert('categories', { position, name });
    for (const p of db.properties) {
      await insert('properties', {
        id: p.id, title: p.title, type: p.type, category: p.category, location: p.location, price: p.price,
        beds: p.beds, baths: p.baths, area: p.area, agent: p.agent, description: p.description,
        status: p.status || 'available', featured: Boolean(p.featured), video: p.video || ''
      });
      for (const [position, url] of (p.images || [p.image]).entries()) await insert('property_images', { property_id: p.id, position, url });
    }
    for (const m of db.messages) {
      await insert('messages', { id: m.id, name: m.name, email: m.email, message: m.message, date: m.date, status: m.status });
    }
    const { slides = [], ...text } = db.settings || {};
    for (const [name, content] of Object.entries(text)) await insert('settings', { name, content });
    await insert('settings', { name: 'initialized', content: '1' });
    for (const [position, url] of slides.entries()) await insert('slides', { position, url });
  });
}

let store, cache, queue = Promise.resolve();

async function init() {
  try {
    store = await openMysql();
    await createTables(store);
  } catch (error) {
    console.log(`MySQL connect holo na (${error.code || ''} ${error.message.split('\n')[0]}). SQLite use hocche.`);
    store = openSqlite();
    await createTables(store);
  }

  if (!await isFilled(store)) {
    let data;
    // MySQL prothom bar chalu hole, SQLite e joma data niye ashbe
    if (store.name === 'MySQL' && fs.existsSync(SQLITE)) {
      const old = openSqlite();
      await createTables(old);
      if (await isFilled(old)) data = await load(old);
    }
    await save(store, data || JSON.parse(fs.readFileSync(SEED, 'utf8')));
  }
  cache = await load(store);
  return store.name;
}

const read = () => structuredClone(cache);

function write(db) {
  cache = structuredClone(db);
  const data = cache;
  const job = queue.then(() => save(store, data));
  queue = job.catch(async () => { cache = await load(store); });
  return job;
}

module.exports = { init, read, write, name: () => store.name };
