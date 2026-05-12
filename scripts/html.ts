/**
 * Render a debate transcript markdown file as a self-contained HTML page.
 *
 * Two-column layout with a sticky table of contents on the LEFT and the
 * content area on the right, separated by a thin vertical rule. Warm cream
 * background, old-style serif body, deep burgundy accent. Each round's H1
 * picks up a coloured left-border based on the speaker.
 */

import { marked } from 'marked';

export function renderHtml(markdown: string, sourceMdPath?: string): string {
  const body = marked.parse(markdown, { async: false }) as string;
  const sourceLink = sourceMdPath
    ? `<p class="source-link"><a href="file://${sourceMdPath}">view markdown source</a></p>`
    : '';

  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>Debate</title>
<style>
${STYLE}
</style>
</head>
<body>
<div class="frame">
  <aside class="sidebar">
    <p class="sidebar-label">Contents</p>
    <ol id="toc" class="toc"></ol>
  </aside>
  <div class="divider" aria-hidden="true"></div>
  <main class="prose">
    ${sourceLink}
    ${body}
  </main>
</div>
<script>
${SCRIPT}
</script>
</body>
</html>`;
}

const STYLE = `
:root {
  --serif: "Charter", "Iowan Old Style", "Source Serif Pro", "Cambria", Georgia, serif;
  --sans: -apple-system, BlinkMacSystemFont, "Inter", system-ui, sans-serif;
  --mono: "JetBrains Mono", "SF Mono", Menlo, Consolas, monospace;

  --paper: #faf6ee;
  --paper-soft: #f3ecdd;
  --ink: #1f1c18;
  --ink-soft: #6a655d;
  --rule: #d6cdbd;
  --accent: #7a2e3b;
  --accent-soft: #b07480;

  --speaker-a: #2c5f4c;
  --speaker-b: #6b3d6e;
  --moderator: #8a5a1f;
  --synth-bg: #efe5d0;

  --sidebar-w: 200px;
}

* { box-sizing: border-box; margin: 0; padding: 0; }
html { background: var(--paper); }
body {
  font-family: var(--serif);
  font-size: 17px;
  line-height: 1.72;
  color: var(--ink);
  -webkit-font-smoothing: antialiased;
  text-rendering: optimizeLegibility;
}

.frame {
  display: grid;
  grid-template-columns: var(--sidebar-w) 1px minmax(0, 720px);
  gap: 0 2.5rem;
  max-width: calc(var(--sidebar-w) + 720px + 6rem);
  margin: 0 auto;
  padding: 2.75rem 1.5rem 4rem;
}

/* Sidebar (LHS) */
.sidebar {
  position: sticky;
  top: 2.75rem;
  align-self: start;
  max-height: calc(100vh - 5rem);
  overflow-y: auto;
  font-family: var(--sans);
  font-size: 0.78rem;
  line-height: 1.45;
}
.sidebar-label {
  font-size: 0.68rem;
  font-weight: 600;
  text-transform: uppercase;
  letter-spacing: 0.14em;
  color: var(--ink-soft);
  padding-bottom: 0.55rem;
  border-bottom: 1px solid var(--rule);
  margin-bottom: 0.7rem;
}
.toc { list-style: none; padding: 0; counter-reset: toc-counter; }
.toc li { margin: 0; counter-increment: toc-counter; }
.toc a {
  display: block;
  padding: 0.3rem 0.45rem 0.3rem 1.5rem;
  position: relative;
  color: var(--ink-soft);
  text-decoration: none;
  border-radius: 3px;
  transition: color 0.12s, background 0.12s;
}
.toc a::before {
  content: counter(toc-counter);
  position: absolute;
  left: 0.4rem;
  width: 1rem;
  text-align: right;
  color: var(--accent-soft);
  font-variant-numeric: tabular-nums;
}
.toc a:hover { color: var(--ink); background: rgba(0,0,0,0.025); }
.toc a.here {
  color: var(--accent);
  font-weight: 600;
  background: rgba(122,46,59,0.05);
}
.toc a.here::before { color: var(--accent); }

/* Vertical rule */
.divider { background: var(--rule); }

/* Content */
.prose { min-width: 0; }
.prose > * + * { margin-top: 1rem; }

h1 {
  font-family: var(--serif);
  font-size: 1.05rem;
  font-weight: 700;
  font-variant: small-caps;
  letter-spacing: 0.06em;
  text-transform: lowercase;
  margin-top: 3.25rem !important;
  padding-bottom: 0.15rem;
  color: var(--accent);
  border-bottom: 1px solid var(--rule);
}
h1:first-child { margin-top: 0 !important; }

/* Speaker-coloured left border, applied via JS based on H1 text */
h1.speaker-a, h1.speaker-b, h1.speaker-mod {
  padding-left: 0.75rem;
  border-bottom: none;
}
h1.speaker-a { border-left: 3px solid var(--speaker-a); color: var(--speaker-a); }
h1.speaker-b { border-left: 3px solid var(--speaker-b); color: var(--speaker-b); }
h1.speaker-mod { border-left: 3px solid var(--moderator); color: var(--moderator); }
h1.synthesis {
  background: var(--synth-bg);
  border-left: 3px solid var(--accent);
  border-bottom: none;
  padding: 0.55rem 0 0.55rem 0.75rem;
  margin-left: -0.75rem;
  margin-right: -0.75rem;
  color: var(--accent);
}

h2 {
  font-family: var(--serif);
  font-size: 1.18rem;
  font-weight: 700;
  margin-top: 1.85rem !important;
  color: var(--ink);
}

h3 {
  font-family: var(--serif);
  font-size: 1rem;
  font-weight: 700;
  font-style: italic;
  margin-top: 1.5rem !important;
  color: var(--ink);
}

h4 {
  font-family: var(--sans);
  font-size: 0.82rem;
  font-weight: 600;
  text-transform: uppercase;
  letter-spacing: 0.06em;
  color: var(--ink-soft);
  margin-top: 1.25rem !important;
}

p { hyphens: auto; }
strong { font-weight: 700; }
em { color: var(--ink); font-style: italic; }

a {
  color: var(--accent);
  text-decoration: underline;
  text-decoration-thickness: 1px;
  text-decoration-color: var(--accent-soft);
  text-underline-offset: 3px;
}
a:hover { text-decoration-color: var(--accent); }

ul, ol { padding-left: 1.55rem; }
li { margin-top: 0.32rem; }
li > ul, li > ol { margin-top: 0.32rem; }

blockquote {
  border-left: 2px solid var(--accent-soft);
  padding: 0.2rem 0 0.2rem 1rem;
  color: var(--ink-soft);
  font-style: italic;
}

hr { border: 0; border-top: 1px solid var(--rule); margin: 1.75rem 0; }

pre {
  background: var(--paper-soft);
  border: 1px solid var(--rule);
  border-radius: 3px;
  padding: 0.9rem 1.1rem;
  overflow-x: auto;
  font-family: var(--mono);
  font-size: 0.83rem;
  line-height: 1.55;
}
code { font-family: var(--mono); font-size: 0.88em; }
:not(pre) > code {
  background: var(--paper-soft);
  padding: 0.1em 0.35em;
  border-radius: 3px;
  border: 1px solid var(--rule);
}

table {
  width: 100%;
  border-collapse: collapse;
  font-size: 0.93rem;
}
th, td {
  padding: 0.55rem 0.8rem;
  text-align: left;
  border-bottom: 1px solid var(--rule);
  vertical-align: top;
}
th {
  font-family: var(--sans);
  font-size: 0.74rem;
  font-weight: 600;
  text-transform: uppercase;
  letter-spacing: 0.08em;
  color: var(--ink-soft);
}

.source-link {
  font-family: var(--sans);
  font-size: 0.77rem;
  color: var(--ink-soft);
  margin-bottom: 1.5rem !important;
}
.source-link a { color: var(--ink-soft); text-decoration-color: var(--rule); }

h1[id] { scroll-margin-top: 1rem; }

@media (max-width: 880px) {
  .frame {
    grid-template-columns: 1fr;
    gap: 0;
    padding: 1.5rem 1rem 3rem;
  }
  .sidebar, .divider { display: none; }
}
`;

const SCRIPT = `
(function () {
  var prose = document.querySelector('.prose');
  var toc = document.getElementById('toc');
  if (!prose || !toc) return;

  var headings = Array.prototype.slice.call(prose.querySelectorAll('h1'));
  if (!headings.length) return;

  headings.forEach(function (h, i) {
    var slug = 'r' + i;
    h.id = slug;

    var label = h.textContent.toLowerCase();
    if (label.indexOf('synthesis') !== -1 || label.indexOf('summary') !== -1) {
      h.classList.add('synthesis');
    } else if (label.indexOf('moderator') !== -1 || label.indexOf('major cruxes') !== -1) {
      h.classList.add('speaker-mod');
    } else if (label.indexOf('debater a') !== -1) {
      h.classList.add('speaker-a');
    } else if (label.indexOf('debater b') !== -1) {
      h.classList.add('speaker-b');
    }

    var li = document.createElement('li');
    var a = document.createElement('a');
    a.href = '#' + slug;
    a.textContent = h.textContent;
    a.dataset.target = slug;
    li.appendChild(a);
    toc.appendChild(li);
  });

  // Scroll-spy: position-based, light-weight (no IntersectionObserver).
  var links = Array.prototype.slice.call(toc.querySelectorAll('a'));
  function highlight() {
    var y = window.scrollY + 90;
    var active = headings[0];
    for (var i = 0; i < headings.length; i++) {
      if (headings[i].offsetTop <= y) active = headings[i];
      else break;
    }
    for (var j = 0; j < links.length; j++) {
      links[j].classList.toggle('here', links[j].dataset.target === active.id);
    }
  }
  highlight();
  var pending = false;
  window.addEventListener('scroll', function () {
    if (pending) return;
    pending = true;
    requestAnimationFrame(function () { highlight(); pending = false; });
  });
})();
`;
