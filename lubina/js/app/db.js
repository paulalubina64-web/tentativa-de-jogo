/* Lúbina Planner · persistência.
 * Modo local (arquivo aberto no navegador): IndexedDB; reserva em localStorage se o IndexedDB falhar.
 * Modo artefato (dentro do Claude): os dados ficam na SUA conta, na área privada do banco do artefato
 * (data/users/<seu id>/). Como cada documento tem limite de 256 KiB, o estado é dividido em pedaços endereçados
 * pelo conteúdo; um "manifesto" lista os pedaços, e um salvamento interrompido nunca corrompe o anterior.
 * Os dados da Athena anterior (mesmo artefato, nome "athena") são preservados intactos e só lidos para backup.
 */
var L = window.L || {};
L.db = (function () {
  'use strict';
  let idb = null;
  let ns = 'lubina';
  let fallback = false;
  let saveTimer = null;
  let pending = null;
  const listeners = [];
  let R = null;
  let mode = 'local';

  /* ---------- IndexedDB ---------- */
  function openIdb(name) {
    return new Promise((resolve) => {
      let req;
      try {
        if (!window.indexedDB) throw new Error('sem IndexedDB');
        req = indexedDB.open(name, 1);
      } catch (e) {
        return resolve(null);
      }
      req.onupgradeneeded = () => {
        const d = req.result;
        if (!d.objectStoreNames.contains('state')) d.createObjectStore('state');
        if (!d.objectStoreNames.contains('files')) d.createObjectStore('files');
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => resolve(null);
      req.onblocked = () => resolve(null);
    });
  }
  function tx(d, txMode, fn) {
    return new Promise((resolve, reject) => {
      const t = d.transaction('state', txMode);
      const r = fn(t.objectStore('state'));
      t.oncomplete = () => resolve(r && 'result' in r ? r.result : undefined);
      t.onerror = () => reject(t.error);
      t.onabort = () => reject(t.error);
    });
  }
  const lsKey = () => ns + ':state';
  async function localLoad() {
    if (fallback || !idb) {
      const raw = L.host.local.get(lsKey());
      return raw ? JSON.parse(raw) : null;
    }
    return (await tx(idb, 'readonly', (s) => s.get('main'))) || null;
  }
  async function localWrite(json) {
    if (fallback || !idb) return L.host.local.set(lsKey(), JSON.stringify(json));
    await tx(idb, 'readwrite', (s) => s.put(json, 'main'));
  }

  /* ---------- banco do artefato (pedaços + manifesto) ---------- */
  const CH = 40000;
  const safeId = (s) => String(s).replace(/[^A-Za-z0-9_\-.~:@+]/g, '_');
  function hash(str) {
    let h1 = 2166136261;
    let h2 = 5381;
    for (let i = 0; i < str.length; i++) {
      const c = str.charCodeAt(i);
      h1 = Math.imul(h1 ^ c, 16777619);
      h2 = (Math.imul(h2, 33) + c) | 0;
    }
    return (h1 >>> 0).toString(36) + '-' + (h2 >>> 0).toString(36) + '-' + str.length.toString(36);
  }
  const wait = (ms) => new Promise((r) => setTimeout(r, ms));
  async function retry(fn) {
    try {
      return await fn();
    } catch (e) {
      if (e && (e.code === 'unavailable' || e.code === 'resource_exhausted')) {
        await wait(400 + Math.random() * 800);
        return fn();
      }
      throw e;
    }
  }
  let queue = Promise.resolve();
  const enqueue = (fn) => (queue = queue.then(fn, fn));
  const known = {};
  const docOf = (id) => R.col.doc(id);
  async function manifest(name) {
    const m = await retry(() => docOf(safeId(name) + '.m').get());
    return m.exists ? m.data() : null;
  }
  function rPut(name, value) {
    return enqueue(async () => {
      const str = JSON.stringify(value === undefined ? null : value);
      const ids = [];
      const chunks = [];
      for (let i = 0; i < str.length || i === 0; i += CH) {
        const part = str.slice(i, i + CH);
        chunks.push(part);
        ids.push(safeId(name) + '.c.' + hash(part));
        if (!str.length) break;
      }
      const prev = known[name] !== undefined ? known[name] : await manifest(name);
      const had = new Set(prev ? prev.ids : []);
      for (let i = 0; i < ids.length; i++) if (!had.has(ids[i])) await retry(() => docOf(ids[i]).set({ s: chunks[i] }));
      const m = { ids, length: str.length, savedAt: new Date().toISOString() };
      await retry(() => docOf(safeId(name) + '.m').set(m));
      known[name] = m;
      const keep = new Set(ids);
      for (const old of had) if (!keep.has(old)) await docOf(old).delete().catch(() => {});
    });
  }
  async function rGet(name) {
    const m = await manifest(name);
    if (!m) {
      known[name] = null;
      return undefined;
    }
    const docs = await Promise.all(m.ids.map((id) => retry(() => docOf(id).get())));
    let str = '';
    docs.forEach((d) => {
      if (!d.exists) throw new Error('parte dos dados salvos não foi encontrada');
      str += d.data().s;
    });
    if (str.length !== m.length) throw new Error('dados salvos incompletos');
    known[name] = m;
    return JSON.parse(str);
  }
  function rDel(name) {
    return enqueue(async () => {
      const m = known[name] !== undefined ? known[name] : await manifest(name);
      if (m) for (const id of m.ids) await docOf(id).delete().catch(() => {});
      await docOf(safeId(name) + '.m').delete().catch(() => {});
      known[name] = null;
    });
  }
  async function connectRemote() {
    if (R) return true;
    if (!L.host.inArtifact) return false;
    const [store, user] = await Promise.all([L.host.use('db'), L.host.use('user')]);
    if (!store || !user) return false;
    let id = null;
    try {
      id = await user.id();
    } catch (e) {
      id = null;
    }
    if (!id) return false;
    R = { store, col: store.collection('data/users/' + id) };
    return true;
  }

  /* ---------- API ---------- */
  let lastRemoteError = null;
  async function open(namespace) {
    ns = namespace || 'lubina';
    Object.keys(known).forEach((k) => delete known[k]);
    const remote = await connectRemote().catch(() => false);
    mode = remote ? 'remote' : 'local';
    idb = await openIdb(ns);
    fallback = !idb;
    return true;
  }
  const stateName = () => ns + '~state';
  async function loadState() {
    lastRemoteError = null;
    if (mode === 'remote') {
      try {
        const v = await Promise.race([rGet(stateName()), wait(15000).then(() => { throw new Error('tempo esgotado ao buscar seus dados'); })]);
        return v !== undefined ? v : null;
      } catch (e) {
        lastRemoteError = e;
        console.warn('Lúbina: conta inacessível', e);
        const local = await localLoad().catch(() => null);
        if (local) return Object.assign(local, { __fromLocalCopy: true });
        throw e;
      }
    }
    return localLoad();
  }
  async function writeState(state) {
    const json = JSON.parse(JSON.stringify(state));
    delete json.__fromLocalCopy;
    if (mode === 'remote') {
      localWrite(json).catch(() => {});
      return rPut(stateName(), json);
    }
    return localWrite(json);
  }
  function saveState(state, immediate) {
    if (api.blocked) return Promise.resolve();
    pending = state;
    clearTimeout(saveTimer);
    listeners.forEach((f) => f('pending'));
    const run = () => {
      const st = pending;
      pending = null;
      if (!st) return Promise.resolve();
      return writeState(st).then(() => listeners.forEach((f) => f(null))).catch((e) => listeners.forEach((f) => f(e)));
    };
    if (immediate) return run();
    saveTimer = setTimeout(run, mode === 'remote' ? 900 : 250);
    return Promise.resolve();
  }
  function flush() {
    clearTimeout(saveTimer);
    const st = pending;
    pending = null;
    if (!st) return mode === 'remote' ? queue : Promise.resolve();
    return writeState(st).then(() => (mode === 'remote' ? queue : null)).then(() => listeners.forEach((f) => f(null)), (e) => {
      listeners.forEach((f) => f(e));
      throw e;
    });
  }
  const onSave = (f) => listeners.push(f);
  async function wipe() {
    if (mode === 'remote') await rDel(stateName());
    if (fallback || !idb) return L.host.local.remove(lsKey());
    await tx(idb, 'readwrite', (s) => s.clear());
  }
  // Dados da Athena anterior (somente leitura, para backup). Nunca são alterados.
  async function readLegacy() {
    try {
      if (mode === 'remote') {
        const v = await rGet('athena~state');
        if (v) return v;
      }
      const d = await openIdb('athena');
      if (d) {
        const v = await tx(d, 'readonly', (s) => s.get('main')).catch(() => null);
        d.close();
        if (v) return v;
      }
      const raw = L.host.local.get('athena:state');
      return raw ? JSON.parse(raw) : null;
    } catch (e) {
      return null;
    }
  }
  const api = {
    blocked: false, open, loadState, saveState, flush, onSave, wipe, readLegacy,
    get namespace() { return ns; },
    get mode() { return mode; },
    get fallback() { return mode === 'local' && fallback; },
    get lastRemoteError() { return lastRemoteError; },
    _internals: { hash, CH }
  };
  return api;
})();
window.L = L;
