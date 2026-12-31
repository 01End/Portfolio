// ------------------------------------------------------------------
// About: the page is cut in two. On the left what the model decides, on the
// right, in red, what code owns; every row is one project and opens its
// write-up. The question that is cut in two just above it is cut.js.
// ------------------------------------------------------------------
const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };

export function initSplit({ split, projects, openSheet }) {
  const sec = document.getElementById('about'), rows = document.getElementById('split-rows');
  document.getElementById('split-m').textContent = split.model;
  document.getElementById('split-c').textContent = split.code;
  split.rows.forEach((r) => {
    const p = projects.find((q) => q.id === r.id); if (!p) return;
    const li = el('li'), b = el('button', 'split-row'), m = el('span', 'half'), c = el('span', 'half code');
    b.type = 'button'; b.setAttribute('aria-haspopup', 'dialog');
    m.append(el('span', 'split-name', p.short || p.title), el('span', 'sr-only', '. The model: '), el('span', 'split-say', r.model));
    c.append(el('span', 'sr-only', '. Code: '), el('span', 'split-say', r.code));
    b.append(m, c); b.addEventListener('click', () => openSheet(p.id)); li.append(b); rows.append(li);
  });
}
