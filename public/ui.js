export const $ = (selector) => document.querySelector(selector);

// Builds an element. Text always goes in as text, so player names can't inject markup.
export function el(tag, { className = '', text, html, ...attrs } = {}, ...children) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (html) node.innerHTML = html;
  if (text !== undefined) node.textContent = text;
  for (const [key, value] of Object.entries(attrs)) node.setAttribute(key, value);
  node.append(...children);
  return node;
}

export function notice(message) {
  const box = $('.notice');
  box.textContent = message ?? '';
  box.hidden = !message;
}

// Shows one of the page's screens and hides its siblings.
export function show(id) {
  for (const screen of $(`#${id}`).parentElement.querySelectorAll(':scope > [id]')) screen.hidden = screen.id !== id;
}

// Keeps a room code field to capital letters while typing.
export function codeField(input) {
  input.addEventListener('input', () => {
    input.value = input.value.toUpperCase().replace(/[^A-Z]/g, '');
  });
}

// Storage throws when a browser blocks it. The app still works, minus reconnecting after a reload.
export const store = {
  get(area, key) {
    try {
      return JSON.parse(window[area].getItem(`rocketbox:${key}`));
    } catch {
      return null;
    }
  },
  set(area, key, value) {
    try {
      if (value === null) window[area].removeItem(`rocketbox:${key}`);
      else window[area].setItem(`rocketbox:${key}`, JSON.stringify(value));
    } catch {}
  },
};
