const $ = (selector) => document.querySelector(selector);

const root = document.documentElement;
const palette = $('#palette');
const input = $('#palette-input');
const list = $('#palette-list');

/* ---------- Opening cover ---------- */
const cover = $('#cover');
const page = $('main');

// Lay the cover exactly over the passport (cut short if the passport is taller than the screen).
function sizeCover() {
  const box = $('.passport').getBoundingClientRect();
  const style = $('.doors').style;
  style.setProperty('--x', `${box.left}px`);
  style.setProperty('--y', `${box.top}px`);
  style.setProperty('--w', `${box.width}px`);
  style.setProperty('--h', `${Math.min(box.height, innerHeight - box.top - 12)}px`);
}

function finishCover() {
  removeEventListener('resize', sizeCover);
  cover.classList.add('gone');
  page.inert = false;
}

function openCover() {
  if (cover.classList.contains('open')) return;
  cover.classList.add('open');
  setTimeout(finishCover, calmMotion() ? 0 : 1500);
}

function calmMotion() { return matchMedia('(prefers-reduced-motion: reduce)').matches; }

if (calmMotion()) {
  finishCover();
} else {
  page.inert = true;
  sizeCover();
  addEventListener('resize', sizeCover);
  // Open when the page has really loaded and the loading bar has had time to fill.
  const loaded = new Promise((resolve) => {
    if (document.readyState === 'complete') resolve();
    else addEventListener('load', resolve, { once: true });
  });
  Promise.all([loaded, new Promise((resolve) => setTimeout(resolve, 1500))]).then(openCover);
  cover.addEventListener('click', openCover);
  addEventListener('keydown', openCover, { once: true });
}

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

/* ---------- Opening a stamp ---------- */
const visa = $('#visa');
const visaStamp = $('#visa-stamp');
const visaDetails = $('#visa-details');
const calm = matchMedia('(prefers-reduced-motion: reduce)');
let source = null;
let closing = false;

// The transform that makes the opened stamp sit exactly over a given point and width.
function placeAt(x, y, scale) {
  const box = visaStamp.getBoundingClientRect();
  return `translate(${x - (box.left + box.width / 2)}px, ${y - (box.top + box.height / 2)}px) scale(${scale})`;
}

function overSource() {
  const box = source.getBoundingClientRect();
  return placeAt(box.left + box.width / 2, box.top + box.height / 2, source.offsetWidth / visaStamp.offsetWidth);
}

function openVisa(stamp) {
  if (visa.open) return;
  source = stamp;
  closing = false;
  visaStamp.className = stamp.className.replace('stamp ', '');
  visaStamp.innerHTML = stamp.innerHTML;
  visaDetails.replaceChildren(stamp.nextElementSibling.content.cloneNode(true));
  visa.showModal();
  visa.scrollTop = 0;
  if (calm.matches) return;

  const start = overSource();
  const zoom = Math.min(1.9, (innerWidth * 0.85) / visaStamp.offsetWidth, (innerHeight * 0.7) / visaStamp.offsetHeight);
  const middle = placeAt(innerWidth / 2, innerHeight / 2, zoom);
  source.style.visibility = 'hidden';

  // zoom to the centre, hold so the heading can be read, then settle top-left
  visaStamp.animate(
    [{ transform: start }, { transform: middle, offset: 0.4 }, { transform: middle, offset: 0.65 }, { transform: 'none' }],
    { duration: 1300, easing: 'ease-in-out' },
  );
  const background = getComputedStyle(visa).backgroundColor;
  visa.animate([{ backgroundColor: 'transparent' }, { backgroundColor: background }], { duration: 450 });
  visaDetails.animate([{ opacity: 0, translate: '0 14px' }, { opacity: 1, translate: '0 0' }],
    { duration: 400, delay: 1100, fill: 'backwards' });
}

async function closeVisa() {
  if (!visa.open || closing) return;
  closing = true;
  if (!calm.matches) {
    visa.scrollTop = 0;
    visaDetails.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 180, fill: 'forwards' });
    const back = visaStamp.animate([{ transform: 'none' }, { transform: overSource() }],
      { duration: 450, easing: 'ease-in-out', fill: 'forwards' });
    await back.finished.catch(() => {});
  }
  visa.close();
}

visa.addEventListener('close', () => {
  visa.getAnimations({ subtree: true }).forEach((animation) => animation.cancel());
  if (source) source.style.visibility = '';
});
visa.addEventListener('cancel', (event) => { event.preventDefault(); closeVisa(); });
$('.visa-close').addEventListener('click', closeVisa);
document.querySelectorAll('.stamp').forEach((stamp) => stamp.addEventListener('click', () => openVisa(stamp)));

const jumpTo = (id) => () => document.getElementById(id).scrollIntoView();

/* ---------- Command list ----------
   Links with a data-command attribute in index.html show up here on their own. */
const linkCommands = [...document.querySelectorAll('a[data-command]')].map((link) => ({
  label: link.dataset.command,
  group: 'Link',
  run: () => link.click(),
}));

const commands = [
  { label: 'Switch light / dark', group: 'Theme', run: toggleTheme },
  { label: 'Go to projects', group: 'Jump', run: jumpTo('projects') },
  { label: 'Go to skills', group: 'Jump', run: jumpTo('skills') },
  ...linkCommands,
  ...[...document.querySelectorAll('.stamp')].map((stamp) => ({
    label: stamp.querySelector('.stamp-name').textContent,
    group: 'Project',
    run: () => openVisa(stamp),
  })),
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
  if ((!shortcut && !slash) || visa.open) return;
  event.preventDefault();
  if (palette.open) palette.close();
  else openPalette();
});

if (/Mac|iPhone|iPad/.test(navigator.platform)) {
  document.querySelector('.hint-desktop kbd').textContent = '⌘';
}
