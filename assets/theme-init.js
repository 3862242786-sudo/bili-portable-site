/* Apply the saved or system theme before first paint */
(function () {
  var root = document.documentElement;
  var theme = null;

  try {
    theme = localStorage.getItem('biliPortableSiteTheme');
  } catch (e) {}

  if (theme !== 'dark' && theme !== 'light') {
    theme = window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
  }

  root.setAttribute('data-theme', theme);
  root.classList.add('js');

  var meta = document.querySelector('meta[name="theme-color"]');
  if (meta) meta.setAttribute('content', theme === 'dark' ? '#0a1020' : '#f2f6fd');
})();