import './regions.js';
import './meta.js';
import { indexSchemas } from './schema-engine.js';
import { createImageReader, fileSize, fileName } from './image-tools.js';
import { icons } from './icons.js';
import {
  http,
  base,
  defaults,
  defaultList,
  robotsRules,
  parseLinkHeaders,
  profiles,
  safeProbe,
  getText,
} from './common.js';
const $ = (selector) => document.querySelector(selector),
  $$ = (selector) => [...document.querySelectorAll(selector)];
const panel = document.documentElement.classList.contains('panel');
const R = globalThis.waibaRegions;
const e = (value) =>
  String(value ?? '').replace(
    /[&<>"']/g,
    (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c],
  );
const icon = (key, size = 16) =>
  `<svg aria-hidden="true" class="ico" viewBox="0 0 24 24" width="${size}" height="${size}" fill="none" stroke="currentColor" stroke-width="1.85" stroke-linecap="round" stroke-linejoin="round">${icons[key] || icons.CircleHelp}</svg>`;
const attrs = (name, val = '', tip = '') =>
  `type="button" data-do="${name}" data-val="${e(val)}" ${tip ? `title="${e(tip)}" aria-label="${e(tip)}"` : ''}`;
const btn = (name, label, key = '', style = '', value = '', tip = '') =>
  `<button ${attrs(name, value, tip)} class="btn ${style}">${key ? icon(key, 15) : ''}${e(label)}</button>`;
const ib = (op, key, tip, value = '', cls = '', size = 16) =>
  `<button ${attrs(op, value, tip)} class="ib ${cls}">${icon(key, size)}</button>`;
const copy = (text, tip = 'Copy to clipboard') =>
  text !== '' && text != null ? ib('copy', 'Copy', tip, text, 'sm', 14) : '';
const open = (url, tip = 'Open in a new tab') =>
  http(url) ? ib('open', 'ExternalLink', tip, url, 'sm', 14) : '';
const tag = (label, cls = '', name = '') =>
  `<span class="tag ${cls}">${name ? icon(name, 13) : ''}${e(label)}</span>`;
const stat = (name, label, color, value, target) =>
  `<button ${attrs('nav', target)} class="metric ${color}"><span class="metricIcon">${icon(name, 18)}</span><span class="metricLabel">${label}</span><strong>${n(value)}</strong>${icon('ArrowUpRight', 14)}</button>`;
const section = (title, body, actions = '', cls = '') =>
  `<section class="card ${cls}">${title ? `<div class="cardTitle"><h2>${title}</h2><div class="tools">${actions}</div></div>` : ''}${body}</section>`;
const kv = (label, val, actions = '', cls = '') =>
  `<div class="kv ${cls}"><span>${e(label)}</span><div>${val || '<span class="muted">Not set</span>'}</div><div class="tools">${actions}</div></div>`;
const row = (label, val, link = false) =>
  kv(label, e(val), val ? (link ? open(val) : '') + copy(val) : '');
const hint = (s, key = 'Info', cls = '') =>
  `<div class="hint ${cls}">${icon(key, 15)}<span>${e(s)}</span></div>`;
const empty = (symbol, title, body = '', footer = '') =>
  `<div class="empty"><span class="emptyIcon">${icon(symbol, 23)}</span><h2>${e(title)}</h2><p>${e(body)}</p>${footer}</div>`;
const head = (title, tools = '', back = '') =>
  `<div class="pageTitle"><h1>${back ? ib('nav', 'ArrowLeft', 'Back', back) : ''}${e(title)}</h1><div class="tools">${tools}</div></div>`;
const options = (values, selected) =>
  values
    .map((v) => {
      const [k, l] = Array.isArray(v) ? v : [v, v];
      return `<option value="${e(k)}" ${String(k) === String(selected) ? 'selected' : ''}>${e(l)}</option>`;
    })
    .join('');
const select = (id, values, selected, label, cls = '') =>
  `<select id="${id}" class="${cls}" title="${e(label)}" aria-label="${e(label)}">${options(values, selected)}</select>`;
const field = (label, html) => `<label class="field"><span>${e(label)}</span>${html}</label>`;
const switcher = (id, title, desc, checked) =>
  `<label class="switchRow"><span><b>${e(title)}</b><small>${e(desc)}</small></span><input id="${id}" type="checkbox" role="switch" ${checked ? 'checked' : ''}></label>`;
const segment = (name, opts, active) =>
  `<div class="segments">${opts.map(([k, v, i]) => `<button ${attrs(name, k, v)} aria-pressed="${active === k}">${i ? icon(i, 15) : e(v)}</button>`).join('')}</div>`;
const n = (value) => Number(value || 0).toLocaleString('en-US');
const count = (s) => Array.from(s || '').length;
const trimURL = (v) => String(v || '').replace(/^https?:\/\/(www\.)?/, '');
const ms = (v) => (v > 0 ? (v >= 1000 ? (v / 1000).toFixed(2) + ' s' : Math.round(v) + ' ms') : '—');
const bytes = (v) => (v >= 1048576 ? (v / 1048576).toFixed(2) + ' MB' : n(Math.round(v / 1024)) + ' KB');
const statusStyle = (s) =>
  s >= 500 || s === 404 || s === 410 ? 'red' : s >= 300 ? 'orange' : s >= 200 ? 'green' : '';
const notes = {
  200: 'OK',
  204: 'No content',
  301: 'Permanent',
  302: 'Found',
  304: 'Cached',
  307: 'Temporary',
  308: 'Permanent',
  400: 'Bad request',
  401: 'Unauthorized',
  403: 'Forbidden',
  404: 'Not found',
  410: 'Gone',
  429: 'Rate limited',
  500: 'Server error',
  502: 'Bad gateway',
  503: 'Unavailable',
};
const statusTag = (s) =>
  s ? tag((s + ' ' + (notes[s] || '')).trim(), statusStyle(s) + ' dotted') : tag('HTTP unknown');
const normal = (str) => String(str || '').toLowerCase();
const msg = async (op, data = {}) => {
  const res = await chrome.runtime.sendMessage({ op, tab: tab?.id, ...data });
  if (!res || res.error) throw Error(res?.error || 'Reopen the toolbar and try again.');
  return res;
};
const run = async (func, args = []) => {
  const r = await chrome.scripting.executeScript({ target: { tabId: tab.id }, func, args });
  return r[0]?.result;
};
const prefsSave = async (patch) => {
  Object.assign(prefs, patch);
  await chrome.storage.local.set({ prefs });
};
let prefs = { ...defaults },
  lists = [defaultList()],
  tab,
  data,
  chain = [],
  agent = null,
  checks = {},
  lastError = '',
  working = true;
let page = 'overview',
  source,
  robots,
  maps = [],
  jobPoll,
  version = 0,
  toastTimer;
let device = 'desktop',
  networkMode = 'actual',
  edit = null,
  showAlt = false,
  activeBot = 'googlebot',
  socialType = 'og',
  serpView = 'ideas',
  searchParams = {},
  uaDraft;
const filters = {};
const filterState = () =>
  (filters[page] ??= { text: '', kind: 'all', rel: 'all', state: 'all', limit: 75, unique: false });
const currentList = () => lists.find((l) => l.id === prefs.list) || lists[0];
const saved = () => !!currentList()?.items.some((x) => x.url === tab?.url);
const toast = (str) => {
  const t = $('#toast');
  t.textContent = str;
  t.classList.add('on');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => t.classList.remove('on'), 2750);
};
const NAV = [
  ['overview', 'Overview', 'LayoutDashboard'],
  ['headings', 'Headings', 'ListTree'],
  ['links', 'Links', 'Link2'],
  ['images', 'Images', 'Images'],
  ['index', 'Indexability', 'ScanSearch'],
  ['social', 'Social tags', 'Share2'],
  ['schema', 'Schema', 'Braces'],
  ['http', 'HTTP & redirects', 'Route'],
  ['performance', 'Performance', 'Gauge'],
  ['serp', 'SERP tools', 'Search'],
  ['saved', 'Saved URLs', 'Bookmark'],
  ['ua', 'User agent', 'MonitorSmartphone'],
];
function sidebar() {
  const selected = { checks: 'overview', content: 'overview', compare: 'overview' }[page] || page;
  const link = ([key, title, image]) =>
    `<button ${attrs('nav', key)} class="nav ${key === selected ? 'active' : ''}" ${key === selected ? 'aria-current="page"' : ''}>${icon(image, 17)}${title}${key === 'saved' && currentList().items.length ? `<small>${n(currentList().items.length)}</small>` : ''}</button>`;
  $('#sidebar').innerHTML =
    `<div class="brand"><img src="assets/mark.svg" alt=""><b>Waiba <span>SEO</span></b>${panel ? ib('drawer', 'X', 'Close menu') : ''}</div>
 <nav><div class="navGroup">Page audit</div>${NAV.slice(0, 9).map(link).join('')}
 <div class="navGroup divider">Research tools</div>${NAV.slice(9).map(link).join('')}</nav>
 <div class="navFoot">${link(['settings', 'Settings', 'Settings2'])}${ib('theme', prefs.theme === 'dark' ? 'Sun' : 'Moon', 'Switch color theme')}</div>`;
}
function bar() {
  let url;
  try {
    url = new URL(tab.url);
  } catch {}
  const valid = http(tab?.url);
  const domain = valid ? url.hostname.replace(/^www\./, '') : 'Waiba SEO';
  const path = valid ? url.pathname + url.search + url.hash : '';
  $('#bar').innerHTML =
    `<div class="location">${panel ? ib('drawer', 'Menu', 'Open navigation', '', '', 20) : `<span class="webIcon">${icon(valid ? 'Globe' : 'AppWindow', 17)}</span>`}
 <div class="address" title="${e(tab?.url || '')}"><b>${e(domain)}</b><span>${e(path)}</span></div>${valid ? copy(tab.url, 'Copy page URL') : ''}</div>
 <div class="headerActions">${agent ? `<button ${attrs('nav', 'ua', 'User agent override active')} class="agent">UA</button>` : ''}
 ${valid ? ib('bookmark', saved() ? 'BookmarkCheck' : 'Bookmark', saved() ? 'Remove from ' + currentList().name : 'Save to ' + currentList().name, '', saved() ? 'blue' : '', 17) : ''}
 ${ib('refresh', 'RefreshCw', 'Refresh audit', '', working ? 'spin' : '', 16)}${panel ? '' : ib('panel', 'PanelRightOpen', 'Keep open in side panel', '', '', 17)}
 <button ${attrs('export', '', 'Export options')} class="btn primary export">${icon('Download', 15)}<span>Export</span>${icon('ChevronDown', 13)}</button></div>`;
}
function nav(to) {
  if (to !== page) {
    edit = null;
    page = to;
    closeMenu();
    $('#app').classList.remove('drawer');
    render(true);
  } else $('#app').classList.remove('drawer');
}
const results = () => checks.results || {};
const codeFor = (x) => (['internal', 'external'].includes(x.kind) ? results()[base(x.url)] || {} : {});
const hasFlag = (s, flag) => new RegExp('(?:^|[,;\\s:])' + flag + '(?:$|[,;\\s])', 'i').test(s);
function analysis() {
  const last = chain.at(-1),
    headers = last?.headers?.length ? last.headers : source?.headers || [];
  const links = parseLinkHeaders(headers, data.page);
  const dirs = data.robots.filter((t) => ['robots', 'googlebot'].includes(t.key)).map((t) => t.value);
  const xrobots = headers.filter(([k]) => normal(k) === 'x-robots-tag').map(([, v]) => v);
  for (const x of xrobots) {
    let applies = true;
    for (const part of x.split(',')) {
      const key = part.match(/^\s*([\w*-]+):/i)?.[1];
      if (
        key &&
        !['unavailable_after', 'max-snippet', 'max-video-preview', 'max-image-preview'].includes(
          normal(key),
        )
      )
        applies = ['googlebot', '*'].includes(normal(key));
      if (applies) dirs.push(part);
    }
  }
  const none = dirs.some((v) => hasFlag(v, 'none'));
  const noindex = none || dirs.some((v) => hasFlag(v, 'noindex')),
    nofollow = none || dirs.some((v) => hasFlag(v, 'nofollow'));
  const status = last?.code || data.http || 0;
  const eligible = noindex
    ? 'Noindex'
    : status >= 400
      ? 'HTTP error'
      : status && status !== 200 && status !== 304
        ? 'Check status'
        : !headers.length
          ? 'Check headers'
          : 'Indexable';
  const canon = [...data.canonical, ...links.canon],
    alts = [...data.alternates, ...links.alts];
  const canonical = canon[0]?.href || '',
    self = canonical && base(canonical) === base(data.page);
  const h1 = data.headings.filter((h) => h.level === 1);
  const checks = [];
  function add(label, ok, value, tip, to, warning = 'warn') {
    checks.push({ label, level: ok ? 'ok' : warning, value, tip, to });
  }
  add(
    'Page title',
    !!data.title && data.titles.length === 1 && data.titles[0].inHead && count(data.title) <= 60,
    data.title ? n(count(data.title)) + ' characters' : 'Missing',
    !data.title
      ? 'Write a descriptive, unique title.'
      : data.titles.length > 1
        ? 'Keep one title in the head.'
        : !data.titles[0].inHead
          ? 'Move the title to the head.'
          : 'Check the preview for truncation. 60 characters is a guide.',
    'content',
    !data.title ? 'bad' : 'warn',
  );
  add(
    'Meta description',
    !!data.description &&
      data.descriptions.length === 1 &&
      data.descriptions[0].inHead &&
      count(data.description) <= 160,
    data.description ? n(count(data.description)) + ' characters' : 'Missing',
    !data.description
      ? 'Summarize the page for searchers.'
      : data.descriptions.length > 1
        ? 'Keep a single description.'
        : !data.descriptions[0].inHead
          ? 'Move the description to the head.'
          : 'Check for truncation. 160 characters is a guide.',
    'content',
  );
  add(
    'Canonical URL',
    !!self && canon.every((x) => x.href === canonical && x.inHead !== false),
    canonical || 'Missing',
    !canonical
      ? 'Consider a canonical URL.'
      : !self
        ? 'Confirm that the other URL is preferred.'
        : 'Check the head placement and conflicting canonical values.',
    'index',
  );
  add(
    'Robots directives',
    !noindex && !nofollow,
    (noindex ? 'noindex' : 'index') +
      ', ' +
      (nofollow ? 'nofollow' : 'follow') +
      (dirs.length ? '' : ' (default)'),
    noindex
      ? 'Check whether Google should exclude this page.'
      : 'Verify that the page-wide nofollow rule is intentional.',
    'index',
    noindex ? 'bad' : 'warn',
  );
  add(
    'H1 heading',
    h1.length === 1 && !!h1[0].text,
    !h1.length ? 'Missing' : h1.length === 1 ? h1[0].text || 'Empty' : h1.length + ' H1 headings',
    'Use a clear main heading. Review multiple or empty H1s.',
    'headings',
  );
  const gaps = data.headings.filter(reviewH);
  add(
    'Heading order',
    !gaps.length,
    gaps.length ? gaps.length + ' to review' : 'No skipped levels',
    'Check empty headings and jumps between levels.',
    'headings',
  );
  const missing = data.images.filter((i) => i.alt === null);
  add(
    'Image alt text',
    !missing.length,
    missing.length ? missing.length + ' missing attributes' : 'No missing attributes',
    'Add alt text to informative images and alt="" to decorative images.',
    'images',
  );
  add(
    'Language',
    !!data.lang,
    data.lang || 'Missing',
    'Set the lang attribute on the HTML element.',
    'content',
  );
  add(
    'Mobile viewport',
    !!data.viewport,
    data.viewport || 'Missing',
    'Check the viewport meta tag for mobile layouts.',
    'content',
  );
  const invalid = data.structured.filter((i) => i.error);
  if (data.structured.length)
    add(
      'Structured data',
      !invalid.length,
      invalid.length ? invalid.length + ' syntax errors' : 'No JSON syntax errors',
      'Correct JSON-LD syntax before testing eligibility.',
      'schema',
      'bad',
    );
  if (status)
    add(
      'HTTP response',
      status === 200 || status === 304,
      String(status) + ' ' + (notes[status] || ''),
      'Check the response for this URL.',
      'http',
      status >= 400 ? 'bad' : 'warn',
    );
  const badLinks = Object.values(results()).filter(
    (x) => x.code === 404 || x.code === 410 || x.code >= 500,
  );
  if (Object.keys(results()).length)
    add(
      'Link responses',
      !badLinks.length,
      badLinks.length + ' HTTP errors',
      'Check the destination before updating the link.',
      'links',
      'bad',
    );
  return {
    noindex,
    nofollow,
    eligible,
    status,
    headers,
    dirs,
    xrobots,
    canon,
    alts,
    canonical,
    self,
    checks,
    issues: checks.filter((c) => c.level !== 'ok'),
  };
}
function checkRow(c, detail = false) {
  return `<button ${attrs('finding', c.label)} class="checkRow ${detail ? 'detail' : ''}"><span class="${c.level}">${icon(c.level === 'ok' ? 'CircleCheck' : c.level === 'bad' ? 'CircleX' : 'TriangleAlert', 16)}</span><b>${e(c.label)}</b><span class="checkValue" title="${e(c.value)}">${e(c.value)}</span>${icon('ChevronRight', 14)}${detail && c.level !== 'ok' ? `<small>${e(c.tip)}</small>` : ''}</button>`;
}
function lengthBar(label, value, limit) {
  const k = count(value);
  return `<div class="length"><span>${label}</span><div class="meter"><i style="width:${Math.min(100, (k / limit) * 100)}%" class="${k > limit ? 'over' : ''}"></i></div><b class="${k > limit ? 'warn' : ''}">${k} <em>/ ${limit}</em></b></div>`;
}
function snippet() {
  const { title, description } = edit || data,
    u = new URL(data.page);
  const path = u.pathname
    .split('/')
    .filter(Boolean)
    .map((t) => {
      try {
        return decodeURIComponent(t);
      } catch {
        return t;
      }
    })
    .join(' › ');
  const site =
    data.social.find((x) => x.key === 'og:site_name')?.value || u.hostname.replace(/^www\./, '');
  return `<div class="searchPreview ${device}">
 <div class="serpUrl">${icon('Globe', 14)}<span>${e(site)}${path ? ' › ' + e(path) : ''}</span></div>
 <div class="serpTitle ${!title ? 'muted' : ''}" title="${e(title)}">${e(title || 'No page title found')}</div>
 <div class="serpText" title="${e(description)}">${e(description || 'No meta description found. Google may use text from this page.')}</div></div>
 <div class="lengths" title="Suggested lengths in characters. Actual snippets vary.">${lengthBar('Title', title, 60)}${lengthBar('Description', description, 160)}</div>`;
}
function overview() {
  const a = analysis(),
    ok = a.eligible === 'Indexable',
    err = a.noindex || a.status >= 400;
  const actions =
    ib('nav', 'CodeXml', 'Compare raw and rendered HTML', 'compare', '', 17) +
    segment(
      'device',
      [
        ['desktop', 'Desktop preview', 'Monitor'],
        ['mobile', 'Mobile preview', 'Smartphone'],
      ],
      device,
    ) +
    ib('edit', edit ? 'X' : 'Pencil', edit ? 'Close editor' : 'Try a title and description', '', '', 15);
  const editFields = edit
    ? `<div class="fields">${field('Page title', '<input id="editTitle" value="' + e(edit.title) + '">')}${field('Meta description', '<textarea id="editDesc" rows="3">' + e(edit.description) + '</textarea>')}<div class="tools">${btn('copyDraft', 'Copy draft', 'Copy', 'soft')}${btn('edit', 'Discard', 'X', 'bare')}</div><small>Preview only. Your page stays unchanged.</small></div>`
    : '';
  return (
    head(
      'Overview',
      statusTag(a.status) +
        `<button ${attrs('nav', 'index', 'Review indexing signals')} class="plain">${tag(a.eligible, ok ? 'green' : err ? 'red' : 'neutral', ok ? 'CircleCheck' : err ? 'CircleX' : 'Info')}</button>`,
    ) +
    `<div class="metrics">${stat('FileText', 'Words', 'azure', data.words, 'content')}${stat('Heading', 'Headings', 'purple', data.headings.length, 'headings')}${stat('Link2', 'Links', 'mint', data.links.length, 'links')}${stat('Image', 'Images', 'amber', data.images.length, 'images')}</div>` +
    section(
      '<button ' +
        attrs('nav', 'content', 'See title, description and content details') +
        ' class="sectionBtn">Search preview ' +
        icon('ChevronRight', 14) +
        '</button>',
      editFields + '<div id="snippet">' + snippet() + '</div>',
      actions,
      'preview',
    ) +
    section(
      'Page checks',
      a.checks
        .filter((x) =>
          ['Canonical URL', 'Robots directives', 'H1 heading', 'Image alt text'].includes(x.label),
        )
        .map((c) => checkRow(c))
        .join(''),
      `<button ${attrs('nav', 'checks')} class="textBtn ${a.issues.length ? 'warn' : ''}">${a.issues.length ? a.issues.length + ' to review' : 'All checks'}${icon('ChevronRight', 14)}</button>`,
      'checkCard',
    ) +
    `<div class="endActions">${btn('nav', 'Content details', 'FileText', 'bare', 'content')}${btn('nav', 'Compare HTML', 'CodeXml', 'bare', 'compare')}${btn('nav', 'All checks', 'ListChecks', 'bare', 'checks')}</div>`
  );
}
function allChecks() {
  const { issues, checks } = analysis();
  const passed = checks.filter((x) => x.level === 'ok');
  return (
    head('Page checks', tag(checks.length + ' checks'), 'overview') +
    section(
      'Review first',
      issues.length
        ? issues.map((c) => checkRow(c, true)).join('')
        : hint('No issues found in the current checks.', 'CircleCheck'),
      tag(issues.length, issues.length ? 'orange' : 'green'),
    ) +
    section('Passed', passed.map((c) => checkRow(c, true)).join(''), tag(passed.length, 'green')) +
    hint(
      'These are review prompts. Character limits and heading counts are guidelines. Run a link check to include link responses.',
    )
  );
}
function content() {
  return (
    head('Content', btn('nav', 'Compare HTML', 'CodeXml', 'soft', 'compare'), 'overview') +
    section(
      'Search metadata',
      row('Title', data.title) +
        row('Description', data.description) +
        row('Meta keywords', data.keywords) +
        row('Word count', n(data.words)) +
        row('Reading time', Math.ceil(data.words / 220) + ' min'),
    ) +
    section(
      'Page information',
      row('URL', data.page, true) +
        row('Language', data.lang) +
        row('Character set', data.charset) +
        row('Viewport', data.viewport) +
        row('Author', data.author) +
        row('Published', data.published) +
        row('Modified', data.modified),
    ) +
    section(
      'Meta tags',
      data.tags.map((t) => row(t.key, t.value)).join('') || hint('No named meta tags found.'),
      tag(data.tags.length),
    )
  );
}
// Filterable reports
const fKinds = {
  links: [
    ['all', 'All links'],
    ['internal', 'Internal'],
    ['external', 'External'],
    ['anchor', 'On this page'],
    ['image', 'Image links'],
    ['mailto', 'Email'],
    ['tel', 'Phone'],
    ['other', 'Other URLs'],
  ],
  images: [
    ['all', 'All images'],
    ['missing', 'Missing alt'],
    ['empty', 'Empty alt'],
    ['has', 'With alt text'],
    ['fail', 'Failed'],
    ['lazy', 'Lazy loaded'],
  ],
  headings: [
    ['all', 'All levels'],
    ...[1, 2, 3, 4, 5, 6].map((i) => ['h' + i, 'H' + i]),
    ['issues', 'Needs review'],
  ],
};
const reviewH = (h) =>
  !h.text || (h.id === 0 && h.level > 1) || (h.id > 0 && h.level > data.headings[h.id - 1].level + 1);
function linkState(x) {
  const r = codeFor(x);
  if (x.targetExists === false) return 'broken';
  if (!r.code) return r.error ? 'unknown' : 'unchecked';
  return r.code === 404 || r.code === 410 || r.code >= 500
    ? 'broken'
    : r.code >= 400
      ? 'other'
      : r.redirect || r.code >= 300
        ? 'redirect'
        : 'ok';
}
function filtered() {
  const f = filterState(),
    text = normal(f.text),
    seen = new Set();
  const list = (page === 'saved' ? currentList().items : data?.[page]) || [];
  return list.filter((x) => {
    const { kind: k, rel: r, state: s } = f;
    if (text && !normal([x.text, x.url, x.alt, x.title, x.rel].join(' ')).includes(text)) return false;
    if (page === 'headings') return k === 'all' || k === 'h' + x.level || (k === 'issues' && reviewH(x));
    if (page === 'images')
      return (
        k === 'all' ||
        (k === 'missing' && x.alt === null) ||
        (k === 'empty' && x.alt !== null && !x.alt.trim()) ||
        (k === 'has' && x.alt?.trim()) ||
        (k === 'fail' && ['failed', 'no source'].includes(x.state)) ||
        (k === 'lazy' && (x.loading === 'lazy' || x.source === 'Lazy source'))
      );
    if (page !== 'links') return true;
    if (
      k !== 'all' &&
      x.kind !== k &&
      !(k === 'image' && x.image) &&
      !(k === 'other' && !['internal', 'external', 'anchor', 'mailto', 'tel'].includes(x.kind))
    )
      return false;
    if (
      (r === 'follow' && hasFlag(x.rel, 'nofollow')) ||
      (!['all', 'follow'].includes(r) && !hasFlag(x.rel, r))
    )
      return false;
    if (s !== 'all' && s !== linkState(x) && !(s === 'redirect' && codeFor(x).redirect)) return false;
    if (f.unique && seen.has(x.url)) return false;
    seen.add(x.url);
    return true;
  });
}
const searchBox = (label) =>
  `<label class="searchBox">${icon('Search', 15)}<input type="search" id="filter" value="${e(filterState().text)}" placeholder="${label}" aria-label="${label}"></label>`;
function collection() {
  const f = filterState(),
    L = page === 'links',
    H = page === 'headings',
    all = data[page],
    marked = data.highlight === page;
  const title = H ? 'Headings' : L ? 'Links' : 'Images';
  let summary = '';
  if (H)
    summary = `<div class="levels">${[1, 2, 3, 4, 5, 6].map((k) => `<button ${attrs('level', 'h' + k)} class="level ${f.kind === 'h' + k ? 'chosen' : ''}"><span>H${k}</span><strong>${n(all.filter((h) => h.level === k).length)}</strong></button>`).join('')}</div>`;
  if (L)
    summary = `<div class="chips">${[
      ['all', 'All'],
      ['internal', 'Internal'],
      ['external', 'External'],
      ['nofollow', 'Nofollow'],
    ]
      .map(
        ([v, label]) =>
          `<button ${attrs('linkKind', v)} class="chip ${(v === 'nofollow' ? f.rel === v : f.kind === v && f.rel === 'all') ? 'chosen' : ''}">${label} <b>${n(all.filter((x) => v === 'all' || x.kind === v || (v === 'nofollow' && hasFlag(x.rel, 'nofollow'))).length)}</b></button>`,
      )
      .join('')}</div>`;
  const tools =
    btn(
      marked ? 'clearMark' : 'highlight',
      marked ? 'Clear' : 'Highlight',
      'Highlighter',
      marked ? 'activeBtn' : 'white',
    ) +
    (L
      ? btn(
          checks.active ? 'stopCheck' : 'check',
          checks.active ? 'Stop' : 'Check status',
          checks.active ? 'Square' : 'Play',
          'primary',
        )
      : btn('copyList', 'Copy all', 'Copy', 'white'));
  return (
    head(title, tools) +
    summary +
    `<div class="filters">${searchBox(H ? 'Find a heading' : L ? 'Find text or URL' : 'Find alt text or URL')}${select('kind', fKinds[page], f.kind, 'Filter by type')}
 ${
   L
     ? select(
         'rel',
         [
           ['all', 'All attributes'],
           ['follow', 'Follow'],
           ['nofollow', 'Nofollow'],
           ['sponsored', 'Sponsored'],
           ['ugc', 'UGC'],
           ['noopener', 'Noopener'],
           ['noreferrer', 'Noreferrer'],
         ],
         f.rel,
         'Link attribute',
       ) +
       select(
         'state',
         [
           ['all', 'All statuses'],
           ['ok', 'Successful'],
           ['broken', 'Errors / broken'],
           ['redirect', 'Redirected'],
           ['other', 'Other 4xx'],
           ['unknown', 'Unreachable'],
           ['unchecked', 'Unchecked'],
         ],
         f.state,
         'Link status',
       )
     : ''
 }</div>` +
    (L ? '<div id="progress">' + checkProgress() + '</div>' : '') +
    '<div id="listing">' +
    listing() +
    '</div>' +
    (L
      ? hint(
          'Public checks exclude login cookies and skip likely account actions. Sites may block automated checks.',
        )
      : '')
  );
}
function checkProgress() {
  if (!checks.total) return '';
  return `<div class="progress"><div class="meter"><i style="width:${(100 * checks.done) / checks.total}%"></i></div><span>${checks.active ? 'Checking' : checks.done === checks.total ? 'Checked' : 'Stopped at'} ${checks.done} / ${checks.total} URLs</span></div>`;
}
function listing() {
  const rows = filtered(),
    f = filterState(),
    partial = rows.slice(0, f.limit);
  const label = page === 'saved' ? 'saved URLs' : page;
  const line = `<div class="resultLine"><span>${n(rows.length)} ${label}</span>${page === 'links' ? `<label><input type="checkbox" id="unique" ${f.unique ? 'checked' : ''}> Unique URLs</label>` : ''}<div class="tools">${btn('resetFilters', 'Reset', 'ListRestart', 'bare compact')}${btn('exportRows', 'CSV', 'Download', 'bare compact')}</div></div>`;
  let html = '';
  if (page === 'headings')
    html = partial
      .map(
        (x) =>
          `<div class="item headItem"><button ${attrs('locate', x.id, 'Find heading on page')} class="itemLink" style="--indent:${(x.level - 1) * 10}px">${tag('H' + x.level, 'h' + x.level)}<span>${e(x.text || 'Empty heading')}</span>${reviewH(x) ? '<span class="warn">' + icon('TriangleAlert', 14) + '</span>' : ''}${x.hidden ? icon('EyeOff', 14) : ''}</button><div class="tools">${copy(x.text)}${ib('locate', 'Crosshair', 'Locate heading', x.id, 'sm')}</div></div>`,
      )
      .join('');
  if (page === 'links')
    html = partial
      .map((x) => {
        const r = codeFor(x);
        const flag =
          x.targetExists === false
            ? tag('Missing anchor', 'red')
            : r.code
              ? tag(
                  (r.redirect ? (r.hops?.[0]?.code || 'Redirect') + ' → ' : '') + r.code,
                  statusStyle(r.code),
                )
              : r.error
                ? tag(r.error, 'orange')
                : '';
        const rel = x.rel
          .split(/\s+/)
          .filter(Boolean)
          .map((t) => tag(t, t === 'nofollow' ? 'orange' : ''))
          .join('');
        return `<div class="item"><div class="itemText"><button ${attrs('locate', x.id, 'Find link on page')} class="textLink">${e(x.text || x.title || 'No anchor text')}</button><div class="url">${e(x.url)}</div>
    <div class="tags">${tag(x.kind, x.kind === 'internal' ? 'blue' : x.kind === 'external' ? 'violet' : '')}${rel}${flag}${x.image ? tag('image') : ''}${x.hidden ? tag('hidden') : ''}</div>${r.redirect ? `<details><summary>Redirect path</summary>${(r.hops || []).map((h) => `<div class="url">${h.code} · ${e(h.url)}</div>`).join('')}<div class="url">${r.code} · ${e(r.final)}</div></details>` : ''}</div>
    <div class="tools">${ib('locate', 'Crosshair', 'Locate link', x.id, 'sm')}${copy(x.url)}${open(x.url)}</div></div>`;
      })
      .join('');
  if (page === 'saved')
    html = partial
      .map(
        (x) =>
          `<div class="item"><div class="itemText"><button ${attrs('open', x.url)} class="textLink">${e(x.title || trimURL(x.url))}</button><div class="url">${e(x.url)}</div></div><div class="tools">${copy(x.url)}${open(x.url)}${ib('remove', 'Trash2', 'Remove from list', x.url, 'sm')}</div></div>`,
      )
      .join('');
  return (
    line +
    section(
      '',
      html ||
        empty(
          'Search',
          'Nothing to show',
          page === 'saved' && !currentList().items.length
            ? 'Save a page or add open tabs to this list.'
            : 'Try another filter or refresh the page audit.',
        ),
    ) +
    (rows.length > f.limit
      ? btn('more', 'Show more (' + (rows.length - f.limit) + ')', 'ChevronDown', 'white full')
      : '')
  );
}
async function highlight(all, id) {
  const ids = all ? (page === 'images' ? activeImages() : filtered()).map((i) => i.id) : [Number(id)];
  if (!ids.length) return toast('No matching elements.');
  const group = page;
  const r = await run((...a) => globalThis.waibaHighlight?.(...a), [group, ids, all, data.page]);
  if (!r || r.error) throw Error(r?.error || 'Refresh the audit.');
  data.highlight = all ? group : '';
  if (all) {
    toast(r.count + ' visible ' + group + ' highlighted');
    render();
  } else if (!r.count) toast('This element is hidden on the page.');
  else if (!panel) window.close();
}
async function poll() {
  clearTimeout(jobPoll);
  const current = version,
    state = await msg('status');
  if (current !== version || state.page !== data?.page) return;
  checks = state;
  if (['overview', 'checks'].includes(page) && !checks.active) render();
  if (page === 'links') {
    if (!checks.active) render();
    else {
      $('#progress').innerHTML = checkProgress();
      $('#listing').innerHTML = listing();
    }
  }
  if (state.active) jobPoll = setTimeout(() => poll().catch(report), 700);
}
async function startChecks() {
  const urls = filtered()
    .filter((x) => ['internal', 'external'].includes(x.kind) && safeProbe(x.url))
    .map((x) => x.url);
  if (!urls.length) return toast('No eligible HTTP links in this view.');
  checks = await msg('start', { page: data.page, urls });
  render();
  jobPoll = setTimeout(() => poll().catch(report), 400);
}
function compare() {
  const top = head(
    'Raw vs. rendered',
    btn(
      'raw',
      source?.busy ? 'Fetching…' : source ? 'Fetch again' : 'Fetch HTML',
      'RefreshCw',
      'primary',
    ),
    'overview',
  );
  if (!source)
    return (
      top +
      section(
        '',
        empty(
          'CodeXml',
          'Compare HTML',
          'Fetch the public HTML and compare it with the page in your browser. Requests exclude cookies, so personalized pages can differ.',
          btn('raw', 'Compare now', 'ArrowRightLeft', 'soft'),
        ),
      )
    );
  if (source.error || source.busy) return top + hint(source.error || 'Fetching the public page…');
  const raw = source.data,
    live = data;
  const pairs = [
    ['Title', (x) => x.title],
    ['Description', (x) => x.description],
    ['Canonical', (x) => x.canonical.map((t) => t.href).join(', ')],
    ['Robots', (x) => x.robots.map((t) => t.key + ' · ' + t.value).join(' / ')],
    [
      'H1',
      (x) =>
        x.headings
          .filter((h) => h.level === 1)
          .map((h) => h.text)
          .join(' / '),
    ],
    ['Headings', (x) => x.headings.length],
    ['Links', (x) => x.linkCount],
    ['Images', (x) => x.imageCount],
    ['Schema blocks', (x) => x.structured.length],
    ['Words (approx.)', (x) => x.words],
  ];
  return (
    top +
    hint(
      'A new public request returned HTTP ' +
        source.status +
        '. Differences can come from JavaScript, cookies, device or server behavior.',
    ) +
    section(
      '',
      `<div class="diff diffHead"><b>Field</b><b>Raw HTML</b><b>Rendered</b></div>` +
        pairs
          .map(
            ([k, fn]) =>
              `<div class="diff ${fn(raw) !== fn(live) ? 'changed' : ''}"><b>${e(k)}</b><span>${e(fn(raw) ?? '') || '—'}</span><span>${e(fn(live) ?? '') || '—'}</span></div>`,
          )
          .join(''),
    ) +
    section(
      'View HTML',
      `<details><summary>Raw HTML</summary><pre>${e(source.text.slice(0, 250000))}</pre></details><details><summary>Rendered HTML</summary><pre>${e(source.live.slice(0, 250000))}</pre></details>`,
      btn('saveRaw', 'Save raw', 'Download', 'bare compact') +
        btn('saveLive', 'Save rendered', 'Download', 'bare compact'),
    ) +
    hint(
      'Preview shows the first 250,000 characters. Saved text files may include private page content.',
    )
  );
}
async function fetchRaw() {
  if (source?.busy) return;
  const id = version,
    url = data.page;
  source = { busy: true };
  render();
  try {
    const [resp, live] = await Promise.all([
      getText(url),
      run(() => document.documentElement.outerHTML),
    ]);
    if (id !== version) return;
    if (resp.partial) throw Error('The HTML exceeds the 4.5 MB comparison limit.');
    if (!resp.ok) throw Error('Public request returned HTTP ' + resp.status + '.');
    const doc = new DOMParser().parseFromString(resp.text, 'text/html');
    source = { ...resp, live, data: waibaRead(doc, resp.url, false) };
    if (networkMode === 'request') networkMode = 'public';
  } catch (err) {
    if (id === version) source = { error: err.message };
  }
  if (id === version) render();
}
function indexability() {
  const a = analysis(),
    blocked = a.noindex || a.status >= 400;
  const can = a.canon
    .map((c) => row(c.header ? 'HTTP canonical' : 'HTML canonical', c.href, true))
    .join('');
  const mapURL = new URL('/sitemap.xml', data.page).href,
    robotsUrl = new URL('/robots.txt', data.page).href;
  const directives =
    data.robots.map((t) => row(t.key, t.value)).join('') +
    a.xrobots.map((v) => row('X-Robots-Tag', v)).join('');
  let txt = '';
  const sm = new Set(data.sitemaps);
  if (robots?.busy) txt = hint('Reading robots.txt…');
  else if (robots?.error) txt = hint(robots.error, 'TriangleAlert');
  else if (robots?.ok) {
    const match = robotsRules(robots.text, data.page, activeBot);
    for (const u of match.sitemaps) sm.add(u);
    txt =
      kv(
        'Crawler',
        select(
          'bot',
          [
            ['googlebot', 'Googlebot'],
            ['bingbot', 'Bingbot'],
            ['*', 'Default (*)'],
          ],
          activeBot,
          'Crawler',
        ),
      ) +
      kv(
        'Path rule',
        tag(match.allowed ? 'Allowed' : 'Disallowed', match.allowed ? 'green' : 'red') +
          ' ' +
          e(match.rule),
      ) +
      `<details><summary>Show robots.txt</summary><pre>${e(robots.text)}</pre></details>`;
  } else if (robots) txt = hint('robots.txt returned HTTP ' + robots.status + '. No rules evaluated.');
  const urls = [...(sm.size ? sm : [mapURL])].filter(http);
  return (
    head('Indexability', tag(a.eligible, blocked ? 'red' : a.eligible === 'Indexable' ? 'green' : '')) +
    section(
      'Indexing signals',
      kv(
        'Canonical',
        tag(
          a.self ? 'Self-referencing' : a.canonical ? 'Other URL' : 'Missing',
          a.self ? 'green' : 'orange',
        ),
      ) +
        can +
        (directives || kv('Meta robots', 'No explicit directive')) +
        kv(
          'Googlebot',
          (a.noindex ? 'noindex' : 'index') + ', ' + (a.nofollow ? 'nofollow' : 'follow'),
        ) +
        (data.refresh ? row('Meta refresh', data.refresh) : '') +
        (a.headers.length
          ? chain.at(-1)?.headers?.length
            ? ''
            : hint('Showing headers from the public request.')
          : hint('No response headers captured. Reload the tab or fetch the public page.')),
      btn('nav', 'Headers', 'Route', 'bare compact', 'http'),
    ) +
    hint(
      'Indexability is an estimate from response status and page directives. Confirm actual indexing in Search Console.',
    ) +
    section(
      'Robots & sitemaps',
      row('Robots file', robotsUrl, true) +
        txt +
        urls
          .map((url, i) => {
            const m = maps.find((x) => x.url === url);
            return kv(
              sm.size ? 'Sitemap ' + (i + 1) : 'Common path',
              `<span>${e(url)}</span>${m ? '<div class="tags">' + tag(m.label, m.color) + '</div>' : ''}`,
              btn('testMap', 'Check', '', 'bare compact', url) + open(url),
            );
          })
          .join(''),
      btn('robots', 'Read robots.txt', 'FileSearch', 'soft compact'),
    ) +
    section(
      'Hreflang',
      a.alts.length
        ? a.alts.map((x) => row(x.lang + (x.header ? ' · HTTP' : ''), x.href, true)).join('')
        : hint('No hreflang links found.'),
      tag(a.alts.length),
    )
  );
}
async function readRobots() {
  const id = version;
  robots = { busy: true };
  render();
  try {
    const resp = await getText(new URL('/robots.txt', data.page), 512000);
    if (id !== version) return;
    robots =
      resp.ok && /^\s*</.test(resp.text)
        ? { error: 'The server returned markup instead of a robots file.' }
        : resp;
  } catch {
    if (id === version) robots = { error: 'Could not fetch robots.txt.' };
  }
  if (id === version) render();
}
async function checkMap(url) {
  if (!http(url)) return;
  const id = version;
  maps = maps.filter((x) => x.url !== url);
  const m = { url, label: 'Checking…', color: '' };
  maps.push(m);
  render();
  try {
    const resp = await getText(url, 2200000);
    const type = resp.text.match(/<(urlset|sitemapindex)(\s|>)/i)?.[1];
    m.label =
      resp.status +
      (type
        ? ' · ' +
          type +
          ' · ' +
          n((resp.text.match(/<loc\b/gi) || []).length) +
          (resp.partial ? '+' : '') +
          ((resp.text.match(/<loc\b/gi) || []).length === 1 ? ' entry' : ' entries')
        : ' · XML sitemap not detected');
    m.color = resp.ok && type ? 'green' : 'orange';
  } catch {
    m.label = 'Could not reach this file';
    m.color = 'orange';
  }
  if (id === version) render();
}
function social() {
  const lookup = (key) => data.social.find((t) => t.key === key)?.value || '';
  const get = (key) => (socialType === 'x' ? lookup('twitter:' + key) : '') || lookup('og:' + key);
  const tags = data.social.filter((t) =>
    socialType === 'x' ? t.key.startsWith('twitter:') : !t.key.startsWith('twitter:'),
  );
  let img = '';
  try {
    const link = get('image') || get('image:url');
    if (link) img = http(new URL(link, data.root).href);
  } catch {}
  return (
    head(
      'Social tags',
      segment(
        'social',
        [
          ['og', 'Open Graph'],
          ['x', 'X / Twitter'],
        ],
        socialType,
      ),
    ) +
    section(
      'Share preview',
      `<div class="social"><div class="socialPic">${img && (prefs.previews || showAlt) ? `<img src="${e(img)}" alt="" referrerpolicy="no-referrer">` : img ? btn('showImage', 'Load image', 'Image', 'white') : icon('ImageOff', 27)}</div><div><small>${e(new URL(data.page).hostname)}</small><h2>${e(get('title') || data.title || 'Untitled')}</h2><p>${e(get('description') || data.description)}</p></div></div>`,
      open(img, 'Open image'),
    ) +
    section(
      socialType === 'og' ? 'Open Graph & related tags' : 'Twitter card tags',
      tags.length
        ? tags.map((t) => row(t.key, t.value, !!http(t.value))).join('')
        : hint('No matching tags found.'),
      tag(tags.length),
    ) +
    hint(
      'The preview uses page metadata as a fallback. Actual sharing platforms can cache or choose different text.',
    )
  );
}

// Type-based schema explorer. Each instance points back to its original block.
let schemaIndex,
  media,
  viewer = null,
  imageTimer,
  mediaLimit = 40,
  sortBy = 'page',
  imageFormat = '',
  schemaType = '',
  schemaQuery = '',
  expandedTypes = new Set();
function schemas() {
  return (schemaIndex ??= indexSchemas(data.structured, data.root || data.page));
}
const schemaSymbol = (name) =>
  ({
    __proto__: null,
    Article: 'FileText',
    BlogPosting: 'FileText',
    NewsArticle: 'FileText',
    Product: 'Package',
    Offer: 'Tag',
    Person: 'User',
    Organization: 'Building2',
    LocalBusiness: 'Store',
    WebSite: 'Globe',
    WebPage: 'PanelTop',
    FAQPage: 'MessageCircleQuestion',
    Question: 'CircleHelp',
    Answer: 'MessageCircle',
    BreadcrumbList: 'ListTree',
    ListItem: 'ListOrdered',
    ImageObject: 'Image',
    VideoObject: 'Film',
    PostalAddress: 'MapPin',
    Service: 'BriefcaseBusiness',
    'Invalid JSON': 'TriangleAlert',
    Review: 'Star',
    AggregateRating: 'Star',
  })[name] || 'Braces';
function matchingGroups() {
  const q = normal(schemaQuery.trim());
  return schemas()
    .groups.filter((g) => !schemaType || g.name === schemaType)
    .map((g) => {
      const rows =
        !q || normal(g.name).includes(q)
          ? g.rows
          : g.rows.filter((t) => normal([t.title, t.path, t.format, t.error].join(' ')).includes(q));
      return { name: g.name, rows };
    })
    .filter((g) => g.rows.length);
}
function schemaEntry(row, pos, total) {
  const source = schemas().blocks[row.block];
  const label = `${row.format} · Block ${row.block + 1}`;
  const place = row.path === '$' ? 'Document root' : row.path;
  const code = schemas().markup(row);
  const actions =
    (row.images.length
      ? btn(
          'schemaImage',
          row.images.length === 1 ? 'View image' : row.images.length + ' images',
          'Image',
          'soft compact',
          row.id,
        )
      : '') + btn('copySchema', 'Copy', 'Copy', 'white compact', row.id);
  const meta = `<div class="entityHead"><div class="entityInfo"><b>${e(label)}</b><span title="${e(place)}">${e(place)}</span></div><div class="tools">${actions}</div></div>`;
  let body =
    meta +
    (row.error
      ? hint(row.error, 'TriangleAlert', 'bad')
      : source.trimmed
        ? hint('The source exceeded the display limit. Only the available portion is shown.', 'Info')
        : '') +
    `<pre class="entityCode" tabindex="0">${e(code.slice(0, 200000))}</pre>` +
    (code.length > 200000
      ? hint('The on-screen view stops at 200,000 characters. Copy includes the full available item.')
      : '');
  if (total > 1)
    return `<details class="instance" ${!pos ? 'open' : ''}><summary>${icon('ChevronRight', 14)}<span>${e(row.title || 'Item ' + (pos + 1))}</span>${tag(row.format)}</summary>${body}</details>`;
  return body;
}
function schemaGroupBody(g) {
  return g.rows.map((r, i) => schemaEntry(r, i, g.rows.length)).join('');
}
function schemaList() {
  const indexed = schemas(),
    groups = matchingGroups();
  return (
    groups
      .map((g) => {
        const index = indexed.groups.findIndex((x) => x.name === g.name),
          first = g.rows[0],
          expanded = expandedTypes.has(index);
        const description = first.error
          ? 'Review the syntax in this block'
          : first.title || first.path.replace(/^\$$/, 'Document root');
        const format = [...new Set(g.rows.map((x) => x.format))].join(' · ');
        const kind =
          g.name === 'Invalid JSON'
            ? 'error'
            : {
                __proto__: null,
                ImageObject: 'green',
                Organization: 'violet',
                FAQPage: 'violet',
                Person: 'orange',
                BreadcrumbList: 'green',
                Question: 'orange',
                Answer: 'green',
                Product: 'violet',
                WebSite: 'green',
              }[g.name] || 'blue';
        return `<details class="card schemaGroup" data-index="${index}" ${expanded ? 'open' : ''}><summary>
    <span class="typeIcon ${e(kind)}">${icon(schemaSymbol(g.name), 18)}</span>
    <span class="typeInfo"><span class="typeName"><b>${e(g.name)}</b>${tag(g.rows.length, 'number')}</span><small title="${e(description)}">${e(description)}</small></span>
    <span class="typeFormat">${e(format)}</span>${icon('ChevronRight', 17)}</summary>
    <div class="entities">${expanded ? schemaGroupBody(g) : ''}</div></details>`;
      })
      .join('') ||
    section(
      '',
      empty(
        'Search',
        'No matching schemas',
        'Clear your search or choose a different type.',
        btn('resetSchema', 'Clear filters', 'ListRestart', 'white'),
      ),
    )
  );
}
function schema() {
  const s = schemas(),
    bad = data.structured.filter((x) => x.error).length,
    valid = data.structured.filter((x) => x.format === 'JSON-LD' && !x.error).length;
  const types = s.groups.filter((g) =>
    g.rows.some((r) => r.types.some((t) => !['No type', 'Invalid JSON', 'Large source'].includes(t))),
  );
  const controls =
    btn(
      'open',
      'Rich Results Test',
      'ExternalLink',
      'white',
      'https://search.google.com/test/rich-results?url=' + encodeURIComponent(data.page),
    ) +
    btn(
      'open',
      'Validator',
      'ExternalLink',
      'white',
      'https://validator.schema.org/#url=' + encodeURIComponent(data.page),
    );
  const top = head('Schema', controls);
  if (!s.rows.length)
    return (
      top +
      section(
        '',
        empty('Braces', 'No schema detected', 'No JSON-LD, typed microdata or RDFa found on this page.'),
      )
    );
  const typeChoices = [
    ['', 'All types'],
    ...s.groups.map((g) => [g.name, g.name + ' (' + g.rows.length + ')']),
  ];
  return (
    top +
    `<div class="schemaOverview"><span><strong>${types.length}</strong> ${types.length === 1 ? 'type' : 'types'}</span><span><strong>${s.rows.length}</strong> ${s.rows.length === 1 ? 'item' : 'items'}</span><span><strong>${data.structured.length}</strong> ${data.structured.length === 1 ? 'block' : 'blocks'}</span>
 ${bad ? tag(bad + ' invalid JSON', 'red', 'TriangleAlert') : valid ? tag('JSON parsed', 'green', 'CircleCheck') : ''}</div>
 <div class="filters schemaFilters"><label class="searchBox">${icon('Search', 15)}<input type="search" id="schemaQuery" aria-label="Search schema types or names" placeholder="Find a type or name" value="${e(schemaQuery)}"></label>${select('schemaType', typeChoices, schemaType, 'Schema type')}${ib('toggleTypes', 'ListCollapse', 'Expand or collapse all types')}${ib('exportRows', 'Download', 'Export schema items as CSV')}</div>
 <div id="schemaList">${schemaList()}</div>` +
    hint(
      'Each type has its own section. An item with several types appears in each. Parsing checks JSON syntax only.',
    )
  );
}
function schemaRows() {
  return matchingGroups().flatMap((g) =>
    g.rows.map((r) => ({
      type: g.name,
      item: r.id + 1,
      name: r.title,
      block: r.block + 1,
      format: r.format,
      path: r.path,
      images: r.images.join(' | '),
      error: r.error,
      truncated: !!schemas().blocks[r.block].trimmed,
      markup: schemas().markup(r, false),
    })),
  );
}
document.addEventListener(
  'toggle',
  (event) => {
    const details = event.target;
    if (!details.matches?.('details.schemaGroup') || !details.isConnected || !data) return;
    const id = Number(details.dataset.index);
    if (!details.open) {
      expandedTypes.delete(id);
      return;
    }
    expandedTypes.add(id);
    const box = details.querySelector('.entities');
    if (!box.childElementCount) {
      const group = matchingGroups().find((g) => g.name === schemas().groups[id].name);
      if (group) box.innerHTML = schemaGroupBody(group);
    }
  },
  true,
);

function imageReset() {
  clearTimeout(imageTimer);
  media?.dispose();
  media = null;
  schemaIndex = null;
  schemaQuery = '';
  schemaType = '';
  expandedTypes.clear();
  imageFormat = '';
  sortBy = 'page';
  mediaLimit = 40;
  if (viewer) closeViewer();
}
function sizesFor(x) {
  return media.state(x);
}
const waitingFor = (r) => r.status === 'loading' || r.status === 'queued';
const pix = (width, height) => (width && height ? width + ' × ' + height + ' px' : 'Unknown dimensions');
function activeImages() {
  const list = filtered().filter(
    (x) => !imageFormat || imageFormat === (sizesFor(x).format || 'Unknown'),
  );
  if (sortBy !== 'page')
    list.sort((a, b) => {
      const av = sizesFor(a).bytes,
        bv = sizesFor(b).bytes;
      if (av == null || bv == null) return Number(av == null) - Number(bv == null) || a.id - b.id;
      return (sortBy === 'largest' ? bv - av : av - bv) || a.id - b.id;
    });
  return list;
}
function sizeBadges(r) {
  const fmt = r.format || 'Unknown';
  const hintOnly = r.formatSource === 'Filename hint';
  const bytesText =
    r.bytes == null ? (waitingFor(r) ? 'Measuring…' : 'Size unavailable') : fileSize(r.bytes);
  return `<div class="imageFacts"><span title="${e(r.formatSource || 'Format unavailable')}">${tag(fmt + (hintOnly ? '?' : ''), hintOnly ? '' : fmt === 'WebP' || fmt === 'AVIF' ? 'green' : fmt === 'PNG' ? 'violet' : 'blue')}</span>
 <span title="${r.bytes == null ? e(r.error || 'Waiting for file') : e(n(r.bytes) + ' bytes · ' + r.sizeSource)}" class="fileWeight">${e(bytesText)}</span>
 <span class="pixelSize">${e(pix(r.width, r.height))}</span></div>`;
}
function imageRow(x) {
  const r = sizesFor(x),
    src = http(x.url),
    alt = x.alt;
  const noAlt = alt == null ? tag('Missing alt', 'orange') : !alt.trim() ? tag('Empty alt') : '';
  const title = fileName(x);
  const art = r.preview
    ? `<img src="${e(r.preview)}" decoding="async" loading="lazy" alt="">`
    : `<span class="noPic ${waitingFor(r) ? 'spin' : ''}">${icon(waitingFor(r) ? 'RefreshCw' : r.error ? 'ImageOff' : 'Image', 20)}<small>${r.error ? 'Retry' : waitingFor(r) ? 'Loading' : 'Preview'}</small></span>`;
  return `<article class="imageItem" data-image-id="${x.id}">
 <button class="photoFrame" ${attrs('viewImage', x.id, 'Enlarge ' + title)}>${art}${r.preview ? '<span class="openLoupe">' + icon('Expand', 13) + '</span>' : ''}</button>
 <div class="imageInfo">
 <div class="fileLine"><button class="imageName" ${attrs('viewImage', x.id, x.url || title)}>${e(title)}</button>
 <div class="tools">${ib('locate', 'Crosshair', 'Find image on page', x.id, 'sm', 15)}${src ? copy(src, 'Copy image URL') + open(src, 'Open original image') : ''}</div></div>
 ${sizeBadges(r)}
 <div class="altLine"><span class="fieldName">Alt</span>${noAlt || `<span class="altText" title="${e(alt)}">${e(alt)}</span>${copy(alt, 'Copy alt text')}`}</div>
 ${r.error ? `<div class="imageNotice" title="${e(r.error)}">${e(r.error)}</div>` : ''}
 </div></article>`;
}
function imageFormats() {
  const formats = [...new Set(data.images.map((x) => sizesFor(x).format || 'Unknown'))].sort();
  if (imageFormat && !formats.includes(imageFormat)) formats.push(imageFormat);
  return [['', 'All formats'], ...formats.map((v) => [v, v])];
}
function imageProgress() {
  const unique = new Set(data.images.map((x) => sizesFor(x))),
    ready = [...unique].filter((r) => r.bytes != null);
  const sum = ready.reduce((a, r) => a + r.bytes, 0);
  const busy = [...unique].filter(waitingFor).length;
  return `<span title="Duplicate image URLs count once">${ready.length} of ${unique.size} files measured${ready.length ? ' · ' + fileSize(sum) : ''}</span>${busy ? `<span class="spin">${icon('RefreshCw', 13)}</span>` : ''}`;
}
function imageList() {
  const images = activeImages();
  const label = `<div class="resultLine imageStats"><span>${n(images.length)} ${images.length === 1 ? 'image' : 'images'}</span><div class="meterText">${imageProgress()}</div><div class="tools">${btn('resetImages', 'Reset', 'ListRestart', 'bare compact')}${btn('exportRows', 'CSV', 'Download', 'bare compact')}</div></div>`;
  return (
    label +
    section(
      '',
      images.slice(0, mediaLimit).map(imageRow).join('') ||
        empty(
          'Images',
          'No matching images',
          data.images.length
            ? 'Reset the filters or choose a different format.'
            : 'No image elements found on this page.',
        ),
    ) +
    (images.length > mediaLimit
      ? btn(
          'moreImages',
          'Show more (' + (images.length - mediaLimit) + ')',
          'ChevronDown',
          'white full',
        )
      : '')
  );
}
function imagesView() {
  const f = filterState(),
    marked = data.highlight === 'images';
  return (
    head(
      'Images',
      btn(
        marked ? 'clearMark' : 'highlight',
        marked ? 'Clear' : 'Highlight',
        'Highlighter',
        marked ? 'activeBtn' : 'white',
      ) +
        ib('copyList', 'Copy', 'Copy filtered image URLs') +
        btn(
          'loadImages',
          'Fetch all',
          'RefreshCw',
          'primary',
          '',
          'Fetch all images and retry unavailable files',
        ),
    ) +
    `<div class="filters mediaFilters">${searchBox('Find image or alt text')}${select('kind', fKinds.images, f.kind, 'Image attributes')}${select('imageFormat', imageFormats(), imageFormat, 'Image format')}${select(
      'sortBy',
      [
        ['page', 'Page order'],
        ['largest', 'Largest first'],
        ['smallest', 'Smallest first'],
      ],
      sortBy,
      'Order by file size',
    )}</div>
 <div id="listing">${imageList()}</div>` +
    hint(
      'Select a thumbnail for full view. Sizes describe the fetched file or page resource. A question mark indicates a filename estimate.',
    )
  );
}
function replaceImageList() {
  if (page !== 'images' || !data || !media || !$('#listing')) return;
  const target = $('#listing'),
    pos = $('#main').scrollTop;
  const focus = document.activeElement,
    active = focus?.closest('[data-image-id]')?.dataset.imageId;
  const hit = focus?.dataset.do;
  target.innerHTML = imageList();
  if (active && hit)
    target
      .querySelector(`[data-image-id="${active}"] [data-do="${hit}"]`)
      ?.focus({ preventScroll: true });
  const selector = $('#imageFormat');
  if (selector && document.activeElement !== selector)
    selector.innerHTML = options(imageFormats(), imageFormat);
  $('#main').scrollTop = pos;
}
function imageUpdates() {
  if (imageTimer) return;
  imageTimer = setTimeout(() => {
    imageTimer = 0;
    replaceImageList();
  }, 100);
}
function requestImageList() {
  if (!data || !media || !prefs.autoImages || page !== 'images') return;
  for (const item of activeImages().slice(0, mediaLimit)) media.request(item);
  imageUpdates();
}
async function measureAll(list, retry = false) {
  const stamp = version;
  const remaining = list.filter(
    (x) => ['idle', 'queued', 'loading'].includes(sizesFor(x).status) || (retry && sizesFor(x).error),
  );
  if (!remaining.length) {
    if (retry) toast('All available images are measured.');
    return true;
  }
  const waits = remaining.map((x) => media.request(x, { force: retry && !!sizesFor(x).error }));
  if (page === 'images') replaceImageList();
  toast('Fetching ' + remaining.length + ' image' + (remaining.length === 1 ? '' : 's') + '…');
  await Promise.all(waits);
  if (stamp !== version) return false;
  if (page === 'images') replaceImageList();
  if (retry) toast('Image check complete.');
  return true;
}
function imageCSVRow(x) {
  const { id, embedded, blob, pageType, pageBytes, ...base } = x;
  return {
    image: id + 1,
    ...base,
    ...media.exportInfo(x),
    altState: x.alt === null ? 'Missing' : x.alt.trim() ? 'Present' : 'Empty',
  };
}
async function imageExport(all) {
  const rows = all ? data.images : activeImages();
  if (!(await measureAll(rows))) return;
  csv('images', rows.map(imageCSVRow));
}

function closeViewer() {
  if (!viewer) return;
  const active = viewer.focus;
  viewer = null;
  $('#shade').hidden = true;
  $('#shade').replaceChildren();
  $('#workspace').inert = false;
  $('#sidebar').inert = false;
  if (active?.isConnected) active.focus({ preventScroll: true });
}
function viewerStep(dir) {
  if (!viewer) return;
  viewer.index = (viewer.index + dir + viewer.list.length) % viewer.list.length;
  viewer.zoom = 0;
  refreshViewer();
}
function displayScale() {
  if (!viewer) return;
  const img = $('#viewerPhoto'),
    stage = $('#viewerStage');
  if (!img || !stage) return;
  img.style.width = viewer.zoom ? Math.round(viewer.zoom * img.naturalWidth) + 'px' : '100%';
  img.style.height = viewer.zoom ? 'auto' : '100%';
  $('#actualSize').textContent = viewer.zoom ? Math.round(viewer.zoom * 100) + '%' : 'Fit';
  stage.classList.toggle('zoomed', !!viewer.zoom);
  if (viewer.zoom) {
    stage.scrollLeft = Math.max(0, (img.offsetWidth - stage.clientWidth) / 2);
    stage.scrollTop = Math.max(0, (img.offsetHeight - stage.clientHeight) / 2);
  } else {
    stage.scrollLeft = stage.scrollTop = 0;
  }
}
function changeZoom(mode) {
  const img = $('#viewerPhoto'),
    stage = $('#viewerStage');
  if (!viewer || !img?.naturalWidth) return;
  const fit = Math.min(stage.clientWidth / img.naturalWidth, stage.clientHeight / img.naturalHeight);
  if (mode === 'fit') viewer.zoom = 0;
  else if (mode === 'actual') viewer.zoom = viewer.zoom === 1 ? 0 : 1;
  else viewer.zoom = Math.max(0.02, Math.min(8, (viewer.zoom || fit) * (mode === 'in' ? 1.5 : 1 / 1.5)));
  displayScale();
}
function viewPhoto(x, items) {
  const list = items?.length ? items : [x];
  viewer = { list, index: Math.max(0, list.indexOf(x)), focus: document.activeElement, zoom: 0 };
  $('#workspace').inert = true;
  $('#sidebar').inert = true;
  refreshViewer();
}
function viewSchemaImage(row) {
  const items = row.images.map(
    (url) =>
      data.images.find((im) => im.url === url) || {
        url,
        title: row.title,
        alt: null,
        source: 'Schema image',
      },
  );
  if (items.length) viewPhoto(items[0], items);
}
async function refreshViewer(force = false) {
  const v = viewer,
    index = v.index,
    x = v.list[index],
    thumb = sizesFor(x);
  const job = media.request(x, { priority: true, force: force || thumb.status === 'error' });
  drawViewer(x, thumb);
  await job;
  if (!viewer || viewer !== v || v.index !== index) return;
  drawViewer(x, thumb);
}
function drawViewer(x, r) {
  const src = http(x.url),
    many = viewer.list.length > 1;
  const status = waitingFor(r);
  const shade = $('#shade'),
    prev = shade.querySelector(':focus')?.dataset.do;
  const image = r.preview
    ? `<img draggable="false" id="viewerPhoto" alt="${e(x.alt || fileName(x))}" src="${e(r.preview)}">`
    : empty(
        status ? 'RefreshCw' : 'ImageOff',
        status ? 'Fetching image…' : 'Preview unavailable',
        status ? '' : r.error || 'The image cannot be decoded.',
        status ? '' : btn('retryPhoto', 'Retry', 'RefreshCw', 'white'),
      );
  const controls =
    (many
      ? ib('previousPhoto', 'ChevronLeft', 'Previous image') +
        `<span class="viewIndex">${viewer.index + 1} / ${viewer.list.length}</span>` +
        ib('nextPhoto', 'ChevronRight', 'Next image')
      : '') + ib('closePhoto', 'X', 'Close image');
  const options =
    ib('zoomOut', 'Minus', 'Zoom out') +
    `<button class="scale" id="actualSize" ${attrs('actualSize', '', 'Toggle actual pixels and fit')}>Fit</button>` +
    ib('zoomIn', 'Plus', 'Zoom in') +
    ib('fitPhoto', 'Minimize2', 'Fit to window');
  const extra = `<div class="viewerMeta">${sizeBadges(r)}${x.displayWidth ? `<span class="displaySize">Rendered ${pix(x.displayWidth, x.displayHeight)}</span>` : ''}</div>
   <div class="altLine"><span class="fieldName">${x.id == null ? 'Source' : 'Alt'}</span><span>${x.id == null ? e(x.source) : x.alt == null ? 'Missing alt attribute' : e(x.alt || 'Empty alt attribute')}</span>${copy(x.alt, 'Copy alt text')}</div>
   ${x.title ? `<div class="altLine"><span class="fieldName">Title</span><span>${e(x.title)}</span></div>` : ''}
   ${src ? `<div class="altLine"><span class="fieldName">URL</span><span title="${e(src)}" class="viewUrl">${e(src)}</span>${copy(src, 'Copy image URL')}</div>` : ''}
   ${r.error && r.preview ? hint(r.error, 'Info') : ''}`;
  shade.hidden = false;
  shade.innerHTML = `<section role="dialog" aria-modal="true" aria-labelledby="photoTitle" class="photoDialog">
 <div class="viewTitle"><h2 id="photoTitle" title="${e(fileName(x))}">${e(fileName(x))}</h2><div class="tools">${controls}</div></div>
 <div class="stageWrap"><div id="viewerStage" tabindex="0">${image}</div></div>
 <div class="viewerBar"><div class="tools zoomControls">${options}</div><div class="tools">
 ${x.id != null ? btn('locatePhoto', 'Locate', 'Crosshair', 'white compact', x.id) : ''}${src ? btn('open', 'Original', 'ExternalLink', 'soft compact', src) : ''}</div></div>
 <div class="viewerData">${extra}</div></section>`;
  const target = prev && shade.querySelector(`button[data-do="${prev}"]`);
  (target || shade.querySelector('[data-do=closePhoto]')).focus({ preventScroll: true });
  const img = $('#viewerPhoto');
  if (img) {
    img.onload = displayScale;
    if (img.complete) displayScale();
    img.ondblclick = () => changeZoom('actual');
    const stage = $('#viewerStage');
    stage.onpointerdown = (ev) => {
      if (!viewer?.zoom || ev.target !== img) return;
      const left = stage.scrollLeft,
        top = stage.scrollTop;
      stage.setPointerCapture(ev.pointerId);
      stage.onpointermove = (drag) => {
        stage.scrollLeft = left + ev.clientX - drag.clientX;
        stage.scrollTop = top + ev.clientY - drag.clientY;
      };
      stage.onlostpointercapture = () => {
        stage.onpointermove = null;
      };
    };
  }
}
document.addEventListener('keydown', (ev) => {
  if (!viewer) return;
  const actions = {
    Escape: closeViewer,
    ArrowRight: () => viewerStep(1),
    ArrowLeft: () => viewerStep(-1),
    '+': () => changeZoom('in'),
    '-': () => changeZoom('out'),
    0: () => changeZoom('fit'),
  };
  if (Object.hasOwn(actions, ev.key) && !ev.metaKey && !ev.ctrlKey) {
    ev.preventDefault();
    actions[ev.key]();
  }
  if (ev.key === 'Tab') {
    const targets = [...$('#shade').querySelectorAll('button,[tabindex="0"]')];
    if (ev.shiftKey && document.activeElement === targets[0]) {
      ev.preventDefault();
      targets.at(-1).focus();
    } else if (!ev.shiftKey && document.activeElement === targets.at(-1)) {
      ev.preventDefault();
      targets[0].focus();
    }
  }
});

function network() {
  const pub = networkMode === 'public' && source?.data;
  const hops = pub ? [{ url: source.url, code: source.status, headers: source.headers }] : chain;
  return (
    head('HTTP & redirects', btn('reload', 'Reload page', 'RefreshCw', 'white')) +
    `<div class="actions">${segment(
      'network',
      [
        ['actual', 'Browser navigation'],
        ['public', 'Public request'],
      ],
      pub ? 'public' : 'actual',
    )}${btn('rawNet', source?.busy ? 'Fetching…' : 'Fetch public headers', 'Globe', 'bare compact')}</div>` +
    (source?.error ? hint(source.error, 'TriangleAlert') : '') +
    (hops.length
      ? hops
          .map((item, i) => {
            const headers = item.headers || [];
            return section(
              `<span class="hop">${i + 1}</span> ${statusTag(item.code)}`,
              `<div class="hopurl">${e(item.url)}</div>` +
                (item.client
                  ? hint('Client redirect detected by Chrome (script or meta refresh).', 'Route')
                  : '') +
                (headers.length
                  ? `<details ${i === hops.length - 1 ? 'open' : ''}><summary>Response headers · ${headers.length}</summary>${headers.map(([k, v]) => row(k, v)).join('')}</details>`
                  : hint('No headers available. Reload this tab to capture a new request.')),
              copy(item.url) + open(item.url),
            );
          })
          .join('')
      : section(
          '',
          empty(
            'Route',
            'No navigation captured',
            'Reload this tab to record status, redirects and response headers.',
            btn('reload', 'Reload tab', 'RefreshCw', 'primary'),
          ),
        )) +
    hint(
      pub
        ? 'Public headers come from a separate request without cookies. The browser view shows recorded redirects.'
        : 'The list follows top-level navigations observed after installation. Sensitive headers are omitted. History changes within a page may share a response.',
    )
  );
}
function performancePage() {
  const p = data.perf;
  const measures = [
    ['First byte', p.ttfb, 'TTFB'],
    ['First content', p.fcp, 'FCP'],
    ['Largest paint', p.lcp, 'LCP'],
    ['DOM ready', p.dom, 'DOM'],
    ['Page loaded', p.load, 'Load'],
  ];
  const max = Math.max(1, ...measures.map(([, x]) => x || 0));
  return (
    head(
      'Performance',
      btn(
        'open',
        'PageSpeed Insights',
        'ExternalLink',
        'white',
        'https://pagespeed.web.dev/analysis?url=' + encodeURIComponent(data.page),
      ),
    ) +
    section(
      'Page timeline',
      `<div class="chart">${measures.map(([label, x]) => `<div><span>${label}</span><div class="meter"><i style="width:${(100 * (x || 0)) / max}%"></i></div><b>${ms(x)}</b></div>`).join('')}</div>`,
      tag('This load', 'blue', 'Activity'),
    ) +
    section(
      'Browser observations',
      row('Layout shift (CLS)', p.cls != null ? p.cls.toFixed(3) : 'Unavailable') +
        row('Longest interaction', ms(p.interaction)) +
        row('Reported transfer', bytes(p.transfer)) +
        row('Resource entries', String(p.resources)) +
        row('Protocol', p.protocol) +
        row('Redirect time', ms(p.redirect)) +
        row('DNS', ms(p.dns)) +
        row('Connect', ms(p.connect)) +
        row('Download', ms(p.download)),
    ) +
    section(
      'Resource types',
      Object.entries(p.groups)
        .map(([label, x]) => row(label, n(x.count) + ' requests · ' + bytes(x.size)))
        .join('') || hint('No resource entries.'),
    ) +
    hint(
      'Local readings vary by cache and device. Cross-origin bytes and older events may be hidden. The longest buffered interaction is not field INP. A dash means no timing was available.',
    )
  );
}
function locales() {
  const params = { ...prefs, ...searchParams };
  return `<div class="locales">${field('Country', select('country', R.countries, params.country, 'Country'))}${field('Language', select('language', R.languages, params.language, 'Language'))}${field('Google domain', select('domain', R.sites, params.domain, 'Google domain'))}</div>`;
}
function serp() {
  const s = data?.serp,
    items = s?.rows || [],
    ideas = s?.ideas || [],
    questions = s?.questions || [];
  const form = `<form id="queryForm" class="fields"><div class="actions nowrap"><input aria-label="Search query" type="search" id="query" required placeholder="Search keywords" value="${e(searchParams.q ?? s?.query ?? '')}"><button type="submit" class="btn primary">${icon('Search', 15)}Search</button></div>${locales()}</form>`;
  const results = items
    .map(
      (r) =>
        `<div class="item"><span class="rank">${r.rank}</span><div class="itemText"><button ${attrs('open', r.url)} class="textLink">${e(r.title)}</button><div class="url">${e(r.url)}</div></div><div class="tools">${copy(r.url)}${open(r.url)}</div></div>`,
    )
    .join('');
  const keywords = (serpView === 'questions' ? questions : ideas)
    .map(
      (t) =>
        `<div class="item"><button ${attrs('useIdea', t.text)} class="textLink grow">${e(t.text)}</button>${tag(t.source, 'violet')}${copy(t.text)}</div>`,
    )
    .join('');
  return (
    head('SERP tools', btn('nav', 'Search settings', 'Settings2', 'bare', 'settings')) +
    section('Google search', form) +
    hint('Country and language influence results. Location and cookies can also affect them.') +
    (!s
      ? section(
          '',
          empty(
            'Search',
            'Analyze Google results',
            'Run a search, then open Waiba on the results page to view positions, keyword ideas and URLs.',
          ),
        )
      : section(
          'Current results',
          `<div class="resultTools">${segment(
            'serpView',
            [
              ['ideas', 'Keyword ideas (' + ideas.length + ')'],
              ['questions', 'People also ask (' + questions.length + ')'],
              ['results', 'Results (' + items.length + ')'],
            ],
            serpView,
          )}<div class="tools">${ib('copyList', 'Copy', 'Copy this list')}${ib('exportRows', 'Download', 'Download CSV')}</div></div>` +
            (serpView !== 'results'
              ? keywords ||
                hint(
                  serpView === 'questions'
                    ? 'No People also ask questions found on this page.'
                    : 'Waiting for a search query…',
                )
              : results || hint('No organic results detected in this layout.')),
          items.length ? btn('saveSerp', 'Save URLs', 'Bookmark', 'soft compact') : '',
        ) +
        hint(
          'Position numbers follow the organic links detected on this page. Local ideas are generated from the query. Questions come from Google’s People also ask section.',
        ))
  );
}
function savedPage() {
  return (
    head('Saved URLs', btn('newList', 'New list', 'FolderPlus', 'white')) +
    section(
      '',
      `<div class="listSelect">${icon('Folder', 18)}${select(
        'list',
        lists.map((l) => [l.id, l.name]),
        currentList().id,
        'Choose a URL list',
      )}${ib('rename', 'Pencil', 'Rename this list')}${ib('deleteList', 'Trash2', 'Delete this list')}</div>
 <div class="actions padded">${btn('saveTab', 'This page', 'Plus', 'soft')}${btn('saveTabs', 'Open tabs', 'SquareStack', 'soft')}${btn('saveSerp', 'SERP URLs', 'Search', 'soft')}${btn('import', 'Paste URLs', 'ClipboardCopy', 'soft')}</div>`,
    ) +
    `<div class="filters">${searchBox('Find saved URLs')}${btn('copyList', 'Copy URLs', 'Copy', 'white')}</div><div id="listing">${listing()}</div>` +
    hint(
      'Lists live in this browser profile. Open tabs adds web URLs from your normal windows. Duplicates are skipped.',
    )
  );
}
async function updateLists(op, props = {}) {
  const res = await msg(op, { id: currentList().id, ...props });
  lists = res.lists;
  if (res.id !== prefs.list) await prefsSave({ list: res.id });
  if (op === 'save')
    toast(
      res.count ? res.count + ' new URLs saved to ' + currentList().name : 'No new web URLs to save.',
    );
  if (op === 'remove') toast('Removed from ' + currentList().name);
  if (page === 'saved') render();
  else {
    bar();
    sidebar();
  }
}
async function saveResults() {
  if (!data?.serp?.rows.length) return toast('Open a Google results page first.');
  await updateLists('save', { items: data.serp.rows });
}
function userAgent() {
  const profile = uaDraft ?? agent?.name ?? 'Default browser';
  return (
    head('User agent', agent ? tag('Active in this tab', 'violet', 'Bot') : tag('Default browser')) +
    section(
      'Request identity',
      `<div class="fields">${field('Browser or crawler', select('profile', Object.keys(profiles), profile, 'User agent profile'))}
 ${field('User-Agent header', `<textarea rows="4" id="custom" ${profile === 'Custom' ? '' : 'readonly'}>${e(profile === 'Custom' ? (agent?.name === 'Custom' ? agent.value : '') : profiles[profile] || data?.userAgent || navigator.userAgent)}</textarea>`)}
 <div class="actions">${btn('applyUA', 'Apply & reload', 'RefreshCw', 'primary')}${btn('resetUA', 'Reset to default', 'ListRestart', 'white')}</div></div>`,
    ) +
    hint(
      'This changes the HTTP User-Agent header for the current tab until reset, tab close or browser restart. It leaves screen size, JavaScript identity, client hints and IP unchanged.',
    ) +
    section(
      'Current tab',
      row('Active profile', agent?.name || 'Default browser') +
        row('Browser identity', data?.userAgent || navigator.userAgent),
    )
  );
}
function settings() {
  return (
    head('Settings', tag('v1.2.0')) +
    section(
      'Appearance',
      switcher('dark', 'Dark mode', 'Switch between light and dark colors.', prefs.theme === 'dark') +
        switcher(
          'badge',
          'Toolbar badge',
          'Show redirect counts and HTTP errors on the icon.',
          prefs.badge,
        ) +
        switcher(
          'autoImages',
          'Fetch image previews and file sizes',
          'Load images without login cookies when you open Images. Turn this off to fetch on click.',
          prefs.autoImages,
        ) +
        switcher(
          'previews',
          'Social image previews',
          'Load share images when you open Social tags.',
          prefs.previews,
        ),
    ) +
    section(
      'Google results',
      switcher(
        'inline',
        'Always show keyword ideas',
        'Open Keyword ideas on each Google search. The panel follows the page’s color theme.',
        prefs.inline,
      ) +
        switcher(
          'numbers',
          'Number results',
          'Add positions to detected organic results.',
          prefs.numbers,
        ) +
        `<div class="fields">${locales()}</div>`,
    ) +
    section(
      'Keyboard shortcuts',
      row('Open toolbar', 'Alt + Shift + S') +
        row('Open side panel', 'Alt + Shift + W') +
        hint('Change the suggested shortcuts at chrome://extensions/shortcuts.'),
    ) +
    section(
      'Your data',
      hint(
        'No sign-in or analytics. Saved URLs and settings use local storage. Recent response details and link checks are held in session storage for the current tab. Checks contact the pages you request. External tools receive the URL when opened.',
      ),
    )
  );
}
function csv(title, rows) {
  if (!rows.length) return toast('No data to export.');
  const keys = [...new Set(rows.flatMap((row) => Object.keys(row)))];
  const escape = (value) => {
    let s = String(value ?? '');
    if (/^[\s\uFEFF]*[=+\-@]|^[\n\r\t]/.test(s)) s = "'" + s;
    return '"' + s.replace(/"/g, '""') + '"';
  };
  download(
    title + '.csv',
    '\uFEFF' +
      [keys, ...rows.map((row) => keys.map((k) => row[k]))]
        .map((line) => line.map(escape).join(','))
        .join('\r\n'),
    'text/csv;charset=utf-8',
  );
}
function download(name, value, type = 'text/plain;charset=utf-8') {
  const prefix = tab?.url && http(tab.url) ? new URL(tab.url).hostname : 'report';
  const url = URL.createObjectURL(new Blob([value], { type }));
  const a = document.createElement('a');
  a.href = url;
  a.download = 'Waiba-' + prefix + '-' + name;
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 20000);
  toast('Download started');
}
function tableRows(type) {
  if (type === 'saved') return page === 'saved' ? filtered() : currentList().items;
  if (type === 'serp') return data?.serp?.[serpView === 'results' ? 'rows' : serpView] || [];
  const list =
    type === page && ['links', 'images', 'headings'].includes(type) ? filtered() : data[type] || [];
  switch (type) {
    case 'links':
      return list.map((x) => {
        const r = codeFor(x);
        return {
          anchor: x.text,
          url: x.url,
          rawHref: x.raw,
          type: x.kind,
          rel: x.rel,
          target: x.target,
          image: x.image,
          hidden: x.hidden,
          result: linkState(x),
          status: r.code || '',
          redirect: r.redirect || false,
          finalURL: r.final,
          redirectSteps: r.hops?.map((h) => h.code + ' ' + h.url).join(' → '),
          error: r.error,
        };
      });
    case 'images':
      return list.map(imageCSVRow);
    case 'headings':
      return list.map((h) => ({
        level: 'H' + h.level,
        text: h.text,
        hidden: h.hidden,
        review: reviewH(h),
      }));
    case 'http':
      return (
        networkMode === 'public' && source?.data
          ? [{ url: source.url, code: source.status, headers: source.headers }]
          : chain
      ).flatMap((c, i) =>
        c.headers.map(([header, value]) => ({
          step: i + 1,
          url: c.url,
          status: c.code,
          redirect: c.client || c.next,
          header,
          value,
        })),
      );
    case 'social':
      return data.social;
    case 'index':
      return [
        ...data.robots,
        ...analysis().canon.map((x) => ({ key: 'canonical', value: x.href })),
        ...analysis().alts.map((x) => ({ key: x.lang, value: x.href })),
        ...analysis().xrobots.map((value) => ({ key: 'X-Robots-Tag', value })),
      ];
    case 'schema':
      return schemaRows();
    case 'performance':
      return Object.entries(data.perf).map(([metric, v]) => ({
        metric,
        value: typeof v === 'object' ? JSON.stringify(v) : v,
      }));
    case 'content':
      return [
        { key: 'title', value: data.title },
        { key: 'word count', value: data.words },
        { key: 'language', value: data.lang },
        ...data.tags,
      ];
    case 'compare':
      if (source?.data)
        return [
          'title',
          'description',
          'headings',
          'words',
          'linkCount',
          'imageCount',
          'canonical',
          'robots',
        ].map((field) => ({
          field,
          raw: JSON.stringify(source.data[field]),
          rendered: JSON.stringify(data[field]),
        }));
      return [];
    case 'ua':
      return [
        {
          profile: agent?.name || 'Default browser',
          httpUserAgent: agent?.value || data.userAgent,
          browserUserAgent: data.userAgent,
        },
      ];
    default:
      return [
        { url: data.page, check: 'Title', value: data.title },
        { url: data.page, check: 'Description', value: data.description },
        { url: data.page, check: 'Words', value: data.words },
        ...analysis().checks.map((c) => ({
          url: data.page,
          check: c.label,
          value: c.value,
          level: c.level,
          suggestion: c.level === 'ok' ? '' : c.tip,
        })),
      ];
  }
}
function closeMenu() {
  $('#menu').hidden = true;
}
function exportMenu() {
  const picks = [
    ['exportRows', 'Current view · CSV', 'Table2'],
    ['exportAudit', 'Page checks · CSV', 'ListChecks'],
    ['exportWhole', 'Full audit · JSON', 'FileJson'],
    ['exportLinks', 'All links · CSV', 'Link2'],
    ['exportImages', 'All images · CSV', 'Images'],
    ['exportHeadings', 'All headings · CSV', 'ListTree'],
    ['exportSaved', 'Saved URLs · CSV', 'Bookmark'],
  ];
  const target = $('#menu');
  target.innerHTML = picks
    .filter(
      ([action]) => data || action === 'exportSaved' || (page === 'saved' && action === 'exportRows'),
    )
    .map(([op, title, i]) => btn(op, title, i, 'bare'))
    .join('');
  target.hidden = !target.hidden;
}
function exportAll(type) {
  const old = page;
  page = 'overview';
  try {
    csv(type, tableRows(type));
  } finally {
    page = old;
  }
}
function modal(type) {
  const title = {
    newList: 'New URL list',
    rename: 'Rename list',
    deleteList: 'Delete this list?',
    import: 'Paste web URLs',
  }[type];
  const fieldHtml =
    type === 'deleteList'
      ? `<p>Delete “${e(currentList().name)}” and its ${currentList().items.length} saved URLs?</p>`
      : type === 'import'
        ? '<textarea id="entry" rows="6" aria-label="URLs" required placeholder="One URL per line"></textarea>'
        : `<input id="entry" required aria-label="List name" maxlength="60" placeholder="List name" value="${type === 'rename' ? e(currentList().name) : ''}">`;
  $('#shade').hidden = false;
  $('#shade').innerHTML =
    `<form id="formBox" data-kind="${type}" class="card fields"><h2>${title}</h2>${fieldHtml}<div class="actions">${btn('cancel', 'Cancel', '', 'white')}<button class="btn ${type === 'deleteList' ? 'danger' : 'primary'}" type="submit">${type === 'deleteList' ? 'Delete' : 'Save'}</button></div></form>`;
  $('#entry')?.focus();
}
function report(err) {
  toast(err?.message || 'Something changed. Try refreshing the audit.');
}
async function clipboard(text) {
  if (!text) return toast('Nothing to copy.');
  try {
    await navigator.clipboard.writeText(text);
  } catch {
    const t = document.createElement('textarea');
    t.value = text;
    document.body.append(t);
    t.select();
    const ok = document.execCommand('copy');
    t.remove();
    if (!ok) throw Error('Click the toolbar and try copying again.');
  }
  toast('Copied to clipboard');
}
async function doClick(action, val) {
  const f = filterState();
  switch (action) {
    case 'nav':
      return nav(val);
    case 'finding': {
      const c = analysis().checks.find((x) => x.label === val);
      if (!c) return;
      if (['headings', 'images', 'links'].includes(c.to)) {
        const basis = { text: '', kind: 'all', rel: 'all', state: 'all', limit: 75, unique: false };
        if (val === 'Image alt text' && c.level !== 'ok') basis.kind = 'missing';
        if (val === 'H1 heading') basis.kind = 'h1';
        if (val === 'Heading order' && c.level !== 'ok') basis.kind = 'issues';
        if (val === 'Link responses' && c.level !== 'ok') basis.state = 'broken';
        filters[c.to] = basis;
      }
      return nav(c.to);
    }
    case 'drawer':
      return $('#app').classList.toggle('drawer');
    case 'theme':
      await prefsSave({ theme: prefs.theme === 'dark' ? 'light' : 'dark' });
      return render();
    case 'bookmark':
      return saved() ? updateLists('remove', { url: tab.url }) : updateLists('save', { items: [tab] });
    case 'copy':
      return clipboard(val);
    case 'open':
      if (http(val)) return chrome.tabs.create({ url: http(val) });
      break;
    case 'refresh':
      return scan();
    case 'panel':
      await chrome.sidePanel.open({ windowId: tab.windowId });
      window.close();
      return;
    case 'reload':
      await chrome.tabs.reload(tab.id);
      if (!panel) window.close();
      return;
    case 'device':
      device = val;
      break;
    case 'edit':
      edit = edit ? null : { title: data.title, description: data.description };
      render();
      $('#editTitle')?.focus();
      return;
    case 'copyDraft':
      return clipboard(edit.title + '\n' + edit.description);
    case 'resetFilters':
      delete filters[page];
      break;
    case 'level':
      f.kind = f.kind === val ? 'all' : val;
      break;
    case 'linkKind':
      f.kind = val === 'nofollow' ? 'all' : val;
      f.rel = val === 'nofollow' ? val : 'all';
      break;
    case 'more':
      f.limit += 100;
      break;
    case 'locate':
      return highlight(false, val);
    case 'highlight':
      return highlight(true);
    case 'clearMark':
      await run(() => globalThis.waibaMark?.clear());
      data.highlight = '';
      break;
    case 'check':
      return startChecks();
    case 'stopCheck':
      checks = await msg('stop');
      clearTimeout(jobPoll);
      break;
    case 'copyList':
      if (page === 'images')
        return clipboard(
          activeImages()
            .map((x) => http(x.url))
            .filter(Boolean)
            .join('\n'),
        );
      return clipboard(
        (page === 'serp' ? tableRows('serp') : filtered())
          .map((x) => (page === 'headings' ? 'H' + x.level + '  ' + x.text : x.url || x.text))
          .join('\n'),
      );
    case 'rawNet':
      networkMode = 'request';
      return fetchRaw();
    case 'raw':
      return fetchRaw();
    case 'saveRaw':
      return download('raw-html.txt', source.text);
    case 'saveLive':
      return download('rendered-html.txt', source.live);
    case 'robots':
      return readRobots();
    case 'testMap':
      return checkMap(val);
    case 'social':
      socialType = val;
      break;
    case 'showImage':
      showAlt = true;
      break;
    case 'copySchema':
      return clipboard(schemas().markup(schemas().rows[Number(val)]));
    case 'schemaImage':
      return viewSchemaImage(schemas().rows[Number(val)]);
    case 'resetSchema':
      schemaType = '';
      schemaQuery = '';
      break;
    case 'toggleTypes': {
      const groups = $$('.schemaGroup'),
        want = groups.some((d) => !d.open);
      groups.forEach((d) => (d.open = want));
      return;
    }
    case 'viewImage':
      return viewPhoto(data.images[Number(val)], activeImages());
    case 'closePhoto':
      return closeViewer();
    case 'nextPhoto':
      return viewerStep(1);
    case 'previousPhoto':
      return viewerStep(-1);
    case 'zoomIn':
      return changeZoom('in');
    case 'zoomOut':
      return changeZoom('out');
    case 'actualSize':
      return changeZoom('actual');
    case 'fitPhoto':
      return changeZoom('fit');
    case 'locatePhoto':
      closeViewer();
      return highlight(false, val);
    case 'retryPhoto':
      return refreshViewer(true);
    case 'loadImages':
      return measureAll(data.images, true);
    case 'resetImages':
      imageFormat = '';
      sortBy = 'page';
      delete filters.images;
      break;
    case 'moreImages':
      mediaLimit += 40;
      break;
    case 'network':
      networkMode = val;
      if (val === 'public' && !source?.data) return fetchRaw();
      break;
    case 'serpView':
      serpView = val;
      break;
    case 'useIdea':
      $('#query').value = searchParams.q = val;
      $('#query').focus();
      return;
    case 'newList':
    case 'rename':
    case 'deleteList':
    case 'import':
      return modal(action);
    case 'cancel':
      $('#shade').hidden = true;
      return;
    case 'saveTab':
      if (!http(tab?.url)) return toast('Open a web page to save its URL.');
      return updateLists('save', { items: [tab] });
    case 'saveTabs':
      return updateLists('save', {
        items: (await chrome.tabs.query({ windowType: 'normal' }))
          .filter((t) => !t.incognito && http(t.url))
          .map(({ url, title }) => ({ url, title })),
      });
    case 'saveSerp':
      return saveResults();
    case 'remove':
      return updateLists('remove', { url: val });
    case 'applyUA':
    case 'resetUA':
      await msg('ua', {
        profile: action === 'resetUA' ? 'Default browser' : $('#profile').value,
        value: $('#custom').value,
      });
      uaDraft = undefined;
      toast('Tab reloading…');
      if (!panel) window.close();
      return;
    case 'export':
      return exportMenu();
    case 'exportRows':
      if (page === 'images') return imageExport(false);
      return csv(page, tableRows(page));
    case 'exportAudit':
      return csv('checks', tableRows('checks'));
    case 'exportSaved':
      return csv('saved', currentList().items);
    case 'exportImages':
      return imageExport(true);
    case 'exportLinks':
    case 'exportHeadings':
      return exportAll(action.slice(6).toLowerCase());
    case 'exportWhole':
      if (prefs.autoImages && page === 'images' && !(await measureAll(data.images))) return;
      return download(
        'audit.json',
        JSON.stringify(
          {
            capturedAt: data.capturedAt,
            page: { ...data, images: data.images.map((x) => ({ ...x, ...media.exportInfo(x) })) },
            schemaByType: schemas().groups.map((g) => ({
              type: g.name,
              items: g.rows.map((x) => ({
                item: x.id + 1,
                block: x.block + 1,
                path: x.path,
                title: x.title,
                images: x.images,
                format: x.format,
              })),
            })),
            analysis: analysis(),
            navigation: chain,
            linkChecks: results(),
            publicMetadata: source?.data,
            robotsStatus: robots?.status,
            sitemaps: maps,
          },
          null,
          2,
        ),
        'application/json',
      );
    default:
      return;
  }
  render();
}
document.addEventListener('click', (event) => {
  const hit = event.target.closest('button[data-do]');
  if (hit?.dataset.do !== 'export') closeMenu();
  if (
    panel &&
    $('#app').classList.contains('drawer') &&
    !event.target.closest('#sidebar') &&
    hit?.dataset.do !== 'drawer'
  ) {
    $('#app').classList.remove('drawer');
    return;
  }
  if (event.target === $('#shade')) {
    if (viewer) closeViewer();
    else $('#shade').hidden = true;
  }
  if (hit) doClick(hit.dataset.do, hit.dataset.val).catch(report);
});
document.addEventListener('input', (event) => {
  const { id, value } = event.target;
  if (id === 'filter') {
    filterState().text = value;
    filterState().limit = 75;
    if (page === 'images') {
      replaceImageList();
      requestImageList();
    } else $('#listing').innerHTML = listing();
  }
  if (id === 'schemaQuery') {
    schemaQuery = value;
    $('#schemaList').innerHTML = schemaList();
  }
  if (id === 'query') searchParams.q = value;
  if (id === 'editTitle' || id === 'editDesc') {
    edit[id === 'editTitle' ? 'title' : 'description'] = value;
    $('#snippet').innerHTML = snippet();
  }
});
document.addEventListener('change', (event) => {
  const { id, value, checked } = event.target;
  (async () => {
    if (['kind', 'rel', 'state', 'unique'].includes(id)) {
      filterState()[id] = id === 'unique' ? checked : value;
      filterState().limit = 75;
    } else if (['country', 'language', 'domain'].includes(id)) {
      searchParams[id] = value;
      await prefsSave({ [id]: value });
      return;
    } else if (id === 'imageFormat') imageFormat = value;
    else if (id === 'sortBy') sortBy = value;
    else if (id === 'schemaType') schemaType = value;
    else if (['inline', 'numbers', 'badge', 'previews', 'autoImages', 'dark'].includes(id)) {
      await prefsSave(id === 'dark' ? { theme: checked ? 'dark' : 'light' } : { [id]: checked });
    } else if (id === 'list') {
      await prefsSave({ list: value });
      delete filters.saved;
    } else if (id === 'bot') activeBot = value;
    else if (id === 'profile') uaDraft = value;
    else return;
    render();
  })().catch(report);
});
document.addEventListener('submit', (event) => {
  event.preventDefault();
  (async () => {
    if (event.target.id === 'queryForm') {
      const q = $('#query').value.trim();
      if (!q) return;
      await chrome.tabs.create({
        url: R.link(q, {
          country: $('#country').value,
          language: $('#language').value,
          domain: $('#domain').value,
        }),
      });
      return;
    }
    const op = event.target.dataset.kind,
      text = $('#entry')?.value.trim();
    if (op === 'import') {
      const items = text
        .split(/\s+/)
        .filter(http)
        .map((url) => ({ url, title: '' }));
      if (!items.length) return toast('Paste complete HTTP or HTTPS URLs.');
      await updateLists('save', { items });
    } else
      await updateLists({ deleteList: 'dropList', rename: 'renameList', newList: 'addList' }[op], {
        name: text,
      });
    $('#shade').hidden = true;
  })().catch(report);
});
document.addEventListener('keydown', (ev) => {
  if (ev.key === 'Escape') {
    closeMenu();
    $('#shade').hidden = true;
    $('#app').classList.remove('drawer');
  }
});
const views = {
  overview,
  content,
  checks: allChecks,
  compare,
  headings: collection,
  links: collection,
  images: imagesView,
  index: indexability,
  social,
  schema,
  http: network,
  performance: performancePage,
  serp,
  saved: savedPage,
  ua: userAgent,
  settings,
};
function render(top = false) {
  if (!working && !data && !['saved', 'serp', 'settings'].includes(page)) page = 'overview';
  document.documentElement.dataset.theme = prefs.theme;
  sidebar();
  bar();
  const main = $('#main'),
    before = main.scrollTop;
  if (working) main.innerHTML = empty('ScanSearch', 'Reading this page…', '');
  else if (!data && !['serp', 'saved', 'settings'].includes(page)) {
    main.innerHTML =
      head('Page audit') +
      section(
        '',
        empty(
          'AppWindow',
          'Open a regular web page',
          lastError ||
            'Chrome restricts access to this tab. Choose a website that starts with http or https.',
          btn('refresh', 'Retry', 'RefreshCw', 'white'),
        ),
      ) +
      `<div class="actions">${btn('nav', 'SERP tools', 'Search', 'soft', 'serp')}${btn('nav', 'Saved URLs', 'Bookmark', 'soft', 'saved')}</div>`;
  } else main.innerHTML = (views[page] || overview)();
  main.scrollTop = top ? 0 : before;
  if (!working && page === 'images' && data) requestImageList();
}
async function scan() {
  const v = ++version;
  imageReset();
  imageTimer = 0;
  clearTimeout(jobPoll);
  const [tabs, settings] = await Promise.all([
    chrome.tabs.query({ active: true, currentWindow: true }),
    chrome.storage.local.get(['lists', 'prefs']),
  ]);
  if (v !== version) return;
  const next = tabs[0] || {},
    changed = tab?.id !== next.id || tab?.url !== next.url;
  tab = next;
  prefs = { ...defaults, ...settings.prefs };
  lists = settings.lists?.length ? settings.lists : [defaultList()];
  if (changed) for (const k in filters) delete filters[k];
  if (changed) {
    searchParams = {};
    serpView = 'ideas';
    if (R.isGoogle(next.url) && (!panel || ['overview', 'serp'].includes(page))) page = 'serp';
    else if (!R.isGoogle(next.url) && page === 'serp' && panel) page = 'overview';
  }
  working = true;
  lastError = '';
  source = robots = edit = uaDraft = null;
  maps = [];
  showAlt = false;
  checks = {};
  agent = data = null;
  chain = [];
  networkMode = 'actual';
  render(true);
  try {
    if (
      !http(tab.url) ||
      /^(?:chromewebstore\.google\.com|chrome\.google\.com)$/.test(new URL(tab.url).hostname)
    )
      throw Error('restricted');
    const target = { tabId: tab.id },
      isGoogle = R.isGoogle(tab.url);
    const files = ['meta.js', 'highlight.js', ...(isGoogle ? ['regions.js', 'search.js'] : [])];
    await chrome.scripting.executeScript({ target, files });
    const [r, state, stored] = await Promise.all([
      chrome.scripting.executeScript({ target, files: ['inspect.js'] }),
      msg('read'),
      msg('status'),
    ]);
    if (v !== version) return;
    data = r[0]?.result;
    if (!data?.page) throw Error('No page data returned.');
    media = createImageReader(data.page, run, imageUpdates);
    data.capturedAt = new Date().toISOString();
    if (changed && data.serp) {
      if (data.serp.language) searchParams.language = data.serp.language.toLowerCase();
      if (data.serp.country) searchParams.country = data.serp.country.toLowerCase();
    }
    if (base(state.nav?.url) === base(data.page)) chain = state.nav?.chain || [];
    agent = state.agent;
    checks = stored.page === data.page ? stored : {};
    if (checks.active) jobPoll = setTimeout(() => poll().catch(report), 600);
  } catch (err) {
    if (v !== version) return;
    data = null;
    lastError =
      err.message === 'restricted'
        ? 'Chrome restricts extensions on internal tabs and the Chrome Web Store. Open a website to inspect it.'
        : 'Could not read this page. Check the extension’s site access and reload the website. ' +
          err.message;
  }
  working = false;
  render(true);
}
let debounce;
function soon() {
  clearTimeout(debounce);
  debounce = setTimeout(() => scan().catch(report), 180);
}
if (panel) {
  chrome.tabs.onActivated.addListener((t) => {
    if (!tab || t.windowId === tab.windowId) soon();
  });
  chrome.tabs.onUpdated.addListener((id, info) => {
    if (id === tab?.id && (info.status === 'complete' || info.url)) soon();
  });
  chrome.storage.onChanged.addListener((change, area) => {
    if (area !== 'local') return;
    if (change.lists?.newValue) lists = change.lists.newValue;
    if (change.prefs?.newValue) prefs = { ...defaults, ...change.prefs.newValue };
    sidebar();
    bar();
    if (page === 'saved') render();
  });
}
scan().catch((err) => {
  working = false;
  lastError = err.message;
  render();
});
