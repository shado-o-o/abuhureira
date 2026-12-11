(function () {
  'use strict';

  var D = window.APP_DATA;
  var view = document.getElementById('view');
  var TOPICS = [], DOCS = [];

  D.sections.forEach(function (s) {
    s.topics.forEach(function (t) {
      TOPICS.push({ id: t.id, code: t.code || '', title: t.title, sub: t.sub || '', desc: t.desc || '', body: t.body || '', guide: !!t.guide, policyPdf: t.policyPdf, policyLocal: !!t.policyLocal, policyPages: t.policyPages, policyDrive: t.policyDrive, policyWord: t.policyWord, ini: t.ini || null, docs: t.docs, section: s });
      t.docs.forEach(function (d) {
        DOCS.push({ id: d.id, file: d.file, drive: d.drive, word: d.word || '', size: d.size, ext: d.ext, title: d.title, type: d.type, pages: d.pages, kind: d.kind, keywords: d.keywords || '', source: d.source, topic: t, section: s });
      });
    });
  });

  /* ملفات الغرف (مواد خطرة + تقييم مخاطر + مخلفات) تتسجل كأي مستند */
  var ROOM_SLOTS = [['haz', 'المواد الخطرة'], ['risk', 'تقييم المخاطر'], ['waste', 'النفايات']];
  (function () {
    var RF = D.roomFiles || {};
    Object.keys(RF).forEach(function (k) {
      ROOM_SLOTS.forEach(function (sl) {
        var f = (RF[k] || {})[sl[0]];
        if (!f || !f.drive) return;
        if (DOCS.some(function (x) { return x.id === f.id; })) return;
        DOCS.push({ id: f.id, drive: f.drive, size: f.size, ext: true, title: f.title, type: f.type || 'PDF', pages: f.pages, kind: f.kind || 'policy', source: f.source, topic: null, section: null });
      });
    });
  })();

  /* سجلات الغرف الناقصة (ديسمبر ٢٠٢٦) */
  (function () {
    var RR = D.roomRecords || {};
    Object.keys(RR).forEach(function (k) {
      (RR[k] || []).forEach(function (f) {
        if (!f || !f.drive) return;
        if (DOCS.some(function (x) { return x.id === f.id; })) return;
        DOCS.push({ id: f.id, drive: f.drive, size: f.size, ext: true, title: f.title, type: f.type || 'PDF', kind: f.kind || 'record', source: 'سجلات الغرف', roomOnly: true, topic: null, section: null });
      });
    });
  })();

  /* ---------------- online documents (Drive) ---------------- */
  var IS_NATIVE = !!(window.Capacitor && window.Capacitor.isNativePlatform && window.Capacitor.isNativePlatform());
  var REF_DIR = 'refs';
  var DOC_MAX_BYTES = 4 * 1024 * 1024;
  function driveViewUrl(id) { return 'https://drive.google.com/file/d/' + encodeURIComponent(id) + '/view'; }
  /* ملفات الورد بتنزل مباشرة عشان تتفتح في Word، والـPDF بيفضل معاينة */
  function isWord(item) { return /\.docx$/i.test((item && item.file) || ''); }
  function wordUrl(id) { return 'https://drive.google.com/file/d/' + encodeURIComponent(id) + '/preview'; }
  function docUrl(item) {
    if (!item || !item.drive) return '';
    return driveUrl(item.drive);
  }
  /* كل الملفات بتفتح في المتصفح الخارجي (تعليمات 8:21 م) */
  function isHeavy(item) { return !!(item && item.drive); }

  function driveUrl(id) { return 'https://drive.google.com/file/d/' + encodeURIComponent(id) + '/view'; }
  /* قراءة بايتات الـPDF جوه العارض — مش لينك للمستخدم */
  function pdfBytesUrl(id) { return 'https://drive.usercontent.google.com/download?id=' + encodeURIComponent(id) + '&export=download&confirm=t'; }
  function fsPlugin() { var C = window.Capacitor; return C && C.Plugins ? C.Plugins.Filesystem : null; }
  function cacheName(item) { return REF_DIR + '/' + item.id + '.pdf'; }
  function isOffline() { return (typeof navigator !== 'undefined') && navigator.onLine === false; }

  function sweepCache() {
    var fs = fsPlugin(); if (!fs) return Promise.resolve();
    return fs.readdir({ path: REF_DIR, directory: 'CACHE' }).then(function (r) {
      var jobs = (r.files || []).map(function (f) {
        var nm = (typeof f === 'string') ? f : f.name;
        return fs.deleteFile({ path: REF_DIR + '/' + nm, directory: 'CACHE' }).catch(function () { });
      });
      return Promise.all(jobs);
    }).catch(function () { });
  }
  function dropCache(item) {
    var fs = fsPlugin(); if (!fs || !item || !item.drive) return Promise.resolve();
    return fs.deleteFile({ path: cacheName(item), directory: 'CACHE' }).catch(function () { });
  }

  var ACCENT = {
    'patient-safety': '#d6456f', 'diagnostics': '#7b61ff', 'procedures': '#0a9fb5',
    'medication': '#0a63d6', 'environment': '#e2620c', 'infection': '#12a35a',
    'it': '#5b6b82', 'emergency': '#0f766e', 'initiatives': '#7c3aed'
  };

  var ICONS = {
    gear: '<circle cx="12" cy="12" r="3.2"/><path d="M19.4 13.5l1.6 1.2-1.7 3-1.9-.7a7.6 7.6 0 0 1-1.6.9l-.3 2h-3.4l-.3-2a7.6 7.6 0 0 1-1.6-.9l-1.9.7-1.7-3 1.6-1.2a7.7 7.7 0 0 1 0-1.9L4.6 10l1.7-3 1.9.7a7.6 7.6 0 0 1 1.6-.9l.3-2h3.4l.3 2a7.6 7.6 0 0 1 1.6.9l1.9-.7 1.7 3-1.6 1.2a7.7 7.7 0 0 1 0 1.9z"/>',
    heart: '<path d="M12 20s-7-4.4-7-9.3A4.2 4.2 0 0 1 12 8a4.2 4.2 0 0 1 7 2.7C19 15.6 12 20 12 20z"/>',
    flask: '<path d="M9 3h6"/><path d="M10 3v5l-4.5 8.5A2 2 0 0 0 7.3 20h9.4a2 2 0 0 0 1.8-3.5L14 8V3"/><path d="M7.5 14h9"/>',
    scissors: '<circle cx="7" cy="18" r="2.2"/><circle cx="7" cy="6" r="2.2"/><path d="M8.8 7.6 19 18"/><path d="M8.8 16.4 19 6"/>',
    pill: '<rect x="3.2" y="8.6" width="17.6" height="6.8" rx="3.4" transform="rotate(-45 12 12)"/><path d="M9 9l6 6"/>',
    flame: '<path d="M12 3s5 4 5 9a5 5 0 0 1-10 0c0-2 1-3 1.5-4.5C9 9 10 10 10.5 11 11 9 12 6 12 3z"/>',
    shield: '<path d="M12 3l7 3v6c0 4.2-3 7.2-7 9-4-1.8-7-4.8-7-9V6z"/><path d="M9.5 12l1.8 1.8 3.4-3.6"/>',
    laptop: '<rect x="4" y="5" width="16" height="11" rx="2"/><path d="M2.5 19.5h19"/>',
    stethoscope: '<path d="M6 4v5a4 4 0 0 0 8 0V4"/><path d="M10 13v3.5a4.5 4.5 0 0 0 9 0V14"/><circle cx="19" cy="11.5" r="1.8"/>',
    doc: '<path d="M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8z"/><path d="M14 3v5h5"/>',
    policy: '<path d="M6 4h9l3 3v13H6z"/><path d="M9 10h6M9 13.5h6M9 17h4"/>',
    book: '<path d="M5 4.5h9.5A2.5 2.5 0 0 1 17 7v13H7.5A2.5 2.5 0 0 1 5 17.5z"/><path d="M17 7h2v13h-9"/>',
    target: '<circle cx="12" cy="12" r="8"/><circle cx="12" cy="12" r="4"/><circle cx="12" cy="12" r="1"/>',
    chev: '<path d="M9 5.5l6.5 6.5L9 18.5"/>'
  };

  function icon(name, cls) {
    return '<svg viewBox="0 0 24 24" aria-hidden="true" class="' + (cls || '') + '">' + (ICONS[name] || ICONS.doc) + '</svg>';
  }

  function norm(s) {
    return String(s || '')
      .replace(/[\u064B-\u0652\u0670\u0640\u06D6-\u06ED]/g, '')
      .replace(/[\u0623\u0625\u0622\u0671]/g, '\u0627')
      .replace(/\u0649/g, '\u064A')
      .replace(/\u0629/g, '\u0647')
      .replace(/[\u0624\u0626]/g, '\u0621')
      .replace(/\s+/g, ' ')
      .trim()
      .toLowerCase();
  }

  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }

  function topicById(id) { for (var i = 0; i < TOPICS.length; i++) if (TOPICS[i].id === id) return TOPICS[i]; return null; }
  function allPosters() {
    var p = D.posters || {};
    return (p.old || []).concat(p.new || []);
  }
  function findDoc(id) {
    for (var i = 0; i < DOCS.length; i++) if (DOCS[i].id === id) return DOCS[i];
    for (var j = 0; j < D.refs.length; j++) if (D.refs[j].id === id) return D.refs[j];
    var _ps = allPosters();
    for (var _i = 0; _i < _ps.length; _i++) if (_ps[_i].id === id) return _ps[_i];
    return null;
  }
  function sectionCounts(s) {
    var docs = 0;
    s.topics.forEach(function (t) { docs += t.docs.length; });
    return { topics: s.topics.length, docs: docs };
  }

  /* ---------------- home ---------------- */
  function renderHome() {
    var totalDocs = 0;
    D.sections.forEach(function (s) { totalDocs += sectionCounts(s).docs; });
    var html = '';
    html += '<section class="hero">' +
      '<div class="hero-logo"><img src="img/logo-256.png" alt=""></div>' +
      '<div class="hero-txt"><h1>' + esc(D.unit.name) + '</h1>' +
      '<p>' + esc(D.unit.admin) + ' · ' + esc(D.unit.dir) + '</p>' +
      '<div class="stats"><span>' + TOPICS.length + ' موضوع</span><span>' + totalDocs + ' مستند في الأقسام</span><span>إصدار ' + esc(window.APP_VERSION || (window.APP_UPDATE_CONFIG && window.APP_UPDATE_CONFIG.appVersion) || '') + '</span></div>' +
      '</div></section>';

    html += '<div class="searchbox"><svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="11" cy="11" r="6.5"/><path d="M16 16l4.5 4.5"/></svg>' +
      '<input id="homeSearch" type="search" inputmode="search" placeholder="ابحث في السياسات والسجلات والنماذج…" autocomplete="off"></div>';
    html += '<div id="homeResults" hidden></div>';

    html += '<h2 class="sec-title">الأقسام <small>' + (D.sections.length + 2) + ' أقسام</small></h2><div class="grid">';
    D.sections.forEach(function (s) {
      var c = sectionCounts(s);
      html += '<a class="scard" href="#/s/' + s.id + '" style="--accent:' + (ACCENT[s.id] || '#0a63d6') + '">' +
        '<span class="sicon">' + icon(s.icon) + '</span>' +
        '<span class="stitle">' + esc(s.title) + '</span>' +
        '<span class="sdesc">' + esc(s.desc) + '</span>' +
        '<span class="smeta">' + (c.topics ? c.topics + ' موضوع' + (c.docs ? ' · ' + c.docs + ' مستند' : '') : 'قيد الإضافة') + '</span>' +
        '</a>';
    });
    html += '<a class="scard" href="#/rooms" style="--accent:#0f766e"><span class="sicon">' + icon('doc') + '</span>' +
      '<span class="stitle">غرف الوحدة</span>' +
      '<span class="sdesc">أماكن الوحدة على الدورين: سياسات كل مكان ومواده الخطرة ونفاياته وتقييم مخاطره</span>' +
      '<span class="smeta">' + ROOMS.length + ' مكان</span></a>';
    html += '<a class="scard" href="#/posters" style="--accent:#b45309"><span class="sicon">' + icon('doc') + '</span>' +
      '<span class="stitle">البوسترات</span>' +
      '<span class="sdesc">بوسترات الوحدة المعلقة، والتصميمات الجديدة المعتمدة</span>' +
      '<span class="smeta">' + allPosters().length + ' بوستر</span></a>';
    html += '</div>';

    html += '<h2 class="sec-title">الوثائق المرجعية</h2><div class="dlist">';
    D.refs.forEach(function (r) { html += refRow(r); });
    html += '</div>';

    html += '<h2 class="sec-title">الإعدادات</h2><div class="dlist">' +
      '<button class="doc" id="homeSettings" type="button"><span class="dicon">' + icon('gear') + '</span>' +
      '<span class="dmain"><strong>الإعدادات</strong><small>بيانات المستخدم · لوحة التحكم · خروج</small></span>' +
      '<span class="chev">' + icon('chev') + '</span></button></div>';

    view.innerHTML = html;
    wireDocRows(view);
    var hs = document.getElementById('homeSettings');
    if (hs) hs.addEventListener('click', function () {
      if (window.APP_SETTINGS_OPEN) window.APP_SETTINGS_OPEN();
    });

    var input = document.getElementById('homeSearch');
    var results = document.getElementById('homeResults');
    input.addEventListener('input', function () {
      var q = input.value.trim();
      if (!q) { results.hidden = true; results.innerHTML = ''; return; }
      results.hidden = false;
      results.innerHTML = '<h2 class="sec-title">نتائج البحث</h2>' + searchHTML(q, true);
      wireDocRows(results);
    });
  }

  /* ---------------- section ---------------- */
  function renderSection(id) {
    var s = null;
    D.sections.forEach(function (x) { if (x.id === id) s = x; });
    if (!s) return renderHome();

    var html = crumbs([['الرئيسية', '#/'], [s.title, null]]);
    html += '<h1 class="page-title">' + esc(s.title) + '</h1>';
    html += '<p class="page-sub">' + esc(s.desc) + '</p>';

    if (!s.topics.length) {
      html += '<div class="empty"><strong>البروتوكولات هتتضاف هنا</strong>' +
        'بروتوكولات الاستقبال (لدغ العقرب، الثعابين، التيتانوس) هتتنشر في القسم ده أول ما توصل المستندات الرسمية من الوحدة.</div>';
      view.innerHTML = html;
      return;
    }

    html += '<div class="tlist">';
    s.topics.forEach(function (t) {
      var recs = 0, pols = 0;
      t.docs.forEach(function (d) { if (d.kind === 'record') recs++; else pols++; });
      var href = '#/t/' + t.id;
      html += '<a class="tcard" href="' + href + '"><div class="tmain">' +
        '<span class="code">' + esc(t.code || '') + '</span>' +
        '<h3>' + esc(t.title) + '</h3>' +
        '<div class="meta">' + (t.guide ? ('<i>دليل PDF</i>' + ((t.docs.length && t.docs[0].pages) ? '<i>' + t.docs[0].pages + ' صفحة</i>' : '')) : (t.ini ? '<i>' + pagesAr(t.policyPages) + '</i>' : (t.policyPdf ? '<i>' + (s.id === 'msds' ? 'صحيفة بيانات سلامة · ' + t.policyPages + ' صفحة' : 'سياسة ' + t.policyPages + ' صفحة') + '</i>' : '<i>' + (s.id === 'gsr' ? 'متطلب سلامة' : 'بروتوكول معتمد') + '</i>'))) +
        ((t.guide || t.direct) ? '' : (pols ? '<i>' + pols + ' مستند مساند</i>' : '')) +
        (recs ? '<i>' + recs + (t.policyPdf ? ' سجل ونموذج' : ' مستند') + '</i>' : '') +
        '</div></div><span class="chev">' + icon('chev') + '</span></a>';
    });
    html += '</div>';
    view.innerHTML = html;
  }

  /* ---------------- topic ---------------- */
  function isMsds(t) { return !!(t && t.section && t.section.id === 'msds'); }
  var currentTab = 'policy';

  /* ---------------- المبادرات ---------------- */
  function pagesAr(n) {
    n = Number(n) || 0;
    if (n === 1) return 'صفحة واحدة';
    if (n === 2) return 'صفحتان';
    if (n >= 3 && n <= 10) return n + ' صفحات';
    return n + ' صفحة';
  }
  function iniRow(label, val) {
    if (!val) return '';
    return '<div class="inirow"><span>' + esc(label) + '</span><strong>' + esc(val) + '</strong></div>';
  }
  function iniList(title, items, cls) {
    if (!items || !items.length) return '';
    var h = '<h2 class="sec-title">' + esc(title) + '</h2>';
    h += '<ul class="inilist' + (cls ? ' ' + cls : '') + '">';
    items.forEach(function (x) { h += '<li>' + esc(x) + '</li>'; });
    return h + '</ul>';
  }
  function renderInitiative(t) {
    var I = t.ini || {};
    var html = crumbs([['الرئيسية', '#/'], ['المبادرات', '#/s/initiatives'], [t.title, null]]);
    if (t.code) html += '<span class="code">' + esc(t.code) + '</span>';
    html += '<h1 class="page-title">' + esc(t.title) + '</h1>';
    if (t.sub) html += '<p class="page-sub">' + esc(t.sub) + '</p>';

    html += '<div class="inicard">' +
      iniRow('الفئة المستهدفة', I.target) + iniRow('التكلفة', I.cost) +
      iniRow('مكان التقديم', I.place) + iniRow('بداية المبادرة', I.start) +
      iniRow('الخط الساخن', I.hotline) + iniRow('التصنيف', I.tag) + '</div>';

    if (I.about && I.about.length) {
      html += '<h2 class="sec-title">عن المبادرة</h2>';
      I.about.forEach(function (p) {
        html += '<div class="inibox">' + esc(p) + '</div>';
      });
    }
    if (I.services && I.services.length) {
      html += '<h2 class="sec-title">الخدمات</h2>';
      I.services.forEach(function (s) {
        html += '<div class="inibox"><strong style="display:block;margin-bottom:6px;color:#12233a">' + esc(s.title || '') + '</strong>';
        if (s.items && s.items.length) {
          html += '<ul class="inilist">';
          s.items.forEach(function (x) { html += '<li>' + esc(x) + '</li>'; });
          html += '</ul>';
        }
        html += '</div>';
      });
    }
    if (I.steps && I.steps.length) {
      html += '<h2 class="sec-title">طريقة التشغيل</h2><ol class="inilist iniol">';
      I.steps.forEach(function (x) { html += '<li>' + esc(x) + '</li>'; });
      html += '</ol>';
    }
    html += iniList('دور الوحدة', I.role);
    html += iniList('مستندات المنتفع', I.citizen_docs);
    html += iniList('السجلات المطلوبة في الوحدة', I.unit_docs);
    html += iniList('مؤشرات المتابعة', I.kpis);
    if (I.gahar && I.gahar.length) {
      html += '<h2 class="sec-title">متطلبات GAHAR المرتبطة</h2><div class="dlist">';
      I.gahar.forEach(function (g) {
        html += '<div class="doc" style="cursor:default"><span class="dicon">' + icon('shield') + '</span>' +
          '<span class="dmain"><strong>' + esc(g.title || '') + '</strong><small>' + esc(g.code || '') + '</small></span></div>';
      });
      html += '</div>';
    }
    html += iniList('ملاحظات', I.notes);

    if (t.policyDrive || t.policyPdf) {
      html += '<div class="policy" style="margin-top:18px">' +
        '<span class="picon">' + icon('doc') + '</span>' +
        '<div><h3>صفحة المبادرة كاملة</h3><p>' + (t.policyPages ? pagesAr(t.policyPages) : 'PDF') + '</p></div>' +
        '<button class="open" type="button" id="iniPdf">اقرأ</button></div>';
    }
    if (I.src) {
      html += '<p style="margin:14px 0 0;font-size:12px;color:#7b8798">المصدر الرسمي: ' +
        '<a href="' + esc(I.src) + '" target="_blank" rel="noopener" style="color:#0a63d6">بوابة ١٠٠ مليون صحة</a></p>';
    }
    view.innerHTML = html;
    var b = document.getElementById('iniPdf');
    if (b) b.addEventListener('click', function () { openInitiativePdf(t); });
    return;
  }

  function openInitiativePdf(t) {
    if (t.policyPdf) { showViewer({ file: t.policyPdf, title: t.title, word: '' }); return; }
    if (t.policyDrive) { openExternal('https://drive.google.com/file/d/' + encodeURIComponent(t.policyDrive) + '/view'); return; }
    toast('لا يوجد ملف للمبادرة دي');
  }

  function renderTopic(id) {
    currentTab = 'policy';
    var t = topicById(id);
    if (!t) return renderHome();
    if (t.ini) return renderInitiative(t);
    var pols = t.docs.filter(function (d) { return d.kind === 'policy'; });
    var recs = t.docs.filter(function (d) { return d.kind === 'record'; });

    var html = crumbs([['الرئيسية', '#/'], [t.section.title, '#/s/' + t.section.id], [t.title, null]]);
    if (t.code) html += '<span class="code">' + esc(t.code) + '</span>';
    html += '<h1 class="page-title">' + esc(t.title) + '</h1>';
    if (t.body) {
      var _bp = [];
      if (t.section && t.section.id === 'gsr') _bp.push('متطلب سلامة');
      if (t.docs.length) _bp.push(t.docs.length + ' مستند');
      if (_bp.length) html += '<p class="page-sub">' + _bp.join(' · ') + '</p>';
      html += '<div class="empty" style="text-align:right;border-style:solid;background:#fff;color:#2b3a4d;font-size:16px;line-height:2;padding:16px">' + esc(t.body) + '</div>';
      if (t.docs.length) {
        html += '<h2 class="sec-title">ملف المتطلب <small>' + t.docs.length + '</small></h2><div class="dlist">';
        t.docs.forEach(function (d) { html += docRow(d); });
        html += '</div>';
      }
      view.innerHTML = html;
      wireDocRows(view);
      return;
    }

    if (!t.policyPdf) {
      html += '<p class="page-sub">' + (t.guide ? 'دليل' : 'بروتوكول معتمد') + ' · ' + t.docs.length + ' مستند</p>';
      if (t.desc) html += '<div class="empty" style="text-align:right;border-style:solid;background:#fff;color:#3d5069">' + esc(t.desc) + '</div>';
      html += '<div class="dlist" style="margin-top:12px">';
      t.docs.forEach(function (d) { html += docRow(d); });
      html += '</div>';
      view.innerHTML = html;
      wireDocRows(view);
      return;
    }

    var _sub = [];
    if (t.policyPages) _sub.push(isMsds(t) ? ('صحيفة بيانات سلامة كيميائية · ' + t.policyPages + ' صفحة') : (t.policyPages + ' صفحة سياسة'));
    if (pols.length) _sub.push(pols.length + ' مستند مساند');
    if (recs.length) _sub.push(recs.length + ' سجل ونموذج');
    html += '<p class="page-sub">' + _sub.join(' · ') + '</p>';

    html += '<div class="tabs" role="tablist">' +
      '<button role="tab" data-tab="policy" aria-selected="' + (currentTab === 'policy') + '">' + (isMsds(t) ? 'الصحيفة' : 'السياسة/الإجراء') + '</button>' +
      '<button role="tab" data-tab="records" aria-selected="' + (currentTab === 'records') + '">السجلات والنماذج<b>' + recs.length + '</b></button>' +
      '</div>';

    html += '<div id="tabBody"></div>';
    view.innerHTML = html;

    var tabs = view.querySelectorAll('.tabs button');
    Array.prototype.forEach.call(tabs, function (b) {
      b.addEventListener('click', function () {
        currentTab = b.getAttribute('data-tab');
        Array.prototype.forEach.call(tabs, function (x) { x.setAttribute('aria-selected', String(x === b)); });
        paintTab(t, pols, recs);
      });
    });
    paintTab(t, pols, recs);
  }

  function paintTab(t, pols, recs) {
    var body = document.getElementById('tabBody');
    var html = '';
    if (currentTab === 'policy') {
      html += '<div class="policy">' +
        '<span class="picon">' + icon('policy') + '</span>' +
        '<div><h3>' + (isMsds(t) ? 'نص الصحيفة كامل' : 'نص السياسة كامل') + '</h3><p>' + esc(t.code) + ' · ' + t.policyPages + ' صفحة</p></div>' +
        '<button class="open" data-open="' + esc(t.policyPdf.replace('.pdf', '')) + '">اقرأ</button>' +
        (t.policyWord ? '<a class="open" style="margin-inline-start:8px" target="_blank" rel="noopener" href="' + esc(wordUrl(t.policyWord)) + '">فتح Word</a>' : '') +
        '</div>';
      if (pols.length) {
        html += '<h2 class="sec-title">مستندات مساندة</h2><div class="dlist">';
        pols.forEach(function (d) { html += docRow(d); });
        html += '</div>';
      } else if (t.docs.length) {
        html += '<div class="empty" style="text-align:right;border-style:solid;background:#fff"><strong>السجلات والنماذج في التبويب التاني</strong>' + (isMsds(t) ? 'الصحيفة' : 'السياسة') + ' دي ملهاش مستندات مساندة، لكن ليها ' + recs.length + ' سجل ونموذج — افتح تبويب «السجلات والنماذج».</div>';
      }
      if (!t.docs.length) {
        html += '<div class="empty"><strong>مفيش سجلات مرفقة بالسياسة دي</strong>' + (isMsds(t) ? 'الصحيفة' : 'السياسة') + ' نفسها كاملة في الملف فوق.</div>';
      }
    } else {
      if (recs.length) {
        html += '<div class="dlist">';
        recs.forEach(function (d) { html += docRow(d); });
        html += '</div>';
      } else {
        html += '<div class="empty"><strong>مفيش سجلات أو نماذج في الموضوع ده</strong>لو فيه نماذج خاصة بالسياسة دي هتتضاف هنا.</div>';
      }
    }
    body.innerHTML = html;
    var openBtn = body.querySelector('[data-open]');
    if (openBtn) openBtn.addEventListener('click', function () { openPolicy(t); });
    wireDocRows(body);
  }

  function openPolicy(t) {
    var pdfId = t.policyPdfId || t.policyDrive;
    if (!pdfId) { toast('لا يوجد ملف PDF للمعاينة'); return; }
    openExternal('https://drive.google.com/file/d/' + encodeURIComponent(pdfId) + '/view');
  }

  /* ---------------- refs ---------------- */
  function renderRefs() {
    var html = crumbs([['الرئيسية', '#/'], ['الوثائق المرجعية', null]]);
    html += '<h1 class="page-title">الوثائق المرجعية</h1>';
    html += '<p class="page-sub">معايير GAHAR ومتطلبات الجودة ودليل التشغيل — المرجع الأساسي لكل سياسات الوحدة. الكتيّبات الكبيرة متاحة في فولدر «تطبيق وحدة أبو هريرة» على Google Drive.</p>';
    html += '<div class="dlist">';
    D.refs.forEach(function (r) { html += refRow(r); });
    html += '</div>';
    view.innerHTML = html;
    wireDocRows(view);
  }

  /* ---------------- posters ---------------- */
  function posterCard(x) {
    var badge = x.file ? '<span class="pbadge">PDF</span>' : '';
    return '<button class="pcard" data-doc="' + esc(x.id) + '">' +
      '<span class="pthumb"><img src="' + esc(x.img) + '" alt="" loading="lazy"></span>' +
      '<span class="pname">' + esc(x.title) + '</span>' + badge + '</button>';
  }

  function renderPosters() {
    var p = D.posters || {};
    var olds = p.old || [], news = p.new || [];
    var html = crumbs([['الرئيسية', '#/'], ['البوسترات', null]]);
    html += '<h1 class="page-title">البوسترات</h1>';
    html += '<p class="page-sub">البوسترات المعلقة في الوحدة زي ما هي، والتصميمات الجديدة المعتمدة. دوس على أي بوستر يفتح بالحجم الكامل — وتقدر تزوّم بإصبعين.</p>';
    html += '<h2 class="sec-title">بوسترات الوحدة <small>' + olds.length + ' بوستر</small></h2><div class="pgrid">';
    olds.forEach(function (x) { html += posterCard(x); });
    html += '</div>';
    html += '<h2 class="sec-title">بوسترات السلامة المصممة <small>' + news.length + ' بوستر</small></h2><div class="pgrid">';
    news.forEach(function (x) { html += posterCard(x); });
    html += '</div>';
    view.innerHTML = html;
    wireDocRows(view);
  }

  /* ---------------- doc rows ---------------- */
  function sourceLine(src) {
    if (!src) return '';
    var bits = [src.label || 'المصدر غير مذكور في الملف'];
    if (src.ref) bits.push(src.ref);
    if (src.pages) bits.push(src.pages);
    if (src.year) bits.push('إصدار ' + src.year);
    var cls = src.kind === 'gahar' ? 'src gahar' : 'src';
    return '<span class="' + cls + '">' + esc(bits.join(' · ')) + '</span>';
  }

  function docRow(d) {
    var kind = d.kind === 'policy' ? 'policy' : 'record';
    return '<button class="doc" data-doc="' + esc(d.id) + '">' +
      '<span class="dicon">' + icon(kind === 'policy' ? 'policy' : 'doc') + '</span>' +
      '<span class="dmain"><strong>' + esc(d.title) + '</strong>' +
      '<small><span class="chip ' + kind + '">' + esc(d.type || 'مستند') + '</span>' + (d.pages ? d.pages + ' صفحة' : '') + '</small>' +
      sourceLine(d.source) + '</span>' +
      '<span class="chev">' + icon('chev') + '</span></button>';
  }

  function refRow(r) {
    if (!r.file && !r.img) {
      return '<div class="doc doc-static"><span class="dicon">' + icon('book') + '</span>' +
        '<span class="dmain"><strong>' + esc(r.title) + '</strong>' +
        '<small><span class="chip drive">متاح في فولدر درايف</span>' + (r.pages ? r.pages + ' صفحة · ' : '') + 'غير مضمّن في التطبيق</small></span></div>';
    }
    return '<button class="doc" data-doc="' + esc(r.id) + '"><span class="dicon">' + icon('book') + '</span>' +
      '<span class="dmain"><strong>' + esc(r.title) + '</strong>' +
      '<small><span class="chip policy">مرجع</span>' + (r.pages ? r.pages + ' صفحة' : '') + '</small></span>' +
      '<span class="chev">' + icon('chev') + '</span></button>';
  }

  function wireDocRows(root) {
    var rows = root.querySelectorAll('[data-doc]');
    Array.prototype.forEach.call(rows, function (r) {
      r.addEventListener('click', function () { location.hash = '#/v/' + r.getAttribute('data-doc'); });
    });
  }

  function crumbs(items) {
    return '<div class="crumbs">' + items.map(function (it, i) {
      var txt = esc(it[0]);
      var node = it[1] ? '<a href="' + it[1] + '">' + txt + '</a>' : '<span style="opacity:1;color:#8a9aae">' + txt + '</span>';
      return (i ? '<span>‹</span>' : '') + node;
    }).join('') + '</div>';
  }

  /* ---------------- search ---------------- */
  function searchHTML(q, inline) {
    var nq = norm(q);
    var tHits = TOPICS.filter(function (t) {
      return norm(t.title).indexOf(nq) > -1 || norm(t.code).indexOf(nq) > -1 || norm(t.section.title).indexOf(nq) > -1 || norm(t.desc).indexOf(nq) > -1 || norm(t.body).indexOf(nq) > -1;
    });
    var dHits = DOCS.filter(function (d) {
      return norm(d.title).indexOf(nq) > -1 || norm(d.type).indexOf(nq) > -1 || norm((d.topic && d.topic.title) || '').indexOf(nq) > -1 || norm(d.keywords).indexOf(nq) > -1 || norm(d.body).indexOf(nq) > -1 || norm(d.desc).indexOf(nq) > -1;
    });
    var rHits = D.refs.filter(function (r) { return norm(r.title).indexOf(nq) > -1; });
    var pHits = allPosters().filter(function (p) {
      return norm(p.title).indexOf(nq) > -1 || norm(p.type || '').indexOf(nq) > -1;
    });
    var roomHits = ROOMS.filter(function (r) { return norm(r.name).indexOf(nq) > -1; });

    if (!tHits.length && !dHits.length && !rHits.length && !pHits.length && !roomHits.length) {
      return '<div class="hint">مفيش نتائج لـ «' + esc(q) + '».<br>جرّب كلمة تانية زي «حريق» أو «نفايات» أو «سقوط».</div>';
    }
    var html = '';
    function capNote(total, shown, what) {
      return total > shown ? '<div class="hint">فيه ' + (total - shown) + ' ' + what + ' كمان مش ظاهرين — ضيّق البحث.</div>' : '';
    }
    if (roomHits.length) {
      html += '<div class="res-group">غرف الوحدة (' + roomHits.length + ')</div>' + capNote(roomHits.length, inline ? 6 : 40, 'غرفة');
      roomHits.slice(0, inline ? 6 : 40).forEach(function (r) {
        html += '<a class="res" href="' + roomHref(r) + '"><span class="dicon">' + icon('doc') + '</span>' +
          '<span class="rmain"><strong>' + esc(r.name) + '</strong><small>' + esc(r.floor) + ' · مكان ' + r.n + '</small></span></a>';
      });
    }
    if (tHits.length) {
      html += '<div class="res-group">المواضيع (' + tHits.length + ')</div>' + capNote(tHits.length, inline ? 6 : 40, 'موضوع');
      tHits.slice(0, inline ? 6 : 40).forEach(function (t) {
        html += '<a class="res" href="#/t/' + t.id + '"><span class="dicon">' + icon('policy') + '</span>' +
          '<span class="rmain"><strong>' + esc(t.title) + '</strong><small>' + esc(t.section.title) + ' · ' + esc(t.code) + '</small></span></a>';
      });
    }
    if (dHits.length) {
      html += '<div class="res-group">المستندات (' + dHits.length + ')</div>' + capNote(dHits.length, inline ? 12 : 60, 'مستند');
      dHits.slice(0, inline ? 12 : 60).forEach(function (d) {
        html += '<button class="res" data-doc="' + esc(d.id) + '"><span class="dicon">' + icon('doc') + '</span>' +
          '<span class="rmain"><strong>' + esc(d.title) + '</strong><small>' + esc(d.type) + ' · ' + esc((d.topic && d.topic.title) || '') + '</small></span></button>';
      });
    }
    if (rHits.length) {
      html += '<div class="res-group">المرجعيات (' + rHits.length + ')</div>';
      rHits.forEach(function (r) {
        html += '<button class="res" data-doc="' + esc(r.id) + '"><span class="dicon">' + icon('book') + '</span>' +
          '<span class="rmain"><strong>' + esc(r.title) + '</strong><small>مرجع · ' + r.pages + ' صفحة</small></span></button>';
      });
    }
    if (pHits.length) {
      html += '<div class="res-group">البوسترات (' + pHits.length + ')</div>';
      pHits.forEach(function (p) {
        html += '<button class="res" data-doc="' + esc(p.id) + '"><span class="dicon">' + icon('doc') + '</span>' +
          '<span class="rmain"><strong>' + esc(p.title) + '</strong><small>بوستر · ' + esc(p.type || '') + '</small></span></button>';
      });
    }
    return html;
  }

  var sheet = document.getElementById('searchSheet');
  var searchInput = document.getElementById('searchInput');
  var searchResults = document.getElementById('searchResults');

  function openSearch() {
    sheet.hidden = false;
    document.body.style.overflow = 'hidden';
    searchInput.value = '';
    searchResults.innerHTML = '<div class="hint">اكتب كلمة من اسم السياسة أو السجل<br>مثال: حريق، نفايات، سقوط، أدوية، تخزين</div>';
    setTimeout(function () { searchInput.focus(); }, 60);
  }
  function closeSearch() {
    sheet.hidden = true;
    document.body.style.overflow = '';
  }
  searchInput.addEventListener('input', function () {
    var q = searchInput.value.trim();
    if (!q) {
      searchResults.innerHTML = '<div class="hint">اكتب كلمة من اسم السياسة أو السجل<br>مثال: حريق، نفايات، سقوط، أدوية، تخزين</div>';
      return;
    }
    searchResults.innerHTML = searchHTML(q, false);
    wireDocRows(searchResults);
  });
  var sb = document.getElementById('searchBtn');
  if (sb) sb.addEventListener('click', openSearch);
  document.getElementById('navSearch').addEventListener('click', function (e) { e.preventDefault(); openSearch(); });
  document.getElementById('searchClose').addEventListener('click', closeSearch);

  /* ---------------- pdf viewer ---------------- */
  var V = { doc: null, page: 1, zoom: 1, total: 1 };
  var viewerEl = document.getElementById('viewer');
  var canvas = document.getElementById('vCanvas');
  var loading = document.getElementById('vLoading');

  if (window.pdfjsLib) {
    try { pdfjsLib.GlobalWorkerOptions.workerSrc = new URL('assets/pdfjs/pdf.worker.min.js', location.href).href; }
    catch (e) { pdfjsLib.GlobalWorkerOptions.workerSrc = 'assets/pdfjs/pdf.worker.min.js'; }
  }

  function b64ToBytes(b64) {
    var s = String(b64).replace(/[^A-Za-z0-9+/=]/g, '');
    var bin = atob(s);
    var u = new Uint8Array(bin.length);
    for (var i = 0; i < bin.length; i++) u[i] = bin.charCodeAt(i);
    return u;
  }

  function mkErr(msg, route, url) {
    var e = new Error(msg);
    e.__diag = route + (url ? ' · ' + String(url).slice(0, 120) : '');
    return e;
  }

  function openExternal(url) {
    var C = window.Capacitor;
    try {
      if (C && C.Plugins && C.Plugins.Browser && C.Plugins.Browser.open) { C.Plugins.Browser.open({ url: url }); return; }
    } catch (e) { }
    try { window.open(url, '_blank'); } catch (e2) { }
  }

  function writeChunks(fs, path, b64, onProgress) {
    var CH = 3 * 1024 * 1024;
    if (b64.length % 4) b64 = b64.slice(0, b64.length - (b64.length % 4));
    var parts = [], i = 0;
    while (i < b64.length) { parts.push(b64.slice(i, i + CH)); i += CH; }
    if (!parts.length) parts.push('');
    if (onProgress) onProgress('جاري حفظ المستند…');
    var p = fs.writeFile({ path: path, data: parts[0], directory: 'CACHE', recursive: true });
    for (var k = 1; k < parts.length; k++) {
      p = p.then((function (chunk) {
        return function () { return fs.appendFile({ path: path, data: chunk, directory: 'CACHE' }); };
      })(parts[k]));
    }
    return p;
  }

  function pdfLooksComplete(bytes, expected) {
    if (!bytes || bytes.length < 1000) return false;
    if (expected && Math.abs(bytes.length - expected) > 512) return false;
    if (bytes[0] !== 0x25 || bytes[1] !== 0x50 || bytes[2] !== 0x44 || bytes[3] !== 0x46) return false;
    var n = bytes.length, tail = '', i = Math.max(0, n - 2048);
    for (; i < n; i++) tail += String.fromCharCode(bytes[i]);
    return tail.indexOf('%%EOF') > -1;
  }

  function nativeFetchDoc(item, progress) {
    var C = window.Capacitor;
    var HTTP = C && C.Plugins ? C.Plugins.CapacitorHttp : null;
    var FS = C && C.Plugins ? C.Plugins.Filesystem : null;
    if (!HTTP || !HTTP.get) return Promise.reject(mkErr('CapacitorHttp مش متاح', 'no-plugin', ''));
    if (!FS) return Promise.reject(mkErr('Filesystem مش متاح', 'no-plugin', ''));
    var name = cacheName(item);
    var tries = 0;
    function one(u) {
      tries++;
      progress('جاري تحميل المستند…');
      return HTTP.get({ url: u, responseType: 'arraybuffer', followRedirects: true, connectTimeout: 30000, readTimeout: 180000 })
        .then(function (res) {
          var status = res && res.status;
          var data = res && res.data;
          if (typeof data !== 'string') {
            var u8 = new Uint8Array(data || []);
            var acc = '', CH = 8192;
            for (var i = 0; i < u8.length; i += CH) {
              acc += String.fromCharCode.apply(null, u8.subarray(i, Math.min(i + CH, u8.length)));
            }
            data = btoa(acc);
          }
          if (data.indexOf('JVBERi0') === 0) return data;
          if (tries < 3 && /<form|confirm=|uuid=/i.test(data.slice(0, 4000))) {
            var m = data.match(/name="uuid"\s+value="([^"]+)"/i) || data.match(/[?&;]uuid=([\w-]+)/i);
            if (m) return one(pdfBytesUrl(item.drive) + '&uuid=' + encodeURIComponent(m[1]));
          }
          throw mkErr('الرد مش ملف PDF (HTTP ' + status + ')', 'capacitor-http', u);
        });
    }
    return one(pdfBytesUrl(item.drive)).then(function (b64) {
      return writeChunks(FS, name, b64, progress);
    }).then(function () {
      return FS.readFile({ path: name, directory: 'CACHE' });
    }).then(function (r) {
      var bytes = b64ToBytes(r.data);
      if (!pdfLooksComplete(bytes, item.size)) {
        return dropCache(item).then(function () {
          return FS.readFile({ path: name, directory: 'CACHE' }).catch(function () { return null; });
        }).then(function () { throw mkErr('الملف نزل ناقص', 'incomplete', ''); });
      }
      return { data: bytes };
    });
  }

  function resolveDocUrl(item, progress) {
    if (item.drive && IS_NATIVE) {
      return nativeFetchDoc(item, progress);
    }
    if (item.drive) {
      progress('جاري تحميل المستند…');
      return fetch(pdfBytesUrl(item.drive)).then(function (r) {
        if (!r.ok) throw new Error('HTTP ' + r.status);
        return r.blob();
      }).then(function (b) {
        V.blobUrl = URL.createObjectURL(b);
        return V.blobUrl;
      });
    }
    return Promise.resolve('pdfs/' + item.file);
  }

  var PDF_OPTS = { cMapUrl: 'assets/pdfjs/cmaps/', cMapPacked: true, standardFontDataUrl: 'assets/pdfjs/standard_fonts/', disableFontFace: true, useSystemFonts: false, isEvalSupported: false };

  function withPdfOptions(src) {
    var o = {}, k;
    if (typeof src === 'string') o.url = src; else for (k in src) o[k] = src[k];
    for (k in PDF_OPTS) o[k] = PDF_OPTS[k];
    return o;
  }

  var VWORD_PARENT = null;
  var VDF = { id: '' };
  function viewerSrc(id) {
    return 'https://drive.google.com/file/d/' + encodeURIComponent(id) + '/preview';
  }
  function openDocFrame(id, title) {
    var box = document.getElementById('docFrame');
    var fr = document.getElementById('dfIframe');
    VDF.id = id || '';
    document.getElementById('dfTitle').textContent = title || 'ملف Word';
    fr.src = viewerSrc(id);
    box.hidden = false;
    document.body.style.overflow = 'hidden';
  }
  function closeDocFrame() {
    var box = document.getElementById('docFrame');
    if (!box || box.hidden) return;
    box.hidden = true;
    document.getElementById('dfIframe').src = 'about:blank';
    document.body.style.overflow = '';
  }
  function setWordBtn(wordId) {
    var el = document.getElementById('vWord');
    if (!wordId) { if (el && el.parentNode) { VWORD_PARENT = el.parentNode; el.parentNode.removeChild(el); } return; }
    if (!el) {
      el = document.createElement('a');
      el.id = 'vWord'; el.className = 'iconbtn'; el.textContent = 'Word';
      el.style.fontSize = '11px'; el.style.fontWeight = '700'; el.style.textDecoration = 'none';
      el.target = '_blank'; el.rel = 'noopener';
      var anchor = document.getElementById('vDownload');
      var parent = VWORD_PARENT || (anchor && anchor.parentNode);
      if (parent) parent.insertBefore(el, anchor);
    }
    el.setAttribute('role', 'button');
    el.onclick = function (e) { e.preventDefault(); openDocFrame(wordId); };
    el.hidden = false;
  }
  function localPdf(file) {
    var L = window.LOCAL_PDFS || {};
    return !!(file && L[file]);
  }
  /* على الويب: أي مستند موجود على درايف بس ومش محمّل محليًا يفتح معاينة درايف (fetch بيتلغى بـ CORS) */
  function webDriveFallback(item) {
    if (IS_NATIVE || !item || !item.drive) return false;
    if (localPdf(item.file)) return false;
    openDocFrame(item.drive, item.title || 'مستند');
    return true;
  }

  function showViewer(item) {
    if (webDriveFallback(item)) return;
    if (!item || (!item.file && !item.img)) return;
    V.imgMode = false;
    V.imgEl = null;
    document.getElementById('vPageInput').style.display = '';
    viewerEl.hidden = false;
    document.body.style.overflow = 'hidden';
    document.getElementById('vTitle').textContent = item.title;
    var metaTxt = (item.type ? item.type + ' · ' : '') + (item.pages ? item.pages + ' صفحة' : '');
    if (item.source) {
      var bits = [item.source.label || ''];
      if (item.source.ref) bits.push(item.source.ref);
      if (item.source.pages) bits.push(item.source.pages);
      if (item.source.year) bits.push('إصدار ' + item.source.year);
      metaTxt += ' · ' + bits.filter(Boolean).join(' · ');
    }
    document.getElementById('vMeta').textContent = metaTxt;
    V.item = item;
    setWordBtn(item.word);
    V.zoom = 1;
    V.page = 1;
    loading.hidden = false;
    loading.textContent = 'جاري تحميل المستند…';
    canvas.style.display = 'none';
    if (V.doc && V.doc.destroy) { try { V.doc.destroy(); } catch (e) { } }
    V.doc = null;
    if (item.img) {
      var im = new Image();
      im.onload = function () {
        V.imgMode = true; V.imgEl = im; V.total = 1; V.page = 1;
        document.getElementById('vPageTotal').textContent = '';
        document.getElementById('vPageInput').style.display = 'none';
        document.getElementById('vPrev').disabled = true;
        document.getElementById('vNext').disabled = true;
        loading.hidden = true;
        renderImage();
      };
      im.onerror = function () { loading.hidden = false; loading.textContent = 'تعذر تحميل البوستر.'; };
      im.src = item.img;
      return;
    }
    if (!window.pdfjsLib) { loading.textContent = 'عارض PDF مش محمّل.'; return; }
    if (isOffline()) {
      loading.hidden = false;
      loading.textContent = 'محتاج إنترنت لفتح المستند ده.';
      return;
    }
    var _watch = setTimeout(function () {
      if (V.doc) return;
      loading.hidden = false;
      loading.textContent = 'المستند بيتأخر في التحميل — جرّب تقفل وتفتح تاني.';
    }, 20000);
    resolveDocUrl(item, function (msg) { loading.hidden = false; loading.textContent = msg; }).then(function (src) {
      return pdfjsLib.getDocument(withPdfOptions(src)).promise;
    }).then(function (pdf) {
      clearTimeout(_watch);
      V.doc = pdf;
      V.total = pdf.numPages;
      document.getElementById('vPageTotal').textContent = '/ ' + pdf.numPages;
      document.getElementById('vPageInput').max = pdf.numPages;
      renderPage(1);
    }).catch(function (err) {
      if (item.drive && err && err.__diag && err.__diag.indexOf('incomplete') === 0) {
        openExternal(docUrl(item));
        closeViewer();
        return;
      }
      loading.hidden = false;
      var msg = isOffline() ? 'محتاج إنترنت لفتح المستند ده.' : 'تعذر تحميل المستند من الإنترنت. جرّب تاني.';
      var diag = err && err.__diag ? err.__diag : (err && err.message ? String(err.message).slice(0, 140) : '');
      loading.innerHTML = '<span>' + esc(msg) + '</span>' +
        (diag ? '<span class="vdiag">' + esc(diag) + '</span>' : '') +
        (item.drive ? '<button class="vopen" id="vOpenBrowser" type="button">افتح في المتصفح</button>' : '');
      var ob = document.getElementById('vOpenBrowser');
      if (ob) ob.addEventListener('click', function () {
        openExternal(driveUrl(item.drive));
      });
      if (window.console) console.warn('viewer', err);
    });
  }

  function renderImage() {
    if (!V.imgEl) return;
    var body = document.getElementById('vBody');
    var avail = Math.max(220, body.clientWidth - 20);
    var bw = V.imgEl.naturalWidth || 900, bh = V.imgEl.naturalHeight || 1280;
    var scale = (avail / bw) * V.zoom;
    var dpr = Math.min(window.devicePixelRatio || 1, 2);
    var w = Math.max(1, Math.floor(bw * scale)), h = Math.max(1, Math.floor(bh * scale));
    canvas.width = Math.floor(w * dpr);
    canvas.height = Math.floor(h * dpr);
    canvas.style.width = w + 'px';
    canvas.style.height = h + 'px';
    var ctx = canvas.getContext('2d');
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(V.imgEl, 0, 0, canvas.width, canvas.height);
    canvas.style.display = 'block';
    body.scrollTop = 0;
  }

  function renderPage(n) {
    if (V.imgMode) { renderImage(); return; }
    if (!V.doc) return;
    n = Math.max(1, Math.min(n, V.total));
    V.page = n;
    document.getElementById('vPageInput').value = n;
    document.getElementById('vPrev').disabled = n <= 1;
    document.getElementById('vNext').disabled = n >= V.total;
    V.doc.getPage(n).then(function (page) {
      var body = document.getElementById('vBody');
      var avail = Math.max(220, body.clientWidth - 20);
      var base = page.getViewport({ scale: 1 });
      var scale = (avail / base.width) * V.zoom;
      var dpr = Math.min(window.devicePixelRatio || 1, 2);
      var vp = page.getViewport({ scale: scale });
      canvas.width = Math.floor(vp.width * dpr);
      canvas.height = Math.floor(vp.height * dpr);
      canvas.style.width = vp.width + 'px';
      canvas.style.height = vp.height + 'px';
      var ctx = canvas.getContext('2d');
      var task = page.render({ canvasContext: ctx, viewport: vp, transform: dpr !== 1 ? [dpr, 0, 0, dpr, 0, 0] : null });
      return task.promise.then(function () {
        loading.hidden = true;
        canvas.style.display = 'block';
        body.scrollTop = 0;
      });
    }).catch(function () { });
  }

  (function initPinch() {
    var body = document.getElementById('vBody');
    if (!body) return;
    var startDist = 0, startZoom = 1, pinching = false, lastZoom = 1;
    function dist(t) {
      var dx = t[0].clientX - t[1].clientX, dy = t[0].clientY - t[1].clientY;
      return Math.sqrt(dx * dx + dy * dy);
    }
    body.addEventListener('touchstart', function (e) {
      if (e.touches.length === 2 && !viewerEl.hidden) {
        pinching = true; startDist = dist(e.touches); startZoom = V.zoom; lastZoom = V.zoom;
        canvas.style.transformOrigin = 'center center';
      }
    }, { passive: true });
    body.addEventListener('touchmove', function (e) {
      if (!pinching || e.touches.length !== 2) return;
      e.preventDefault();
      var f = dist(e.touches) / (startDist || 1);
      var z = Math.max(0.5, Math.min(4, startZoom * f));
      lastZoom = z;
      canvas.style.transform = 'scale(' + (z / V.zoom) + ')';
    }, { passive: false });
    function endPinch() {
      if (!pinching) return;
      pinching = false;
      canvas.style.transform = '';
      if (Math.abs(lastZoom - V.zoom) > 0.02) { V.zoom = lastZoom; renderPage(V.page); }
    }
    body.addEventListener('touchend', function (e) { V._pinched = true; setTimeout(function () { V._pinched = false; }, 400); endPinch(); }, { passive: true });
    body.addEventListener('touchcancel', endPinch, { passive: true });
    body.addEventListener('dblclick', function () {
      if (viewerEl.hidden) return;
      V.zoom = V.zoom > 1.6 ? 1 : Math.min(2.5, V.zoom + 1);
      renderPage(V.page);
    });
  })();

  function closeViewer() {
    var closing = V.item;
    if (V.blobUrl) { try { URL.revokeObjectURL(V.blobUrl); } catch (e) { } V.blobUrl = null; }
    if (closing && closing.drive) dropCache(closing);
    viewerEl.hidden = true;
    document.body.style.overflow = '';
    if (V.doc && V.doc.destroy) { try { V.doc.destroy(); } catch (e) { } }
    V.doc = null;
    V.imgMode = false;
    V.imgEl = null;
    document.getElementById('vPageInput').style.display = '';
    if (location.hash.indexOf('#/v/') === 0) {
      history.replaceState(null, '', lastRoute || '#/');
    }
  }

  function toast(msg) {
    var el = document.getElementById('toast');
    el.textContent = msg;
    el.hidden = false;
    clearTimeout(toast._t);
    toast._t = setTimeout(function () { el.hidden = true; }, 3200);
  }

  function nativePlugins() {
    var C = window.Capacitor;
    if (!C || !C.Plugins) return null;
    var FS = C.Plugins.Filesystem, SH = C.Plugins.Share;
    if (!FS || !SH) return null;
    return { FS: FS, SH: SH };
  }

  function saveCurrentDoc() {
    var item = V.item;
    if (!item) return;
    if (!item.file && !item.img) {
      if (item.drive) { openExternal(docUrl(item)); return; }
      toast('المستند ده مش متاح للتحميل');
      return;
    }
    var isImg = !!(item.img && !item.file);
    var url = isImg ? item.img : 'pdfs/' + item.file;
    var name = (item.title || 'مستند').replace(/[\\/:*?"<>|]/g, ' ').slice(0, 70) + (isImg ? '.jpg' : '.pdf');
    var nat = nativePlugins();
    if (!nat) {
      var a = document.createElement('a');
      a.href = url;
      a.download = name;
      document.body.appendChild(a);
      a.click();
      a.remove();
      return;
    }
    toast('جاري تجهيز الملف…');
    fetch(url).then(function (r) { return r.blob(); }).then(function (blob) {
      return new Promise(function (res, rej) {
        var fr = new FileReader();
        fr.onload = function () { res(String(fr.result).split(',')[1]); };
        fr.onerror = rej;
        fr.readAsDataURL(blob);
      });
    }).then(function (b64) {
      return nat.FS.writeFile({ path: name, data: b64, directory: 'CACHE', recursive: true });
    }).then(function (res) {
      return nat.SH.share({ title: item.title, url: res.uri });
    }).then(function () {
      toast('تم تجهيز الملف — اختار حفظ أو التطبيق اللي تحبه');
    }).catch(function (e) {
      toast('تعذر تجهيز الملف: ' + (e && e.message ? e.message : 'خطأ غير معروف'));
    });
  }

  document.getElementById('vDownload').addEventListener('click', saveCurrentDoc);
  document.getElementById('vClose').addEventListener('click', closeViewer);
  document.getElementById('vPrev').addEventListener('click', function () { renderPage(V.page - 1); });
  var _dfc = document.getElementById('dfClose');
  if (_dfc) _dfc.addEventListener('click', closeDocFrame);
  var _dfb = document.getElementById('dfBrowser');
  if (_dfb) _dfb.addEventListener('click', function () {
    if (VDF.id) openExternal('https://drive.google.com/file/d/' + encodeURIComponent(VDF.id) + '/view');
  });
  document.getElementById('vNext').addEventListener('click', function () { renderPage(V.page + 1); });
  document.getElementById('vZoomIn').addEventListener('click', function () { V.zoom = Math.min(2.5, V.zoom + 0.25); renderPage(V.page); });
  document.getElementById('vZoomOut').addEventListener('click', function () { V.zoom = Math.max(0.75, V.zoom - 0.25); renderPage(V.page); });
  document.getElementById('vPageInput').addEventListener('change', function () {
    renderPage(parseInt(this.value, 10) || 1);
  });
  document.addEventListener('keydown', function (e) {
    if (viewerEl.hidden) return;
    if (e.key === 'Escape') closeViewer();
    if (e.key === 'ArrowLeft') renderPage(V.page + 1);
    if (e.key === 'ArrowRight') renderPage(V.page - 1);
  });

  var touchX = 0, touchY = 0;
  document.getElementById('vBody').addEventListener('touchstart', function (e) {
    touchX = e.touches[0].clientX; touchY = e.touches[0].clientY;
  }, { passive: true });
  document.getElementById('vBody').addEventListener('touchend', function (e) {
    if (V._pinched || e.changedTouches.length !== 1) return;
    if (V.zoom > 1 || V.imgMode) return;
    var dx = e.changedTouches[0].clientX - touchX;
    var dy = e.changedTouches[0].clientY - touchY;
    if (Math.abs(dx) > 60 && Math.abs(dx) > Math.abs(dy) * 1.5) {
      renderPage(dx > 0 ? V.page - 1 : V.page + 1);
    }
  }, { passive: true });

  var rz;
  window.addEventListener('resize', function () {
    clearTimeout(rz);
    rz = setTimeout(function () { if (!viewerEl.hidden && V.doc) renderPage(V.page); }, 200);
  });

  /* ---------------- rooms ---------------- */
  var ROOMS = (D.rooms || []);
  function roomById(i) { var r = ROOMS[Number(i)]; return r || null; }
  function roomHref(r) { return '#/room/' + ROOMS.indexOf(r); }
  var ROOM_GENERIC = ['غرفه', 'طرقه', 'امام', 'بجوار', 'مخزن', 'مخازن', 'الدور', 'الارضى', 'الارضيه', 'الاول', 'مدخل', 'مخرج', 'سلم', 'سطح', 'خارج', 'داخل', 'اداره', 'ادارى', 'امن', 'الامن', 'عام', 'عامه', 'الوحده', 'عياده', 'معمل', 'قسم', 'منطقه', 'مكان', 'رئيسى', 'رئيسيه', 'اخرى', 'اخر'];

  function roomScore(room, text) {
    var key = norm(room.name), t = norm(text), sc = 0;
    if (!key) return 0;
    if (t.indexOf(key) > -1) sc += 5;
    var words = key.split(/[^\u0621-\u064Aa-z0-9]+/).filter(function (w) { return w.length >= 4 && ROOM_GENERIC.indexOf(w) === -1; });
    words.forEach(function (w) {
      if (new RegExp('(^|\\s)' + w).test(t)) sc += 2;
    });
    return sc;
  }

  function roomDocs(room) {
    var out = [];
    DOCS.forEach(function (d) {
      if (d.roomOnly) return;
      var sc = roomScore(room, d.title + ' ' + (d.keywords || '') + ' ' + (d.topic ? d.topic.title : '') + ' ' + (d.section ? d.section.title : ''));
      if (sc >= 2) out.push({ d: d, s: sc });
    });
    out.sort(function (a, b) { return b.s - a.s; });
    return out.map(function (x) { return x.d; });
  }

  function bucketDocs(list) {
    var b = { policy: [], hazmat: [], waste: [], risk: [] };
    list.forEach(function (d) {
      var t = d.title || '';
      if (t.indexOf('تقييم') > -1 && t.indexOf('مخاطر') > -1) b.risk.push(d);
      else if (t.indexOf('نفايات') > -1) b.waste.push(d);
      else if (t.indexOf('مواد') > -1 || t.indexOf('كيماوي') > -1 || t.indexOf('خطرة') > -1 || t.indexOf('مطهر') > -1) b.hazmat.push(d);
      else b.policy.push(d);
    });
    return b;
  }

  function renderRooms() {
    var html = crumbs([['الرئيسية', '#/'], ['غرف الوحدة', null]]);
    html += '<h1 class="page-title">غرف الوحدة</h1>';
    html += '<p class="page-sub">' + ROOMS.length + ' مكان على دورين — اختار المكان تشوف سياساته ومواده الخطرة ونفاياته وتقييم مخاطره</p>';
    var floors = [], map = {};
    ROOMS.forEach(function (r) { if (!map[r.floor]) { map[r.floor] = []; floors.push(r.floor); } map[r.floor].push(r); });
    floors.forEach(function (fl) {
      html += '<h2 class="sec-title">' + esc(fl) + ' <small>' + map[fl].length + ' مكان</small></h2><div class="rgrid">';
      map[fl].forEach(function (r) {
        html += '<a class="rcard" href="' + roomHref(r) + '"><span class="rnum">' + r.n + '</span><span class="rname">' + esc(r.name) + '</span></a>';
      });
      html += '</div>';
    });
    view.innerHTML = html;
  }

  function roomRow(title, docs, iconName, emptyMsg) {
    var html = '<section class="rblock"><h3>' + icon(iconName) + '<span>' + esc(title) + '</span></h3>';
    if (!docs.length) { html += '<div class="rempty">' + esc(emptyMsg) + '</div></section>'; return html; }
    html += '<div class="dlist">';
    docs.forEach(function (d) { html += docRow(d); });
    html += '</div></section>';
    return html;
  }

  function topicRow(t) {
    var meta = [];
    if (t.code) meta.push(esc(t.code));
    if (t.policyPages) meta.push(t.policyPages + ' صفحة');
    else if (t.docs && t.docs.length) meta.push(t.docs.length + ' مستند');
    return '<button class="doc" data-topic="' + esc(t.id) + '"><span class="dicon">' + icon('policy') + '</span>' +
      '<span class="dmain"><strong>' + esc(t.title) + '</strong>' +
      '<small><span class="chip policy">سياسة/إجراء</span>' + meta.join(' · ') + '</small></span>' +
      '<span class="chev">' + icon('chev') + '</span></button>';
  }

  /* كتلة السياسات: بنود مخصصة للمكان من الدليل + أي مستند مساند مطابق */
  function roomPolicyRow(title, topics, docs) {
    var html = '<section class="rblock"><h3>' + icon('policy') + '<span>' + esc(title) + '</span></h3>';
    if (!topics.length && !docs.length) { html += '<div class="rempty">مفيش مستند للغرفة دي</div></section>'; return html; }
    html += '<div class="dlist">';
    topics.forEach(function (t) { html += topicRow(t); });
    docs.forEach(function (d) { html += docRow(d); });
    html += '</div></section>';
    return html;
  }

  function wireTopicRows(root) {
    Array.prototype.forEach.call(root.querySelectorAll('[data-topic]'), function (b) {
      b.addEventListener('click', function () { location.hash = '#/t/' + b.getAttribute('data-topic'); });
    });
  }

  function reqBlock(r) {
    var sets = window.APP_DATA.roomReq || {};
    var set = r.req ? sets[r.req] : null;
    var isGeneral = false;
    if (!set && sets.general) { set = sets.general; isGeneral = true; }
    if (!set) {
      return '<section class="rblock gahar-empty"><h3>' + icon('book') + '<span>اشتراطات المكان</span></h3>' +
        '<div class="rempty">مفيش مصدر متاح للغرفة دي</div></section>';
    }
    var html = '<section class="rblock gahar"><h3>' + icon('book') + '<span>اشتراطات ' + esc(set.title) + '</span></h3>' +
      '<p class="ghsub">' + (isGeneral ? 'مفيش اشتراطات خاصة بالمكان ده في المعايير؛ دي البنود العامة اللي بتنطبق على كل أماكن الوحدة — ' : '') + 'بنود من معايير الرعاية الأولية الرسمية للهيئة العامة للاعتماد والرقابة الصحية (إصدار 2025)، منقولة زي ما هي.</p>';
    set.items.forEach(function (it) {
      html += '<div class="ghit"><div class="ghead"><strong>' + esc(it.code) + '</strong><span>صفحة ' + it.page + '</span></div>' +
        '<p class="gsnip">' + esc(it.text) + '</p></div>';
    });
    html += '<p class="gsrc">' + esc(set.source) + '</p>' +
      '<button class="doc" id="reqSrc" type="button"><span class="dicon">' + icon('book') + '</span>' +
      '<span class="dmain"><strong>افتح ملف المعايير الرسمي</strong><small><span class="chip policy">PDF</span>على موقع GAHAR</small></span>' +
      '<span class="chev">' + icon('chev') + '</span></button></section>';
    return html;
  }

  function renderRoom(n) {
    var r = roomById(n);
    if (!r) { renderRooms(); return; }
    var ASG = (window.APP_DATA.roomAssign || {})[String(r.n)] || {};
    var polTopics = (ASG.pol || []).map(topicById).filter(Boolean);
    var asgDocs = (ASG.recs || []).map(findDoc).filter(Boolean);
    var asgIds = {};
    asgDocs.forEach(function (d) { asgIds[d.id] = 1; });
    var docs = roomDocs(r), b = bucketDocs(docs);
    var extraPol = b.policy.filter(function (d) { return !asgIds[d.id]; });
    var RR = (window.APP_DATA.roomRecords || {})[String(ROOMS.indexOf(r))] || [];
    RR.forEach(function (d) { if (!asgIds[d.id]) { asgIds[d.id] = 1; asgDocs.push(d); } });
    var html = crumbs([['الرئيسية', '#/'], ['غرف الوحدة', '#/rooms'], [r.name, null]]);
    html += '<h1 class="page-title">' + esc(r.name) + '</h1><p class="page-sub">' + esc(r.floor) + ' · مكان رقم ' + r.n +
      ' · سياسات ' + polTopics.length + ' · سجلات ' + asgDocs.length + '</p>';
    html += roomPolicyRow('سياسات وإجراءات المكان', polTopics, extraPol);
    var RF = (window.APP_DATA.roomFiles || {})[String(ROOMS.indexOf(r))] || {};
    var anySlot = ROOM_SLOTS.some(function (sl) { return RF[sl[0]]; });
    /* الترتيب الثابت المطلوب: سياسات الغرفة ← المواد الخطرة ← تقييم المخاطر ← النفايات */
    ROOM_SLOTS.forEach(function (sl) {
      var f = RF[sl[0]];
      var iconName = sl[0] === 'risk' ? 'heart' : 'doc';
      if (f) html += roomRow(sl[1], [f], iconName, '');
      else html += roomRow(sl[1], [], iconName, 'مفيش ملف للغرفة دي لسه');
    });
    if (asgDocs.length) html += roomRow('سجلات المكان', asgDocs, 'doc', 'مفيش سجل للغرفة دي لسه');
    html += reqBlock(r);
    view.innerHTML = html;
    wireDocRows(view);
    wireTopicRows(view);
    var rs = document.getElementById('reqSrc');
    if (rs) rs.addEventListener('click', function () {
      var sets = window.APP_DATA.roomReq || {};
      var set = r.req ? sets[r.req] : null;
      if (set && set.url) openExternal(set.url);
    });
  }

  /* ---------------- router ---------------- */
  var lastRoute = '#/';

  function setNav(key) {
    var links = document.querySelectorAll('.tabbar a');
    Array.prototype.forEach.call(links, function (a) {
      var k = a.getAttribute('data-nav');
      if (k === key) a.setAttribute('aria-current', 'true'); else a.removeAttribute('aria-current');
    });
  }

  function route() {
    var h = location.hash.replace(/^#/, '') || '/';
    var p = h.split('/').filter(Boolean);

    if (p[0] === 'v') {
      if (!view.innerHTML.trim()) renderHome();
      var item = findDoc(p[1]);
      /* السجلات: «اقرأ» بيفتح ملف الورد نفسه على /preview زي «فتح Word» */
      if (item && item.word) {
        openDocFrame(item.word, item.title);
        var backW = lastRoute || '#/';
        try { history.replaceState(null, '', backW); } catch (e) { location.hash = backW; }
        route();
        return;
      }
      /* البوسترات: تفتح في العارض الداخلي حتى لو ليها ملف PDF */
      if (item && item.img) { showViewer(item); return; }
      if (item && isHeavy(item)) {
        openExternal(docUrl(item));
        var backTo = lastRoute || '#/';
        try { history.replaceState(null, '', backTo); } catch (e) { location.hash = backTo; }
        route();
        return;
      }
      if (item) { showViewer(item); return; }
      toast('المستند ده مش موجود — رجعناك للرئيسية');
      location.hash = '#/';
      return;
    }

    if (!viewerEl.hidden) closeViewer();
    if (!sheet.hidden) closeSearch();
    lastRoute = location.hash || '#/';

    if (p[0] === 's') { renderSection(p[1]); setNav('home'); }
    else if (p[0] === 't') { renderTopic(p[1]); setNav('home'); }
    else if (p[0] === 'refs') { renderRefs(); setNav('refs'); }
    else if (p[0] === 'rooms') { renderRooms(); setNav('home'); }
    else if (p[0] === 'room') { renderRoom(p[1]); setNav('home'); }
    else if (p[0] === 'posters') { renderPosters(); setNav('home'); }
    else if (p[0] === 'admin') { if (window.APP_ADMIN) window.APP_ADMIN.render(view); else view.innerHTML = '<div class="empty">غير متاح</div>'; setNav(''); }
    else { renderHome(); setNav('home'); }

    document.getElementById('backBtn').hidden = p.length === 0;
    window.scrollTo(0, 0);
  }

  /* بلّغ السيرفر بنسخة الجهاز مرة كل 6 ساعات (لوحة التحكم بتعرض مين محدّث ومين لأ) */
  setTimeout(function () {
    try { if (window.APP_ADMIN && window.APP_ADMIN.ping) window.APP_ADMIN.ping(); } catch (e) { }
  }, 4000);

  document.getElementById('backBtn').addEventListener('click', function () { history.back(); });
  window.addEventListener('hashchange', route);
  route();

  /* cache hygiene: sweep on start, wipe when the app goes to background */
  sweepCache();
  try {
    var C = window.Capacitor;
    if (C && C.Plugins && C.Plugins.App && C.Plugins.App.addListener) {
      C.Plugins.App.addListener('appStateChange', function (st) { if (!st.isActive) sweepCache(); });
    }
  } catch (e) { }
})();
