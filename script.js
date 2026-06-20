/* =============================================
   InfoPulse - Smart API Dashboard
   All Interactive Logic & Real API Integrations
   ============================================= */

// ── Particle Background Engine ──────────────────────────────────────
(function initParticles() {
    const canvas = document.getElementById('particleCanvas');
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    let particles = [];

    function resize() {
        canvas.width = window.innerWidth;
        canvas.height = window.innerHeight;
    }
    window.addEventListener('resize', resize);
    resize();

    class Particle {
        constructor() { this.reset(); }
        reset() {
            this.x = Math.random() * canvas.width;
            this.y = Math.random() * canvas.height;
            this.vx = (Math.random() - 0.5) * 0.3;
            this.vy = (Math.random() - 0.5) * 0.3;
            this.size = Math.random() * 2;
            this.alpha = Math.random() * 0.3;
        }
        update() {
            this.x += this.vx;
            this.y += this.vy;
            if (this.x < 0 || this.x > canvas.width || this.y < 0 || this.y > canvas.height) this.reset();
        }
        draw() {
            ctx.fillStyle = `rgba(0, 105, 111, ${this.alpha})`;
            ctx.beginPath();
            ctx.arc(this.x, this.y, this.size, 0, Math.PI * 2);
            ctx.fill();
        }
    }

    for (let i = 0; i < 40; i++) particles.push(new Particle());

    function animate() {
        ctx.clearRect(0, 0, canvas.width, canvas.height);
        particles.forEach(p => { p.update(); p.draw(); });
        requestAnimationFrame(animate);
    }
    animate();
})();

// ── State Management & Local Storage ────────────────────────────────
const Storage = {
    get: (key, defaultVal) => { try { return JSON.parse(localStorage.getItem(key)) || defaultVal; } catch(e) { return defaultVal; } },
    set: (key, val) => { try { localStorage.setItem(key, JSON.stringify(val)); } catch(e) {} },
};

let state = {
    requests: Storage.get('reqCount', 1248),
    favorites: Storage.get('favList', []),
    history: Storage.get('apiLogs', []),
    theme: Storage.get('theme', 'light')
};

// ── UI Helpers: Toasts & Counters ───────────────────────────────────
function showToast(message, type = 'success') {
    const container = document.getElementById('toast-container');
    if (!container) return;
    const toast = document.createElement('div');
    toast.className = `toast ${type === 'error' ? 'toast-error' : ''}`;
    toast.innerHTML = `<span class="material-symbols-outlined">${type === 'error' ? 'error' : 'check_circle'}</span> ${message}`;
    container.appendChild(toast);
    setTimeout(() => toast.classList.add('show'), 10);
    setTimeout(() => {
        toast.classList.remove('show');
        setTimeout(() => toast.remove(), 300);
    }, 3000);
}

function updateCounters() {
    const reqEl = document.getElementById('req-counter');
    const favEl = document.getElementById('fav-counter');
    if (reqEl) reqEl.innerText = state.requests.toLocaleString();
    if (favEl) favEl.innerText = state.favorites.length.toLocaleString();
}

function logRequest(endpoint, status, latency) {
    state.requests++;
    state.history.unshift({
        timestamp: new Date().toLocaleTimeString(),
        endpoint,
        method: 'GET',
        status,
        latency: `${latency}ms`
    });
    if (state.history.length > 50) state.history.pop();
    Storage.set('reqCount', state.requests);
    Storage.set('apiLogs', state.history);
    updateCounters();
}

// ── Offline Detection ───────────────────────────────────────────────
window.addEventListener('online', () => {
    document.getElementById('offline-banner')?.classList.remove('active');
    document.body.classList.remove('is-offline');
    showToast('Internet connection restored', 'success');
});
window.addEventListener('offline', () => {
    document.getElementById('offline-banner')?.classList.add('active');
    document.body.classList.add('is-offline');
    showToast('You are currently offline', 'error');
});

// ── API Fetchers & Renderers ─────────────────────────────────────────

// 1. Weather API (Open-Meteo)
let weatherDataCache = null;
async function fetchWeather(city = 'London') {
    const container = document.getElementById('weather-content');
    if (!container) return;
    container.innerHTML = `<div class="spinner"></div>`;
    const startTime = Date.now();
    try {
        const geoRes = await fetch(`https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(city)}&count=1&language=en&format=json`);
        if (!geoRes.ok) throw new Error(`Geocoding error: ${geoRes.status}`);
        const geoData = await geoRes.json();
        if (!geoData.results || geoData.results.length === 0) throw new Error(`City "${city}" not found. Try a different name.`);

        const { latitude, longitude, name, country } = geoData.results[0];

        const weatherRes = await fetch(`https://api.open-meteo.com/v1/forecast?latitude=${latitude}&longitude=${longitude}&current=temperature_2m,relative_humidity_2m,weather_code,wind_speed_10m&timezone=auto`);
        if (!weatherRes.ok) throw new Error(`Weather fetch error: ${weatherRes.status}`);
        const weatherData = await weatherRes.json();

        const current = weatherData.current;
        const code = current.weather_code || 0;
        const icon = code === 0 ? 'wb_sunny' : code < 3 ? 'partly_cloudy_day' : code < 60 ? 'cloud' : 'rainy';
        const updatedAt = new Date().toLocaleTimeString();
        weatherDataCache = { city: `${name}, ${country}`, temp: current.temperature_2m, humidity: current.relative_humidity_2m, wind: current.wind_speed_10m, time: updatedAt };

        container.innerHTML = `
            <div class="weather-main">
                <span class="material-symbols-outlined" style="font-size:48px;color:var(--primary);">${icon}</span>
                <div>
                    <div class="weather-temp">${current.temperature_2m}°C</div>
                    <div class="weather-data-label" style="font-size:15px;font-weight:600;">${name}, ${country}</div>
                </div>
            </div>
            <div class="weather-data-grid">
                <div class="weather-data-item">
                    <span class="weather-data-label">Humidity</span>
                    <span class="weather-data-value">${current.relative_humidity_2m}%</span>
                </div>
                <div class="weather-data-item">
                    <span class="weather-data-label">Wind Speed</span>
                    <span class="weather-data-value">${current.wind_speed_10m} km/h</span>
                </div>
            </div>
            <div style="margin-top:12px;font-size:11px;color:var(--outline);text-align:right;">Updated: ${updatedAt}</div>
        `;
        logRequest('/v1/forecast (Weather)', 200, Date.now() - startTime);
    } catch (err) {
        logRequest('/v1/forecast (Weather)', 500, Date.now() - startTime);
        container.innerHTML = `
            <div class="error-state">
                <span class="material-symbols-outlined" style="font-size:32px;">error</span>
                <p>${err.message}</p>
                <button class="btn-retry" onclick="fetchWeather('${city.replace(/'/g, "\\'")}')">Retry</button>
            </div>
        `;
    }
}

// 2. News API (Spaceflight News)
let newsDataCache = null;
async function fetchNews() {
    const container = document.getElementById('news-content');
    if (!container) return;
    container.innerHTML = `<div class="spinner"></div>`;
    const startTime = Date.now();
    try {
        const res = await fetch(`https://api.spaceflightnewsapi.net/v4/articles/?limit=4`);
        if (!res.ok) throw new Error(`News API error: ${res.status}`);
        const data = await res.json();
        if (!data.results || data.results.length === 0) throw new Error('No articles found.');
        newsDataCache = data.results;

        container.innerHTML = data.results.map(article => `
            <a href="${article.url}" target="_blank" rel="noopener" class="news-article">
                <img src="${article.image_url || ''}" alt="${article.title}"
                    onerror="this.style.display='none'" loading="lazy" />
                <h4 class="news-title">${article.title}</h4>
                <div class="news-meta">
                    <span>${article.news_site}</span>
                    <span>${new Date(article.published_at).toLocaleDateString()}</span>
                </div>
            </a>
        `).join('');
        logRequest('/v4/articles (News)', 200, Date.now() - startTime);
    } catch (err) {
        logRequest('/v4/articles (News)', 500, Date.now() - startTime);
        container.innerHTML = `
            <div class="error-state">
                <span class="material-symbols-outlined" style="font-size:32px;">newspaper</span>
                <p>${err.message}</p>
                <button class="btn-retry" onclick="fetchNews()">Retry</button>
            </div>
        `;
    }
}

// 3. Jokes API (JokeAPI)
let jokesDataCache = null;
async function fetchJoke() {
    const container = document.getElementById('jokes-content');
    if (!container) return;
    container.innerHTML = `<div class="spinner"></div>`;
    const startTime = Date.now();
    try {
        const res = await fetch(`https://v2.jokeapi.dev/joke/Programming,Miscellaneous,Pun?safe-mode`);
        if (!res.ok) throw new Error(`Jokes API error: ${res.status}`);
        const data = await res.json();
        if (data.error) throw new Error(data.message || 'Failed to load joke.');
        jokesDataCache = data;

        if (data.type === 'single') {
            container.innerHTML = `<p class="joke-punchline" style="margin-top:16px;padding:8px;">${data.joke}</p>`;
        } else {
            container.innerHTML = `
                <p class="joke-setup" style="padding:8px;">${data.setup}</p>
                <p class="joke-punchline" style="padding:8px;">${data.delivery}</p>
            `;
        }
        logRequest('/joke/Any (Jokes)', 200, Date.now() - startTime);
    } catch (err) {
        logRequest('/joke/Any (Jokes)', 500, Date.now() - startTime);
        container.innerHTML = `
            <div class="error-state">
                <span class="material-symbols-outlined" style="font-size:32px;">sentiment_dissatisfied</span>
                <p>${err.message}</p>
                <button class="btn-retry" onclick="fetchJoke()">Retry</button>
            </div>
        `;
    }
}

// 4. Quotes API (DummyJSON)
let quotesDataCache = null;
async function fetchQuote() {
    const container = document.getElementById('quotes-content');
    if (!container) return;
    container.innerHTML = `<div class="spinner"></div>`;
    const startTime = Date.now();
    try {
        const res = await fetch(`https://dummyjson.com/quotes/random`);
        if (!res.ok) throw new Error(`Quotes API error: ${res.status}`);
        const data = await res.json();
        quotesDataCache = data;

        container.innerHTML = `
            <div style="padding:16px;">
                <p class="quote-text">"${data.quote}"</p>
                <p class="quote-author">— ${data.author}</p>
            </div>
        `;
        logRequest('/quotes/random (Quotes)', 200, Date.now() - startTime);
    } catch (err) {
        logRequest('/quotes/random (Quotes)', 500, Date.now() - startTime);
        container.innerHTML = `
            <div class="error-state">
                <span class="material-symbols-outlined" style="font-size:32px;">format_quote</span>
                <p>${err.message}</p>
                <button class="btn-retry" onclick="fetchQuote()">Retry</button>
            </div>
        `;
    }
}

// ── API Documentation Data ───────────────────────────────────────────
const docsData = {
    weather: {
        title: 'Weather API Service',
        endpoint: 'GET https://api.open-meteo.com/v1/forecast',
        description: 'Provides highly detailed, localized atmospheric readings, precipitation alerts, humidity level analysis, and UV indexes based on GPS coordinates.',
        params: [
            { name: 'latitude', type: 'float', required: 'Yes', desc: 'Latitude coordinate of target location.' },
            { name: 'longitude', type: 'float', required: 'Yes', desc: 'Longitude coordinate of target location.' },
            { name: 'current', type: 'string', required: 'No', desc: 'Comma-separated variables: e.g., temperature_2m.' }
        ],
        response: `{\n  "latitude": 51.5,\n  "longitude": -0.12,\n  "current": {\n    "time": "2024-01-01T12:00",\n    "temperature_2m": 22.4,\n    "relative_humidity_2m": 65,\n    "wind_speed_10m": 14.2\n  }\n}`
    },
    news: {
        title: 'Spaceflight News API',
        endpoint: 'GET https://api.spaceflightnewsapi.net/v4/articles',
        description: 'Accesses global news feeds regarding space exploration. Real-time updates from verified space agencies and publishers worldwide.',
        params: [
            { name: 'limit', type: 'integer', required: 'No', desc: 'Number of articles to return. Default: 10.' },
            { name: 'search', type: 'string', required: 'No', desc: 'Full-text search term for filtering.' }
        ],
        response: `{\n  "count": 10,\n  "results": [\n    {\n      "title": "Falcon 9 Launches\",\n      "url": "https://example.com/article",\n      "news_site": "SpaceNews",\n      "published_at": "2024-01-01T10:00:00Z"\n    }\n  ]\n}`
    },
    jokes: {
        title: 'Jokes API Service',
        endpoint: 'GET https://v2.jokeapi.dev/joke/Any',
        description: 'Delivers clean dad jokes, puns, and programming humor. Ideal for application greeting messages and developer console setups.',
        params: [
            { name: 'safe-mode', type: 'boolean', required: 'No', desc: 'Enforces strictly family-safe content.' },
            { name: 'type', type: 'string', required: 'No', desc: 'Filter by type: single or twopart.' }
        ],
        response: `{\n  "error": false,\n  "category": "Programming",\n  "type": "twopart",\n  "setup": "A SQL query goes into a bar...",\n  "delivery": "...and sees two tables.\"\n}`
    },
    quotes: {
        title: 'DummyJSON Quotes API',
        endpoint: 'GET https://dummyjson.com/quotes/random',
        description: 'Outputs a randomized inspirational saying from famous authors, developers, and philosophers throughout history.',
        params: [],
        response: `{\n  "id": 1,\n  "quote": "Life isn't about getting and having, it's about giving and being.",\n  "author": "Kevin Kruse"\n}`
    },
    finance: {
        title: 'Finance Ticker API',
        endpoint: 'GET https://api.infopulse.dev/v2/finance',
        description: 'Real-time valuation feeds for global stock market indices, top cryptocurrencies, and main currency pairings.',
        params: [
            { name: 'symbols', type: 'string', required: 'No', desc: 'Comma-separated ticker symbols. e.g. AAPL,GOOG.' },
            { name: 'currency', type: 'string', required: 'No', desc: 'Base currency for conversion. Default: USD.' }
        ],
        response: `{\n  "AAPL": { "price": 182.30, "change": "+1.24%"},\n  "BTC": { "price": 62540.10, "change": "-0.87%" }\n}`
    }
};

function renderDocs(docId) {
    const pane = document.getElementById('docs-content-pane');
    if (!pane) return;

    document.querySelectorAll('#docs-sidebar-links button').forEach(btn => {
        btn.classList.toggle('active', btn.getAttribute('data-doc-target') === docId);
    });

    const data = docsData[docId];
    if (!data) return;

    let paramRows = data.params.length > 0
        ? data.params.map(p => `
            <tr>
                <td style="font-weight:600;padding:10px 8px;">${p.name}</td>
                <td style="padding:10px 8px;color:var(--outline);">${p.type}</td>
                <td style="padding:10px 8px;"><span style="background:rgba(0,105,111,0.1);color:var(--primary);padding:2px 8px;border-radius:4px;font-size:12px;">${p.required}</span></td>
                <td style="padding:10px 8px;color:var(--outline);">${p.desc}</td>
            </tr>`).join('')
        : `<tr><td colspan="4" style="text-align:center;padding:16px;font-style:italic;color:var(--outline)">No parameters required</td></tr>`;

    pane.innerHTML = `
        <h3 style="font-size:22px;margin-bottom:8px;font-weight:700;">${data.title}</h3>
        <p style="color:var(--outline);margin-bottom:24px;font-size:14px;line-height:1.7;">${data.description}</p>
        <div style="background:var(--surface-container);padding:14px 18px;border-radius:12px;margin-bottom:24px;display:flex;justify-content:space-between;align-items:center;gap:12px;flex-wrap:wrap;">
            <span style="font-family:monospace;font-size:13px;">${data.endpoint}</span>
            <span style="background:var(--primary);color:var(--on-primary);padding:4px 14px;border-radius:16px;font-size:12px;font-weight:700;white-space:nowrap;">GET</span>
        </div>
        <h4 style="font-size:15px;font-weight:600;margin-bottom:12px;">Request Parameters</h4>
        <div style="margin-bottom:32px;overflow-x:auto;border-radius:8px;border:1px solid var(--outline-variant);">
            <table style="width:100%;text-align:left;border-collapse:collapse;font-size:13px;">
                <thead style="background:var(--surface-container);">
                    <tr>
                        <th style="padding:10px 8px;">Parameter</th>
                        <th style="padding:10px 8px;">Type</th>
                        <th style="padding:10px 8px;">Required</th>
                        <th style="padding:10px 8px;">Description</th>
                    </tr>
                </thead>
                <tbody>${paramRows}</tbody>
            </table>
        </div>
        <h4 style="font-size:15px;font-weight:600;margin-bottom:12px;">Example Response</h4>
        <pre style="background:var(--inverse-surface);color:var(--inverse-on-surface);padding:16px;border-radius:12px;overflow-x:auto;font-size:13px;font-family:monospace;line-height:1.6;"><code>${data.response}</code></pre>
    `;
}

// ── Tab System & Navigation ─────────────────────────────────────────
let activeTab = 'collections';

function switchTab(tabId) {
    if (!tabId) return;
    activeTab = tabId;
    document.querySelectorAll('#top-nav-menu .nav-link-item').forEach(link => {
        link.classList.toggle('active', link.getAttribute('data-tab') === tabId);
    });
    document.querySelectorAll('.tab-content').forEach(content => {
        content.classList.toggle('hidden', content.id !== `tab-${tabId}`);
    });
    if (tabId === 'history') renderLogs();
    else if (tabId === 'collections') filterCards('all');
    else if (tabId === 'favorites') renderFavoritesTab();
    else if (tabId === 'docs') renderDocs('weather');
}

// ── History / Logs ───────────────────────────────────────────────────
function renderLogs() {
    const tbody = document.getElementById('history-log-rows');
    if (!tbody) return;
    if (state.history.length === 0) {
        tbody.innerHTML = `<tr><td colspan="5" style="text-align:center;padding:32px;color:var(--outline);font-style:italic;">No API requests made yet. Fetch data from the cards to see logs here.</td></tr>`;
        return;
    }
    tbody.innerHTML = state.history.map(log => `
        <tr>
            <td style="color:var(--outline);font-size:12px;">${log.timestamp}</td>
            <td style="font-weight:600;color:var(--primary);font-size:13px;">${log.endpoint}</td>
            <td><span class="badge-method">GET</span></td>
            <td><span style="color:${log.status === 200 ? '#22c55e' : 'var(--error)'};font-weight:700;">${log.status}</span></td>
            <td style="text-align:right;color:var(--outline);font-size:12px;">${log.latency}</td>
        </tr>
    `).join('');
}

// ── Favorites Tab ────────────────────────────────────────────────────
function renderFavoritesTab() {
    // Show collections tab content filtered to favorites
    const collectionsTab = document.getElementById('tab-collections');
    const favTab = document.getElementById('tab-favorites');

    if (favTab) {
        // If dedicated favorites tab exists, populate it
        const allCards = document.querySelectorAll('#tab-collections .api-card');
        favTab.innerHTML = '';
        const grid = document.createElement('div');
        grid.className = 'api-cards-grid';

        let count = 0;
        allCards.forEach(card => {
            const favBtn = card.querySelector('.btn-fav');
            const cardId = favBtn?.getAttribute('data-id');
            if (state.favorites.includes(cardId)) {
                grid.appendChild(card.cloneNode(true));
                count++;
            }
        });

        if (count === 0) {
            favTab.innerHTML = `
                <div class="glass-card" style="padding:48px;text-align:center;color:var(--outline);">
                    <span class="material-symbols-outlined" style="font-size:48px;display:block;margin-bottom:16px;">favorite_border</span>
                    <h3 style="margin-bottom:8px;">No Favorites Yet</h3>
                    <p>Click the ❤ button on any API card to add it here.</p>
                </div>`;
        } else {
            favTab.appendChild(grid);
        }
        return;
    }

    // Fallback: filter cards in collections view
    if (collectionsTab) collectionsTab.classList.remove('hidden');
    document.querySelectorAll('.tab-content').forEach(t => {
        if (t.id !== 'tab-collections') t.classList.add('hidden');
    });
    document.querySelectorAll('.api-card').forEach(card => {
        const cardId = card.querySelector('.btn-fav')?.getAttribute('data-id');
        card.classList.toggle('hidden', !state.favorites.includes(cardId));
    });
}

// ── Category Filters ─────────────────────────────────────────────────
function filterCards(category = 'all') {
    document.querySelectorAll('.category-pill').forEach(pill => {
        pill.classList.toggle('active', pill.getAttribute('data-category') === category);
    });
    document.querySelectorAll('.api-card').forEach(card => {
        const cardCat = card.getAttribute('data-card-category');
        const show = category === 'all' || cardCat === category;
        card.classList.toggle('hidden', !show);
    });
    document.querySelectorAll('.skeleton-card').forEach(sk => sk.classList.remove('hidden'));
}

// ── Dropdown Toggles ─────────────────────────────────────────────────
let activeDropdown = null;
function closeAllDropdowns() {
    document.querySelectorAll('.dropdown-panel').forEach(p => p.classList.remove('active'));
    activeDropdown = null;
}
function toggleDropdown(id) {
    const panel = document.getElementById(id);
    if (!panel) return;
    if (activeDropdown === id) { closeAllDropdowns(); }
    else { closeAllDropdowns(); panel.classList.add('active'); activeDropdown = id; }
}

// ── Create Custom Endpoint ────────────────────────────────────────────
function handleCreateEndpoint() {
    const name = prompt('Enter Endpoint Identifier Name (e.g. USER_PROFILES):');
    if (!name || !name.trim()) return;
    const title = prompt('Enter Endpoint Title:');
    if (!title || !title.trim()) return;
    const desc = prompt('Enter Short Description:');
    if (!desc || !desc.trim()) return;
    const categoryRaw = prompt('Enter Category (weather/news/jokes/quotes/finance):');
    const category = (categoryRaw || 'all').toLowerCase().trim();

    const cardGrid = document.querySelector('#tab-collections .api-cards-grid');
    if (!cardGrid) return;

    const newCard = document.createElement('div');
    newCard.className = 'glass-card api-card';
    newCard.setAttribute('data-card-category', category);

    const colorOptions = ['primary', 'secondary', 'tertiary'];
    const randomBg = colorOptions[Math.floor(Math.random() * 3)];
    const iconMap = { weather: 'cloud', news: 'newspaper', jokes: 'sentiment_very_satisfied', quotes: 'format_quote', finance: 'monitoring' };
    const randomIcon = iconMap[category] || 'api';
    const docId = title.toLowerCase().replace(/[^a-z0-9]/g, '');
    const endpointUrl = `https://api.infopulse.dev/v1/${docId}`;

    newCard.innerHTML = `
        <div class="api-card-glow glow-${randomBg}"></div>
        <div class="api-card-header">
            <div class="api-badge badge-${randomBg}">${name.toUpperCase()}</div>
            <span class="material-symbols-outlined api-card-header-icon icon-${randomBg}">${randomIcon}</span>
        </div>
        <h3 class="api-card-title">${title}</h3>
        <p class="api-card-desc">${desc}</p>
        <div class="dynamic-content-area" style="justify-content:center;text-align:center;">
            <p style="color:var(--outline);font-style:italic;padding:16px;">Custom Endpoint Active</p>
        </div>
        <div class="api-card-actions">
            <button class="btn-action-copy btn-copy color-${randomBg}" data-api="custom" data-url="${endpointUrl}">
                <span class="material-symbols-outlined" style="font-size:14px">content_copy</span> Copy URL
            </button>
            <button class="btn-action-icon btn-share" data-api="custom">
                <span class="material-symbols-outlined" style="font-size:14px">share</span>
            </button>
            <button class="btn-action-icon btn-fav" data-id="${docId}">
                <span class="material-symbols-outlined" style="font-size:14px">favorite</span>
            </button>
        </div>
    `;

    docsData[docId] = {
        title: `${title} Service`,
        endpoint: `GET ${endpointUrl}`,
        description: desc,
        params: [{ name: 'key', type: 'string', required: 'No', desc: 'API Authorization key.' }],
        response: `{\n  "status": "success",\n  "message": "Custom API active"\n}`
    };

    const sidebarLinks = document.getElementById('docs-sidebar-links');
    if (sidebarLinks) {
        const newDocBtn = document.createElement('button');
        newDocBtn.className = 'docs-menu-btn';
        newDocBtn.setAttribute('data-doc-target', docId);
        newDocBtn.innerText = `GET /${docId}`;
        sidebarLinks.appendChild(newDocBtn);
    }

    const firstSkeleton = cardGrid.querySelector('[data-card-category="skeleton"]');
    if (firstSkeleton) cardGrid.insertBefore(newCard, firstSkeleton);
    else cardGrid.appendChild(newCard);

    showToast(`Endpoint "${title}" created!`, 'success');
}

// ── ALL EVENT LISTENERS (inside DOMContentLoaded) ─────────────────────
document.addEventListener('DOMContentLoaded', () => {

    // ── Initialize theme ──────────────────────────────────────────────
    if (state.theme === 'dark') {
        document.documentElement.classList.replace('light', 'dark');
        const toggle = document.getElementById('dark-mode-toggle');
        if (toggle) toggle.checked = true;
    }

    // ── Initialize counters & favorites ───────────────────────────────
    updateCounters();
    document.querySelectorAll('.btn-fav').forEach(btn => {
        if (state.favorites.includes(btn.dataset.id)) {
            btn.classList.add('text-error');
            const heart = btn.querySelector('.material-symbols-outlined');
            if (heart) heart.style.fontVariationSettings = "'FILL' 1";
        }
    });

    // ── Boot API fetches ───────────────────────────────────────────────
    fetchWeather('London');
    fetchNews();
    fetchJoke();
    fetchQuote();

    // ── Weather search button ─────────────────────────────────────────
    document.getElementById('btn-weather-search')?.addEventListener('click', () => {
        const val = document.getElementById('weather-search')?.value.trim();
        if (val) fetchWeather(val);
        else showToast('Please enter a city name', 'error');
    });

    // ── Weather search Enter key ──────────────────────────────────────
    document.getElementById('weather-search')?.addEventListener('keydown', (e) => {
        if (e.key === 'Enter') {
            const val = e.target.value.trim();
            if (val) fetchWeather(val);
            else showToast('Please enter a city name', 'error');
        }
    });

    // ── Navigation links ──────────────────────────────────────────────
    document.querySelectorAll('#top-nav-menu .nav-link-item').forEach(link => {
        link.addEventListener('click', (e) => {
            e.preventDefault();
            switchTab(link.getAttribute('data-tab'));
        });
    });

    // ── Category filter pills ─────────────────────────────────────────
    document.querySelectorAll('.category-pill').forEach(pill => {
        pill.addEventListener('click', () => {
            if (activeTab !== 'collections') switchTab('collections');
            filterCards(pill.getAttribute('data-category'));
        });
    });

    // ── Docs sidebar navigation ───────────────────────────────────────
    document.getElementById('docs-sidebar-links')?.addEventListener('click', (e) => {
        const btn = e.target.closest('button[data-doc-target]');
        if (btn) renderDocs(btn.getAttribute('data-doc-target'));
    });

    // ── Create Custom Endpoint card ────────────────────────────────────
    document.getElementById('btn-create-endpoint')?.addEventListener('click', handleCreateEndpoint);

    // ── Clear History ─────────────────────────────────────────────────
    document.getElementById('btn-clear-history')?.addEventListener('click', () => {
        state.history = [];
        Storage.set('apiLogs', []);
        renderLogs();
        showToast('Logs cleared');
    });

    // ── Header Dropdowns ──────────────────────────────────────────────
    document.getElementById('btn-notifications')?.addEventListener('click', (e) => {
        e.stopPropagation();
        toggleDropdown('notifications-panel');
    });
    document.getElementById('btn-settings')?.addEventListener('click', (e) => {
        e.stopPropagation();
        toggleDropdown('settings-panel');
    });
    document.getElementById('btn-profile')?.addEventListener('click', (e) => {
        e.stopPropagation();
        toggleDropdown('profile-panel');
    });

    // Close dropdowns on outside click
    document.addEventListener('click', (e) => {
        if (activeDropdown && !e.target.closest('.header-actions')) closeAllDropdowns();
    });

    // ── Mark Notifications Read ───────────────────────────────────────
    document.getElementById('btn-mark-read')?.addEventListener('click', () => {
        document.querySelectorAll('.notification-item.unread').forEach(item => item.classList.remove('unread'));
        showToast('All notifications marked as read');
    });

    // ── Dark Mode Toggle ──────────────────────────────────────────────
    document.getElementById('dark-mode-toggle')?.addEventListener('change', (e) => {
        const isDark = e.target.checked;
        document.documentElement.classList.toggle('dark', isDark);
        document.documentElement.classList.toggle('light', !isDark);
        state.theme = isDark ? 'dark' : 'light';
        Storage.set('theme', state.theme);
        showToast(isDark ? 'Dark mode enabled' : 'Light mode enabled');
    });

    // ── Upgrade Modal ─────────────────────────────────────────────────
    document.getElementById('btn-upgrade-plan')?.addEventListener('click', () => {
        document.getElementById('upgrade-modal')?.classList.add('active');
    });
    document.getElementById('close-upgrade-modal')?.addEventListener('click', () => {
        document.getElementById('upgrade-modal')?.classList.remove('active');
    });
    document.getElementById('upgrade-modal')?.addEventListener('click', (e) => {
        if (e.target === e.currentTarget) e.currentTarget.classList.remove('active');
    });

    // ── Profile API Key Copy ──────────────────────────────────────────
    document.getElementById('btn-copy-api-key')?.addEventListener('click', () => {
        navigator.clipboard.writeText('ipk_a3f8x2d1m9q7').then(() => showToast('API Key copied securely'));
    });

    // ── Global Search Input ───────────────────────────────────────────
    document.getElementById('search-input')?.addEventListener('input', (e) => {
        const query = e.target.value.toLowerCase().trim();
        if (activeTab !== 'collections') switchTab('collections');
        document.querySelectorAll('.api-card').forEach(card => {
            const title = card.querySelector('.api-card-title')?.innerText.toLowerCase() || '';
            const desc = card.querySelector('.api-card-desc')?.innerText.toLowerCase() || '';
            card.classList.toggle('hidden', !title.includes(query) && !desc.includes(query));
        });
        document.querySelectorAll('.skeleton-card').forEach(sk => {
            sk.classList.toggle('hidden', query.length > 0);
        });
    });

    // ── Delegated: Refresh, Copy, Share, Favorite ────────────────────
    document.body.addEventListener('click', async (e) => {

        // Refresh buttons
        const refreshBtn = e.target.closest('.refresh-icon-btn');
        if (refreshBtn) {
            const api = refreshBtn.dataset.api;
            if (api === 'weather') {
                const city = document.getElementById('weather-search')?.value.trim() || 'London';
                fetchWeather(city);
            }
            if (api === 'news') fetchNews();
            if (api === 'jokes') fetchJoke();
            if (api === 'quotes') fetchQuote();
            return;
        }

        // Copy JSON / URL button
        const copyBtn = e.target.closest('.btn-copy');
        if (copyBtn) {
            const api = copyBtn.dataset.api;
            if (api === 'custom') {
                const url = copyBtn.dataset.url || 'https://api.infopulse.dev/v1/custom';
                navigator.clipboard.writeText(`curl -L "${url}"`);
                showToast('Endpoint URL copied!');
                return;
            }
            let data = null;
            if (api === 'weather') data = weatherDataCache;
            if (api === 'news') data = newsDataCache;
            if (api === 'jokes') data = jokesDataCache;
            if (api === 'quotes') data = quotesDataCache;
            if (data) {
                navigator.clipboard.writeText(JSON.stringify(data, null, 2));
                showToast('JSON copied to clipboard!');
            } else {
                showToast('No data yet — fetch first!', 'error');
            }
            return;
        }

        // Share button
        const shareBtn = e.target.closest('.btn-share');
        if (shareBtn) {
            const api = shareBtn.dataset.api;
            let text = 'Check out this awesome InfoPulse API Dashboard!';
            if (api === 'weather' && weatherDataCache) text = `Weather in ${weatherDataCache.city}: ${weatherDataCache.temp}°C, Humidity: ${weatherDataCache.humidity}%`;
            if (api === 'jokes' && jokesDataCache) text = jokesDataCache.type === 'single' ? jokesDataCache.joke : `${jokesDataCache.setup} ${jokesDataCache.delivery}`;
            if (api === 'quotes' && quotesDataCache) text = `"${quotesDataCache.quote}" — ${quotesDataCache.author}`;
            if (navigator.share) {
                try { await navigator.share({ title: 'InfoPulse Data', text }); } catch (_) {}
            } else {
                navigator.clipboard.writeText(text);
                showToast('Copied to clipboard for sharing!');
            }
            return;
        }

        // Favorite toggle
        const favBtn = e.target.closest('.btn-fav');
        if (favBtn) {
            const id = favBtn.dataset.id;
            if (!id) return;
            const heart = favBtn.querySelector('.material-symbols-outlined');
            const idx = state.favorites.indexOf(id);
            if (idx > -1) {
                state.favorites.splice(idx, 1);
                favBtn.classList.remove('text-error');
                if (heart) heart.style.fontVariationSettings = "'FILL' 0";
                showToast('Removed from favorites');
            } else {
                state.favorites.push(id);
                favBtn.classList.add('text-error');
                if (heart) heart.style.fontVariationSettings = "'FILL' 1";
                showToast('Added to favorites!');
            }
            Storage.set('favList', state.favorites);
            updateCounters();
            if (activeTab === 'favorites') renderFavoritesTab();
            return;
        }
    });

}); // END DOMContentLoaded
