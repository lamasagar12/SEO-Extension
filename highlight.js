(() => {
  const w = globalThis;
  if (w.waibaHighlight) return;
  let timer;
  w.waibaHighlight = (group, ids, bulk, expected) => {
    if (location.href !== expected) return { error: 'Page changed. Refresh the audit.' };
    const nodes = ids.map((id) => w.waibaElements?.[group]?.[id]).filter((el) => el?.isConnected);
    w.waibaMark?.clear();
    if (!nodes.length)
      return group ? { error: 'Element has changed. Refresh the audit.' } : { count: 0 };
    const name = 'data-waiba-' + crypto.randomUUID().slice(0, 8);
    const style = new CSSStyleSheet();
    style.replaceSync(
      `[${name}]{outline:3px solid ${bulk ? '#f59e0b' : '#315cfa'} !important;outline-offset:3px!important;box-shadow:0 0 0 5px ${bulk ? '#ffdf7e85' : '#80a4ff66'}!important;background-color:${bulk ? '#ffe58469' : '#75b1ff38'}!important}`,
    );
    document.adoptedStyleSheets = [...document.adoptedStyleSheets, style];
    let visible = 0;
    for (const el of nodes) {
      el.setAttribute(name, '');
      if (el.getClientRects().length) visible++;
    }
    const host = document.createElement('div');
    host.style.cssText =
      'all:initial!important;position:fixed!important;bottom:18px!important;left:50%!important;transform:translateX(-50%)!important;z-index:2147483647!important;';
    const shadow = host.attachShadow({ mode: 'closed' });
    const btn = document.createElement('button');
    btn.style.cssText =
      'border:none;padding:11px 16px;background:#162038;font:600 13px Arial;color:white;border-radius:12px;box-shadow:0 4px 22px #141f414d;cursor:pointer;white-space:nowrap;';
    btn.textContent = `Waiba   ·   ${visible ? (bulk ? visible + ' ' + group + ' highlighted' : group.slice(0, -1) + ' located') : 'Hidden on this page'}     ×`;
    btn.title = 'Clear highlights';
    shadow.append(btn);
    document.documentElement.append(host);
    const clear = () => {
      clearTimeout(timer);
      host.remove();
      document.adoptedStyleSheets = document.adoptedStyleSheets.filter((s) => s !== style);
      nodes.forEach((n) => n.removeAttribute(name));
      w.waibaMark = null;
    };
    w.waibaMark = { key: bulk ? group : '', clear };
    btn.addEventListener('click', clear);
    if (!bulk) {
      if (visible) nodes[0].scrollIntoView({ behavior: 'smooth', block: 'center', inline: 'nearest' });
      timer = setTimeout(clear, 4300);
    }
    return { count: visible };
  };
})();
