/* Carrega o núcleo (scripts clássicos) num contexto isolado do Node para os testes. */
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const ORDER = ['time', 'model', 'calendar', 'planner', 'seed', 'grades', 'actions', 'pomodoro', 'search'];
function load() {
  const ctx = { console, Intl, Date, Math, JSON, Set, Map, Promise, setTimeout, clearTimeout };
  ctx.globalThis = ctx;
  vm.createContext(ctx);
  ORDER.forEach((f) => {
    const p = path.join(__dirname, '..', 'js', 'core', f + '.js');
    if (fs.existsSync(p)) vm.runInContext(fs.readFileSync(p, 'utf8'), ctx, { filename: p });
  });
  return ctx.L;
}
// 03/12/2026 14:00 em America/Bahia (UTC−3) = 17:00 UTC
const AT = (iso) => Date.parse(iso);
module.exports = { load, AT, REF: AT('2026-12-03T17:00:00Z') };
