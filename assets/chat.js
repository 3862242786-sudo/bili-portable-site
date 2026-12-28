/* BiliPortable 官网 AI 答疑聊天框 */
(function () {
  'use strict';

  var ENDPOINT = 'https://bili-portable-faq.netlify.app/api/ask';
  var STORAGE_KEY = 'biliPortableAiChatV1';
  var WELCOME = '你好，我是 BiliPortable 官网答疑助手。主要回答版本更新、下载链接、安装、登录、弹幕、隐私模式或液态玻璃设置；也可以问天气、时间、网页内容或常见电脑问题，需要时我会联网查询。';
  var SUGGESTIONS = [
    '最新版是多少？',
    '给我下载链接',
    '更新会删掉登录状态吗？',
    '液态玻璃卡顿怎么办？',
    '为什么 Edge 缓存登录不了？'
  ];
  var FIXED_ANSWERS = [
    {
      q: '最新版是多少？',
      aliases: ['最新版是多少', '最新版', '当前版本', '版本号'],
      a: '官网当前最新版是 **v1.2.27**（2026-12-27 发布，液态玻璃 Beta 1 推送版），完整包 108.36 MB，随包提供独立更新中心 v2.0.2。\n下载：[下载 BiliPortable v1.2.27](https://aka.doubaocdn.com/s/hUZv6HMHM1)'
    },
    {
      q: '给我下载链接',
      aliases: ['下载链接', '给我下载链接', '怎么下载', '下载地址'],
      a: '完整包：[下载 BiliPortable v1.2.27](https://aka.doubaocdn.com/s/hUZv6HMHM1)\n更新中心：[下载更新中心 v2.0.2](https://aka.doubaocdn.com/s/o8SoC5zWHY)\n解压整个文件夹后运行 BiliPortable.exe，不要只复制 exe。'
    },
    {
      q: '更新会删掉登录状态吗？',
      aliases: ['更新会删掉登录状态吗', '更新会删登录状态吗', '更新删登录吗'],
      a: '不会。更新只替换程序文件，不会删除 `data` / `.data` 里的登录态、设置、观看历史、收藏缓存和 `data/update.log`。'
    },
    {
      q: '液态玻璃卡顿怎么办？',
      aliases: ['液态玻璃卡顿怎么办', '液态玻璃卡顿', '液态玻璃卡'],
      a: '设置 → 外观与材质，先降低玻璃柔化程度；还卡就关闭液态折射、镜面高光或彩色光斑。系统不支持 WebGL 时会自动回退静态玻璃。'
    },
    {
      q: '为什么 Edge 缓存登录不了？',
      aliases: ['为什么 Edge 缓存登录不了', 'edge 缓存登录不了', 'edge缓存登录不了'],
      a: 'Chrome / Edge 127 及以上版本启用 v20 应用绑定加密，第三方进程无法直接解密 Cookie。改用扫码、密码、短信或官方网页登录；Firefox 使用独立数据库，可以正常扫描缓存。'
    }
  ];
  var QQ_GROUP = {
    name: 'BiliPortable 用户交流群',
    number: '1135584108',
    link: 'https://qm.qq.com/q/CdNJPxX9iE',
    qr: 'assets/qq-group.jpg?v=20261228e'
  };
  var MAX_REQUEST_HISTORY = 6;
  var messages = [];
  var busy = false;
  var aiUnavailable = false;
  var root = null;
  var panel = null;
  var fab = null;
  var listEl = null;
  var suggestionsEl = null;
  var formEl = null;
  var inputEl = null;
  var sendEl = null;

  function escapeHtml(text) {
    return String(text)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function safeUrl(url) {
    try {
      var parsed = new URL(String(url || '').trim(), window.location.href);
      return (parsed.protocol === 'http:' || parsed.protocol === 'https:') ? parsed.href : '';
    } catch (e) {
      return '';
    }
  }

  function normalizeSources(sources) {
    if (!Array.isArray(sources)) return [];
    var out = [];
    var seen = {};
    sources.forEach(function (src) {
      if (!src || typeof src.url !== 'string') return;
      var href = safeUrl(src.url);
      if (!href || seen[href]) return;
      seen[href] = true;
      out.push({ title: String(src.title || src.url).slice(0, 80), url: href });
    });
    return out.slice(0, 4);
  }

  function formatAnswer(text) {
    var source = String(text || '');
    var tokens = [];
    source = source.replace(/\[([^\]\n]+)\]\((https?:\/\/[^\s)]+)\)/g, function (_, label, url) {
      var href = safeUrl(url);
      if (!href) return label;
      var idx = tokens.length;
      tokens.push('<a class="ai-chat-link" href="' + escapeHtml(href) + '" target="_blank" rel="noopener noreferrer">' + escapeHtml(label) + '</a>');
      return '\u0000' + idx + '\u0000';
    });
    source = source.replace(/https?:\/\/[^\s<>"'）】)\]]+/g, function (url) {
      var cleaned = url.replace(/[.,;!?]+$/, '');
      var href = safeUrl(cleaned);
      if (!href) return url;
      var idx = tokens.length;
      tokens.push('<a class="ai-chat-link" href="' + escapeHtml(href) + '" target="_blank" rel="noopener noreferrer">' + escapeHtml(cleaned) + '</a>');
      return '\u0000' + idx + '\u0000';
    });
    var safe = escapeHtml(source);
    safe = safe.replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>');
    safe = safe.replace(/`([^`]+)`/g, '<code>$1</code>');
    safe = safe.replace(/\r?\n/g, '<br>');
    return safe.replace(/\u0000(\d+)\u0000/g, function (_, i) {
      return tokens[Number(i)] || '';
    });
  }

  function normalizeFixedKey(text) {
    return String(text || '').trim().toLowerCase().replace(/[？?！!。.,，\s]+/g, '');
  }

  function findFixedAnswer(text) {
    var key = normalizeFixedKey(text);
    if (!key) return '';
    for (var i = 0; i < FIXED_ANSWERS.length; i++) {
      var item = FIXED_ANSWERS[i];
      if (normalizeFixedKey(item.q) === key) return item.a;
      for (var j = 0; j < item.aliases.length; j++) {
        if (normalizeFixedKey(item.aliases[j]) === key) return item.a;
      }
    }
    return '';
  }

  function loadMessages() {
    try {
      var raw = sessionStorage.getItem(STORAGE_KEY);
      if (!raw) return [];
      var parsed = JSON.parse(raw);
      if (!Array.isArray(parsed)) return [];
      return parsed.filter(function (item) {
        return item && (item.role === 'user' || item.role === 'assistant') && typeof item.content === 'string';
      }).map(function (item) {
        return {
          role: item.role,
          content: item.content,
          sources: item.role === 'assistant' ? normalizeSources(item.sources) : undefined,
          fixed: item.role === 'assistant' ? !!item.fixed : undefined
        };
      }).slice(-16);
    } catch (e) {
      return [];
    }
  }

  function saveMessages() {
    try {
      sessionStorage.setItem(STORAGE_KEY, JSON.stringify(messages.slice(-16)));
    } catch (e) {}
  }

  function scrollToBottom() {
    if (!listEl) return;
    listEl.scrollTop = listEl.scrollHeight;
  }

  function appendMessage(role, content, extraClass, sources, isFixed) {
    var div = document.createElement('div');
    div.className = 'ai-chat-msg ' + (role === 'user' ? 'is-user' : 'is-assistant') + (extraClass ? ' ' + extraClass : '');
    if (role === 'user') {
      div.textContent = content;
    } else {
      div.innerHTML = formatAnswer(content);
      if (isFixed) {
        var fixedTag = document.createElement('span');
        fixedTag.className = 'ai-chat-fixed-tag';
        fixedTag.textContent = '固定回答';
        div.insertBefore(fixedTag, div.firstChild);
      }
      var sourceList = normalizeSources(sources);
      if (sourceList.length) {
        var block = document.createElement('div');
        block.className = 'ai-chat-sources';
        var label = document.createElement('span');
        label.className = 'ai-chat-sources-label';
        label.textContent = '参考来源';
        block.appendChild(label);
        sourceList.forEach(function (src) {
          var a = document.createElement('a');
          a.className = 'ai-chat-source';
          a.href = src.url;
          a.target = '_blank';
          a.rel = 'noopener noreferrer';
          a.textContent = src.title || src.url;
          block.appendChild(a);
        });
        div.appendChild(block);
      }
    }
    listEl.appendChild(div);
    scrollToBottom();
    return div;
  }

  function copyText(text) {
    if (navigator.clipboard && navigator.clipboard.writeText) {
      return navigator.clipboard.writeText(text).catch(function () { return fallbackCopy(text); });
    }
    return Promise.resolve(fallbackCopy(text));
  }

  function fallbackCopy(text) {
    var area = document.createElement('textarea');
    area.value = text;
    area.setAttribute('readonly', '');
    area.style.position = 'fixed';
    area.style.opacity = '0';
    document.body.appendChild(area);
    area.select();
    try { document.execCommand('copy'); } catch (e) {}
    document.body.removeChild(area);
  }

  function appendQqFallback() {
    if (!listEl) return;
    var oldCards = listEl.querySelectorAll('.ai-chat-qq-msg');
    for (var i = 0; i < oldCards.length; i++) oldCards[i].remove();

    var msg = document.createElement('div');
    msg.className = 'ai-chat-msg is-assistant is-error ai-chat-qq-msg';

    var card = document.createElement('div');
    card.className = 'ai-chat-qq-card';

    var title = document.createElement('div');
    title.className = 'ai-chat-qq-title';
    title.textContent = 'AI 线路暂时都不可用了';

    var desc = document.createElement('p');
    desc.className = 'ai-chat-qq-desc';
    desc.textContent = '已切换为人工解答，请加群或先看固定回答。';

    var group = document.createElement('div');
    group.className = 'ai-chat-qq-group';
    group.textContent = QQ_GROUP.name;

    var row = document.createElement('div');
    row.className = 'ai-chat-qq-row';
    var numberLabel = document.createElement('span');
    numberLabel.appendChild(document.createTextNode('群号 '));
    var strong = document.createElement('strong');
    strong.textContent = QQ_GROUP.number;
    numberLabel.appendChild(strong);
    var copyBtn = document.createElement('button');
    copyBtn.type = 'button';
    copyBtn.className = 'ai-chat-qq-copy';
    copyBtn.textContent = '复制群号';
    copyBtn.addEventListener('click', function () {
      copyText(QQ_GROUP.number).then(function () {
        copyBtn.textContent = '已复制';
        setTimeout(function () { copyBtn.textContent = '复制群号'; }, 1800);
      });
    });
    row.appendChild(numberLabel);
    row.appendChild(copyBtn);

    var link = document.createElement('a');
    link.className = 'ai-chat-qq-link';
    link.href = QQ_GROUP.link;
    link.target = '_blank';
    link.rel = 'noopener noreferrer';
    link.textContent = '点击一键加群';

    var qrWrap = document.createElement('div');
    qrWrap.className = 'ai-chat-qq-qr-wrap';
    var qr = document.createElement('img');
    qr.className = 'ai-chat-qq-qr';
    qr.src = QQ_GROUP.qr;
    qr.alt = QQ_GROUP.name + '二维码';
    qr.width = 118;
    qr.height = 118;
    var qrHint = document.createElement('span');
    qrHint.textContent = '手机 QQ 扫码加群';
    qrWrap.appendChild(qr);
    qrWrap.appendChild(qrHint);

    var body = document.createElement('div');
    body.className = 'ai-chat-qq-body';
    var info = document.createElement('div');
    info.className = 'ai-chat-qq-info';
    info.appendChild(group);
    info.appendChild(row);
    info.appendChild(link);
    body.appendChild(info);
    body.appendChild(qrWrap);

    card.appendChild(title);
    card.appendChild(desc);
    card.appendChild(body);
    msg.appendChild(card);
    listEl.appendChild(msg);
    scrollToBottom();
    return msg;
  }

  function renderMessages() {
    if (!listEl) return;
    listEl.innerHTML = '';
    if (!messages.length) {
      messages.push({ role: 'assistant', content: WELCOME });
      saveMessages();
    }
    messages.forEach(function (item) {
      appendMessage(item.role, item.content, '', item.sources, item.fixed);
    });
    updateSuggestions();
    scrollToBottom();
  }

  function updateSuggestions() {
    if (!suggestionsEl) return;
    suggestionsEl.hidden = !aiUnavailable || busy;
  }

  function setBusy(nextBusy) {
    busy = nextBusy;
    if (inputEl) inputEl.disabled = nextBusy;
    if (sendEl) sendEl.disabled = nextBusy;
    updateSuggestions();
  }

  function showTyping() {
    var div = document.createElement('div');
    div.className = 'ai-chat-typing';
    div.setAttribute('aria-label', 'AI 正在思考');
    div.innerHTML = '<i></i><i></i><i></i>';
    listEl.appendChild(div);
    scrollToBottom();
    return div;
  }

  function resizeInput() {
    if (!inputEl) return;
    inputEl.style.height = 'auto';
    inputEl.style.height = Math.min(inputEl.scrollHeight, 96) + 'px';
  }

  function openPanel() {
    if (!panel) return;
    panel.hidden = false;
    root.classList.add('is-open');
    fab.classList.add('is-open');
    fab.setAttribute('aria-expanded', 'true');
    if (window.matchMedia && window.matchMedia('(min-width: 700px)').matches) {
      setTimeout(function () { if (inputEl) inputEl.focus(); }, 60);
    }
    scrollToBottom();
  }

  function closePanel() {
    if (!panel) return;
    panel.hidden = true;
    root.classList.remove('is-open');
    fab.classList.remove('is-open');
    fab.setAttribute('aria-expanded', 'false');
    fab.focus();
  }

  function ask(question) {
    var text = String(question || '').trim();
    if (!text || busy) return;
    if (text.length > 400) text = text.slice(0, 400);

    var fixedAnswer = findFixedAnswer(text);
    if (fixedAnswer) {
      messages.push({ role: 'user', content: text });
      messages.push({ role: 'assistant', content: fixedAnswer, fixed: true });
      saveMessages();
      appendMessage('user', text);
      appendMessage('assistant', fixedAnswer, '', undefined, true);
      updateSuggestions();
      if (inputEl) {
        inputEl.value = '';
        resizeInput();
      }
      return;
    }

    var requestHistory = messages
      .filter(function (item) { return item.content !== WELCOME; })
      .slice(-MAX_REQUEST_HISTORY)
      .map(function (item) { return { role: item.role, content: item.content }; });

    messages.push({ role: 'user', content: text });
    saveMessages();
    appendMessage('user', text);
    updateSuggestions();
    setBusy(true);
    if (inputEl) {
      inputEl.value = '';
      resizeInput();
    }

    var typing = showTyping();
    var controller = new AbortController();
    var timeout = setTimeout(function () { controller.abort(); }, 30000);

    fetch(ENDPOINT, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ question: text, history: requestHistory }),
      signal: controller.signal
    })
      .then(function (response) {
        return response.json().catch(function () { return {}; }).then(function (data) {
          if (!response.ok || !data.answer) {
            throw new Error(data.message || 'AI 暂时没有回答');
          }
          return { answer: data.answer, sources: normalizeSources(data.sources) };
        });
      })
      .then(function (result) {
        typing.remove();
        var clean = String(result.answer).trim();
        var sources = result.sources;
        aiUnavailable = false;
        messages.push({ role: 'assistant', content: clean, sources: sources });
        saveMessages();
        appendMessage('assistant', clean, '', sources);
      })
      .catch(function () {
        typing.remove();
        aiUnavailable = true;
        appendQqFallback();
      })
      .finally(function () {
        clearTimeout(timeout);
        setBusy(false);
        scrollToBottom();
      });
  }

  function buildWidget() {
    root = document.createElement('div');
    root.className = 'ai-chat-root';
    root.innerHTML = [
      '<button class="ai-chat-fab" type="button" aria-expanded="false" aria-controls="aiChatPanel" aria-label="打开 BiliPortable AI 答疑">',
      '  <span class="ai-chat-fab-icon" aria-hidden="true">',
      '    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M21 12a8.5 8.5 0 0 1-8.5 8.5H7l-4 2 1.2-3.8A8.5 8.5 0 1 1 21 12Z"/><path d="M8.5 11.5h.01M12 11.5h.01M15.5 11.5h.01"/></svg>',
      '  </span>',
      '  <span class="ai-chat-fab-label">AI 答疑</span>',
      '</button>',
      '<section class="ai-chat-panel" id="aiChatPanel" role="dialog" aria-modal="false" aria-label="BiliPortable AI 答疑" hidden>',
      '  <header class="ai-chat-head">',
      '    <div class="ai-chat-head-main">',
      '      <span class="ai-chat-avatar" aria-hidden="true"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 3 14.2 8.8 20 11l-5.8 2.2L12 19l-2.2-5.8L4 11l5.8-2.2L12 3Z"/></svg></span>',
      '      <span class="ai-chat-title-wrap"><span class="ai-chat-title">官网答疑助手</span><span class="ai-chat-sub">官网知识 + 联网 · Workers AI</span></span>',
      '    </div>',
      '    <button class="ai-chat-close" type="button" aria-label="关闭 AI 答疑"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M6 6l12 12M18 6 6 18"/></svg></button>',
      '  </header>',
      '  <div class="ai-chat-messages" role="log" aria-live="polite" aria-label="对话记录"></div>',
      '  <div class="ai-chat-suggestions" aria-label="常见问题快捷提问"></div>',
      '  <form class="ai-chat-form" autocomplete="off">',
      '    <textarea class="ai-chat-input" rows="1" maxlength="400" placeholder="问一个关于 BiliPortable 的问题…" aria-label="输入问题"></textarea>',
      '    <button class="ai-chat-send" type="submit" aria-label="发送问题"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M21 3 10 14"/><path d="M21 3 14.5 21l-4.5-7-7-4.5L21 3Z"/></svg></button>',
      '  </form>',
      '  <p class="ai-chat-note">回答由 AI 结合官网文档和联网资料生成，仅供快速排查；所有 AI 线路不可用时会显示固定回答与 QQ 人工解答群。</p>',
      '</section>'
    ].join('');
    document.body.appendChild(root);

    fab = root.querySelector('.ai-chat-fab');
    panel = root.querySelector('.ai-chat-panel');
    listEl = root.querySelector('.ai-chat-messages');
    suggestionsEl = root.querySelector('.ai-chat-suggestions');
    formEl = root.querySelector('.ai-chat-form');
    inputEl = root.querySelector('.ai-chat-input');
    sendEl = root.querySelector('.ai-chat-send');

    var suggestionsLabel = document.createElement('span');
    suggestionsLabel.className = 'ai-chat-suggestions-label';
    suggestionsLabel.textContent = '固定回答';
    suggestionsEl.appendChild(suggestionsLabel);
    SUGGESTIONS.forEach(function (text) {
      var btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'ai-chat-suggestion';
      btn.textContent = text;
      btn.addEventListener('click', function () {
        ask(text);
        if (inputEl) inputEl.focus();
      });
      suggestionsEl.appendChild(btn);
    });

    fab.addEventListener('click', function () {
      if (panel.hidden) openPanel(); else closePanel();
    });
    root.querySelector('.ai-chat-close').addEventListener('click', closePanel);

    formEl.addEventListener('submit', function (event) {
      event.preventDefault();
      ask(inputEl.value);
    });
    inputEl.addEventListener('input', resizeInput);
    inputEl.addEventListener('keydown', function (event) {
      if (event.key === 'Enter' && !event.shiftKey && !event.isComposing) {
        event.preventDefault();
        ask(inputEl.value);
      }
    });
    document.addEventListener('keydown', function (event) {
      if (event.key === 'Escape' && panel && !panel.hidden) closePanel();
    });

    messages = loadMessages();
    renderMessages();
    resizeInput();
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', buildWidget);
  } else {
    buildWidget();
  }
})();