import {actions, button, element, figure, heading, p} from './ui.js';
import {artSlot} from './media.js';

export function largeCard(host, card, close, context = {}) {
  const view = element('div', {class: 'frame'}, heading(3, card.title),
    p('第 ' + card.version + ' 刊 · ' + card.nickname, {class: 'note', 'data-card-title': card.id}),
    p(card.story));
  if (card.artwork) {
    const slot = artSlot({url: card.artwork, summary: card.summary, large: true,
      current: context.current ?? (() => true),
      probe: context.probe ? async reload => (await context.probe()) && reload() : undefined});
    view.append(figure(slot.node, element('figcaption', {class: 'note'}, '合成图样')));
    Object.defineProperty(view, 'dispose', {value: () => slot.dispose()});
  }
  const previous = host.firstChild;
  if (previous && typeof previous.dispose === 'function') previous.dispose();
  view.append(actions(button('收起明信片', close, {class: 'alt'})));
  host.replaceChildren(view);
}
