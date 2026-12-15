const $ = (selector) => document.querySelector(selector);

const root = document.documentElement;
const palette = $('#palette');
const input = $('#palette-input');
const list = $('#palette-list');

/* ---------- Loading page ---------- */
const takeoff = $('#takeoff');
const page = $('main');
const calmMotion = () => matchMedia('(prefers-reduced-motion: reduce)').matches;

function finishTakeoff() {
  takeoff.classList.add('gone');
  page.inert = false;
}

function startTakeoff() {
  if (takeoff.classList.contains('go')) return;
  takeoff.classList.add('go');
  setTimeout(finishTakeoff, 1300);
}

if (calmMotion()) {
  finishTakeoff();
} else {
  page.inert = true;
  // Take off when the page has really loaded, after the plane has had a couple of seconds in the sky.
  const loaded = new Promise((resolve) => {
    if (document.readyState === 'complete') resolve();
    else addEventListener('load', resolve, { once: true });
  });
  Promise.all([loaded, new Promise((resolve) => setTimeout(resolve, 2400))]).then(startTakeoff);
  takeoff.addEventListener('click', startTakeoff);
  addEventListener('keydown', startTakeoff, { once: true });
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
  visa.className = visaStamp.className; // carries the stamp's ink color to the whole page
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
  $('.visa-sky').animate([{ opacity: 0 }, { opacity: 1 }], { duration: 450 });
  visaDetails.animate([{ opacity: 0, translate: '0 14px' }, { opacity: 1, translate: '0 0' }],
    { duration: 400, delay: 1100, fill: 'backwards' });
}

async function closeVisa() {
  if (!visa.open || closing) return;
  closing = true;
  if (!calm.matches) {
    visa.scrollTop = 0;
    visaDetails.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 180, fill: 'forwards' });
    $('.visa-sky').animate([{ opacity: 1 }, { opacity: 0 }], { duration: 450, fill: 'forwards' });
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
document.querySelectorAll('.stamp').forEach((stamp) => stamp.addEventListener('click', () => (window.stampThenOpen || ((s, go) => go()))(stamp, () => openVisa(stamp))));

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

/* ---------- Stamp drop: clicking a project stamp (or empty description space) stamps today's date ---------- */
(() => {
  const holder = $('#stamp-cursor');
  const art = holder?.querySelector('.stamp-pointer svg');
  if (!holder || !art || !matchMedia('(hover: hover) and (pointer: fine)').matches) return;
  const today = new Date().toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' }).toUpperCase();

  // The holder lives in the top layer so the stamp shows above the opened project.
  const raise = () => {
    if (typeof holder.showPopover !== 'function') return;
    if (holder.matches(':popover-open')) holder.hidePopover();
    holder.showPopover();
  };
  raise();
  for (const dialog of document.querySelectorAll('dialog')) {
    new MutationObserver(raise).observe(dialog, { attributes: true, attributeFilter: ['open'] });
  }

  const ring = (r, w) => `<circle cx="60" cy="60" r="${r}" fill="none" stroke="currentColor" stroke-width="${w}"/>`;
  const makePrint = (x, y) => {
    const print = document.createElement('div');
    print.className = 'print';
    print.style.left = `${x - 60}px`;
    print.style.top = `${y - 60}px`;
    print.style.rotate = `${Math.round(Math.random() * 24 - 12)}deg`;
    print.innerHTML = `<svg viewBox="0 0 120 120" font-family="Cascadia Mono, Consolas, monospace" text-anchor="middle" fill="currentColor">
      ${ring(56, 3.5)}${ring(47, 1.5)}
      <text x="60" y="38" font-size="8" letter-spacing="2.5">PORTFOLIO</text>
      <text x="60" y="66" font-size="17" font-weight="700" letter-spacing="1.5">VISITED</text>
      <text x="60" y="86" font-size="8.5" letter-spacing="1">${today}</text></svg>`;
    print.addEventListener('animationend', () => { if (!print.classList.contains('keep')) print.remove(); });
    holder.append(print);
    return print;
  };

  // Clicking empty background (the open project's backdrop, or the page margins) stamps there. Never on text.
  document.addEventListener('pointerdown', (event) => {
    if (event.pointerType !== 'mouse' || event.button !== 0) return;
    const t = event.target;
    const inVisa = t.closest?.('#visa') && !t.closest('#visa-details, #visa-stamp, .visa-close');
    const bare = !document.querySelector('#visa[open]') && [document.documentElement, document.body, document.querySelector('main')].includes(t);
    if (!inVisa && !bare) return;
    const { clientX: x, clientY: y } = event;
    if (calmMotion()) { makePrint(x, y); return; }
    const drop = document.createElement('div');
    drop.className = 'stamp-drop';
    drop.style.left = `${x}px`;
    drop.style.top = `${y}px`;
    drop.append(art.cloneNode(true));
    holder.append(drop);
    const fall = drop.animate([
      { transform: 'translateY(-80px) rotate(-8deg)', opacity: 0 },
      { transform: 'translateY(-14px)', opacity: 1, offset: 0.3 },
      { transform: 'translateY(0) scale(0.96)', opacity: 1, offset: 0.4 },
      { transform: 'translateY(0) scale(0.96)', opacity: 1, offset: 0.52 },
      { transform: 'translateY(-60px) rotate(6deg)', opacity: 0 }
    ], { duration: 1000, easing: 'ease-out' });
    setTimeout(() => makePrint(x, y), 400);
    fall.onfinish = () => drop.remove();
  });

  // Clicking a project stamp: the stamp tool comes down on it while the project opens at the same time.
  // The print rides on the stamp as it flies to the top-left corner; the tool lifts away.
  const visaStamp = $('#visa-stamp');
  const printOnStamp = () => {
    if (!$('#visa').open) return;
    const print = makePrint(0, 0);
    print.classList.add('keep');
    print.style.left = 'calc(50% - 3.75rem)';
    print.style.top = 'calc(50% - 3.75rem)';
    visaStamp.append(print);
    // Once the description has settled and been read for a moment, the print fades away.
    setTimeout(() => {
      if (!print.isConnected) return;
      print.animate([{ opacity: 0.85 }, { opacity: 0 }], { duration: 900, easing: 'ease-in', fill: 'forwards' }).onfinish = () => print.remove();
    }, 2400);
  };
  $('#visa').addEventListener('close', () => visaStamp.querySelectorAll('.print, .stamp-drop').forEach((el) => el.remove()));
  window.stampThenOpen = (stamp, open) => {
    open();
    if (calmMotion()) { setTimeout(printOnStamp, 200); return; }
    const drop = document.createElement('div');
    drop.className = 'stamp-drop';
    drop.style.left = '50%';
    drop.style.top = '50%';
    drop.style.zIndex = '2';
    drop.append(art.cloneNode(true));
    visaStamp.append(drop); // rides on the stamp as it flies to the corner
    const fall = drop.animate([
      { transform: 'translateY(-90px) rotate(-8deg)', opacity: 0 },
      { transform: 'translateY(-14px)', opacity: 1, offset: 0.3 },
      { transform: 'translateY(0) scale(0.96)', opacity: 1, offset: 0.45 },
      { transform: 'translateY(0) scale(0.96)', opacity: 1, offset: 0.6 },
      { transform: 'translateY(-70px) rotate(6deg)', opacity: 0 }
    ], { duration: 1000, easing: 'ease-out' });
    setTimeout(printOnStamp, 380);
    fall.onfinish = () => drop.remove();
  };
})();
