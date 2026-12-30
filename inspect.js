(async () => {
  const w = globalThis;
  const clean = (s) =>
    String(s || '')
      .replace(/\s+/g, ' ')
      .trim();
  const all = (selector) => [...document.querySelectorAll(selector)];
  if (w.waibaSearch && w.waibaRegions.isGoogle(location.href)) w.waibaSearch.mount().catch(() => {});
  const info = globalThis.waibaRead(document, location.href, true);
  const elements = {
    headings: all('h1,h2,h3,h4,h5,h6'),
    links: all('a[href],area[href]'),
    images: all('img'),
  };
  w.waibaElements = elements;
  info.links = elements.links.map((el, id) => {
    const raw = el.getAttribute('href'),
      rel = clean(el.getAttribute('rel')).toLowerCase();
    let url;
    try {
      url = new URL(raw, document.baseURI);
    } catch {}
    const anchor = url?.hash && url.href.split('#')[0] === location.href.split('#')[0];
    const img = el.querySelector('img');
    let targetExists = null;
    if (anchor) {
      let value = url.hash.slice(1).split(':~:')[0];
      try {
        value = decodeURIComponent(value);
      } catch {}
      targetExists =
        !value ||
        value === 'top' ||
        !!(document.getElementById(value) || document.getElementsByName(value).length);
    }
    const kind = !url
      ? 'invalid'
      : anchor
        ? 'anchor'
        : !/^https?:$/.test(url.protocol)
          ? url.protocol.replace(':', '')
          : url.hostname === location.hostname
            ? 'internal'
            : 'external';
    return {
      id,
      url: (url?.href || raw).slice(0, 8192),
      raw: raw.slice(0, 8192),
      kind,
      rel,
      text: clean(el.textContent || el.getAttribute('aria-label') || img?.alt || el.title).slice(
        0,
        1500,
      ),
      target: el.getAttribute('target') || '',
      image: !!img,
      title: el.getAttribute('title') || '',
      hidden: el.getClientRects().length === 0,
      targetExists,
    };
  });
  const imageTimings = new Map(
    performance
      .getEntriesByType('resource')
      .filter(
        (t) => t.initiatorType === 'img' || t.initiatorType === 'image' || t.initiatorType === 'link',
      )
      .map((t) => [t.name.split('#')[0], t]),
  );
  function bestCandidate(value) {
    const candidates = String(value || '')
      .split(',')
      .map((x) => x.trim().split(/\s+/))
      .filter((x) => x[0] && !x[0].startsWith('data:'));
    candidates.sort((a, b) => (parseFloat(b[1]) || 1) - (parseFloat(a[1]) || 1));
    return candidates[0]?.[0] || '';
  }
  info.images = elements.images.map((img, id) => {
    const attr = (name) => img.getAttribute(name)?.trim() || '';
    const displayed = img.currentSrc || attr('src');
    const lazy =
      attr('data-src') ||
      attr('data-lazy-src') ||
      attr('data-original') ||
      attr('data-original-src') ||
      attr('data-url') ||
      bestCandidate(
        attr('data-srcset') ||
          attr('data-lazy-srcset') ||
          img.closest('picture')?.querySelector('source[data-srcset]')?.getAttribute('data-srcset'),
      );
    const placeholder =
      !displayed ||
      /^data:/i.test(displayed) ||
      /(?:^|[\/_.-])(?:blank|placeholder|transparent|spacer|lazyload)(?:[_.-]|$)/i.test(displayed) ||
      (img.naturalWidth > 0 && img.naturalWidth <= 2);
    const useLazy = !!(lazy && placeholder);
    let url = useLazy ? lazy : displayed || bestCandidate(attr('srcset')) || lazy;
    if (url)
      try {
        url = new URL(url, document.baseURI).href;
      } catch {}
    const entry = imageTimings.get(url.split('#')[0]);
    const embedded = /^data:/i.test(url),
      blob = /^blob:/i.test(url);
    const pageBytes =
      !useLazy && img.naturalWidth && entry?.decodedBodySize > 0 ? entry.decodedBodySize : null;
    return {
      id,
      url: embedded ? '[Embedded image]' : blob ? '[Page blob]' : url.slice(0, 8192),
      embedded,
      blob,
      source: embedded
        ? 'Inline data'
        : blob
          ? 'Page blob'
          : useLazy
            ? 'Lazy source'
            : img.currentSrc && (attr('srcset') || img.closest('picture'))
              ? 'Responsive'
              : 'Image URL',
      pageBytes,
      pageType: entry?.contentType || (embedded ? url.slice(5, 80).split(/[;,]/)[0] : ''),
      alt: img.getAttribute('alt'),
      title: img.getAttribute('title') || '',
      width: useLazy ? 0 : img.naturalWidth,
      height: useLazy ? 0 : img.naturalHeight,
      displayWidth: img.width,
      displayHeight: img.height,
      loading: img.loading,
      state: !url
        ? 'no source'
        : useLazy
          ? 'unloaded'
          : img.naturalWidth
            ? 'loaded'
            : !img.complete
              ? 'pending'
              : img.loading === 'lazy'
                ? 'unloaded'
                : 'failed',
      hidden: img.getClientRects().length === 0,
    };
  });
  info.userAgent = navigator.userAgent;
  info.serp = w.waibaRegions?.isGoogle(location.href) ? w.waibaSearch?.read() || null : null;
  info.highlight = w.waibaMark?.key || '';
  const timing = performance.getEntriesByType('navigation')[0] || {};
  const resources = performance.getEntriesByType('resource');
  const perf = {
    ttfb: timing.responseStart,
    dom: timing.domContentLoadedEventEnd,
    load: timing.loadEventEnd,
    dns: timing.domainLookupEnd - timing.domainLookupStart,
    connect: timing.connectEnd - timing.connectStart,
    download: timing.responseEnd - timing.responseStart,
    redirect: timing.redirectEnd - timing.redirectStart,
    transfer: timing.transferSize || 0,
    protocol: timing.nextHopProtocol,
    redirectCount: timing.redirectCount,
    fcp: performance.getEntriesByName('first-contentful-paint')[0]?.startTime,
    resources: resources.length,
    groups: {},
  };
  info.http = timing.responseStatus || 0;
  for (const resource of resources) {
    const name = resource.initiatorType || 'other';
    if (!Object.hasOwn(perf.groups, name)) perf.groups[name] = { count: 0, size: 0 };
    perf.groups[name].count++;
    perf.groups[name].size += resource.transferSize || 0;
    perf.transfer += resource.transferSize || 0;
  }
  const obs = [],
    shifts = [];
  for (const type of ['largest-contentful-paint', 'layout-shift', 'event']) {
    if (!PerformanceObserver.supportedEntryTypes.includes(type)) continue;
    if (type === 'layout-shift') perf.cls = 0;
    if (type === 'event') perf.interaction = 0;
    try {
      const observer = new PerformanceObserver((list) => {
        for (const x of list.getEntries()) {
          if (type === 'largest-contentful-paint') perf.lcp = x.startTime;
          if (type === 'layout-shift' && !x.hadRecentInput) shifts.push(x);
          if (type === 'event' && x.interactionId)
            perf.interaction = Math.max(perf.interaction, x.duration);
        }
      });
      observer.observe({ type, buffered: true, ...(type === 'event' ? { durationThreshold: 40 } : {}) });
      obs.push(observer);
    } catch {}
  }
  await new Promise((done) => setTimeout(done, 60));
  obs.forEach((o) => o.disconnect());
  let first = -Infinity,
    last = -Infinity,
    total = 0;
  for (const x of shifts) {
    if (x.startTime - last >= 1000 || x.startTime - first >= 5000) {
      total = 0;
      first = x.startTime;
    }
    total += x.value;
    last = x.startTime;
    perf.cls = Math.max(perf.cls, total);
  }
  info.perf = perf;
  return info;
})();
