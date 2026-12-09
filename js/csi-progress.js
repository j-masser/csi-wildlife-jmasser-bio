/* CSI Wildlife: student sign-in and progress tracking (Firebase).
   - Students sign in (Google and/or email + password, see js/csi-config.js).
   - Saves which pages they visit, time on each page, and every quiz answer.
   - Restores "case solved" unlocks on any device, and offers "continue where
     you left off" on the home page.
   Does nothing until js/csi-config.js has Firebase settings, and nothing when
   the site is opened straight from a folder (file://). */
(function () {
  var C = window.CSI_CONFIG || {};
  if (!C.firebase || !C.firebase.apiKey || location.protocol === 'file:' || !window.firebase) return;

  firebase.initializeApp(C.firebase);
  var auth = firebase.auth();
  var db = firebase.firestore();
  if (C.emulator) {
    auth.useEmulator(C.emulator.auth);
    db.useEmulator(C.emulator.host, C.emulator.port);
  }
  try { db.enablePersistence({ synchronizeTabs: true }).catch(function () {}); } catch (e) {}
  var FV = firebase.firestore.FieldValue;

  var methods = (C.signInMethods && C.signInMethods.length) ? C.signInMethods : ['google'];
  var domains = (C.allowedEmailDomains || []).map(function (d) { return String(d).toLowerCase().replace(/^@/, ''); });
  var periods = C.classPeriods || [];
  var pageKey = (location.pathname.split('/').pop() || 'index.html').replace(/\.html$/, '') || 'index';
  var pageTitle = (document.title || '').replace(/^CSI Wildlife\s*\|\s*/, '') || 'Home';
  var utilityPages = { index: 1, about: 1, glossary: 1, credits: 1, done: 1 };
  var loadedAt = Date.now();
  var user = null, ref = null, profile = null, queued = [], teacherMode = false;

  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }
  function el(html) { var d = document.createElement('div'); d.innerHTML = html.trim(); return d.firstChild; }
  function domainOk(email) {
    if (!domains.length) return true;
    var d = String(email || '').toLowerCase().split('@')[1] || '';
    return domains.indexOf(d) >= 0;
  }

  /* ---------- styles ---------- */
  var css =
    '.csi-overlay{position:fixed;inset:0;z-index:100000;background:rgba(20,16,12,.82);display:flex;align-items:center;justify-content:center;padding:1rem;font-family:Raleway,Helvetica,Arial,sans-serif}' +
    '.csi-card{background:#f4f3f0;color:#333;max-width:420px;width:100%;border-radius:10px;padding:1.6rem 1.6rem 1.3rem;box-shadow:0 10px 40px rgba(0,0,0,.4);text-align:center}' +
    '.csi-card h2{margin:0 0 .3rem;font-size:1.6rem;color:#5a4030;letter-spacing:.03em}' +
    '.csi-card p{margin:.4rem 0 1rem;line-height:1.45;font-size:.98rem}' +
    '.csi-btn{display:block;width:100%;box-sizing:border-box;margin:.45rem 0;padding:.75rem 1rem;border:0;border-radius:6px;background:#735339;color:#fff;font:600 1rem Raleway,Helvetica,Arial,sans-serif;cursor:pointer}' +
    '.csi-btn:hover{background:#5a4030}.csi-btn.light{background:#fff;color:#333;border:1px solid #bbb}.csi-btn.light:hover{background:#eee}' +
    '.csi-card input,.csi-card select{display:block;width:100%;box-sizing:border-box;margin:.35rem 0;padding:.65rem;border:1px solid #bbb;border-radius:6px;font:1rem Raleway,Helvetica,Arial,sans-serif;background:#fff}' +
    '.csi-err{color:#b3261e;font-size:.92rem;min-height:1.2em;margin:.4rem 0 0}' +
    '.csi-link{background:none;border:0;color:#735339;text-decoration:underline;cursor:pointer;font:inherit;font-size:.9rem;padding:.2rem}' +
    '.csi-or{margin:.8rem 0 .3rem;color:#888;font-size:.85rem}' +
    '.csi-badge{position:fixed;left:10px;bottom:10px;z-index:9999;background:rgba(43,43,43,.92);color:#e8e2d9;border-radius:18px;padding:.35rem .8rem;font:500 .8rem Raleway,Helvetica,Arial,sans-serif;max-width:70vw;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}' +
    '.csi-badge button{background:none;border:0;color:#d9b88f;cursor:pointer;font:inherit;text-decoration:underline;padding:0 0 0 .4rem}' +
    '.csi-badge.teacher{background:rgba(115,83,57,.95)}' +
    '.csi-continue{position:fixed;left:50%;transform:translateX(-50%);bottom:70px;z-index:9998;background:#f4f3f0;color:#333;border-radius:10px;box-shadow:0 6px 24px rgba(0,0,0,.45);padding:.9rem 1.1rem;font-family:Raleway,Helvetica,Arial,sans-serif;display:flex;align-items:center;gap:1rem;max-width:92vw}' +
    '.csi-continue a{background:#735339;color:#fff;text-decoration:none;padding:.55rem .9rem;border-radius:6px;font-weight:600;white-space:nowrap}' +
    '.csi-continue .x{background:none;border:0;font-size:1.3rem;color:#888;cursor:pointer}';
  var st = document.createElement('style');
  st.textContent = css;
  document.head.appendChild(st);

  /* ---------- sign-in screen ---------- */
  var overlay = null;
  function closeOverlay() { if (overlay) { overlay.remove(); overlay = null; } }
  function showOverlay(card) {
    closeOverlay();
    overlay = el('<div class="csi-overlay" role="dialog" aria-modal="true"></div>');
    overlay.appendChild(card);
    document.body.appendChild(overlay);
    return card;
  }
  function errorText(e) {
    var c = (e && e.code) || '';
    var m = {
      'auth/popup-closed-by-user': '',
      'auth/cancelled-popup-request': '',
      'auth/unauthorized-domain': 'This website address isn\'t approved in Firebase yet. (Teacher: add it under Authentication → Settings → Authorized domains.)',
      'auth/network-request-failed': 'Can\'t reach the sign-in service. Check your internet connection, or the school filter may be blocking it.',
      'auth/invalid-email': 'That doesn\'t look like an email address.',
      'auth/user-not-found': 'Wrong email or password.',
      'auth/wrong-password': 'Wrong email or password.',
      'auth/invalid-credential': 'Wrong email or password.',
      'auth/invalid-login-credentials': 'Wrong email or password.',
      'auth/email-already-in-use': 'An account with that email already exists. Choose "I already have an account".',
      'auth/weak-password': 'Please choose a password with at least 6 characters.',
      'auth/too-many-requests': 'Too many tries. Wait a minute and try again.',
      'auth/operation-not-allowed': 'This sign-in method isn\'t switched on in Firebase yet. Ask your teacher.',
      'auth/admin-restricted-operation': 'Your school account isn\'t allowed to sign in here yet. Ask your teacher.'
    };
    if (c in m) return m[c];
    return 'Sign-in didn\'t work (' + (c || (e && e.message) || 'unknown error') + ').';
  }

  function signInCard(message) {
    var hasGoogle = methods.indexOf('google') >= 0, hasPw = methods.indexOf('password') >= 0;
    var html = '<div class="csi-card"><h2>CSI Wildlife</h2>' +
      '<p>' + (message ? esc(message) : 'Sign in to start. Your progress is saved, so you can pick up where you left off on any computer.') + '</p>';
    var googleBtn = hasGoogle ? '<button class="csi-btn" data-act="google">Sign in with Google</button>' : '';
    var pwForm = hasPw ?
      '<form data-act="pw" autocomplete="on">' +
      '<input type="email" name="email" placeholder="School email" autocomplete="username" required>' +
      '<input type="password" name="pw" placeholder="Password" autocomplete="current-password" required minlength="6">' +
      '<button class="csi-btn' + (hasGoogle && methods[0] === 'google' ? ' light' : '') + '" type="submit" data-mode="in">Sign in</button>' +
      '<button class="csi-link" type="button" data-act="toggle">New here? Create an account</button> ' +
      '<button class="csi-link" type="button" data-act="reset">Forgot password?</button>' +
      '</form>' : '';
    if (hasGoogle && hasPw) {
      html += methods[0] === 'google' ? googleBtn + '<div class="csi-or">or use email and password</div>' + pwForm
                                      : pwForm + '<div class="csi-or">or</div>' + googleBtn.replace('csi-btn"', 'csi-btn light"');
    } else html += googleBtn + pwForm;
    html += '<div class="csi-err" aria-live="polite"></div></div>';
    var card = showOverlay(el(html));
    var err = card.querySelector('.csi-err');
    var gb = card.querySelector('[data-act=google]');
    if (gb) gb.onclick = function () {
      err.textContent = '';
      var p = new firebase.auth.GoogleAuthProvider();
      var params = { prompt: 'select_account' };
      if (domains.length === 1) params.hd = domains[0];
      p.setCustomParameters(params);
      auth.signInWithPopup(p).catch(function (e) {
        if (e && (e.code === 'auth/popup-blocked' || e.code === 'auth/operation-not-supported-in-this-environment')) return auth.signInWithRedirect(p);
        err.textContent = errorText(e);
      });
    };
    var form = card.querySelector('form[data-act=pw]');
    if (form) {
      var create = false, submit = form.querySelector('[type=submit]'), tog = form.querySelector('[data-act=toggle]');
      tog.onclick = function () {
        create = !create;
        submit.textContent = create ? 'Create account' : 'Sign in';
        tog.textContent = create ? 'I already have an account' : 'New here? Create an account';
        form.pw.setAttribute('autocomplete', create ? 'new-password' : 'current-password');
        err.textContent = '';
      };
      form.querySelector('[data-act=reset]').onclick = function () {
        var email = form.email.value.trim();
        if (!email) { err.textContent = 'Type your email first, then choose "Forgot password?".'; return; }
        auth.sendPasswordResetEmail(email).then(function () { err.textContent = 'Check your email for a link to reset your password.'; })
          .catch(function (e) { err.textContent = errorText(e); });
      };
      form.onsubmit = function (ev) {
        ev.preventDefault();
        err.textContent = '';
        var email = form.email.value.trim(), pw = form.pw.value;
        if (!domainOk(email)) { err.textContent = 'Please use your school email (@' + domains.join(' or @') + ').'; return; }
        (create ? auth.createUserWithEmailAndPassword(email, pw) : auth.signInWithEmailAndPassword(email, pw))
          .catch(function (e) { err.textContent = errorText(e); });
      };
    }
  }

  function periodCard() {
    var opts = '<option value="">Choose your class…</option>' + periods.map(function (p) {
      return '<option' + (profile && profile.period === p ? ' selected' : '') + '>' + esc(p) + '</option>';
    }).join('');
    var card = showOverlay(el('<div class="csi-card"><h2>Which class are you in?</h2>' +
      '<p>This lets your teacher see your progress with the rest of your class.</p>' +
      '<select>' + opts + '</select><button class="csi-btn">Save</button><div class="csi-err"></div></div>'));
    card.querySelector('button').onclick = function () {
      var v = card.querySelector('select').value;
      if (!v) { card.querySelector('.csi-err').textContent = 'Please choose your class.'; return; }
      profile = profile || {};
      profile.period = v;
      var btn = this; btn.disabled = true; btn.textContent = 'Saving…';
      var done = function () { closeOverlay(); renderBadge(); };
      // wait for the save (but never more than 3 s, e.g. when offline - the outbox resends it)
      Promise.race([savePeriod(v), new Promise(function (r) { setTimeout(r, 3000); })]).then(done, done);
    };
  }

  /* ---------- signed-in badge and "continue" banner ---------- */
  var badge = null;
  function renderBadge() {
    if (badge) badge.remove();
    if (user && teacherMode) {
      badge = el('<div class="csi-badge teacher" title="' + esc(user.email || '') + '">Teacher view · progress not saved' +
        '<button data-act="dash">Teacher dashboard</button><button data-act="out">Sign out</button></div>');
      badge.querySelector('[data-act=dash]').onclick = function () { location.href = 'teacher.html'; };
      badge.querySelector('[data-act=out]').onclick = function () { auth.signOut(); };
    } else if (!user) {
      if (C.requireLogin) return;
      badge = el('<div class="csi-badge">Progress isn\'t being saved <button>Sign in</button></div>');
      badge.querySelector('button').onclick = function () { signInCard(); };
    } else {
      var name = (profile && profile.name) || user.displayName || user.email || 'Student';
      var per = profile && profile.period ? ' · ' + profile.period : '';
      badge = el('<div class="csi-badge" title="' + esc(user.email || '') + '">✓ ' + esc(name) + esc(per) +
        (periods.length ? '<button data-act="class">Change class</button>' : '') + '<button data-act="out">Sign out</button></div>');
      badge.querySelector('[data-act=out]').onclick = function () { flushTime(); auth.signOut(); };
      var cb = badge.querySelector('[data-act=class]');
      if (cb) cb.onclick = periodCard;
    }
    document.body.appendChild(badge);
  }

  function showContinue() {
    if (pageKey !== 'index' || !profile || !profile.lastPage || utilityPages[profile.lastPage]) return;
    var first = ((profile.name || user.displayName || '').split(' ')[0]) || '';
    var b = el('<div class="csi-continue" role="status"><div>Welcome back' + (first ? ', ' + esc(first) : '') +
      '! You were on <b>' + esc(profile.lastPageTitle || profile.lastPage) + '</b>.</div>' +
      '<a href="' + esc(profile.lastPage) + '.html">Continue →</a><button class="x" aria-label="Close">×</button></div>');
    b.querySelector('.x').onclick = function () { b.remove(); };
    document.body.appendChild(b);
  }

  /* ---------- restore "case solved" unlocks ---------- */
  function restoreSolved() {
    var solved = (profile && profile.solved) || {};
    Object.keys(solved).forEach(function (id) {
      if (!solved[id] || !/^[a-z0-9-]+$/i.test(id)) return;
      try { if (window.jQuery && jQuery.cookie) jQuery.cookie(id, true); } catch (e) {}
      var els = document.querySelectorAll('.' + id);
      for (var i = 0; i < els.length; i++) els[i].classList.remove(id);
    });
  }

  /* ---------- page visits and time on page ---------- */
  var visibleSince = document.visibilityState === 'visible' ? Date.now() : null, unsavedMs = 0;
  function takeTime() {
    if (visibleSince) { unsavedMs += Date.now() - visibleSince; visibleSince = Date.now(); }
    var s = Math.round(unsavedMs / 1000);
    unsavedMs -= s * 1000;
    return s;
  }
  function flushTime() {
    if (!ref) return;
    var s = takeTime();
    if (s < 1) return;
    var v = {}; v[pageKey] = { secs: FV.increment(s) };
    ref.set({ visits: v, lastSeen: FV.serverTimestamp() }, { merge: true });
  }
  document.addEventListener('visibilitychange', function () {
    if (document.visibilityState === 'hidden') { flushTime(); visibleSince = null; }
    else visibleSince = Date.now();
  });
  window.addEventListener('pagehide', flushTime);
  setInterval(function () { if (document.visibilityState === 'visible') flushTime(); }, 60000);

  function recordVisit() {
    var v = {}; v[pageKey] = { count: FV.increment(1), last: FV.serverTimestamp(), title: pageTitle };
    var data = {
      name: (profile && profile.name) || user.displayName || (user.email || '').split('@')[0],
      email: user.email || '',
      lastSeen: FV.serverTimestamp(),
      visits: v
    };
    if (!profile || !profile.created) data.created = FV.serverTimestamp();
    if (!utilityPages[pageKey]) { data.lastPage = pageKey; data.lastPageTitle = pageTitle; }
    ref.set(data, { merge: true });
  }

  /* ---------- quiz answers ---------- */
  document.addEventListener('click', function (e) {
    var btn = e.target && e.target.closest && e.target.closest('.quiz-submit button');
    if (!btn || !window.quiz || !quiz.answers) return;
    var form = btn.closest('form') || document;
    var sel = {}, okq = {}, opts = {}, ok = true, any = false;
    Object.keys(quiz.answers).forEach(function (name) {
      var c = form.querySelector('input[name="' + name + '"]:checked');
      var v = c ? c.value : null;
      if (v !== null) any = true;
      sel[name] = v;
      okq[name] = v === String(quiz.answers[name]);
      opts[name] = form.querySelectorAll('input[name="' + name + '"]').length;
      if (!okq[name]) ok = false;
    });
    if (!any) return; // nothing chosen yet
    var attempt = { at: Date.now(), sel: sel, okq: okq, ok: ok, secs: Math.round((Date.now() - loadedAt) / 1000) };
    var item = { attempt: attempt, opts: opts, solvedId: ok && quiz.id ? quiz.id : null };
    if (ref) saveAttempt(item); else queued.push(item);
  }, true);

  /* Writes still on their way are kept on this device ("outbox") and sent again on the
     next page load, so leaving a page right after answering doesn't lose anything.
     Re-sending is harmless: arrayUnion skips an attempt that is already stored. */
  function outboxKey() { return 'csi-outbox-' + (user ? user.uid : ''); }
  function readOutbox() { try { return JSON.parse(localStorage.getItem(outboxKey())) || {}; } catch (e) { return {}; } }
  function writeOutbox(o) { try { localStorage.setItem(outboxKey(), JSON.stringify(o)); } catch (e) {} }
  function outboxAdd(id, entry) { var o = readOutbox(); o[id] = entry; writeOutbox(o); }
  function outboxDone(id) { var o = readOutbox(); delete o[id]; writeOutbox(o); }

  function savePeriod(v) {
    outboxAdd('period', { period: v });
    return ref.set({ period: v }, { merge: true }).then(function () { outboxDone('period'); });
  }

  function saveAttempt(item) {
    var page = item.page || pageKey, title = item.title || pageTitle;
    var id = 'a' + item.attempt.at + '-' + page;
    outboxAdd(id, { page: page, title: title, attempt: item.attempt, opts: item.opts, solvedId: item.solvedId });
    var data = {
      page: page, title: title, options: item.opts,
      attempts: FV.arrayUnion(item.attempt), lastAt: FV.serverTimestamp()
    };
    if (item.attempt.ok) { data.solved = true; }
    var writes = [ref.collection('quizzes').doc(page).set(data, { merge: true })];
    if (item.solvedId) {
      var s = {}; s[item.solvedId] = true;
      writes.push(ref.set({ solved: s }, { merge: true }));
      profile = profile || {}; profile.solved = profile.solved || {}; profile.solved[item.solvedId] = true;
    }
    Promise.all(writes).then(function () { outboxDone(id); }, function () {});
  }

  function resendOutbox() {
    var o = readOutbox();
    Object.keys(o).forEach(function (id) {
      var e = o[id];
      if (id === 'period') {
        if (!profile || profile.period !== e.period) { profile = profile || {}; profile.period = e.period; }
        savePeriod(e.period).catch(function () {});
      } else if (e && e.attempt) {
        saveAttempt(e);
      }
    });
  }

  /* ---------- finishing the activity ("I'm done" -> done.html) ---------- */
  function markCompleted() {
    if (pageKey !== 'done' || !ref) return;
    if (!(profile && profile.completed)) ref.set({ completed: FV.serverTimestamp() }, { merge: true });
  }
  function announce() {
    var name = (profile && profile.name) || (user && user.displayName) || '';
    try { document.dispatchEvent(new CustomEvent('csi-user', { detail: { name: name, teacher: teacherMode } })); } catch (e) {}
  }

  /* Teachers (listed in the "teachers" collection) can look through the student site:
     nothing is recorded for them and both cases are unlocked. */
  function checkTeacher(u) {
    if (!u.email || !u.emailVerified) return Promise.resolve(false);
    return db.collection('teachers').doc(u.email.toLowerCase()).get()
      .then(function (d) { return d.exists; }, function () { return false; });
  }

  /* ---------- start ---------- */
  auth.onAuthStateChanged(function (u) {
    if (!u) {
      user = null; ref = null; profile = null; teacherMode = false;
      renderBadge();
      if (C.requireLogin) signInCard();
      return;
    }
    checkTeacher(u).then(function (isTeacher) {
      if (isTeacher) {
        user = u; teacherMode = true; ref = null;
        profile = { name: u.displayName || u.email, solved: { 'case-one-solved': true, 'case-two-solved': true } };
        closeOverlay();
        restoreSolved();
        renderBadge();
        announce();
        return;
      }
      if (!domainOk(u.email)) {
        auth.signOut();
        signInCard('Please sign in with your school account (@' + domains.join(' or @') + ').');
        return;
      }
      user = u; teacherMode = false;
      startStudent(u);
    });
  });

  function startStudent(u) {
    closeOverlay();
    ref = db.collection('students').doc(u.uid);
    ref.get().then(function (snap) { return snap; }, function () { return null; }).then(function (snap) {
      profile = snap && snap.exists ? snap.data() : null;
      restoreSolved();
      showContinue();
      recordVisit();
      renderBadge();
      resendOutbox();
      queued.splice(0).forEach(saveAttempt);
      markCompleted();
      announce();
      if (periods.length && !(profile && profile.period)) periodCard();
    });
  }
})();
