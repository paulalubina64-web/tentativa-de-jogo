# 🎀 Lúbina Planner — Coquette Academic Edition

Agenda acadêmica inteligente: planejamento automático, atividades, calendário, matérias e Pomodoro integrado.
Sem gamificação, sem banco de questões e sem tutor de IA. Questões, correções, flashcards, videoaulas, resumos e simulados existem como **atividades agendáveis**.

## Como abrir

- **Como artefato do Claude** (salva na sua conta): é a versão publicada. Os dados ficam em `data/users/<id>` no banco do artefato.
- **Localmente**: rode `node tools/bundle.js` e abra `dist/index.html`, ou sirva a pasta `lubina/` com `node tests/serve.js`. Fora do artefato, os dados ficam no IndexedDB do navegador.

## Áreas

| Área | O que faz |
|---|---|
| Início | Cabeçalho, próximas provas (contagem em horário da Bahia), próxima atividade, progresso do dia, hoje, horas líquidas, amanhã, concluídas. Seções podem ser reordenadas ou ocultadas. |
| Agenda | Dia (grade de 30 min, blocos proporcionais, redimensionáveis), Semana (começa na segunda) e Mês. Filtros afetam só a visualização. |
| Matérias | Checklist por assunto (Videoaula, Resumo, Leitura, Questões, Revisão), dificuldade, aulas, notas e arquivamento. |
| Atividades | CRUD completo, lixeira com desfazer, recorrência com escopo, conclusão parcial, subtarefas, ações em lote, “Pendências para organizar”. |
| Pomodoro | 40/5/15, pausa longa a cada 2 ciclos, modo regressivo ou cronômetro livre. Não muda de fase sozinho nem conclui atividades; excedente aparece como `+05:34` e só conta se você confirmar. |
| Configurações | Aparência, Agenda (ritmo, disponibilidade, exceções, modelos), Categorias, Pomodoro e Dados (backup/restauração JSON validada, histórico, lixeira, restaurar inicial, apagar tudo). |

## Planejamento

O planejador distribui as atividades nas janelas de disponibilidade, respeitando dependências (por exemplo, correção depois do simulado) e as provas.
Quando o tempo não cabe, **nada é cortado nem acelerado em silêncio**: as atividades vão para “Pendências para organizar” e o app calcula opções (estender janelas, pausas menores etc.).

## Desenvolvimento

```bash
npm test                    # núcleo (Node, sem navegador)
node tools/bundle.js        # gera dist/
node tests/flows-browser.js # fluxos completos no Chromium
node tests/artifact-smoke.js# modo artefato com db/user/downloads simulados
```

- JavaScript puro, sem dependências de execução; tudo sob o namespace global `L`.
- `js/core/*` é puro e testado em Node; `js/app/*` é a interface.
- Dados antigos do Athena (`athena~state`) são detectados e preservados, mas **não importados**.
