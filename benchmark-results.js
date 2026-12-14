(() => {
  const tabs = [...document.querySelectorAll('[data-benchmark]')];
  const panel = document.querySelector('#benchmark-panel');
  const titleEl = document.querySelector('#benchmark-name');
  const filtersEl = document.querySelector('#benchmark-subsets');
  const scaleEl = document.querySelector('#benchmark-scale');
  const updatedEl = document.querySelector('#benchmark-updated');
  const headEl = document.querySelector('#benchmark-thead');
  const bodyEl = document.querySelector('#benchmark-results');
  const captionEl = document.querySelector('#benchmark-caption');
  const noteEl = document.querySelector('#benchmark-note');
  const tasksBox = document.querySelector('#benchmark-tasks-box');
  const tasksSummary = document.querySelector('#benchmark-tasks-summary');
  const tasksTable = document.querySelector('#benchmark-tasks-table');

  if (!tabs.length || !panel || !bodyEl) return;

  let selected = tabs[0].dataset.benchmark;
  const filterState = new Map();
  let catalog = null;
  let sortKey = 'successRate';
  let descending = true;

  function fmtPct(sr) {
    if (sr == null) return null;
    return `${(sr * 100).toFixed(1)}%`;
  }

  function pctNum(sr) {
    if (sr == null) return 0;
    return Math.max(0, Math.min(100, Number((sr * 100).toFixed(1))));
  }

  function el(tag, className, text) {
    const node = document.createElement(tag);
    if (className) node.className = className;
    if (text != null) node.textContent = text;
    return node;
  }

  function filterApplies(filter, values) {
    if (!filter.when) return true;
    return Object.entries(filter.when).every(([k, v]) => values[k] === v);
  }

  function activeFiltersFor(benchmark, values) {
    return (benchmark.filters || []).filter(f => filterApplies(f, values));
  }

  function getActiveFilters(benchmark) {
    let state = filterState.get(benchmark.id);
    if (!state) {
      state = {
        ...(benchmark.defaultFilters || {})
      };
      for (const f of benchmark.filters || []) {
        if (!state[f.id] && f.options?.length) state[f.id] = f.options[0].id;
      }
      filterState.set(benchmark.id, state);
    }
    return state;
  }

  function getSliceKey(benchmark, values) {
    return activeFiltersFor(benchmark, values).map(f => values[f.id]).join('|');
  }

  function benchmarkHasData(benchmark) {
    return Object.values(benchmark.slices || {}).some(s => (s.results || []).length > 0);
  }

  function optionHasData(benchmark, values, filterId, optionId) {
    const candidate = {
      ...values,
      [filterId]: optionId
    };
    const slices = benchmark.slices || {};
    const active = activeFiltersFor(benchmark, candidate);
    const exactKey = active.map(f => candidate[f.id]).join('|');
    if ((slices[exactKey]?.results || []).length > 0) return true;

    // Also allow selecting a top-level filter (e.g. subset) if ANY downstream variant under it has data
    const filterIdx = active.findIndex(f => f.id === filterId);
    if (filterIdx === -1) return false;
    for (const [k, s] of Object.entries(slices)) {
      if (!(s.results || []).length) continue;
      const parts = k.split('|');
      if (parts[filterIdx] === optionId) {
        let prefixMatches = true;
        for (let i = 0; i < filterIdx; i++) {
          if (parts[i] !== candidate[active[i].id]) {
            prefixMatches = false;
            break;
          }
        }
        if (prefixMatches) return true;
      }
    }
    return false;
  }

  function getDefaultSlice(benchmark) {
    const defaults = {
      ...(benchmark.defaultFilters || {})
    };
    for (const f of benchmark.filters || []) {
      if (!defaults[f.id] && f.options?.length) defaults[f.id] = f.options[0].id;
    }
    const key = getSliceKey(benchmark, defaults);
    return benchmark.slices?.[key] || {
      results: [],
      tasks: []
    };
  }

  function getSelectionMeta(benchmark, values) {
    const labels = [];
    let taskCount = null;
    for (const f of activeFiltersFor(benchmark, values)) {
      const opt = (f.options || []).find(o => o.id === values[f.id]) || f.options?.[0];
      if (!opt) continue;
      labels.push(opt.label);
      if (opt.tasks != null) taskCount = opt.tasks;
    }
    const scale = taskCount != null && benchmark.runsPerTask ?
      `${taskCount} Tasks · ${benchmark.runsPerTask} Runs/Task` :
      '';
    return {
      labels,
      taskCount,
      scale
    };
  }

  function updateTabAvailability() {
    const byId = new Map(catalog.benchmarks.map(b => [b.id, b]));
    const anyBenchHasData = catalog.benchmarks.some(benchmarkHasData);

    for (const tab of tabs) {
      const id = tab.dataset.benchmark;
      const hasData = id === 'overview' ?
        anyBenchHasData :
        Boolean(byId.get(id) && benchmarkHasData(byId.get(id)));
      tab.disabled = !hasData;
      tab.setAttribute('aria-disabled', String(!hasData));
      if (!hasData) {
        tab.title = 'Coming Soon';
      } else {
        tab.removeAttribute('title');
      }
    }

    const currentTab = tabs.find(t => t.dataset.benchmark === selected);
    if (!currentTab || currentTab.disabled) {
      const firstEnabled = tabs.find(t => !t.disabled);
      if (firstEnabled) selected = firstEnabled.dataset.benchmark;
    }
  }

  function renderHeader(columns) {
    const tr = document.createElement('tr');
    for (const col of columns) {
      const th = document.createElement('th');
      th.scope = 'col';
      if (col.className) th.className = col.className;
      if (col.sortKey && !col.disabled) {
        const isCurrent = sortKey === col.sortKey;
        th.setAttribute('aria-sort', isCurrent ? (descending ? 'descending' : 'ascending') : 'none');
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.dataset.sort = col.sortKey;
        const labelHtml = col.subLabel ?
          `<span class="th-stack"><span>${col.label}</span><small>${col.subLabel}</small></span>` :
          col.label;
        btn.innerHTML = `${labelHtml}<span class="sort-arrow" aria-hidden="true">${isCurrent ? (descending ? '↓' : '↑') : '↕'}</span>`;
        btn.addEventListener('click', () => {
          descending = sortKey === col.sortKey ? !descending : true;
          sortKey = col.sortKey;
          render();
        });
        th.append(btn);
      } else if (col.subLabel) {
        th.innerHTML = `<span class="th-stack is-muted"><span>${col.label}</span><small>${col.subLabel}</small></span>`;
      } else {
        th.textContent = col.label;
      }
      tr.append(th);
    }
    headEl.replaceChildren(tr);
  }

  function makeRankBadge(rank) {
    if (rank == null) return el('span', 'rank-badge is-empty', '—');
    const cls = rank === 1 ? 'rank-badge is-gold' :
      rank === 2 ? 'rank-badge is-silver' :
      rank === 3 ? 'rank-badge is-bronze' :
      'rank-badge';
    return el('span', cls, String(rank));
  }

  function makeMethodLabel(method) {
    const label = el('span', 'method-label');
    label.append(el('span', '', method.name));
    if (method.variantLabel) {
      label.append(' ', el('sub', 'method-variant', method.variantLabel));
    }
    return label;
  }

  function makeMethodCell(method, isPending = false) {
    const th = document.createElement('th');
    th.scope = 'row';
    th.className = 'col-method';
    if (isPending) {
      const pending = el('span', 'method-pending');
      pending.append(makeMethodLabel(method));
      th.append(pending);
      return th;
    }
    const link = document.createElement('a');
    link.href = method.url;
    link.target = '_blank';
    link.rel = 'noopener';
    link.append(makeMethodLabel(method));
    th.append(link);
    return th;
  }

  function makeSrCell(sr, notApplicableReason = null) {
    const td = document.createElement('td');
    td.className = 'col-sr';
    if (sr == null) {
      td.setAttribute('aria-label', notApplicableReason ? `Not applicable: ${notApplicableReason}` : 'Not reported');
      if (notApplicableReason) td.title = notApplicableReason;
      td.append(el('span', 'cell-empty', notApplicableReason ? 'N/A' : '—'));
      return td;
    }
    const pct = pctNum(sr);
    td.style.setProperty('--pct', String(pct));
    td.dataset.reported = 'true';
    const wrap = el('div', 'sr-meter');
    const val = el('span', 'sr-value', fmtPct(sr));
    const track = el('span', 'sr-track');
    track.setAttribute('aria-hidden', 'true');
    const fill = el('span', 'sr-fill');
    fill.style.width = `${pct}%`;
    track.append(fill);
    wrap.append(val, track);
    td.append(wrap);
    return td;
  }

  function renderFilterControls(benchmark, values) {
    if (!filtersEl) return;
    const filters = activeFiltersFor(benchmark, values);
    if (!filters.length) {
      filtersEl.hidden = true;
      filtersEl.replaceChildren();
      return;
    }
    filtersEl.hidden = false;
    const rows = filters.map(f => {
      const picker = el('div', 'subset-picker');
      const label = el('span', 'subset-label', f.label);
      const group = el('div', 'subset-options');
      group.setAttribute('role', 'group');
      group.setAttribute('aria-label', `${benchmark.name} ${f.label}`);

      const orderedOptions = [...(f.options || [])].sort((a, b) => {
        const aEnabled = values[f.id] === a.id || optionHasData(benchmark, values, f.id, a.id);
        const bEnabled = values[f.id] === b.id || optionHasData(benchmark, values, f.id, b.id);
        return Number(bEnabled) - Number(aEnabled);
      });

      for (const opt of orderedOptions) {
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'subset-btn';
        btn.textContent = opt.label;
        const isSelected = values[f.id] === opt.id;
        const enabled = isSelected || optionHasData(benchmark, values, f.id, opt.id);
        btn.setAttribute('aria-pressed', String(isSelected));
        btn.disabled = !enabled;
        if (!enabled) {
          btn.setAttribute('aria-disabled', 'true');
          btn.title = 'Coming Soon';
        } else {
          btn.addEventListener('click', () => {
            if (values[f.id] === opt.id) return;
            values[f.id] = opt.id;
            sortKey = 'successRate';
            descending = true;
            render();
          });
        }
        group.append(btn);
      }
      picker.append(label, group);
      return picker;
    });
    filtersEl.replaceChildren(...rows);
  }

  function renderSingleBenchmark(benchmark) {
    const values = getActiveFilters(benchmark);
    const key = getSliceKey(benchmark, values);
    const slice = benchmark.slices?.[key] || {
      results: [],
      tasks: []
    };
    const meta = getSelectionMeta(benchmark, values);
    const results = new Map((slice.results || []).map(r => [r.methodId, r]));

    titleEl.textContent = benchmark.name;
    renderFilterControls(benchmark, values);
    if (scaleEl) {
      scaleEl.textContent = meta.scale;
      scaleEl.hidden = !meta.scale;
    }
    captionEl.textContent = `${benchmark.name} (${meta.labels.join(' · ')}) method success rates.`;

    if (sortKey !== 'successRate') {
      sortKey = 'successRate';
      descending = true;
    }

    renderHeader([{
      label: '#',
      className: 'col-rank'
    }, {
      label: 'Method',
      className: 'col-method'
    }, {
      label: 'Task Avg. SR',
      sortKey: 'successRate',
      className: 'col-sr'
    }, ]);

    const rankedIds = [...(slice.results || [])]
      .sort((a, b) => (b.successRate ?? -1) - (a.successRate ?? -1))
      .map(r => r.methodId);
    const rankMap = new Map(rankedIds.map((id, i) => [id, i + 1]));

    const sortedMethods = [...catalog.methods].sort((a, b) => {
      const va = results.get(a.id)?.successRate;
      const vb = results.get(b.id)?.successRate;
      if (va == null && vb == null) return 0;
      if (va == null) return 1;
      if (vb == null) return -1;
      return descending ? vb - va : va - vb;
    });

    bodyEl.replaceChildren(...sortedMethods.map(method => {
      const r = results.get(method.id);
      const rank = rankMap.get(method.id) ?? null;
      const tr = document.createElement('tr');
      if (!r) tr.className = 'is-pending';
      else if (rank === 1) tr.className = 'is-top is-rank-1';
      else if (rank && rank <= 3) tr.className = `is-top is-rank-${rank}`;
      if (r) tr.style.setProperty('--pct', String(pctNum(r.successRate)));

      const rankTd = el('td', 'col-rank');
      rankTd.append(makeRankBadge(rank));
      tr.append(rankTd, makeMethodCell(method, !r), makeSrCell(r?.successRate ?? null, benchmark.notApplicableMethods?.[method.id]));
      return tr;
    }));

    const labelStr = meta.labels.join(' · ');
    noteEl.textContent = slice.note ||
      `${benchmark.name} ${labelStr} evaluation is queued under the unified RoboUse-RSI protocol.`;
    if (slice.evidenceUrl) {
      const sourceLink = el('a', '', 'Evaluation details and source versions (JSON)');
      sourceLink.href = slice.evidenceUrl;
      noteEl.append(' ', sourceLink);
    }
    renderTaskBreakdown(slice);
  }

  function renderTaskBreakdown(slice) {
    if (!tasksBox || !tasksTable || !tasksSummary) return;
    if (!slice.tasks || !slice.tasks.length) {
      tasksBox.hidden = true;
      return;
    }
    tasksBox.hidden = false;
    const activeMethods = catalog.methods.filter(m =>
      (slice.results || []).some(r => r.methodId === m.id)
    ).sort((a, b) => {
      const ra = slice.results.find(r => r.methodId === a.id)?.successRate ?? -1;
      const rb = slice.results.find(r => r.methodId === b.id)?.successRate ?? -1;
      return rb - ra;
    });

    tasksSummary.textContent = `Per-Task Breakdown (${slice.tasks.length} Tasks)`;

    const thead = document.createElement('thead');
    const hrow = document.createElement('tr');
    hrow.append(el('th', 'task-col-name', 'Task'));
    for (const m of activeMethods) {
      const th = el('th', 'task-col-val');
      th.scope = 'col';
      th.append(makeMethodLabel(m));
      hrow.append(th);
    }
    thead.append(hrow);

    const tbody = document.createElement('tbody');
    for (const task of slice.tasks) {
      const tr = document.createElement('tr');
      const th = document.createElement('th');
      th.scope = 'row';
      th.className = 'task-col-name';
      th.innerHTML = `<span class="task-id">${task.id}</span><span>${task.name}</span>`;
      tr.append(th);

      let bestSr = -1;
      for (const m of activeMethods) {
        const sr = task.values[m.id];
        if (typeof sr === 'number' && sr > bestSr) bestSr = sr;
      }

      for (const m of activeMethods) {
        const td = document.createElement('td');
        td.className = 'task-col-val';
        const sr = task.values[m.id];
        if (typeof sr !== 'number') {
          td.append(el('span', 'cell-empty', '—'));
        } else {
          const pct = pctNum(sr);
          td.style.setProperty('--pct', String(pct));
          td.dataset.reported = 'true';
          if (bestSr > 0 && sr === bestSr) td.classList.add('is-best');
          td.innerHTML = `<strong>${Math.round(sr * 100)}%</strong>`;
        }
        tr.append(td);
      }
      tbody.append(tr);
    }

    tasksTable.replaceChildren(thead, tbody);
  }

  function renderOverview() {
    titleEl.textContent = 'All Benchmarks';
    if (filtersEl) {
      filtersEl.hidden = true;
      filtersEl.replaceChildren();
    }
    if (scaleEl) {
      scaleEl.textContent = 'Default Evaluation Subsets';
      scaleEl.hidden = false;
    }
    captionEl.textContent = 'Cross-benchmark task-averaged success rates across all five RoboUse-RSI benchmarks.';

    const activeBenchIds = catalog.benchmarks.filter(benchmarkHasData).map(b => b.id);
    if (!activeBenchIds.includes(sortKey)) {
      sortKey = activeBenchIds[0] || 'robodojo';
      descending = true;
    }

    renderHeader([{
        label: 'Method',
        className: 'col-method'
      },
      ...catalog.benchmarks.map(b => ({
        label: b.name,
        subLabel: b.overviewSubLabel || null,
        sortKey: b.id,
        disabled: !benchmarkHasData(b),
        className: 'col-sr col-bench',
      })),
    ]);

    const benchMaps = new Map(
      catalog.benchmarks.map(b => {
        const defSlice = getDefaultSlice(b);
        return [b.id, new Map((defSlice.results || []).map(r => [r.methodId, r]))];
      })
    );

    const sortedMethods = [...catalog.methods].sort((a, b) => {
      const map = benchMaps.get(sortKey);
      const va = map?.get(a.id)?.successRate;
      const vb = map?.get(b.id)?.successRate;
      if (va == null && vb == null) {
        const aAny = catalog.benchmarks.some(bm => benchMaps.get(bm.id)?.has(a.id));
        const bAny = catalog.benchmarks.some(bm => benchMaps.get(bm.id)?.has(b.id));
        return Number(bAny) - Number(aAny);
      }
      if (va == null) return 1;
      if (vb == null) return -1;
      return descending ? vb - va : va - vb;
    });

    bodyEl.replaceChildren(...sortedMethods.map(method => {
      const tr = document.createElement('tr');
      let anyReported = false;
      const cells = [];
      for (const b of catalog.benchmarks) {
        const r = benchMaps.get(b.id)?.get(method.id);
        if (r) anyReported = true;
        const td = makeSrCell(r?.successRate ?? null, b.notApplicableMethods?.[method.id]);
        td.classList.add('col-bench');
        cells.push(td);
      }
      tr.append(makeMethodCell(method, !anyReported), ...cells);
      if (!anyReported) tr.className = 'is-pending';
      return tr;
    }));

    noteEl.textContent = 'Task-averaged success rates (%) on each benchmark\'s default subset. HexaShell uses the latest official standard runtime with task Skills disabled. Select a benchmark above for protocols, source versions and per-task counts.';
    if (tasksBox) tasksBox.hidden = true;
  }

  function render() {
    updateTabAvailability();

    const selectedTab = tabs.find(tab => tab.dataset.benchmark === selected && !tab.disabled) ||
      tabs.find(tab => !tab.disabled) ||
      tabs[0];
    selected = selectedTab.dataset.benchmark;
    panel.setAttribute('aria-labelledby', selectedTab.id);
    panel.dataset.view = selected === 'overview' ? 'overview' : 'single';

    for (const tab of tabs) {
      const active = tab === selectedTab;
      tab.setAttribute('aria-selected', String(active));
      tab.tabIndex = active && !tab.disabled ? 0 : -1;
    }

    if (selected === 'overview') {
      renderOverview();
    } else {
      const benchmark = catalog.benchmarks.find(b => b.id === selected);
      if (benchmark) renderSingleBenchmark(benchmark);
    }
  }

  function choose(tab, focus = false) {
    if (tab.disabled) return;
    const next = tab.dataset.benchmark;
    if (next !== selected) {
      selected = next;
      sortKey = next === 'overview' ? 'robodojo' : 'successRate';
      descending = true;
    }
    render();
    if (focus) tab.focus();
  }

  tabs.forEach(tab => {
    tab.addEventListener('click', () => choose(tab));
    tab.addEventListener('keydown', event => {
      const enabled = tabs.filter(t => !t.disabled);
      const pos = enabled.indexOf(tab);
      if (pos === -1) return;
      let nextTab;
      if (event.key === 'ArrowRight') nextTab = enabled[(pos + 1) % enabled.length];
      if (event.key === 'ArrowLeft') nextTab = enabled[(pos - 1 + enabled.length) % enabled.length];
      if (event.key === 'Home') nextTab = enabled[0];
      if (event.key === 'End') nextTab = enabled[enabled.length - 1];
      if (!nextTab) return;
      event.preventDefault();
      choose(nextTab, true);
    });
  });

  function display(data, saved) {
    if (updatedEl) {
      updatedEl.textContent = saved ? `Saved copy · ${data.updatedAt}` :
        data.updatedAt ? `Updated ${data.updatedAt}` : '';
    }
    if (catalog !== data) {
      catalog = data;
      filterState.clear();
      render();
    }
  }

  // Render synchronously, including on file: pages where fetch can't read local JSON.
  // Generated from benchmark-results.json by scripts/sync-benchmark-snapshot.mjs.
  const snapshot = {"schemaVersion":5,"updatedAt":"2026.12.11","methods":[{"id":"robo_probe","name":"RoboProbe","url":"https://github.com/DeePhys/RoboUse-RSI/tree/main/robouse_rsi/methods/robo_probe"},{"id":"robo_icl","name":"RoboICL","url":"https://github.com/DeePhys/RoboUse-RSI/tree/main/robouse_rsi/methods/robo_icl"},{"id":"pyrua_lean","name":"PyRUA-Lean","url":"https://github.com/DeePhys/RoboUse-RSI/tree/main/robouse_rsi/methods/pyrua_lean"},{"id":"hexa_shell","name":"HexaShell","url":"https://github.com/HexaFuture/HexaShell"},{"id":"harness_vla","name":"HarnessVLA","url":"https://github.com/DeePhys/RoboUse-RSI/tree/main/robouse_rsi/methods/harness_vla"},{"id":"emerge_policy","name":"EMERGE-Policy","url":"https://github.com/DeePhys/RoboUse-RSI/tree/main/robouse_rsi/methods/emerge_policy"},{"id":"spotter","name":"Spotter","url":"https://github.com/DeePhys/RoboUse-RSI/tree/main/robouse_rsi/methods/spotter"},{"id":"embodied_evo","name":"EmbodiedEVO","url":"https://github.com/DeePhys/RoboUse-RSI/tree/main/robouse_rsi/methods/embodied_evo"}],"benchmarks":[{"id":"robodojo","name":"RoboDojo","overviewSubLabel":"Generalization · Random","runsPerTask":25,"defaultFilters":{"subset":"generalization","variant":"random"},"filters":[{"id":"subset","label":"Subset","options":[{"id":"generalization","label":"Generalization","tasks":12},{"id":"precision","label":"Precision","tasks":8},{"id":"long_horizon","label":"Long-Horizon","tasks":8},{"id":"memory","label":"Memory","tasks":6},{"id":"open","label":"Open","tasks":8}]},{"id":"variant","label":"Variant","when":{"subset":"generalization"},"options":[{"id":"random","label":"Random"},{"id":"std","label":"Standard"}]}],"slices":{"generalization|random":{"note":"12 RoboDojo Generalization Random tasks, 25 layouts/task (seed 0, layouts 5–29). HexaShell: 182/300 (60.7%), gpt-6-astra/high, 100 turns, 5,400 s, 90/60 image window; native task step limits apply. All valid native policy failures remain counted.","results":[{"methodId":"harness_vla","successRate":0.391},{"methodId":"pyrua_lean","successRate":0.37},{"methodId":"spotter","successRate":0.306},{"methodId":"robo_probe","successRate":0.207},{"methodId":"hexa_shell","successRate":0.6066666666666667}],"tasks":[{"id":"T051","name":"stack_bowls_random","values":{"robo_probe":0.6,"pyrua_lean":0.56,"harness_vla":0.88,"spotter":0.8,"hexa_shell":0.88}},{"id":"T052","name":"push_T_random","values":{"robo_probe":0.28,"pyrua_lean":0.56,"harness_vla":0.68,"spotter":0.0,"hexa_shell":1.0}},{"id":"T053","name":"pack_objects_into_box_random","values":{"robo_probe":0.0,"pyrua_lean":0.12,"harness_vla":0.0,"hexa_shell":0.36}},{"id":"T054","name":"fold_clothes_random","values":{"robo_probe":0.4,"pyrua_lean":0.6,"harness_vla":0.64,"spotter":0.64,"hexa_shell":0.6}},{"id":"T055","name":"hang_mugs_random","values":{"robo_probe":0.0,"pyrua_lean":0.2,"harness_vla":0.0,"spotter":0.08,"hexa_shell":0.08}},{"id":"T056","name":"sweep_blocks_random","values":{"robo_probe":0.04,"pyrua_lean":0.08,"harness_vla":0.0625,"spotter":0.36,"hexa_shell":0.52}},{"id":"T057","name":"pour_liquid_into_cup_random","values":{"robo_probe":0.0,"pyrua_lean":0.04,"harness_vla":0.48,"spotter":0.52,"hexa_shell":0.48}},{"id":"T058","name":"make_toast_random","values":{"robo_probe":0.0,"pyrua_lean":0.12,"harness_vla":0.32,"spotter":0.32,"hexa_shell":0.64}},{"id":"T059","name":"arrange_largest_number_random","values":{"robo_probe":0.6,"pyrua_lean":0.56,"harness_vla":0.48,"spotter":0.04,"hexa_shell":0.8}},{"id":"T060","name":"sort_nesting_dolls_by_size_random","values":{"robo_probe":0.08,"pyrua_lean":0.6,"harness_vla":0.071,"spotter":0.08,"hexa_shell":0.92}},{"id":"T061","name":"store_laptop_and_headphones_random","values":{"robo_probe":0.0,"pyrua_lean":0.0,"harness_vla":0.16,"spotter":0.19,"hexa_shell":0.0}},{"id":"T062","name":"stack_blocks_random","values":{"robo_probe":0.48,"pyrua_lean":1.0,"harness_vla":0.92,"spotter":0.333,"hexa_shell":1.0}}],"evidenceUrl":"./data/hexashell-latest-robodojo-2026-12-04.json"}}},{"id":"robocasa","name":"RoboCasa365","overviewSubLabel":"Composite-Seen","runsPerTask":25,"defaultFilters":{"subset":"composite_seen"},"filters":[{"id":"subset","label":"Subset","options":[{"id":"composite_seen","label":"Composite-Seen","tasks":16},{"id":"atomic_seen","label":"Atomic-Seen","tasks":18},{"id":"composite_unseen","label":"Composite-Unseen","tasks":16}]}],"slices":{"composite_seen":{"note":"16 tasks. HexaShell: 167/400 (41.8%), 25 held-out states/task (20–44), gpt-6-astra/high, 100 turns, 7,200 s and a 20/14 image window; native task horizons. PyRUA-Lean: 170/400 (42.5%), 25 scenes/task in the native Target50 target suite, seeds 1–25, gpt-6-astra/high, 100 turns and 7,200 s. Scores use native success predicates; all valid task failures remain counted.","results":[{"methodId":"spotter","successRate":0.451},{"methodId":"pyrua_lean","successRate":0.425},{"methodId":"harness_vla","successRate":0.318},{"methodId":"hexa_shell","successRate":0.4175}],"tasks":[{"id":"T057","name":"DeliverStraw","values":{"pyrua_lean":0.12,"harness_vla":0.2,"spotter":0.16,"hexa_shell":0.56}},{"id":"T058","name":"GetToastedBread","values":{"pyrua_lean":0.28,"harness_vla":0.0,"spotter":0.0,"hexa_shell":0.64}},{"id":"T059","name":"KettleBoiling","values":{"pyrua_lean":0.44,"harness_vla":0.36,"spotter":0.24,"hexa_shell":0.88}},{"id":"T060","name":"LoadDishwasher","values":{"pyrua_lean":0.28,"harness_vla":0.8,"spotter":0.8,"hexa_shell":0.12}},{"id":"T061","name":"PackIdenticalLunches","values":{"pyrua_lean":0.16,"harness_vla":0.28,"spotter":0.32,"hexa_shell":0.08}},{"id":"T062","name":"PreSoakPan","values":{"pyrua_lean":0.72,"harness_vla":0.64,"spotter":0.76,"hexa_shell":0.12}},{"id":"T063","name":"PrepareCoffee","values":{"pyrua_lean":0.12,"harness_vla":0.24,"hexa_shell":0.6}},{"id":"T064","name":"RinseSinkBasin","values":{"pyrua_lean":0.64,"harness_vla":0.56,"spotter":0.6,"hexa_shell":0.24}},{"id":"T065","name":"ScrubCuttingBoard","values":{"pyrua_lean":0.92,"harness_vla":0.2,"spotter":0.64,"hexa_shell":0.08}},{"id":"T066","name":"SearingMeat","values":{"pyrua_lean":0.12,"harness_vla":0.0,"hexa_shell":0.76}},{"id":"T067","name":"SetUpCuttingStation","values":{"pyrua_lean":0.32,"harness_vla":0.36,"spotter":0.56,"hexa_shell":0.64}},{"id":"T068","name":"StackBowlsCabinet","values":{"pyrua_lean":0.84,"harness_vla":0.52,"spotter":0.56,"hexa_shell":0.56}},{"id":"T069","name":"SteamInMicrowave","values":{"pyrua_lean":0.48,"harness_vla":0.36,"spotter":0.64,"hexa_shell":0.24}},{"id":"T070","name":"StirVegetables","values":{"pyrua_lean":0.48,"harness_vla":0.04,"spotter":0.12,"hexa_shell":0.56}},{"id":"T071","name":"StoreLeftoversInBowl","values":{"pyrua_lean":0.2,"harness_vla":0.08,"spotter":0.32,"hexa_shell":0.56}},{"id":"T072","name":"WashLettuce","values":{"pyrua_lean":0.68,"harness_vla":0.44,"spotter":0.6,"hexa_shell":0.04}}],"evidenceUrl":"./data/pyrua-lean-robocasa-composite-seen-2026-12-07.json"}}},{"id":"libero_pro","name":"LIBERO-PRO","overviewSubLabel":"LIBERO-10 · Swap","runsPerTask":25,"defaultFilters":{"suite":"libero_10","perturbation":"swap"},"filters":[{"id":"suite","label":"Suite","options":[{"id":"libero_10","label":"LIBERO-10","tasks":10},{"id":"libero_spatial","label":"LIBERO-Spatial","tasks":10},{"id":"libero_object","label":"LIBERO-Object","tasks":10},{"id":"libero_goal","label":"LIBERO-Goal","tasks":10}]},{"id":"perturbation","label":"Perturbation","options":[{"id":"swap","label":"Swap"},{"id":"object","label":"Object"},{"id":"semantic","label":"Semantic"},{"id":"task","label":"Task"},{"id":"environment","label":"Environment"}]}],"slices":{"libero_10|swap":{"note":"10 tasks, 25 held-out states/task (20–44). HexaShell: 169/250 (67.6%), gpt-6-astra/high, 40 turns, 7,200 s, 20/14 image window; 520 control steps (+10 settling). All valid native policy failures remain counted. PyRUA-Lean 161/250 (64.4%) and Spotter 41/250 (16.4%) retain states 0–24, so the full means use different state sets. PyRUA-Lean uses gpt-6-astra/high, 40 turns, 7,200 s and 10,000 control steps; its 14 earlier infrastructure attempts are excluded. Spotter uses Pi0.5 with GPT-6.2-sol/xhigh and 520 control steps. HexaShell was measured at 0a2099b; its LIBERO runtime and prompts match latest 761ad63 under the explicit model override (the changed defaults are unused).","results":[{"methodId":"robo_probe","successRate":0.16},{"methodId":"pyrua_lean","successRate":0.644},{"methodId":"spotter","successRate":0.164},{"methodId":"hexa_shell","successRate":0.676},{"methodId":"harness_vla","successRate":0.8}],"tasks":[{"id":"T063","name":"Put alphabet soup and tomato sauce in basket","values":{"robo_probe":0.28,"pyrua_lean":1.0,"hexa_shell":0.8,"spotter":0.0,"harness_vla":0.96}},{"id":"T064","name":"Put cream cheese box and butter in basket","values":{"robo_probe":0.4,"pyrua_lean":0.96,"hexa_shell":1.0,"spotter":0.28,"harness_vla":0.88}},{"id":"T065","name":"Turn on stove and put moka pot on it","values":{"robo_probe":0.32,"pyrua_lean":0.92,"hexa_shell":1.0,"spotter":0.0,"harness_vla":0.92}},{"id":"T066","name":"Put black bowl in bottom drawer and close it","values":{"robo_probe":0.16,"pyrua_lean":0.92,"hexa_shell":0.56,"spotter":0.0,"harness_vla":0.92}},{"id":"T067","name":"Put white mug on left plate and yellow-white mug on right plate","values":{"robo_probe":0.04,"pyrua_lean":0.16,"hexa_shell":0.96,"spotter":0.84,"harness_vla":0.96}},{"id":"T068","name":"Place book in back compartment of caddy","values":{"robo_probe":0.0,"pyrua_lean":0.52,"hexa_shell":0.96,"spotter":0.2,"harness_vla":0.88}},{"id":"T069","name":"Put white mug on plate and chocolate pudding to the right","values":{"robo_probe":0.08,"pyrua_lean":0.08,"hexa_shell":0.76,"spotter":0.16,"harness_vla":0.84}},{"id":"T070","name":"Put alphabet soup and cream cheese box in basket","values":{"robo_probe":0.16,"pyrua_lean":1.0,"hexa_shell":0.2,"spotter":0.16,"harness_vla":0.92}},{"id":"T071","name":"Put both moka pots on stove","values":{"robo_probe":0.16,"pyrua_lean":0.72,"hexa_shell":0.52,"spotter":0.0,"harness_vla":0.6}},{"id":"T072","name":"Put yellow-white mug in microwave and close it","values":{"robo_probe":0.0,"pyrua_lean":0.16,"hexa_shell":0.0,"spotter":0.0,"harness_vla":0.12}}],"evidenceUrl":"./data/hexashell-latest-libero_pro-2026-12-04.json"}}},{"id":"robotwin","name":"RoboTwin 2.0","overviewSubLabel":"Hard","runsPerTask":15,"defaultFilters":{"subset":"hard"},"filters":[{"id":"subset","label":"Subset","options":[{"id":"hard","label":"Hard","tasks":12},{"id":"easy","label":"Easy","tasks":12}]}],"slices":{"hard":{"note":"12 selected tasks in the Hard (demo_randomized) setting, 15 matched frozen scenes/task. Both methods use gpt-6-astra/high via the GPT API and are scored at native default step limits. RoboProbe: 50/180 (27.8%); RoboICL: 102/180 (56.7%), with 1 shot, 12 history anchors and action chunks of 10. Six earlier RoboProbe trials used double-budget prompts; five exceeded the default limit and were retrospectively truncated for scoring. All valid policy failures remain counted.","results":[{"methodId":"robo_probe","successRate":0.2777777777777778},{"methodId":"robo_icl","successRate":0.5666666666666667}],"tasks":[{"id":"T002","name":"beat_block_hammer","values":{"robo_probe":0.3333333333333333,"robo_icl":0.4666666666666667}},{"id":"T004","name":"blocks_ranking_size","values":{"robo_probe":0.3333333333333333,"robo_icl":0.6666666666666666}},{"id":"T009","name":"handover_block","values":{"robo_probe":0.06666666666666667,"robo_icl":0.06666666666666667}},{"id":"T011","name":"hanging_mug","values":{"robo_probe":0.2,"robo_icl":0.3333333333333333}},{"id":"T012","name":"lift_pot","values":{"robo_probe":0.26666666666666666,"robo_icl":0.4666666666666667}},{"id":"T014","name":"move_pillbottle_pad","values":{"robo_probe":0.13333333333333333,"robo_icl":0.8}},{"id":"T017","name":"open_laptop","values":{"robo_probe":0.2,"robo_icl":0.4}},{"id":"T028","name":"place_container_plate","values":{"robo_probe":0.6666666666666666,"robo_icl":0.6}},{"id":"T036","name":"place_phone_stand","values":{"robo_probe":0.3333333333333333,"robo_icl":0.8}},{"id":"T045","name":"stack_blocks_three","values":{"robo_probe":0.4,"robo_icl":0.7333333333333333}},{"id":"T049","name":"stamp_seal","values":{"robo_probe":0.06666666666666667,"robo_icl":0.6666666666666666}},{"id":"T050","name":"turn_switch","values":{"robo_probe":0.3333333333333333,"robo_icl":0.8}}],"evidenceUrl":"./data/robotwin-hard-roboprobe-roboicl-2026-12-11.json"}}},{"id":"libero","name":"LIBERO","overviewSubLabel":"LIBERO-10","runsPerTask":25,"defaultFilters":{"suite":"libero_10"},"filters":[{"id":"suite","label":"Suite","options":[{"id":"libero_spatial","label":"LIBERO-Spatial","tasks":10},{"id":"libero_object","label":"LIBERO-Object","tasks":10},{"id":"libero_goal","label":"LIBERO-Goal","tasks":10},{"id":"libero_10","label":"LIBERO-10","tasks":10}]}],"slices":{}}]};
  display(snapshot, true);
  if (location.protocol === 'file:') return;

  async function refresh() {
    try {
      const response = await fetch('./benchmark-results.json', { cache: 'no-cache' });
      if (!response.ok) throw new Error(`HTTP ${response.status}`);
      const data = await response.json();
      if (!Array.isArray(data?.methods) || !data.methods.length ||
          !Array.isArray(data.benchmarks) || !data.benchmarks.some(benchmarkHasData)) {
        throw new Error('Invalid benchmark catalog');
      }
      // Keep keyboard focus, sorting and open details intact for unchanged results.
      display(JSON.stringify(data) === JSON.stringify(snapshot) ? snapshot : data, false);
    } catch (error) {
      display(snapshot, true);
      console.warn('Using saved benchmark results.', error);
    }
  }
  refresh();
})();
