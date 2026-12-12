import {areas, publishedCard} from '../archives/collection.js';
import {canDisplay, hasSummary, known, requireRule, summaryOf} from './rules.js';

function position(sequence) {
  return new Map(sequence.map((entry, i) => [entry.id, {...entry, order: i + 1}]));
}

export function contrast(state, published, posts, id) {
  const section = known(id);
  const previous = published.sections.find(item => item.id === id);
  const before = position(previous.cards);
  const next = position(state.slots[id]);
  const draftRows = [...next.values()].map(pick => {
    const post = posts.get(pick.id);
    const original = before.get(pick.id);
    requireRule(canDisplay(post, pick.mode), 'permission', '投稿不能按选中方式公开');
    requireRule(pick.mode !== 'image' || hasSummary(post, state), 'missing_summary',
      '这张明信片缺少有效的图样述要');
    const {story, artwork, ...row} = publishedCard(post, pick.mode);
    if (pick.mode === 'image') row.summary = summaryOf(post, state);
    const change = !original ? 'added' : original.mode !== pick.mode ? 'format' :
      original.order === pick.order ? 'same' : 'moved';
    return {...row, change, order: pick.order, was: original?.order ?? null, before: original?.mode ?? null};
  });
  const dropped = [...before.values()].filter(old => !next.has(old.id)).map(({id, title, order}) => ({id, title, order}));
  return {id, area: section.title, capacity: section.limit, before: published.version, revision: state.revision,
    draft: draftRows, dropped};
}

export function readiness(state, posts) {
  const all = [];
  for (const section of areas) {
    const current = state.slots[section.id];
    const access = current.map(entry => canDisplay(posts.get(entry.id), entry.mode) &&
      (entry.mode !== 'image' || hasSummary(posts.get(entry.id), state)));
    all.push({
      id: section.id,
      count: current.length,
      limit: section.limit,
      staged: current.map(pick => pick.id),
      state: !current.length ? 'empty' : access.includes(false) ? 'blocked' : 'ready',
    });
  }
  return {revision: state.revision, sections: all, ready: all.every(section => section.state === 'ready')};
}

export function proof(record) {
  const lines = [record.name, '展刊 ' + record.version, '来源工作稿 ' + record.from, '签发 ' + record.at];
  for (const area of record.sections) {
    lines.push('', area.title + ' · ' + area.era, area.line);
    for (const [index, item] of area.cards.entries()) {
      lines.push((index + 1) + '. ' + item.title + ' · ' + item.nickname,
        item.story, item.mode === 'image' ? '展签形式 · 图文' : '展签形式 · 文字');
      if (item.mode === 'image' && item.summary) lines.push('图样述要 · ' + item.summary);
    }
  }
  return lines.join('\n') + '\n';
}
