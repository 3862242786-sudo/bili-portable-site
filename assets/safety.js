/* BiliPortable 安全中心：第三方外链访问提醒（站内链接与官方工具下载直连） */
(function () {
  'use strict';

  var SAFE_DOWNLOAD_URLS = {
    'https://aka.doubaocdn.com/s/hUZv6HMHM1': true,
    'https://aka.doubaocdn.com/s/o8SoC5zWHY': true,
    'https://aka.doubaocdn.com/s/ffOVGUzXUv': true
  };

  var overlay = null;
  var dialog = null;
  var hostEl = null;
  var urlEl = null;
  var cancelBtn = null;
  var confirmBtn = null;
  var pendingHref = '';
  var lastFocus = null;

  function normalizeUrlKey(url) {
    return url.origin + url.pathname.replace(/\/+$/, '');
  }

  function shouldIntercept(anchor) {
    if (!anchor || !anchor.getAttribute) return null;
    if (anchor.hasAttribute('data-safety-allow')) return null;
    var href = anchor.getAttribute('href');
    if (!href || href.charAt(0) === '#') return null;

    var url;
    try {
      url = new URL(href, window.location.href);
    } catch (e) {
      return null;
    }
    if (url.protocol !== 'http:' && url.protocol !== 'https:') return null;
    if (url.origin === window.location.origin) return null;
    if (SAFE_DOWNLOAD_URLS[normalizeUrlKey(url)]) return null;
    return { href: url.href, url: url };
  }

  function buildModal() {
    if (overlay) return;
    overlay = document.createElement('div');
    overlay.className = 'safety-overlay';
    overlay.hidden = true;
    overlay.innerHTML = [
      '<div class="safety-dialog" role="alertdialog" aria-modal="true" aria-labelledby="safetyTitle" aria-describedby="safetyDesc">',
      '  <div class="safety-head">',
      '    <span class="safety-icon" aria-hidden="true">',
      '      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 3 4.5 6v5.5c0 4.6 3.1 7.9 7.5 9.5 4.4-1.6 7.5-4.9 7.5-9.5V6L12 3Z"/><path d="m9 12 2.1 2.1L15.2 10"/></svg>',
      '    </span>',
      '    <div class="safety-heading">',
      '      <span class="safety-org">安全中心</span>',
      '      <h2 class="safety-title" id="safetyTitle">外链访问提醒</h2>',
      '    </div>',
      '  </div>',
      '  <p class="safety-desc" id="safetyDesc">您接下来要访问的链接并非我们维护，请注意您的财产安全。</p>',
      '  <div class="safety-target">',
      '    <span class="safety-target-label">即将前往</span>',
      '    <strong class="safety-host"></strong>',
      '    <span class="safety-url"></span>',
      '  </div>',
      '  <div class="safety-actions">',
      '    <button type="button" class="safety-btn safety-cancel">取消</button>',
      '    <button type="button" class="safety-btn safety-confirm">确认跳转</button>',
      '  </div>',
      '</div>'
    ].join('');
    document.body.appendChild(overlay);

    dialog = overlay.querySelector('.safety-dialog');
    hostEl = overlay.querySelector('.safety-host');
    urlEl = overlay.querySelector('.safety-url');
    cancelBtn = overlay.querySelector('.safety-cancel');
    confirmBtn = overlay.querySelector('.safety-confirm');

    cancelBtn.addEventListener('click', closeModal);
    confirmBtn.addEventListener('click', confirmJump);
    overlay.addEventListener('click', function (event) {
      if (event.target === overlay) closeModal();
    });
    document.addEventListener('keydown', function (event) {
      if (!overlay || overlay.hidden) return;
      if (event.key === 'Escape') {
        event.preventDefault();
        event.stopImmediatePropagation();
        closeModal();
      } else if (event.key === 'Tab') {
        trapFocus(event);
      }
    }, true);
  }

  function trapFocus(event) {
    if (event.key !== 'Tab' || !overlay || overlay.hidden) return;
    var focusables = [cancelBtn, confirmBtn];
    var idx = focusables.indexOf(document.activeElement);
    if (event.shiftKey) {
      if (idx <= 0) {
        event.preventDefault();
        focusables[1].focus();
      }
    } else if (idx === focusables.length - 1 || idx === -1) {
      event.preventDefault();
      focusables[0].focus();
    }
  }

  function openModal(href, url) {
    buildModal();
    pendingHref = href;
    lastFocus = document.activeElement;
    hostEl.textContent = url.host;
    urlEl.textContent = href;
    overlay.hidden = false;
    document.body.classList.add('safety-modal-open');
    window.setTimeout(function () {
      if (cancelBtn && overlay && !overlay.hidden) cancelBtn.focus();
    }, 0);
  }

  function closeModal() {
    if (!overlay || overlay.hidden) return;
    overlay.hidden = true;
    document.body.classList.remove('safety-modal-open');
    pendingHref = '';
    if (lastFocus && typeof lastFocus.focus === 'function') {
      try { lastFocus.focus(); } catch (e) {}
    }
    lastFocus = null;
  }

  function confirmJump() {
    var href = pendingHref;
    closeModal();
    if (!href) return;
    var a = document.createElement('a');
    a.href = href;
    a.target = '_blank';
    a.rel = 'noopener noreferrer';
    a.setAttribute('data-safety-allow', '');
    a.style.display = 'none';
    document.body.appendChild(a);
    a.click();
    a.remove();
  }

  document.addEventListener('click', function (event) {
    if (event.defaultPrevented) return;
    if (typeof event.button === 'number' && event.button !== 0) return;
    var target = event.target;
    if (target && target.nodeType === 3) target = target.parentElement;
    var anchor = target && target.closest ? target.closest('a[href]') : null;
    if (!anchor) return;
    if (!shouldIntercept(anchor)) return;
    event.preventDefault();
    event.stopPropagation();
    var info = shouldIntercept(anchor);
    openModal(info.href, info.url);
  }, true);
})();
