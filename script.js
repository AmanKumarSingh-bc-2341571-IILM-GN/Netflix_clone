/* =============================================
   NETFLUX — Complete JS (All Steps Combined)
   ============================================= */

// ── CONFIG ────────────────────────────────────
const TMDB_KEY  = '8265bd1679663a7ea12ac168da84d2e8';
const TMDB_BASE = 'https://api.themoviedb.org/3';
const IMG_BASE  = 'https://image.tmdb.org/t/p/w500';
const BG_BASE   = 'https://image.tmdb.org/t/p/original';

const ROWS = [
  { id:'trendingCards', endpoint:'/trending/movie/week' },
  { id:'topRatedCards', endpoint:'/movie/top_rated' },
  { id:'actionCards',   endpoint:'/discover/movie?with_genres=28' },
  { id:'comedyCards',   endpoint:'/discover/movie?with_genres=35' },
  { id:'scifiCards',    endpoint:'/discover/movie?with_genres=878' },
];

const GENRE_NAMES = {'28':'Action','35':'Comedy','27':'Horror','10749':'Romance','878':'Sci-Fi','16':'Animation','53':'Thriller','99':'Documentary'};

// ── STATE ─────────────────────────────────────
let allMovies        = [];
let myList           = JSON.parse(localStorage.getItem('nf_mylist')   || '[]');
let continueWatching = JSON.parse(localStorage.getItem('nf_continue') || '[]');
let watchHistory     = JSON.parse(localStorage.getItem('nf_history')  || '[]');
let userRatings      = JSON.parse(localStorage.getItem('nf_ratings')  || '{}');
let allReviews       = JSON.parse(localStorage.getItem('nf_reviews')  || '{}');
let activeModal      = null;
let activeGenre      = 'all';
let genrePage        = 1;
let genreLoading     = false;
let genreExhausted   = false;
let trailerCache     = {};
let hoverTimer       = null;

// ── PAGE ROUTER ───────────────────────────────
let currentPage = 'home';
function showPage(page) {
  currentPage = page;
  document.getElementById('homePage').classList.toggle('hidden', page !== 'home');
  document.getElementById('loginPage').classList.toggle('hidden', page !== 'login');
  document.getElementById('navbar').style.background = page === 'login' ? 'rgba(0,0,0,0.75)' : '';
  window.scrollTo(0, 0);
}

document.getElementById('signInBtn').addEventListener('click', e => { e.preventDefault(); showPage('login'); });
document.getElementById('logoLink').addEventListener('click', e => { e.preventDefault(); showPage('home'); });
document.getElementById('navHome').addEventListener('click', e => { e.preventDefault(); showPage('home'); });
document.getElementById('drawerHome').addEventListener('click', e => { e.preventDefault(); showPage('home'); closeDrawer(); });
document.getElementById('drawerSignIn').addEventListener('click', e => { e.preventDefault(); showPage('login'); closeDrawer(); });

// ── LOADER ────────────────────────────────────
window.addEventListener('load', () => {
  setTimeout(() => {
    const l = document.getElementById('loader');
    l.classList.add('fade-out');
    setTimeout(() => l.style.display = 'none', 600);
  }, 1900);
});

// ── THEME ─────────────────────────────────────
const themeToggle = document.getElementById('themeToggle');
if (localStorage.getItem('nf_theme') === 'light') applyTheme('light');
function applyTheme(mode) {
  document.body.classList.toggle('light-mode', mode === 'light');
  themeToggle.textContent = mode === 'light' ? '🌑' : '🌙';
  localStorage.setItem('nf_theme', mode);
}
themeToggle.addEventListener('click', () => {
  const isLight = document.body.classList.contains('light-mode');
  applyTheme(isLight ? 'dark' : 'light');
  showToast(isLight ? '🌙 Dark mode on' : '☀️ Light mode on');
});

// ── TOAST ─────────────────────────────────────
let toastTimer;
function showToast(msg) {
  let t = document.getElementById('nfToast');
  if (!t) { t = document.createElement('div'); t.id = 'nfToast'; t.className = 'nf-toast'; document.body.appendChild(t); }
  t.textContent = msg; t.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => t.classList.remove('show'), 2500);
}

// ── NAVBAR SCROLL ─────────────────────────────
window.addEventListener('scroll', () => {
  document.getElementById('navbar').classList.toggle('scrolled', window.scrollY > 50);
});

// ── HERO EMAIL ────────────────────────────────
document.getElementById('getStartedBtn').addEventListener('click', e => {
  e.preventDefault();
  const val = document.getElementById('heroEmail').value.trim();
  if (val && !isValidEmail(val)) {
    document.getElementById('heroError').textContent = 'Please enter a valid email address.';
  } else {
    document.getElementById('heroError').textContent = '';
    showPage('login');
  }
});

// ── SEARCH ────────────────────────────────────
const searchInput   = document.getElementById('searchInput');
const searchOverlay = document.getElementById('searchOverlay');
document.getElementById('searchToggle').addEventListener('click', () => {
  searchInput.classList.toggle('active');
  if (searchInput.classList.contains('active')) searchInput.focus();
  else searchOverlay.classList.add('hidden');
});
searchInput.addEventListener('input', () => {
  const q = searchInput.value.trim().toLowerCase();
  if (q.length < 2) { searchOverlay.classList.add('hidden'); return; }
  const found = allMovies.filter(m => (m.title||m.name||'').toLowerCase().includes(q));
  renderSearchResults(found);
  searchOverlay.classList.remove('hidden');
});
document.getElementById('closeSearch').addEventListener('click', () => searchOverlay.classList.add('hidden'));
function renderSearchResults(movies) {
  const grid = document.getElementById('searchResults');
  grid.innerHTML = movies.length ? '' : '<p style="color:var(--muted);padding:20px 0">No results found.</p>';
  movies.slice(0, 20).forEach(m => grid.appendChild(buildCard(m)));
}

// ── MY LIST NAV ───────────────────────────────
document.getElementById('myListNavBtn').addEventListener('click', e => {
  e.preventDefault(); document.getElementById('myListRow').scrollIntoView({ behavior:'smooth' });
});

// ── FETCH HELPERS ─────────────────────────────
async function fetchRow(endpoint) {
  const sep = endpoint.includes('?') ? '&' : '?';
  const res = await fetch(`${TMDB_BASE}${endpoint}${sep}api_key=${TMDB_KEY}&language=en-US&page=1`);
  return (await res.json()).results || [];
}
async function initRows() {
  for (const row of ROWS) {
    try {
      const movies = await fetchRow(row.endpoint);
      allMovies.push(...movies);
      renderRow(row.id, movies);
    } catch(e) {}
  }
  updateMyListRow(); updateContinueRow();
}
function renderRow(id, movies) {
  const c = document.getElementById(id);
  if (!c) return;
  c.innerHTML = '';
  movies.forEach(m => c.appendChild(buildCard(m)));
  setupKeyboardNav(c);
}

// ── LAZY LOADING ──────────────────────────────
const lazyObs = new IntersectionObserver(entries => {
  entries.forEach(e => {
    if (e.isIntersecting && e.target.dataset.src) {
      e.target.src = e.target.dataset.src;
      e.target.removeAttribute('data-src');
      lazyObs.unobserve(e.target);
    }
  });
}, { rootMargin:'200px 0px' });

// ── BUILD CARD ────────────────────────────────
function buildCard(movie, progress = null) {
  const inList  = myList.some(m => m.id === movie.id);
  const title   = movie.title || movie.name || 'Untitled';
  const rating  = movie.vote_average ? movie.vote_average.toFixed(1) : 'N/A';
  const poster  = movie.poster_path ? IMG_BASE + movie.poster_path : null;

  const card = document.createElement('div');
  card.className = 'movie-card';
  card.setAttribute('data-id', movie.id);
  card.setAttribute('tabindex', '0');
  card.setAttribute('role', 'button');
  card.setAttribute('aria-label', title);

  const progressBar = progress !== null ? `<div class="progress-bar-wrap"><div class="progress-bar-fill" style="width:${progress}%"></div></div>` : '';

  card.innerHTML = `
    <div class="movie-card-img-wrap">
      ${poster
        ? `<img data-src="${poster}" src="data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 2 3'%3E%3C/svg%3E" alt="${title}" style="transition:opacity 0.4s ease"/>`
        : `<div style="width:100%;height:100%;background:var(--card);display:flex;align-items:center;justify-content:center;color:var(--muted);font-size:12px;text-align:center;padding:10px">${title}</div>`
      }
      ${progressBar}
      <div class="movie-card-overlay">
        <div class="card-title">${title}</div>
        <div class="card-actions">
          <button class="card-btn card-btn-play" title="Play">
            <svg width="12" height="12" viewBox="0 0 24 24" fill="black"><polygon points="5,3 19,12 5,21"/></svg>
          </button>
          <button class="card-btn card-btn-add ${inList?'added':''}" data-id="${movie.id}">
            ${inList?'✓':'+'}
          </button>
          <span class="card-rating">★ ${rating}</span>
        </div>
      </div>
    </div>`;

  const img = card.querySelector('img[data-src]');
  if (img) lazyObs.observe(img);

  const openFn = e => { if (e.target.closest('.card-btn-add')) return; openModal(movie); };
  card.addEventListener('click', openFn);
  card.addEventListener('keydown', e => { if (e.key==='Enter'||e.key===' ') { e.preventDefault(); openFn(e); }});
  card.querySelector('.card-btn-add').addEventListener('click', e => { e.stopPropagation(); toggleMyList(movie, card.querySelector('.card-btn-add')); });
  card.querySelector('.card-btn-play').addEventListener('click', e => { e.stopPropagation(); addToContinue(movie); openModal(movie); });
  return card;
}

// ── KEYBOARD NAV ──────────────────────────────
function setupKeyboardNav(container) {
  container.addEventListener('keydown', e => {
    const cards = [...container.querySelectorAll('.movie-card')];
    const idx = cards.indexOf(document.activeElement);
    if (idx === -1) return;
    if (e.key==='ArrowRight') { e.preventDefault(); cards[Math.min(idx+1,cards.length-1)]?.focus(); }
    if (e.key==='ArrowLeft')  { e.preventDefault(); cards[Math.max(idx-1,0)]?.focus(); }
  });
}

// ── SCROLL BUTTONS ────────────────────────────
document.querySelectorAll('.scroll-btn').forEach(btn => {
  btn.addEventListener('click', () => {
    const row = document.getElementById(btn.dataset.row);
    if (row) row.scrollBy({ left: btn.classList.contains('scroll-left') ? -600 : 600, behavior:'smooth' });
  });
});

// ── MY LIST ───────────────────────────────────
function toggleMyList(movie, btn) {
  const idx = myList.findIndex(m => m.id === movie.id);
  if (idx === -1) { myList.push(movie); showToast('✓ Added to My List'); }
  else { myList.splice(idx, 1); showToast('Removed from My List'); }
  localStorage.setItem('nf_mylist', JSON.stringify(myList));
  document.querySelectorAll(`.card-btn-add[data-id="${movie.id}"]`).forEach(b => {
    const inL = myList.some(m => m.id === movie.id);
    b.textContent = inL ? '✓' : '+';
    b.classList.toggle('added', inL);
  });
  updateMyListRow();
  const wBtn = document.getElementById('modalWatchlistBtn');
  if (wBtn && activeModal?.id === movie.id) wBtn.textContent = myList.some(m=>m.id===movie.id) ? '✓ In My List' : '+ My List';
}
function updateMyListRow() {
  const row = document.getElementById('myListRow'), cards = document.getElementById('myListCards');
  if (!row||!cards) return;
  if (!myList.length) { row.classList.add('hidden'); return; }
  row.classList.remove('hidden'); cards.innerHTML = '';
  myList.forEach(m => cards.appendChild(buildCard(m))); setupKeyboardNav(cards);
}

// ── CONTINUE WATCHING ─────────────────────────
function addToContinue(movie) {
  const idx = continueWatching.findIndex(m => m.id === movie.id);
  const progress = idx === -1 ? Math.floor(Math.random()*60+30) : continueWatching[idx].progress;
  if (idx !== -1) continueWatching.splice(idx, 1);
  continueWatching.unshift({ ...movie, progress });
  continueWatching = continueWatching.slice(0, 10);
  localStorage.setItem('nf_continue', JSON.stringify(continueWatching));
  updateContinueRow();
}
function updateContinueRow() {
  const row = document.getElementById('continueRow'), cards = document.getElementById('continueCards');
  if (!row||!cards) return;
  if (!continueWatching.length) { row.classList.add('hidden'); return; }
  row.classList.remove('hidden'); cards.innerHTML = '';
  continueWatching.forEach(m => cards.appendChild(buildCard(m, m.progress))); setupKeyboardNav(cards);
}

// ── WATCH HISTORY ─────────────────────────────
function addToHistory(movie) {
  const idx = watchHistory.findIndex(m => m.id === movie.id);
  if (idx !== -1) watchHistory.splice(idx, 1);
  watchHistory.unshift(movie);
  watchHistory = watchHistory.slice(0, 30);
  localStorage.setItem('nf_history', JSON.stringify(watchHistory));
}

// ── MODAL ─────────────────────────────────────
async function openModal(movie) {
  activeModal = movie;
  addToHistory(movie);
  const title    = movie.title || movie.name || 'Untitled';
  const backdrop = movie.backdrop_path ? BG_BASE+movie.backdrop_path : movie.poster_path ? BG_BASE+movie.poster_path : '';
  const inList   = myList.some(m => m.id === movie.id);

  document.getElementById('modalTitle').textContent    = title;
  document.getElementById('modalDesc').textContent     = movie.overview || 'No description available.';
  document.getElementById('modalRating').textContent   = movie.vote_average ? '⭐ '+movie.vote_average.toFixed(1)+'/10' : 'N/A';
  document.getElementById('modalBackdrop').src         = backdrop;
  document.getElementById('modalMeta').innerHTML       = `<span>${(movie.release_date||'').slice(0,4)}</span>`;
  document.getElementById('modalGenres').textContent   = '';
  document.getElementById('trailerFrame').src          = '';
  document.getElementById('modalTrailerWrap').classList.add('hidden');
  document.getElementById('modalWatchlistBtn').textContent = inList ? '✓ In My List' : '+ My List';
  document.getElementById('similarGrid').innerHTML     = '<div class="similar-skeleton"></div><div class="similar-skeleton"></div><div class="similar-skeleton"></div><div class="similar-skeleton"></div>';

  const modal = document.getElementById('movieModal');
  modal.classList.remove('hidden'); modal.classList.add('visible');
  document.body.style.overflow = 'hidden';
  document.getElementById('modalClose').focus();

  // Details
  try {
    const data = await (await fetch(`${TMDB_BASE}/movie/${movie.id}?api_key=${TMDB_KEY}&language=en-US`)).json();
    document.getElementById('modalGenres').textContent = (data.genres||[]).map(g=>g.name).join(', ')||'N/A';
    if (data.runtime) document.getElementById('modalMeta').innerHTML += `<span>${data.runtime} min</span>`;
  } catch(_) {}

  // Trailer
  try {
    const data = await (await fetch(`${TMDB_BASE}/movie/${movie.id}/videos?api_key=${TMDB_KEY}&language=en-US`)).json();
    const clip = (data.results||[]).find(v=>v.type==='Trailer'&&v.site==='YouTube')||(data.results||[])[0];
    if (clip) { document.getElementById('trailerFrame').src=`https://www.youtube.com/embed/${clip.key}?autoplay=0&rel=0`; document.getElementById('modalTrailerWrap').classList.remove('hidden'); }
  } catch(_) {}

  // Similar
  try {
    const data = await (await fetch(`${TMDB_BASE}/movie/${movie.id}/similar?api_key=${TMDB_KEY}`)).json();
    const movies = (data.results||[]).slice(0,8).filter(m=>m.poster_path);
    const grid = document.getElementById('similarGrid');
    grid.innerHTML = '';
    if (movies.length) movies.forEach(m => { const c=buildCard(m); c.style.width='100%'; grid.appendChild(c); });
    else grid.innerHTML = '<p style="color:var(--muted);font-size:14px">No similar movies found.</p>';
  } catch(_) {}

  // Rating
  initStarRating(movie.id);
  // Reviews
  initReviews(movie.id);

  // Buttons
  document.getElementById('modalWatchlistBtn').onclick = () => toggleMyList(movie, document.getElementById('modalWatchlistBtn'));
  document.getElementById('modalPlayBtn').onclick = () => { addToContinue(movie); showToast('▶ Added to Continue Watching'); };
}

function closeModal() {
  document.getElementById('movieModal').classList.add('hidden');
  document.getElementById('movieModal').classList.remove('visible');
  document.body.style.overflow = '';
  document.getElementById('trailerFrame').src = '';
  activeModal = null;
}
document.getElementById('modalClose').addEventListener('click', closeModal);
document.getElementById('modalOverlay').addEventListener('click', closeModal);

// ── STAR RATING ───────────────────────────────
function initStarRating(movieId) {
  const stars = document.querySelectorAll('#starRating .star');
  const label = document.getElementById('ratingLabel');
  const texts = ['','Hated it','Didn\'t like it','It was OK','Liked it','Loved it!'];
  const saved = userRatings[movieId] || 0;
  function render(val) {
    stars.forEach((s,i) => { s.classList.toggle('active', i<val); s.classList.remove('hovered'); });
    label.textContent = val ? `${texts[val]} (${val}/5)` : 'Tap to rate';
  }
  render(saved);
  stars.forEach((star, idx) => {
    star.onmouseenter = () => stars.forEach((s,i) => s.classList.toggle('hovered', i<=idx));
    star.onmouseleave = () => stars.forEach(s => s.classList.remove('hovered'));
    star.onclick = () => {
      const v = idx+1; userRatings[movieId] = v;
      localStorage.setItem('nf_ratings', JSON.stringify(userRatings));
      render(v); showToast(`⭐ Rated ${v}/5 — ${texts[v]}`);
    };
  });
}

// ── REVIEWS ───────────────────────────────────
function initReviews(movieId) {
  const input   = document.getElementById('reviewInput');
  const counter = document.getElementById('reviewCharCount');
  const btn     = document.getElementById('submitReviewBtn');
  const list    = document.getElementById('reviewsList');
  const countEl = document.getElementById('reviewCount');
  input.value = ''; counter.textContent = '0 / 500'; btn.disabled = true;

  function renderReviews() {
    const reviews = allReviews[movieId] || [];
    countEl.textContent = reviews.length ? `(${reviews.length})` : '';
    list.innerHTML = '';
    if (!reviews.length) { list.innerHTML = '<p class="reviews-empty">No reviews yet. Be the first!</p>'; return; }
    reviews.forEach((r,idx) => {
      const session = JSON.parse(localStorage.getItem('nf_session')||'null');
      const isOwn   = session && r.author === session.name;
      const card    = document.createElement('div');
      card.className = 'review-card';
      card.innerHTML = `
        <div class="review-card-header">
          <div><div class="review-author">${escHtml(r.author)}</div><div class="review-date">${r.date}</div></div>
          <div class="review-stars">${'★'.repeat(r.stars)}${'☆'.repeat(5-r.stars)}</div>
        </div>
        <div class="review-text">${escHtml(r.text)}</div>
        ${isOwn?`<button class="review-delete" data-idx="${idx}">🗑 Delete</button>`:''}`;
      card.querySelector('.review-delete')?.addEventListener('click', () => {
        allReviews[movieId].splice(idx,1);
        localStorage.setItem('nf_reviews', JSON.stringify(allReviews));
        renderReviews(); showToast('Review deleted');
      });
      list.appendChild(card);
    });
  }
  renderReviews();

  input.oninput = () => { const l=input.value.length; counter.textContent=`${l} / 500`; btn.disabled=l<3; };
  btn.onclick = () => {
    const text = input.value.trim();
    if (text.length < 3) return;
    const session = JSON.parse(localStorage.getItem('nf_session')||'null');
    if (!allReviews[movieId]) allReviews[movieId] = [];
    allReviews[movieId].unshift({
      author: session?.name||'Anonymous', text,
      stars: userRatings[movieId]||0,
      date: new Date().toLocaleDateString('en-IN',{day:'numeric',month:'short',year:'numeric'})
    });
    localStorage.setItem('nf_reviews', JSON.stringify(allReviews));
    input.value=''; counter.textContent='0 / 500'; btn.disabled=true;
    renderReviews(); showToast('✍️ Review posted!');
  };
}

// ── HOVER TRAILER ─────────────────────────────
document.addEventListener('mouseover', async e => {
  const card = e.target.closest('.movie-card');
  if (!card) return;
  const movieId = card.dataset.id;
  if (!movieId) return;
  clearTimeout(hoverTimer);
  hoverTimer = setTimeout(async () => {
    if (card.querySelector('.card-trailer-wrap')) return;
    let key = trailerCache[movieId];
    if (!key) {
      try {
        const data = await (await fetch(`${TMDB_BASE}/movie/${movieId}/videos?api_key=${TMDB_KEY}`)).json();
        const clip = (data.results||[]).find(v=>v.type==='Trailer'&&v.site==='YouTube')||(data.results||[])[0];
        if (clip) { key=clip.key; trailerCache[movieId]=key; }
      } catch(_) {}
    }
    if (!key||!card.matches(':hover')) return;
    const wrap = document.createElement('div');
    wrap.className = 'card-trailer-wrap';
    wrap.innerHTML = `<iframe src="https://www.youtube.com/embed/${key}?autoplay=1&mute=1&loop=1&playlist=${key}&controls=0&modestbranding=1&rel=0" allow="autoplay; encrypted-media" allowfullscreen></iframe>`;
    card.querySelector('.movie-card-img-wrap')?.appendChild(wrap);
  }, 900);
});
document.addEventListener('mouseout', e => {
  const card = e.target.closest('.movie-card');
  if (!card) return;
  clearTimeout(hoverTimer);
  card.querySelector('.card-trailer-wrap')?.remove();
});

// ── GENRE FILTER ──────────────────────────────
document.querySelectorAll('.genre-tab').forEach(tab => {
  tab.addEventListener('click', () => {
    document.querySelectorAll('.genre-tab').forEach(t => t.classList.remove('active'));
    tab.classList.add('active');
    const genre = tab.dataset.genre;
    activeGenre=genre; genrePage=1; genreExhausted=false;
    const allRows   = document.getElementById('mainContent').querySelectorAll('.movie-row:not(#genreResultsRow)');
    const resultRow = document.getElementById('genreResultsRow');
    if (genre==='all') { resultRow.classList.add('hidden'); allRows.forEach(r=>r.style.display=''); }
    else {
      allRows.forEach(r=>r.style.display='none');
      resultRow.classList.remove('hidden');
      document.getElementById('genreResultsGrid').innerHTML='';
      document.getElementById('genreResultsTitle').textContent=(GENRE_NAMES[genre]||'Genre')+' Movies';
      loadGenrePage(genre,1);
    }
  });
});
document.getElementById('loadMoreBtn').addEventListener('click', () => {
  if (!genreLoading&&!genreExhausted) { genrePage++; loadGenrePage(activeGenre,genrePage); }
});
window.addEventListener('scroll', () => {
  if (activeGenre==='all'||genreLoading||genreExhausted) return;
  const wrap = document.getElementById('loadMoreWrap');
  if (wrap && wrap.getBoundingClientRect().top < window.innerHeight+300) { genrePage++; loadGenrePage(activeGenre,genrePage); }
});
async function loadGenrePage(genre, page) {
  if (genreLoading) return;
  genreLoading=true;
  const btn = document.getElementById('loadMoreBtn');
  btn.textContent='Loading…'; btn.classList.add('loading');
  try {
    const data = await (await fetch(`${TMDB_BASE}/discover/movie?api_key=${TMDB_KEY}&with_genres=${genre}&sort_by=popularity.desc&page=${page}`)).json();
    const movies = data.results||[];
    allMovies.push(...movies);
    const grid = document.getElementById('genreResultsGrid');
    movies.forEach(m => { const c=buildCard(m); c.style.width='100%'; grid.appendChild(c); });
    document.getElementById('genreResultsCount').textContent=`${(data.total_results||0).toLocaleString()} titles`;
    if (page>=(data.total_pages||1)||page>=10) { genreExhausted=true; btn.textContent='No more results'; btn.classList.add('loading'); }
    else { btn.textContent='Load More'; btn.classList.remove('loading'); }
  } catch(_) { btn.textContent='Load More'; btn.classList.remove('loading'); }
  genreLoading=false;
}

// ── MOBILE DRAWER ─────────────────────────────
function openDrawer() { document.getElementById('mobileDrawer').classList.add('open'); document.getElementById('hamburgerBtn').classList.add('open'); document.body.style.overflow='hidden'; }
function closeDrawer() { document.getElementById('mobileDrawer').classList.remove('open'); document.getElementById('hamburgerBtn').classList.remove('open'); document.body.style.overflow=''; }
document.getElementById('hamburgerBtn').addEventListener('click', () => document.getElementById('mobileDrawer').classList.contains('open') ? closeDrawer() : openDrawer());
document.getElementById('drawerOverlay').addEventListener('click', closeDrawer);
document.getElementById('drawerClose').addEventListener('click', closeDrawer);
document.getElementById('drawerMyList').addEventListener('click', e => { e.preventDefault(); closeDrawer(); document.getElementById('myListRow').scrollIntoView({behavior:'smooth'}); });
document.getElementById('drawerThemeBtn').addEventListener('click', () => {
  const isLight = document.body.classList.contains('light-mode');
  applyTheme(isLight?'dark':'light'); showToast(isLight?'🌙 Dark mode on':'☀️ Light mode on'); closeDrawer();
});
let touchStartX=0;
document.getElementById('drawerPanel').addEventListener('touchstart', e=>{touchStartX=e.touches[0].clientX;},{passive:true});
document.getElementById('drawerPanel').addEventListener('touchend', e=>{if(touchStartX-e.changedTouches[0].clientX>60)closeDrawer();},{passive:true});

// ── PROFILE ───────────────────────────────────
function initProfile() {
  const session = JSON.parse(localStorage.getItem('nf_session')||'null');
  if (session) {
    document.getElementById('signInBtn').classList.add('hidden');
    document.getElementById('profileWrap').classList.remove('hidden');
    const init = (session.name||session.email||'U')[0].toUpperCase();
    ['profileInitial','profileInitialLg','profileInitialXl'].forEach(id => { const el=document.getElementById(id); if(el) el.textContent=init; });
    document.getElementById('profileName').textContent    = session.name||'User';
    document.getElementById('profileEmailSm').textContent = session.email||'';
  }
  const btn=document.getElementById('profileBtn'), dd=document.getElementById('profileDropdown');
  btn?.addEventListener('click', e => { e.stopPropagation(); dd.classList.toggle('hidden'); });
  document.addEventListener('click', () => dd?.classList.add('hidden'));
  document.getElementById('signOutBtn')?.addEventListener('click', () => {
    localStorage.removeItem('nf_session'); showToast('👋 Signed out'); setTimeout(()=>location.reload(),900);
  });
  document.getElementById('manageListBtn')?.addEventListener('click', () => {
    dd.classList.add('hidden'); document.getElementById('myListRow').scrollIntoView({behavior:'smooth'});
  });
  document.getElementById('viewProfileBtn')?.addEventListener('click', () => {
    dd.classList.add('hidden'); openProfileModal(session);
  });
  document.getElementById('profileModalClose')?.addEventListener('click', closeProfileModal);
  document.getElementById('profileModalOverlay')?.addEventListener('click', closeProfileModal);
  document.getElementById('drawerProfileLink')?.addEventListener('click', e => {
    e.preventDefault(); closeDrawer(); openProfileModal(session);
  });
}
function openProfileModal(session) {
  if (!session) { showToast('Please sign in first'); return; }
  const init = (session.name||'U')[0].toUpperCase();
  document.getElementById('profileInitialXl').textContent = init;
  document.getElementById('profilePageName').textContent  = session.name||'User';
  document.getElementById('profilePageEmail').textContent = session.email||'';
  document.getElementById('profileJoined').textContent    = new Date().getFullYear();
  document.getElementById('statMyList').textContent       = myList.length;
  document.getElementById('statContinue').textContent     = continueWatching.length;
  document.getElementById('statWatched').textContent      = watchHistory.length;
  const grid = document.getElementById('profileHistory');
  grid.innerHTML = '';
  if (!watchHistory.length) grid.innerHTML='<p class="profile-empty">No watch history yet.</p>';
  else watchHistory.slice(0,12).forEach(m => { const c=buildCard(m); c.style.width='100%'; grid.appendChild(c); });
  document.getElementById('profileModal').classList.remove('hidden');
  document.body.style.overflow='hidden';
}
function closeProfileModal() { document.getElementById('profileModal').classList.add('hidden'); document.body.style.overflow=''; }

// ── AUTH FORMS ────────────────────────────────
function switchAuthTab(tab) {
  document.getElementById('signinForm').classList.toggle('hidden', tab!=='signin');
  document.getElementById('signupForm').classList.toggle('hidden', tab!=='signup');
  document.getElementById('tabSignIn').classList.toggle('active', tab==='signin');
  document.getElementById('tabSignUp').classList.toggle('active', tab==='signup');
}
document.getElementById('signinForm').addEventListener('submit', e => {
  e.preventDefault();
  const email=document.getElementById('siEmail'), pw=document.getElementById('siPassword');
  let ok=true;
  ['siEmailErr','siPasswordErr','siGlobalErr'].forEach(id => document.getElementById(id).textContent='');
  [email,pw].forEach(i => i.classList.remove('error'));
  if (!email.value.trim()) { document.getElementById('siEmailErr').textContent='Email is required.'; email.classList.add('error'); ok=false; }
  else if (!isValidEmail(email.value.trim())) { document.getElementById('siEmailErr').textContent='Invalid email.'; email.classList.add('error'); ok=false; }
  if (!pw.value) { document.getElementById('siPasswordErr').textContent='Password is required.'; pw.classList.add('error'); ok=false; }
  if (!ok) return;
  const users = JSON.parse(localStorage.getItem('nf_users')||'[]');
  const user  = users.find(u => u.email===email.value.trim());
  if (!user) { document.getElementById('siGlobalErr').textContent='No account found.'; return; }
  if (user.password!==pw.value) { document.getElementById('siGlobalErr').textContent='Incorrect password.'; return; }
  localStorage.setItem('nf_session', JSON.stringify({email:user.email,name:user.name}));
  showToast(`👋 Welcome back, ${user.name}!`);
  setTimeout(() => { showPage('home'); initProfile(); }, 900);
});
document.getElementById('signupForm').addEventListener('submit', e => {
  e.preventDefault();
  const name=document.getElementById('suName'), email=document.getElementById('suEmail'),
        pw=document.getElementById('suPassword'), conf=document.getElementById('suConfirm');
  let ok=true;
  ['suNameErr','suEmailErr','suPasswordErr','suConfirmErr','suGlobalErr'].forEach(id=>document.getElementById(id).textContent='');
  [name,email,pw,conf].forEach(i=>i.classList.remove('error'));
  if (!name.value.trim()) { document.getElementById('suNameErr').textContent='Name required.'; name.classList.add('error'); ok=false; }
  if (!email.value.trim()||!isValidEmail(email.value.trim())) { document.getElementById('suEmailErr').textContent='Valid email required.'; email.classList.add('error'); ok=false; }
  if (pw.value.length<6) { document.getElementById('suPasswordErr').textContent='Min 6 characters.'; pw.classList.add('error'); ok=false; }
  if (pw.value!==conf.value) { document.getElementById('suConfirmErr').textContent='Passwords don\'t match.'; conf.classList.add('error'); ok=false; }
  if (!ok) return;
  const users = JSON.parse(localStorage.getItem('nf_users')||'[]');
  if (users.find(u=>u.email===email.value.trim())) { document.getElementById('suGlobalErr').textContent='Email already registered.'; return; }
  users.push({name:name.value.trim(),email:email.value.trim(),password:pw.value});
  localStorage.setItem('nf_users', JSON.stringify(users));
  localStorage.setItem('nf_session', JSON.stringify({email:email.value.trim(),name:name.value.trim()}));
  showToast(`🎉 Welcome, ${name.value.trim()}!`);
  setTimeout(() => { showPage('home'); initProfile(); }, 900);
});

// ── HERO BG ───────────────────────────────────
async function setHeroBg() {
  try {
    const movies = await fetchRow('/trending/movie/week');
    const pick = movies.find(m=>m.backdrop_path);
    if (pick) document.getElementById('heroBg').src = BG_BASE+pick.backdrop_path;
  } catch(_) {}
}

// ── SKELETONS ─────────────────────────────────
function renderSkeletons() {
  ROWS.forEach(row => {
    const c = document.getElementById(row.id);
    if (!c) return;
    c.innerHTML = '';
    for (let i=0;i<8;i++) { const s=document.createElement('div'); s.className='skeleton-card'; c.appendChild(s); }
  });
}

// ── KEYBOARD GLOBALS ──────────────────────────
document.addEventListener('keydown', e => {
  if (e.key==='Escape') { if (activeModal) { closeModal(); return; } if (!document.getElementById('searchOverlay').classList.contains('hidden')) { document.getElementById('searchOverlay').classList.add('hidden'); return; } }
  if (e.key==='/'&&document.activeElement.tagName!=='INPUT'&&document.activeElement.tagName!=='TEXTAREA') { e.preventDefault(); searchInput.classList.add('active'); searchInput.focus(); }
  if (e.key==='t'&&document.activeElement.tagName!=='INPUT'&&document.activeElement.tagName!=='TEXTAREA') { const isLight=document.body.classList.contains('light-mode'); applyTheme(isLight?'dark':'light'); showToast(isLight?'🌙 Dark':'☀️ Light'); }
});

// ── UTILS ─────────────────────────────────────
function isValidEmail(e) { return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(e); }
function escHtml(s) { return s.replace(/&/g,'&amp;').replace(/</g,'<').replace(/>/g,'>').replace(/"/g,'"'); }

// ── PWA ───────────────────────────────────────
let deferredPrompt = null;
window.addEventListener('beforeinstallprompt', e => {
  e.preventDefault(); deferredPrompt=e;
  setTimeout(() => {
    const b=document.createElement('div'); b.className='pwa-banner'; b.id='pwaBanner';
    b.innerHTML=`<div class="pwa-banner-icon">📱</div><div class="pwa-banner-text"><strong>Install Netflux</strong><span>Add to your home screen</span></div><div class="pwa-banner-actions"><button class="pwa-install-btn" id="pwaInstall">Install</button><button class="pwa-dismiss-btn" id="pwaDismiss">✕</button></div>`;
    document.body.appendChild(b);
    setTimeout(()=>b.classList.add('show'),100);
    document.getElementById('pwaInstall').onclick=async()=>{ b.classList.remove('show'); if(deferredPrompt){deferredPrompt.prompt();const r=await deferredPrompt.userChoice;if(r.outcome==='accepted')showToast('🎉 Netflux installed!');deferredPrompt=null;} setTimeout(()=>b.remove(),400); };
    document.getElementById('pwaDismiss').onclick=()=>{ b.classList.remove('show'); setTimeout(()=>b.remove(),400); };
  }, 4000);
});

// ── INIT ──────────────────────────────────────
renderSkeletons();
setHeroBg();
initRows();
initProfile();
