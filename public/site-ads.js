/* The one ad on a written page (guides and Simulation Lab), under the whole article. Same rules as the game
 * (src/ads/adPolicy.ts): only on the real site, never with Global Privacy Control, and Google's consent message comes
 * first where the law asks for it. The space stays closed until Google really has an ad. Keep the ids in step with
 * src/ads/adConfig.ts. */
(function () {
  var CLIENT = 'ca-pub-4282337217431581', SLOT = '7672353250', HOSTS = ['courtvisiongame.com', 'www.courtvisiongame.com'];
  var box = document.querySelector('aside.site-ad'), button = document.getElementById('cookie-settings');
  var policy = new URL('../privacy.html#cookies', location.href).href;
  function load(src) { var s = document.createElement('script'); s.async = true; s.src = src; s.crossOrigin = 'anonymous'; document.head.appendChild(s); return s; }
  // Reopens Google's choices where they apply; anywhere else (or with the script blocked) it opens the ad choices page.
  if (button) button.addEventListener('click', function () {
    var done = false, tool = window.googlefc, leave = function () { if (!done) { done = true; location.href = policy; } };
    if (!tool || !tool.showRevocationMessage || typeof window.__tcfapi !== 'function') return leave();
    setTimeout(leave, 1500);
    window.__tcfapi('addEventListener', 2, function (data, ok) {
      if (ok && data.listenerId != null) window.__tcfapi('removeEventListener', 2, function () {}, data.listenerId);
      if (done) return;
      if (!ok || !data.gdprApplies) return leave();
      done = true; tool.showRevocationMessage();
    });
  });
  if (!box || HOSTS.indexOf(location.hostname) < 0) return;
  load('https://fundingchoicesmessages.google.com/i/' + CLIENT.replace('ca-', '') + '?ers=1');
  if (navigator.globalPrivacyControl === true) return;
  var ad = document.createElement('ins');
  ad.className = 'adsbygoogle'; ad.style.display = 'block';
  ad.dataset.adClient = CLIENT; ad.dataset.adSlot = SLOT; ad.dataset.adFormat = 'auto'; ad.dataset.fullWidthResponsive = 'true';
  box.appendChild(ad);
  new MutationObserver(function () {
    if (ad.dataset.adStatus === 'filled') box.dataset.state = 'filled';
    else if (ad.dataset.adStatus === 'unfilled') box.hidden = true;
  }).observe(ad, { attributes: true, attributeFilter: ['data-ad-status'] });
  load('https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client=' + CLIENT);
  (window.adsbygoogle = window.adsbygoogle || []).push({});
})();
