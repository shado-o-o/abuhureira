/* إعدادات خدمة الإدارة — المكان الوحيد اللي بيتغير فيه الرابط والمفاتيح */
window.APP_ADMIN_CONFIG = {
  /* رابط الـWeb app بعد النشر من Apps Script */
  url: 'https://script.google.com/macros/s/AKfycbwOWeF4JC_twKXfdtIc-0rCMfznp5bWXMX8udjq80AuYRlFRth_OxlFxmhUAKIsAKgS/exec',
  /* نفس WRITE_KEY اللي في السكريبت */
  writeKey: 'wk_bbf0570406bf217a06141a7a'
  /* مفيش أي اسم أو رقم تليفون هنا: هوية الإدارة بتتحقق على السيرفر بكلمة السر */
};

/* إعدادات تحديث التطبيق: ملف صغير على درايف فيه رقم آخر إصدار ولينك الـAPK */
window.APP_UPDATE_CONFIG = {
  manifestUrl: 'https://drive.usercontent.google.com/download?id=1grwps3j3OzQvv_NOVmxGZaDXFYeAZoTt&export=download&confirm=t',
  /* بيتكتب أوتوماتيك من build.gradle وقت البناء — مش رقم ثابت */
  appVersion: (window.__BUILD_VERSION__ || '')
};

window.APP_VERSION = window.APP_VERSION || window.APP_UPDATE_CONFIG.appVersion || window.__BUILD_VERSION__ || '';
