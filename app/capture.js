// Runs inside each game page, before the game's own code. It passes on only the text the player chose to share or copy.
export default `(function () {
  if (window.__daily) return; window.__daily = 1;
  var last = '', at = 0;
  function send(t, share) {
    t = String(t == null ? '' : t).slice(0, 4000); if (!t.trim()) return;
    if (t === last && Date.now() - at < 1500) return; last = t; at = Date.now();
    window.ReactNativeWebView.postMessage(JSON.stringify({ text: t, share: !!share }));
  }
  try {
    var c = navigator.clipboard;
    if (!c) { c = {}; Object.defineProperty(navigator, 'clipboard', { value: c, configurable: true }); }
    var w = c.writeText && c.writeText.bind(c), wi = c.write && c.write.bind(c);
    c.writeText = function (t) { send(t); return w ? w(t).catch(function () {}) : Promise.resolve(); };
    c.write = function (items) {
      try { Array.prototype.forEach.call(items, function (i) { if (i.types.indexOf('text/plain') > -1) i.getType('text/plain').then(function (b) { return b.text(); }).then(function (t) { send(t); }); }); } catch (e) {}
      return wi ? wi(items) : Promise.resolve();
    };
  } catch (e) {}
  // Older games copy through a hidden text box.
  document.addEventListener('copy', function (e) {
    var a = document.activeElement, sel = a && typeof a.selectionStart === 'number' ? a.value.slice(a.selectionStart, a.selectionEnd) : String(window.getSelection() || '');
    setTimeout(function () { var set = ''; try { set = e.clipboardData && e.clipboardData.getData('text/plain'); } catch (x) {} send(set || sel); }, 0);
    try { var d = e.clipboardData, s = d.setData.bind(d); d.setData = function (k, v) { if (/text/i.test(k) && !/html/i.test(k)) sel = v; return s(k, v); }; } catch (x) {}
  }, true);
  navigator.canShare = function (d) { return !(d && d.files); };
  navigator.share = function (d) { d = d || {}; if (d.files && !d.text && !d.url) return Promise.reject(new TypeError('Files not supported')); send([d.title, d.text, d.url].filter(Boolean).join('\\n'), true); return Promise.resolve(); };
})(); true;`;
