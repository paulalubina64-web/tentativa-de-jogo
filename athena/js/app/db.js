/* Athena · persistência.
 * Dois espaços separados: "athena" (seus dados) e "athena-demo" (demonstração com dados fictícios).
 *
 * Modo local (arquivo aberto no navegador): IndexedDB; reserva em localStorage se o IndexedDB falhar.
 * Modo artefato (dentro do Claude): os dados são salvos na SUA conta, na área privada do banco do artefato
 * (data/users/<seu id>/ — nem o dono do artefato lê a área de outra pessoa). Como cada documento tem limite
 * de 256 KiB, o estado é dividido em pedaços endereçados pelo conteúdo: um "manifesto" lista os pedaços, e um
 * salvamento interrompido nunca corrompe o anterior (o manifesto antigo continua apontando para pedaços íntegros).
 * Uma cópia local (IndexedDB, quando o navegador permite) serve de reserva se a nuvem estiver inacessível.
 */
var Athena = window.Athena || {};
Athena.db = (function () {
  'use strict';
  let db = null; // IndexedDB
  let ns = 'athena';
  let fallback = false;
  let saveTimer = null;
  let pending = null;
  const listeners = [];
  let R = null; // remoto: { store, col, assets }
  let mode = 'local';

  /* ======================= IndexedDB ======================= */
  function openIdb(name) {
    return new Promise((resolve) => {
      if (db) {
        try {
          db.close();
        } catch (e) { /* já fechado */ }
        db = null;
      }
      fallback = false;
      let req;
      try {
        if (!window.indexedDB) throw new Error('sem IndexedDB');
        req = indexedDB.open(name, 1);
      } catch (e) {
        fallback = true;
        return resolve(false);
      }
      req.onupgradeneeded = () => {
        const d = req.result;
        if (!d.objectStoreNames.contains('state')) d.createObjectStore('state');
        if (!d.objectStoreNames.contains('files')) d.createObjectStore('files');
      };
      req.onsuccess = () => {
        db = req.result;
        resolve(true);
      };
      req.onerror = () => {
        fallback = true;
        resolve(false);
      };
      req.onblocked = () => {
        fallback = true;
        resolve(false);
      };
    });
  }
  function tx(store, txMode, fn) {
    return new Promise((resolve, reject) => {
      const t = db.transaction(store, txMode);
      const s = t.objectStore(store);
      const r = fn(s);
      t.oncomplete = () => resolve(r && 'result' in r ? r.result : undefined);
      t.onerror = () => reject(t.error);
      t.onabort = () => reject(t.error);
    });
  }
  const lsKey = () => ns + ':state';
  async function localLoad() {
    if (fallback) {
      const raw = Athena.host.local.get(lsKey());
      return raw ? JSON.parse(raw) : null;
    }
    return (await tx('state', 'readonly', (s) => s.get('main'))) || null;
  }
  async function localWrite(json) {
    if (fallback) return Athena.host.local.set(lsKey(), JSON.stringify(json));
    await tx('state', 'readwrite', (s) => s.put(json, 'main'));
  }

  /* ======================= banco do artefato ======================= */
  const CH = 40000; // caracteres por pedaço (folga ampla para o limite de 256 KiB por documento)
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
  // Uma escrita por vez (regra da plataforma): todas as escritas remotas passam por esta fila.
  let queue = Promise.resolve();
  const enqueue = (fn) => (queue = queue.then(fn, fn));

  const known = {}; // nome → manifesto conhecido (evita reescrever pedaços iguais)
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
      for (let i = 0; i < ids.length; i++) {
        if (!had.has(ids[i])) await retry(() => docOf(ids[i]).set({ s: chunks[i] }));
      }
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
    if (!Athena.host.inArtifact) return false;
    const [store, user] = await Promise.all([Athena.host.use('db'), Athena.host.use('user')]);
    if (!store || !user) return false;
    let uid = null;
    try {
      uid = await user.id();
    } catch (e) {
      uid = null;
    }
    if (!uid) return false;
    R = { store, col: store.collection('data/users/' + uid), assets: await Athena.host.use('assets') };
    return true;
  }

  /* ======================= API pública ======================= */
  let lastRemoteError = null;
  async function open(namespace) {
    ns = namespace || 'athena';
    Object.keys(known).forEach((k) => delete known[k]);
    const remote = await connectRemote().catch(() => false);
    mode = remote ? 'remote' : 'local';
    await openIdb(ns);
    return true;
  }

  const stateName = () => ns + '~state';
  const filesName = () => ns + '~files';
  const fileName = (key) => ns + '~f~' + key;

  async function loadState() {
    lastRemoteError = null;
    if (mode === 'remote') {
      try {
        const v = await Promise.race([rGet(stateName()), wait(15000).then(() => { throw new Error('tempo esgotado ao buscar seus dados'); })]);
        if (v !== undefined) return v;
        return null; // nunca salvo na conta
      } catch (e) {
        lastRemoteError = e;
        console.warn('Athena: conta inacessível', e);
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
      localWrite(json).catch(() => {}); // cópia de reserva, quando o navegador permite
      return rPut(stateName(), json);
    }
    return localWrite(json);
  }

  // Salvamento com espera curta (agrupa cliques seguidos) + descarga ao sair da página.
  function saveState(state, immediate) {
    if (api.blocked) return Promise.resolve();
    pending = state;
    clearTimeout(saveTimer);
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
    return (st ? writeState(st) : Promise.resolve()).then(() => (mode === 'remote' ? queue : null));
  }
  function onSave(f) {
    listeners.push(f);
  }

  /* ---------- arquivos da biblioteca ---------- */
  async function fileIndex() {
    return (await rGet(filesName())) || {};
  }
  async function putFile(key, value) {
    if (mode === 'remote') {
      const idx = await fileIndex();
      if (value instanceof Blob) {
        if (!R.assets) throw new Error('Envio de arquivos indisponível nesta visualização do artefato (só o dono/editores podem enviar).');
        const up = await R.assets.upload(value);
        idx[key] = { asset: up.id, type: value.type || up.contentType || '', size: up.sizeBytes };
      } else {
        await rPut(fileName(key), value);
        idx[key] = { json: true };
      }
      return rPut(filesName(), idx);
    }
    if (fallback) throw new Error('Armazenamento de arquivos indisponível neste navegador (IndexedDB bloqueado).');
    await tx('files', 'readwrite', (s) => s.put(value, key));
  }
  async function getFile(key) {
    if (!key) return null;
    if (mode === 'remote') {
      const idx = await fileIndex();
      const e = idx[key];
      if (!e) return null;
      if (e.json) return (await rGet(fileName(key))) || null;
      const res = await fetch('/_blob/' + encodeURIComponent(e.asset));
      if (!res.ok) throw new Error('Não foi possível abrir o arquivo salvo (' + res.status + ').');
      const b = await res.blob();
      return e.type && b.type !== e.type ? new Blob([b], { type: e.type }) : b;
    }
    if (fallback) return null;
    return tx('files', 'readonly', (s) => s.get(key));
  }
  async function deleteFile(key) {
    if (mode === 'remote') {
      const idx = await fileIndex();
      const e = idx[key];
      if (!e) return;
      if (e.json) await rDel(fileName(key));
      else if (R.assets) await R.assets.delete(e.asset).catch(() => {});
      delete idx[key];
      return rPut(filesName(), idx);
    }
    if (fallback) return;
    await tx('files', 'readwrite', (s) => s.delete(key));
  }
  async function fileKeys() {
    if (mode === 'remote') return Object.keys(await fileIndex());
    if (fallback) return [];
    return tx('files', 'readonly', (s) => s.getAllKeys());
  }

  async function wipe() {
    if (mode === 'remote') {
      const keys = await fileKeys();
      for (const k of keys) await deleteFile(k);
      await rDel(filesName());
      await rDel(stateName());
    }
    if (fallback) return Athena.host.local.remove(lsKey());
    if (db) {
      await tx('state', 'readwrite', (s) => s.clear());
      await tx('files', 'readwrite', (s) => s.clear());
    }
  }

  async function estimate() {
    if (mode === 'remote') return null;
    try {
      if (navigator.storage && navigator.storage.estimate) {
        const e = await navigator.storage.estimate();
        const persisted = navigator.storage.persisted ? await navigator.storage.persisted() : false;
        return Object.assign({ persisted }, e);
      }
    } catch (e) { /* sem suporte */ }
    return null;
  }
  async function requestPersist() {
    try {
      return navigator.storage && navigator.storage.persist ? await navigator.storage.persist() : false;
    } catch (e) {
      return false;
    }
  }

  const api = {
    blocked: false,
    open, loadState, saveState, flush, onSave, putFile, getFile, deleteFile, fileKeys, wipe, estimate, requestPersist,
    get namespace() { return ns; },
    get fallback() { return mode === 'local' && fallback; },
    get mode() { return mode; },
    get lastRemoteError() { return lastRemoteError; },
    _internals: { hash, CH }
  };
  return api;
})();
window.Athena = Athena;
