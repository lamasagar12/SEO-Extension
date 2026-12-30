// This module runs in Chrome's isolated world. All ideas come from the page or local text rules.
(() => {
  const w = globalThis,
    R = w.waibaRegions;
  if (!R?.isGoogle(location.href) || w.waibaSearch) return;
  const normalize = (s) =>
    String(s ?? '')
      .replace(/[\u200B-\u200F\uFEFF]/g, '')
      .replace(/\s+/g, ' ')
      .trim();
  const str = (node) => normalize(node?.innerText || node?.textContent);
  const key = (s) =>
    normalize(s)
      .normalize('NFKC')
      .toLowerCase()
      .replace(/[?!？।.]+$/u, '');
  const usable = (s) =>
    s.length >= 2 &&
    s.length <= 180 &&
    /[\p{L}\p{N}]/u.test(s) &&
    !/^(?:more(?: results| questions| searches)?|view (?:all|more)|show (?:more|less|all|more results)|see (?:all|more|more results)|people also (?:ask|search for)|related searches|feedback|send feedback|learn more|read more|about (?:this|these) results?|expand|collapse|next|previous|back|close|all|search|images|news|videos|shopping|short videos|forums|web|maps|translate this page|tools|थप|अझ धेरै|थप देखाउनुहोस्|और देखें)[.:… ›»]*$/iu.test(
      s,
    ) &&
    !/^(?:https?:\/\/|javascript:)/i.test(s);
  const visible = (node) =>
    node.getClientRects().length > 0 && !node.closest('[hidden],[aria-hidden="true"],[inert]');
  const exclusions =
    '#tads,#bottomads,[data-text-ad],[data-ta-slot],[data-pla],[data-ad-client],[data-ad-slot],[aria-label="Ads"],[aria-label="Sponsored"]';
  const paa =
    '.related-question-pair,[data-attrid*="PeopleAlsoAsk" i],[data-attrid*="people_also_ask" i],[data-sgrd="true"],[jsname="Cpkphb"]';
  const related =
    '#bres,#brs,#botstuff,#relatedsearches,.related-searches,[data-attrid*="related" i],[data-attrid*="people_also_search" i],[data-suggest],[aria-label*="related searches" i],[aria-label*="people also search" i]';
  const queryInfo = () => {
    const params = new URL(location.href).searchParams;
    const query = normalize(
      params.get('q') || document.querySelector('textarea[name=q],input[name=q]')?.value,
    );
    return {
      query,
      language: params.get('hl'),
      country: params.get('gl'),
      start: Math.max(0, parseInt(params.get('start'), 10) || 0),
    };
  };
  function results() {
    const items = [],
      seen = new Set();
    for (const h of document.querySelectorAll('#search h3,#rso h3,main h3,[role="main"] h3')) {
      const a = h.closest('a[href]') || h.querySelector('a[href]');
      if (!a || !visible(a) || !str(h) || a.closest(exclusions + ',' + paa)) continue;
      try {
        let url = new URL(a.href);
        if (url.hostname === location.hostname && url.pathname === '/url')
          url = new URL(url.searchParams.get('q') || url.searchParams.get('url'));
        if (
          !/^https?:$/.test(url.protocol) ||
          R.isGoogle(url.href) ||
          /googleadservices\.com\/|\/aclk\?/.test(url.href) ||
          seen.has(url.href)
        )
          continue;
        seen.add(url.href);
        items.push({ h, url: url.href, title: str(h) });
      } catch {}
    }
    return items;
  }
  // Suggestions are visibly marked and never added to the Google questions tab.
  function variations(query, country) {
    const q = normalize(query);
    if (!q) return [];
    if (/[\u0900-\u097F]/u.test(q))
      return ['बारे जानकारी', 'नेपालमा', 'कसरी गर्ने', 'उदाहरण', 'समस्या र समाधान', 'सम्बन्धी प्रश्नहरू'].map(
        (part) => q + ' ' + part,
      );
    const phone = /\b(?:call|contact|phone|helpline|customer care|hotline|toll free|number)\b/i;
    if (phone.test(q)) {
      const subject =
        normalize(
          q.replace(
            /\b(?:(?:customer (?:care|service)|contact|call|phone|helpline|hotline|toll[\s-]?free)(?:\s+(?:number|no))?|number)\b/gi,
            ' ',
          ),
        ) || q;
      return [
        q + ' 24 hours',
        q +
          ' in ' +
          (R.countries.find(
            ([code]) => code === (country || panel?.country?.value || 'np').toLowerCase(),
          )?.[1] || 'Nepal'),
        subject + ' customer care number',
        subject + ' toll free number',
        subject + ' support number',
        subject + ' head office contact number',
        q + ' near me',
      ];
    }
    const extras = /\b(price|buy|cost|best|laptop|camera|phone|watch|shoes)\b/i.test(q)
      ? ['price comparison', 'reviews', 'specifications', 'alternatives', 'near me', 'offers']
      : /\b(how|guide|tutorial|learn|tips)\b/i.test(q)
        ? ['step by step', 'for beginners', 'examples', 'checklist', 'tips', 'video tutorial']
        : ['guide', 'examples', 'reviews', 'alternatives', 'tips', 'frequently asked questions'];
    return extras.map((s) => q + ' ' + s);
  }
  function collect(found) {
    const meta = queryInfo(),
      current = key(meta.query);
    const rows = found.map(({ title, url }, i) => ({ rank: meta.start + i + 1, title, url }));
    const ideas = new Map(),
      questions = new Map();
    const add = (text, source, question = false) => {
      const value = normalize(text),
        k = key(value),
        target = question ? questions : ideas;
      if (!usable(value) || k === current || target.has(k) || (!question && questions.has(k))) return;
      if (question && !value.includes(' ') && !/[?？।]/u.test(value)) return;
      target.set(k, { text: value, source });
    };
    for (const el of document.querySelectorAll(
      '[data-q],[data-question],.related-question-pair [role=button],[jsname="Cpkphb"],[data-attrid*="PeopleAlsoAsk" i] [role=button],[data-attrid*="people_also_ask" i] [role=button],#rso [role=button][aria-expanded],#search [role=button][aria-expanded]',
    )) {
      if (!visible(el) || el.closest(exclusions)) continue;
      const specific = el.closest(paa);
      const explicit = el.getAttribute('data-question') || el.getAttribute('data-q');
      const text = normalize(explicit || el.getAttribute('aria-label') || str(el));
      if (!text) continue;
      if (el.closest(related) && !specific && !/[?？]$/.test(text)) continue;
      const sentence = text.match(/^(.{3,175}?[?？])(?:\s|$)/u);
      if (
        !specific &&
        !sentence &&
        !el.hasAttribute('data-question') &&
        !/^(?:what|where|how|when|why|which|who|does|is|can|are|will|do|should)\s/i.test(text)
      )
        continue;
      if (el.querySelector('[data-q],[data-question]') && !explicit) continue;
      const directQuestion = sentence?.[1] || text;
      add(directQuestion, 'People also ask', true);
    }
    for (const a of document.querySelectorAll(
      'a[href*="/search?"],a[href^="search?"],a[data-sxq],[data-suggest],[data-q]',
    )) {
      if (!visible(a) || a.closest(exclusions + ',#top_nav,#hdtb,#foot,[role=navigation],nav,' + paa))
        continue;
      const zone = a.closest(related);
      const detail = a.getAttribute('data-sxq') || a.getAttribute('data-suggest');
      if (!a.href) {
        if (zone || detail) add(detail || a.getAttribute('data-q'), 'Related search');
        continue;
      }
      try {
        const u = new URL(a.href);
        if (!R.isGoogle(u.href)) continue;
        const p = u.searchParams,
          t = normalize(p.get('q') || detail);
        if (!t || p.has('start') || p.has('tbm') || p.has('udm') || p.has('tbs')) continue;
        const label = str(a);
        if (label && !usable(label) && !detail) continue;
        if (
          !zone &&
          !detail &&
          !(
            a.closest('#search,#rso,main,[role=main],#rhs') &&
            (key(label) === key(t) || p.get('source') === 'related' || p.get('sourceid') === 'related')
          )
        )
          continue;
        add(t, 'Related search');
      } catch {}
    }
    if (ideas.size < 8) {
      const phrases = new Map();
      for (const row of rows) {
        const unique = new Set(),
          words = row.title.toLowerCase().match(/[\p{L}\p{N}][\p{L}\p{N}\p{M}-]*/gu) || [];
        for (const n of [3, 2])
          for (let i = 0; i <= words.length - n; i++) {
            const sub = words.slice(i, i + n);
            if (
              sub[0].length < 2 ||
              sub.at(-1).length < 3 ||
              [sub[0], sub.at(-1)].some((v) =>
                /^(the|and|for|of|in|to|with|your|from|this|that|www|com|org|you|are|how|what|bestof)$/.test(
                  v,
                ),
              )
            )
              continue;
            unique.add(sub.join(' '));
          }
        for (const phrase of unique) phrases.set(phrase, (phrases.get(phrase) || 0) + 1);
      }
      for (const [phrase, n] of [...phrases]
        .filter(([, n]) => n > 1)
        .sort((a, b) => b[1] - a[1])
        .slice(0, 12)) {
        if (
          current.includes(phrase) ||
          [...ideas].some(([s, v]) => v.source.endsWith('titles') && s.includes(phrase))
        )
          continue;
        add(phrase, n + ' titles');
      }
    }
    if (ideas.size < 4) {
      for (const phrase of variations(meta.query, meta.country)) {
        if (ideas.size >= 6) break;
        add(phrase, 'Local idea');
      }
    }
    if (!ideas.size && meta.query) ideas.set(current, { text: meta.query, source: 'Current query' });
    return {
      ...meta,
      rows,
      ideas: [...ideas.values()].slice(0, 80),
      questions: [...questions.values()].slice(0, 80),
    };
  }
  const read = () => collect(results());

  const css = `
    :host{font:14px/1.45 Arial,sans-serif;color-scheme:light;direction:ltr}
    *{box-sizing:border-box}
    [hidden]{display:none!important}
    #card{--paper:#fff;--line:#e2e7ee;--fg:#202634;--muted:#637086;--subtle:#8591a3;--tone:#f3f6fb;--hover:#f3f7ff;--brand:#345be4;--accent:#315ada;--ok:#16a573;background:var(--paper);color:var(--fg);font:14px/1.45 Arial,sans-serif;letter-spacing:normal;text-align:left;border:1px solid var(--line);border-radius:15px;overflow:hidden;box-shadow:0 2px 6px #19233d08;position:relative;isolation:isolate}
    #card.dark{color-scheme:dark;--paper:#222327;--line:#3c3f45;--fg:#f0f2f5;--muted:#b2b7c2;--subtle:#949ba9;--tone:#2e3036;--hover:#30343b;--accent:#a7befc;--brand:#9bb8ff;--ok:#44c995;box-shadow:0 2px 6px #080a0c18}
    :is(button,input,select,a){font:inherit;color:inherit;outline-offset:-2px}
    a,button{cursor:pointer;background:none;border:0;padding:0;text-decoration:none}
    :is(button,a,input,select):focus-visible{outline:2px solid var(--accent)}
    button{display:inline-flex;align-items:center;justify-content:center;font-size:13px;font-weight:500;gap:6px;border-radius:7px;min-height:30px;white-space:nowrap}
    :is(button,a):hover{color:var(--accent)}button:hover{background:var(--hover)}
    svg{display:block;flex:none}
    button:disabled{opacity:.5;cursor:default}
    .top,.tools,.brand,.foot,.actions,.tabs,.meta,.searchRow,.item,.numbers{display:flex;align-items:center;gap:6px}
    .top{padding:10px 11px 10px 15px;min-height:54px;border-bottom:1px solid var(--line)}
    .brand{font-weight:700;font-size:15px;letter-spacing:-.43px;gap:8px;white-space:nowrap;flex:auto;min-width:0}
    .brand .live{width:7px;height:7px;background:var(--ok);border-radius:50%;margin-left:1px}
    .tools{gap:1px;color:var(--muted)}
    .ico{width:30px;min-width:30px;display:grid;place-items:center;color:var(--muted)}
    #save{padding:0 8px;font-size:12.5px;font-weight:550}
    .tabs{padding:0 16px;gap:20px;border-bottom:1px solid var(--line)}
    .tabs button{min-height:46px;background:none;font-size:14px;font-weight:600;letter-spacing:-.18px;color:var(--muted);border-radius:0;position:relative}
    .tabs button[aria-selected=true]{color:var(--fg)}
    .tabs button[aria-selected=true]:after{content:'';height:3px;background:var(--brand);position:absolute;inset:auto 0 -1px;border-radius:3px}
    .count{font-weight:600;font-size:11px;padding:2px 5px;border-radius:5px;line-height:15px;background:var(--tone);color:var(--muted);font-variant-numeric:tabular-nums}
    [aria-selected=true] .count{background:#edf2ff;color:var(--accent)}
    .dark [aria-selected=true] .count{background:#324568}
    .list{max-height:min(355px,48vh);overflow:auto;scrollbar-width:thin;scrollbar-color:var(--line) transparent;scroll-padding:6px;overscroll-behavior:contain}
    .item{margin:0 15px;gap:5px;min-height:42px}
    .item+.item{border-top:1px solid var(--line)}
    .item a{font-size:14px;line-height:20px;flex:auto;display:block;min-width:0;padding:10px 0;color:var(--fg);overflow-wrap:anywhere}
    .item a:hover{color:var(--accent);text-decoration:underline;text-underline-offset:3px}
    .item .ico{color:var(--subtle);width:26px;min-width:26px;margin-right:-4px}
    .item .ico:hover{color:var(--accent)}
    .kind{color:var(--muted);font-size:10px;font-weight:500;background:var(--tone);white-space:nowrap;border-radius:5px;padding:2px 5px}
    .foot{justify-content:space-between;background:var(--paper);padding:9px 11px;border-top:1px solid var(--line);color:var(--muted);gap:3px}
    .foot button{min-height:29px;padding:0 7px;color:var(--accent);font-weight:600;font-size:12.5px}
    .foot button+button{color:var(--muted)}
    .foot .meta{padding-left:4px;font-size:12px;line-height:1.3;min-width:0;max-width:48%}
    .actions{gap:2px}
    .empty{font-size:13px;line-height:1.6;text-align:left;color:var(--muted);padding:22px 16px}
    #toolsPanel{padding:13px 15px 15px;border-bottom:1px solid var(--line);background:var(--tone)}
    form{margin:0;display:grid;gap:9px;grid-template-columns:minmax(0,1fr) minmax(0,1fr)}
    input:not([type=checkbox]),select{width:100%;height:35px;border-radius:7px;background:var(--paper);border:1px solid var(--line);font-size:13px;padding:0 9px;min-width:0}
    .full{grid-column:1/-1}
    .numbers{font-size:12.5px;cursor:pointer;gap:7px;color:var(--muted);margin:1px 0 3px}
    .numbers input{margin:0;accent-color:#4169ed}
    .go{background:#3a61e9;color:white;font-weight:600}
    .go:hover{background:#3154ca;color:white}
    .choose{display:grid;grid-template-columns:100px minmax(0,1fr);align-items:center;gap:9px;font-size:12px;color:var(--muted)}
    #feedback{position:absolute;left:12px;bottom:9px;right:12px;background:var(--fg);color:var(--paper);box-shadow:0 3px 18px #0002;border-radius:9px;font-size:12.5px;padding:8px 13px;text-align:center;pointer-events:none;overflow-wrap:anywhere}
    #card.compact .tabs{padding:0 12px;gap:14px}
    #card.compact .tabs button{font-size:13px}
    #card.compact .item{margin:0 12px}
    #card.compact .top{padding-left:12px;padding-right:8px}
    #card.compact .brand{font-size:14px;gap:6px}
    #card.compact .item a{font-size:13.5px}
    #card.compact .foot{padding:8px}
    #card.small .count,#card.small .live,#card.small #save span,#card.small .foot .meta{display:none}
    #card.small .tabs{justify-content:space-between;gap:6px}
    #card.small .tabs button{font-size:12.5px}
    #card.small .actions{width:100%;justify-content:space-between}
    #card.inColumn .list{max-height:min(280px,39vh)}
    #card.docked{max-height:var(--height,80vh);display:flex;flex-direction:column}
    .top,.tabs,.foot{flex:none}
    #card.docked .list{min-height:0}
    #card.docked #toolsPanel{overflow:auto;flex:none;max-height:calc(var(--height) - 155px);scrollbar-width:thin}
    #card.folded .top{border:0}
    #card.folded #toolsPanel,#card.folded .tabs,#card.folded .list,#card.folded .foot{display:none}
    #card.folded #minimize svg{transform:rotate(180deg)}
    #tools[aria-expanded=true]{color:var(--brand);background:var(--tone)}
    @media (prefers-reduced-motion:no-preference){.ico,button,a{transition:color .1s, background-color .1s}}
  `;
  const paths = {
    plus: 'M12 5v14M5 12h14',
    filter: 'M3 7h4m4 0h10M3 17h10m4 0h4M7 5h4v4H7zM13 15h4v4h-4z',
    down: 'M4 16v4h16v-4M12 3v12m-5-5 5 5 5-5',
    up: 'M6 15l6-6 6 6',
    copy: 'M8 10a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2h-9a2 2 0 0 1-2-2zM15 5a2 2 0 0 0-2-2H5a2 2 0 0 0-2 2v8a2 2 0 0 0 2 2',
    search: 'M17 10a7 7 0 1 1-14 0 7 7 0 1 1 14 0M15 15l6 6',
    check: 'M5 12l4 4L19 6',
  };
  function node(tag, attrs = {}, text) {
    const x = document.createElement(tag);
    for (const [k, v] of Object.entries(attrs)) x.setAttribute(k, v);
    if (text != null) x.textContent = text;
    return x;
  }
  function svg(name, size = 16) {
    const make = (tag, attrs) => {
      const x = document.createElementNS('http://www.w3.org/2000/svg', tag);
      for (const [k, v] of Object.entries(attrs)) x.setAttribute(k, v);
      return x;
    };
    const icon = make('svg', {
      width: size,
      height: size,
      viewBox: '0 0 24 24',
      fill: 'none',
      stroke: 'currentColor',
      'stroke-width': 1.8,
      'stroke-linecap': 'round',
      'stroke-linejoin': 'round',
      'aria-hidden': 'true',
    });
    if (name === 'brand') {
      icon.append(
        make('rect', { width: 24, height: 24, rx: 6, stroke: 'none', fill: '#3964f3' }),
        make('path', { d: 'M4.5 8l4 8.3 4-8.3 3.5 8.3L19.5 9', stroke: 'white', 'stroke-width': 2.8 }),
        make('circle', { cx: 19.5, cy: 5.4, r: 1.7, fill: '#88f1d4', stroke: 'none' }),
      );
    } else icon.append(make('path', { d: paths[name] }));
    return icon;
  }
  const block = (cls) => node('div', { class: cls });
  function action(title, name, label, id) {
    const button = node('button', { type: 'button', title, 'aria-label': title });
    if (id) button.id = id;
    button.append(svg(name, name === 'copy' ? 15 : 16));
    if (label) button.append(node('span', {}, label));
    else button.className = 'ico';
    return button;
  }
  function fill(select, values, selected) {
    const keep = String(selected || '').toLowerCase();
    select.replaceChildren(
      ...values.map(([code, name]) => new Option(name, code, false, code === keep)),
    );
  }
  function isDark() {
    for (const node of [document.body, document.documentElement]) {
      const c = getComputedStyle(node).backgroundColor.match(/[\d.]+/g);
      if (!c || c[3] === '0') continue;
      return Number(c[0]) * 0.299 + Number(c[1]) * 0.587 + Number(c[2]) * 0.114 < 140;
    }
    return matchMedia('(prefers-color-scheme: dark)').matches;
  }
  let panel = null,
    pending = null,
    changeTimer,
    watch,
    resizeFrame,
    badges = new Map(),
    generation = 0;
  const marker = 'data-waiba-keywords';
  const getPrefs = () => chrome.storage.local.get(['prefs', 'lists']);
  function notify(text) {
    if (!panel) return;
    const { notice } = panel;
    notice.textContent = text;
    notice.hidden = false;
    clearTimeout(panel.toastTimer);
    panel.toastTimer = setTimeout(() => {
      notice.hidden = true;
    }, 2000);
  }
  async function copyText(text, many = false) {
    if (!text) return;
    try {
      await navigator.clipboard.writeText(text);
    } catch {
      const t = node('textarea');
      t.value = text;
      t.style.cssText = 'position:fixed;left:-10000px;top:0;opacity:0';
      panel.root.append(t);
      t.focus();
      t.select();
      const copied = document.execCommand('copy');
      t.remove();
      if (!copied) {
        notify('Copy unavailable. Select the text instead.');
        return;
      }
    }
    notify(many ? 'List copied' : 'Copied');
  }
  function exportCSV() {
    if (!panel?.data) return;
    const items = panel.data[panel.tab];
    const quote = (v) =>
      '"' +
      String(v)
        .replace(/^(\s*[=+@-])/, "'$1")
        .replaceAll('"', '""') +
      '"';
    const data = [
      ['Search', panel.tab === 'ideas' ? 'Keyword' : 'Question', 'Source'],
      ...items.map((t) => [panel.data.query, t.text, t.source]),
    ];
    const blob = new Blob(['\uFEFF' + data.map((row) => row.map(quote).join(',')).join('\r\n')], {
      type: 'text/csv;charset=utf-8',
    });
    const url = URL.createObjectURL(blob);
    const anchor = node('a', {
      href: url,
      download: 'Waiba-' + (panel.tab === 'ideas' ? 'keywords' : 'questions') + '.csv',
    });
    panel.root.append(anchor);
    anchor.click();
    anchor.remove();
    setTimeout(() => URL.revokeObjectURL(url), 12000);
  }
  function configure(p, prefs, lists) {
    p.prefs = prefs;
    p.numbers.checked = prefs.numbers !== false;
    const current = lists.some((l) => l.id === p.list.value) ? p.list.value : prefs.list;
    fill(p.list, lists.length ? lists.map((l) => [l.id, l.name]) : [['default', 'My URLs']], current);
    p.save.title =
      'Save organic result URLs to ' + (p.list.selectedOptions[0]?.textContent || 'My URLs');
    if (!p.dirty) populate(p, queryInfo());
    p.signature = '';
  }
  function populate(p, meta) {
    p.input.value = meta.query;
    const prefs = p.prefs;
    fill(p.country, R.countries, meta.country || prefs.country || 'np');
    fill(p.lang, R.languages, meta.language || prefs.language || 'en');
    fill(p.domain, R.sites, prefs.domain || 'google.com');
  }
  const params = (p) => ({ country: p.country.value, language: p.lang.value, domain: p.domain.value });
  function renderItems(p, reset = false) {
    const { ideas, questions } = p.data;
    for (const tab of ['ideas', 'questions']) {
      p[tab].setAttribute('aria-selected', String(p.tab === tab));
      p[tab].tabIndex = p.tab === tab ? 0 : -1;
      p[tab].querySelector('.count').textContent = p.data[tab].length;
    }
    p.listBox.setAttribute('aria-labelledby', p[p.tab].id);
    const values = p.data[p.tab];
    const signature = JSON.stringify([p.tab, values, params(p)]);
    if (!reset && p.signature === signature) return;
    const oldTop = p.listBox.scrollTop;
    p.signature = signature;
    const frag = document.createDocumentFragment();
    for (const t of values) {
      const row = block('item');
      const label = node(
        'a',
        {
          href: R.link(t.text, params(p)),
          target: '_blank',
          rel: 'noopener noreferrer',
          dir: 'auto',
          title: t.source + ' · Search in a new tab',
        },
        t.text,
      );
      row.append(label);
      if (t.source === 'Local idea' || t.source.endsWith('titles') || t.source === 'Current query')
        row.append(
          node(
            'span',
            {
              class: 'kind',
              title: t.source === 'Local idea' ? 'Generated on this device from your query' : t.source,
            },
            t.source === 'Local idea' ? 'Suggested' : t.source,
          ),
        );
      const copy = action('Copy ' + t.text, 'copy');
      copy.onclick = () => copyText(t.text);
      row.append(copy);
      frag.append(row);
    }
    if (!values.length)
      frag.append(
        node(
          'div',
          { class: 'empty' },
          p.tab === 'questions'
            ? 'No People also ask questions were found on this page. New questions will appear here as Google loads them.'
            : 'Waiting for a search query…',
        ),
      );
    p.listBox.replaceChildren(frag);
    p.listBox.scrollTop = reset ? 0 : oldTop;
    p.all.disabled = p.csv.disabled = !values.length;
    const allRelated = ideas.length && ideas.every((t) => t.source === 'Related search');
    const suggested = ideas.some((t) => t.source === 'Local idea');
    p.summary.textContent =
      p.tab === 'questions'
        ? 'Google questions'
        : allRelated
          ? 'Related searches'
          : suggested
            ? 'Includes local ideas'
            : 'Search results';
    p.summary.title = suggested
      ? 'Suggested phrases are generated locally. The other items come from the page.'
      : 'Extracted from this page';
  }

  function createPanel(prefs, lists) {
    const host = node('div', { [marker]: '1.1.0' }),
      root = host.attachShadow({ mode: 'closed' });
    const style = node('style', {}, css);
    const card = node('section', { id: 'card', 'aria-label': 'Waiba SEO keyword tools' });
    const top = block('top'),
      brand = block('brand'),
      tools = block('tools');
    brand.append(
      svg('brand', 25),
      node('span', {}, 'Waiba SEO'),
      node('span', { class: 'live', title: 'Keyword ideas on' }),
    );
    const save = action('Save result URLs', 'plus', 'Save URLs', 'save');
    const settings = action('Search by location and choose a list', 'filter', '', 'tools');
    const minimize = action('Minimize until the next search', 'up', '', 'minimize');
    tools.append(save, settings, minimize);
    top.append(brand, tools);
    const form = node('form', { id: 'toolsPanel', hidden: '' });
    const input = node('input', {
      class: 'full',
      type: 'search',
      required: '',
      'aria-label': 'Search by location',
      placeholder: 'Search by location',
    });
    const makeSelect = (name, id) => node('select', { 'aria-label': name, id, title: name });
    const country = makeSelect('Country', 'country'),
      lang = makeSelect('Language', 'language'),
      domain = makeSelect('Google domain', 'domain');
    const go = action('Search Google', 'search', 'Search');
    go.type = 'submit';
    const numbers = node('input', { type: 'checkbox', id: 'numbers' });
    const numbering = node('label', { class: 'full numbers' });
    numbering.append(numbers, 'Number organic results');
    const list = makeSelect('Save results to', 'lists'),
      picker = node('label', { class: 'full choose' });
    picker.append('Save URLs to', list);
    form.append(input, country, lang, domain, go, numbering, picker);
    settings.setAttribute('aria-controls', 'toolsPanel');
    settings.setAttribute('aria-expanded', 'false');
    const tabs = node('div', { class: 'tabs', role: 'tablist', 'aria-label': 'Keyword research' });
    const tabButton = (id, name) => {
      const b = node('button', { role: 'tab', id, type: 'button', 'aria-controls': 'ideasList' }, name);
      b.append(node('span', { class: 'count' }, '0'));
      tabs.append(b);
      return b;
    };
    const ideas = tabButton('ideas', 'Keyword ideas'),
      questions = tabButton('questions', 'People also ask');
    const listBox = node('div', { class: 'list', id: 'ideasList', role: 'tabpanel' });
    const footer = block('foot'),
      summary = block('meta'),
      actions = block('actions');
    const all = action('Copy all visible suggestions', 'copy', 'Copy all', 'copyList'),
      csv = action('Download this list as CSV', 'down', 'CSV', 'csv');
    actions.append(all, csv);
    footer.append(summary, actions);
    const notice = node('div', { role: 'status', id: 'feedback', hidden: '' });
    card.append(top, form, tabs, listBox, footer, notice);
    root.append(style, card);
    const p = {
      host,
      root,
      card,
      settings,
      minimize,
      form,
      save,
      country,
      lang,
      domain,
      numbers,
      input,
      list,
      ideas,
      questions,
      listBox,
      summary,
      all,
      csv,
      notice,
      tab: 'ideas',
      dirty: false,
      signature: '',
    };
    configure(p, prefs, lists);
    const activate = (tab) => {
      p.tab = tab;
      renderItems(p, true);
    };
    for (const name of ['ideas', 'questions']) {
      p[name].onclick = () => activate(name);
      p[name].onkeydown = (ev) => {
        if (!['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(ev.key)) return;
        ev.preventDefault();
        activate(
          ev.key === 'Home'
            ? 'ideas'
            : ev.key === 'End'
              ? 'questions'
              : name === 'ideas'
                ? 'questions'
                : 'ideas',
        );
        p[p.tab].focus();
      };
    }
    const fold = (flag) => {
      card.classList.toggle('folded', flag);
      minimize.setAttribute('aria-expanded', String(!flag));
      minimize.title = flag ? 'Show keyword ideas' : 'Minimize until the next search';
      minimize.setAttribute('aria-label', minimize.title);
    };
    p.fold = fold;
    p.reveal = (flag) => {
      form.hidden = !flag;
      settings.setAttribute('aria-expanded', String(flag));
    };
    settings.onclick = () => {
      fold(false);
      p.reveal(form.hidden);
    };
    minimize.onclick = () => {
      p.reveal(false);
      fold(!card.classList.contains('folded'));
    };
    form.onsubmit = (ev) => {
      ev.preventDefault();
      if (input.value.trim()) location.assign(R.link(input.value.trim(), params(p)));
    };
    form.onkeydown = (ev) => {
      if (ev.key === 'Escape') {
        p.reveal(false);
        settings.focus();
      }
    };
    form.oninput = () => {
      p.dirty = true;
    };
    [country, lang, domain].forEach((el) => (el.onchange = () => renderItems(p)));
    numbers.onchange = () => refresh();
    list.onchange = () => {
      save.title = 'Save organic result URLs to ' + list.selectedOptions[0]?.textContent;
    };
    save.onclick = async () => {
      const rows = read().rows;
      if (!rows.length) {
        notify('No organic result URLs found.');
        return;
      }
      save.disabled = true;
      try {
        const result = await chrome.runtime.sendMessage({ op: 'serpSave', id: list.value, items: rows });
        notify(
          result?.error ||
            (result?.count
              ? result.count + ' URL' + (result.count === 1 ? '' : 's') + ' saved'
              : 'URLs already saved'),
        );
      } catch {
        notify('Refresh this tab to save results.');
      } finally {
        save.disabled = false;
      }
    };
    all.onclick = () => copyText(p.data[p.tab].map((x) => x.text).join('\n'), true);
    csv.onclick = exportCSV;
    return p;
  }
  // Reserve normal page space when Google already uses its right column.
  // Otherwise the panel may stay fixed in the unused margin, clear of organic results.
  function place() {
    if (!panel || !document.body) return;
    const p = panel,
      h = p.host;
    const W = document.documentElement.clientWidth || innerWidth,
      H = innerHeight;
    const bounds = (el) => el?.getBoundingClientRect();
    const find = (sel) =>
      [...document.querySelectorAll(sel)].find((el) => visible(el) && bounds(el).width > 200);
    const center = find('#center_col') || find('#rso') || find('#search') || find('main,[role=main]');
    const r = bounds(center),
      right = find('#rhs') || find('#rhscol') || find('[data-attrid="rhs"]');
    const rhs = bounds(right);
    let mode = 'inColumn',
      parent = center || document.body,
      baseWidth = Math.min(W - 24, r?.width || W - 24);
    let rules =
      'position:relative!important;width:100%!important;max-width:min(700px,calc(100vw - 24px))!important;margin:0 auto 18px!important;clear:both!important;';
    const available = W - (r?.right || 0) - 48;
    if (
      r &&
      rhs &&
      rhs.width >= 285 &&
      rhs.left >= r.right - 8 &&
      rhs.right <= W + 4 &&
      W >= 840 &&
      H > 300
    ) {
      mode = 'rhs';
      parent = right;
      baseWidth = rhs.width;
      rules =
        'position:relative!important;box-sizing:border-box!important;width:100%!important;min-width:0!important;grid-column:1/-1!important;align-self:start!important;flex:none!important;margin:0 0 18px!important;';
    } else if (
      r &&
      available >= 322 &&
      W >= 850 &&
      H >= 410 &&
      !(rhs && rhs.left > r.left && rhs.right > r.right + 10)
    ) {
      mode = 'docked';
      parent = document.body;
      const width = Math.min(414, Math.floor(available)),
        left = Math.min(
          W - width - 18,
          Math.ceil(r.right + Math.min(68, Math.max(28, available - width))),
        );
      baseWidth = width;
      const y = Math.round(Math.min(Math.max(r.top, 83), Math.max(90, Math.min(165, H * 0.21))));
      rules = `position:fixed!important;top:${y}px!important;left:${left}px!important;width:${width}px!important;z-index:100!important;margin:0!important;`;
      p.card.style.setProperty('--height', H - y - 14 + 'px');
    }
    if (!center) {
      const searchBar = document.querySelector('#searchform,form[role=search],header');
      if (
        searchBar?.parentElement &&
        searchBar.parentElement !== document.head &&
        !searchBar.contains(h)
      ) {
        parent = searchBar.parentElement;
        if (h.parentElement !== parent || h.previousElementSibling !== searchBar) searchBar.after(h);
      }
    }
    if (h.parentNode !== parent) {
      if (mode === 'docked') parent.append(h);
      else parent.prepend(h);
    }
    if (p.rules !== rules) {
      h.style.cssText =
        'all:initial!important;display:block!important;box-sizing:border-box!important;direction:ltr!important;' +
        rules;
      p.rules = rules;
    }
    for (const name of ['inColumn', 'rhs', 'docked']) p.card.classList.toggle(name, mode === name);
    p.card.classList.toggle('compact', baseWidth < 365);
    p.card.classList.toggle('small', baseWidth < 311);
    p.card.classList.toggle('dark', isDark());
    p.mode = mode;
  }
  function numberResults(found, data) {
    const desired = new Map();
    if (panel?.numbers.checked) found.forEach(({ h }, i) => desired.set(h, String(data.rows[i].rank)));
    for (const [h, marker] of badges)
      if (!desired.has(h) || marker.parentElement !== h) {
        marker.remove();
        badges.delete(h);
      }
    for (const [h, number] of desired) {
      const old = badges.get(h);
      if (old?.dataset.waibaRank === number) continue;
      old?.remove();
      const host = node('span', { 'data-waiba-rank': number, 'aria-hidden': 'true' });
      host.style.cssText =
        'display:inline-flex!important;vertical-align:middle!important;margin-inline-end:7px!important';
      const shadow = host.attachShadow({ mode: 'closed' });
      shadow.append(
        node(
          'span',
          {
            style:
              'background:#eaf0ff;color:#234de8;border-radius:6px;font:700 13px/22px Arial;padding:0 6px;',
          },
          number,
        ),
      );
      h.prepend(host);
      badges.set(h, host);
    }
  }
  function refresh() {
    if (!panel) return;
    if (!R.isGoogle(location.href)) {
      close();
      return;
    }
    const p = panel;
    watch?.disconnect();
    try {
      const found = results(),
        data = collect(found);
      const changed =
        !p.data ||
        data.query !== p.data.query ||
        data.start !== p.data.start ||
        data.country !== p.data.country ||
        data.language !== p.data.language;
      p.data = data;
      if (changed) {
        p.dirty = false;
        p.tab = 'ideas';
        p.reveal(false);
        p.fold(false);
        p.notice.hidden = true;
        populate(p, data);
      }
      renderItems(p, changed);
      numberResults(found, data);
      place();
    } finally {
      if (panel)
        watch?.observe(document.documentElement, {
          childList: true,
          subtree: true,
          characterData: true,
          attributes: true,
          attributeFilter: ['data-q', 'data-question', 'aria-expanded', 'hidden', 'href', 'aria-hidden'],
        });
    }
  }
  function queue() {
    if (!changeTimer)
      changeTimer = setTimeout(() => {
        changeTimer = null;
        refresh();
      }, 200);
  }
  function reflow() {
    if (!resizeFrame)
      resizeFrame = requestAnimationFrame(() => {
        resizeFrame = 0;
        place();
      });
  }
  function scroll() {
    if (panel?.mode === 'docked') reflow();
  }
  const modeChange = matchMedia('(prefers-color-scheme: dark)');
  function close() {
    generation++;
    pending = null;
    watch?.disconnect();
    watch = null;
    clearTimeout(changeTimer);
    changeTimer = null;
    cancelAnimationFrame(resizeFrame);
    resizeFrame = 0;
    for (const elem of badges.values()) elem.remove();
    badges.clear();
    if (panel) {
      clearTimeout(panel.toastTimer);
      panel.host.remove();
      panel = null;
    }
    removeEventListener('resize', reflow);
    removeEventListener('scroll', scroll);
    removeEventListener('popstate', queue);
    removeEventListener('pageshow', queue);
    modeChange.removeEventListener('change', reflow);
  }
  function mount() {
    if (!R.isGoogle(location.href)) {
      close();
      return;
    }
    if (pending) return pending;
    const gen = ++generation;
    pending = (async () => {
      const { prefs = {}, lists = [] } = await getPrefs();
      if (gen !== generation) return;
      if (prefs.inline === false) {
        close();
        return;
      }
      if (!document.body) return;
      if (panel) {
        configure(panel, prefs, lists);
      } else {
        // Replace only an obsolete instance left in the document after a development reload.
        document.querySelectorAll('div[data-waiba-keywords="1.1.0"]').forEach((n) => {
          if (!n.childNodes.length) n.remove();
        });
        document.querySelectorAll('span[data-waiba-rank]').forEach((n) => {
          if (!n.childNodes.length) n.remove();
        });
        panel = createPanel(prefs, lists);
        watch = new MutationObserver(queue);
        addEventListener('resize', reflow, { passive: true });
        addEventListener('scroll', scroll, { passive: true });
        addEventListener('popstate', queue);
        addEventListener('pageshow', queue);
        modeChange.addEventListener('change', reflow);
      }
      refresh();
    })().finally(() => {
      if (gen === generation) pending = null;
    });
    return pending;
  }
  w.waibaSearch = { read, mount, close, reset: mount };
})();
