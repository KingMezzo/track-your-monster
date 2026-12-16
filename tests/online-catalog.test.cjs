const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const root = path.resolve(__dirname, '..');
const seed = JSON.parse(fs.readFileSync(path.join(root, 'backend/seed/catalog.json')));
function payload() {
  return {
    schemaVersion: 1, revision: 'v1',
    products: seed.products.map(p => ({...p, active: true, image: '/api/files/catalog_products/abc123/picture.webp'})),
    barcodes: seed.barcodes.map(b => ({barcode: b.barcode, catalogId: b.catalogId}))
  };
}
function setup(reply, storage = new Map(), failWrite = false) {
  const calls = [];
  const window = { MonsterConfig: {apiBase: 'https://private.test'}, dispatchEvent() {} };
  const ctx = vm.createContext({
    window, localStorage: {
      getItem: key => storage.get(key) || null,
      setItem(key, value) { if (failWrite) throw Error('quota'); storage.set(key, value); },
      removeItem: key => storage.delete(key)
    },
    CustomEvent: class { constructor(type, data) { this.type = type; this.detail = data.detail; } },
    AbortController, setTimeout, clearTimeout,
    fetch: async (url, options) => {
      calls.push({url, options});
      if (reply instanceof Error) throw reply;
      return {ok: true, json: async () => reply};
    }
  });
  for (const file of ['catalog.js', 'online-catalog.js', 'database.js']) {
    vm.runInContext(fs.readFileSync(path.join(root, file), 'utf8'), ctx, {filename: file});
  }
  return {window, db: window.MonsterDB, online: window.MonsterOnlineCatalog, storage, calls};
}
test('one startup request atomically updates names and barcodes without personal payloads', async () => {
  const data = payload();
  data.products[0].sub = 'Edited Original';
  data.barcodes.push({barcode: '1234567890123', catalogId: 'original'});
  const s = setup(data);
  s.storage.set('monsterTracker.v1', 'private data');
  await Promise.all([s.online.start(), s.online.start()]);
  assert.equal(s.calls.length, 1);
  assert.equal(s.calls[0].options.body, undefined);
  assert.equal(s.calls[0].options.credentials, 'omit');
  assert.equal(s.db.byId('original').sub, 'Edited Original');
  assert.equal(s.db.getLocal('1234567890123').id, 'original');
  assert.equal(s.storage.get('monsterTracker.v1'), 'private data');
});
test('cached catalog restores synchronously offline and preserves manual corrections', async () => {
  const s = setup(payload());
  await s.online.start();
  s.db.linkBarcode('5060337500401', 'original');
  const offline = setup(new Error('offline'), s.storage);
  assert.equal(offline.online.hasSnapshot, true);
  assert.equal(offline.db.getLocal('5060337500401').id, 'original');
  await offline.online.start();
  assert.equal(offline.db.CATALOG.length, 32);
  assert.match(offline.online.status, /gespeicherter Stand/);
});
test('invalid partial snapshots never overwrite the last good cache', async () => {
  const s = setup(payload());
  await s.online.start();
  const before = s.storage.get('monsterTracker.catalog.v1');
  const broken = payload();
  broken.products[2].image = 'https://untrusted.test/image.webp';
  const next = setup(broken, s.storage);
  await next.online.start();
  assert.equal(s.storage.get('monsterTracker.catalog.v1'), before);
  assert.equal(next.db.CATALOG.length, 32);
});
test('storage failure keeps the bundled catalog untouched', async () => {
  const data = payload();
  data.products[0].sub = 'New name';
  const s = setup(data, new Map(), true);
  await s.online.start();
  assert.equal(s.online.hasSnapshot, false);
  assert.equal(s.db.byId('original').sub, 'Original');
});
test('inactive products remain available for local history but disappear from the catalog', async () => {
  const data = payload();
  data.products[0].active = false;
  const s = setup(data);
  await s.online.start();
  assert.equal(s.db.CATALOG.length, 31);
  assert.equal(s.db.byId('original').id, 'original');
});
test('duplicate IDs and conflicting barcode spellings reject the whole snapshot', async () => {
  for (const kind of ['id', 'barcode']) {
    const data = payload();
    if (kind === 'id') data.products[1].id = data.products[0].id;
    else data.barcodes.push({...data.barcodes[0], barcode: data.barcodes[0].barcode.padStart(14, '0')});
    const s = setup(data);
    await s.online.start();
    assert.equal(s.online.hasSnapshot, false);
  }
});

test('rarity is refreshed from the database and unknown values reject the snapshot', async () => {
  const data = payload();
  data.products[0].rarity = 'legendary';
  const valid = setup(data);
  await valid.online.start();
  assert.equal(valid.db.byId(data.products[0].id).rarity, 'legendary');
  data.products[0].rarity = 'untrusted-class';
  const invalid = setup(data);
  await invalid.online.start();
  assert.equal(invalid.online.hasSnapshot, false);
});
