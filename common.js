export function http(s) {
  try {
    const u = new URL(s);
    return /^https?:$/.test(u.protocol) && !u.username && !u.password ? u.href : '';
  } catch {
    return '';
  }
}
export const base = (s) => String(s || '').split('#')[0];
export const clean = (x) => String(x ?? '').trim();
export const defaultList = () => ({ id: 'default', name: 'My URLs', items: [] });
export const pack = (rows) =>
  rows
    .map((r) => ({ url: http(r.url), title: clean(r.title).slice(0, 500) }))
    .filter((r) => r.url && r.url.length <= 8192);
export function addTo(collection, rows) {
  const seen = new Set(collection.items.map((i) => i.url));
  let count = 0;
  for (const item of pack(rows))
    if (!seen.has(item.url)) {
      seen.add(item.url);
      collection.items.push(item);
      count++;
    }
  return count;
}
export const defaults = {
  theme: 'light',
  inline: true,
  numbers: true,
  previews: false,
  autoImages: true,
  country: 'np',
  language: 'en',
  domain: 'google.com',
  list: 'default',
  badge: true,
};
export const profiles = {
  'Default browser': '',
  'Googlebot · Mobile':
    'Mozilla/5.0 (Linux; Android 6.0.1; Nexus 5X Build/MMB29P) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/141.0.0.0 Mobile Safari/537.36 (compatible; Googlebot/2.1; +http://www.google.com/bot.html)',
  'Googlebot · Desktop': 'Mozilla/5.0 (compatible; Googlebot/2.1; +http://www.google.com/bot.html)',
  Bingbot: 'Mozilla/5.0 (compatible; bingbot/2.0; +http://www.bing.com/bingbot.htm)',
  'Chrome · Windows':
    'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/145.0.0.0 Safari/537.36',
  'Chrome · Android':
    'Mozilla/5.0 (Linux; Android 15; Pixel 9) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/145.0.0.0 Mobile Safari/537.36',
  'Safari · iPhone':
    'Mozilla/5.0 (iPhone; CPU iPhone OS 18_4 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.4 Mobile/15E148 Safari/604.1',
  'Safari · macOS':
    'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.4 Safari/605.1.15',
  'Firefox · Linux': 'Mozilla/5.0 (X11; Linux x86_64; rv:140.0) Gecko/20100101 Firefox/140.0',
  Custom: '',
};
export const safeProbe = (value) => {
  const url = http(value);
  if (!url) return false;
  const u = new URL(url);
  const path = u.pathname + u.search;
  let decoded = path;
  try {
    decoded = decodeURIComponent(path);
  } catch {}
  return !/(?:^|[/?&=.])(?:log[-_]?out|sign[-_]?out|delete|remove|unsubscribe|add[-_]?to[-_]?cart|wp-login|checkout|reset[-_]?password|token|auth|access_token|api_key|sessionid)(?:$|[=&/?._-])/i.test(
    decoded,
  );
};
export function parseLinkHeaders(entries, source) {
  const canon = [],
    alts = [];
  for (const [name, value] of entries || []) {
    if (name.toLowerCase() !== 'link') continue;
    for (const chunk of value.split(/,(?=\s*<)/)) {
      const url = chunk.match(/<([^>]*)>/)?.[1];
      if (!url) continue;
      let href;
      try {
        href = new URL(url, source).href;
      } catch {
        continue;
      }
      const read = (key) =>
        chunk
          .match(new RegExp(';\\s*' + key + '\\s*=\\s*(?:"([^"]+)"|([^;\\s]+))', 'i'))
          ?.slice(1)
          .find(Boolean) || '';
      const rel = read('rel').toLowerCase().split(/\s+/);
      if (rel.includes('canonical')) canon.push({ href, header: true });
      const lang = read('hreflang');
      if (rel.includes('alternate') && lang) alts.push({ href, lang, header: true });
    }
  }
  return { canon, alts };
}
// Evaluate the matching user-agent groups, then the longest path match. Ties allow access.
export function robotsRules(content, page, bot = 'googlebot') {
  const groups = [],
    sitemaps = [];
  let group;
  for (const line of content.split(/\r\n?|\n/)) {
    const pair = line
      .split('#')[0]
      .trim()
      .match(/^([^:]+):\s*(.*)$/);
    if (!pair) continue;
    const key = pair[1].trim().toLowerCase(),
      value = pair[2].trim();
    if (key === 'sitemap' && http(value)) sitemaps.push(http(value));
    if (key === 'user-agent') {
      if (!group || group.rules.length) {
        group = { agents: [], rules: [] };
        groups.push(group);
      }
      group.agents.push(value.toLowerCase().split(/\s/)[0]);
    } else if (group && ['allow', 'disallow'].includes(key)) group.rules.push({ key, value });
  }
  let matched = groups.filter((g) => g.agents.includes(bot));
  if (!matched.length) matched = groups.filter((g) => g.agents.includes('*'));
  const url = new URL(page);
  const path = url.pathname + url.search;
  let rule = null,
    weight = -1;
  for (const r of matched.flatMap((g) => g.rules)) {
    if (!r.value || r.value.length > 2048) continue;
    const literal = r.value.replace(/\$$/, '');
    const parts = literal.split('*');
    const exact = r.value.endsWith('$');
    let pos = 0,
      ok = true;
    for (let i = 0; i < parts.length; i++) {
      const part = parts[i];
      let at = path.indexOf(part, pos);
      if (exact && i === parts.length - 1) {
        at = path.length - part.length;
        if (!path.endsWith(part)) ok = false;
      }
      if (at < pos || (!i && at !== 0)) {
        ok = false;
        break;
      }
      pos = at + part.length;
    }
    const size = parts.join('').length;
    if (ok && (size > weight || (size === weight && r.key === 'allow'))) {
      rule = r;
      weight = size;
    }
  }
  return {
    sitemaps: [...new Set(sitemaps)],
    allowed: rule?.key !== 'disallow',
    rule: rule ? rule.key + ': ' + rule.value : 'No matching restriction',
  };
}
export async function getText(url, limit = 4500000) {
  const resp = await fetch(url, {
    credentials: 'omit',
    cache: 'no-store',
    referrerPolicy: 'no-referrer',
    signal: AbortSignal.timeout(16000),
  });
  const reader = resp.body?.getReader(),
    decoder = new TextDecoder();
  let size = 0,
    text = '',
    partial = false;
  if (reader)
    try {
      for (;;) {
        const { done, value } = await reader.read();
        if (done) break;
        const buf = value.subarray(0, Math.max(0, limit - size));
        text += decoder.decode(buf, { stream: true });
        size += value.length;
        if (size > limit) {
          partial = true;
          break;
        }
      }
      text += decoder.decode();
    } finally {
      reader.cancel().catch(() => {});
    }
  return {
    status: resp.status,
    url: resp.url,
    ok: resp.ok,
    text,
    partial,
    headers: [...resp.headers].filter(
      ([k]) => !/cookie|secret|token|api[-_]?key|authorization/i.test(k),
    ),
  };
}
