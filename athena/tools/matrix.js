/* Gera a matriz de funcionalidades em Markdown a partir de js/core/features.js (fonte única). Uso: node tools/matrix.js */
const { load } = require('../tests/load');
const A = load();
const cell = (x) => String(x).replace(/\|/g, '\\|');
console.log('| Funcionalidade | Status | Arquivos | Dependências | Testes | Limitações |');
console.log('|---|---|---|---|---|---|');
A.features.forEach((f) => console.log('| ' + f.map(cell).join(' | ') + ' |'));
