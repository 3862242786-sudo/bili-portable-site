/* BiliPortable official site interactions */
(function () {
  'use strict';

  var root = document.documentElement;
  var THEME_KEY = 'biliPortableSiteTheme';
  var toastTimer = null;

  function readTheme() {
    try {
      var saved = localStorage.getItem(THEME_KEY);
      if (saved === 'dark' || saved === 'light') return saved;
    } catch (e) {}
    return 'light';
  }

  function showToast(message) {
    var toast = document.getElementById('toast');
    if (!toast) return;
    toast.textContent = message;
    toast.classList.add('show');
    if (toastTimer) clearTimeout(toastTimer);
    toastTimer = setTimeout(function () {
      toast.classList.remove('show');
    }, 2200);
  }

  function applyTheme(theme, persist) {
    root.setAttribute('data-theme', theme);
    var meta = document.querySelector('meta[name="theme-color"]');
    if (meta) meta.setAttribute('content', theme === 'dark' ? '#0a1020' : '#f2f6fd');

    document.querySelectorAll('img[data-shot]').forEach(function (img) {
      var light = img.getAttribute('data-light');
      var dark = img.getAttribute('data-dark');
      var src = theme === 'dark' ? dark : light;
      if (src && img.getAttribute('src') !== src) img.setAttribute('src', src);
    });

    document.querySelectorAll('[data-theme-set]').forEach(function (btn) {
      var active = btn.getAttribute('data-theme-set') === theme;
      btn.classList.toggle('active', active);
      btn.setAttribute('aria-pressed', active ? 'true' : 'false');
    });

    var toggle = document.getElementById('themeToggle');
    if (toggle) {
      toggle.setAttribute('aria-label', theme === 'dark' ? '切换到浅色主题' : '切换到深色主题');
      toggle.setAttribute('title', theme === 'dark' ? '切换到浅色主题' : '切换到深色主题');
    }

    if (persist) {
      try { localStorage.setItem(THEME_KEY, theme); } catch (e) {}
    }
  }

  applyTheme(readTheme(), false);

  var themeToggle = document.getElementById('themeToggle');
  if (themeToggle) {
    themeToggle.addEventListener('click', function () {
      var next = root.getAttribute('data-theme') === 'dark' ? 'light' : 'dark';
      applyTheme(next, true);
      showToast(next === 'dark' ? '已切换到深色主题' : '已切换到浅色主题');
    });
  }

  document.querySelectorAll('[data-theme-set]').forEach(function (btn) {
    btn.addEventListener('click', function () {
      var next = btn.getAttribute('data-theme-set');
      if (next === root.getAttribute('data-theme')) return;
      applyTheme(next, true);
      showToast(next === 'dark' ? '已切换到深色主题' : '已切换到浅色主题');
    });
  });

  /* Mobile navigation */
  var menuBtn = document.getElementById('menuBtn');
  var mobileNav = document.getElementById('mobileNav');
  if (menuBtn && mobileNav) {
    function setMenu(open) {
      mobileNav.classList.toggle('open', open);
      menuBtn.setAttribute('aria-expanded', open ? 'true' : 'false');
      var use = menuBtn.querySelector('use');
      if (use) use.setAttribute('href', open ? 'assets/icons.svg#i-close' : 'assets/icons.svg#i-menu');
    }
    menuBtn.addEventListener('click', function () {
      setMenu(!mobileNav.classList.contains('open'));
    });
    mobileNav.querySelectorAll('a').forEach(function (link) {
      link.addEventListener('click', function () { setMenu(false); });
    });
    document.addEventListener('keydown', function (event) {
      if (event.key === 'Escape') setMenu(false);
    });
  }

  /* Header scrolled state */
  var header = document.getElementById('siteHeader');
  if (header) {
    var onScroll = function () {
      header.classList.toggle('is-scrolled', window.scrollY > 8);
    };
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
  }

  /* Copy buttons */
  function fallbackCopy(text) {
    var area = document.createElement('textarea');
    area.value = text;
    area.setAttribute('readonly', '');
    area.style.position = 'fixed';
    area.style.opacity = '0';
    document.body.appendChild(area);
    area.select();
    var ok = false;
    try { ok = document.execCommand('copy'); } catch (e) {}
    document.body.removeChild(area);
    return ok;
  }

  document.querySelectorAll('[data-copy]').forEach(function (btn) {
    btn.addEventListener('click', function () {
      var text = btn.getAttribute('data-copy') || '';
      var message = btn.getAttribute('data-copy-message') || '已复制';
      var done = function (ok) {
        showToast(ok ? message : '复制失败，请手动选择文本复制');
        if (ok && btn.classList.contains('hash-chip')) {
          var icon = btn.querySelector('use');
          if (icon) {
            var old = icon.getAttribute('href');
            icon.setAttribute('href', 'assets/icons.svg#i-check');
            setTimeout(function () { icon.setAttribute('href', old); }, 1600);
          }
        }
      };
      if (navigator.clipboard && window.isSecureContext) {
        navigator.clipboard.writeText(text).then(function () { done(true); }).catch(function () { done(fallbackCopy(text)); });
      } else {
        done(fallbackCopy(text));
      }
    });
  });

  /* Changelog filter */
  var search = document.getElementById('releaseSearch');
  if (search) {
    var cards = Array.prototype.slice.call(document.querySelectorAll('.release-card'));
    var count = document.getElementById('resultCount');
    var empty = document.getElementById('emptyState');
    var applyFilter = function () {
      var q = search.value.trim().toLowerCase();
      var shown = 0;
      cards.forEach(function (card) {
        var hit = !q || card.textContent.toLowerCase().indexOf(q) !== -1;
        card.classList.toggle('is-hidden', !hit);
        if (hit) shown += 1;
      });
      if (count) count.textContent = q ? ('显示 ' + shown + ' / ' + cards.length + ' 个版本') : ('共 ' + cards.length + ' 个版本');
      if (empty) empty.classList.toggle('show', shown === 0);
    };
    search.addEventListener('input', applyFilter);
    var resetBtn = document.getElementById('clearSearch');
    if (resetBtn) resetBtn.addEventListener('click', function () { search.value = ''; applyFilter(); search.focus(); });
    applyFilter();
  }

  /* Docs TOC highlight */
  var docLinks = Array.prototype.slice.call(document.querySelectorAll('.docs-nav a[href^="#"]'));
  if (docLinks.length && 'IntersectionObserver' in window) {
    var byId = {};
    docLinks.forEach(function (link) { byId[link.getAttribute('href').slice(1)] = link; });
    var visible = {};
    var observer = new IntersectionObserver(function (entries) {
      entries.forEach(function (entry) {
        visible[entry.target.id] = entry.isIntersecting;
      });
      var activeId = null;
      docLinks.some(function (link) {
        var id = link.getAttribute('href').slice(1);
        if (visible[id]) { activeId = id; return true; }
        return false;
      });
      if (!activeId) return;
      docLinks.forEach(function (link) {
        link.classList.toggle('active', link.getAttribute('href') === '#' + activeId);
      });
    }, { rootMargin: '-18% 0px -68% 0px', threshold: 0 });
    Object.keys(byId).forEach(function (id) {
      var section = document.getElementById(id);
      if (section) observer.observe(section);
    });
  }
})();