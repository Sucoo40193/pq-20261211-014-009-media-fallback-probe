import {actions, button, element, p} from './ui.js';

// 图样通道的会话级状态：一旦确认不可用（服务端媒体降级或图样 503），
// 在显式探活成功之前不再逐张撞向故障图源。
let down = false;
const listeners = new Set();
const cache = new Map();
let queue = Promise.resolve();

// 图样请求按序放行：首张一旦确认 503，后面排队的请求就直接落到述要，
// 不会在同一展段里堆出一串失败请求。
function serial(task) {
  const next = queue.then(task, task);
  queue = next.then(() => {}, () => {});
  return next;
}

export function mediaDown() {
  return down;
}

export function setMediaDown(value) {
  const next = Boolean(value);
  if (next === down) return;
  down = next;
  for (const listener of [...listeners]) listener(down);
}

export function onMediaChange(listener) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export class MediaUnavailable extends Error {
  constructor() {
    super('图样通道暂时不可用，已改用图样述要。');
    this.code = 'media_degraded';
  }
}

export function probeRequest(volume, section, id) {
  return '/api/art/probe?' + new URLSearchParams({volume: String(volume), section, id});
}

export function fetchArt(url, options = {}) {
  return serial(async () => {
    if (down) throw new MediaUnavailable();
    if (cache.has(url)) return cache.get(url);
    let response;
    try {
      response = await fetch(url, {signal: options.signal});
    } catch (error) {
      if (error.name === 'AbortError') throw error;
      setMediaDown(true);
      throw new MediaUnavailable();
    }
    if (response.status === 503) {
      setMediaDown(true);
      throw new MediaUnavailable();
    }
    if (!response.ok) throw new Error('图样暂不可用，已改用图样述要。');
    // 先解码成位图，再交给画布输出稳定的 data URL；对象地址在弱网或
    // 页面切换时可能被提前释放，不直接用作 <img> 源。
    const bitmap = await createImageBitmap(await response.blob());
    const canvas = document.createElement('canvas');
    canvas.width = bitmap.width;
    canvas.height = bitmap.height;
    canvas.getContext('2d').drawImage(bitmap, 0, 0);
    bitmap.close?.();
    const source = canvas.toDataURL('image/png');
    cache.set(url, source);
    return source;
  });
}

// 固定比例的图样位：先以同尺寸的述要占位，原图到达后就地替换，不推动版面。
export function artSlot({url, summary, large = false, current = () => true, probe}) {
  const holder = element('div', {class: 'art ' + (large ? 'large' : 'tile'), 'data-art': url});
  let controller = new AbortController();

  function showSummary() {
    const text = summary || '图样暂不可用，仍可阅读展签。';
    const controls = probe ? actions(button('探活图样', () => probe(reload),
      {class: 'alt small', 'data-art-probe': true})) : null;
    holder.dataset.state = 'summary';
    holder.replaceChildren(element('div', {class: 'art-summary', 'data-art-summary': true},
      p('图样述要', {class: 'art-label'}), p(text), ...(controls ? [controls] : [])));
  }

  async function reload() {
    if (mediaDown()) {
      showSummary();
      return false;
    }
    controller.abort();
    controller = new AbortController();
    try {
      const source = await fetchArt(url, {signal: controller.signal});
      if (controller.signal.aborted || !current()) return false;
      const picture = element('img', {src: source, alt: '合成的明信片图样',
        width: large ? 560 : 160, height: large ? 364 : 104, decoding: 'async'});
      holder.dataset.state = 'image';
      holder.replaceChildren(picture);
      await picture.decode?.().catch(() => {});
      return true;
    } catch (error) {
      if (controller.signal.aborted || error.name === 'AbortError' || !current()) return false;
      showSummary();
      return false;
    }
  }

  showSummary();
  if (!down) reload();
  const unsubscribe = onMediaChange(state => {
    if (!current()) return;
    if (!state) reload();
    else if (holder.dataset.state === 'image') showSummary();
  });
  return {node: holder, reload, dispose: () => {
    unsubscribe();
    controller.abort();
  }};
}
