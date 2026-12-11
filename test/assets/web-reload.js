/* نسخة الويب: مفيش تحديث تطبيق — زرار إعادة تحميل بسيط يحدّث الملفات من السيرفر */
(function () {
  'use strict';
  function verTxt() {
    var v = window.APP_VERSION || window.__BUILD_VERSION__ || '';
    var c = window.__BUILD_CODE__;
    return v ? ('الإصدار ' + v + (c ? ' (' + c + ')' : '')) : 'نسخة الويب';
  }
  function reload() {
    var t = document.getElementById('toast');
    if (t) { t.textContent = 'بنحدّث الملفات…'; t.hidden = false; }
    var done = function () { location.reload(); };
    if (navigator.serviceWorker && navigator.serviceWorker.getRegistration) {
      navigator.serviceWorker.getRegistration().then(function (reg) {
        if (reg && reg.update) reg.update().then(done).catch(done); else done();
      }).catch(done);
    } else done();
  }
  function decorate() {
    var sheets = document.querySelectorAll('.sheet');
    for (var i = 0; i < sheets.length; i++) {
      var s = sheets[i];
      if (s.querySelector('.web-reload-row')) continue;
      var t = s.querySelector('.sheet-top strong');
      if (!t || t.textContent.indexOf('الإعدادات') < 0) continue;
      var body = s.querySelector('.sheet-body');
      if (!body) continue;
      var row = document.createElement('div');
      row.className = 'upd-setrow web-reload-row';
      var sp = document.createElement('span');
      sp.className = 'upd-vtxt';
      sp.textContent = verTxt();
      var b = document.createElement('button');
      b.type = 'button'; b.className = 'upd-chk'; b.textContent = 'إعادة تحميل';
      b.addEventListener('click', reload);
      row.appendChild(sp); row.appendChild(b);
      var out = body.querySelector('.lbtn.danger');
      if (out && out.parentNode === body) body.insertBefore(row, out); else body.appendChild(row);
    }
  }
  document.addEventListener('DOMContentLoaded', function () { setTimeout(decorate, 300); });
  document.addEventListener('click', function () { setTimeout(decorate, 60); }, true);
})();
