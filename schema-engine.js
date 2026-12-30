// Individual nodes are indexed once. A multi-typed node can occur in several groups.
// Keep the original value and the effective JSON-LD context for per-item copy and exports.
export function compactType(value) {
  return typeof value === 'string'
    ? value
        .trim()
        .replace(/^https?:\/\/(?:www\.)?schema\.org[\/#]|^schema:/i, '')
        .replace(/\/$/, '')
    : '';
}
function label(x) {
  if (typeof x === 'string') return x.trim();
  if (Array.isArray(x)) return label(x[0]);
  if (x && typeof x['@value'] === 'string') return x['@value'].trim();
  return '';
}
function contexts(parent, local) {
  if (local === undefined) return parent;
  if (!parent || local === null) return local;
  return [parent, local].flat();
}
function titleOf(x) {
  return (
    ['name', 'headline', 'alternateName', 'text', '@id', 'url', 'description']
      .map((k) => label(x[k]))
      .find(Boolean)
      ?.slice(0, 300) || ''
  );
}
export function indexSchemas(blocks, baseURL) {
  const rows = [],
    groups = new Map(),
    refs = new Map();
  function add(index, types, title, path, value, context, status = 'ok') {
    const block = blocks[index],
      id = rows.length;
    const names = Array.from(new Set(types.map(compactType).filter(Boolean)));
    if (!names.length)
      names.push(status === 'error' ? 'Invalid JSON' : status === 'trim' ? 'Large source' : 'No type');
    const item = {
      id,
      block: index,
      types: names,
      format: block.format,
      title,
      path,
      value,
      context,
      status,
      error: block.error || '',
    };
    rows.push(item);
    for (const name of names) {
      if (!groups.has(name)) groups.set(name, { name, rows: [] });
      groups.get(name).rows.push(item);
    }
  }
  blocks.forEach((block, i) => {
    if (block.format !== 'JSON-LD') {
      add(
        i,
        block.types,
        block.title || '',
        block.format + ' element',
        null,
        null,
        block.trimmed ? 'trim' : 'ok',
      );
      return;
    }
    if (block.error || block.trimmed) {
      add(
        i,
        [],
        block.error || 'Source is too large to split',
        'root',
        null,
        null,
        block.error ? 'error' : 'trim',
      );
      return;
    }
    let root;
    try {
      root = JSON.parse(block.raw);
    } catch (e) {
      add(i, [], e.message, 'root', null, null, 'error');
      return;
    }
    const stack = [{ node: root, path: '$', context: undefined, top: true }];
    const prev = rows.length;
    while (stack.length) {
      const { node, path, context, top } = stack.pop();
      if (!node || typeof node !== 'object') continue;
      if (Array.isArray(node)) {
        for (let j = node.length - 1; j >= 0; j--)
          stack.push({ node: node[j], path: path + '[' + j + ']', context, top });
        continue;
      }
      const ctx = contexts(context, node['@context']);
      if (
        typeof node['@id'] === 'string' &&
        Object.keys(node).some((k) => !['@id', '@context'].includes(k))
      )
        refs.set(node['@id'], node);
      const types = [node['@type']].flat().filter((t) => typeof t === 'string' && t.trim());
      if (types.length || (top && !Object.hasOwn(node, '@graph'))) {
        add(i, types, titleOf(node), path, node, ctx, types.length ? 'ok' : 'untyped');
      }
      for (const [key, value] of Object.entries(node).reverse()) {
        if (['@context', '@type', '@id'].includes(key) || !value || typeof value !== 'object') continue;
        stack.push({
          node: value,
          path: path + '.' + key,
          context: ctx,
          top: key === '@graph' || key === '@included',
        });
      }
    }
    if (prev === rows.length) add(i, [], '', 'root', null, null, 'untyped');
  });
  function urlsFor(item) {
    const result = new Set(),
      visited = new Set();
    const resolve = (v, depth = 0) => {
      if (!v || depth > 7 || result.size >= 30) return;
      if (typeof v === 'string') {
        if (refs.has(v)) return resolve(refs.get(v), depth + 1);
        if (!v.trim() || v.startsWith('#') || v.startsWith('_:')) return;
        try {
          const u = new URL(v, baseURL);
          if (/^https?:$/.test(u.protocol) && !u.username && !u.password) result.add(u.href);
        } catch {}
      } else if (Array.isArray(v)) {
        for (const value of v) resolve(value, depth + 1);
      } else if (typeof v === 'object' && !visited.has(v)) {
        visited.add(v);
        const source = v.contentUrl || v.url || v.thumbnailUrl;
        if (source) resolve(source, depth + 1);
        else if (v['@id']) resolve(v['@id'], depth + 1);
      }
    };
    const x = item.value;
    if (x) {
      if (item.types.includes('ImageObject')) resolve(x.contentUrl || x.url || x.thumbnailUrl);
      for (const k of ['image', 'logo', 'thumbnailUrl', 'primaryImageOfPage', 'photo', 'thumbnail'])
        resolve(x[k]);
    }
    return [...result];
  }
  function markup(item, pretty = true) {
    if (item.value === null || item.format !== 'JSON-LD') return blocks[item.block].raw;
    const value = item.context === undefined ? item.value : { '@context': item.context, ...item.value };
    if (item.context !== undefined) value['@context'] = item.context;
    try {
      return JSON.stringify(value, null, pretty ? 2 : 0);
    } catch {
      return blocks[item.block].raw;
    }
  }
  for (const item of rows) item.images = urlsFor(item);
  return { groups: [...groups.values()], rows, markup, blocks };
}
