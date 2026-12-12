export function element(tag, attrs, ...children) {
  const item = document.createElement(tag);
  for (const [name, value] of Object.entries(attrs)) {
    if (value !== undefined && value !== false) item.setAttribute(name, value === true ? '' : value);
  }
  item.append(...children.filter(Boolean));
  return item;
}

export const p = (text, attrs = {}) => element('p', attrs, text);
export const box = (...children) => element('div', {class: 'frame'}, ...children);
export const actions = (...children) => element('div', {class: 'controls'}, ...children);
export const heading = (level, title) => element('h' + level, {}, title);

export function button(text, handler, options = {}) {
  const control = element('button', {type: 'button', ...options}, text);
  control.addEventListener('click', handler);
  return control;
}

export const figure = (...children) => element('figure', {}, ...children);

export function form(submit, ...children) {
  const panel = element('form', {}, ...children);
  panel.addEventListener('submit', async event => {
    event.preventDefault();
    const send = panel.querySelector('[type="submit"]');
    send.disabled = true;
    try {
      await submit(new FormData(panel));
    } finally {
      send.disabled = false;
    }
  });
  return panel;
}

