import {request} from './api.js';
import {probeArt} from './probe.js';
import {artSlot, mediaDown, onMediaChange, setMediaDown} from './media.js';
import {actions, button, element, heading, p} from './ui.js';

function wrap(item, body, open) {
  return element('li', {class: 'frame'}, body, heading(3, item.title), p(item.nickname),
    actions(button('阅读明信片', () => open(item.id), {'data-card': item.id})));
}

function preview(item, open, context) {
  let slot = null;
  if (item.mode === 'image' && item.tile) {
    slot = artSlot({url: item.tile, summary: item.summary, current: context.current,
      probe: reload => context.probe(item, reload)});
  }
  return {node: wrap(item, slot ? slot.node : p('文字展签', {class: 'note'}), open), slot};
}

export async function folio(host, version, section, signal, focused) {
  const overview = await request('volumes/' + version + '/' + section, {signal});
  if (signal.aborted) return;
  // 服务端已处于媒体降级态时，本段所有图样直接以随刊封存的图样述要呈现，
  // 不再向 /api/art/ 发出任何请求。
  if ((overview.media ?? 'ok') === 'degraded') {
    setMediaDown(true);
  }
  let live = true;
  const firstImage = overview.cards.find(item => item.mode === 'image');
  const mediaNote = p('', {class: 'note media-state', 'data-media-state': 'ok'});
  let stopWatching = () => {};
  if (firstImage) {
    const line = () => {
      const down = mediaDown();
      mediaNote.dataset.mediaState = down ? 'degraded' : 'ok';
      mediaNote.replaceChildren(down
        ? element('span', {}, '图样通道暂时不可用，展签以随刊封存的图样述要呈现。 ',
          button('探活图样', async () => {
            await probeArt(version, section, firstImage.id, () => live && !signal.aborted);
          }, {'data-media-probe': true, class: 'alt small'}))
        : '');
    };
    line();
    stopWatching = onMediaChange(line);
  }
  const context = {
    current: () => live && !signal.aborted,
    async probe(item, reload) {
      const usable = await probeArt(version, section, item.id,
        () => live && !signal.aborted);
      if (!usable || !live || signal.aborted) return false;
      return reload();
    },
  };
  const panel = element('div', {class: 'cover', 'aria-live': 'polite'});
  let current;

  function clearPanel() {
    panel.firstChild?.dispose?.();
    panel.replaceChildren();
  }

  async function open(id) {
    current?.abort();
    current = new AbortController();
    const wanted = AbortSignal.any([current.signal, signal]);
    clearPanel();
    panel.replaceChildren(p('正在打开明信片…'));
    try {
      const [data, {largeCard}] = await Promise.all([
        request('volumes/' + version + '/' + section + '/' + id, {signal: wanted}),
        import('./large-card.js'),
      ]);
      if (wanted.aborted) return;
      if ((data.media ?? 'ok') === 'degraded') setMediaDown(true);
      const probe = () => probeArt(version, section, id,
        () => live && !wanted.aborted);
      largeCard(panel, data, clearPanel,
        {current: () => live && !wanted.aborted, probe});
    } catch (error) {
      if (!wanted.aborted) panel.replaceChildren(p(error.message, {class: 'error'}));
    }
  }

  const items = overview.cards.map(item => preview(item, open, context));
  const cards = element('ol', {class: 'cards'}, ...items.map(item => item.node));
  host.replaceChildren(heading(2, overview.title),
    p(overview.era + ' · 第 ' + overview.version + ' 刊', {class: 'note'}), p(overview.line), mediaNote,
    cards, panel);
  signal.addEventListener('abort', () => {
    live = false;
    stopWatching();
    for (const item of items) item.slot?.dispose();
    panel.firstChild?.dispose?.();
    current?.abort();
  }, {once: true});
  if (focused) await open(focused);
}
