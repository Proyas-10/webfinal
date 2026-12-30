// Data db.json file e thake
const fs = require('fs');
const path = require('path');

const FILE = path.join(__dirname, 'db.json');
let data;

async function init() {
  data = JSON.parse(fs.readFileSync(FILE, 'utf8'));
  return name();
}
const name = () => 'JSON';
const read = () => structuredClone(data);
async function write(next) {
  data = structuredClone(next);
  fs.writeFileSync(FILE, JSON.stringify(data, null, 2) + '\n');
}

module.exports = { init, name, read, write };
