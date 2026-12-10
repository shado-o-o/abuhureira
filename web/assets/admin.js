(function () {
  'use strict';
  var CFG = window.APP_ADMIN_CONFIG || {};
  var LS_OV = 'ab_ov', LS_CRED = 'ab_cred', LS_Q = 'ab_reg_queue', LS_DEV = 'ab_device', LS_SEEN = 'ab_ov_seen', SS_PW = 'ab_pw';

  function lsGet(k, d) { try { var v = localStorage.getItem(k); return v ? JSON.parse(v) : d; } catch (e) { return d; } }
  function lsSet(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) { } }
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function norm(s) { return String(s || '').replace(/[أإآ]/g, 'ا').replace(/ى/g, 'ي').replace(/\s+/g, ' ').trim(); }
  function hex(buf) { return Array.prototype.map.call(new Uint8Array(buf), function (b) { return ('0' + b.toString(16)).slice(-2); }).join(''); }
  function sha256(s) {
    if (window.crypto && crypto.subtle && crypto.subtle.digest) {
      return crypto.subtle.digest('SHA-256', new TextEncoder().encode(s)).then(hex);
    }
    return Promise.reject(new Error('no-crypto'));
  }
  function hashPass(pass, salt) { return sha256(salt + '|' + pass); }

  /* ---------------- overrides engine ---------------- */
  function applyOps(D, ops) {
    if (!D || !ops || !ops.length) return D;
    ops.forEach(function (o) {
      try {
        if (o.op === 'addSection') {
          if (!D.sections.some(function (s) { return s.id === o.section.id; })) D.sections.push(o.section);
        } else if (o.op === 'delSection') {
          D.sections = D.sections.filter(function (s) { return s.id !== o.id; });
        } else if (o.op === 'addTopic') {
          var s = D.sections.filter(function (x) { return x.id === o.sectionId; })[0];
          if (s) { s.topics = s.topics || []; if (!s.topics.some(function (t) { return t.id === o.topic.id; })) s.topics.push(o.topic); }
        } else if (o.op === 'delTopic') {
          D.sections.forEach(function (s) { s.topics = (s.topics || []).filter(function (t) { return t.id !== o.id; }); });
        } else if (o.op === 'editTopic') {
          D.sections.forEach(function (s) {
            (s.topics || []).forEach(function (t) { if (t.id === o.id) { for (var k in o.patch) t[k] = o.patch[k]; } });
          });
        } else if (o.op === 'addDoc') {
          D.sections.forEach(function (s) {
            (s.topics || []).forEach(function (t) {
              if (t.id === o.topicId) { t.docs = t.docs || []; if (!t.docs.some(function (d) { return d.id === o.doc.id; })) t.docs.push(o.doc); }
            });
          });
        } else if (o.op === 'delDoc') {
          D.sections.forEach(function (s) {
            (s.topics || []).forEach(function (t) { t.docs = (t.docs || []).filter(function (d) { return d.id !== o.id; }); });
          });
        }
      } catch (e) { }
    });
    return D;
  }

  var cached = lsGet(LS_OV, null);
  if (cached && cached.ops && window.APP_DATA) applyOps(window.APP_DATA, cached.ops);

  /* ---------------- transport ---------------- */
  function nativeHttp(opts) {
    var C = window.Capacitor;
    var H = C && C.Plugins ? C.Plugins.CapacitorHttp : null;
    if (H && H.request) return H.request(opts);
    return fetch(opts.url, { method: opts.method || 'GET', headers: opts.headers || {}, body: opts.method === 'POST' ? opts.data : undefined })
      .then(function (r) { return r.text(); })
      .then(function (t) { return { status: 200, data: t }; });
  }
  function apiGet(params) {
    if (!CFG.url) return Promise.reject(new Error('no-config'));
    var q = Object.keys(params).map(function (k) { return encodeURIComponent(k) + '=' + encodeURIComponent(params[k] || ''); }).join('&');
    return nativeHttp({ url: CFG.url + '?' + q, method: 'GET' }).then(parse);
  }
  function apiPost(body) {
    if (!CFG.url) return Promise.reject(new Error('no-config'));
    return nativeHttp({ url: CFG.url, method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, data: JSON.stringify(body) }).then(parse);
  }
  function parse(res) {
    var d = res && res.data;
    if (typeof d === 'string') { try { return JSON.parse(d); } catch (e) { return { ok: false, error: 'bad-json' }; } }
    return d || { ok: false, error: 'empty' };
  }

  /* ---------------- registration queue ---------------- */
  function deviceId() {
    var id = localStorage.getItem(LS_DEV);
    if (!id) { id = 'd' + Math.random().toString(36).slice(2) + Date.now().toString(36); localStorage.setItem(LS_DEV, id); }
    return id;
  }
  var LS_PING = 'ab_ping_at';

  /* ping: يقول للسيرفر إيه نسخة الجهاز دلوقتي — مرة كل 6 ساعات كحد أقصى */
  function ping() {
    if (!CFG.url) return;
    var p = lsGet('ab_profile', null);
    if (!p) return;
    var last = parseInt(lsGet(LS_PING) || '0', 10) || 0;
    if (Date.now() - last < 6 * 60 * 60 * 1000) return;
    var ver = window.APP_VERSION || (window.APP_UPDATE_CONFIG && window.APP_UPDATE_CONFIG.appVersion) || '';
    if (!ver) return;
    lsSet(LS_PING, String(Date.now()));
    /* الخصوصية: البينج بيبعت معرّف الجهاز والنسخة بس — مفيش اسم ولا رقم قومي ولا تليفون ولا مفتاح */
    apiPost({ action: 'ping', device: deviceId(), version: ver })
      .catch(function () { });
  }

  function queueRegistration(profile) {
    var q = lsGet(LS_Q, []);
    var item = { name: profile.name, card: profile.card, phone: profile.phone, device: deviceId(), version: (window.APP_VERSION || ''), ts: new Date().toISOString() };
    var dup = q.some(function (x) { return x.phone === item.phone && x.name === item.name; });
    if (!dup) { q.push(item); lsSet(LS_Q, q); }
    flushQueue();
  }
  var flushing = false;
  function flushQueue() {
    if (flushing || !CFG.url) return;
    var q = lsGet(LS_Q, []);
    if (!q.length) return;
    flushing = true;
    var item = q[0];
    apiPost({ action: 'register', key: (CFG.writeKey || ''), name: item.name, card: item.card, phone: item.phone, device: item.device, version: item.version })
      .then(function (r) {
        flushing = false;
        if (r && r.error === 'rate-limit') {
          flushing = false;
          setTimeout(flushQueue, 60000);
          return;
        }
        if (r && r.ok) { var rest = lsGet(LS_Q, []); rest.shift(); lsSet(LS_Q, rest); flushQueue(); }
        else if (r && r.error === 'dup') { var r2 = lsGet(LS_Q, []); r2.shift(); lsSet(LS_Q, r2); flushQueue(); }
      }).catch(function () { flushing = false; });
  }

  /* ---------------- session ---------------- */
  function cred() { return lsGet(LS_CRED, null); }
  function setCred(c) { lsSet(LS_CRED, c); }
  function sessionPw() { try { return sessionStorage.getItem(SS_PW) || ''; } catch (e) { return ''; } }
  function setSessionPw(p) { try { if (p) sessionStorage.setItem(SS_PW, p); else sessionStorage.removeItem(SS_PW); } catch (e) { } }

  function pullContent(pw) {
    return apiGet({ pass: pw, action: 'content' }).then(function (r) {
      if (!r || !r.ok) throw new Error((r && r.error) || 'unauthorized');
      var ops = (r.content && r.content.ops) || [];
      if (JSON.stringify(ops) !== JSON.stringify((cached && cached.ops) || [])) lsSet(LS_OV, { ops: ops });
      return ops;
    });
  }
  function pushContent(pw, ops) {
    return apiPost({ pass: pw, action: 'content', content: { ops: ops } }).then(function (r) {
      if (!r || !r.ok) throw new Error((r && r.error) || 'unauthorized');
      lsSet(LS_OV, { ops: ops }); cached = { ops: ops };
      return true;
    });
  }

  /* login: verify locally when possible, confirm with the server when online */
  function login(pw) {
    var c = cred();
    var local = c ? hashPass(pw, c.salt).then(function (h) { return h === c.hash; }) : Promise.resolve(null);
    return local.then(function (okLocal) {
      return apiGet({ pass: pw, action: 'auth' }).then(function (r) {
        if (!r || !r.ok) { if (okLocal === false) throw new Error('unauthorized'); throw new Error('unauthorized'); }
        setCred({ salt: r.salt, hash: r.hash });
        setSessionPw(pw);
        return { offline: false };
      }).catch(function (err) {
        if (okLocal === true) { setSessionPw(pw); return { offline: true }; }
        throw err;
      });
    });
  }

  function bootSync() {
    if (!CFG.url) return;
    flushQueue();
    var pw = sessionPw();
    if (!pw) return;
    pullContent(pw).then(function (ops) {
      var seen = localStorage.getItem(LS_SEEN) || '', now = JSON.stringify(ops);
      if (now !== seen) {
        localStorage.setItem(LS_SEEN, now);
        if (!sessionStorage.getItem('ab_reloaded')) { sessionStorage.setItem('ab_reloaded', '1'); location.reload(); }
      }
    }).catch(function () { });
  }
  window.addEventListener('online', function () { flushQueue(); if (sessionPw()) pushQueued(); });

  var pendingOps = lsGet('ab_ov_pending', []);
  function pushQueued() {
    var pw = sessionPw(); if (!pw || !pendingOps.length) return;
    var ops = (cached && cached.ops ? cached.ops : []).concat(pendingOps);
    pushContent(pw, ops).then(function () { pendingOps = []; lsSet('ab_ov_pending', []); }).catch(function () { });
  }

  /* ---------------- admin page ---------------- */
  function digits(x) { return String(x || '').replace(/\D+/g, ''); }

  /* هوية الإدارة مش مكتوبة في التطبيق: البوابة هي كلمة السر اللي بتتحقق على السيرفر
     (salt + hash على الخدمة، ونسخة محلية للتأكيد وقت الأوفلاين) */
  function isAdmin() {
    return !!lsGet('ab_profile', null);
  }

  function render(view) {
    if (!isAdmin()) { view.innerHTML = '<div class="empty">الصفحة دي مش متاحة.</div>'; return; }
    var pw = sessionPw();
    if (pw) { loadAll(view, pw); return; }
    var c = cred();
    if (c) { renderLogin(view); return; }
    /* مفيش نسخة محلية من كلمة السر: نسأل الخدمة. لو فيها كلمة سر بالفعل نعرض الدخول،
       والإعداد بيظهر بس لو الخدمة لسه مفيهاش كلمة سر */
    view.innerHTML = shell('<div class="empty">بنتأكد من الخدمة…</div>', 'لوحة التحكم');
    apiGet({ action: 'status' }).then(function (r) {
      if (r && r.ok && r.hasPass) renderLogin(view);
      else renderSetup(view);
    }).catch(function () { renderSetup(view); });
  }

  function shell(inner, sub) {
    return '<h1 class="page-title">لوحة التحكم</h1>' +
      '<p class="page-sub">' + esc(sub) + '</p>' +
      '<div class="empty" style="border-style:solid;background:#fff;text-align:right">' + inner + '</div>';
  }
  function field(id, ph, type) {
    return '<input id="' + id + '" type="' + (type || 'password') + '" placeholder="' + esc(ph) + '" style="width:100%;padding:12px;border:1px solid #cbd6e2;border-radius:10px;font-size:16px;margin-bottom:8px">';
  }
  function btn(id, txt) {
    return '<button id="' + id + '" style="margin-top:6px;width:100%;padding:12px;border:0;border-radius:10px;background:#0b62d6;color:#fff;font-size:16px">' + esc(txt) + '</button>';
  }

  function renderSetup(view) {
    view.innerHTML = shell(
      '<p style="margin:0 0 10px;font-size:14px;color:#6b7a8d">أول مرة: حدّد كلمة سر الإدارة. هتتخزن مشفّرة على الخدمة ونسخة منها على التليفون.</p>' +
      field('admCode', 'كود الإعداد (من السكريبت)') +
      field('admPw1', 'كلمة السر الجديدة') +
      field('admPw2', 'تأكيد كلمة السر') +
      '<div id="admErr" style="color:#c0392b;margin:6px 0;font-size:14px"></div>' +
      btn('admGo', 'إنشاء كلمة السر'),
      'إعداد أول مرة');
    document.getElementById('admGo').addEventListener('click', function () {
      var code = document.getElementById('admCode').value.trim();
      var p1 = document.getElementById('admPw1').value, p2 = document.getElementById('admPw2').value;
      var err = document.getElementById('admErr');
      if (p1.length < 6) { err.textContent = 'كلمة السر ٦ حروف على الأقل.'; return; }
      if (p1 !== p2) { err.textContent = 'الكلمتين مش زي بعض.'; return; }
      apiPost({ action: 'setpass', setupCode: code, newPass: p1 }).then(function (r) {
        if (!r || !r.ok) { err.textContent = r && r.error === 'already-set' ? 'فيه كلمة سر متسجلة بالفعل.' : (r && r.error === 'bad-setup-code' ? 'كود الإعداد غلط.' : 'مقدرتش أحفظ. اتأكد من النت.'); return; }
        setCred({ salt: r.salt, hash: r.hash }); setSessionPw(p1); loadAll(view, p1);
      }).catch(function () { err.textContent = CFG.url ? 'الخدمة مش متاحة دلوقتي.' : 'خدمة الإدارة مش متهيّأة بعد.'; });
    });
  }

  function renderLogin(view) {
    view.innerHTML = shell(
      field('admPw', 'كلمة السر') +
      '<div id="admErr" style="color:#c0392b;margin:6px 0;font-size:14px"></div>' +
      btn('admGo', 'دخول'),
      'اكتب كلمة سر الإدارة');
    var go = function () {
      var val = document.getElementById('admPw').value;
      if (!val) return;
      login(val).then(function (res) {
        loadAll(view, val, res.offline);
      }).catch(function () {
        document.getElementById('admErr').textContent = 'كلمة السر غلط.';
      });
    };
    document.getElementById('admGo').addEventListener('click', go);
    document.getElementById('admPw').addEventListener('keydown', function (e) { if (e.key === 'Enter') go(); });
  }

  var STATE = { rows: null, ops: [], pw: '', view: null, tab: 'stats', offline: false };

  function loadAll(view, pw, offline) {
    STATE.view = view; STATE.pw = pw; STATE.offline = !!offline;
    view.innerHTML = '<h1 class="page-title">لوحة التحكم</h1><p class="page-sub">جاري التحميل…</p>';
    var opsP = pullContent(pw).catch(function () { return (cached && cached.ops) || pendingOps; });
    var rowsP = apiGet({ pass: pw }).catch(function () { return null; });
    Promise.all([opsP, rowsP]).then(function (res) {
      STATE.ops = res[0] || [];
      STATE.rows = res[1] && res[1].ok ? (res[1].rows || []) : null;
      paint();
    });
  }

  function paint() {
    var v = STATE.view; if (!v) return;
    var tab = STATE.tab;
    var html = '<h1 class="page-title">لوحة التحكم</h1>' +
      (STATE.offline ? '<p class="page-sub" style="color:#b26a00">أوفلاين — التعديلات بتتحفظ على التليفون وهتتزامن لما النت يرجع.</p>' : '') +
      '<div class="tabs" style="margin:6px 0 14px">' +
      '<button data-t="stats" aria-selected="' + (tab === 'stats') + '">الإحصائيات</button>' +
      '<button data-t="content" aria-selected="' + (tab === 'content') + '">المحتوى</button>' +
      '</div>';
    html += tab === 'stats' ? statsHTML() : contentHTML();
    v.innerHTML = html;
    Array.prototype.forEach.call(v.querySelectorAll('[data-t]'), function (b) {
      b.addEventListener('click', function () { STATE.tab = b.getAttribute('data-t'); paint(); });
    });
    if (tab === 'content') wireContent();
  }

  function statsHTML() {
    if (STATE.rows === null) return '<div class="empty">مقدرتش أحمّل البيانات. اتأكد من النت.</div>';
    var n = STATE.rows.length;
    var cur = (window.APP_UPDATE_CONFIG && window.APP_UPDATE_CONFIG.appVersion) || '';
    var up = 0, old = 0;
    STATE.rows.forEach(function (r) {
      var v = String(r['النسخة'] || r['الإصدار'] || '').trim();
      if (!v) return;
      if (cur && v === cur) up++; else old++;
    });
    var html = '<p class="page-sub">' + n + ' مسجّل' + (up || old ? (' · ' + up + ' محدّث · ' + old + ' على نسخة قديمة') : '') + '</p>';
    if (!n) return html + '<div class="empty">مفيش تسجيلات لسه.</div>';
    html += '<div class="dlist">';
    STATE.rows.slice().reverse().forEach(function (r) {
      var when = r['التاريخ'] ? String(r['التاريخ']).slice(0, 16).replace('T', ' ') : '';
      var ver = String(r['النسخة'] || r['الإصدار'] || '').trim();
      var seen = r['آخر ظهور'] ? String(r['آخر ظهور']).slice(0, 16).replace('T', ' ') : '';
      var chip = ver ? ('<i class="chip ' + (cur && ver === cur ? 'policy' : '') + '">' + esc(ver) + (cur && ver === cur ? ' · محدّث' : ' · قديم') + '</i>') : '';
      html += '<div class="doc doc-static"><span class="dmain"><strong>' + esc(r['الاسم'] || '') + '</strong>' +
        '<small>' + esc(r['التليفون'] || '') + ' · بطاقة ' + esc(r['رقم البطاقة'] || '') + '</small>' +
        '<span class="src">' + chip + esc(when) + (seen ? (' · آخر ظهور ' + esc(seen)) : '') + '</span></span>' +
        '<button class="amin" data-del="1" data-name="' + esc(r['الاسم'] || '') + '" data-phone="' + esc(r['التليفون'] || '') + '" data-card="' + esc(r['رقم البطاقة'] || '') + '">حذف</button></div>';
    });
    html += '</div><div id="delBox"></div>';
    setTimeout(wireStats, 0);
    return html;
  }

  function wireStats() {
    var box = document.getElementById('delBox');
    if (!box) return;
    Array.prototype.forEach.call(document.querySelectorAll('[data-del]'), function (b) {
      b.addEventListener('click', function () {
        var name = b.getAttribute('data-name'), phone = b.getAttribute('data-phone'), card = b.getAttribute('data-card');
        box.innerHTML = '<div class="empty" style="border-style:solid;background:#fff;text-align:right">' +
          '<div style="font-weight:700;margin-bottom:6px">تأكيد حذف المسجّل</div>' +
          '<div style="margin-bottom:8px">هيتم حذف <b>' + esc(name) + '</b> (' + esc(phone) + ') من شيت التسجيل نهائيًا.</div>' +
          '<input id="delPw" type="password" placeholder="كلمة سر الأدمن للتأكيد" style="width:100%;padding:12px;border:1px solid #cbd6e2;border-radius:10px;font-size:16px;margin-bottom:8px">' +
          '<div id="delErr" style="color:#c0392b;font-size:14px;margin-bottom:6px"></div>' +
          '<div style="display:flex;gap:8px">' +
          '<button id="delGo" style="flex:1;padding:12px;border:0;border-radius:10px;background:#c0392b;color:#fff">تأكيد الحذف</button>' +
          '<button id="delNo" style="flex:1;padding:12px;border:1px solid #cbd6e2;border-radius:10px;background:#fff">إلغاء</button>' +
          '</div></div>';
        document.getElementById('delNo').addEventListener('click', function () { box.innerHTML = ''; });
        document.getElementById('delGo').addEventListener('click', function () {
          var pw = document.getElementById('delPw').value;
          var err = document.getElementById('delErr');
          if (!pw) { err.textContent = 'اكتب كلمة السر.'; return; }
          apiPost({ action: 'delreg', pass: pw, phone: phone, card: card }).then(function (r) {
            if (r && r.ok) { box.innerHTML = '<div class="empty" style="color:#1e6f5c">اتحذف: ' + esc(r.deleted || name) + '</div>'; loadAll(STATE.view, STATE.pw, STATE.offline); return; }
            err.textContent = r && r.error === 'unauthorized' ? 'كلمة السر غلط.' : (r && r.error === 'not-found' ? 'مش لاقي الصف في الشيت.' : 'مقدرتش أحذف. اتأكد من النت.');
          }).catch(function () { err.textContent = 'الخدمة مش متاحة دلوقتي.'; });
        });
      });
    });
  }

  function contentHTML() {
    var D = window.APP_DATA;
    var html = '<div style="display:flex;gap:8px;margin-bottom:12px">' +
      '<button id="addSec" style="flex:1;padding:10px;border:0;border-radius:10px;background:#0b62d6;color:#fff">+ قسم</button>' +
      '<button id="saveOps" style="flex:1;padding:10px;border:0;border-radius:10px;background:#1e6f5c;color:#fff">حفظ للكل</button>' +
      '</div><div id="opsMsg" style="font-size:13px;color:#1e6f5c;margin-bottom:8px">' + (pendingOps.length ? pendingOps.length + ' تعديل مستني النت.' : '') + '</div>';
    html += '<div class="dlist">';
    D.sections.forEach(function (s) {
      html += '<div class="doc doc-static" style="display:block"><strong>' + esc(s.title) + '</strong>' +
        '<small style="display:block;color:#6b7a8d">' + (s.topics || []).length + ' موضوع</small>' +
        '<div style="margin-top:6px;display:flex;gap:6px;flex-wrap:wrap">' +
        '<button class="amin" data-act="addTopic" data-sid="' + esc(s.id) + '">+ موضوع</button>' +
        '<button class="amin" data-act="delSection" data-sid="' + esc(s.id) + '">حذف القسم</button>' +
        '</div></div>';
      (s.topics || []).forEach(function (t) {
        html += '<div class="doc doc-static" style="display:block;margin-right:16px"><strong>' + esc(t.code || '') + ' ' + esc(t.title) + '</strong>' +
          '<div style="margin-top:6px;display:flex;gap:6px;flex-wrap:wrap">' +
          '<button class="amin" data-act="editTopic" data-tid="' + esc(t.id) + '">تعديل</button>' +
          '<button class="amin" data-act="addDoc" data-tid="' + esc(t.id) + '">+ ملف</button>' +
          '<button class="amin" data-act="delTopic" data-tid="' + esc(t.id) + '">حذف</button>' +
          '</div></div>';
      });
    });
    return html + '</div>';
  }

  function wireContent() {
    var v = STATE.view;
    var msg = function (t) { var m = document.getElementById('opsMsg'); if (m) m.textContent = t; };
    var save = function () {
      var pw = sessionPw();
      var ops = (cached && cached.ops ? cached.ops : []).concat(pendingOps);
      pushContent(pw, ops).then(function () { pendingOps = []; lsSet('ab_ov_pending', []); msg('اتحفظ وظهر عند الكل.'); })
        .catch(function () { msg('مفيش نت — التعديل محفوظ على التليفون وهيتزامن لوحده.'); });
    };
    var apply = function (op, note) {
      pendingOps.push(op); lsSet('ab_ov_pending', pendingOps);
      applyOps(window.APP_DATA, [op]);
      paint();
      var m = document.getElementById('opsMsg'); if (m) m.textContent = note || 'التغيير جاهز — اضغط «حفظ للكل».';
    };
    document.getElementById('addSec').addEventListener('click', function () {
      var title = prompt('اسم القسم الجديد'); if (!title) return;
      apply({ op: 'addSection', section: { id: 's' + Date.now(), title: title, desc: '', topics: [] } });
    });
    document.getElementById('saveOps').addEventListener('click', save);
    Array.prototype.forEach.call(v.querySelectorAll('.amin'), function (b) {
      b.addEventListener('click', function () {
        var act = b.getAttribute('data-act'), op = null;
        if (act === 'delSection') { if (!confirm('حذف القسم؟')) return; op = { op: 'delSection', id: b.getAttribute('data-sid') }; }
        else if (act === 'delTopic') { if (!confirm('حذف الموضوع؟')) return; op = { op: 'delTopic', id: b.getAttribute('data-tid') }; }
        else if (act === 'addTopic') {
          var title = prompt('اسم الموضوع الجديد'); if (!title) return;
          op = { op: 'addTopic', sectionId: b.getAttribute('data-sid'), topic: { id: 't' + Date.now(), title: title, code: '', body: '', docs: [] } };
        } else if (act === 'editTopic') {
          var nt = prompt('الاسم الجديد (سيبه فاضي لو مش عايز تغيّره)');
          var nb = prompt('النص (اختياري)');
          var patch = {}; if (nt) patch.title = nt; if (nb) patch.body = nb;
          if (!Object.keys(patch).length) return;
          op = { op: 'editTopic', id: b.getAttribute('data-tid'), patch: patch };
        } else if (act === 'addDoc') {
          var dname = prompt('اسم الملف'); if (!dname) return;
          var did = prompt('معرّف ملف درايف (الجزء اللي بعد /d/)'); if (!did) return;
          op = { op: 'addDoc', topicId: b.getAttribute('data-tid'), doc: { id: 'd' + Date.now(), file: '', title: dname, type: 'مستند', pages: 0, kind: 'policy', drive: did, ext: true } };
        }
        if (!op) return;
        apply(op);
      });
    });
  }

  window.APP_ADMIN = {
    applyOps: applyOps, render: render, isAdmin: isAdmin, ping: ping,
    queueRegistration: queueRegistration, flushQueue: flushQueue, bootSync: bootSync,
    configured: function () { return !!CFG.url; }
  };

  document.addEventListener('DOMContentLoaded', function () { setTimeout(bootSync, 800); });
})();
