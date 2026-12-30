const $ = id => document.getElementById(id);
const esc = s => String(s).replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);
const priceText = p => '$' + p.price.toLocaleString('en-US') + (p.type === 'rent' ? '/mo' : '');
const badge = p => p.status === 'sold' || p.status === 'rented' ? p.status : 'For ' + p.type;

let images = [], current = 0;

// Animation (user er "reduce motion" on thakle bondho)
const motion = !matchMedia('(prefers-reduced-motion: reduce)').matches;
function enter(el, delay = 0, from = 'translateY(28px)') {
  if (motion) el.animate([{ opacity: 0, transform: from }, { opacity: 1, transform: 'none' }],
    { duration: 700, delay, easing: 'cubic-bezier(.2,.7,.2,1)', fill: 'backwards' });
}
// scroll kore samne ashle dekha jabe
const reveal = new IntersectionObserver(entries => {
  entries.filter(e => e.isIntersecting).forEach((e, i) => {
    reveal.unobserve(e.target);
    e.target.classList.remove('opacity-0');
    enter(e.target, i * 120);
  });
}, { threshold: 0.1 });
function countUp(p) {
  if (!motion) return;
  let start;
  const step = time => {
    start ??= time;
    const t = Math.min((time - start) / 900, 1);
    $('price').textContent = priceText({ ...p, price: Math.round(p.price * (1 - (1 - t) ** 3)) });
    if (t < 1) requestAnimationFrame(step);
  };
  requestAnimationFrame(step);
}
function animatePage(p) {
  if (!motion) return;
  enter($('photo').parentElement, 0, 'scale(.96)');
  [...$('strip').children].forEach((el, i) => enter(el, 250 + i * 80, 'translateX(30px)'));
  [$('price'), $('title'), $('location'), $('facts')].forEach((el, i) => enter(el, 200 + i * 120));
  enter($('agent').parentElement, 300, 'translateX(40px)');
  countUp(p);
  for (const el of [$('description').previousElementSibling, $('description'), $('videoBox'), $('similarBox').querySelector('h2'), ...$('similar').children]) {
    el.classList.add('opacity-0');
    reveal.observe(el);
  }
}

function showImage(i) {
  current = (i + images.length) % images.length;
  $('photo').src = images[current];
  if (motion) $('photo').animate([{ opacity: 0.2, transform: 'scale(1.06)' }, { opacity: 1, transform: 'none' }], { duration: 600, easing: 'ease-out' });
  $('counter').textContent = `${current + 1} / ${images.length}`;
  [...$('strip').children].forEach((el, n) => el.classList.toggle('border-brass', n === current));
}
$('prev').addEventListener('click', () => showImage(current - 1));
$('next').addEventListener('click', () => showImage(current + 1));
$('strip').addEventListener('click', e => {
  const thumb = e.target.closest('[data-image]');
  if (thumb) showImage(Number(thumb.dataset.image));
});

function showVideo(url, title) {
  if (!url) return;
  const youtube = /(?:youtube\.com\/(?:watch\?(?:.*&)?v=|shorts\/|embed\/|live\/)|youtu\.be\/)([\w-]{11})/.exec(url);
  $('video').innerHTML = youtube
    ? `<iframe src="https://www.youtube-nocookie.com/embed/${youtube[1]}" title="${esc(title)} video" class="w-full h-full" allow="encrypted-media; picture-in-picture; fullscreen" allowfullscreen referrerpolicy="strict-origin-when-cross-origin"></iframe>`
    : `<video src="${esc(url)}" controls preload="metadata" playsinline class="w-full h-full"></video>`;
  $('videoBox').hidden = false;
}

function renderGallery(list, start = 0) {
  images = list;
  const single = images.length < 2;
  for (const id of ['prev', 'next', 'counter', 'strip']) $(id).hidden = single;
  $('strip').innerHTML = images.map((url, i) => `
    <button type="button" data-image="${i}" aria-label="Show image ${i + 1}" class="shrink-0 border-2 border-transparent transition hover:-translate-y-1">
      <img src="${esc(url)}" alt="" class="w-24 h-16 object-cover">
    </button>`).join('');
  showImage(start);
}

// Admin login thakle ei page theke e chobi add kora jay
let propertyId;
$('addImages').addEventListener('change', async e => {
  const input = e.target;
  const status = $('addStatus');
  const added = [];
  let problem = '';
  input.disabled = true;
  status.textContent = 'Uploading...';
  try {
    for (const file of input.files) {
      if (images.length + added.length >= 10) { problem = 'Maximum 10 images.'; break; }
      const res = await fetch('/api/upload', { method: 'POST', headers: { 'Content-Type': file.type }, body: file });
      const result = await res.json();
      if (res.status === 401) throw new Error('Please log in again from the Admin page.');
      if (res.ok && /\.(jpg|png|webp|gif)$/.test(result.url)) added.push(result.url);
      else problem = `${file.name}: ${result.error || 'not an image'}`;
    }
    if (added.length) {
      // notun data niye save, jate onno change muche na jay
      const { properties } = await (await fetch('/api/data')).json();
      const property = properties.find(x => x.id === propertyId);
      const before = property.images || [property.image];
      const list = [...before, ...added].slice(0, 10);
      const res = await fetch('/api/properties/' + propertyId, {
        method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ ...property, images: list })
      });
      if (!res.ok) throw new Error((await res.json()).error);
      renderGallery(list, before.length);
    }
    status.textContent = problem || (added.length ? `${added.length} image(s) added.` : '');
  } catch (error) {
    status.textContent = error.message;
  }
  input.value = '';
  input.disabled = false;
});

function show(p, agents, properties) {
  document.title = p.title + ' · Meridian Estates';
  propertyId = p.id;
  renderGallery(p.images || [p.image]);
  $('photo').alt = p.title;
  $('badge').textContent = badge(p);
  $('price').textContent = priceText(p);
  $('title').textContent = p.title;
  $('location').textContent = p.location;
  $('description').textContent = p.description || 'No description yet.';

  showVideo(p.video, p.title);

  const facts = [
    ['Type', p.type === 'rent' ? 'Rent' : 'Sale'],
    ['Category', p.category],
    ['Status', p.status || 'available'],
    p.beds && ['Bedrooms', p.beds],
    p.baths && ['Bathrooms', p.baths],
    p.area && ['Area', p.area.toLocaleString('en-US') + ' sqft']
  ].filter(Boolean);
  $('facts').innerHTML = facts.map(([label, value]) => `
    <div class="bg-limestone p-4 transition-colors hover:bg-limestone-deep">
      <dt class="font-mono text-[11px] uppercase text-brass">${label}</dt>
      <dd class="mt-1 capitalize">${esc(value)}</dd>
    </div>`).join('');

  const a = agents[p.agent];
  if (a) {
    $('agent').innerHTML = `
      <p class="font-mono text-[11px] uppercase text-brass">Your agent</p>
      <p class="text-lg font-medium mt-1">${esc(a.name)}</p>
      <p class="text-sm text-ink/60">${esc(a.role)}</p>
      <div class="flex gap-3 mt-4 font-mono text-xs uppercase">
        <a href="tel:${esc(a.phone)}" class="bg-teal text-limestone px-5 py-3">Call</a>
        <a href="mailto:${esc(a.email)}" class="border border-ink px-5 py-3">Email</a>
      </div>`;
  }
  $('inquiry').elements.message.value = `I am interested in "${p.title}" (${p.location}).`;

  const similar = properties.filter(x => x.id !== p.id && x.category === p.category).slice(0, 3);
  $('similarBox').hidden = !similar.length;
  $('similar').innerHTML = similar.map(x => `
    <a href="/property?id=${x.id}" class="group block border border-stone transition duration-300 hover:-translate-y-2 hover:shadow-xl">
      <div class="overflow-hidden">
      <img src="${esc(x.image)}" alt="${esc(x.title)}" class="w-full h-48 object-cover transition duration-500 group-hover:scale-110" loading="lazy">
      </div>
      <div class="p-4">
        <p class="font-mono text-lg">${priceText(x)}</p>
        <h3 class="font-display italic text-lg mt-1">${esc(x.title)}</h3>
        <p class="font-mono text-xs uppercase text-ink/50 mt-1">${esc(x.location)}</p>
      </div>
    </a>`).join('');

  $('notice').hidden = true;
  $('detail').hidden = false;
  animatePage(p);
}

$('inquiry').addEventListener('submit', async e => {
  e.preventDefault();
  const form = e.target;
  try {
    const res = await fetch('/api/messages', { method: 'POST', body: JSON.stringify(Object.fromEntries(new FormData(form))) });
    if (!res.ok) throw new Error();
    $('formStatus').textContent = 'Thanks! Your message has been sent.';
    form.elements.name.value = form.elements.email.value = '';
  } catch {
    $('formStatus').textContent = 'Message could not be sent. Please try again.';
  }
});

$('menuBtn').addEventListener('click', () => {
  const hidden = $('nav').classList.toggle('hidden');
  $('menuBtn').setAttribute('aria-expanded', String(!hidden));
});
$('year').textContent = new Date().getFullYear();
fetch('/api/me').then(res => res.json()).then(me => { $('adminImages').hidden = !me.loggedIn; }).catch(() => {});

fetch('/api/data')
  .then(res => res.json())
  .then(({ agents, properties }) => {
    const id = Number(new URLSearchParams(location.search).get('id'));
    const property = properties.find(x => x.id === id);
    if (property) show(property, agents, properties);
    else $('notice').textContent = 'Property not found.';
  })
  .catch(() => { $('notice').textContent = 'Could not load. Run "node server.js" and refresh.'; });
