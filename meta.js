// Shared by the extension and the page's isolated world. Never executes site code.
globalThis.waibaRead = (doc, page, visible = false) => {
  const all = (s) => Array.from(doc.querySelectorAll(s));
  const clean = (s) =>
    String(s || '')
      .replace(/\s+/g, ' ')
      .trim();
  const attr = (element, name) => element?.getAttribute(name) || '';
  const url = (v, b) => {
    try {
      return new URL(v, b).href;
    } catch {
      return v;
    }
  };
  const root = url(attr(doc.querySelector('base[href]'), 'href') || page, page);
  const tags = all('meta[name],meta[property],meta[http-equiv]').map((n) => ({
    key: clean(
      n.getAttribute('property') || n.getAttribute('name') || n.getAttribute('http-equiv'),
    ).toLowerCase(),
    value: attr(n, 'content').trim(),
    inHead: !!n.closest('head'),
  }));
  const get = (...keys) => keys.map((k) => tags.find((x) => x.key === k)?.value).find(Boolean) || '';
  const links = all('link[rel]').map((n) => ({
    rel: attr(n, 'rel').toLowerCase().split(/\s+/),
    href: attr(n, 'href') ? url(attr(n, 'href'), root) : '',
    lang: attr(n, 'hreflang'),
    inHead: !!n.closest('head'),
  }));
  const allTitles = all('title').filter((n) => !n.closest('svg'));
  const descriptions = tags.filter((x) => x.key === 'description');
  const canonical = links.filter((x) => x.rel.includes('canonical'));
  const robots = tags.filter((x) =>
    /^(robots|googlebot|googlebot-news|bingbot|yandex|baiduspider|duckduckbot|slurp|googlebot-image)$/.test(
      x.key,
    ),
  );
  const body = doc.body || doc;
  let text;
  if (visible && doc.body) text = doc.body.innerText;
  else {
    const clone = body.cloneNode(true);
    clone
      .querySelectorAll('script,style,template,noscript,svg,head,[hidden]')
      .forEach((n) => n.remove());
    clone
      .querySelectorAll('h1,h2,h3,h4,h5,h6,p,br,div,li,article,tr,td,section,a,span')
      .forEach((n) => n.after(' '));
    text = clone.textContent;
  }
  const words =
    (text || '').match(
      /[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}]|[\p{L}\p{N}][\p{L}\p{N}\p{M}'’\-]*/gu,
    ) || [];
  const structured = [];
  let remaining = 6000000;
  let published = '',
    modified = '',
    author = '';
  for (const n of all('script[type]')) {
    if (!/^application\/ld\+json\b/i.test(n.type.trim())) continue;
    const raw = n.textContent.trim();
    const types = new Set();
    let error = '';
    try {
      const q = [JSON.parse(raw)];
      for (let i = 0; i < q.length; i++) {
        const item = q[i];
        if (!item || typeof item !== 'object') continue;
        if (Object.hasOwn(item, '@type'))
          for (const t of [item['@type']].flat()) if (typeof t === 'string') types.add(t);
        if (typeof item.datePublished === 'string') published ||= item.datePublished;
        if (typeof item.dateModified === 'string') modified ||= item.dateModified;
        const a = Array.isArray(item.author) ? item.author[0] : item.author;
        if (typeof a === 'string') author ||= a;
        else if (typeof a?.name === 'string') author ||= a.name;
        for (const [key, child] of Object.entries(item))
          if (key !== '@context' && child && typeof child === 'object') q.push(child);
      }
    } catch (e) {
      error = e.message;
    }
    const limit = Math.min(remaining, 3000000);
    remaining -= Math.min(raw.length, limit);
    structured.push({
      format: 'JSON-LD',
      types: [...types],
      error,
      raw: raw.slice(0, limit),
      trimmed: raw.length > limit,
    });
  }
  for (const n of all('[itemscope][itemtype],[typeof]')) {
    const micro = n.hasAttribute('itemscope');
    const limit = Math.min(remaining, 60000);
    const markup = n.outerHTML;
    remaining -= Math.min(limit, markup.length);
    const named = n.querySelector('[itemprop~="name"],[property~="name"],[property~="schema:name"]');
    structured.push({
      format: micro ? 'Microdata' : 'RDFa',
      types: attr(n, micro ? 'itemtype' : 'typeof')
        .split(/\s+/)
        .map((t) => t.replace(/\/$/, '').split('/').pop()),
      title: (
        attr(named, 'content') ||
        clean(named?.textContent) ||
        attr(n, 'itemid') ||
        attr(n, 'about')
      ).slice(0, 280),
      raw: markup.slice(0, limit),
      trimmed: markup.length > limit,
    });
  }
  const headings = all('h1,h2,h3,h4,h5,h6').map((n, id) => ({
    id,
    level: Number(n.localName.slice(1)),
    text: clean(n.textContent) || attr(n, 'aria-label') || attr(n.querySelector('img'), 'alt'),
    hidden: visible && n.getClientRects().length === 0,
  }));
  const titles = allTitles.map((n) => ({ text: clean(n.textContent), inHead: !!n.closest('head') }));
  return {
    page,
    root,
    title: titles[0]?.text || '',
    titles,
    descriptions,
    description: get('description'),
    canonical,
    robots,
    alternates: links.filter((x) => x.lang && x.rel.includes('alternate')),
    sitemaps: links.filter((x) => x.rel.includes('sitemap')).map((x) => x.href),
    keywords: get('keywords'),
    viewport: get('viewport'),
    refresh: get('refresh'),
    lang: attr(doc.documentElement || doc.querySelector('html'), 'lang'),
    charset: attr(doc.querySelector('meta[charset]'), 'charset') || (visible ? doc.characterSet : ''),
    published:
      get('article:published_time', 'datepublished', 'date', 'publishdate', 'og:published_time') ||
      published ||
      attr(doc.querySelector('time[datetime]'), 'datetime'),
    modified:
      get('article:modified_time', 'datemodified', 'last-modified', 'og:updated_time') || modified,
    author: get('author') || author,
    social: tags.filter((t) => /^(og|twitter|fb|article|profile|product):/.test(t.key)),
    tags,
    structured,
    headings,
    words: words.length,
    linkCount: all('a[href],area[href]').length,
    imageCount: all('img').length,
  };
};
