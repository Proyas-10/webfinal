const $ = id => document.getElementById(id);
const esc = s => String(s).replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);
let agents = {};
let properties = [];
const money = n => '$' + Math.round(n).toLocaleString('en-US');
const priceText = p => money(p.price) + (p.type === 'rent' ? '/mo' : '');
const specs = p => [p.beds && `${p.beds} Bed`, `${p.baths} Bath`, `${p.area.toLocaleString('en-US')} sqft`]
  .filter(Boolean).join(' · ');

// Animations (user "reduce motion" on rakhle bondho thake)
const motion = !matchMedia('(prefers-reduced-motion: reduce)').matches;
const rise = [{ opacity: 0, transform: 'translateY(30px)' }, { opacity: 1, transform: 'none' }];
const enter = (el, delay) => el.animate(rise, { duration: 700, delay, easing: 'ease-out', fill: 'backwards' });

// Card gulo screen e asle ekta ekta kore uthe
const cardObserver = new IntersectionObserver(entries => {
  entries.filter(e => e.isIntersecting).forEach((e, i) => {
    enter(e.target, i * 120);
    cardObserver.unobserve(e.target);
  });
});
function animateCards() {
  cardObserver.disconnect();
  if (motion) [...$('grid').children].forEach(card => cardObserver.observe(card));
}

if (motion) {
  // Hero: lekha ar search box, sathe chobir halka zoom
  [...$('heroContent').children, $('searchForm')].forEach((el, i) => enter(el, i * 180));
  $('heroBg').animate([{ transform: 'scale(1.15)' }, { transform: 'scale(1)' }], { duration: 2500, easing: 'ease-out' });

  // Scroll korle section gulo fade hoye ashe
  const reveal = new IntersectionObserver(entries => entries.forEach(e => {
    if (!e.isIntersecting) return;
    e.target.classList.remove('opacity-0', 'translate-y-10');
    reveal.unobserve(e.target);
  }), { rootMargin: '0px 0px -80px' });
  document.querySelectorAll('#agents > div, #calculator, #contact').forEach(el => {
    el.classList.add('opacity-0', 'translate-y-10', 'transition', 'duration-700');
    reveal.observe(el);
  });
}

// Scroll korle header e shadow
addEventListener('scroll', () => document.querySelector('header').classList.toggle('shadow-lg', scrollY > 10), { passive: true });

// Property cards
function render(list) {
  $('count').textContent = `${list.length} found`;
  $('grid').innerHTML = list.map(p => `
    <a href="/property?id=${p.id}" class="group block border border-stone hover:shadow-xl hover:-translate-y-2 transition duration-300">
      <div class="relative overflow-hidden">
        <img src="${esc(p.image)}" alt="${esc(p.title)}" class="w-full h-56 object-cover group-hover:scale-110 transition duration-500" loading="lazy">
        <span class="absolute top-0 left-0 bg-ink text-limestone font-mono text-[11px] uppercase px-3 py-2">${p.status === 'sold' || p.status === 'rented' ? p.status : 'For ' + p.type}</span>
        ${p.featured ? '<span class="absolute top-0 right-0 bg-brass text-ink font-mono text-[11px] uppercase px-3 py-2">Featured</span>' : ''}
      </div>
      <div class="p-5">
        <p class="font-mono text-xl">${priceText(p)}</p>
        <h3 class="font-display italic text-xl mt-2">${esc(p.title)}</h3>
        <p class="font-mono text-xs uppercase text-ink/50 mt-1">${esc(p.location)}</p>
        <p class="text-sm mt-3">${specs(p)}</p>
      </div>
    </a>`).join('') || '<p class="col-span-full text-center py-10">No property found. Try another search.</p>';
  animateCards();
}

// Search / filter
let categories = [];
const title = s => s.replace(/\b\w/g, c => c.toUpperCase());

function renderCategories() {
  $('searchForm').elements.category.innerHTML = '<option value="">Any</option>' +
    categories.map(c => `<option value="${esc(c)}">${esc(title(c))}</option>`).join('');
  $('chips').innerHTML = ['', ...categories].map(c => `
    <button type="button" data-category="${esc(c)}" class="border border-stone px-4 py-2 font-mono text-xs uppercase aria-pressed:bg-ink aria-pressed:text-limestone">
      ${c ? esc(c) : 'All'} (${c ? properties.filter(p => p.category === c).length : properties.length})
    </button>`).join('');
}

function search() {
  const { type, category, keyword, min, max, beds, sort } = Object.fromEntries(new FormData($('searchForm')));
  const word = keyword.trim().toLowerCase();
  const list = properties.filter(p =>
    (!type || p.type === type) &&
    (!category || p.category === category) &&
    (!min || p.price >= +min) &&
    (!max || p.price <= +max) &&
    (!beds || p.beds >= +beds) &&
    (!word || `${p.title} ${p.location} ${p.description}`.toLowerCase().includes(word))
  );
  if (sort === 'low') list.sort((a, b) => a.price - b.price);
  if (sort === 'high') list.sort((a, b) => b.price - a.price);
  if (sort === 'new') list.sort((a, b) => b.id - a.id);
  document.querySelectorAll('[data-category]').forEach(el => el.setAttribute('aria-pressed', String(el.dataset.category === category)));
  render(list);
}

$('filters').addEventListener('input', search);
$('chips').addEventListener('click', e => {
  const chip = e.target.closest('[data-category]');
  if (!chip) return;
  $('searchForm').elements.category.value = chip.dataset.category;
  search();
});
$('resetBtn').addEventListener('click', () => {
  $('searchForm').reset();
  search();
});

$('searchForm').addEventListener('input', search);
$('searchForm').addEventListener('submit', e => {
  e.preventDefault();
  search();
  $('properties').scrollIntoView();
});

// Hero slider: chobi admin panel theke ashe
let slideTimer, current = 0;
function showSlide(i) {
  const imgs = [...$('heroBg').children];
  current = (i + imgs.length) % imgs.length;
  imgs.forEach((img, n) => img.classList.toggle('opacity-0', n !== current));
  [...$('slideDots').children].forEach((dot, n) => {
    dot.classList.toggle('bg-brass', n === current);
    dot.classList.toggle('bg-limestone/50', n !== current);
  });
  clearInterval(slideTimer);
  if (motion && imgs.length > 1) slideTimer = setInterval(() => showSlide(current + 1), 5000);
}

function renderSlides(slides) {
  $('heroBg').innerHTML = slides.map(url =>
    `<img src="${esc(url)}" alt="" class="absolute inset-0 w-full h-full object-cover transition-opacity duration-1000 opacity-0">`).join('');
  const many = slides.length > 1;
  $('slideDots').innerHTML = many ? slides.map((_, i) =>
    `<button type="button" data-slide="${i}" aria-label="Show image ${i + 1}" class="w-8 h-1.5"></button>`).join('') : '';
  for (const id of ['slidePrev', 'slideNext']) $(id).classList.toggle('md:grid', many);
  showSlide(0);
}
$('slidePrev').addEventListener('click', () => showSlide(current - 1));
$('slideNext').addEventListener('click', () => showSlide(current + 1));
$('slideDots').addEventListener('click', e => {
  if (e.target.dataset.slide) showSlide(Number(e.target.dataset.slide));
});

// Agents
function renderAgents() {
  $('agentList').innerHTML = Object.values(agents).map(a => `
  <div class="bg-limestone p-6 flex items-center gap-4">
    <div class="w-14 h-14 rounded-full bg-teal text-limestone grid place-items-center font-mono">${a.name.split(' ').map(w => w[0]).join('')}</div>
    <div>
      <p class="font-medium">${a.name}</p>
      <p class="text-sm text-ink/60">${a.role}</p>
      <a href="tel:${a.phone}" class="font-mono text-xs text-brass">${a.phone}</a>
    </div>
  </div>`).join('');
}

// Mortgage calculator
function calculate() {
  const f = Object.fromEntries(new FormData($('calc')));
  const price = Math.max(+f.price, 0);
  const down = Math.min(Math.max(+f.down, 0), 100);
  const loan = price * (1 - down / 100);
  const r = Math.max(+f.rate, 0) / 100 / 12;
  const n = Math.max(+f.years, 1) * 12;
  const monthly = r ? loan * r / (1 - Math.pow(1 + r, -n)) : loan / n;
  $('monthly').textContent = money(monthly);
  $('loanInfo').textContent = `Loan ${money(loan)} · Total interest ${money(monthly * n - loan)}`;
}
$('calc').addEventListener('input', calculate);
$('calc').addEventListener('submit', e => e.preventDefault());

// Contact form: message db.json e save hoy
$('contactForm').addEventListener('submit', async e => {
  e.preventDefault();
  const form = e.target;
  try {
    const res = await fetch('/api/messages', { method: 'POST', body: JSON.stringify(Object.fromEntries(new FormData(form))) });
    if (!res.ok) throw new Error();
    $('formStatus').textContent = 'Thanks! Your message has been sent.';
    form.reset();
  } catch {
    $('formStatus').textContent = 'Message could not be sent. Please try again.';
  }
});

// Mobile menu
$('menuBtn').addEventListener('click', () => {
  const hidden = $('nav').classList.toggle('hidden');
  $('menuBtn').setAttribute('aria-expanded', String(!hidden));
});
$('nav').addEventListener('click', () => {
  $('nav').classList.add('hidden');
  $('menuBtn').setAttribute('aria-expanded', 'false');
});

$('year').textContent = new Date().getFullYear();
calculate();

fetch('/api/data')
  .then(res => res.json())
  .then(data => {
    ({ agents, properties, categories } = data);
    properties.sort((a, b) => Boolean(b.featured) - Boolean(a.featured));
    if (data.settings.heroTitle) $('heroTitle').textContent = data.settings.heroTitle;
    if (data.settings.heroText) $('heroText').textContent = data.settings.heroText;
    renderSlides(data.slides);
    renderAgents();
    renderCategories();
    search();
  })
  .catch(() => { $('count').textContent = 'Run "node server.js" to load properties'; });
