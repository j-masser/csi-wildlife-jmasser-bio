/* CSI Wildlife teacher dashboard: live view of every student's progress and quiz answers. */
(function () {
  var C = window.CSI_CONFIG || {};
  var app = document.getElementById('app'), who = document.getElementById('who');
  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }
  function center(html) { app.innerHTML = '<div class="center">' + html + '</div>'; }

  if (!C.firebase || !C.firebase.apiKey || !window.firebase) {
    center('<h2>Firebase isn\'t set up yet</h2><p>Fill in <b>js/csi-config.js</b> with your Firebase settings (see FIREBASE-SETUP.md), then reload this page.</p>');
    return;
  }
  if (location.protocol === 'file:') {
    center('<h2>Open this page from your website</h2><p>The dashboard only works from the site\'s web address (for example on GitHub Pages), not from a folder on your computer.</p>');
    return;
  }

  firebase.initializeApp(C.firebase);
  var auth = firebase.auth(), db = firebase.firestore();
  if (C.emulator) { auth.useEmulator(C.emulator.auth); db.useEmulator(C.emulator.host, C.emulator.port); }
  var RAPID = C.rapidSeconds || 10;

  /* ---------- what's in the interactive ---------- */
  var TITLES = { "about": "About", "credits": "Credits", "glossary": "Glossary", "ivory-trade": "Ivory Trade", "one-case-solved": "Case One | Case Solved", "one-crime-scene": "Case One | The Crime Scene", "one-finding-a-match-b": "Case One | Finding a Match Continued", "one-finding-a-match": "Case One | Finding a Match", "one-frequency-primer-application": "Case One | Frequency Primer: Application", "one-frequency-primer-review": "Case One | Frequency Primer: Review", "one-frequency-primer-technique": "Case One | Frequency Primer: Technique", "one-frequency-primer": "Case One | Frequency Primer: Overview", "one-how-dna-profiling-works-application": "Case One | How DNA Profiling Works: Application", "one-how-dna-profiling-works-review": "Case One | How DNA Profiling Works: Review", "one-how-dna-profiling-works-technique": "Case One | How DNA Profiling Works: Technique", "one-how-dna-profiling-works": "Case One | How DNA Profiling Works: Background", "two-building-a-reference-map-application": "Case Two | Building a Reference Map: Application", "two-building-a-reference-map-review": "Case Two | Building a Reference Map: Review", "two-building-a-reference-map-technique": "Case Two | Building a Reference Map: Technique", "two-building-a-reference-map": "Case Two | Building a Reference Map: Background", "two-crime-scene": "Case Two | The Crime Scene", "two-finding-a-location-east-south": "Case Two | Finding a Location | Eliminating East or South", "two-finding-a-location-eliminated-2": "Case Two | Finding a Location | The Ivory Came from the East or South", "two-finding-a-location-eliminated": "Case Two | Finding a Location | The Ivory Came from the Savanna", "two-finding-a-location-forest-savanna": "Case Two | Finding a Location | Eliminating Forest or Savanna", "two-finding-a-location-north-east-south": "Case Two | Finding a Location | Eliminating North, East, or South", "two-finding-a-location": "Case Two | Finding a Location", "two-solved": "Case Two | Case Solved" };
  var PAGES = [
    'one-crime-scene', 'one-how-dna-profiling-works', 'one-how-dna-profiling-works-technique', 'one-how-dna-profiling-works-application',
    'one-how-dna-profiling-works-review', 'one-finding-a-match', 'one-finding-a-match-b', 'one-case-solved', 'one-frequency-primer',
    'one-frequency-primer-technique', 'one-frequency-primer-application', 'one-frequency-primer-review',
    'two-crime-scene', 'two-building-a-reference-map', 'two-building-a-reference-map-technique', 'two-building-a-reference-map-application',
    'two-building-a-reference-map-review', 'two-finding-a-location', 'two-finding-a-location-forest-savanna', 'two-finding-a-location-eliminated',
    'two-finding-a-location-north-east-south', 'two-finding-a-location-eliminated-2', 'two-finding-a-location-east-south', 'two-solved', 'ivory-trade'
  ];
  function letter(v) { return v ? String(v).toUpperCase() : '–'; }
  var QUIZZES = [
    { key: 'one-how-dna-profiling-works-review', name: 'DNA Profiling: Review', label: letter },
    { key: 'one-finding-a-match', name: 'Finding a Match (elephants 1–6)', label: function (v) { return v === 'n/a' ? 'No match' : '#' + v; } },
    { key: 'one-finding-a-match-b', name: 'Finding a Match (elephants 7–12)', label: function (v) { return v === 'n/a' ? 'No match' : '#' + (Number(v) + 6); } },
    { key: 'one-frequency-primer-review', name: 'Frequency Primer: Review', label: letter },
    { key: 'two-building-a-reference-map-review', name: 'Reference Map: Review', label: letter },
    { key: 'two-finding-a-location-forest-savanna', name: 'Forest or Savanna?', label: function (v) { return { 1: 'Forest', 2: 'Savanna' }[v] || v; } },
    { key: 'two-finding-a-location-north-east-south', name: 'North, East or South?', label: function (v) { return { 1: 'North', 2: 'East', 3: 'South' }[v] || v; } },
    { key: 'two-finding-a-location-east-south', name: 'East or South?', label: function (v) { return { 1: 'East', 2: 'South' }[v] || v; } }
  ];
  var RESULT = {
    first: ['first', 'First try'],
    retry: ['retry', 'Retried'],
    guess: ['guess', 'Likely guessing'],
    stuck: ['stuck', 'Not solved yet']
  };

  /* ---------- judging one quiz ---------- */
  function analyse(q) {
    var att = (q && q.attempts ? q.attempts.slice() : []).sort(function (a, b) { return a.at - b.at; });
    if (!att.length) return null;
    var solvedAt = -1;
    for (var i = 0; i < att.length; i++) if (att[i].ok) { solvedAt = i; break; }
    var upto = solvedAt >= 0 ? att.slice(0, solvedAt + 1) : att;
    var wrong = solvedAt >= 0 ? solvedAt : att.length;
    var gaps = [];
    for (var j = 1; j < upto.length; j++) gaps.push(Math.round((upto[j].at - upto[j - 1].at) / 1000));
    var rapid = gaps.filter(function (g) { return g < RAPID; }).length;
    // did they work through (almost) every choice?
    var triedMost = false, opts = q.options || {};
    Object.keys(opts).forEach(function (name) {
      var n = opts[name], seen = {};
      upto.forEach(function (a) { if (a.sel && a.sel[name] != null) seen[a.sel[name]] = 1; });
      if (n >= 3 && Object.keys(seen).length >= n - 1) triedMost = true;
    });
    var kind;
    if (att[0].ok) kind = 'first';
    else if (wrong >= 2 && (triedMost || rapid >= Math.max(1, Math.ceil(gaps.length / 2)))) kind = 'guess';
    else if (solvedAt < 0) kind = 'stuck';
    else kind = 'retry';
    var why = [];
    if (kind === 'guess') {
      if (rapid) why.push(rapid + ' answer' + (rapid > 1 ? 's' : '') + ' less than ' + RAPID + 's apart');
      if (triedMost) why.push('tried almost every choice');
    }
    return { att: att, solvedAt: solvedAt, tries: solvedAt >= 0 ? solvedAt + 1 : att.length, wrong: wrong, gaps: gaps,
             rapid: rapid, triedMost: triedMost, kind: kind, why: why, firstSecs: att[0].secs };
  }

  /* ---------- data (live) ---------- */
  var students = {}, quizzes = {}, ready = { s: false, q: false }, openUid = null;
  var state = { period: '', search: '', sort: 'name' };

  function startListening() {
    center('<p>Loading student data&hellip;</p>');
    db.collection('students').onSnapshot(function (snap) {
      snap.docChanges().forEach(function (ch) {
        if (ch.type === 'removed') delete students[ch.doc.id]; else students[ch.doc.id] = ch.doc.data({ serverTimestamps: 'estimate' });
      });
      ready.s = true; schedule();
    }, failed);
    db.collectionGroup('quizzes').onSnapshot(function (snap) {
      snap.docChanges().forEach(function (ch) {
        var uid = ch.doc.ref.parent.parent.id;
        quizzes[uid] = quizzes[uid] || {};
        if (ch.type === 'removed') delete quizzes[uid][ch.doc.id]; else quizzes[uid][ch.doc.id] = ch.doc.data();
      });
      ready.q = true; schedule();
    }, failed);
  }
  function failed(e) {
    center('<h2>Couldn\'t load student data</h2><p class="msg">' + esc(e && (e.code || e.message)) +
      '</p><p>Check that the security rules from <b>firestore.rules</b> are published, and that your email is in the <b>teachers</b> collection.</p>');
  }
  var timer = null;
  function schedule() { if (ready.s && ready.q && !timer) timer = setTimeout(function () { timer = null; render(); }, 250); }

  /* ---------- helpers ---------- */
  function toDate(t) { return t && t.toDate ? t.toDate() : (t ? new Date(t) : null); }
  function ago(t) {
    var d = toDate(t); if (!d) return '–';
    var s = (Date.now() - d.getTime()) / 1000;
    if (s < 90) return 'just now';
    if (s < 3600) return Math.round(s / 60) + ' min ago';
    if (s < 86400 && d.getDate() === new Date().getDate()) return 'today ' + d.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
    return d.toLocaleDateString([], { month: 'short', day: 'numeric' }) + ' ' + d.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
  }
  function mins(secs) { if (!secs) return '–'; return secs < 60 ? secs + 's' : Math.round(secs / 60) + ' min'; }
  function summary(uid) {
    var s = students[uid] || {}, v = s.visits || {}, q = quizzes[uid] || {};
    var visited = PAGES.filter(function (p) { return v[p]; }).length;
    var res = {}, counts = { first: 0, retry: 0, guess: 0, stuck: 0, answered: 0 };
    QUIZZES.forEach(function (z) {
      var a = analyse(q[z.key]); res[z.key] = a;
      if (a) { counts[a.kind]++; counts.answered++; }
    });
    var solved = s.solved || {};
    return { s: s, visited: visited, res: res, counts: counts, one: !!solved['case-one-solved'], two: !!solved['case-two-solved'], done: toDate(s.completed) };
  }

  /* ---------- render ---------- */
  function render() {
    var uids = Object.keys(students);
    var periods = {};
    uids.forEach(function (u) { if (students[u].period) periods[students[u].period] = 1; });
    var plist = Object.keys(periods).sort(function (a, b) { return a.localeCompare(b, undefined, { numeric: true }); });
    var list = uids.filter(function (u) {
      var s = students[u];
      if (state.period && s.period !== state.period) return false;
      if (state.search) {
        var t = ((s.name || '') + ' ' + (s.email || '')).toLowerCase();
        if (t.indexOf(state.search.toLowerCase()) < 0) return false;
      }
      return true;
    }).map(function (u) { var x = summary(u); x.uid = u; return x; });
    var sorters = {
      name: function (a, b) { return (a.s.name || '').localeCompare(b.s.name || ''); },
      active: function (a, b) { return (toDate(b.s.lastSeen) || 0) - (toDate(a.s.lastSeen) || 0); },
      progress: function (a, b) { return b.visited - a.visited; },
      done: function (a, b) { return (b.done || 0) - (a.done || 0) || (a.s.name || '').localeCompare(b.s.name || ''); },
      guess: function (a, b) { return b.counts.guess - a.counts.guess || (a.s.name || '').localeCompare(b.s.name || ''); },
      period: function (a, b) { return (a.s.period || '').localeCompare(b.s.period || '', undefined, { numeric: true }) || (a.s.name || '').localeCompare(b.s.name || ''); }
    };
    list.sort(sorters[state.sort] || sorters.name);

    var today = list.filter(function (x) { var d = toDate(x.s.lastSeen); return d && new Date().toDateString() === d.toDateString(); }).length;
    var html = '';
    html += '<div class="bar"><select id="period"><option value="">All classes</option>' + plist.map(function (p) {
      return '<option' + (p === state.period ? ' selected' : '') + '>' + esc(p) + '</option>'; }).join('') + '</select>' +
      '<input id="search" type="search" placeholder="Search name or email" value="' + esc(state.search) + '">' +
      '<button class="btn light" id="csv">Download spreadsheet (CSV)</button>' +
      '<span class="live">Live: updates as students work</span></div>';

    html += '<div class="cards">' +
      card(list.length, 'students' + (state.period ? ' in ' + esc(state.period) : '')) +
      card(today, 'active today') +
      card(list.filter(function (x) { return x.one; }).length, 'solved Case One') +
      card(list.filter(function (x) { return x.two; }).length, 'solved Case Two') +
      card(list.filter(function (x) { return x.done; }).length, 'finished the activity') +
      card(list.filter(function (x) { return x.counts.guess > 0; }).length, 'with likely guessing') + '</div>';

    html += '<h2>Students</h2><p class="hint">Click a student to see every answer they chose, in order, with the time between answers.</p>' +
      '<div class="legend"><span><span class="pill first">First try</span> right the first time</span>' +
      '<span><span class="pill retry">Retried</span> wrong at first, then fixed it</span>' +
      '<span><span class="pill guess">Likely guessing</span> 2+ wrong answers clicked quickly (under ' + RAPID + 's apart), or worked through almost every choice</span>' +
      '<span><span class="pill stuck">Not solved yet</span></span></div>';

    if (!list.length) {
      html += '<div class="card muted">No students yet. Students appear here after they sign in to the site for the first time.</div>';
    } else {
      html += '<div class="scroll"><table><thead><tr>' +
        th('name', 'Student') + th('period', 'Class') + th('active', 'Last active') + '<th>Now on</th>' + th('progress', 'Pages') +
        '<th>Case 1</th><th>Case 2</th>' + th('done', 'Finished') + '<th>Quizzes</th>' + th('guess', 'Guessing') + '</tr></thead><tbody>';
      list.forEach(function (x) {
        var c = x.counts, pct = Math.round(100 * x.visited / PAGES.length);
        html += '<tr class="student' + (openUid === x.uid ? ' open' : '') + '" data-uid="' + esc(x.uid) + '">' +
          '<td><b>' + esc(x.s.name || '(no name)') + '</b><span class="email">' + esc(x.s.email || '') + '</span></td>' +
          '<td>' + esc(x.s.period || '–') + '</td><td>' + ago(x.s.lastSeen) + '</td>' +
          '<td>' + esc(x.s.lastPageTitle || '–') + '</td>' +
          '<td><span class="prog"><i style="width:' + pct + '%"></i></span>' + x.visited + '/' + PAGES.length + '</td>' +
          '<td class="' + (x.one ? 'yes' : 'no') + '">' + (x.one ? '✓' : '–') + '</td>' +
          '<td class="' + (x.two ? 'yes' : 'no') + '">' + (x.two ? '✓' : '–') + '</td>' +
          '<td class="' + (x.done ? 'yes' : 'no') + '" title="' + (x.done ? esc(x.done.toLocaleString()) : '') + '">' + (x.done ? '✓ ' + x.done.toLocaleDateString(undefined, { month: 'short', day: 'numeric' }) : '–') + '</td>' +
          '<td>' + (c.answered ? c.first + ' of ' + c.answered + ' first try' : '<span class="none">none yet</span>') + '</td>' +
          '<td>' + (c.guess ? '<span class="pill guess">' + c.guess + ' quiz' + (c.guess > 1 ? 'zes' : '') + '</span>' : '<span class="none">–</span>') + '</td></tr>';
        if (openUid === x.uid) html += '<tr class="detail"><td colspan="10">' + detail(x) + '</td></tr>';
      });
      html += '</tbody></table></div>';
    }

    html += '<h2>Quiz overview</h2><p class="hint">How the class did on each question. A low first-try rate or lots of guessing can point to a concept to reteach.</p>' + overview(list);
    app.innerHTML = html;
    wire(list);
  }
  function card(n, l) { return '<div class="card"><div class="n">' + n + '</div><div class="l">' + l + '</div></div>'; }
  function th(key, label) { return '<th class="sortable" data-sort="' + key + '">' + label + (state.sort === key ? ' ▾' : '') + '</th>'; }

  function chipsFor(z, a) {
    var out = [];
    a.att.forEach(function (t, i) {
      if (i > 0) {
        var g = Math.round((t.at - a.att[i - 1].at) / 1000);
        out.push('<span class="gap' + (g < RAPID ? ' fast' : '') + '">' + g + 's</span>');
      }
      var names = Object.keys(t.sel || {}).sort();
      var text = names.map(function (n) {
        var v = z.label(t.sel[n]);
        return names.length > 1 ? 'Q' + n.replace(/\D/g, '') + ' ' + v : v;
      }).join(', ');
      out.push('<span class="chip ' + (t.ok ? 'ok' : 'bad') + '">' + (t.ok ? '✓ ' : '✗ ') + esc(text) + '</span>');
    });
    return '<div class="chips">' + out.join('') + '</div>';
  }

  function detail(x) {
    var h = '<b>Quiz answers</b> <span class="muted">(each box is one click on "Am I right?"; the grey numbers are the seconds between clicks)</span>' +
      '<table><thead><tr><th>Quiz</th><th>Result</th><th>Tries</th><th>First answer after</th><th>Answers in order</th></tr></thead><tbody>';
    QUIZZES.forEach(function (z) {
      var a = x.res[z.key];
      if (!a) { h += '<tr><td>' + esc(z.name) + '</td><td colspan="4" class="none">not answered</td></tr>'; return; }
      var r = RESULT[a.kind];
      h += '<tr><td>' + esc(z.name) + '</td><td><span class="pill ' + r[0] + '">' + r[1] + '</span>' +
        (a.why.length ? '<div class="muted" style="font-size:.8rem;margin-top:.2rem">' + esc(a.why.join('; ')) + '</div>' : '') + '</td>' +
        '<td>' + a.tries + '</td><td>' + (a.firstSecs != null ? (a.firstSecs < 1 ? 'under 1s' : mins(a.firstSecs)) + ' on the page' : '–') + '</td><td>' + chipsFor(z, a) + '</td></tr>';
    });
    h += '</tbody></table>';
    var v = x.s.visits || {};
    h += '<b>Pages</b> <span class="muted">(times visited, time spent)</span><div class="chips" style="margin:.4rem 0 1rem">' +
      PAGES.map(function (p) {
        var e = v[p];
        return '<span class="chip ' + (e ? 'ok' : '') + '" style="' + (e ? '' : 'border-color:#ddd;color:#aaa') + '">' +
          esc((e && e.title) || TITLES[p] || p) + (e ? ' · ' + (e.count || 1) + '× · ' + mins(e.secs) : '') + '</span>';
      }).join('') + '</div>' +
      '<button class="btn danger" data-del="' + esc(x.uid) + '">Delete this student\'s data</button>';
    return h;
  }

  function overview(list) {
    var h = '<div class="scroll"><table><thead><tr><th>Quiz</th><th>Answered</th><th>First try</th><th>Average tries</th><th>Likely guessing</th><th>Not solved yet</th><th>Most common wrong answer</th></tr></thead><tbody>';
    QUIZZES.forEach(function (z) {
      var n = 0, first = 0, tries = 0, guess = 0, stuck = 0, wrong = {};
      list.forEach(function (x) {
        var a = x.res[z.key]; if (!a) return;
        n++; tries += a.tries;
        if (a.kind === 'first') first++; if (a.kind === 'guess') guess++; if (a.kind === 'stuck') stuck++;
        if (!a.att[0].ok) {
          var t = a.att[0], k = Object.keys(t.sel || {}).sort().filter(function (nm) { return !(t.okq || {})[nm]; })
            .map(function (nm) { var v = z.label(t.sel[nm]); return Object.keys(t.sel).length > 1 ? 'Q' + nm.replace(/\D/g, '') + ' ' + v : v; }).join(', ');
          wrong[k] = (wrong[k] || 0) + 1;
        }
      });
      var top = Object.keys(wrong).sort(function (a, b) { return wrong[b] - wrong[a]; })[0];
      h += '<tr><td>' + esc(z.name) + '</td><td>' + n + '</td>' +
        '<td>' + (n ? Math.round(100 * first / n) + '%' : '–') + '</td>' +
        '<td>' + (n ? (tries / n).toFixed(1) : '–') + '</td>' +
        '<td>' + (guess ? '<span class="pill guess">' + guess + '</span>' : '0') + '</td>' +
        '<td>' + stuck + '</td><td>' + (top ? esc(top) + ' <span class="muted">(' + wrong[top] + ' student' + (wrong[top] > 1 ? 's' : '') + ' on first try)</span>' : '–') + '</td></tr>';
    });
    return h + '</tbody></table></div>';
  }

  function wire(list) {
    var p = document.getElementById('period');
    if (p) p.onchange = function () { state.period = p.value; openUid = null; render(); };
    var s = document.getElementById('search');
    if (s) s.oninput = function () {
      state.search = s.value; var pos = s.selectionStart; render();
      var n = document.getElementById('search'); n.focus(); try { n.setSelectionRange(pos, pos); } catch (e) {}
    };
    Array.prototype.forEach.call(document.querySelectorAll('th[data-sort]'), function (h) {
      h.onclick = function () { state.sort = h.getAttribute('data-sort'); render(); };
    });
    Array.prototype.forEach.call(document.querySelectorAll('tr.student'), function (r) {
      r.onclick = function () { var u = r.getAttribute('data-uid'); openUid = openUid === u ? null : u; render(); };
    });
    Array.prototype.forEach.call(document.querySelectorAll('[data-del]'), function (b) {
      b.onclick = function (ev) {
        ev.stopPropagation();
        var uid = b.getAttribute('data-del'), st = students[uid] || {};
        if (!confirm('Delete all saved progress for ' + (st.name || 'this student') + '? This can\'t be undone.\n\n(They can still sign in again and start over.)')) return;
        var ref = db.collection('students').doc(uid);
        ref.collection('quizzes').get().then(function (snap) {
          return Promise.all(snap.docs.map(function (d) { return d.ref.delete(); }));
        }).then(function () { return ref.delete(); }).then(function () { openUid = null; })
          .catch(function (e) { alert('Couldn\'t delete: ' + (e.code || e.message)); });
      };
    });
    var c = document.getElementById('csv');
    if (c) c.onclick = function () { downloadCsv(list); };
  }

  function downloadCsv(list) {
    var head = ['Name', 'Email', 'Class', 'Last active', 'Now on', 'Pages visited', 'Case One solved', 'Case Two solved', 'Finished'];
    QUIZZES.forEach(function (z) { head.push(z.name + ' - result', z.name + ' - tries'); });
    var rows = [head];
    list.forEach(function (x) {
      var d = toDate(x.s.lastSeen);
      var r = [x.s.name || '', x.s.email || '', x.s.period || '', d ? d.toLocaleString() : '', x.s.lastPageTitle || '',
               x.visited + '/' + PAGES.length, x.one ? 'yes' : 'no', x.two ? 'yes' : 'no', x.done ? x.done.toLocaleString() : 'no'];
      QUIZZES.forEach(function (z) { var a = x.res[z.key]; r.push(a ? RESULT[a.kind][1] : 'not answered', a ? a.tries : ''); });
      rows.push(r);
    });
    var csv = rows.map(function (r) {
      return r.map(function (v) { v = String(v); if (/^[=+\-@]/.test(v)) v = "'" + v; return '"' + v.replace(/"/g, '""') + '"'; }).join(',');
    }).join('\r\n');
    var a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob(['﻿' + csv], { type: 'text/csv' }));
    a.download = 'csi-wildlife-progress-' + new Date().toISOString().slice(0, 10) + '.csv';
    document.body.appendChild(a); a.click(); a.remove();
  }

  /* ---------- sign-in ---------- */
  function signInScreen(msg) {
    var pw = (C.signInMethods || []).indexOf('password') >= 0;
    center('<h2>Teacher sign-in</h2><p>Sign in with the account you listed as a teacher in Firebase.</p>' +
      '<button class="btn" id="g" style="width:100%;padding:.8rem">Sign in with Google</button>' +
      (pw ? '<form id="pwf" style="margin-top:1rem"><input name="e" type="email" placeholder="Email" required style="width:100%;padding:.6rem;margin:.3rem 0">' +
            '<input name="p" type="password" placeholder="Password" required style="width:100%;padding:.6rem;margin:.3rem 0">' +
            '<button class="btn light" style="width:100%">Sign in with email</button></form>' : '') +
      '<p class="msg" id="m">' + esc(msg || '') + '</p>');
    document.getElementById('g').onclick = function () {
      var p = new firebase.auth.GoogleAuthProvider(); p.setCustomParameters({ prompt: 'select_account' });
      auth.signInWithPopup(p).catch(function (e) {
        if (e && e.code === 'auth/popup-blocked') return auth.signInWithRedirect(p);
        if (e && e.code !== 'auth/popup-closed-by-user') document.getElementById('m').textContent = e.code || e.message;
      });
    };
    var f = document.getElementById('pwf');
    if (f) f.onsubmit = function (ev) {
      ev.preventDefault();
      auth.signInWithEmailAndPassword(f.e.value.trim(), f.p.value).catch(function (e) { document.getElementById('m').textContent = e.code || e.message; });
    };
  }

  auth.onAuthStateChanged(function (u) {
    who.innerHTML = '';
    if (!u) { signInScreen(); return; }
    who.innerHTML = esc(u.email) + ' <button id="out">Sign out</button>';
    document.getElementById('out').onclick = function () { auth.signOut().then(function () { location.reload(); }); };
    var email = (u.email || '').toLowerCase();
    db.collection('teachers').doc(email).get().then(function (d) {
      if (!d.exists) throw { code: 'not-teacher' };
      if (!u.emailVerified) throw { code: 'not-verified' };
      startListening();
    }).catch(function (e) {
      var code = e && e.code;
      if (code === 'not-verified') {
        center('<h2>Email not verified</h2><p>Teachers need to sign in with Google (or a verified email) to see student data.</p>');
        return;
      }
      center('<h2>This account isn\'t set up as a teacher</h2><p>Signed in as <b>' + esc(u.email) + '</b>.</p>' +
        '<p>In the Firebase console, open <b>Firestore Database</b>, start a collection called <b>teachers</b>, and add a document whose <b>Document ID</b> is <b>' +
        esc(email) + '</b> (any field, e.g. name). Then reload this page.</p>' +
        (code && code !== 'not-teacher' ? '<p class="msg">' + esc(code) + '</p>' : ''));
    });
  });
})();
