/* Athena · persistência local-first (IndexedDB; reserva em localStorage se o IndexedDB falhar).
 * Dois espaços separados: "athena" (seus dados) e "athena-demo" (demonstração com dados fictícios).
 * Não há sincronização entre aparelhos: os dados ficam neste navegador. Use o backup.
 */
var Athena = window.Athena || {};
Athena.db = (function () {
  'use strict';
  let db = null;
  let ns = 'athena';
  let fallback = false;
  let saveTimer = null;
  let pending = null;
  const listeners = [];

  function open(namespace) {
    ns = namespace || 'athena';
    return new Promise((resolve) => {
      if (!window.indexedDB) {
        fallback = true;
        return resolve(false);
      }
      let req;
      try {
        req = indexedDB.open(ns, 1);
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
    });
  }

  function tx(store, mode, fn) {
    return new Promise((resolve, reject) => {
      const t = db.transaction(store, mode);
      const s = t.objectStore(store);
      const r = fn(s);
      t.oncomplete = () => resolve(r && 'result' in r ? r.result : undefined);
      t.onerror = () => reject(t.error);
      t.onabort = () => reject(t.error);
    });
  }

  async function loadState() {
    if (fallback) {
      const raw = localStorage.getItem(ns + ':state');
      return raw ? JSON.parse(raw) : null;
    }
    const v = await tx('state', 'readonly', (s) => s.get('main'));
    return v || null;
  }

  async function writeState(state) {
    const json = JSON.parse(JSON.stringify(state)); // remove funções/referências; garante clone estruturável
    if (fallback) {
      localStorage.setItem(ns + ':state', JSON.stringify(json));
      return;
    }
    await tx('state', 'readwrite', (s) => s.put(json, 'main'));
  }

  // Salvamento com debounce + flush ao sair da página.
  function saveState(state, immediate) {
    pending = state;
    clearTimeout(saveTimer);
    const run = () => {
      const st = pending;
      pending = null;
      return writeState(st).then(() => listeners.forEach((f) => f(null))).catch((e) => listeners.forEach((f) => f(e)));
    };
    if (immediate) return run();
    saveTimer = setTimeout(run, 250);
    return Promise.resolve();
  }
  function flush() {
    if (pending) {
      clearTimeout(saveTimer);
      return writeState(pending);
    }
    return Promise.resolve();
  }
  function onSave(f) {
    listeners.push(f);
  }

  async function putFile(key, blob) {
    if (fallback) throw new Error('Armazenamento de arquivos indisponível neste navegador (IndexedDB bloqueado).');
    await tx('files', 'readwrite', (s) => s.put(blob, key));
  }
  async function getFile(key) {
    if (fallback) return null;
    return tx('files', 'readonly', (s) => s.get(key));
  }
  async function deleteFile(key) {
    if (fallback) return;
    await tx('files', 'readwrite', (s) => s.delete(key));
  }
  async function fileKeys() {
    if (fallback) return [];
    return tx('files', 'readonly', (s) => s.getAllKeys());
  }

  async function wipe() {
    if (fallback) {
      localStorage.removeItem(ns + ':state');
      return;
    }
    await tx('state', 'readwrite', (s) => s.clear());
    await tx('files', 'readwrite', (s) => s.clear());
  }

  async function estimate() {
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

  return { open, loadState, saveState, flush, onSave, putFile, getFile, deleteFile, fileKeys, wipe, estimate, requestPersist, get namespace() { return ns; }, get fallback() { return fallback; } };
})();
window.Athena = Athena;
