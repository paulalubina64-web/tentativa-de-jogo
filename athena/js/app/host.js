/* Athena · ambiente de execução.
 * - Fora do Claude (arquivo, servidor, GitHub Pages): tudo local, como sempre.
 * - Dentro de um artefato do Claude: usa as capacidades da plataforma —
 *   db (seus dados salvos na sua conta, área privada só sua), assets (arquivos da biblioteca),
 *   downloads (exportações e backups) e sample (IA usando a sua conta do Claude, sem chave de API).
 * Nada aqui é simulado: se uma capacidade não estiver disponível, a função correspondente avisa e se desliga.
 */
var Athena = window.Athena || {};
Athena.host = (function () {
  'use strict';
  const inArtifact = !!(window.claude && typeof window.claude.use === 'function');
  const cache = {};

  // claude.use resolve null quando a capacidade não existe nesta visualização (decide em ~10 s).
  function use(name) {
    if (!inArtifact) return Promise.resolve(null);
    if (!cache[name]) {
      cache[name] = Promise.race([
        Promise.resolve().then(() => window.claude.use(name)).catch(() => null),
        new Promise((r) => setTimeout(() => r(null), 12000))
      ]);
    }
    return cache[name];
  }

  // sessionStorage/localStorage podem lançar exceção dentro do quadro isolado: memória como reserva.
  const mem = {};
  function safe(kind) {
    const get = () => {
      try {
        return window[kind];
      } catch (e) {
        return null;
      }
    };
    return {
      get(k) {
        try {
          const v = get() && get().getItem(k);
          if (v != null) return v;
        } catch (e) { /* bloqueado */ }
        return mem[kind + k] != null ? mem[kind + k] : null;
      },
      set(k, v) {
        mem[kind + k] = v;
        try {
          get() && get().setItem(k, v);
        } catch (e) { /* bloqueado */ }
      },
      remove(k) {
        delete mem[kind + k];
        try {
          get() && get().removeItem(k);
        } catch (e) { /* bloqueado */ }
      }
    };
  }

  return { inArtifact, use, session: safe('sessionStorage'), local: safe('localStorage') };
})();
window.Athena = Athena;
