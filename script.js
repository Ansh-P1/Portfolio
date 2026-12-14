const $ = (selector) => document.querySelector(selector);

const root = document.documentElement;
const palette = $('#palette');
const input = $('#palette-input');
const list = $('#palette-list');

/* ---------- Actions ---------- */
function toggleTheme() {
  const dark = root.dataset.theme
    ? root.dataset.theme === 'dark'
    : matchMedia('(prefers-color-scheme: dark)').matches;
  root.dataset.theme = dark ? 'light' : 'dark';
  try { localStorage.setItem('theme', root.dataset.theme); } catch (e) {}
}

$('[data-toggle-theme]').addEventListener('click', toggleTheme);

/* ---------- Cursor glow ---------- */
const glow = $('#glow');

document.addEventListener('pointermove', (event) => {
  if (event.pointerType !== 'mouse') return;
  glow.style.setProperty('--x', `${event.clientX}px`);
  glow.style.setProperty('--y', `${event.clientY}px`);
  glow.classList.add('on');
});
root.addEventListener('pointerleave', () => glow.classList.remove('on'));

document.querySelectorAll('.rows li').forEach((row) => {
  row.addEventListener('pointermove', (event) => {
    if (event.pointerType !== 'mouse') return;
    const box = row.getBoundingClientRect();
    row.style.setProperty('--row-x', `${event.clientX - box.left}px`);
    row.style.setProperty('--row-y', `${event.clientY - box.top}px`);
  });
  row.addEventListener('pointerleave', () => {
    row.style.removeProperty('--row-x');
    row.style.removeProperty('--row-y');
  });
});

const jumpTo = (id) => () => document.getElementById(id).scrollIntoView();

/* ---------- Command list ----------
   Links with a data-command attribute in index.html show up here on their own. */
const linkCommands = [...document.querySelectorAll('a[data-command]')].map((link) => ({
  label: link.dataset.command,
  group: link.closest('#projects') ? 'Project' : 'Link',
  run: () => link.click(),
}));

const commands = [
  { label: 'Switch light / dark', group: 'Theme', run: toggleTheme },
  { label: 'Go to projects', group: 'Jump', run: jumpTo('projects') },
  { label: 'Go to skills', group: 'Jump', run: jumpTo('skills') },
  ...linkCommands,
];

/* ---------- Palette ---------- */
let matches = [];
let selected = 0;

function select(index) {
  if (!matches.length) return;
  selected = (index + matches.length) % matches.length;
  [...list.children].forEach((item, i) => item.setAttribute('aria-selected', String(i === selected)));
  const active = list.children[selected];
  input.setAttribute('aria-activedescendant', active.id);
  active.scrollIntoView({ block: 'nearest' });
}

function render() {
  const words = input.value.toLowerCase().split(/\s+/).filter(Boolean);
  matches = commands.filter((command) => {
    const text = `${command.label} ${command.group}`.toLowerCase();
    return words.every((word) => text.includes(word));
  });

  list.replaceChildren(...matches.map((command, i) => {
    const item = document.createElement('li');
    item.id = `command-${i}`;
    item.setAttribute('role', 'option');
    for (const text of [command.label, command.group]) {
      const span = document.createElement('span');
      span.textContent = text;
      item.append(span);
    }
    item.addEventListener('pointermove', () => select(i));
    item.addEventListener('click', () => run(i));
    return item;
  }));

  if (matches.length) {
    select(0);
  } else {
    const empty = document.createElement('li');
    empty.className = 'empty';
    empty.textContent = 'Nothing found';
    list.append(empty);
    input.removeAttribute('aria-activedescendant');
  }
}

function openPalette() {
  input.value = '';
  palette.showModal();
  render();
  input.focus();
}

function run(index) {
  const command = matches[index];
  if (!command) return;
  palette.close();
  command.run();
}

document.querySelector('[data-open-palette]').addEventListener('click', openPalette);
input.addEventListener('input', render);

input.addEventListener('keydown', (event) => {
  const moves = { ArrowDown: 1, ArrowUp: -1 };
  if (event.key in moves) {
    event.preventDefault();
    select(selected + moves[event.key]);
  } else if (event.key === 'Enter') {
    event.preventDefault();
    run(selected);
  }
});

// A click on the dimmed backdrop lands on the dialog element itself.
palette.addEventListener('click', (event) => {
  if (event.target === palette) palette.close();
});

document.addEventListener('keydown', (event) => {
  const shortcut = (event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'k';
  const slash = event.key === '/' && !palette.open;
  if (!shortcut && !slash) return;
  event.preventDefault();
  if (palette.open) palette.close();
  else openPalette();
});

if (/Mac|iPhone|iPad/.test(navigator.platform)) {
  document.querySelector('.hint-desktop kbd').textContent = '⌘';
}
