import './regions.js';
import { base, http, safeProbe, addTo, defaultList, profiles } from './common.js';

const session = chrome.storage.session,
  local = chrome.storage.local;
/** @type {chrome.webRequest.RequestFilter} */
const main = { urls: ['http://*/*', 'https://*/*'], types: ['main_frame'] };
const pending = new Map(),
  jobs = new Map();
const navKey = (id) => 'nav:' + id,
  checkKey = (id) => 'checks:' + id,
  uaKey = (id) => 'agent:' + id;
const enqueue = (key, task) => {
  const run = (pending.get(key) || Promise.resolve()).then(task, task);
  pending.set(key, run);
  const clear = () => {
    if (pending.get(key) === run) pending.delete(key);
  };
  run.then(clear, clear);
  return run;
};
const cleanHeaders = (h) =>
  (h || [])
    .filter(
      (x) =>
        !/(?:cookie|authenticat|authorization|token|secret|api[-_]?key|^x-csrf|^x-xsrf)/i.test(x.name),
    )
    .map((x) => [x.name, String(x.value || '').slice(0, 12000)]);
const change = (id, modify) => {
  if (id < 0) return;
  const key = navKey(id);
  return enqueue(key, async () => {
    const info = (await session.get(key))[key] || { chain: [], staged: [] };
    modify(info);
    await session.set({ [key]: info });
  });
};
function capture(d, next) {
  change(d.tabId, (state) => {
    if (state.req !== d.requestId) {
      state.staged = [];
      state.req = d.requestId;
    }
    const row = {
      url: d.url,
      code: d.statusCode,
      line: d.statusLine,
      headers: cleanHeaders(d.responseHeaders),
      time: d.timeStamp,
      next,
    };
    if (state.staged.at(-1)?.url === row.url) state.staged.pop();
    state.staged.push(row);
    state.staged = state.staged.slice(-24);
  });
}
chrome.webRequest.onBeforeRedirect.addListener((d) => capture(d, d.redirectUrl), main, [
  'responseHeaders',
]);
chrome.webRequest.onHeadersReceived.addListener(
  (d) => {
    if (![301, 302, 303, 307, 308].includes(d.statusCode)) capture(d, '');
  },
  main,
  ['responseHeaders'],
);
chrome.webNavigation.onCommitted.addListener((d) => {
  if (d.frameId !== 0 || d.tabId < 0) return;
  stopJob(d.tabId);
  session.remove(checkKey(d.tabId));
  if (!http(d.url)) {
    enqueue(navKey(d.tabId), () => session.remove(navKey(d.tabId)));
    return;
  }
  change(d.tabId, (state) => {
    let seq = state.staged || [];
    if (base(seq.at(-1)?.url) !== base(d.url))
      seq = [{ url: d.url, code: 0, headers: [], time: d.timeStamp }];
    if (d.transitionQualifiers?.includes('client_redirect') && state.chain.length) {
      state.chain.at(-1).client = seq[0].url;
      seq = [...state.chain, ...seq];
    }
    state.chain = seq.slice(-30);
    state.staged = [];
    state.req = '';
    state.url = d.url;
  });
});
chrome.webNavigation.onHistoryStateUpdated.addListener((d) => {
  if (d.frameId !== 0 || !http(d.url)) return;
  if (globalThis.waibaRegions.isGoogle(d.url)) inline({ id: d.tabId, url: d.url });
  change(d.tabId, (state) => {
    state.url = d.url;
  });
});
const ruleId = (id) => id + 1;
async function ua(id, profile, value, reload) {
  const name =
    profile === 'Custom' ? 'Custom' : Object.hasOwn(profiles, profile) ? profile : 'Default browser';
  const str = name === 'Custom' ? String(value || '').trim() : profiles[name];
  if (name !== 'Default browser' && !/^[\x20-\x7E]{4,640}$/.test(str))
    throw Error('Use 4–640 printable characters for the user agent.');
  /** @type {chrome.declarativeNetRequest.Rule} */
  const rule = {
    id: ruleId(id),
    priority: 1,
    action: {
      type: 'modifyHeaders',
      requestHeaders: [{ header: 'user-agent', operation: 'set', value: str }],
    },
    condition: {
      tabIds: [id],
      regexFilter: '^https?://',
      resourceTypes: [
        'main_frame',
        'sub_frame',
        'stylesheet',
        'script',
        'image',
        'font',
        'media',
        'xmlhttprequest',
        'other',
      ],
    },
  };
  await chrome.declarativeNetRequest.updateSessionRules({
    removeRuleIds: [ruleId(id)],
    addRules: str ? [rule] : [],
  });
  if (str) await session.set({ [uaKey(id)]: { name, value: str } });
  else await session.remove(uaKey(id));
  await badge(id);
  if (reload) await chrome.tabs.reload(id, { bypassCache: true });
}
async function badge(tabId) {
  try {
    const a = (await session.get(uaKey(tabId)))[uaKey(tabId)];
    const { prefs } = await local.get('prefs');
    const data = (await session.get(navKey(tabId)))[navKey(tabId)]?.chain || [];
    const code = data.at(-1)?.code;
    const text = a
      ? 'UA'
      : prefs?.badge === false
        ? ''
        : code >= 400
          ? String(code)
          : data.length > 1
            ? '↪' + (data.length - 1)
            : '';
    await chrome.action.setBadgeBackgroundColor({
      tabId,
      color: a ? '#5e51bb' : code >= 400 ? '#be3651' : '#305cf5',
    });
    await chrome.action.setBadgeText({ tabId, text });
  } catch {}
}
async function inline(tab) {
  if (!tab?.id || !globalThis.waibaRegions.isGoogle(tab.url)) return;
  try {
    await chrome.scripting.executeScript({
      target: { tabId: tab.id },
      files: ['regions.js', 'search.js', 'auto.js'],
    });
  } catch {}
}
// The manifest starts the panel on normal searches. Also handle single-page navigation,
// restored tabs, existing results pages at install and less common country domains.
chrome.tabs.onUpdated.addListener((id, change, tab) => {
  if (change.status === 'complete') badge(id);
  if (change.status === 'complete' || change.url) inline(tab);
});
async function mountExisting() {
  for (const tab of await chrome.tabs.query({})) if (!tab.discarded) inline(tab);
}
chrome.runtime.onInstalled?.addListener(async (detail) => {
  if (detail.previousVersion === '1.0.0') {
    const { prefs = {} } = await local.get('prefs');
    await local.set({ prefs: { ...prefs, inline: true } });
  }
  await mountExisting();
});
chrome.runtime.onStartup?.addListener(mountExisting);
chrome.storage.onChanged.addListener((changes, area) => {
  if (area !== 'local' || (!changes.prefs && !changes.lists)) return;
  const old = changes.prefs?.oldValue || {},
    now = changes.prefs?.newValue || {};
  const reset =
    Boolean(changes.lists) ||
    ['inline', 'numbers', 'country', 'language', 'domain', 'list'].some((k) => old[k] !== now[k]);
  if (reset || old.badge !== now.badge)
    chrome.tabs.query({}).then((tabs) => {
      for (const tab of tabs) {
        if (reset) inline(tab);
        if (old.badge !== now.badge) badge(tab.id);
      }
    });
});
chrome.commands.onCommand.addListener((name, tab) => {
  if (name === 'open-panel' && tab?.windowId >= 0)
    chrome.sidePanel.open({ windowId: tab.windowId }).catch(() => {});
});
chrome.tabs.onRemoved.addListener((id) => {
  stopJob(id);
  enqueue(navKey(id), () => session.remove([navKey(id), checkKey(id), uaKey(id)]));
  chrome.declarativeNetRequest.updateSessionRules({ removeRuleIds: [ruleId(id)] }).catch(() => {});
});

// Explicit public link checks. No cookies, credentials or referrer. Four requests at most.
const tests = new Map(),
  requestMap = new Map();
chrome.webRequest.onBeforeRedirect.addListener(
  (d) => {
    if (d.initiator !== chrome.runtime.getURL('').slice(0, -1)) return;
    const rows = requestMap.get(d.requestId) || tests.get(base(d.url));
    if (rows) {
      rows.push({ url: d.url, code: d.statusCode, next: d.redirectUrl });
      requestMap.set(d.requestId, rows);
    }
  },
  { urls: main.urls, types: ['xmlhttprequest'] },
);
for (const event of ['onCompleted', 'onErrorOccurred'])
  chrome.webRequest[event].addListener((d) => requestMap.delete(d.requestId), {
    urls: main.urls,
    types: ['xmlhttprequest'],
  });
async function probe(url, cancel) {
  const hops = [];
  tests.set(url, hops);
  try {
    const send = (method) =>
      fetch(url, {
        method,
        credentials: 'omit',
        cache: 'no-store',
        redirect: 'follow',
        referrerPolicy: 'no-referrer',
        signal: AbortSignal.any([cancel, AbortSignal.timeout(11000)]),
      });
    let res = await send('HEAD');
    if ([400, 403, 404, 405, 406, 410, 501].includes(res.status)) {
      hops.length = 0;
      res = await send('GET');
      res.body?.cancel().catch(() => {});
    }
    return { code: res.status, final: res.url, redirect: res.redirected, hops };
  } catch (e) {
    return {
      code: 0,
      error: cancel.aborted
        ? 'Stopped'
        : e.name === 'TimeoutError'
          ? 'Timeout'
          : 'Unreachable or blocked',
      hops,
    };
  } finally {
    tests.delete(url);
  }
}
function stopJob(id) {
  const j = jobs.get(id);
  if (j) {
    jobs.delete(id);
    j.controller.abort();
  }
}
async function runJob(id, page, values) {
  stopJob(id);
  const urls = [...new Set(values.map((v) => base(http(v))).filter(safeProbe))];
  if (!urls.length) throw Error('No eligible HTTP links in this view.');
  const key = checkKey(id),
    controller = new AbortController();
  const prev = (await session.get(key))[key];
  const state = {
    page,
    active: true,
    total: urls.length,
    done: 0,
    results: prev?.page === page ? prev.results : {},
  };
  const job = { state, controller };
  jobs.set(id, job);
  const persist = () =>
    enqueue(key, () => (jobs.get(id) === job ? session.set({ [key]: state }) : null));
  await persist();
  let next = 0;
  async function thread() {
    while (next < urls.length && !controller.signal.aborted) {
      const url = urls[next++],
        result = await probe(url, controller.signal);
      if (controller.signal.aborted) return;
      state.results[url] = result;
      state.done++;
      if (state.done % 12 === 0) await persist();
    }
  }
  Promise.all(Array.from({ length: 4 }, thread))
    .then(async () => {
      if (jobs.get(id) !== job) return;
      state.active = false;
      await persist();
      if (jobs.get(id) === job) jobs.delete(id);
    })
    .catch(() => stopJob(id));
  return state;
}
async function listControl(m) {
  return enqueue('lists', async () => {
    const { lists = [defaultList()] } = await local.get('lists');
    let list = lists.find((x) => x.id === m.id),
      count = 0;
    if (m.op === 'addList') {
      if (!String(m.name || '').trim()) throw Error('Enter a list name.');
      list = { id: crypto.randomUUID(), name: m.name.trim().slice(0, 60), items: [] };
      lists.push(list);
    } else if (!list) throw Error('List changed. Reopen the toolbar.');
    else if (m.op === 'dropList') {
      lists.splice(lists.indexOf(list), 1);
      if (!lists.length) lists.push(defaultList());
      list = lists[0];
    } else if (m.op === 'remove') list.items = list.items.filter((i) => i.url !== m.url);
    else if (m.op === 'renameList') {
      if (!m.name?.trim()) throw Error('Enter a list name.');
      list.name = m.name.trim().slice(0, 60);
    } else count = addTo(list, m.items);
    await local.set({ lists });
    return { lists, id: list.id, count };
  });
}
async function handle(m, sender) {
  if (sender.id !== chrome.runtime.id) throw Error('Unknown caller.');
  if (m.op === 'serpSave' && globalThis.waibaRegions.isGoogle(sender.url)) {
    const r = await listControl(m);
    return { count: r.count };
  }
  if (!sender.url?.startsWith(chrome.runtime.getURL(''))) throw Error('Use the toolbar.');
  if (['save', 'remove', 'addList', 'dropList', 'renameList'].includes(m.op)) return listControl(m);
  const id = m.tab;
  if (!Number.isInteger(id) || id < 0) throw Error('Tab unavailable.');
  const key = checkKey(id);
  if (m.op === 'read') {
    await pending.get(navKey(id));
    const record = await session.get([navKey(id), uaKey(id)]);
    return { nav: record[navKey(id)], agent: record[uaKey(id)] };
  }
  if (m.op === 'ua') {
    await ua(id, m.profile, m.value, true);
    return { ok: true };
  }
  if (m.op === 'start') return runJob(id, m.page, m.urls);
  if (m.op === 'stop') {
    const j = jobs.get(id);
    if (j) {
      j.state.active = false;
      stopJob(id);
      await session.set({ [key]: j.state });
    }
  }
  if (m.op === 'status' || m.op === 'stop')
    return jobs.get(id)?.state || { ...(await session.get(key))[key], active: false };
  throw Error('Unsupported action.');
}
chrome.runtime.onMessage.addListener((m, sender, reply) => {
  handle(m, sender).then(reply, (e) => reply({ error: e.message }));
  return true;
});
