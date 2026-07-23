(function () {
  'use strict';

  var STORE_KEY = 'ieltsVocabProgress_v1';
  var REG = window.DICT_REGISTRY || {};
  var CAT_ORDER = ['出国考试', '国内考试', '通用与专业', '其他'];
  var DICT_SEQ = [
    'core', 'full', 'listening', 'toefl', 'gre', 'gmat', 'sat',
    'cet4', 'cet6', 'kaoyan', 'level4', 'gaokao', 'bec', 'it'
  ];
  var DICT_ORDER = DICT_SEQ.filter(function (id) { return REG[id]; });
  Object.keys(REG).forEach(function (id) { if (DICT_ORDER.indexOf(id) < 0) DICT_ORDER.push(id); });

  /* ---------- state ---------- */
  var state = {
    dict: 'core',
    filter: 'all',
    mode: 'learn',
    shuffle: false,
    hideDef: false,
    order: [],
    pos: 0,
    session: { right: 0, wrong: 0 },
    listLimit: 100,
    search: '',
    revealed: false,
    answered: false,
    listSel: 0,
    listRows: []
  };

  var progress = loadProgress();

  function loadProgress() {
    try {
      var raw = localStorage.getItem(STORE_KEY);
      if (raw) return JSON.parse(raw);
    } catch (e) {}
    return { marks: {}, ui: {} };
  }
  function saveProgress() {
    progress.ui = { dict: state.dict, filter: state.filter, pos: state.pos, hideDef: state.hideDef };
    try { localStorage.setItem(STORE_KEY, JSON.stringify(progress)); } catch (e) {}
  }
  function markOf(word) {
    var m = progress.marks[state.dict];
    return m ? m[word] : undefined; // 1=known 0=unknown undefined=new
  }
  function setMark(word, v) {
    if (!progress.marks[state.dict]) progress.marks[state.dict] = {};
    progress.marks[state.dict][word] = v;
    saveProgress();
    renderStat();
  }

  function words() { return (REG[state.dict] && REG[state.dict].words) || []; }

  /* ---------- order / filter ---------- */
  function buildOrder() {
    var ws = words(), idx = [];
    for (var i = 0; i < ws.length; i++) {
      var mk = markOf(ws[i].w);
      if (state.filter === 'all' ||
          (state.filter === 'new' && mk === undefined) ||
          (state.filter === 'unknown' && mk === 0) ||
          (state.filter === 'known' && mk === 1)) idx.push(i);
    }
    if (state.shuffle) {
      for (var j = idx.length - 1; j > 0; j--) {
        var k = Math.floor(Math.random() * (j + 1));
        var t = idx[j]; idx[j] = idx[k]; idx[k] = t;
      }
    }
    state.order = idx;
    if (state.pos >= idx.length) state.pos = 0;
  }
  function current() {
    if (!state.order.length) return null;
    return words()[state.order[state.pos]];
  }

  /* ---------- def parsing ---------- */
  var POS_RE = /^(n|v|vt|vi|a|ad|adj|adv|prep|conj|pron|art|num|aux|int|abbr|link-v|modal v|phr)\s*[\.．]/i;
  function defLines(entry) {
    return entry.d.map(function (t) {
      var m = t.match(POS_RE);
      if (m) return { pos: m[0].replace(/[\s．]/g, '').replace(/\.?$/, '.'), text: t.slice(m[0].length).trim() };
      return { pos: '', text: t };
    });
  }

  /* ---------- dom ---------- */
  function $(id) { return document.getElementById(id); }
  var el = {
    dictSelect: $('dictSelect'), filterSelect: $('filterSelect'), shuffleChk: $('shuffleChk'),
    statText: $('statText'), tabLearn: $('tabLearn'), tabDictate: $('tabDictate'), tabList: $('tabList'),
    menuBtn: $('menuBtn'), menuPanel: $('menuPanel'),
    helpBtn: $('helpBtn'), helpOverlay: $('helpOverlay'), helpClose: $('helpClose'),
    exportBtn: $('exportBtn'), importBtn: $('importBtn'), importFile: $('importFile'), resetBtn: $('resetBtn'),
    learnView: $('learnView'), dictateView: $('dictateView'), listView: $('listView'), emptyView: $('emptyView'),
    learnWord: $('learnWord'), learnPhonetic: $('learnPhonetic'), learnDefs: $('learnDefs'),
    learnPos: $('learnPos'), learnCounter: $('learnCounter'), hideDefChk: $('hideDefChk'),
    btnKnown: $('btnKnown'), btnUnknown: $('btnUnknown'), btnPrev: $('btnPrev'), btnNext: $('btnNext'),
    dictateDefs: $('dictateDefs'), dictatePhonetic: $('dictatePhonetic'), dictateInput: $('dictateInput'),
    dictateResult: $('dictateResult'), dictateCounter: $('dictateCounter'), dictateScore: $('dictateScore'),
    btnSubmit: $('btnSubmit'), btnSkip: $('btnSkip'), btnHint: $('btnHint'),
    searchInput: $('searchInput'), wordList: $('wordList'), loadMoreBtn: $('loadMoreBtn')
  };

  function esc(s) {
    return String(s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }

  /* ---------- render ---------- */
  function renderStat() {
    var ws = words(), known = 0, unknown = 0;
    var m = progress.marks[state.dict] || {};
    for (var i = 0; i < ws.length; i++) {
      if (m[ws[i].w] === 1) known++;
      else if (m[ws[i].w] === 0) unknown++;
    }
    el.statText.textContent = '已掌握 ' + known + ' / ' + ws.length;
  }

  function show(viewId) {
    ['learnView', 'dictateView', 'listView', 'emptyView'].forEach(function (v) {
      el[v].classList.toggle('hidden', v !== viewId);
    });
  }

  function render() {
    el.tabLearn.classList.toggle('active', state.mode === 'learn');
    el.tabDictate.classList.toggle('active', state.mode === 'dictate');
    el.tabList.classList.toggle('active', state.mode === 'list');
    renderStat();

    if (state.mode === 'list') { renderList(); show('listView'); return; }
    if (!state.order.length) { show('emptyView'); return; }
    if (state.mode === 'learn') { renderLearn(); show('learnView'); }
    else { renderDictate(); show('dictateView'); }
  }

  function renderLearn() {
    var w = current(); if (!w) return;
    el.learnWord.textContent = w.w;
    el.learnPhonetic.textContent = w.p ? '/' + w.p + '/' : '';
    var lines = defLines(w);
    el.learnDefs.innerHTML = lines.map(function (l) {
      return '<div class="def-line">' + (l.pos ? '<span class="pos">' + esc(l.pos) + '</span>' : '') + esc(l.text) + '</div>';
    }).join('');
    el.learnDefs.classList.toggle('masked', state.hideDef && !state.revealed);
    var mk = markOf(w.w);
    el.learnPos.textContent = mk === 1 ? '已掌握' : mk === 0 ? '未掌握' : '';
    el.learnCounter.textContent = (state.pos + 1) + ' / ' + state.order.length;
  }

  function renderDictate() {
    var w = current(); if (!w) return;
    var lines = defLines(w);
    el.dictateDefs.innerHTML = lines.map(function (l) {
      return '<div class="def-line">' + (l.pos ? '<span class="pos">' + esc(l.pos) + '</span>' : '') + esc(l.text) + '</div>';
    }).join('');
    el.dictatePhonetic.textContent = w.p ? '/' + w.p + '/' : '';
    el.dictateCounter.textContent = (state.pos + 1) + ' / ' + state.order.length;
    var total = state.session.right + state.session.wrong;
    el.dictateScore.textContent = total ? '正确率 ' + Math.round(state.session.right / total * 100) + '%' : '';
    el.dictateResult.innerHTML = '';
    el.dictateInput.value = '';
    el.dictateInput.disabled = false;
    state.answered = false;
    el.dictateInput.focus();
  }

  /* ---------- dictation check ---------- */
  function checkAnswer() {
    var w = current(); if (!w || state.answered) return;
    var input = el.dictateInput.value.trim();
    if (!input) return;
    var ans = w.w;
    var a = input.toLowerCase(), b = ans.toLowerCase();

    if (a === b) {
      state.session.right++;
      state.answered = true;
      setMark(ans, 1);
      el.dictateResult.innerHTML = '<div class="ok-mark">✓</div><div class="msg">正确</div>';
      el.dictateInput.disabled = true;
      setTimeout(function () { next(); }, 650);
      return;
    }

    state.session.wrong++;
    state.answered = true;
    setMark(ans, 0);

    var html = '<div class="diff">', firstBad = -1, n = Math.max(a.length, b.length);
    for (var i = 0; i < n; i++) {
      var ci = input[i], cb = ans[i];
      if (ci !== undefined && cb !== undefined && ci.toLowerCase() === cb.toLowerCase()) {
        html += '<span class="ch-ok">' + esc(ci) + '</span>';
      } else if (ci !== undefined) {
        html += '<span class="ch-bad">' + esc(ci) + '</span>';
        if (firstBad < 0) firstBad = i;
      } else {
        html += '<span class="ch-miss">' + esc(cb) + '</span>';
        if (firstBad < 0) firstBad = i;
      }
    }
    html += '</div>';
    var msg;
    if (input.length < ans.length && ans.toLowerCase().indexOf(a) === 0) {
      msg = '拼写不完整，缺少后面 ' + (ans.length - input.length) + ' 个字母';
    } else if (firstBad >= 0 && firstBad < ans.length) {
      msg = '第 ' + (firstBad + 1) + ' 个字母有误，应为 “' + ans[firstBad] + '”';
    } else {
      msg = '多输入了 ' + (input.length - ans.length) + ' 个字母';
    }
    html += '<div class="msg">' + esc(msg) + '　正确拼写：<span class="answer-word">' + esc(ans) + '</span></div>';
    el.dictateResult.innerHTML = html;
    el.dictateInput.select();
  }

  /* ---------- nav ---------- */
  function next() {
    if (!state.order.length) return;
    state.pos = (state.pos + 1) % state.order.length;
    state.revealed = false;
    saveProgress();
    render();
  }
  function prev() {
    if (!state.order.length) return;
    state.pos = (state.pos - 1 + state.order.length) % state.order.length;
    state.revealed = false;
    saveProgress();
    render();
  }

  /* ---------- list ---------- */
  function renderList() {
    var ws = words();
    var q = state.search.toLowerCase();
    var m = progress.marks[state.dict] || {};
    var rows = [], count = 0, visible = [];
    for (var i = 0; i < ws.length; i++) {
      var w = ws[i];
      var mk = m[w.w];
      if (state.filter === 'new' && mk !== undefined) continue;
      if (state.filter === 'unknown' && mk !== 0) continue;
      if (state.filter === 'known' && mk !== 1) continue;
      if (q && w.w.toLowerCase().indexOf(q) < 0 && w.d.join(' ').toLowerCase().indexOf(q) < 0) continue;
      count++;
      if (rows.length < state.listLimit) {
        visible.push(w);
        var idx = visible.length - 1;
        var markTxt = mk === 1 ? '已掌握' : mk === 0 ? '未掌握' : '—';
        rows.push('<div class="wl-row' + (idx === state.listSel ? ' sel' : '') + '" data-w="' + esc(w.w) + '" data-idx="' + idx + '">' +
          '<span class="wl-word">' + esc(w.w) + '</span>' +
          '<span class="wl-phone">' + (w.p ? '/' + esc(w.p) + '/' : '') + '</span>' +
          '<span class="wl-def">' + esc(w.d.join('；')) + '</span>' +
          '<span class="wl-mark' + (mk === 1 ? ' known' : '') + '">' + markTxt + '</span></div>');
      }
    }
    state.listRows = visible;
    if (state.listSel >= visible.length) state.listSel = Math.max(0, visible.length - 1);
    el.wordList.innerHTML = rows.join('') || '<div class="wl-row"><span class="wl-def">无匹配结果</span></div>';
    el.loadMoreBtn.classList.toggle('hidden', count <= state.listLimit);
    el.loadMoreBtn.textContent = '加载更多（共 ' + count + ' 条，已显示 ' + Math.min(count, state.listLimit) + ' 条）';
  }

  function moveListSel(delta) {
    if (!state.listRows.length) return;
    state.listSel = Math.min(state.listRows.length - 1, Math.max(0, state.listSel + delta));
    renderList();
    var row = el.wordList.querySelector('.wl-row.sel');
    if (row) row.scrollIntoView({ block: 'nearest' });
  }
  function toggleSelMark() {
    var w = state.listRows[state.listSel];
    if (!w) return;
    setMark(w.w, markOf(w.w) === 1 ? 0 : 1);
    renderList();
  }

  /* ---------- export / import ---------- */
  function doExport() {
    var blob = new Blob([JSON.stringify({ app: 'ielts-vocab', time: new Date().toISOString(), marks: progress.marks }, null, 1)], { type: 'application/json' });
    var a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = 'vocab-progress-' + new Date().toISOString().slice(0, 10) + '.json';
    a.click();
    URL.revokeObjectURL(a.href);
  }
  function doImport(file) {
    var reader = new FileReader();
    reader.onload = function () {
      try {
        var data = JSON.parse(reader.result);
        if (!data.marks) throw new Error('bad');
        Object.keys(data.marks).forEach(function (dictId) {
          if (!progress.marks[dictId]) progress.marks[dictId] = {};
          Object.assign(progress.marks[dictId], data.marks[dictId]);
        });
        saveProgress();
        buildOrder();
        render();
        alert('导入成功');
      } catch (e) { alert('文件格式不正确'); }
    };
    reader.readAsText(file);
  }

  /* ---------- init ui ---------- */
  function initDictSelect() {
    var groups = {};
    DICT_ORDER.forEach(function (id) {
      var m = REG[id].meta;
      var cat = m.cat || '其他';
      (groups[cat] = groups[cat] || []).push(id);
    });
    var cats = CAT_ORDER.filter(function (c) { return groups[c]; });
    Object.keys(groups).forEach(function (c) { if (cats.indexOf(c) < 0) cats.push(c); });
    el.dictSelect.innerHTML = cats.map(function (c) {
      var opts = groups[c].map(function (id) {
        var m = REG[id].meta;
        return '<option value="' + id + '">' + esc(m.name) + '（' + m.count + '）</option>';
      }).join('');
      return '<optgroup label="' + esc(c) + '">' + opts + '</optgroup>';
    }).join('');
  }

  function switchMode(m) {
    if (document.activeElement && document.activeElement.blur) document.activeElement.blur();
    state.mode = m;
    state.session = { right: 0, wrong: 0 };
    buildOrder();
    render();
  }

  var MODE_ORDER = ['learn', 'dictate', 'list'];
  function cycleMode(dir) {
    var i = MODE_ORDER.indexOf(state.mode);
    switchMode(MODE_ORDER[(i + dir + MODE_ORDER.length) % MODE_ORDER.length]);
  }
  function cycleDict(dir) {
    var ids = DICT_ORDER.filter(function (id) { return REG[id]; });
    var i = ids.indexOf(state.dict);
    state.dict = ids[(i + dir + ids.length) % ids.length];
    state.pos = 0; state.listSel = 0;
    el.dictSelect.value = state.dict;
    buildOrder(); saveProgress(); render();
  }
  var FILTER_ORDER = ['all', 'new', 'unknown', 'known'];
  function cycleFilter(dir) {
    var i = FILTER_ORDER.indexOf(state.filter);
    state.filter = FILTER_ORDER[(i + dir + FILTER_ORDER.length) % FILTER_ORDER.length];
    state.pos = 0; state.listSel = 0;
    el.filterSelect.value = state.filter;
    buildOrder(); saveProgress(); render();
  }
  function toggleShuffle() {
    state.shuffle = !state.shuffle;
    el.shuffleChk.checked = state.shuffle;
    state.pos = 0; buildOrder(); render();
  }
  function toggleHideDef() {
    state.hideDef = !state.hideDef;
    el.hideDefChk.checked = state.hideDef;
    state.revealed = false; saveProgress(); render();
  }
  function toggleHelp(force) {
    var showIt = typeof force === 'boolean' ? force : el.helpOverlay.classList.contains('hidden');
    el.helpOverlay.classList.toggle('hidden', !showIt);
  }

  /* ---------- events ---------- */
  el.dictSelect.addEventListener('change', function () {
    state.dict = this.value; state.pos = 0; buildOrder(); saveProgress(); render();
  });
  el.filterSelect.addEventListener('change', function () {
    state.filter = this.value; state.pos = 0; buildOrder(); saveProgress(); render();
  });
  el.shuffleChk.addEventListener('change', function () {
    state.shuffle = this.checked; state.pos = 0; buildOrder(); render();
  });
  el.hideDefChk.addEventListener('change', function () {
    state.hideDef = this.checked; state.revealed = false; saveProgress(); render();
  });
  el.tabLearn.addEventListener('click', function () { switchMode('learn'); });
  el.tabDictate.addEventListener('click', function () { switchMode('dictate'); });
  el.tabList.addEventListener('click', function () { switchMode('list'); });

  el.menuBtn.addEventListener('click', function () { el.menuPanel.classList.toggle('hidden'); });
  el.helpBtn.addEventListener('click', function () { toggleHelp(); });
  el.helpClose.addEventListener('click', function () { toggleHelp(false); });
  el.helpOverlay.addEventListener('click', function (e) { if (e.target === el.helpOverlay) toggleHelp(false); });
  el.exportBtn.addEventListener('click', doExport);
  el.importBtn.addEventListener('click', function () { el.importFile.click(); });
  el.importFile.addEventListener('change', function () { if (this.files[0]) doImport(this.files[0]); this.value = ''; });
  el.resetBtn.addEventListener('click', function () {
    if (confirm('确定清空「' + REG[state.dict].meta.name + '」的全部标记进度？')) {
      progress.marks[state.dict] = {};
      saveProgress(); buildOrder(); render();
    }
  });

  el.btnKnown.addEventListener('click', function () { var w = current(); if (w) { setMark(w.w, 1); next(); } });
  el.btnUnknown.addEventListener('click', function () { var w = current(); if (w) { setMark(w.w, 0); next(); } });
  el.btnPrev.addEventListener('click', prev);
  el.btnNext.addEventListener('click', next);
  el.learnDefs.addEventListener('click', function () {
    if (state.hideDef && !state.revealed) { state.revealed = true; renderLearn(); }
  });

  el.btnSubmit.addEventListener('click', function () { state.answered ? next() : checkAnswer(); });
  el.btnSkip.addEventListener('click', function () {
    var w = current(); if (w && !state.answered) { setMark(w.w, 0); state.session.wrong++; }
    next();
  });
  el.btnHint.addEventListener('click', function () {
    var w = current();
    if (w && !state.answered) {
      el.dictateResult.innerHTML = '<div class="msg">首字母：<span class="answer-word">' + esc(w.w[0]) + '</span>　共 ' + w.w.length + ' 个字母</div>';
      el.dictateInput.focus();
    }
  });
  el.dictateInput.addEventListener('keydown', function (e) {
    if (e.key === 'Tab') { e.preventDefault(); cycleMode(e.shiftKey ? -1 : 1); return; }
    if (e.key === 'Enter') {
      e.preventDefault();
      if (state.answered) { next(); }
      else if (!this.value.trim()) { el.btnHint.click(); }
      else { checkAnswer(); }
    }
    else if (e.key === 'Escape') { e.preventDefault(); el.btnSkip.click(); }
    else if (e.key === 'ArrowRight' && (e.ctrlKey || e.altKey || state.answered)) { e.preventDefault(); next(); }
    else if (e.key === 'ArrowLeft' && (e.ctrlKey || e.altKey || state.answered)) { e.preventDefault(); prev(); }
  });

  el.searchInput.addEventListener('input', function () {
    state.search = this.value.trim(); state.listLimit = 100; state.listSel = 0; renderList();
  });
  el.searchInput.addEventListener('keydown', function (e) {
    if (e.key === 'ArrowDown') { e.preventDefault(); moveListSel(1); }
    else if (e.key === 'ArrowUp') { e.preventDefault(); moveListSel(-1); }
    else if (e.key === 'Enter') { e.preventDefault(); toggleSelMark(); }
    else if (e.key === 'Escape') {
      e.preventDefault();
      if (this.value) { this.value = ''; state.search = ''; renderList(); }
      else { this.blur(); }
    }
  });
  el.loadMoreBtn.addEventListener('click', function () { state.listLimit += 200; renderList(); });
  el.wordList.addEventListener('click', function (e) {
    var row = e.target.closest('.wl-row');
    if (!row || !row.dataset.w) return;
    var w = row.dataset.w;
    var mk = markOf(w);
    setMark(w, mk === 1 ? 0 : 1);
    renderList();
  });

  document.addEventListener('keydown', function (e) {
    if (e.metaKey || e.ctrlKey || e.altKey) return;

    // help overlay open: only Esc / ? close it
    if (!el.helpOverlay.classList.contains('hidden')) {
      if (e.key === 'Escape' || e.key === '?') { e.preventDefault(); toggleHelp(false); }
      return;
    }
    if (e.key === '?') { e.preventDefault(); toggleHelp(true); return; }

    var inText = e.target.tagName === 'INPUT' && e.target.type === 'text';

    // '/' focuses the list search box from anywhere
    if (e.key === '/' && !inText) {
      e.preventDefault();
      if (state.mode !== 'list') switchMode('list');
      el.searchInput.focus();
      return;
    }

    // dedicated text inputs handle their own keys (search box, dictation box)
    if (inText) return;

    // ---- global shortcuts (non-input) ----
    if (e.key === 'Tab') { e.preventDefault(); cycleMode(e.shiftKey ? -1 : 1); return; }
    if (e.key === '[') { e.preventDefault(); cycleDict(-1); return; }
    if (e.key === ']') { e.preventDefault(); cycleDict(1); return; }
    if (e.key === 'f' || e.key === 'F') { e.preventDefault(); cycleFilter(1); return; }
    if (e.key === 's' || e.key === 'S') { e.preventDefault(); toggleShuffle(); return; }

    if (state.mode === 'learn') {
      if (e.key === 'ArrowRight') { next(); }
      else if (e.key === 'ArrowLeft') { prev(); }
      else if (e.key === '1') { var w1 = current(); if (w1) { setMark(w1.w, 0); next(); } }
      else if (e.key === '2') { var w2 = current(); if (w2) { setMark(w2.w, 1); next(); } }
      else if (e.key === 'h' || e.key === 'H') { e.preventDefault(); toggleHideDef(); }
      else if (e.key === ' ') { e.preventDefault(); if (state.hideDef && !state.revealed) { state.revealed = true; renderLearn(); } }
    } else if (state.mode === 'list') {
      if (e.key === 'ArrowDown') { e.preventDefault(); moveListSel(1); }
      else if (e.key === 'ArrowUp') { e.preventDefault(); moveListSel(-1); }
      else if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); toggleSelMark(); }
    }
  });

  /* ---------- boot ---------- */
  (function boot() {
    initDictSelect();
    var ui = progress.ui || {};
    if (ui.dict && REG[ui.dict]) state.dict = ui.dict;
    if (ui.filter) state.filter = ui.filter;
    if (ui.hideDef) state.hideDef = true;
    el.dictSelect.value = state.dict;
    el.filterSelect.value = state.filter;
    el.hideDefChk.checked = state.hideDef;
    buildOrder();
    if (typeof ui.pos === 'number' && ui.pos < state.order.length) state.pos = ui.pos;
    render();
  })();
})();
