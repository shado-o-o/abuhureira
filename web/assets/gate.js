(function () {
  'use strict';
  var P_KEY = 'ab_profile', S_KEY = 'ab_session', V_KEY = 'ab_version';

  function prefs() { var C = window.Capacitor; return C && C.Plugins ? C.Plugins.Preferences : null; }
  function kvGet(k) { var p = prefs(); if (p) return p.get({ key: k }).then(function (r) { return r.value; }); return Promise.resolve(localStorage.getItem(k)); }
  function kvSet(k, v) { var p = prefs(); localStorage.setItem(k, v); if (p) return p.set({ key: k, value: v }); return Promise.resolve(); }
  function kvDel(k) { var p = prefs(); if (p) return p.remove({ key: k }); localStorage.removeItem(k); return Promise.resolve(); }

  function el(tag, cls, txt) { var e = document.createElement(tag); if (cls) e.className = cls; if (txt != null) e.textContent = txt; return e; }

  var overlay, form, errBox, sub, btn, fields = {}, profile = null;

  function build() {
    overlay = el('div', 'login'); overlay.id = 'loginGate';
    var card = el('div', 'lcard');
    var logo = el('img', 'llogo'); logo.src = 'img/logo-256.png'; logo.alt = '';
    card.appendChild(logo);
    card.appendChild(el('h1', 'ltitle', 'وحدة طب أسرة أبو هريرة'));
    sub = el('p', 'lsub', '');
    card.appendChild(sub);

    form = el('form', 'lform');
    ['name', 'card', 'phone', 'code'].forEach(function (k) {
      var label = el('label', 'lfield');
      var span = el('span', null, { name: 'الاسم', card: 'رقم البطاقة', phone: 'رقم التليفون', code: 'الكود' }[k]);
      var input = el('input');
      input.type = (k === 'phone' || k === 'card' || k === 'code') ? 'tel' : 'text';
      input.autocomplete = 'off';
      input.placeholder = { name: 'اكتب اسمك', card: 'رقم بطاقة الوحدة', phone: '01xxxxxxxxx', code: 'الكود السري' }[k];
      if (k === 'code') input.type = 'password';
      label.appendChild(span); label.appendChild(input);
      fields[k] = input;
      form.appendChild(label);
    });
    errBox = el('div', 'lerr'); errBox.hidden = true;
    form.appendChild(errBox);
    btn = el('button', 'lbtn', 'دخول'); btn.type = 'submit';
    form.appendChild(btn);
    card.appendChild(form);
    overlay.appendChild(card);
    document.body.appendChild(overlay);

    form.addEventListener('submit', function (e) { e.preventDefault(); submit(); });
  }

  function showError(msg) { errBox.textContent = msg; errBox.hidden = false; }

  function submit() {
    errBox.hidden = true;
    var code = (fields.code.value || '').trim();
    if (!profile) {
      var name = (fields.name.value || '').trim();
      var card = (fields.card.value || '').trim();
      var phone = (fields.phone.value || '').trim();
      if (!name) return showError('اكتب الاسم');
      if (!card) return showError('اكتب رقم البطاقة');
      if (!phone) return showError('اكتب رقم التليفون');
      if (code.length < 3) return showError('الكود لازم 3 أرقام على الأقل');
      profile = { name: name, card: card, phone: phone, code: code };
      try { if (window.APP_ADMIN) window.APP_ADMIN.queueRegistration(profile); } catch (e) { }
      kvSet(P_KEY, JSON.stringify(profile)).then(function () {
        return kvSet(S_KEY, '1');
      }).then(function () { enter(); });
      return;
    }
    if (code !== profile.code) return showError('الكود غلط. جرّب تاني.');
    kvSet(S_KEY, '1').then(function () { enter(); });
  }

  function enter() {
    overlay.hidden = true;
    var t = document.getElementById('toast');
    if (t) { t.textContent = 'أهلاً ' + profile.name; t.hidden = false; setTimeout(function () { t.hidden = true; }, 3200); }
  }

  function start() {
    kvGet(P_KEY).then(function (raw) {
      try { profile = raw ? JSON.parse(raw) : null; } catch (e) { profile = null; }
      return kvGet(S_KEY);
    }).then(function (session) {
      if (!profile) {
        sub.textContent = 'أول مرة تدخل: سجّل بياناتك مرة واحدة، وبعدها هتحتاج الكود بس.';
        fields.name.parentNode.style.display = ''; fields.card.parentNode.style.display = ''; fields.phone.parentNode.style.display = '';
        overlay.hidden = false;
      } else if (session === '1') {
        overlay.hidden = true;
      } else {
        sub.textContent = 'أهلاً ' + profile.name + ' — اكتب الكود للدخول';
        fields.name.parentNode.style.display = 'none'; fields.card.parentNode.style.display = 'none'; fields.phone.parentNode.style.display = 'none';
        overlay.hidden = false;
      }
    });
  }

  /* settings sheet: name + logout */
  function addSettings() {
    var bar = document.querySelector('.topbar');
    if (!bar) return;
    var gear = el('button', 'iconbtn', '');
    gear.setAttribute('aria-label', 'الإعدادات');
    gear.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 15.2a3.2 3.2 0 1 0 0-6.4 3.2 3.2 0 0 0 0 6.4z"/><path d="M19.4 13.5l1.6 1.2-1.7 3-1.9-.7a7.6 7.6 0 0 1-1.6.9l-.3 2h-3.4l-.3-2a7.6 7.6 0 0 1-1.6-.9l-1.9.7-1.7-3 1.6-1.2a7.7 7.7 0 0 1 0-1.9L4.6 10l1.7-3 1.9.7a7.6 7.6 0 0 1 1.6-.9l.3-2h3.4l.3 2a7.6 7.6 0 0 1 1.6.9l1.9-.7 1.7 3-1.6 1.2a7.7 7.7 0 0 1 0 1.9z"/></svg>';
    bar.appendChild(gear);
    var sheet = el('div', 'sheet'); sheet.hidden = true;
    var top = el('div', 'sheet-top');
    var t = el('strong', null, 'الإعدادات'); t.style.flex = '1';
    var close = el('button', 'txtbtn', 'إغلاق');
    top.appendChild(t); top.appendChild(close);
    var body = el('div', 'sheet-body');
    var who = el('div', 'setrow', '');
    body.appendChild(who);
    var out = el('button', 'lbtn danger', 'خروج');
    body.appendChild(out);
    var adm = null;
    function refreshAdmin() {
      if (adm) { if (adm.parentNode) adm.parentNode.removeChild(adm); adm = null; }
      if (window.APP_ADMIN && window.APP_ADMIN.isAdmin()) {
        adm = el('button', 'lbtn', 'لوحة التحكم');
        adm.addEventListener('click', function () { sheet.hidden = true; location.hash = '#/admin'; });
        body.insertBefore(adm, out);
      }
    }
    sheet.appendChild(top); sheet.appendChild(body);
    document.body.appendChild(sheet);
    close.addEventListener('click', function () { sheet.hidden = true; });
    var openSheet = function () {
      who.textContent = profile ? (profile.name + ' · بطاقة ' + profile.card) : '';
      refreshAdmin();
      sheet.hidden = false;
    };
    window.APP_SETTINGS_OPEN = openSheet;
    gear.addEventListener('click', openSheet);
    out.addEventListener('click', function () {
      kvDel(S_KEY).then(function () {
        sheet.hidden = true;
        if (profile) {
          sub.textContent = 'أهلاً ' + profile.name + ' — اكتب الكود للدخول';
          fields.name.parentNode.style.display = 'none'; fields.card.parentNode.style.display = 'none'; fields.phone.parentNode.style.display = 'none';
        }
        overlay.hidden = false;
      });
    });
  }

  document.addEventListener('DOMContentLoaded', function () { build(); start(); addSettings(); });
  if (document.readyState !== 'loading') { build(); start(); addSettings(); }
})();
