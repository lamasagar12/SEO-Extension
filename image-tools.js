import { http, safeProbe } from './common.js';

const MiB = 1024 ** 2,
  fileLimit = 24 * MiB;
const names = {
  jpeg: 'JPEG',
  jpg: 'JPEG',
  pjpeg: 'JPEG',
  jfif: 'JPEG',
  png: 'PNG',
  'x-png': 'PNG',
  apng: 'APNG',
  gif: 'GIF',
  webp: 'WebP',
  avif: 'AVIF',
  jxl: 'JXL',
  heic: 'HEIC',
  heif: 'HEIF',
  'svg+xml': 'SVG',
  svg: 'SVG',
  bmp: 'BMP',
  ico: 'ICO',
  'x-icon': 'ICO',
  'vnd.microsoft.icon': 'ICO',
  tiff: 'TIFF',
  tif: 'TIFF',
};
const mimeFor = {
  JPEG: 'image/jpeg',
  PNG: 'image/png',
  APNG: 'image/apng',
  GIF: 'image/gif',
  WebP: 'image/webp',
  AVIF: 'image/avif',
  SVG: 'image/svg+xml',
  BMP: 'image/bmp',
  ICO: 'image/x-icon',
  TIFF: 'image/tiff',
  HEIC: 'image/heic',
  HEIF: 'image/heif',
  JXL: 'image/jxl',
};
const lookup = (k) => (Object.hasOwn(names, k) ? names[k] : '');
const getMime = (t) =>
  String(t || '')
    .toLowerCase()
    .split(';')[0]
    .trim();
const fromMime = (m) => (getMime(m).startsWith('image/') ? lookup(getMime(m).slice(6)) : '');
export function fileName(image) {
  if (image.embedded) return 'Embedded image';
  if (image.blob) return 'In-page image';
  try {
    const u = new URL(image.url),
      name = u.pathname.split('/').pop() || u.hostname;
    try {
      return decodeURIComponent(name);
    } catch {
      return name;
    }
  } catch {
    return 'No image source';
  }
}
export function fileSize(value) {
  if (!Number.isFinite(value)) return 'Unknown size';
  if (value < 1024) return value.toLocaleString('en-US') + ' B';
  const scale = value < MiB ? 1024 : MiB;
  return (
    (value / scale).toLocaleString('en-US', { maximumFractionDigits: value < MiB ? 1 : 2 }) +
    (scale === 1024 ? ' KB' : ' MB')
  );
}
// Inspect the actual response before accepting its MIME type or a filename hint.
export async function detectFormat(blob) {
  const a = new Uint8Array(await blob.slice(0, 1024).arrayBuffer());
  const sig = String.fromCharCode(...a);
  if (sig.startsWith('\x89PNG\r\n\x1a\n')) return sig.includes('acTL') ? 'APNG' : 'PNG';
  if (sig.startsWith('\xff\xd8\xff')) return 'JPEG';
  if (/^GIF8[79]a/.test(sig)) return 'GIF';
  if (sig.startsWith('RIFF') && sig.slice(8, 12) === 'WEBP') return 'WebP';
  if (sig.slice(4, 8) === 'ftyp') {
    const brands = sig.slice(8, 80);
    if (/avif|avis/.test(brands)) return 'AVIF';
    if (/heic|heix/.test(brands)) return 'HEIC';
    if (/heif|mif1/.test(brands)) return 'HEIF';
  }
  if (sig.startsWith('BM')) return 'BMP';
  if (sig.startsWith('\0\0\x01\0')) return 'ICO';
  if (sig.startsWith('II*\0') || sig.startsWith('MM\0*')) return 'TIFF';
  if (sig.startsWith('\xff\x0a') || sig.slice(4, 8) === 'JXL ') return 'JXL';
  const xml = new TextDecoder().decode(a).trimStart();
  if (/^<(?:!doctype\s+html|html|head|body)\b/i.test(xml)) return '';
  if (/<svg(?:\s|>)/i.test(xml)) return 'SVG';
  return null;
}
function initial(image) {
  const guess = lookup(fileName(image).split('.').pop().toLowerCase());
  const format = fromMime(image.pageType);
  return {
    format: format || guess || '',
    formatSource: format ? 'Page MIME type' : guess ? 'Filename hint' : '',
    bytes: image.pageBytes ?? null,
    sizeSource: image.pageBytes ? 'Page resource' : '',
    width: image.width || 0,
    height: image.height || 0,
    status: 'idle',
    preview: '',
    error: '',
    mime: getMime(image.pageType),
    measured: false,
  };
}
async function downloadImage(url, signal) {
  const res = await fetch(url, {
    credentials: 'omit',
    referrerPolicy: 'no-referrer',
    signal,
    headers: { Accept: 'image/avif,image/webp,image/apng,image/svg+xml,image/*,*/*;q=0.8' },
  });
  if (!res.ok || !res.body || res.status === 206) {
    res.body?.cancel().catch(() => {});
    throw Error('HTTP ' + res.status);
  }
  const type = getMime(res.headers.get('content-type')),
    length = Number(res.headers.get('content-length'));
  if (length > fileLimit) {
    res.body.cancel().catch(() => {});
    const err = Error('Over 24 MB preview limit');
    if (type.startsWith('image/') && !res.headers.get('content-encoding')) {
      err.length = length;
      err.mime = type;
    }
    throw err;
  }
  const reader = res.body.getReader(),
    chunks = [];
  let count = 0;
  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      count += value.byteLength;
      if (count > fileLimit) throw Error('Over 24 MB preview limit');
      chunks.push(value);
    }
  } finally {
    reader.cancel().catch(() => {});
  }
  return new Blob(chunks, { type });
}
// Executed only in the audited page's isolated world. Never send a canvas copy as a file-size measurement.
async function localImage(id, page, mode) {
  const el = globalThis.waibaElements?.images?.[id];
  if (location.href !== page || !el?.isConnected) return '';
  const limit = 8 * 1024 ** 2,
    src = el.currentSrc || el.getAttribute('src') || el.getAttribute('data-src') || '';
  try {
    if (mode === 'inline' && /^data:image\//i.test(src) && src.length < limit * 1.4) return src;
    if (mode === 'blob' && src.startsWith('blob:')) {
      const b = await (await fetch(src, { signal: AbortSignal.timeout(5000) })).blob();
      if (b.size <= limit && b.type.startsWith('image/'))
        return await new Promise((resolve) => {
          const r = new FileReader();
          r.onload = () => resolve(r.result);
          r.onerror = () => resolve('');
          r.readAsDataURL(b);
        });
    }
    if (mode === 'preview' && el.complete && el.naturalWidth > 1 && el.naturalHeight > 1) {
      const ratio = Math.min(1, 2000 / Math.max(el.naturalWidth, el.naturalHeight));
      const canvas = document.createElement('canvas');
      canvas.width = Math.max(1, Math.round(el.naturalWidth * ratio));
      canvas.height = Math.max(1, Math.round(el.naturalHeight * ratio));
      canvas.getContext('2d').drawImage(el, 0, 0, canvas.width, canvas.height);
      return canvas.toDataURL('image/webp', 0.96);
    }
  } catch {}
  return '';
}
function loadImage(url) {
  return new Promise((resolve, reject) => {
    const img = new Image();
    const time = setTimeout(() => {
      img.src = '';
      reject(Error('Preview timed out'));
    }, 10000);
    img.onload = () => {
      clearTimeout(time);
      resolve(img);
    };
    img.onerror = () => {
      clearTimeout(time);
      reject(Error('Preview unavailable'));
    };
    img.src = url;
  });
}
export function createImageReader(page, run, onUpdate) {
  const cache = new Map(),
    waiting = [],
    controller = new AbortController();
  let running = 0,
    used = 0,
    stopped = false;
  function state(image) {
    const key = image.embedded || image.blob || !image.url ? 'item-' + image.id : image.url;
    if (!cache.has(key)) cache.set(key, initial(image));
    return cache.get(key);
  }
  function exportInfo(image) {
    const r = state(image);
    return {
      fileName: fileName(image),
      format: r.format || '',
      formatSource: r.formatSource,
      mimeType: r.mime,
      fileSizeBytes: r.bytes,
      fileSize: r.bytes == null ? '' : fileSize(r.bytes),
      sizeSource: r.sizeSource,
      pixelWidth: r.width || null,
      pixelHeight: r.height || null,
      renderedWidth: image.displayWidth ?? null,
      renderedHeight: image.displayHeight ?? null,
      previewStatus: r.status,
      notes: r.error,
    };
  }
  async function load(image, r, full) {
    const signal = AbortSignal.any([controller.signal, AbortSignal.timeout(15000)]);
    let blob,
      preview = '';
    try {
      if (image.embedded || image.blob) {
        const local = await run(localImage, [image.id, page, image.blob ? 'blob' : 'inline']);
        if (!local) throw Error('Unavailable embedded image');
        blob = await (await fetch(local, { signal })).blob();
      } else {
        if (!http(image.url) || !safeProbe(image.url)) throw Error('Source not requested');
        blob = await downloadImage(image.url, signal);
      }
      if (stopped) return;
      const signature = await detectFormat(blob);
      const type = signature || fromMime(blob.type);
      if (!blob.size || signature === '' || (!type && !getMime(blob.type).startsWith('image/')))
        throw Error('Response is not an image');
      const format = type || getMime(blob.type).slice(6).toUpperCase();
      const mime = mimeFor[format] || blob.type;
      Object.assign(r, {
        format,
        formatSource: signature ? 'File signature' : 'Response MIME type',
        bytes: blob.size,
        mime,
        sizeSource: image.embedded ? 'Embedded file' : image.blob ? 'Page blob' : 'Image file',
        measured: true,
      });
      if (stopped) return;
      preview = URL.createObjectURL(blob.slice(0, blob.size, mime));
      const img = await loadImage(preview);
      if (stopped) return;
      r.width = img.naturalWidth;
      r.height = img.naturalHeight;
      // Keep a bounded set of full files. Large galleries retain downsized previews after that.
      if (!full && used + blob.size > 72 * MiB && Math.max(r.width, r.height) > 460) {
        const thumb = document.createElement('canvas'),
          scale = 440 / Math.max(r.width, r.height);
        thumb.width = Math.max(1, Math.round(r.width * scale));
        thumb.height = Math.max(1, Math.round(r.height * scale));
        thumb.getContext('2d').drawImage(img, 0, 0, thumb.width, thumb.height);
        const mini = await new Promise((resolve) => thumb.toBlob(resolve, 'image/webp', 0.92));
        if (mini) {
          URL.revokeObjectURL(preview);
          preview = URL.createObjectURL(mini);
          r.downscaled = true;
        }
      } else r.downscaled = false;
      if (r.preview.startsWith('blob:')) URL.revokeObjectURL(r.preview);
      if (!r.downscaled) used += blob.size;
      r.preview = preview;
      preview = '';
      r.status = 'ready';
      r.error = '';
    } catch (err) {
      if (stopped) return;
      if (err.length && err.mime)
        Object.assign(r, {
          bytes: err.length,
          mime: err.mime,
          format: fromMime(err.mime) || r.format,
          formatSource: 'Response MIME type',
          sizeSource: 'Content-Length',
        });
      r.error =
        err.name === 'TimeoutError'
          ? 'Request timed out'
          : err.message === 'Failed to fetch'
            ? 'Host unavailable or blocked'
            : err.message;
      if (!r.preview && image.id != null && image.state === 'loaded') {
        try {
          const fallback = await run(localImage, [image.id, page, 'preview']);
          if (fallback && !stopped) {
            r.preview = fallback;
            r.error += ' · Showing the page preview';
          }
        } catch {}
      }
      r.status = r.preview ? 'fallback' : 'error';
    } finally {
      if (preview) URL.revokeObjectURL(preview);
    }
  }
  function drain() {
    while (!stopped && running < 4 && waiting.length) {
      const { image, r, full, resolve } = waiting.shift();
      running++;
      r.status = 'loading';
      load(image, r, full).finally(() => {
        running--;
        r.task = null;
        resolve(r);
        if (!stopped) {
          drain();
          onUpdate();
        }
      });
    }
  }
  function request(image, { priority = false, force = false } = {}) {
    const r = state(image);
    if (stopped) return Promise.resolve(r);
    if (r.task) {
      if (priority) {
        const i = waiting.findIndex((entry) => entry.r === r);
        if (i >= 0) {
          waiting[i].full = true;
          waiting.unshift(...waiting.splice(i, 1));
        }
      }
      return r.task;
    }
    if (r.status !== 'idle' && !force && !(priority && r.downscaled)) return Promise.resolve(r);
    r.status = 'queued';
    r.task = new Promise((resolve) => {
      waiting[priority ? 'unshift' : 'push']({ image, r, resolve, full: priority });
    });
    drain();
    return r.task;
  }
  function dispose() {
    stopped = true;
    controller.abort();
    for (const { r, resolve } of waiting.splice(0)) resolve(r);
    for (const r of cache.values()) if (r.preview.startsWith('blob:')) URL.revokeObjectURL(r.preview);
    cache.clear();
  }
  return { state, request, exportInfo, dispose };
}
