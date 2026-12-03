/* Carrega os módulos do núcleo (scripts clássicos) num contexto isolado do Node. */
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const ORDER = ['util', 'model', 'grades', 'availability', 'mastery', 'review', 'questions', 'priority', 'learning', 'memory', 'planner', 'excellence', 'gamification', 'actions', 'exporters', 'docs', 'features', 'demo'];

function load() {
  const ctx = { console, Date, Math, JSON, Intl, TextEncoder, Uint8Array, Uint32Array, DataView, ArrayBuffer };
  vm.createContext(ctx);
  ORDER.forEach((name) => {
    const file = path.join(__dirname, '..', 'js', 'core', name + '.js');
    if (!fs.existsSync(file)) return;
    vm.runInContext(fs.readFileSync(file, 'utf8') + '\n;this.Athena = Athena;', ctx, { filename: file });
  });
  return ctx.Athena;
}
module.exports = { load, ORDER };
