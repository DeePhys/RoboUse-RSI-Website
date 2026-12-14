const QUICKSTART_SNIPPETS = {
  install: {
    label: "Terminal · Demo Replay",
    code: [
      "python3 -m http.server 8092 --bind 127.0.0.1 --directory website/static",
      "# Open http://127.0.0.1:8092/ui/",
    ].join("\n"),
  },
  run: {
    label: "Terminal · Run RoboICL",
    code: [
      "# First run on Linux with an RTX GPU",
      "python3 -m venv .venv",
      "source .venv/bin/activate",
      "python -m pip install -e '.[runtime]'",
      "bash environment/install-robodojo.sh",
      "python -m robouse_rsi assets robodojo --task align_blocks",
      "# If you accept the NVIDIA Omniverse EULA:",
      "export OMNI_KIT_ACCEPT_EULA=YES",
      "",
      "python -m robouse_rsi launch --config robouse_rsi/recipes/launch/roboicl_quickstart.yaml",
    ].join("\n"),
  },
  ui: {
    label: "Terminal · Workspace UI",
    code: [
      "# Launch the local experiment inspection workspace",
      "python -m robouse_rsi ui ./runs/quickstart",
      "",
      "# Open in browser to replay cameras, prompts, and telemetry",
      "# http://127.0.0.1:8765",
    ].join("\n"),
  },
};

const $ = selector => document.querySelector(selector);
const all = selector => [...document.querySelectorAll(selector)];
const motion = matchMedia('(prefers-reduced-motion: reduce)');
const nav = $('#navigation');
const menu = $('#nav-toggle');
const more = $('.more');

function showNav(open) {
  nav.classList.toggle('open', open);
  menu.setAttribute('aria-expanded', open);
  if (!open) more.open = false;
}
menu.onclick = () => showNav(!nav.classList.contains('open'));
document.addEventListener('click', e => {
  if (!e.target.closest('.mast') || e.target.closest('a')) showNav(false);
  else if (!e.target.closest('.more')) more.open = false;
});
document.addEventListener('focusin', e => {
  if (!e.target.closest('.mast')) showNav(false);
  else if (!e.target.closest('.more')) more.open = false;
});
document.addEventListener('keydown', e => {
  if (e.key !== 'Escape') return;
  if (more.open) {
    more.open = false;
    $('.more summary').focus();
  } else if (nav.classList.contains('open')) {
    showNav(false);
    menu.focus();
  }
});
matchMedia('(max-width:880px)').addEventListener('change', () => showNav(false));
const sections = all('main > section');
const mainLinks = all('#navigation > a');
function highlightNav() {
  const current = sections.filter(s => s.getBoundingClientRect().top <= 130).pop() || sections[0];
  const hash = { demo:'interface', capabilities:'framework' }[current.id] || current.id;
  mainLinks.forEach(a => {
    if (a.hash === '#' + hash) a.setAttribute('aria-current','location');
    else a.removeAttribute('aria-current');
  });
  more.classList.toggle('active', !mainLinks.some(a => a.hasAttribute('aria-current')));
}
window.addEventListener('scroll', highlightNav, {passive:true});
window.addEventListener('resize', highlightNav);
highlightNav();

// Demo chapter boundaries follow the 27-second OpenFilm export.
const movie = $('#movie');
const chapters = all('[data-seek]');
function playFrom(seconds) {
  movie.currentTime = seconds;
  movie.play().catch(() => {});
}
$('#watch').onclick = e => {
  if (e.metaKey || e.ctrlKey || e.shiftKey) return;
  playFrom(0);
};
chapters.forEach(button => button.onclick = () => playFrom(Number(button.dataset.seek)));
movie.ontimeupdate = () => {
  const current = chapters.filter(b => Number(b.dataset.seek) <= movie.currentTime).pop();
  chapters.forEach(b => {
    if (b === current) b.setAttribute('aria-current','step');
    else b.removeAttribute('aria-current');
  });
};
new IntersectionObserver(([entry]) => {
  if (!entry.isIntersecting) movie.pause();
}).observe(movie);

// Recordings are side-by-side triples. Reuse the same video for all camera views.
const track = $('.track');
const tasks = all('.task');
function updateArrows() {
  $('#back').disabled = track.scrollLeft <= 2;
  $('#forward').disabled = track.scrollLeft >= track.scrollWidth - track.clientWidth - 2;
}
function pageTasks(sign) {
  const stride = tasks[1].offsetLeft - tasks[0].offsetLeft;
  const count = Math.floor(parseFloat(getComputedStyle(track).getPropertyValue('--count')));
  const current = sign < 0 ? Math.ceil(track.scrollLeft/stride - .02) : Math.round(track.scrollLeft/stride);
  track.scrollTo({left:(current + count * sign) * stride,behavior:motion.matches?'auto':'smooth'});
}
$('#back').onclick = () => pageTasks(-1);
$('#forward').onclick = () => pageTasks(1);
track.addEventListener('scroll',updateArrows,{passive:true});
new ResizeObserver(updateArrows).observe(track);
updateArrows();

const replay = $('.replay');
const player = $('.camera video');
const timeline = $('#timeline');
const toggle = $('#toggle-video');
const previews = matchMedia('(hover:hover) and (pointer:fine)');
let hoverTimer;
function clearPreview() {
  clearTimeout(hoverTimer);
  const video = $('.thumbnail video');
  if (!video) return;
  video.pause();
  video.removeAttribute('src');
  video.load();
  video.remove();
}
function preview(task) {
  clearPreview();
  if (motion.matches || !previews.matches || replay.open) return;
  hoverTimer = setTimeout(() => {
    const video = document.createElement('video');
    video.playsInline = video.loop = video.muted = true;
    video.setAttribute('aria-hidden','true');
    video.src = task.dataset.video;
    task.querySelector('.thumbnail').appendChild(video);
    video.play().then(() => video.classList.add('playing')).catch(() => {});
  },260);
}
tasks.forEach(task => {
  task.onmouseenter = () => preview(task);
  task.onmouseleave = clearPreview;
  task.onclick = e => {
    if (e.ctrlKey || e.shiftKey || e.metaKey || e.altKey) return;
    e.preventDefault();
    clearPreview();
    movie.pause();
    $('#episode').textContent = task.querySelector('strong').textContent;
    $('#method').textContent = task.querySelector('small').textContent;
    $('.inspect').href = task.href;
    const views = task.dataset.views.split(',').map((label,i) => {
      const button = document.createElement('button');
      button.textContent = label;
      button.onclick = () => {
        views.forEach(b=>b.setAttribute('aria-pressed',b === button));
        player.style.setProperty('--view',i);
        player.setAttribute('aria-label',label);
      };
      return button;
    });
    $('#cameras').replaceChildren(...views);
    views[1].click();
    timeline.value = '0';
    $('#clock').textContent = '';
    player.src = task.dataset.video;
    replay.showModal();
    player.play().catch(() => {});
  };
});
function timeText(sec) {
  return Math.floor(sec / 60) + ':' + String(Math.floor(sec % 60)).padStart(2,'0');
}
function updateClock() {
  if (!player.duration) return;
  timeline.value = player.currentTime / player.duration * 1000;
  $('#clock').textContent = timeText(player.currentTime) + ' / ' + timeText(player.duration);
  timeline.setAttribute('aria-valuetext',$('#clock').textContent);
}
player.onloadedmetadata = () => {
  $('.camera').style.setProperty('--ratio',player.videoWidth / 3 / player.videoHeight);
  updateClock();
};
player.ontimeupdate = updateClock;
timeline.oninput = () => {
  if (player.duration) player.currentTime = timeline.value / 1000 * player.duration;
};
toggle.onclick = player.onclick = () => player.paused ? player.play().catch(()=>{}) : player.pause();
player.onplay = () => toggle.setAttribute('aria-label','Pause');
player.onpause = () => toggle.setAttribute('aria-label','Play');
replay.onclose = () => {
  player.pause();
  player.removeAttribute('src');
  player.load();
};
document.addEventListener('visibilitychange', () => {
  if (document.hidden) {
    clearPreview();
    player.pause();
    movie.pause();
  }
});
all('dialog').forEach(dialog => {
  dialog.querySelector('.close').onclick = () => dialog.close();
  dialog.addEventListener('click', e => {
    if (e.target !== dialog) return;
    const rect = dialog.getBoundingClientRect();
    if (e.clientX < rect.left || e.clientX > rect.right || e.clientY < rect.top || e.clientY > rect.bottom) dialog.close();
  });
});

// Keep the selected diagram and its deep link in sync.
const figures = all('[data-figure]');
function selectDiagram(button) {
  figures.forEach(b => {
    b.setAttribute('aria-pressed', b === button);
    document.getElementById(b.dataset.figure).hidden = b !== button;
  });
}
figures.forEach(button => button.onclick = () => {
  selectDiagram(button);
  history.replaceState(null,'',button === figures[1]?'#architecture':'#framework');
});
function readHash() {
  if (location.hash === '#architecture') selectDiagram(figures[1]);
  if (location.hash === '#framework') selectDiagram(figures[0]);
  if (location.hash === '#benchmarks' || location.hash === '#methods') $(location.hash).open = true;
}
window.addEventListener('hashchange',readHash);
readHash();

const lightbox = $('.lightbox');
const sheet = $('.sheet');
const diagram = $('.sheet img');
const originalDiagram = $('#original-diagram');
let fitWidth, aspect, vector;
function imagePoint(img, event) {
  const bounds = img.getBoundingClientRect();
  return { x: (event.clientX - bounds.left) / bounds.width, y: (event.clientY - bounds.top) / bounds.height };
}
function zoom(width, point) {
  const oldWidth = diagram.offsetWidth || 1;
  const oldHeight = diagram.offsetHeight || 1;
  const x = point?.x ?? (Math.min(sheet.clientWidth, oldWidth) / 2 + sheet.scrollLeft) / oldWidth;
  const y = point?.y ?? (Math.min(sheet.clientHeight, oldHeight) / 2 + sheet.scrollTop) / oldHeight;
  const max = Math.max(vector ? 3840 : 2400,fitWidth * 2);
  const next = Math.min(max, Math.max(width,fitWidth));
  diagram.style.width = next + 'px';
  diagram.style.height = next / aspect + 'px';
  sheet.scrollLeft = x * next - sheet.clientWidth / 2;
  sheet.scrollTop = y * next / aspect - sheet.clientHeight / 2;
  $('#out').disabled = next <= fitWidth + 1;
  $('#in').disabled = next >= max - 1;
  sheet.classList.toggle('enlarged',next > fitWidth + 1);
}
function fit() {
  fitWidth = Math.min(sheet.clientWidth,sheet.clientHeight * aspect);
  zoom(fitWidth);
}
function enlarge(event) {
  const image = $('.diagram:not([hidden]) img');
  vector = new URL(image.src).pathname.endsWith('.svg');
  const point = vector && event.currentTarget === image ? imagePoint(image, event) : null;
  diagram.src = image.src;
  diagram.alt = image.alt;
  // The archived hero page still uses the original WebP diagrams.
  if (originalDiagram) originalDiagram.href = image.dataset.original;
  aspect = Number(image.getAttribute('width')) / Number(image.getAttribute('height'));
  $('#lightbox-title').textContent = $('[data-figure][aria-pressed=true]').textContent;
  lightbox.showModal();
  fit();
  // Start at a readable scale on phones, centered on the tapped part of the diagram.
  if (fitWidth < 740) zoom(vector ? 1200 : Math.min(1080, fitWidth * 2.5), point);
}
$('#enlarge').onclick = enlarge;
all('.diagram img').forEach(img => img.onclick = enlarge);
$('#in').onclick = () => zoom(diagram.offsetWidth * 1.6);
$('#out').onclick = () => zoom(diagram.offsetWidth / 1.6);
$('#fit').onclick = fit;
window.addEventListener('resize', () => { if (lightbox.open) fit() });
diagram.onclick = event => {
  if (sheet.classList.contains('enlarged')) return;
  zoom(Math.max(fitWidth * 1.8, vector ? 1200 : 1100), vector ? imagePoint(diagram, event) : null);
};
diagram.draggable = false;
let drag;
diagram.onpointerdown = e => {
  if (e.pointerType !== 'mouse' || !sheet.classList.contains('enlarged')) return;
  sheet.classList.add('drag');
  diagram.setPointerCapture(e.pointerId);
  drag = {x:e.clientX + sheet.scrollLeft,y:e.clientY + sheet.scrollTop};
};
diagram.onpointermove = e => {
  if (!drag) return;
  sheet.scrollLeft = drag.x - e.clientX;
  sheet.scrollTop = drag.y - e.clientY;
};
diagram.onlostpointercapture = () => {
  sheet.classList.remove('drag');
  drag = null;
};

const steps = all('[data-cmd-tab]');
steps.forEach(step => step.onclick = () => {
  const snippet = QUICKSTART_SNIPPETS[step.dataset.cmdTab];
  steps.forEach(b => {
    b.setAttribute('aria-pressed',b === step);
    b.nextElementSibling.hidden = b !== step;
  });
  $('#setup-command').textContent = snippet.code;
  $('#setup-command-label').textContent = snippet.label;
  $('[data-copy="setup-command"] span').textContent = 'Copy';
});

// The LAN preview uses HTTP, where the asynchronous clipboard API may be absent.
all('[data-copy]').forEach(button => {
  const source = document.getElementById(button.dataset.copy);
  const status = button.closest('.code-block').querySelector('[role=status]');
  const label = button.querySelector('span');
  let timer;
  button.onclick = async () => {
    clearTimeout(timer);
    let copied = false;
    try {
      await navigator.clipboard.writeText(source.textContent);
      copied = true;
    } catch {
      const selection = window.getSelection();
      const range = document.createRange();
      range.selectNodeContents(source);
      selection.removeAllRanges();
      selection.addRange(range);
      try { copied = document.execCommand('copy'); } catch {}
      if (copied) selection.removeAllRanges();
    }
    label.textContent = copied ? 'Copied' : 'Selected';
    status.textContent = copied ? 'Copied to clipboard.' : 'Use your browser’s copy command.';
    timer = setTimeout(() => {label.textContent = 'Copy'; status.textContent = '';},2200);
  };
});
