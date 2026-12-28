/* BiliPortable 官网 AI 答疑聊天框 */
(function () {
  'use strict';

  var ENDPOINT = 'https://bili-portable-faq.netlify.app/api/ask';
  var STORAGE_KEY = 'biliPortableAiChatV1';
  var WELCOME = '你好，我是 BiliPortable 官网答疑助手。主要回答版本更新、下载链接、安装、登录、弹幕、隐私模式或液态玻璃设置；也可以问天气、时间、网页内容或常见电脑问题，需要时我会联网查询。';
  var SUGGESTIONS = [
    '最新版是多少？',
    '给我下载链接',
    '液态玻璃卡顿怎么办？',
    '更新会删掉登录状态吗？'
  ];
  var MAX_REQUEST_HISTORY = 6;
  var messages = [];
  var busy = false;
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
          sources: item.role === 'assistant' ? normalizeSources(item.sources) : undefined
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

  function appendMessage(role, content, extraClass, sources) {
    var div = document.createElement('div');
    div.className = 'ai-chat-msg ' + (role === 'user' ? 'is-user' : 'is-assistant') + (extraClass ? ' ' + extraClass : '');
    if (role === 'user') {
      div.textContent = content;
    } else {
      div.innerHTML = formatAnswer(content);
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

  function renderMessages() {
    if (!listEl) return;
    listEl.innerHTML = '';
    if (!messages.length) {
      messages.push({ role: 'assistant', content: WELCOME });
      saveMessages();
    }
    messages.forEach(function (item) {
      appendMessage(item.role, item.content, '', item.sources);
    });
    updateSuggestions();
    scrollToBottom();
  }

  function updateSuggestions() {
    if (!suggestionsEl) return;
    var hasUserMessage = messages.some(function (item) { return item.role === 'user'; });
    suggestionsEl.hidden = hasUserMessage || busy;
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
        messages.push({ role: 'assistant', content: clean, sources: sources });
        saveMessages();
        appendMessage('assistant', clean, '', sources);
      })
      .catch(function () {
        typing.remove();
        appendMessage('assistant', '这次没连上 AI 服务，可能是网络波动或免费额度暂时用完了。请稍后再试，或先查看使用文档与常见问题。', 'is-error');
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
      '  <p class="ai-chat-note">回答由 AI 结合官网文档和联网资料生成，仅供快速排查；以客户端内说明为准。</p>',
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