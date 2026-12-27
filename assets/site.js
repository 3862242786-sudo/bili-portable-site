/* BiliPortable official site interactions */
(function () {
  'use strict';

  var root = document.documentElement;
  var THEME_KEY = 'biliPortableSiteTheme';
  var toastTimer = null;

  function readSavedTheme() {
    try {
      var saved = localStorage.getItem(THEME_KEY);
      if (saved === 'dark' || saved === 'light') return saved;
    } catch (e) {}
    return null;
  }

  function systemTheme() {
    return window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
  }

  function readTheme() {
    var current = root.getAttribute('data-theme');
    if (current === 'dark' || current === 'light') return current;
    return readSavedTheme() || systemTheme();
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

  if (window.matchMedia) {
    var schemeQuery = window.matchMedia('(prefers-color-scheme: dark)');
    var onSchemeChange = function (event) {
      if (!readSavedTheme()) applyTheme(event.matches ? 'dark' : 'light', false);
    };
    if (schemeQuery.addEventListener) schemeQuery.addEventListener('change', onSchemeChange);
    else if (schemeQuery.addListener) schemeQuery.addListener(onSchemeChange);
  }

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
    document.addEventListener('click', function (event) {
      if (mobileNav.classList.contains('open') && !mobileNav.contains(event.target) && !menuBtn.contains(event.target)) {
        setMenu(false);
      }
    });
    window.addEventListener('resize', function () {
      if (window.innerWidth > 900 && mobileNav.classList.contains('open')) setMenu(false);
    }, { passive: true });
  }

  /* Scroll-driven UI: header state, reading progress, back-to-top and homepage scrollspy */
  var header = document.getElementById('siteHeader');
  var reduceMotion = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  var backToTop = document.createElement('button');
  backToTop.type = 'button';
  backToTop.className = 'back-to-top';
  backToTop.setAttribute('aria-label', '返回顶部');
  backToTop.setAttribute('title', '返回顶部');
  backToTop.innerHTML = '<svg class="icon" aria-hidden="true"><use href="assets/icons.svg#i-arrow"></use></svg>';
  backToTop.tabIndex = -1;
  document.body.appendChild(backToTop);
  backToTop.addEventListener('click', function () {
    window.scrollTo({ top: 0, behavior: reduceMotion ? 'auto' : 'smooth' });
  });

  var progress = null;
  if (document.querySelector('.timeline, .doc-content')) {
    progress = document.createElement('div');
    progress.className = 'read-progress';
    progress.setAttribute('aria-hidden', 'true');
    document.body.appendChild(progress);
  }

  var spyLinks = document.querySelector('.hero')
    ? Array.prototype.slice.call(document.querySelectorAll('.main-nav a[href^="index.html"], .mobile-nav a[href^="index.html"]'))
    : [];
  var spySections = ['glass', 'features'].map(function (id) {
    return { id: id, el: document.getElementById(id) };
  }).filter(function (item) { return item.el; });
  var updatesSection = document.getElementById('updates');

  var updateUi = function () {
    var y = window.scrollY || window.pageYOffset || 0;
    if (header) header.classList.toggle('is-scrolled', y > 8);

    var showTop = y > 560;
    backToTop.classList.toggle('show', showTop);
    backToTop.tabIndex = showTop ? 0 : -1;

    if (progress) {
      var max = document.documentElement.scrollHeight - window.innerHeight;
      var pct = max > 0 ? Math.min(1, Math.max(0, y / max)) : 0;
      progress.style.transform = 'scaleX(' + pct.toFixed(4) + ')';
    }

    if (spyLinks.length) {
      var probe = y + 170;
      var activeId = '';
      spySections.forEach(function (item) {
        if (probe >= item.el.getBoundingClientRect().top + y) activeId = item.id;
      });
      if (updatesSection && probe >= updatesSection.getBoundingClientRect().top + y) activeId = '';
      spyLinks.forEach(function (link) {
        var href = link.getAttribute('href') || '';
        var hashIndex = href.indexOf('#');
        var target = hashIndex !== -1 ? href.slice(hashIndex + 1) : '';
        var isActive = activeId ? target === activeId : target === '';
        link.classList.toggle('active', isActive);
        if (isActive && target === '') link.setAttribute('aria-current', 'page');
        else link.removeAttribute('aria-current');
      });
    }
  };

  var tickScheduled = false;
  var onScroll = function () {
    if (tickScheduled) return;
    tickScheduled = true;
    window.requestAnimationFrame(function () {
      tickScheduled = false;
      updateUi();
    });
  };
  updateUi();
  window.addEventListener('scroll', onScroll, { passive: true });
  window.addEventListener('resize', onScroll, { passive: true });

  /* Hero pointer spotlight */
  var heroStage = document.querySelector('.hero-stage');
  var finePointer = window.matchMedia && window.matchMedia('(pointer: fine)').matches;
  if (heroStage && finePointer && !reduceMotion) {
    var heroFrame = heroStage.querySelector('.app-frame') || heroStage;
    heroStage.addEventListener('pointermove', function (event) {
      var rect = heroFrame.getBoundingClientRect();
      var x = Math.max(0, Math.min(1, (event.clientX - rect.left) / rect.width));
      var y = Math.max(0, Math.min(1, (event.clientY - rect.top) / rect.height));
      heroStage.style.setProperty('--spot-x', (x * 100).toFixed(1) + '%');
      heroStage.style.setProperty('--spot-y', (y * 100).toFixed(1) + '%');
    }, { passive: true });
    heroStage.addEventListener('pointerleave', function () {
      heroStage.style.setProperty('--spot-x', '50%');
      heroStage.style.setProperty('--spot-y', '18%');
    });
  }

  /* Gentle scroll reveal (progressive enhancement) */
  if (!reduceMotion && 'IntersectionObserver' in window) {
    var revealEls = Array.prototype.slice.call(document.querySelectorAll(
      '.stat-card, .section-head, .showcase-frame, .showcase-side, .feature-card, .update-panel, .updater-card, .download-card, .faq-item, .release-card, .doc-card'
    ));
    revealEls.forEach(function (el, index) {
      el.classList.add('reveal');
      var siblings = el.parentElement ? Array.prototype.indexOf.call(el.parentElement.children, el) : index;
      el.style.setProperty('--reveal-delay', Math.min(siblings % 4, 3) * 55 + 'ms');
    });
    var revealObserver = new IntersectionObserver(function (entries) {
      entries.forEach(function (entry) {
        if (!entry.isIntersecting) return;
        var el = entry.target;
        revealObserver.unobserve(el);
        el.classList.add('is-visible');
        window.setTimeout(function () {
          el.classList.remove('reveal', 'is-visible');
          el.style.removeProperty('--reveal-delay');
        }, 950);
      });
    }, { rootMargin: '0px 0px -6% 0px', threshold: 0.06 });
    revealEls.forEach(function (el) { revealObserver.observe(el); });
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
    document.addEventListener('keydown', function (event) {
      if (event.key !== '/' || event.ctrlKey || event.metaKey || event.altKey) return;
      var target = event.target;
      if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.isContentEditable)) return;
      event.preventDefault();
      search.focus();
      search.select();
    });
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