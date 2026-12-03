/**
 * REDSINT ISRAEL WEB - Mobile & Web Application Logic.
 * Ultra-fast search, smart entity parsing, credits management,
 * one-tap WhatsApp/Call, and full-dossier family cross-referencing.
 */

(function () {
  'use strict';

  // Application State
  const State = {
    token: localStorage.getItem('rs_web_token') || '',
    authToken: localStorage.getItem('rs_auth_token') || '',
    user: null,
    credits: 4,
    banned: false,
    q: '',
    tab: 0,
    mode: 'phrase',
    after: 0,
    last: 0,
    more: false,
    loading: false,
    totalCount: 0,
    filters: {
      first_name: '',
      last_name: '',
      tz: '',
      city: '',
    },
    tabs: [],
    lastChargedQuery: '',
  };

  // DOM Elements
  const $ = id => document.getElementById(id);
  const $$ = sel => document.querySelectorAll(sel);

  const searchInput = $('searchInput');
  const clearSearchBtn = $('clearSearchBtn');
  const executeSearchBtn = $('executeSearchBtn');
  const toggleFilterBtn = $('toggleFilterBtn');
  const tabsBar = $('tabsBar');
  const resultsFeed = $('resultsFeed');
  const resultsMeta = $('resultsMeta');
  const resultCountNumber = $('resultCountNumber');
  const resultTimeText = $('resultTimeText');
  const resultsLoading = $('resultsLoading');
  const homePlaceholder = $('homePlaceholder');
  const noResultsBox = $('noResultsBox');
  const scrollSentinel = $('scrollSentinel');

  // Modals & Drawers
  const filterModal = $('filterModal');
  const closeFilterBtn = $('closeFilterBtn');
  const applyFiltersBtn = $('applyFiltersBtn');
  const clearFiltersBtn = $('clearFiltersBtn');

  const creditsModal = $('creditsModal');
  const creditBadgeBtn = $('creditBadgeBtn');
  const closeCreditsBtn = $('closeCreditsBtn');
  const redeemVoucherBtn = $('redeemVoucherBtn');
  const voucherCodeInput = $('voucherCodeInput');
  const voucherFeedback = $('voucherFeedback');

  const crossDrawer = $('crossDrawer');
  const closeCrossDrawerBtn = $('closeCrossDrawerBtn');
  const crossTargetName = $('crossTargetName');
  const crossTargetId = $('crossTargetId');
  const crossDrawerBody = $('crossDrawerBody');

  const honeypotLockout = $('honeypotLockout');
  const toastBox = $('toast');

  // Helpers
  let toastTimer = null;
  function toast(msg, duration = 2400) {
    if (!toastBox) return;
    clearTimeout(toastTimer);
    toastBox.textContent = msg;
    toastBox.hidden = false;
    toastTimer = setTimeout(() => {
      toastBox.hidden = true;
    }, duration);
  }

  function copyToClipboard(text, label = '') {
    if (!text) return;
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(text).then(() => {
        toast(`הועתק ללוח: ${label || text}`);
      }).catch(() => fallbackCopy(text, label));
    } else {
      fallbackCopy(text, label);
    }
  }

  function fallbackCopy(text, label = '') {
    const el = document.createElement('textarea');
    el.value = text;
    el.style.position = 'fixed';
    el.style.opacity = '0';
    document.body.appendChild(el);
    el.select();
    try {
      document.execCommand('copy');
      toast(`הועתק ללוח: ${label || text}`);
    } catch {}
    document.body.removeChild(el);
  }

  function numFmt(n) {
    return Number(n || 0).toLocaleString('he-IL');
  }

  function updateAuthUI(user) {
    State.user = user || null;
    const authGate = $('authGateOverlay');
    const opName = $('operatorNameDisplay');
    const disp = $('userCreditDisplay');
    const tierLbl = $('userTierLabel');
    const tierIcon = $('tierIcon');
    const upgBadge = $('upgradeQuickBadge');
    const modalDisp = $('modalCreditCount');
    const btnCost = document.querySelector('.rs-btn-cost');
    const adminBtn = $('adminPanelBtn');

    if (!user) {
      if (authGate) authGate.hidden = false;
      if (opName) opName.textContent = 'LOCKED';
      if (disp) disp.textContent = '0/2';
      if (tierLbl) tierLbl.textContent = 'נדרשת התחברות';
      if (adminBtn) adminBtn.hidden = true;
      return;
    }

    if (authGate) authGate.hidden = true;
    if (opName) opName.textContent = user.is_admin ? `👑 ${user.username}` : (user.username || 'OPERATOR');
    if (adminBtn) adminBtn.hidden = !user.is_admin;

    if (user.is_admin || user.is_premium) {
      State.credits = 999999;
      if (disp) disp.textContent = '∞';
      if (tierLbl) tierLbl.textContent = user.is_admin ? 'ADMIN · כל הגישות' : 'PREMIUM ELITE';
      if (tierIcon) tierIcon.textContent = '👑';
      if (upgBadge) {
        upgBadge.textContent = user.is_admin ? 'ADMIN ∞' : 'PRO ACTIVE';
        upgBadge.style.background = user.is_admin ? '#e11d48' : '#10b981';
      }
      if (modalDisp) modalDisp.textContent = '∞ (ללא הגבלה)';
      if (btnCost) btnCost.textContent = user.is_admin ? '∞ ADMIN' : '∞ PRO';
    } else {
      const rem = user.scans_remaining != null ? user.scans_remaining : Math.max(0, 2 - (user.free_scans_used || 0));
      State.credits = user.credits != null ? user.credits : rem * 2;
      if (disp) disp.textContent = `${rem}/2`;
      if (tierLbl) tierLbl.textContent = 'סריקות חינם';
      if (tierIcon) tierIcon.textContent = '🛡️';
      if (upgBadge) {
        upgBadge.textContent = 'UPGRADE';
        upgBadge.style.background = '';
      }
      if (modalDisp) modalDisp.textContent = `${rem}/2 סריקות`;
      if (btnCost) btnCost.textContent = rem > 0 ? `FREE (${rem}/2)` : '🔒 PRO';
    }
  }

  function updateCreditsUI(credits) {
    State.credits = credits;
    if (State.user) updateAuthUI(State.user);
  }

  function openCheckoutModal(reason = '') {
    const m = $('checkoutModal');
    const rb = $('checkoutReasonBanner');
    if (rb && reason) rb.textContent = reason;
    if (m) {
      m.hidden = false;
      m.style.display = 'flex';
      m.style.zIndex = '9900';
      document.body.style.overflow = 'hidden';
      if (typeof window._rsMountPayPalButtons === 'function') {
        window._rsMountPayPalButtons();
      }
    }
  }
  window.rsOpenCheckout = openCheckoutModal;
  document.addEventListener('click', e => {
    const btn = e.target.closest('[data-open-checkout]');
    if (btn) {
      e.preventDefault();
      const targetPlan = btn.dataset.selectPlan;
      if (targetPlan) {
        const planCard = document.querySelector(`[data-plan="${targetPlan}"]`);
        if (planCard) planCard.click();
      }
      openCheckoutModal('שדרג ל-REDSINT PREMIUM בצורה מאובטחת דרך PayPal / כרטיס אשראי לפתיחה מיידית.');
    }
  });

  // API Call Wrapper
  async function api(endpoint, method = 'GET', body = null) {
    const headers = {
      'Content-Type': 'application/json',
    };
    if (State.token) {
      headers['X-Session-Token'] = State.token;
    }
    if (State.authToken) {
      headers['X-Auth-Token'] = State.authToken;
    }

    const opts = { method, headers };
    if (body && method !== 'GET') {
      opts.body = JSON.stringify(body);
    }

    try {
      const resp = await fetch(endpoint, opts);
      const data = await resp.json().catch(() => ({}));
      if (resp.status === 403 && data.banned) {
        showHoneypotLockout();
        return { error: data.error, banned: true };
      }
      if (resp.status === 401 && data.require_auth) {
        updateAuthUI(null);
      }
      return data;
    } catch (err) {
      return { error: `Network error: ${err}` };
    }
  }

  function showHoneypotLockout() {
    State.banned = true;
    if (honeypotLockout) {
      honeypotLockout.hidden = false;
      honeypotLockout.style.display = 'flex';
    }
    document.body.style.overflow = 'hidden';
  }

  async function resetSession() {
    localStorage.removeItem('rs_web_token');
    State.token = '';
    State.banned = false;
    document.cookie = 'rs_web_session=; Path=/; Expires=Thu, 01 Jan 1970 00:00:01 GMT;';
    if (honeypotLockout) {
      honeypotLockout.hidden = true;
      honeypotLockout.style.display = 'none';
    }
    document.body.style.overflow = '';
    try {
      const data = await api('/api/reset_session');
      if (data && data.token) {
        State.token = data.token;
        localStorage.setItem('rs_web_token', data.token);
      }
    } catch (_) {}
    window.location.href = window.location.pathname + '?r=' + Date.now();
  }

  // 1. Initial Session Boot
  async function bootSession() {
    const data = await api('/api/session');
    if (data && data.banned) {
      showHoneypotLockout();
      return;
    }
    State.banned = false;
    if (honeypotLockout) {
      honeypotLockout.hidden = true;
      honeypotLockout.style.display = 'none';
    }
    document.body.style.overflow = '';
    if (data && data.token) {
      State.token = data.token;
      localStorage.setItem('rs_web_token', data.token);
    }
    if (data && data.authenticated && data.user) {
      updateAuthUI(data.user);
    } else {
      updateAuthUI(null);
    }
    if (data.records) {
      const el = $('headerRecordCount');
      if (el) el.textContent = numFmt(data.records);
    }
    if (data && data.live_stats) {
      const ls = data.live_stats;
      const fmtM = n => n >= 1000000 ? `${(n / 1000000).toFixed(1)}M+` : numFmt(n);
      if ($('statRecordsBig')) $('statRecordsBig').textContent = fmtM(ls.records || data.records || 58188369);
      if ($('statDbCount')) $('statDbCount').textContent = String(ls.db_count || 12);
      if ($('statDiscordMembers')) $('statDiscordMembers').textContent = ls.discord_members ? numFmt(ls.discord_members) : 'LIVE';
      if ($('statDiscordOnline')) $('statDiscordOnline').textContent = ls.discord_online ? numFmt(ls.discord_online) : 'ONLINE';
      if ($('statDiscordName') && ls.discord_name) $('statDiscordName').textContent = ls.discord_name;
      if ($('statRegUsers')) $('statRegUsers').textContent = numFmt(ls.registered_users || 1);
      if ($('statTotalScans')) $('statTotalScans').textContent = numFmt(ls.total_scans || 0);
      if (ls.discord_icon) {
        ['introServerLogo', 'navServerLogo', 'orbitalServerLogo', 'searchReadyLogo'].forEach(id => {
          const img = $(id);
          if (img) img.src = ls.discord_icon;
        });
      }
    }
    if (data.tabs && data.tabs.length) {
      State.tabs = data.tabs;
      renderTabs();
    }
  }

  // 2. Render Tabs Bar
  function renderTabs() {
    if (!tabsBar || !State.tabs.length) return;
    tabsBar.innerHTML = '';
    State.tabs.forEach(t => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = `tab-chip ${State.tab === t.id ? 'active' : ''}`;
      btn.dataset.tab = t.id;

      let countStr = '';
      const r = t.rows || 0;
      if (r >= 1000000) countStr = (r / 1000000).toFixed(1) + 'M';
      else if (r >= 1000) countStr = Math.round(r / 1000) + 'K';
      else if (r > 0) countStr = r;

      btn.innerHTML = `
        <span class="tab-name">${t.name}</span>
        ${countStr ? `<span class="tab-count">${countStr}</span>` : ''}
      `;
      btn.addEventListener('click', () => {
        if (State.tab === t.id) return;
        State.tab = t.id;
        $$('.tab-chip').forEach(c => c.classList.toggle('active', Number(c.dataset.tab) === t.id));
        // Keep active tab visible in horizontal scroll
        btn.scrollIntoView({ behavior: 'smooth', inline: 'center', block: 'nearest' });
        if (State.q.trim() || hasActiveFilters()) {
          performSearch(true);
        }
      });
      tabsBar.appendChild(btn);
    });
  }

  function hasActiveFilters() {
    const f = State.filters;
    return Boolean(f.first_name || f.last_name || f.tz || f.city);
  }

  function updateFilterBadge() {
    const dot = $('activeFilterDot');
    if (dot) dot.hidden = !hasActiveFilters();
  }

  // Brand metadata for Stealer & Connected Platforms
  const APP_BRAND_MAP = {
    'discord.com': { name: 'Discord', icon: '🎮', color: '#818cf8' },
    'discord': { name: 'Discord', icon: '🎮', color: '#818cf8' },
    'steam': { name: 'Steam', icon: '🚂', color: '#38bdf8' },
    'steampowered.com': { name: 'Steam', icon: '🚂', color: '#38bdf8' },
    'steamcommunity.com': { name: 'Steam', icon: '🚂', color: '#38bdf8' },
    'roblox': { name: 'Roblox', icon: '🎲', color: '#fb7185' },
    'roblox.com': { name: 'Roblox', icon: '🎲', color: '#fb7185' },
    'instagram': { name: 'Instagram', icon: '📷', color: '#f472b6' },
    'instagram.com': { name: 'Instagram', icon: '📷', color: '#f472b6' },
    'telegram': { name: 'Telegram', icon: '✈️', color: '#38bdf8' },
    'telegram.org': { name: 'Telegram', icon: '✈️', color: '#38bdf8' },
    'sony.com': { name: 'Sony / PlayStation', icon: '🎮', color: '#3b82f6' },
    'sonyentertainmentnetwork.com': { name: 'PlayStation Network', icon: '🎮', color: '#3b82f6' },
    'netflix.com': { name: 'Netflix', icon: '🍿', color: '#ef4444' },
    'amazon.com': { name: 'Amazon', icon: '📦', color: '#f59e0b' },
    'paypal.com': { name: 'PayPal', icon: '💳', color: '#0ea5e9' },
    'facebook.com': { name: 'Facebook', icon: '👥', color: '#3b82f6' },
    'tiktok.com': { name: 'TikTok', icon: '🎵', color: '#f43f5e' },
    'twitter.com': { name: 'X / Twitter', icon: '🐦', color: '#38bdf8' },
    'x.com': { name: 'X / Twitter', icon: '🐦', color: '#38bdf8' },
    'github.com': { name: 'GitHub', icon: '🐙', color: '#a78bfa' },
    'spotify.com': { name: 'Spotify', icon: '🎧', color: '#22c55e' },
    'epicgames.com': { name: 'Epic Games', icon: '🎯', color: '#c084fc' },
    'riotgames.com': { name: 'Riot Games', icon: '⚔️', color: '#f43f5e' },
    'chess.com': { name: 'Chess.com', icon: '♟️', color: '#84cc16' },
    'sport5.co.il': { name: 'Sport 5', icon: '⚽', color: '#ef4444' },
    'mhaifafc.com': { name: 'Maccabi Haifa', icon: '⚽', color: '#22c55e' },
    'myheritage.co.il': { name: 'MyHeritage', icon: '🌳', color: '#f59e0b' },
    'myheritage.com': { name: 'MyHeritage', icon: '🌳', color: '#f59e0b' },
    'serverminer.com': { name: 'ServerMiner', icon: '⛏️', color: '#38bdf8' },
    'simplegamehosting.com': { name: 'SimpleGameHosting', icon: '🕹️', color: '#818cf8' },
    'aternos.org': { name: 'Aternos', icon: '⛏️', color: '#60a5fa' },
    'geoguessr.com': { name: 'GeoGuessr', icon: '🌍', color: '#10b981' },
    'kahoot.it': { name: 'Kahoot', icon: '🎯', color: '#a855f7' },
    'replit.com': { name: 'Replit', icon: '💻', color: '#fb923c' },
    'tynker.com': { name: 'Tynker', icon: '💻', color: '#06b6d4' },
    'live.com': { name: 'Microsoft / Xbox', icon: '🪟', color: '#0ea5e9' },
    'microsoft.com': { name: 'Microsoft', icon: '🪟', color: '#0ea5e9' },
    'google.com': { name: 'Google', icon: '🔍', color: '#60a5fa' },
    'edu-darom.org.il': { name: 'משרד החינוך (דרום)', icon: '🎓', color: '#38bdf8' },
  };

  function getAppBrand(domain) {
    if (!domain) return { name: 'שירות רשת', icon: '🌐', color: '#8b7bff' };
    const clean = String(domain).toLowerCase().replace(/^www\./, '').trim();
    if (APP_BRAND_MAP[clean]) return APP_BRAND_MAP[clean];
    for (const [k, v] of Object.entries(APP_BRAND_MAP)) {
      if (clean.includes(k) || k.includes(clean)) return v;
    }
    const base = clean.split('.')[0] || 'App';
    return {
      name: base.charAt(0).toUpperCase() + base.slice(1),
      icon: '🌐',
      color: '#6366f1',
    };
  }

  function escHtml(s) {
    return String(s ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function fmtSize(bytes) {
    const n = Number(bytes || 0);
    if (!n) return '0 B';
    if (n < 1024) return `${n} B`;
    if (n < 1048576) return `${(n / 1024).toFixed(1)} KB`;
    return `${(n / 1048576).toFixed(2)} MB`;
  }

  function pivotSearch(val) {
    const clean = String(val || '').trim();
    if (!clean || !searchInput) return;
    searchInput.value = clean;
    if (clearSearchBtn) clearSearchBtn.hidden = false;
    window.scrollTo({ top: 0, behavior: 'smooth' });
    performSearch(true);
  }
  window.rsPivot = pivotSearch;

  async function downloadDossierZip(res) {
    if (!State.user || (!State.user.is_premium && !State.user.is_admin)) {
      toast('🔒 הורדת ארכיון ZIP מלא זמינה למנויי REDSINT PREMIUM בלבד', 3200);
      openCheckoutModal('אופציית הורדת ארכיון ה-ZIP המסודר עם כל הקבצים והפלטפורמות זמינה למנויי REDSINT PREMIUM בלבד.');
      return;
    }
    toast('📦 אורז קובץ ZIP מסודר עם כל הממצאים...');
    try {
      const headers = { 'Content-Type': 'application/json' };
      if (State.token) headers['X-Session-Token'] = State.token;
      if (State.authToken) headers['X-Auth-Token'] = State.authToken;
      const resp = await fetch('/api/export_zip', {
        method: 'POST',
        headers,
        body: JSON.stringify({ target: res.id || res.query || '' }),
      });
      if (!resp.ok) {
        const err = await resp.json().catch(() => ({}));
        toast(err.error || 'שגיאה ביצירת ארכיון ZIP', 3200);
        return;
      }
      const blob = await resp.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      const target = res.id || res.query || 'target';
      a.href = url;
      a.download = `REDSINT_ISRAEL_${target}.zip`;
      document.body.appendChild(a);
      a.click();
      setTimeout(() => {
        document.body.removeChild(a);
        URL.revokeObjectURL(url);
      }, 300);
      toast(`📦 ארכיון ZIP המלא ירד למחשב: REDSINT_ISRAEL_${target}.zip`, 3500);
    } catch (e) {
      toast(`שגיאה בהורדת ZIP: ${e}`, 3500);
    }
  }

  function downloadOsintReport(res, format = 'txt') {
    if (format === 'zip') {
      return downloadDossierZip(res);
    }
    if (!State.user || (!State.user.is_premium && !State.user.is_admin)) {
      toast('🔒 הורדת דוחות מפורטים זמינה למנויי REDSINT PREMIUM בלבד', 3200);
      openCheckoutModal('אופציית הורדת הפרטים המלאים (HTML / TXT / CSV / JSON) זמינה למנויי REDSINT PREMIUM בלבד. שדרג עכשיו להורדה מיידית!');
      return;
    }
    const target = res.id || res.query || 'target';
    const dateStr = new Date().toISOString().slice(0, 10);
    let filename = `REDSINT_ISRAEL_${target}_${dateStr}.${format}`;
    let content = '';
    let mime = 'text/plain;charset=utf-8';
    const di = res.deep_intel || {};

    if (format === 'json') {
      mime = 'application/json;charset=utf-8';
      content = JSON.stringify(res, null, 2);
    } else if (format === 'csv') {
      mime = 'text/csv;charset=utf-8';
      const rows = [['Platform / Domain', 'Username / Email', 'Password', 'URL', 'Date']];
      (res.applications || []).forEach(app => {
        (app.accounts || []).forEach(acc => {
          rows.push([app.domain || '', acc.username || '', acc.password || '', acc.url || '', acc.pwned_at || '']);
        });
      });
      (res.breaches || []).forEach(br => {
        rows.push([`BREACH: ${br.dbname || ''}`, br.email || br.username || '', br.password || '', '', br.indexed_at || '']);
      });
      content = '\uFEFF' + rows.map(r => r.map(c => `"${String(c).replace(/"/g, '""')}"`).join(',')).join('\r\n');
    } else if (format === 'html') {
      mime = 'text/html;charset=utf-8';
      filename = `REDSINT_ISRAEL_Full_Dossier_${target}_${dateStr}.html`;
      const esc = s => String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
      const sec = (title, body) => `<section class="card"><h2>${title}</h2>${body}</section>`;
      const appRows = (res.applications || []).flatMap(app => (app.accounts || []).map(a =>
        `<tr><td>${esc(app.domain)}</td><td dir="ltr">${esc(a.username || '—')}</td><td class="pw" dir="ltr">${esc(a.password || '—')}</td><td dir="ltr">${esc(a.url || '—')}</td><td>${esc(String(a.pwned_at || '').slice(0, 10))}</td></tr>`
      )).join('');
      const sigRows = (res.signals || []).flatMap(s => (s.accounts || []).map(a =>
        `<tr><td>${esc(s.service)}</td><td>${esc(a.display_name || '—')}</td><td dir="ltr">${esc(a.username || '—')}</td><td dir="ltr">${esc(a.account_id || '—')}</td><td>${esc(a.risk || 'Medium')}</td><td dir="ltr">${esc(a.profile_url || '—')}</td></tr>`
      )).join('');
      const vicRows = (res.victims || []).map(v =>
        `<tr><td>${esc((v.device_users || []).join(', '))}</td><td dir="ltr">${esc((v.hwids || []).join(', '))}</td><td dir="ltr">${esc((v.device_ips || []).join(', '))}</td><td>${esc((v.installed_apps || []).join(', '))}</td><td>${esc((v.discord_ids || []).join(', '))}</td><td>${esc(String(v.pwned_at || '').slice(0, 19))}</td></tr>`
      ).join('');
      const fileRows = (res.victim_files || []).map(f =>
        `<tr><td dir="ltr">${esc(f.name || '')}</td><td dir="ltr">${esc(f.path || '')}</td><td>${esc(f.size_bytes || 0)} B</td></tr>`
      ).join('');
      const cookieRows = (res.cookies_domains || []).map(cd =>
        `<tr><td dir="ltr">${esc(cd.domain)}</td><td>${cd.count || 0}</td><td>${cd.active || 0}</td></tr>`
      ).join('');
      const breachRows = (res.breaches || []).map(b =>
        `<tr><td>${esc(b.dbname || 'Breach')}</td><td dir="ltr">${esc(b.email || b.username || '—')}</td><td class="pw" dir="ltr">${esc(b.password || '—')}</td><td>${esc(String(b.indexed_at || '').slice(0, 10))}</td></tr>`
      ).join('');
      const dbHits = (di.local_db_hits || []).map(h =>
        `<tr><td>${esc(h.source)}</td><td>${esc(h.matched_on)}</td><td>${esc(h.summary)}</td><td dir="ltr">${esc(h.raw)}</td></tr>`
      ).join('');

      content = `<!DOCTYPE html><html lang="he" dir="rtl"><head><meta charset="utf-8"><title>REDSINT ISRAEL - Full Dossier (${esc(target)})</title>
<style>body{background:#050508;color:#e2e8f0;font-family:Segoe UI,Arial,sans-serif;margin:0;padding:28px;line-height:1.5}
.wrap{max-width:1300px;margin:0 auto}h1{color:#fff;margin:0 0 6px}h2{color:#fda4af;font-size:17px;border-bottom:1px solid #27273a;padding-bottom:8px;margin:0 0 12px}
.meta{color:#94a3b8;font-size:13px;margin-bottom:20px}.card{background:#0b0b12;border:1px solid #222234;border-radius:14px;padding:18px;margin-bottom:18px}
.pills{display:flex;flex-wrap:wrap;gap:8px}.pill{background:#151522;border:1px solid #2c2c44;padding:5px 10px;border-radius:8px;font-family:monospace;font-size:12.5px}
table{width:100%;border-collapse:collapse;font-size:12.5px}th,td{padding:8px 10px;border-bottom:1px solid #1b1b2b;text-align:right}
th{color:#94a3b8;background:#0f0f19}.pw{color:#fde68a;font-family:monospace;font-weight:700}</style></head>
<body><div class="wrap">
<h1>REDSINT ISRAEL // תיק חקירה וחילוץ מלא</h1>
<div class="meta">Target: <b>${esc(res.query || target)}</b> | Snowflake: <b>${esc(res.id || '—')}</b> | Username: <b>${esc(res.user?.username ? '@' + res.user.username : '—')}</b> | Created: <b>${esc(res.created_local || res.created_utc || '—')}</b> | Generated: ${esc(new Date().toLocaleString('he-IL'))}</div>
${sec(`📱 טלפונים (${(res.linked_phones || []).length}) ואימיילים (${(res.linked_emails || []).length})`, `<div class="pills">${(res.linked_phones || []).map(p => `<span class="pill">📱 ${esc(p)} (${esc((res.phone_origins || {})[p] || 'OSINT')})</span>`).join('')}${(res.linked_emails || []).map(e => `<span class="pill">📧 ${esc(e)}</span>`).join('')}${(res.linked_passwords || []).map(pw => `<span class="pill" style="border-color:#f59e0b;color:#fde68a;">🔑 ${esc(pw)}</span>`).join('')}</div>`)}
${sigRows ? sec(`📡 פלטפורמות מאומתות Signals (${(res.signals || []).length})`, `<table><thead><tr><th>פלטפורמה</th><th>שם תצוגה</th><th>משתמש</th><th>ID</th><th>סיכון</th><th>קישור</th></tr></thead><tbody>${sigRows}</tbody></table>`) : ''}
${appRows ? sec(`🔑 אפליקציות, אתרים וסיסמאות (${(res.applications || []).length} דומיינים)`, `<table><thead><tr><th>דומיין</th><th>משתמש / אימייל</th><th>סיסמה גלויה</th><th>URL</th><th>תאריך</th></tr></thead><tbody>${appRows}</tbody></table>`) : ''}
${vicRows ? sec(`💻 מחשבים נגועים (${(res.victims || []).length})`, `<table><thead><tr><th>משתמש</th><th>HWID</th><th>IPs</th><th>אפליקציות</th><th>דיסקורד במחשב</th><th>מועד הדבקה</th></tr></thead><tbody>${vicRows}</tbody></table>`) : ''}
${breachRows ? sec(`💥 דליפות עולמיות (${(res.breaches || []).length})`, `<table><thead><tr><th>מאגר</th><th>משתמש / אימייל</th><th>סיסמה</th><th>תאריך</th></tr></thead><tbody>${breachRows}</tbody></table>`) : ''}
${cookieRows ? sec(`🍪 דומיינים עם עוגיות וסשנים (${(res.cookies_domains || []).length})`, `<table><thead><tr><th>דומיין</th><th>עוגיות</th><th>פעילות</th></tr></thead><tbody>${cookieRows}</tbody></table>`) : ''}
${fileRows ? sec(`📁 קבצים שנבזזו (${(res.victim_files || []).length})`, `<table><thead><tr><th>שם קובץ</th><th>נתיב מלא</th><th>גודל</th></tr></thead><tbody>${fileRows}</tbody></table>`) : ''}
${dbHits ? sec(`🗄️ הצלבות במאגרים המקומיים (${(di.local_db_hits || []).length})`, `<table><thead><tr><th>מאגר</th><th>הצלבה</th><th>כותרת</th><th>רשומה</th></tr></thead><tbody>${dbHits}</tbody></table>`) : ''}
</div></body></html>`;
    } else {
      const lines = [
        '=====================================================================',
        '         REDSINT ISRAEL - COMPLETE INTELLIGENCE EXTRACTION           ',
        '=====================================================================',
        `Target Query: ${res.query || '-'}`,
        `Snowflake ID: ${res.id || '-'}`,
        `Username: ${res.user?.username ? '@' + res.user.username : '-'} (${res.user?.global_name || '-'})`,
        `Created: ${res.created_local || res.created_utc || '-'} (${res.age || '-'})`,
        `Exported At: ${new Date().toLocaleString('he-IL')}`,
        '',
      ];
      if (di.snowflake) {
        lines.push('--- Snowflake Binary Forensics ---');
        lines.push(`  UTC: ${di.snowflake.utc_iso} | Epoch: ${di.snowflake.epoch_ms} | Worker: ${di.snowflake.worker_id} | Process: ${di.snowflake.process_id} | Increment: ${di.snowflake.increment}`, '');
      }
      lines.push(`--- Connected Platform Signals (${(res.signals || []).length}) ---`);
      (res.signals || []).forEach(sig => {
        (sig.accounts || []).forEach(a => {
          lines.push(`  [${String(sig.service).toUpperCase()}] ${a.display_name || '-'} | @${a.username || '-'} | ID: ${a.account_id || '-'} | Risk: ${a.risk || '-'} | URL: ${a.profile_url || '-'}`);
        });
      });
      lines.push('', `--- Israeli Phones (${(res.linked_phones || []).length}) ---`);
      (res.linked_phones || []).forEach(p => lines.push(`  ${p} (${(res.phone_origins || {})[p] || 'OSINT'})`));
      lines.push('', `--- Linked Emails (${(res.linked_emails || []).length}) ---`);
      (res.linked_emails || []).forEach(e => lines.push(`  ${e}`));
      lines.push('', `--- All Cleartext Passwords (${(res.linked_passwords || []).length}) ---`);
      (res.linked_passwords || []).forEach(pw => lines.push(`  ${pw}`));
      lines.push('', `--- Applications & Credentials (${(res.applications || []).length} platforms) ---`);
      (res.applications || []).forEach(app => {
        lines.push(`  [${app.domain}]`);
        (app.accounts || []).forEach(a => {
          lines.push(`    User: ${a.username || '-'} | Pass: ${a.password || '-'} | URL: ${a.url || '-'} | Date: ${a.pwned_at || '-'}`);
        });
      });
      lines.push('', `--- Compromised PCs (${(res.victims || []).length}) ---`);
      (res.victims || []).forEach(v => {
        lines.push(`  Users: ${(v.device_users || []).join(', ')} | HWID: ${(v.hwids || []).join(', ')} | IPs: ${(v.device_ips || []).join(', ')} | Apps: ${(v.installed_apps || []).join(', ')} | Discords: ${(v.discord_ids || []).join(', ')}`);
      });
      lines.push('', `--- Global Breaches (${(res.breaches || []).length}) ---`);
      (res.breaches || []).forEach(b => {
        lines.push(`  [${b.dbname || 'Breach'}] User: ${b.email || b.username || '-'} | Pass: ${b.password || '-'}`);
      });
      lines.push('', `--- Browser Cookies Domains (${(res.cookies_domains || []).length}) ---`);
      (res.cookies_domains || []).forEach(cd => {
        lines.push(`  ${cd.domain} (${cd.count} cookies, ${cd.active || 0} active)`);
      });
      lines.push('', `--- Exfiltrated Victim Files (${(res.victim_files || []).length}) ---`);
      (res.victim_files || []).forEach(f => {
        lines.push(`  ${f.path} (${f.size_bytes || 0} bytes)`);
      });
      lines.push('', `--- Israel Population Registry (${(res.linked_identities || []).length}) ---`);
      (res.linked_identities || []).forEach(i => {
        lines.push(`  ${i.first_name || ''} ${i.last_name || ''} | TZ: ${i.tz || '-'} | ${i.city || ''} ${i.address || ''}`);
      });
      lines.push('', `--- Local Multi-DB Cross-Matches (${(di.local_db_hits || []).length}) ---`);
      (di.local_db_hits || []).forEach(h => {
        lines.push(`  [${h.source}] (${h.matched_on}) ${h.raw}`);
      });
      content = lines.join('\r\n');
    }

    const blob = new Blob([content], { type: mime });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    setTimeout(() => {
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
    }, 250);
    toast(`📥 הקובץ המלא ירד למחשב: ${filename}`);
  }

  // 3. Search Execution (Direct Discord OSINT API — Single 2-Credit Charge)
  async function performSearch(reset = true) {
    if (State.banned) return;
    if (typeof window.rsSwitchView === 'function') window.rsSwitchView('search');
    const q = searchInput.value.trim();
    State.q = q;

    if (!q) {
      if (resultsFeed) resultsFeed.innerHTML = '';
      if (resultsMeta) resultsMeta.hidden = true;
      if (noResultsBox) noResultsBox.hidden = true;
      if (homePlaceholder) homePlaceholder.hidden = false;
      return;
    }

    if (reset) {
      State.after = 0;
      State.last = 0;
      State.more = false;
      if (resultsFeed) resultsFeed.innerHTML = '';
      if (homePlaceholder) homePlaceholder.hidden = true;
      if (noResultsBox) noResultsBox.hidden = true;
      if (resultsLoading) resultsLoading.hidden = false;
    }

    State.loading = true;
    const t0 = performance.now();

    // Single unified call to Discord OSINT API (includes OathNet Signals, Victims, Stealers, Breaches & Local DBs)
    const discRes = await api('/api/discord_lookup', 'POST', { discord_id: q });
    const elapsedMs = Math.round(performance.now() - t0);

    State.loading = false;
    if (resultsLoading) resultsLoading.hidden = true;

    if (discRes.banned) {
      showHoneypotLockout();
      return;
    }

    if (discRes.require_auth) {
      updateAuthUI(null);
      toast('נא להתחבר למערכת כדי להפעיל סריקה', 3200);
      return;
    }

    if (discRes.need_premium || discRes.need_credits) {
      if (discRes.user) updateAuthUI(discRes.user);
      openCheckoutModal(discRes.error || 'ניצלת את 2 הסריקות החינמיות! שדרג ל-REDSINT PREMIUM לסריקות ללא הגבלה וחשיפת 100% מהממצאים.');
      toast('ניצלת את 2 הסריקות החינמיות — נדרש שדרוג לפרימיום', 3500);
      return;
    }

    if (discRes.error) {
      toast(discRes.error, 3500);
      return;
    }

    if (discRes.user) {
      updateAuthUI(discRes.user);
    } else if (discRes.credits != null) {
      updateCreditsUI(discRes.credits);
    }

    const r = discRes.result;
    const hasData = r && (
      r.valid ||
      r.user ||
      r.id ||
      (r.signals && r.signals.length) ||
      (r.applications && r.applications.length) ||
      (r.victims && r.victims.length) ||
      (r.linked_phones && r.linked_phones.length) ||
      (r.linked_emails && r.linked_emails.length) ||
      (r.stealers && r.stealers.length) ||
      (r.breaches && r.breaches.length) ||
      (r.raw_records && r.raw_records.length)
    );

    const totalFindings = r
      ? (r.signals?.length || 0) +
        (r.applications?.length || 0) +
        (r.linked_phones?.length || 0) +
        (r.linked_emails?.length || 0) +
        (r.victims?.length || 0) +
        (r.breaches?.length || 0) +
        (r.raw_records?.length || 0) +
        (r.user || r.id ? 1 : 0)
      : 0;

    if (resultsMeta) {
      resultsMeta.hidden = false;
      if (resultCountNumber) resultCountNumber.textContent = String(totalFindings);
      if (resultTimeText) resultTimeText.textContent = `${elapsedMs} ms`;
    }

    if (!hasData) {
      if (noResultsBox) noResultsBox.hidden = false;
      return;
    }

    if (noResultsBox) noResultsBox.hidden = true;
    resultsFeed.appendChild(createDiscordDossierCard(r));
  }

  // =========================================================================
  // 3a. ENTERPRISE SOC LINK-ANALYSIS GRAPH & FULL DATA TABLES WORKBENCH
  //     (Maltego / Palantir Style Multi-Hop Topology + Full Sortable Tables)
  // =========================================================================
  function buildPlatformConnectionsGraph(res) {
    const u = res.user || {};
    const centerName = u.global_name || u.username || (res.id ? `ID ${res.id.slice(-6)}` : res.query || 'Target');
    const centerSub = u.username ? `@${u.username}` : (res.id || res.query || '');

    const signals = res.signals || [];
    const applications = res.applications || [];
    const victims = res.victims || [];
    const victimFiles = res.victim_files || [];
    const cookieItems = res.cookies_items || [];
    const cookieDomains = res.cookies_domains || [];
    const phones = res.linked_phones || [];
    const emails = res.linked_emails || [];
    const passwords = res.linked_passwords || [];
    const breaches = res.breaches || [];
    const identities = res.linked_identities || [];
    const servers = res.linked_servers || [];

    // -----------------------------------------------------------------------
    // 1. BUILD STRUCTURED MULTI-HOP GRAPH TOPOLOGY (Nodes + Directed Edges + Cross-Links)
    // -----------------------------------------------------------------------
    const nodes = [];
    const edges = [];
    const nodeMap = new Map();

    function addNode(n) {
      n.x = n.x ?? 800;
      n.y = n.y ?? 550;
      n.vx = 0;
      n.vy = 0;
      nodes.push(n);
      nodeMap.set(n.id, n);
      return n;
    }

    function addEdge(from, to, color, label = '', isCross = false) {
      if (!nodeMap.has(from) || !nodeMap.has(to) || from === to) return;
      if (edges.some(e => (e.from === from && e.to === to) || (e.from === to && e.to === from && isCross))) return;
      edges.push({ from, to, color: color || '#8b7bff', label, isCross });
    }

    // TIER 0: ROOT TARGET ENTITY
    addNode({
      id: 'root',
      tier: 0,
      group: 'all',
      typeLabel: 'TARGET ROOT',
      title: centerName,
      subtitle: centerSub,
      badge: signals.length + applications.length + phones.length + emails.length,
      color: '#8b7bff',
      icon: '🎯',
      avatar: u.avatar_url || '',
      tableKey: 'master_creds',
      searchBlob: `${centerName} ${centerSub} ${res.id || ''}`.toLowerCase(),
    });

    // TIER 1A: COMPROMISED MACHINES (PCs) + IPs + HWIDs + CO-RESIDENT DISCORDS + VAULTS
    let primaryPcNodeId = null;
    const seenIps = new Set();
    const seenHwids = new Set();
    const seenAltDiscords = new Set();

    victims.slice(0, 5).forEach((v, idx) => {
      const pid = `pc_${idx}`;
      if (!primaryPcNodeId) primaryPcNodeId = pid;
      const pcUser = (v.device_users || [])[0] || 'User';
      const pcIp = (v.device_ips || [])[0] || (v.hwids || [])[0]?.slice(0, 12) || 'Infected Host';
      addNode({
        id: pid,
        tier: 1,
        group: 'system',
        typeLabel: 'INFECTED HOST',
        title: `💻 מחשב: ${pcUser}`,
        subtitle: pcIp,
        badge: (v.installed_apps?.length || 0) + (v.device_ips?.length || 1),
        color: '#38bdf8',
        icon: '🖥️',
        tableKey: 'victims',
        filterTerm: '',
        raw: v,
        searchBlob: `pc host victim ${pcUser} ${(v.device_ips || []).join(' ')} ${(v.hwids || []).join(' ')} ${(v.installed_apps || []).join(' ')}`.toLowerCase(),
      });
      addEdge('root', pid, '#38bdf8', 'Stealer Host');

      // Link each unique IP address on the infected host
      (v.device_ips || []).forEach(ip => {
        if (!ip || seenIps.has(ip) || seenIps.size >= 6) return;
        seenIps.add(ip);
        const ipId = `ip_${seenIps.size}`;
        addNode({
          id: ipId,
          tier: 2,
          group: 'system',
          typeLabel: 'IP ADDRESS',
          title: ip,
          subtitle: `Host: ${pcUser}`,
          badge: 1,
          color: '#06b6d4',
          icon: '🌐',
          tableKey: 'victims',
          filterTerm: ip,
          searchBlob: `ip network ${ip} ${pcUser}`.toLowerCase(),
        });
        addEdge(pid, ipId, '#06b6d4', 'Host IP');
      });

      // Link HWID hardware fingerprint
      (v.hwids || []).forEach(hw => {
        if (!hw || seenHwids.has(hw) || seenHwids.size >= 3) return;
        seenHwids.add(hw);
        const hwId = `hwid_${seenHwids.size}`;
        addNode({
          id: hwId,
          tier: 2,
          group: 'system',
          typeLabel: 'HARDWARE ID',
          title: `HWID ${hw.slice(0, 10)}...`,
          subtitle: hw,
          badge: 1,
          color: '#6366f1',
          icon: '🧬',
          tableKey: 'victims',
          filterTerm: hw.slice(0, 10),
          searchBlob: `hwid hardware ${hw}`.toLowerCase(),
        });
        addEdge(pid, hwId, '#6366f1', 'HWID');
      });

      // Link co-resident Discord IDs found on the exact same machine
      (v.discord_ids || []).forEach(did => {
        const cleanDid = String(did || '').trim();
        if (!cleanDid || cleanDid === String(res.id || '') || seenAltDiscords.has(cleanDid) || seenAltDiscords.size >= 6) return;
        seenAltDiscords.add(cleanDid);
        const adId = `altdisc_${seenAltDiscords.size}`;
        addNode({
          id: adId,
          tier: 2,
          group: 'signals',
          typeLabel: 'CO-RESIDENT DISCORD',
          title: `Discord #${cleanDid.slice(-6)}`,
          subtitle: cleanDid,
          badge: 1,
          color: '#818cf8',
          icon: '🎮',
          tableKey: 'victims',
          filterTerm: cleanDid,
          searchBlob: `discord alt co-resident ${cleanDid}`.toLowerCase(),
        });
        addEdge(pid, adId, '#818cf8', 'Same PC');
        addEdge('root', adId, '#818cf8', 'Linked Alt', true);
      });
    });

    if (victimFiles.length > 0) {
      addNode({
        id: 'vault_files',
        tier: 2,
        group: 'system',
        typeLabel: 'EXFILTRATED FILES',
        title: 'עץ קבצים שנבזזו',
        subtitle: `${victimFiles.length} קבצים מתועדים`,
        badge: victimFiles.length,
        color: '#0ea5e9',
        icon: '📁',
        tableKey: 'files',
        searchBlob: `files documents tokens ${victimFiles.slice(0, 30).map(f => f.path).join(' ')}`.toLowerCase(),
      });
      addEdge(primaryPcNodeId || 'root', 'vault_files', '#0ea5e9', `${victimFiles.length} files`);
    }

    if (cookieItems.length > 0 || cookieDomains.length > 0) {
      const cTotal = res.cookies_count || cookieItems.length || cookieDomains.length;
      addNode({
        id: 'vault_cookies',
        tier: 2,
        group: 'system',
        typeLabel: 'SESSION VAULT',
        title: 'עוגיות וסשנים',
        subtitle: `${cookieDomains.length} דומיינים פעילים`,
        badge: cTotal,
        color: '#f59e0b',
        icon: '🍪',
        tableKey: 'cookies',
        searchBlob: `cookies sessions tokens ${cookieDomains.map(d => d.domain).join(' ')}`.toLowerCase(),
      });
      addEdge(primaryPcNodeId || 'root', 'vault_cookies', '#f59e0b', `${cTotal} cookies`);
    }

    // TIER 1B: INDIVIDUAL PHONE & EMAIL IDENTITY HUBS (Enables dense Email/Phone -> Platform multi-hop links!)
    const emailNodeMap = new Map();
    const phoneNodeMap = new Map();

    phones.slice(0, 8).forEach((ph, idx) => {
      const nid = `ph_${idx}`;
      phoneNodeMap.set(ph, nid);
      addNode({
        id: nid,
        tier: 1,
        group: 'comms',
        typeLabel: 'ISRAELI PHONE',
        title: ph,
        subtitle: (res.phone_origins || {})[ph] || 'טלפון מאומת',
        badge: 1,
        color: '#10b981',
        icon: '📱',
        tableKey: 'comms',
        filterTerm: ph,
        searchBlob: `phone טלפון ${ph}`.toLowerCase(),
      });
      addEdge('root', nid, '#10b981', 'Phone');
    });

    emails.slice(0, 12).forEach((em, idx) => {
      const nid = `em_${idx}`;
      emailNodeMap.set(em.toLowerCase(), nid);
      const shortUser = em.split('@')[0];
      const domPart = em.split('@')[1] || '';
      addNode({
        id: nid,
        tier: 1,
        group: 'comms',
        typeLabel: 'LINKED EMAIL',
        title: shortUser,
        subtitle: `@${domPart}`,
        badge: applications.filter(a => (a.accounts || []).some(ac => String(ac.username || '').toLowerCase() === em.toLowerCase())).length || 1,
        color: '#ec4899',
        icon: '📧',
        tableKey: 'master_creds',
        filterTerm: em,
        searchBlob: `email מייל ${em}`.toLowerCase(),
      });
      addEdge('root', nid, '#ec4899', 'Email');
      // Link emails that appear in victim device_emails directly to the infected PC
      victims.slice(0, 5).forEach((v, vIdx) => {
        if ((v.device_emails || []).some(ve => String(ve || '').toLowerCase() === em.toLowerCase())) {
          addEdge(`pc_${vIdx}`, nid, '#ec4899', 'PC Email', true);
        }
      });
    });

    if (emails.length > 12) {
      addNode({
        id: 'em_more',
        tier: 1,
        group: 'comms',
        typeLabel: 'EMAIL CLUSTER',
        title: `+${emails.length - 12} מיילים נוספים`,
        subtitle: `${emails.length} סה"כ כתובות`,
        badge: emails.length,
        color: '#f472b6',
        icon: '📬',
        tableKey: 'comms',
        filterTerm: '@',
        searchBlob: emails.slice(12).join(' ').toLowerCase(),
      });
      addEdge('root', 'em_more', '#f472b6', 'Emails');
    }

    // TIER 1C: VERIFIED PLATFORM SIGNALS (Steam, Discord Alts, Roblox, Instagram...) + SUB-ACCOUNTS
    const signalNodeBySrv = new Map();
    let subAccCount = 0;
    signals.forEach(sig => {
      const srv = String(sig.service || 'other').toLowerCase();
      const brand = getAppBrand(srv);
      const accs = sig.accounts || [];
      const firstAcc = accs[0] || {};
      const nid = `sig_${srv}`;
      signalNodeBySrv.set(srv, nid);
      addNode({
        id: nid,
        tier: 1,
        group: 'signals',
        typeLabel: 'VERIFIED SIGNAL',
        title: brand.name,
        subtitle: firstAcc.username ? `@${firstAcc.username}` : (firstAcc.display_name || firstAcc.account_id || `${accs.length} חשבונות`),
        badge: accs.length,
        color: brand.color,
        icon: brand.icon,
        avatar: firstAcc.avatar_url || '',
        tableKey: 'signals',
        filterTerm: srv,
        raw: sig,
        searchBlob: `${srv} ${brand.name} ${accs.map(a => `${a.display_name || ''} ${a.username || ''} ${a.account_id || ''}`).join(' ')}`.toLowerCase(),
      });
      addEdge('root', nid, brand.color, `${accs.length} signal${accs.length > 1 ? 's' : ''}`);
      if (primaryPcNodeId) {
        addEdge(primaryPcNodeId, nid, brand.color, 'Token', true);
      }

      // If service has multiple accounts, spawn individual account sub-nodes!
      if (accs.length > 1) {
        accs.slice(0, 4).forEach((ac, aIdx) => {
          if (subAccCount >= 10) return;
          subAccCount++;
          const subId = `sigacc_${srv}_${aIdx}`;
          const accLabel = ac.username ? `@${ac.username}` : (ac.display_name || ac.account_id || `Account ${aIdx + 1}`);
          addNode({
            id: subId,
            tier: 2,
            group: 'signals',
            typeLabel: `${brand.name.toUpperCase()} ACCOUNT`,
            title: accLabel,
            subtitle: ac.account_id || brand.name,
            badge: 1,
            color: brand.color,
            icon: brand.icon,
            avatar: ac.avatar_url || '',
            tableKey: 'signals',
            filterTerm: ac.username || ac.account_id || srv,
            searchBlob: `${srv} ${accLabel} ${ac.account_id || ''}`.toLowerCase(),
          });
          addEdge(nid, subId, brand.color, 'Account');
        });
      }
    });

    // TIER 1D: BREACHES, ISRAEL POPULATION REGISTRY & DISCORD SERVERS
    breaches.slice(0, 4).forEach((br, bIdx) => {
      const bid = `br_${bIdx}`;
      addNode({
        id: bid,
        tier: 1,
        group: 'system',
        typeLabel: 'GLOBAL BREACH',
        title: br.dbname || 'Breach DB',
        subtitle: br.email || br.username || 'Leaked Record',
        badge: 1,
        color: '#c084fc',
        icon: '💥',
        tableKey: 'master_creds',
        filterTerm: br.dbname || '',
        searchBlob: `breach ${br.dbname || ''} ${br.email || ''} ${br.username || ''}`.toLowerCase(),
      });
      addEdge('root', bid, '#c084fc', 'Breach');
      const brEmail = String(br.email || '').toLowerCase();
      if (brEmail && emailNodeMap.has(brEmail)) {
        addEdge(emailNodeMap.get(brEmail), bid, '#c084fc', 'Leaked Email', true);
      }
    });

    identities.slice(0, 4).forEach((idn, iIdx) => {
      const iid = `idn_${iIdx}`;
      const fullN = `${idn.first_name || ''} ${idn.last_name || ''}`.trim() || 'אזרח ישראלי';
      addNode({
        id: iid,
        tier: 1,
        group: 'comms',
        typeLabel: 'POPULATION REGISTRY',
        title: fullN,
        subtitle: `ת.ז ${idn.tz || '—'} · ${idn.city || ''}`,
        badge: 1,
        color: '#60a5fa',
        icon: '🇮🇱',
        tableKey: 'comms',
        filterTerm: idn.tz || fullN,
        searchBlob: `registry מרשם ${fullN} ${idn.tz || ''} ${idn.city || ''}`.toLowerCase(),
      });
      addEdge('root', iid, '#60a5fa', 'Registry ID');
    });

    servers.slice(0, 4).forEach((sv, sIdx) => {
      const sid = `srv_${sIdx}`;
      addNode({
        id: sid,
        tier: 2,
        group: 'signals',
        typeLabel: 'DISCORD SERVER',
        title: sv.guild || 'Discord Guild',
        subtitle: sv.username ? `@${sv.username}` : 'שרת משויך',
        badge: 1,
        color: '#5865f2',
        icon: '🏰',
        tableKey: 'comms',
        filterTerm: sv.guild || '',
        searchBlob: `server guild ${sv.guild || ''} ${sv.username || ''}`.toLowerCase(),
      });
      addEdge('root', sid, '#5865f2', 'Member');
    });

    // TIER 2: ALL CONNECTED WEB/GAME PLATFORMS (Multi-hop via Email / Phone / Signal / Cookie / PC!)
    const cookieDomainSet = new Set(cookieDomains.map(cd => String(cd.domain || '').toLowerCase().replace(/^\./, '')));
    const pwdToAppNodes = new Map();

    applications.slice(0, 40).forEach((app, idx) => {
      const dom = String(app.domain || '').toLowerCase();
      const brand = getAppBrand(dom);
      const accs = app.accounts || [];
      const nid = `app_${idx}`;
      const nodeTitle = brand.name !== 'Other Applications' ? brand.name : dom;

      addNode({
        id: nid,
        tier: 2,
        group: 'apps',
        typeLabel: 'COMPROMISED PLATFORM',
        title: nodeTitle,
        subtitle: dom,
        badge: accs.length,
        color: brand.color,
        icon: brand.icon,
        tableKey: 'master_creds',
        filterTerm: dom,
        raw: app,
        searchBlob: `${dom} ${nodeTitle} ${accs.map(a => `${a.username || ''} ${a.password || ''} ${a.url || ''}`).join(' ')}`.toLowerCase(),
      });

      // Connect platform to exact matching Email, Phone, Signal, Cookie Vault, or PC!
      let linkedHub = false;
      accs.forEach(ac => {
        const uClean = String(ac.username || '').trim();
        const uLow = uClean.toLowerCase();
        if (emailNodeMap.has(uLow)) {
          addEdge(emailNodeMap.get(uLow), nid, brand.color, 'Email Login');
          linkedHub = true;
        }
        const digits = uClean.replace(/\D/g, '');
        for (const [ph, phNodeId] of phoneNodeMap.entries()) {
          if (digits && (digits === ph || (ph.endsWith(digits.slice(-9)) && digits.length >= 9))) {
            addEdge(phNodeId, nid, '#10b981', 'Phone Login');
            linkedHub = true;
          }
        }
        const pw = String(ac.password || '').trim();
        if (pw && pw.length >= 4) {
          if (!pwdToAppNodes.has(pw)) pwdToAppNodes.set(pw, []);
          const arr = pwdToAppNodes.get(pw);
          if (!arr.includes(nid)) arr.push(nid);
        }
      });

      // Connect platform to matching Verified Signal (e.g. Steam <-> steampowered.com)
      for (const [srv, sigNodeId] of signalNodeBySrv.entries()) {
        if (dom.includes(srv) || (srv === 'steam' && dom.includes('steampowered')) || (srv === 'google' && dom.includes('gmail'))) {
          addEdge(sigNodeId, nid, brand.color, 'Signal Match', true);
          linkedHub = true;
        }
      }

      // Connect platform to Session Cookie Vault if active cookies exist for this domain
      if (nodeMap.has('vault_cookies')) {
        for (const cDom of cookieDomainSet) {
          if (cDom && (dom.includes(cDom) || cDom.includes(dom))) {
            addEdge('vault_cookies', nid, '#f59e0b', 'Active Cookie', true);
            break;
          }
        }
      }

      if (!linkedHub) {
        addEdge(primaryPcNodeId || 'root', nid, brand.color, `${accs.length} acc`);
      }
    });

    // TIER 3: SHARED PASSWORD REUSE HUBS + CROSS-PLATFORM PASSWORD CORRELATION EDGES
    let crossLinksCount = 0;
    let pwHubCount = 0;
    const sortedSharedPws = Array.from(pwdToAppNodes.entries())
      .filter(([, arr]) => arr.length >= 2)
      .sort((a, b) => b[1].length - a[1].length);

    for (const [pw, appNodeIds] of sortedSharedPws) {
      if (pwHubCount < 6) {
        pwHubCount++;
        const pwHubId = `pw_hub_${pwHubCount}`;
        addNode({
          id: pwHubId,
          tier: 3,
          group: 'apps',
          typeLabel: 'REUSED PASSWORD HUB',
          title: `🔑 ${pw.length > 14 ? pw.slice(0, 14) + '...' : pw}`,
          subtitle: `משותפת ב-${appNodeIds.length} אתרים`,
          badge: appNodeIds.length,
          color: '#f59e0b',
          icon: '🔑',
          tableKey: 'reuse',
          filterTerm: pw,
          searchBlob: `password סיסמה ${pw}`.toLowerCase(),
        });
        appNodeIds.forEach(aid => {
          addEdge(pwHubId, aid, '#f59e0b', 'Shared PW', true);
          crossLinksCount++;
        });
        // Check if this password contains any Israeli phone number!
        for (const [ph, phNodeId] of phoneNodeMap.entries()) {
          if (pw.includes(ph.slice(-7))) {
            addEdge(phNodeId, pwHubId, '#10b981', 'Phone in PW!', true);
            crossLinksCount++;
          }
        }
      } else {
        for (let i = 0; i < appNodeIds.length - 1 && crossLinksCount < 85; i++) {
          addEdge(appNodeIds[i], appNodeIds[i + 1], '#f59e0b', '🔑 Shared PW', true);
          crossLinksCount++;
        }
      }
    }

    // -----------------------------------------------------------------------
    // 2. PREPARE ALL 7 ENTERPRISE DATA TABLES DATASETS
    // -----------------------------------------------------------------------
    // Dataset 1: Master Accounts & Credentials (Applications + Breaches)
    const masterCredRows = [];
    applications.forEach(app => {
      const brand = getAppBrand(app.domain);
      (app.accounts || []).forEach(ac => {
        masterCredRows.push({
          platform: `${brand.icon} ${brand.name}`,
          domain: app.domain || '—',
          username: ac.username || '—',
          password: ac.password || '',
          hash: ac.password_hash ? `${ac.password_hash.slice(0, 16)}...` : '—',
          url: ac.url || '',
          date: ac.pwned_at ? String(ac.pwned_at).slice(0, 10) : '—',
          log_id: ac.log_id ? `${ac.log_id.slice(0, 12)}...` : '—',
        });
      });
    });
    breaches.forEach(br => {
      masterCredRows.push({
        platform: `💥 ${br.dbname || 'Breach DB'}`,
        domain: br.dbname || 'breach',
        username: br.email || br.username || br.discordid || '—',
        password: br.password || '',
        hash: '—',
        url: '',
        date: br.indexed_at ? String(br.indexed_at).slice(0, 10) : '—',
        log_id: 'Global Breach',
      });
    });

    // Dataset 2: Verified Platform Signals
    const signalTableRows = [];
    signals.forEach(sig => {
      const brand = getAppBrand(sig.service);
      (sig.accounts || []).forEach(ac => {
        signalTableRows.push({
          service: `${brand.icon} ${brand.name}`,
          serviceRaw: sig.service || '',
          display: ac.display_name || '—',
          username: ac.username ? `@${ac.username}` : '—',
          account_id: ac.account_id || ac.value || '—',
          created: ac.created_at || '—',
          country: ac.country || 'IL',
          risk: ac.risk || 'Medium',
          source: (ac.source_paths || []).join(' | ') || (ac.source_types || []).join(' | ') || 'REDSINT Signal',
          profile_url: ac.profile_url || '',
        });
      });
    });

    // Dataset 3: Password & Email Reuse Matrix
    const reuseRows = [];
    const pwMap = new Map();
    const emUsageMap = new Map();
    masterCredRows.forEach(r => {
      if (r.password) {
        if (!pwMap.has(r.password)) pwMap.set(r.password, new Set());
        pwMap.get(r.password).add(r.domain);
      }
      if (r.username && r.username !== '—') {
        const k = r.username.toLowerCase();
        if (!emUsageMap.has(k)) emUsageMap.set(k, { raw: r.username, doms: new Set() });
        emUsageMap.get(k).doms.add(r.domain);
      }
    });
    passwords.forEach(pw => {
      if (!pwMap.has(pw)) pwMap.set(pw, new Set(['Stealer Vault']));
    });
    for (const [pw, domSet] of pwMap.entries()) {
      const hasPhone = (res.phones_from_passwords || []).some(p => pw.includes(p.slice(-7)));
      reuseRows.push({
        kind: '🔑 סיסמה',
        value: pw,
        count: domSet.size,
        platforms: Array.from(domSet).join(', '),
        insight: hasPhone ? '⚠️ מכילה מספר טלפון ישראלי!' : (domSet.size > 1 ? `שימוש חוזר ב-${domSet.size} אתרים` : 'סיסמה ייחודית'),
      });
    }
    for (const [, info] of emUsageMap.entries()) {
      reuseRows.push({
        kind: info.raw.includes('@') ? '📧 אימייל' : '👤 שם משתמש',
        value: info.raw,
        count: info.doms.size,
        platforms: Array.from(info.doms).join(', '),
        insight: info.doms.size > 1 ? `מחבר בין ${info.doms.size} פלטפורמות` : 'זיהוי בודד',
      });
    }
    reuseRows.sort((a, b) => b.count - a.count);

    // Dataset 4: Victims / Infected Hosts
    const victimTableRows = victims.map((v, i) => ({
      idx: i + 1,
      users: (v.device_users || []).join(', ') || 'User',
      hwid: (v.hwids || []).join(', ') || '—',
      ips: (v.device_ips || []).join(', ') || '—',
      apps: (v.installed_apps || []).join(', ') || '—',
      emails: (v.device_emails || []).join(', ') || '—',
      discords: (v.discord_ids || []).join(', ') || '—',
      stats: `${v.total_docs || 0} קבצים / ${v.cookies_count || 0} עוגיות`,
      date: v.pwned_at ? String(v.pwned_at).slice(0, 19).replace('T', ' ') : '—',
    }));

    // Dataset 5: Stolen Files
    const fileTableRows = victimFiles.map(f => {
      const p = f.path || '';
      const cat = /token|discord/i.test(p) ? '🎮 Discord / Token' : /cookie|login|password|chrome|edge|opera|brave/i.test(p) ? '🌐 Browser Vault' : /steam|roblox|telegram/i.test(p) ? '🕹️ App Session' : '📄 System File';
      return {
        name: f.name || p.split('/').pop() || p,
        path: p,
        category: cat,
        size: fmtSize(f.size_bytes),
        bytes: Number(f.size_bytes || 0),
        log_id: f.log_id || '—',
      };
    });

    // Dataset 6: Cookies & Sessions
    const cookieTableRows = cookieItems.length
      ? cookieItems.map(c => ({
          domain: c.domain || c.cookie_domain || '—',
          name: c.name || '—',
          status: c.status === 'expired' ? 'פג תוקף' : '🟢 פעיל / תקף',
          secure: c.secure ? '🔒 HTTPS' : 'HTTP',
          expires: c.expires_at ? String(c.expires_at).slice(0, 10) : (c.session ? 'Session' : '—'),
          source: c.source_path || 'Browser Cookies',
        }))
      : cookieDomains.map(cd => ({
          domain: cd.domain,
          name: (cd.names || []).join(', ') || `${cd.count} עוגיות`,
          status: cd.active > 0 ? `🟢 ${cd.active} פעילים` : 'פג תוקף',
          secure: '—',
          expires: `${cd.count} סה"כ`,
          source: cd.source_path || 'Browser Cookies',
        }));

    // Dataset 7: Phones, Emails, Registry & Servers
    const commsTableRows = [
      ...phones.map(p => ({
        type: '📱 טלפון ישראלי',
        value: p,
        origin: (res.phone_origins || {})[p] || 'OSINT',
        extra: (res.phones_from_passwords || []).includes(p) ? '🔑 נחלץ מתוך סיסמה!' : 'מאומת',
        actionKind: 'phone',
      })),
      ...emails.map(em => ({
        type: '📧 כתובת אימייל',
        value: em,
        origin: 'REDSINT Cyber Vault',
        extra: `${emUsageMap.get(em.toLowerCase())?.doms.size || 1} פלטפורמות משויכות`,
        actionKind: 'email',
      })),
      ...identities.map(idn => ({
        type: '🇮🇱 מרשם אוכלוסין',
        value: `${idn.first_name || ''} ${idn.last_name || ''} (ת.ז ${idn.tz || ''})`.trim(),
        origin: `${idn.city || ''} ${idn.address || ''}`.trim() || 'מרשם ישראל',
        extra: idn.birth_date || 'אזרח ישראלי',
        rawTz: idn.tz || '',
        actionKind: 'tz',
      })),
      ...servers.map(sv => ({
        type: '🏰 שרת דיסקורד',
        value: sv.guild || 'Discord Server',
        origin: sv.username ? `משתמש: ${sv.username}` : 'מאגר שרתים',
        extra: 'חברות בקהילה',
        actionKind: 'none',
      })),
    ];

    const TABLE_SCHEMAS = {
      master_creds: {
        label: `🌐 כל הפלטפורמות והסיסמאות (${masterCredRows.length})`,
        rows: masterCredRows,
        columns: [
          { key: 'platform', label: 'פלטפורמה / מותג' },
          { key: 'domain', label: 'דומיין אתר', mono: true },
          { key: 'username', label: 'שם משתמש / אימייל', mono: true },
          { key: 'password', label: 'סיסמה גלויה (Cleartext)', pw: true },
          { key: 'url', label: 'כתובת כניסה (URL)', url: true },
          { key: 'date', label: 'תאריך דליפה', mono: true },
          { key: 'hash', label: 'Hash / מזהה', mono: true },
        ],
      },
      signals: {
        label: `📡 זהויות מאומתות Signals (${signalTableRows.length})`,
        rows: signalTableRows,
        columns: [
          { key: 'service', label: 'פלטפורמה' },
          { key: 'display', label: 'שם תצוגה' },
          { key: 'username', label: 'שם משתמש', mono: true },
          { key: 'account_id', label: 'מזהה חשבון (ID)', mono: true },
          { key: 'risk', label: 'רמת סיכון' },
          { key: 'created', label: 'תאריך יצירה', mono: true },
          { key: 'source', label: 'קובץ מקור במחשב', mono: true },
          { key: 'profile_url', label: 'פרופיל חי', url: true },
        ],
      },
      reuse: {
        label: `🔁 הצלבת סיסמאות ומיילים (${reuseRows.length})`,
        rows: reuseRows,
        columns: [
          { key: 'kind', label: 'סוג מזהה' },
          { key: 'value', label: 'סיסמה / אימייל / משתמש', pw: true },
          { key: 'count', label: 'כמות פלטפורמות' },
          { key: 'platforms', label: 'פלטפורמות משותפות', mono: true },
          { key: 'insight', label: 'תובנת מודיעין' },
        ],
      },
      victims: {
        label: `💻 מחשבים, רשת ו-HWID (${victimTableRows.length})`,
        rows: victimTableRows,
        columns: [
          { key: 'users', label: 'משתמש Windows', mono: true },
          { key: 'hwid', label: 'מזהה חומרה (HWID)', mono: true },
          { key: 'ips', label: 'כתובות IP', mono: true },
          { key: 'apps', label: 'תוכנות מותקנות' },
          { key: 'discords', label: 'מזהי Discord במחשב', mono: true },
          { key: 'stats', label: 'נפח נתונים' },
          { key: 'date', label: 'מועד הדבקה', mono: true },
        ],
      },
      files: {
        label: `📁 קבצים שנבזזו (${fileTableRows.length})`,
        rows: fileTableRows,
        columns: [
          { key: 'category', label: 'סיווג קובץ' },
          { key: 'name', label: 'שם הקובץ', mono: true },
          { key: 'path', label: 'נתיב מלא במחשב', mono: true },
          { key: 'size', label: 'גודל', mono: true },
          { key: 'log_id', label: 'מזהה לוג', mono: true },
        ],
      },
      cookies: {
        label: `🍪 עוגיות וסשנים (${cookieTableRows.length})`,
        rows: cookieTableRows,
        columns: [
          { key: 'domain', label: 'דומיין אתר', mono: true },
          { key: 'name', label: 'שם עוגייה (Cookie)', mono: true },
          { key: 'status', label: 'סטטוס תוקף' },
          { key: 'secure', label: 'פרוטוקול' },
          { key: 'expires', label: 'תפוגה', mono: true },
          { key: 'source', label: 'מקור דפדפן', mono: true },
        ],
      },
      comms: {
        label: `📱 טלפונים, מיילים ומרשם (${commsTableRows.length})`,
        rows: commsTableRows,
        columns: [
          { key: 'type', label: 'סוג רשומה' },
          { key: 'value', label: 'ערך מזהה', mono: true },
          { key: 'origin', label: 'מקור חילוץ' },
          { key: 'extra', label: 'הצלבה / פרטים נוספים' },
        ],
      },
    };

    // -----------------------------------------------------------------------
    // 3. BUILD GRAPH DOM + CONTROLS + PHYSICS / TREE / ORBITAL ENGINE
    // -----------------------------------------------------------------------
    const wrap = document.createElement('section');
    wrap.className = 'cyber-graph-card';

    let activeFilter = 'all';
    let layoutMode = 'hierarchy'; // 'hierarchy' | 'force' | 'orbital'
    let showCrossLinks = true;
    let selectedNodeId = 'root';
    let graphSearchQuery = '';
    let animFrameId = null;

    // Table Workbench State
    let activeTableKey = masterCredRows.length ? 'master_creds' : (signalTableRows.length ? 'signals' : 'comms');
    let tableFilterText = '';
    let sortColKey = '';
    let sortAsc = true;

    const toolbar = document.createElement('div');
    toolbar.className = 'cyber-graph-toolbar';
    toolbar.innerHTML = `
      <div class="cyber-graph-toprow">
        <div style="display:flex;align-items:center;gap:12px;">
          <div style="width:40px;height:40px;border-radius:10px;background:#08080c;border:1px solid rgba(255,255,255,.55);display:flex;align-items:center;justify-content:center;color:#fff;box-shadow:0 0 22px rgba(255,255,255,.16);">
            <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2.2">
              <circle cx="6" cy="6" r="3"/><circle cx="18" cy="6" r="3"/><circle cx="12" cy="18" r="3"/><circle cx="18" cy="18" r="2.5"/>
              <path d="M8.6 7.4l2.4 8M15.4 7.4l-2.4 8M9 6h6M14.8 18h.7"/>
            </svg>
          </div>
          <div>
            <div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap;">
              <h3 style="margin:0;color:#fff;font-size:16.5px;font-weight:900;letter-spacing:.2px;">REDSINT LINK-ANALYSIS // מנוע מיפוי קשרים וטבלאות תחקור</h3>
              <span class="mono" style="font-size:10.5px;background:#ffffff;color:#000000;padding:2px 8px;border-radius:5px;font-weight:900;">SOC WORKBENCH</span>
            </div>
            <p style="margin:2px 0 0;color:#a1a1aa;font-size:12px;">${nodes.length} ישויות מחוברות · ${edges.length} וקטורי קשר · בחר כל צומת לחקירה בסרגל הצד וסינון הטבלה המלאה</p>
          </div>
        </div>
        <div style="display:flex;align-items:center;gap:6px;flex-wrap:wrap;">
          <button type="button" class="osint-btn mono-primary-act" data-dl-zip="1" title="הורד ארכיון ZIP מסודר עם תיקיות לפי פלטפורמה וכל הממצאים">📦 הורד הכל (ZIP)</button>
          <button type="button" class="osint-btn" data-dl-full="html" title="הורד תיק חקירה שלם ומסודר למחשב (HTML)">📥 דו"ח HTML</button>
          <button type="button" class="osint-btn" data-export-png="1" title="הורד צילום גרף קשרים ברזולוציה גבוהה">📸 ייצא גרף (PNG)</button>
          <button type="button" class="osint-btn" data-open-modal="1">📊 טבלאות במסך מלא</button>
          <button type="button" class="graph-ctl-btn" data-gfs="1" title="מסך חמ״ל מלא">⛶ חמ״ל מלא</button>
        </div>
      </div>

      <div class="cyber-graph-ctrlrow">
        <div class="graph-filter-bar">
          <span class="mono" style="font-size:10.5px;color:#71717a;font-weight:800;">TOPOLOGY:</span>
          <button type="button" class="graph-layout-btn active" data-glayout="hierarchy">עץ היררכי</button>
          <button type="button" class="graph-layout-btn" data-glayout="force">פיזיקה חיה</button>
          <button type="button" class="graph-layout-btn" data-glayout="orbital">רדאר מעגלי</button>
          <button type="button" class="graph-layout-btn" data-glayout="cluster">אשכולות (Clusters)</button>
          <button type="button" class="graph-layout-btn active" data-gcross="1" title="הצג קשרי הצלבת סיסמאות משותפות בין פלטפורמות">הצלבות (${crossLinksCount})</button>
          <button type="button" class="graph-layout-btn active" data-gflow="1" title="הפעל/כבה אנימציית זרימת נתונים על קווי הקשר">⚡ זרימת נתונים</button>
          <button type="button" class="graph-layout-btn" data-ggrid="1" title="החלף בין רשת טקטית לנקודות מונוכרום">⊞ מטריצה</button>
        </div>

        <div class="graph-filter-bar">
          <button type="button" class="graph-filter-chip active" data-gf="all">הכל (${nodes.length})</button>
          <button type="button" class="graph-filter-chip" data-gf="signals">פלטפורמות (${nodes.filter(n => n.group === 'signals').length})</button>
          <button type="button" class="graph-filter-chip" data-gf="apps">אתרים (${nodes.filter(n => n.group === 'apps').length})</button>
          <button type="button" class="graph-filter-chip" data-gf="comms">מיילים/טלפונים (${nodes.filter(n => n.group === 'comms').length})</button>
          <button type="button" class="graph-filter-chip" data-gf="system">חומרה/עוגיות (${nodes.filter(n => n.group === 'system').length})</button>
        </div>

        <div class="graph-zoom-controls">
          <input type="search" class="graph-search-mini" placeholder="אתר צומת / דומיין / סיסמה בגרף...">
          <button type="button" class="graph-ctl-btn" data-gz="in" title="התקרב">＋</button>
          <button type="button" class="graph-ctl-btn" data-gz="out" title="התרחק">－</button>
          <button type="button" class="graph-ctl-btn" data-gz="reset" title="איפוס ומיקוד">⟲</button>
        </div>
      </div>
    `;

    const splitWrap = document.createElement('div');
    splitWrap.className = 'soc-graph-split';

    const viewport = document.createElement('div');
    viewport.className = 'cyber-graph-viewport';

    const reticles = document.createElement('div');
    reticles.className = 'graph-hud-reticles';
    reticles.innerHTML = '<i class="r-tl"></i><i class="r-tr"></i><i class="r-bl"></i><i class="r-br"></i>';
    viewport.appendChild(reticles);

    const hudStats = document.createElement('div');
    hudStats.className = 'graph-hud-stats mono';
    hudStats.innerHTML = `
      <span>NODES <b style="color:#ffffff;">${nodes.length}</b></span>
      <span>VECTORS <b style="color:#e4e4e7;">${edges.length}</b></span>
      <span>CREDS <b style="color:#ffffff;">${passwords.length}</b></span>
      <span>COOKIES <b style="color:#d4d4d8;">${res.cookies_count || cookieTableRows.length}</b></span>
    `;

    const hudLegend = document.createElement('div');
    hudLegend.className = 'graph-hud-legend';
    hudLegend.innerHTML = `
      <span><b style="color:#ffffff;">●</b> יעד ראשי</span>
      <span><b style="color:#d4d4d8;">●</b> חומרה / Steam</span>
      <span><b style="color:#a1a1aa;">●</b> אימייל</span>
      <span><b style="color:#e4e4e7;">●</b> טלפון</span>
      <span><b style="color:#ffffff;">┄</b> הצלבת סיסמה</span>
      <span class="mono" style="color:#71717a;">DRAG NODE // DBL-CLICK FULL GRID</span>
    `;

    // Live Canvas Minimap
    const minimapBox = document.createElement('div');
    minimapBox.className = 'soc-minimap-box';
    const minimapCanvas = document.createElement('canvas');
    minimapCanvas.width = 156;
    minimapCanvas.height = 106;
    minimapBox.appendChild(minimapCanvas);

    const stage = document.createElement('div');
    stage.className = 'cyber-graph-stage';

    const svgNS = 'http://www.w3.org/2000/svg';
    const svgEl = document.createElementNS(svgNS, 'svg');
    svgEl.setAttribute('class', 'cyber-graph-svg');
    svgEl.setAttribute('viewBox', '0 0 2200 1400');

    stage.appendChild(svgEl);
    viewport.appendChild(hudStats);
    viewport.appendChild(hudLegend);
    viewport.appendChild(minimapBox);
    viewport.appendChild(stage);

    // Docked Right-Side Live Tactical Inspector Sidebar
    const inspectorSidebar = document.createElement('aside');
    inspectorSidebar.className = 'soc-inspector-sidebar';

    splitWrap.appendChild(viewport);
    splitWrap.appendChild(inspectorSidebar);

    // -----------------------------------------------------------------------
    // 4. FULL ENTERPRISE DATA TABLE WORKBENCH + MODAL ENGINE
    // -----------------------------------------------------------------------
    const workbench = document.createElement('div');
    workbench.className = 'soc-table-workbench';

    function exportCurrentTableCsv(schema, filteredRows) {
      if (!State.user || !State.user.is_premium) {
        toast('🔒 ייצוא טבלאות מלאות ל-CSV זמין למנויי REDSINT PREMIUM בלבד');
        openCheckoutModal('ייצוא טבלאות החקירה והסיסמאות לקובץ CSV/Excel זמין למנויי REDSINT PREMIUM בלבד.');
        return;
      }
      const cols = schema.columns;
      const csvRows = [cols.map(c => c.label)];
      filteredRows.forEach(r => {
        csvRows.push(cols.map(c => String(r[c.key] ?? '')));
      });
      const csvStr = '\uFEFF' + csvRows.map(row => row.map(cell => `"${cell.replace(/"/g, '""')}"`).join(',')).join('\r\n');
      const blob = new Blob([csvStr], { type: 'text/csv;charset=utf-8' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `REDSINT_Table_${activeTableKey}_${res.id || 'export'}.csv`;
      document.body.appendChild(a);
      a.click();
      setTimeout(() => {
        document.body.removeChild(a);
        URL.revokeObjectURL(url);
      }, 200);
      toast('📊 הטבלה המלאה יוצאה לקובץ CSV (מותאם ל-Excel)!');
    }

    function buildTableMarkup(container, isModal = false) {
      const schema = TABLE_SCHEMAS[activeTableKey] || TABLE_SCHEMAS.master_creds;
      const q = tableFilterText.trim().toLowerCase();

      let rows = schema.rows.filter(r => {
        if (!q) return true;
        return Object.values(r).some(v => String(v ?? '').toLowerCase().includes(q));
      });

      if (sortColKey) {
        rows = rows.slice().sort((a, b) => {
          const va = a[sortColKey] ?? '';
          const vb = b[sortColKey] ?? '';
          if (typeof va === 'number' && typeof vb === 'number') {
            return sortAsc ? va - vb : vb - va;
          }
          return sortAsc
            ? String(va).localeCompare(String(vb), 'he', { numeric: true })
            : String(vb).localeCompare(String(va), 'he', { numeric: true });
        });
      }

      const selNode = nodeMap.get(selectedNodeId);

      container.innerHTML = `
        <div class="soc-wb-header">
          <div style="display:flex;align-items:center;gap:10px;flex-wrap:wrap;">
            <span style="font-size:20px;">📊</span>
            <div>
              <b style="color:#fff;font-size:15.5px;">מרכז טבלאות חקירה מלאות — ${escHtml(schema.label)}</b>
              <div style="color:#94a3b8;font-size:11.5px;">
                מציג <b style="color:#38bdf8;">${rows.length}</b> מתוך ${schema.rows.length} רשומות
                ${selNode ? ` · צומת פעיל בגרף: <b style="color:#c4b5fd;">${escHtml(selNode.title)}</b>` : ''}
                ${q ? ` · סינון פעיל: <b style="color:#fde68a;">"${escHtml(tableFilterText)}"</b>` : ''}
              </div>
            </div>
          </div>
          <div style="display:flex;gap:6px;flex-wrap:wrap;">
            ${q ? `<button type="button" class="osint-btn amber" data-clear-tf="1">✕ נקה סינון צומת ("${escHtml(tableFilterText)}")</button>` : ''}
            <button type="button" class="osint-btn green" data-export-csv="1">📥 ייצא טבלה ל-Excel (CSV)</button>
            ${isModal
              ? `<button type="button" class="osint-btn" data-close-modal="1" style="background:rgba(239,68,68,.25);border-color:#ef4444;color:#fca5a5;">✕ סגור חלון</button>`
              : `<button type="button" class="osint-btn" data-open-modal="1">⛶ פתח טבלה במסך מלא</button>`
            }
          </div>
        </div>

        <div class="soc-wb-tabs">
          ${Object.entries(TABLE_SCHEMAS).map(([k, sc]) => `
            <button type="button" class="soc-wb-tab ${k === activeTableKey ? 'active' : ''}" data-ttab="${k}">
              ${escHtml(sc.label)}
            </button>
          `).join('')}
        </div>

        <div class="soc-wb-controls">
          <input type="search" class="soc-wb-search" value="${escHtml(tableFilterText)}" placeholder="🔍 חיפוש חופשי בכל העמודות בטבלה זו (דומיין, אימייל, סיסמה, נתיב קובץ, IP, עוגייה)...">
        </div>

        <div class="soc-table-scroll">
          <table class="soc-data-table">
            <thead>
              <tr>
                <th style="width:44px;">#</th>
                ${schema.columns.map(col => `
                  <th data-sort="${col.key}">
                    ${escHtml(col.label)} ${sortColKey === col.key ? (sortAsc ? '▲' : '▼') : '⇅'}
                  </th>
                `).join('')}
                <th>פעולות מהירות</th>
              </tr>
            </thead>
            <tbody>
              ${rows.length === 0 ? `
                <tr>
                  <td colspan="${schema.columns.length + 2}" style="text-align:center;padding:28px;color:#94a3b8;">
                    אין רשומות התואמות לסינון הנוכחי בטבלה זו. לחץ "נקה סינון" או עבור לטאב טבלה אחר למעלה.
                  </td>
                </tr>
              ` : rows.map((row, idx) => {
                const copyPrimary = row.password || row.account_id || row.value || row.path || row.hwid || row.domain || row.username || '';
                const pivotVal = row.account_id && row.account_id !== '—' ? row.account_id : (row.username && row.username !== '—' && !row.username.startsWith('💥') ? row.username.replace(/^@/, '') : (row.actionKind === 'phone' || row.actionKind === 'email' ? row.value : ''));
                const openLink = row.profile_url || row.url || '';
                return `
                  <tr>
                    <td class="soc-cell-mono" style="color:#64748b;">${idx + 1}</td>
                    ${schema.columns.map(col => {
                      const val = row[col.key] ?? '—';
                      if (col.pw && val && val !== '—') {
                        return `<td><span class="soc-cell-pw">${escHtml(val)}</span></td>`;
                      }
                      if (col.url && val && val !== '—') {
                        return `<td class="soc-cell-mono"><a href="${escHtml(val)}" target="_blank" rel="noopener" style="color:#38bdf8;text-decoration:none;max-width:240px;display:inline-block;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;" title="${escHtml(val)}">↗ ${escHtml(String(val).replace(/^https?:\/\//, ''))}</a></td>`;
                      }
                      return `<td class="${col.mono ? 'soc-cell-mono' : ''}">${escHtml(val || '—')}</td>`;
                    }).join('')}
                    <td style="white-space:nowrap;">
                      <div style="display:inline-flex;gap:5px;">
                        ${copyPrimary && copyPrimary !== '—' ? `<button type="button" class="osint-btn amber" style="padding:3px 8px;font-size:11px;" data-copy="${escHtml(copyPrimary)}" data-label="נתון">📋 העתק</button>` : ''}
                        ${row.username && row.username !== '—' && row.password ? `<button type="button" class="osint-btn" style="padding:3px 8px;font-size:11px;" data-copy="${escHtml(row.username)}" data-label="משתמש">👤 משתמש</button>` : ''}
                        ${openLink ? `<a href="${escHtml(openLink)}" target="_blank" rel="noopener" class="osint-btn green" style="padding:3px 8px;font-size:11px;">↗ פתח</a>` : ''}
                        ${row.actionKind === 'phone' ? `<a href="https://wa.me/972${escHtml(row.value.replace(/^0/, ''))}" target="_blank" rel="noopener" class="osint-btn green" style="padding:3px 8px;font-size:11px;">💬 ווצאפ</a>` : ''}
                        ${row.rawTz ? `<button type="button" class="osint-btn green" style="padding:3px 8px;font-size:11px;" data-cross="${escHtml(row.rawTz)}">👨‍👩‍👧‍👦 מרשם</button>` : ''}
                        ${pivotVal && pivotVal !== '—' ? `<button type="button" class="osint-btn crimson" style="padding:3px 8px;font-size:11px;" data-pivot="${escHtml(pivotVal)}">REDSINT SEARCH</button>` : ''}
                      </div>
                    </td>
                  </tr>
                `;
              }).join('')}
            </tbody>
          </table>
        </div>
      `;

      const searchInp = container.querySelector('.soc-wb-search');
      if (searchInp) {
        searchInp.addEventListener('input', e => {
          tableFilterText = e.target.value;
          const pos = e.target.selectionStart;
          buildTableMarkup(container, isModal);
          const nextInp = container.querySelector('.soc-wb-search');
          if (nextInp) {
            nextInp.focus();
            try { nextInp.setSelectionRange(pos, pos); } catch (_) {}
          }
          if (isModal) buildTableMarkup(workbench, false);
        });
      }

      container._currentExport = () => exportCurrentTableCsv(schema, rows);
    }

    let activeModalEl = null;
    function openFullTableModal() {
      if (activeModalEl) activeModalEl.remove();
      const backdrop = document.createElement('div');
      backdrop.className = 'soc-table-modal-backdrop';
      const modalCard = document.createElement('div');
      modalCard.className = 'soc-table-modal-card soc-table-workbench';
      backdrop.appendChild(modalCard);
      document.body.appendChild(backdrop);
      activeModalEl = backdrop;
      buildTableMarkup(modalCard, true);

      backdrop.addEventListener('click', e => {
        if (e.target === backdrop || e.target.closest('[data-close-modal]')) {
          backdrop.remove();
          activeModalEl = null;
          return;
        }
        handleWorkbenchClick(e, modalCard, true);
      });
    }

    function handleWorkbenchClick(e, container, isModal) {
      const ttab = e.target.closest('[data-ttab]');
      if (ttab) {
        activeTableKey = ttab.dataset.ttab;
        tableFilterText = '';
        sortColKey = '';
        buildTableMarkup(container, isModal);
        if (isModal) buildTableMarkup(workbench, false);
        return;
      }
      const sortTh = e.target.closest('[data-sort]');
      if (sortTh) {
        const k = sortTh.dataset.sort;
        if (sortColKey === k) sortAsc = !sortAsc;
        else { sortColKey = k; sortAsc = true; }
        buildTableMarkup(container, isModal);
        return;
      }
      if (e.target.closest('[data-clear-tf]')) {
        tableFilterText = '';
        buildTableMarkup(container, isModal);
        if (isModal) buildTableMarkup(workbench, false);
        return;
      }
      if (e.target.closest('[data-export-csv]')) {
        if (container._currentExport) container._currentExport();
        return;
      }
      if (e.target.closest('[data-open-modal]')) {
        openFullTableModal();
        return;
      }
      const copyEl = e.target.closest('[data-copy]');
      if (copyEl && isModal) {
        copyToClipboard(copyEl.dataset.copy, copyEl.dataset.label || 'נתון');
        return;
      }
      const pivEl = e.target.closest('[data-pivot]');
      if (pivEl && isModal) {
        if (activeModalEl) { activeModalEl.remove(); activeModalEl = null; }
        pivotSearch(pivEl.dataset.pivot);
        return;
      }
      const crossEl = e.target.closest('[data-cross]');
      if (crossEl && isModal) {
        if (activeModalEl) { activeModalEl.remove(); activeModalEl = null; }
        openCrossReference(crossEl.dataset.cross, centerName);
      }
    }

    workbench.addEventListener('click', e => handleWorkbenchClick(e, workbench, false));

    // -----------------------------------------------------------------------
    // 5. LAYOUT ALGORITHMS (HIERARCHY TREE, FORCE PHYSICS, ORBITAL RADAR)
    // -----------------------------------------------------------------------
    function getVisibleNodesAndEdges() {
      const visNodes = nodes.filter(n => n.id === 'root' || activeFilter === 'all' || n.group === activeFilter);
      const visSet = new Set(visNodes.map(n => n.id));
      const visEdges = edges.filter(ed => {
        if (!showCrossLinks && ed.isCross) return false;
        return visSet.has(ed.from) && visSet.has(ed.to);
      });
      // Ensure every visible non-root node has at least one visible edge to root if its hub was filtered out
      visNodes.forEach(n => {
        if (n.id === 'root') return;
        const hasIncoming = visEdges.some(e => !e.isCross && (e.to === n.id || e.from === n.id));
        if (!hasIncoming) {
          visEdges.push({ from: 'root', to: n.id, color: n.color, label: '', isCross: false });
        }
      });
      return { visNodes, visEdges };
    }

    function computePositions(visNodes, visEdges) {
      if (animFrameId) {
        cancelAnimationFrame(animFrameId);
        animFrameId = null;
      }

      const cx = 1100;
      const cy = 700;
      const rootNode = visNodes.find(n => n.id === 'root');
      if (rootNode) {
        rootNode.x = layoutMode === 'hierarchy' ? 185 : cx;
        rootNode.y = cy;
      }

      const tier1 = visNodes.filter(n => n.tier === 1);
      const tier2 = visNodes.filter(n => n.tier === 2);
      const tier3 = visNodes.filter(n => n.tier === 3);

      if (layoutMode === 'hierarchy') {
        // Clean 2200x1400 4-Lane Tactical Tree (Zero Overlap!)
        if (tier1.length > 10) {
          const t1A = tier1.filter((_, idx) => idx % 2 === 0);
          const t1B = tier1.filter((_, idx) => idx % 2 === 1);
          t1A.forEach((n, i) => {
            const spanY = Math.min(1240, Math.max(460, t1A.length * 95));
            n.x = 500;
            n.y = cy - spanY / 2 + (t1A.length <= 1 ? spanY / 2 : (i * spanY) / (t1A.length - 1));
          });
          t1B.forEach((n, i) => {
            const spanY = Math.min(1240, Math.max(460, t1B.length * 95));
            n.x = 770;
            n.y = cy - spanY / 2 + (t1B.length <= 1 ? spanY / 2 : (i * spanY) / (t1B.length - 1));
          });
        } else {
          const t1Count = tier1.length;
          tier1.forEach((n, i) => {
            const spanY = Math.min(1180, Math.max(440, t1Count * 105));
            n.x = 580 + (i % 2) * 85;
            n.y = cy - spanY / 2 + (t1Count <= 1 ? spanY / 2 : (i * spanY) / (t1Count - 1));
          });
        }

        const t2Cols = tier2.length > 22 ? 3 : 2;
        const t2StartX = tier3.length ? 1140 : 1220;
        const t2StepX = t2Cols === 3 ? 290 : 350;
        for (let c = 0; c < t2Cols; c++) {
          const colNodes = tier2.filter((_, idx) => idx % t2Cols === c);
          colNodes.forEach((n, i) => {
            const spanY = Math.min(1280, Math.max(460, colNodes.length * 86));
            n.x = t2StartX + c * t2StepX;
            n.y = cy - spanY / 2 + (colNodes.length <= 1 ? spanY / 2 : (i * spanY) / (colNodes.length - 1));
          });
        }

        tier3.forEach((n, i) => {
          const spanY = Math.min(1080, Math.max(320, tier3.length * 130));
          n.x = 2020;
          n.y = cy - spanY / 2 + (tier3.length <= 1 ? spanY / 2 : (i * spanY) / (tier3.length - 1));
        });
      } else if (layoutMode === 'orbital') {
        const r1 = tier2.length ? 300 : 380;
        const r2 = 540;
        const r3 = 660;
        tier1.forEach((n, i) => {
          const a = (2 * Math.PI * i) / Math.max(1, tier1.length) - Math.PI / 2;
          n.x = cx + Math.cos(a) * (r1 * 1.35);
          n.y = cy + Math.sin(a) * r1;
        });
        tier2.forEach((n, i) => {
          const a = (2 * Math.PI * i) / Math.max(1, tier2.length) - Math.PI / 2 + 0.14;
          n.x = cx + Math.cos(a) * (r2 * 1.48);
          n.y = cy + Math.sin(a) * r2;
        });
        tier3.forEach((n, i) => {
          const a = (2 * Math.PI * i) / Math.max(1, tier3.length) - Math.PI / 2 + 0.35;
          n.x = cx + Math.cos(a) * (r3 * 1.5);
          n.y = cy + Math.sin(a) * r3;
        });
      } else if (layoutMode === 'cluster') {
        const sectors = {
          signals: { bx: 500, by: 300, list: [] },
          comms: { bx: 1700, by: 300, list: [] },
          system: { bx: 500, by: 1080, list: [] },
          apps: { bx: 1620, by: 1020, list: [] },
        };
        visNodes.forEach(n => {
          if (n.id === 'root') return;
          (sectors[n.group] || sectors.apps).list.push(n);
        });
        Object.values(sectors).forEach(sec => {
          const cols = sec.list.length > 14 ? 4 : (sec.list.length > 6 ? 3 : 2);
          sec.list.forEach((n, idx) => {
            const col = idx % cols;
            const row = Math.floor(idx / cols);
            n.x = sec.bx + (col - (cols - 1) / 2) * 230;
            n.y = sec.by + (row - Math.floor(sec.list.length / cols) / 2) * 90;
          });
        });
      } else {
        visNodes.forEach((n, i) => {
          if (n.id === 'root') return;
          const a = (2 * Math.PI * i) / Math.max(1, visNodes.length - 1);
          const rad = n.tier === 1 ? 280 : (n.tier === 3 ? 620 : 480);
          n.x = cx + Math.cos(a) * rad * 1.3 + (Math.random() - 0.5) * 35;
          n.y = cy + Math.sin(a) * rad + (Math.random() - 0.5) * 35;
          n.vx = 0;
          n.vy = 0;
        });

        let ticks = 0;
        function stepPhysics() {
          ticks++;
          // Repulsion between all nodes
          for (let i = 0; i < visNodes.length; i++) {
            for (let j = i + 1; j < visNodes.length; j++) {
              const a = visNodes[i];
              const b = visNodes[j];
              let dx = b.x - a.x;
              let dy = b.y - a.y;
              let distSq = dx * dx + dy * dy;
              if (distSq < 100) distSq = 100;
              const dist = Math.sqrt(distSq);
              const rep = 24000 / distSq;
              const fx = (dx / dist) * rep;
              const fy = (dy / dist) * rep;
              if (a.id !== 'root' && !a._dragging) { a.vx -= fx; a.vy -= fy; }
              if (b.id !== 'root' && !b._dragging) { b.vx += fx; b.vy += fy; }
            }
          }
          // Spring attraction along edges
          visEdges.forEach(ed => {
            const a = nodeMap.get(ed.from);
            const b = nodeMap.get(ed.to);
            if (!a || !b) return;
            const dx = b.x - a.x;
            const dy = b.y - a.y;
            const dist = Math.max(1, Math.sqrt(dx * dx + dy * dy));
            const targetLen = ed.isCross ? 260 : (a.id === 'root' ? 250 : 210);
            const k = ed.isCross ? 0.008 : 0.028;
            const force = (dist - targetLen) * k;
            const fx = (dx / dist) * force;
            const fy = (dy / dist) * force;
            if (a.id !== 'root' && !a._dragging) { a.vx += fx; a.vy += fy; }
            if (b.id !== 'root' && !b._dragging) { b.vx -= fx; b.vy -= fy; }
          });
          // Gentle centering + damping
          visNodes.forEach(n => {
            if (n.id === 'root' || n._dragging) return;
            n.vx = (n.vx + (cx - n.x) * 0.0025) * 0.78;
            n.vy = (n.vy + (cy - n.y) * 0.0032) * 0.78;
            n.x = Math.max(110, Math.min(1490, n.x + n.vx));
            n.y = Math.max(70, Math.min(1030, n.y + n.vy));
          });

          syncDomPositions();
          if (ticks < 130) {
            animFrameId = requestAnimationFrame(stepPhysics);
          }
        }
        animFrameId = requestAnimationFrame(stepPhysics);
      }
    }

    const domNodeEls = new Map();
    let currentVisEdges = [];

    function makeEdgePath(a, b, isCross) {
      if (layoutMode === 'hierarchy' && !isCross) {
        const midX = (a.x + b.x) / 2;
        return `M ${a.x.toFixed(1)} ${a.y.toFixed(1)} C ${midX.toFixed(1)} ${a.y.toFixed(1)}, ${midX.toFixed(1)} ${b.y.toFixed(1)}, ${b.x.toFixed(1)} ${b.y.toFixed(1)}`;
      }
      const mx = (a.x + b.x) / 2 + (b.y - a.y) * (isCross ? 0.16 : 0.08);
      const my = (a.y + b.y) / 2 - (b.x - a.x) * (isCross ? 0.16 : 0.08);
      return `M ${a.x.toFixed(1)} ${a.y.toFixed(1)} Q ${mx.toFixed(1)} ${my.toFixed(1)} ${b.x.toFixed(1)} ${b.y.toFixed(1)}`;
    }

    function syncDomPositions() {
      domNodeEls.forEach((elNode, id) => {
        const n = nodeMap.get(id);
        if (n) {
          elNode.style.left = `${n.x}px`;
          elNode.style.top = `${n.y}px`;
        }
      });
      svgEl.querySelectorAll('path[data-edge-idx]').forEach(p => {
        const ed = currentVisEdges[Number(p.dataset.edgeIdx)];
        if (!ed) return;
        const a = nodeMap.get(ed.from);
        const b = nodeMap.get(ed.to);
        if (a && b) p.setAttribute('d', makeEdgePath(a, b, ed.isCross));
      });
      drawMinimap();
    }

    function drawMinimap() {
      const ctx = minimapCanvas.getContext('2d');
      if (!ctx) return;
      const mw = minimapCanvas.width;
      const mh = minimapCanvas.height;
      ctx.clearRect(0, 0, mw, mh);
      ctx.fillStyle = '#05050c';
      ctx.fillRect(0, 0, mw, mh);

      const sx = mw / 2200;
      const sy = mh / 1400;

      // Edges
      ctx.lineWidth = 0.8;
      currentVisEdges.forEach(ed => {
        const a = nodeMap.get(ed.from);
        const b = nodeMap.get(ed.to);
        if (!a || !b) return;
        ctx.strokeStyle = ed.isCross ? 'rgba(245,158,11,0.35)' : 'rgba(139,123,255,0.4)';
        ctx.beginPath();
        ctx.moveTo(a.x * sx, a.y * sy);
        ctx.lineTo(b.x * sx, b.y * sy);
        ctx.stroke();
      });

      // Nodes
      domNodeEls.forEach((_, id) => {
        const n = nodeMap.get(id);
        if (!n) return;
        ctx.fillStyle = id === selectedNodeId ? '#ffffff' : (n.color || '#8b7bff');
        ctx.beginPath();
        ctx.arc(n.x * sx, n.y * sy, id === 'root' ? 3.5 : 2.1, 0, Math.PI * 2);
        ctx.fill();
      });

      // Viewport indicator frame
      const vw = viewport.clientWidth || 800;
      const vh = viewport.clientHeight || 600;
      const visW = (vw / scale) * sx;
      const visH = (vh / scale) * sy;
      const vx = (1100 - panX / scale) * sx - visW / 2;
      const vy = (700 - panY / scale) * sy - visH / 2;
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 1.2;
      ctx.strokeRect(vx, vy, visW, visH);
    }

    function exportGraphPng() {
      if (!State.user || (!State.user.is_premium && !State.user.is_admin)) {
        toast('🔒 ייצוא גרף הקשרים ברזולוציה גבוהה זמין למנויי REDSINT PREMIUM בלבד');
        openCheckoutModal('ייצוא גרף הקשרים המלא לתמונת PNG ברזולוציה גבוהה זמין למנויי REDSINT PREMIUM בלבד.');
        return;
      }
      const c = document.createElement('canvas');
      c.width = 1920;
      c.height = 1200;
      const ctx = c.getContext('2d');
      ctx.fillStyle = '#030308';
      ctx.fillRect(0, 0, c.width, c.height);

      // Subtle tactical grid
      ctx.strokeStyle = 'rgba(139,123,255,0.06)';
      ctx.lineWidth = 1;
      for (let gx = 0; gx < c.width; gx += 60) {
        ctx.beginPath(); ctx.moveTo(gx, 0); ctx.lineTo(gx, c.height); ctx.stroke();
      }
      for (let gy = 0; gy < c.height; gy += 60) {
        ctx.beginPath(); ctx.moveTo(0, gy); ctx.lineTo(c.width, gy); ctx.stroke();
      }

      const ox = 160;
      const oy = 60;

      // Draw edges
      currentVisEdges.forEach(ed => {
        const a = nodeMap.get(ed.from);
        const b = nodeMap.get(ed.to);
        if (!a || !b) return;
        ctx.save();
        ctx.strokeStyle = ed.color || '#8b7bff';
        ctx.globalAlpha = ed.isCross ? 0.45 : 0.72;
        ctx.lineWidth = ed.isCross ? 1.8 : 2.5;
        if (ed.isCross) ctx.setLineDash([6, 8]);
        ctx.beginPath();
        ctx.moveTo(a.x + ox, a.y + oy);
        const mx = (a.x + b.x) / 2 + ox;
        const my = (a.y + b.y) / 2 + oy - 18;
        ctx.quadraticCurveTo(mx, my, b.x + ox, b.y + oy);
        ctx.stroke();
        ctx.restore();
      });

      // Draw nodes
      domNodeEls.forEach((_, id) => {
        const n = nodeMap.get(id);
        if (!n) return;
        const nx = n.x + ox;
        const ny = n.y + oy;
        const bw = n.tier === 0 ? 210 : 165;
        const bh = n.tier === 0 ? 58 : 46;
        ctx.fillStyle = '#0d0e1b';
        ctx.strokeStyle = n.color || '#8b7bff';
        ctx.lineWidth = n.tier === 0 ? 3 : 1.8;
        ctx.beginPath();
        if (typeof ctx.roundRect === 'function') {
          ctx.roundRect(nx - bw / 2, ny - bh / 2, bw, bh, 10);
        } else {
          ctx.rect(nx - bw / 2, ny - bh / 2, bw, bh);
        }
        ctx.fill();
        ctx.stroke();

        ctx.fillStyle = '#ffffff';
        ctx.font = 'bold 13px sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText(String(n.title).slice(0, 22), nx, ny - 2);
        ctx.fillStyle = '#94a3b8';
        ctx.font = '11px monospace';
        ctx.fillText(String(n.subtitle).slice(0, 24), nx, ny + 14);
      });

      // Header stamp
      ctx.fillStyle = '#f43f5e';
      ctx.font = 'bold 20px monospace';
      ctx.textAlign = 'left';
      ctx.fillText(`REDSINT SEARCH // LINK-ANALYSIS EXPORT // TARGET: ${centerName}`, 36, 44);

      const url = c.toDataURL('image/png');
      const a = document.createElement('a');
      a.href = url;
      a.download = `REDSINT_Graph_${res.id || 'target'}.png`;
      document.body.appendChild(a);
      a.click();
      setTimeout(() => document.body.removeChild(a), 200);
      toast('📸 תמונת הגרף נשמרה באיכות גבוהה (PNG)!');
    }

    function renderSidebarInspector() {
      const node = nodeMap.get(selectedNodeId) || nodeMap.get('root');
      if (!node) return;

      const neighbors = [];
      currentVisEdges.forEach(ed => {
        if (ed.from === node.id && nodeMap.has(ed.to)) {
          neighbors.push({ node: nodeMap.get(ed.to), rel: ed.label || (ed.isCross ? 'Shared Credential' : 'Connected') });
        } else if (ed.to === node.id && nodeMap.has(ed.from)) {
          neighbors.push({ node: nodeMap.get(ed.from), rel: ed.label || (ed.isCross ? 'Shared Credential' : 'Parent Hub') });
        }
      });

      const pivotCandidate = node.filterTerm || (node.id === 'root' ? (res.id || res.query || '') : '');
      const nodeRisk = node.group === 'apps' || node.id.startsWith('pc_') || node.id === 'vault_cookies'
        ? { lbl: 'CRITICAL', col: '#f43f5e' }
        : { lbl: 'VERIFIED', col: '#38bdf8' };

      let extraFacts = '';
      if (node.raw && node.raw.accounts) {
        const acs = node.raw.accounts;
        extraFacts = acs.slice(0, 4).map(ac => `
          <div style="padding:8px 10px;background:rgba(255,255,255,.03);border:1px solid rgba(255,255,255,.07);border-radius:8px;display:flex;flex-direction:column;gap:4px;">
            <div class="mono" style="font-size:11.5px;color:#fff;word-break:break-all;" dir="ltr">${escHtml(ac.username || ac.display_name || ac.account_id || 'Account')}</div>
            ${ac.password ? `<div style="display:flex;align-items:center;justify-content:space-between;gap:6px;"><span class="soc-cell-pw" style="font-size:11px;">${escHtml(ac.password)}</span><button type="button" class="osint-btn amber" style="padding:2px 7px;font-size:10.5px;" data-copy="${escHtml(ac.password)}" data-label="סיסמה">העתק</button></div>` : ''}
            ${ac.profile_url || ac.url ? `<a href="${escHtml(ac.profile_url || ac.url)}" target="_blank" rel="noopener" class="mono" style="font-size:10.5px;color:#38bdf8;text-decoration:none;" dir="ltr">↗ פתח קישור ישיר</a>` : ''}
          </div>
        `).join('');
      }

      inspectorSidebar.innerHTML = `
        <div style="display:flex;align-items:center;justify-content:space-between;border-bottom:1px solid rgba(255,255,255,.08);padding-bottom:10px;">
          <span class="mono" style="font-size:10.5px;font-weight:800;color:#94a3b8;letter-spacing:.7px;">ENTITY INSPECTOR</span>
          <span class="mono" style="font-size:10px;font-weight:800;padding:2px 7px;border-radius:4px;background:${nodeRisk.col}22;border:1px solid ${nodeRisk.col};color:${nodeRisk.col};">${nodeRisk.lbl}</span>
        </div>

        <div style="display:flex;align-items:center;gap:11px;">
          <div style="width:46px;height:46px;border-radius:12px;border:1.5px solid ${node.color};background:#0e0f1c;display:flex;align-items:center;justify-content:center;font-size:22px;overflow:hidden;flex-shrink:0;">
            ${node.avatar ? `<img src="${escHtml(node.avatar)}" style="width:100%;height:100%;object-fit:cover;" onerror="this.outerHTML='${node.icon}'">` : node.icon}
          </div>
          <div style="min-width:0;flex:1;">
            <div class="mono" style="font-size:10px;color:${node.color};font-weight:800;">${escHtml(node.typeLabel)}</div>
            <div style="font-size:15px;font-weight:900;color:#fff;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;">${escHtml(node.title)}</div>
            <div class="mono" style="font-size:11.5px;color:#94a3b8;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;" dir="ltr">${escHtml(node.subtitle)}</div>
          </div>
        </div>

        <div style="display:flex;flex-direction:column;gap:6px;">
          <div class="ins-kv-row"><span style="color:#94a3b8;">חיבורים ישירים בגרף</span><b class="mono" style="color:#fff;">${neighbors.length}</b></div>
          <div class="ins-kv-row"><span style="color:#94a3b8;">רשומות משויכות</span><b class="mono" style="color:#38bdf8;">${node.badge || 1}</b></div>
        </div>

        <div style="display:flex;gap:6px;flex-wrap:wrap;">
          <button type="button" class="osint-btn green" style="flex:1;justify-content:center;" data-ins-open-table="1">📊 פתח טבלה מלאה</button>
          ${pivotCandidate ? `<button type="button" class="osint-btn crimson" style="flex:1;justify-content:center;" data-pivot="${escHtml(pivotCandidate)}">REDSINT SEARCH</button>` : ''}
        </div>

        ${extraFacts ? `
          <div style="display:flex;flex-direction:column;gap:6px;">
            <div class="mono" style="font-size:10px;color:#94a3b8;font-weight:800;">EXTRACTED RECORDS</div>
            ${extraFacts}
          </div>
        ` : ''}

        <div style="display:flex;flex-direction:column;gap:5px;">
          <div class="mono" style="font-size:10px;color:#94a3b8;font-weight:800;">CONNECTED ENTITIES (${neighbors.length})</div>
          ${neighbors.slice(0, 10).map(nb => `
            <button type="button" class="ins-neighbor-chip" data-jump-node="${escHtml(nb.node.id)}">
              <span style="display:inline-flex;align-items:center;gap:6px;min-width:0;overflow:hidden;">
                <span>${nb.node.icon}</span>
                <b style="white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">${escHtml(nb.node.title)}</b>
              </span>
              <span class="mono" style="font-size:10px;color:#94a3b8;flex-shrink:0;">${escHtml(nb.rel)}</span>
            </button>
          `).join('')}
        </div>
      `;
    }

    inspectorSidebar.addEventListener('click', e => {
      const jump = e.target.closest('[data-jump-node]');
      if (jump) {
        const targetN = nodeMap.get(jump.dataset.jumpNode);
        if (targetN) selectNodeAndOpenTable(targetN, false);
        return;
      }
      if (e.target.closest('[data-ins-open-table]')) {
        openFullTableModal();
      }
    });

    function updateSelectionVisuals() {
      const connectedIds = new Set([selectedNodeId]);
      currentVisEdges.forEach((ed, idx) => {
        const isConn = selectedNodeId === 'root' || ed.from === selectedNodeId || ed.to === selectedNodeId;
        if (ed.from === selectedNodeId) connectedIds.add(ed.to);
        if (ed.to === selectedNodeId) connectedIds.add(ed.from);

        svgEl.querySelectorAll(`path[data-edge-idx="${idx}"]`).forEach(p => {
          const activeConn = selectedNodeId !== 'root' && isConn;
          p.classList.toggle('active', activeConn);
          p.classList.toggle('edge-flow-active', activeConn);
          p.classList.toggle('dimmed', selectedNodeId !== 'root' && !isConn);
        });
      });

      const sq = graphSearchQuery.trim().toLowerCase();
      domNodeEls.forEach((elNode, id) => {
        const n = nodeMap.get(id);
        elNode.classList.toggle('selected', id === selectedNodeId);
        elNode.classList.toggle('is-neighbor', selectedNodeId !== 'root' && id !== selectedNodeId && connectedIds.has(id));
        elNode.classList.toggle('dimmed', selectedNodeId !== 'root' && !connectedIds.has(id));
        elNode.classList.toggle('search-hit', Boolean(sq && n && n.searchBlob.includes(sq)));
      });
      renderSidebarInspector();
      drawMinimap();
    }

    function selectNodeAndOpenTable(node, openModal = false) {
      selectedNodeId = node.id;
      if (node.tableKey && TABLE_SCHEMAS[node.tableKey]) {
        activeTableKey = node.tableKey;
      }
      tableFilterText = node.filterTerm || '';
      updateSelectionVisuals();
      buildTableMarkup(workbench, false);
      if (openModal) {
        openFullTableModal();
      }
    }

    function rebuildGraphStage() {
      svgEl.innerHTML = '';
      stage.querySelectorAll('.graph-node-entity').forEach(el => el.remove());
      domNodeEls.clear();

      const { visNodes, visEdges } = getVisibleNodesAndEdges();
      currentVisEdges = visEdges;

      computePositions(visNodes, visEdges);

      if (layoutMode === 'orbital') {
        [300, 540, 660].forEach(rad => {
          const c = document.createElementNS(svgNS, 'circle');
          c.setAttribute('class', 'graph-orbit-ring');
          c.setAttribute('cx', '1100');
          c.setAttribute('cy', '700');
          c.setAttribute('r', String(rad));
          svgEl.appendChild(c);
        });
      }

      // Draw Crisp Fast 60fps Monochrome + Accent Edges
      visEdges.forEach((ed, idx) => {
        const a = nodeMap.get(ed.from);
        const b = nodeMap.get(ed.to);
        if (!a || !b) return;
        const dStr = makeEdgePath(a, b, ed.isCross);

        const baseP = document.createElementNS(svgNS, 'path');
        baseP.setAttribute('d', dStr);
        baseP.setAttribute('stroke', ed.isCross ? ed.color : 'rgba(255,255,255,0.45)');
        baseP.setAttribute('class', ed.isCross ? 'graph-edge-cross' : 'graph-edge-base');
        baseP.dataset.edgeIdx = String(idx);
        svgEl.appendChild(baseP);

        if (!ed.isCross && idx < 24) {
          const flowP = document.createElementNS(svgNS, 'path');
          flowP.setAttribute('d', dStr);
          flowP.setAttribute('stroke', '#ffffff');
          flowP.setAttribute('class', 'graph-edge-flow');
          flowP.dataset.edgeIdx = String(idx);
          svgEl.appendChild(flowP);
        }
      });

      // Draw Draggable Entity Nodes
      visNodes.forEach(node => {
        const elNode = document.createElement('div');
        const tierCls = node.tier === 0 ? ' tier-root' : node.tier === 1 ? ' tier-hub' : '';
        elNode.className = `graph-node-entity${tierCls}`;
        elNode.style.left = `${node.x}px`;
        elNode.style.top = `${node.y}px`;
        elNode.style.setProperty('--node-color', node.color);

        elNode.innerHTML = `
          ${node.badge ? `<span class="graph-node-badge">${node.badge}</span>` : ''}
          <div class="graph-node-icon">
            ${node.avatar ? `<img src="${escHtml(node.avatar)}" alt="" onerror="this.outerHTML='${node.icon}'">` : node.icon}
          </div>
          <div class="graph-node-info">
            <span class="graph-node-type">${escHtml(node.typeLabel)}</span>
            <span class="graph-node-title">${escHtml(node.title)}</span>
            <span class="graph-node-sub">${escHtml(node.subtitle)}</span>
          </div>
        `;

        // Individual Node Dragging + Click to Filter Full Table + Double-Click for Fullscreen Table!
        let nodeMoved = false;
        let nStartX = 0;
        let nStartY = 0;
        elNode.addEventListener('pointerdown', e => {
          e.stopPropagation();
          nodeMoved = false;
          node._dragging = true;
          nStartX = e.clientX;
          nStartY = e.clientY;
          const origX = node.x;
          const origY = node.y;
          try { elNode.setPointerCapture(e.pointerId); } catch (_) {}

          const onMove = mv => {
            const dx = (mv.clientX - nStartX) / scale;
            const dy = (mv.clientY - nStartY) / scale;
            if (Math.abs(dx) > 3 || Math.abs(dy) > 3) nodeMoved = true;
            if (nodeMoved) {
              node.x = origX + dx;
              node.y = origY + dy;
              syncDomPositions();
            }
          };
          const onUp = () => {
            node._dragging = false;
            elNode.removeEventListener('pointermove', onMove);
            elNode.removeEventListener('pointerup', onUp);
            if (!nodeMoved) {
              selectNodeAndOpenTable(node, false);
            }
          };
          elNode.addEventListener('pointermove', onMove);
          elNode.addEventListener('pointerup', onUp);
        });

        elNode.addEventListener('dblclick', e => {
          e.stopPropagation();
          selectNodeAndOpenTable(node, true);
        });

        stage.appendChild(elNode);
        domNodeEls.set(node.id, elNode);
      });

      updateSelectionVisuals();
    }

    // Pan & Zoom State
    let panX = 0;
    let panY = 0;
    let scale = 0.72;

    function applyTransform() {
      stage.style.transform = `translate(${panX}px, ${panY}px) scale(${scale})`;
      drawMinimap();
    }

    function autoFitScale() {
      const vw = viewport.clientWidth || Math.min(window.innerWidth - 32, 1480);
      scale = vw < 520 ? 0.34 : vw < 900 ? 0.55 : 0.72;
      panX = 0;
      panY = 0;
      applyTransform();
    }

    let bgDragging = false;
    let bgStartX = 0;
    let bgStartY = 0;
    viewport.addEventListener('pointerdown', e => {
      if (e.target.closest('.graph-node-entity')) return;
      bgDragging = true;
      bgStartX = e.clientX - panX;
      bgStartY = e.clientY - panY;
      try { viewport.setPointerCapture(e.pointerId); } catch (_) {}
    });
    viewport.addEventListener('pointermove', e => {
      if (!bgDragging) return;
      panX = e.clientX - bgStartX;
      panY = e.clientY - bgStartY;
      applyTransform();
    });
    viewport.addEventListener('pointerup', e => {
      if (bgDragging && Math.abs(e.clientX - bgStartX - panX) < 3) {
        // Clicked empty background -> reset to Root Master View
      }
      bgDragging = false;
    });
    viewport.addEventListener('pointercancel', () => { bgDragging = false; });

    viewport.addEventListener('wheel', e => {
      e.preventDefault();
      const delta = e.deltaY < 0 ? 0.07 : -0.07;
      scale = Math.min(1.85, Math.max(0.26, scale + delta));
      applyTransform();
    }, { passive: false });

    toolbar.addEventListener('click', e => {
      const lbtn = e.target.closest('[data-glayout]');
      if (lbtn) {
        layoutMode = lbtn.dataset.glayout;
        toolbar.querySelectorAll('[data-glayout]').forEach(b => b.classList.toggle('active', b === lbtn));
        rebuildGraphStage();
        autoFitScale();
        return;
      }
      const crossBtn = e.target.closest('[data-gcross]');
      if (crossBtn) {
        showCrossLinks = !showCrossLinks;
        crossBtn.classList.toggle('active', showCrossLinks);
        rebuildGraphStage();
        return;
      }
      const flowBtn = e.target.closest('[data-gflow]');
      if (flowBtn) {
        const on = flowBtn.classList.toggle('active');
        viewport.classList.toggle('graph-flow-off', !on);
        return;
      }
      const gridBtn = e.target.closest('[data-ggrid]');
      if (gridBtn) {
        const on = gridBtn.classList.toggle('active');
        viewport.classList.toggle('grid-dense', on);
        return;
      }
      const chip = e.target.closest('[data-gf]');
      if (chip) {
        activeFilter = chip.dataset.gf;
        toolbar.querySelectorAll('.graph-filter-chip').forEach(c => c.classList.toggle('active', c === chip));
        selectedNodeId = 'root';
        rebuildGraphStage();
        return;
      }
      const gz = e.target.closest('[data-gz]');
      if (gz) {
        const act = gz.dataset.gz;
        if (act === 'in') scale = Math.min(1.85, scale + 0.14);
        else if (act === 'out') scale = Math.max(0.26, scale - 0.14);
        else autoFitScale();
        applyTransform();
        return;
      }
      if (e.target.closest('[data-gfs]')) {
        wrap.classList.toggle('is-fullscreen');
        setTimeout(autoFitScale, 60);
        return;
      }
      if (e.target.closest('[data-dl-zip]')) {
        downloadDossierZip(res);
        return;
      }
      if (e.target.closest('[data-dl-full]')) {
        downloadOsintReport(res, 'html');
        return;
      }
      if (e.target.closest('[data-export-png]')) {
        exportGraphPng();
        return;
      }
      if (e.target.closest('[data-open-modal]')) {
        openFullTableModal();
      }
    });

    const miniSearch = toolbar.querySelector('.graph-search-mini');
    if (miniSearch) {
      miniSearch.addEventListener('input', e => {
        graphSearchQuery = e.target.value;
        updateSelectionVisuals();
      });
    }

    wrap.appendChild(toolbar);
    wrap.appendChild(splitWrap);
    wrap.appendChild(workbench);

    rebuildGraphStage();
    buildTableMarkup(workbench, false);
    requestAnimationFrame(autoFitScale);
    return wrap;
  }

  // =========================================================================
  // 3b. FULL DISCORD & CYBER OSINT DOSSIER (ALL API EXTRACTIONS + GRAPH)
  // =========================================================================
  function createDiscordDossierCard(res) {
    const root = document.createElement('div');
    root.className = 'osint-dossier-wrap';

    const u = res.user || {};
    const signals = res.signals || [];
    const applications = res.applications || [];
    const victims = res.victims || [];
    const victimFiles = res.victim_files || [];
    const cookieDomains = res.cookies_domains || [];
    const passwords = res.linked_passwords || [];
    const phones = res.linked_phones || [];
    const emails = res.linked_emails || [];
    const breaches = res.breaches || [];
    const identities = res.linked_identities || [];
    const servers = res.linked_servers || [];
    const rawRecords = res.raw_records || [];

    const totalAccounts = applications.reduce((sum, a) => sum + (a.accounts?.length || 0), 0);
    const totalSignals = signals.reduce((sum, s) => sum + (s.signals_count || s.accounts?.length || 0), 0);

    // 1. HERO PROFILE + REPORT EXPORT BAR
    const bannerBg = u.banner_url
      ? `background:url('${escHtml(u.banner_url)}') center/cover;`
      : `background:radial-gradient(rgba(255,255,255,0.16) 1px, transparent 1px), #050507;background-size:20px 20px, auto;`;

    const avatarHtml = u.avatar_url
      ? `<img src="${escHtml(u.avatar_url)}" style="width:100%;height:100%;object-fit:cover;" onerror="this.outerHTML='<span style=\\'font-size:34px;\\'>🎮</span>'">`
      : `<span style="font-size:34px;">🎮</span>`;

    let badgesHtml = '';
    if (u.bot) badgesHtml += `<span class="osint-pill" style="background:#5865f2;color:#fff;">BOT</span>`;
    if (u.primary_guild && u.primary_guild.tag) {
      badgesHtml += `<span class="osint-pill" style="background:rgba(139,123,255,.25);border-color:#8b7bff;color:#fff;">🛡️ [${escHtml(u.primary_guild.tag)}]</span>`;
    }
    (u.badges || []).forEach(b => {
      badgesHtml += `<span class="osint-pill">${escHtml(b)}</span>`;
    });

    const titleText = u.global_name || u.username || (res.id ? `Snowflake: ${res.id}` : res.query || 'משתמש דיסקורד');
    const tagText = u.username ? `@${u.username}` : (u.tag ? `@${u.tag}` : '');
    const statusText = u.username
      ? 'פרופיל דיסקורד חי ומאומת // REDSINT CORE'
      : 'פענוח Snowflake ומודיעין סייבר // REDSINT CORE';

    // Compute Executive Cyber Exposure Score (0–99)
    const rawThreatScore =
      (passwords.length * 8) +
      (victims.length * 24) +
      (applications.length * 2.5) +
      (totalSignals * 5) +
      (phones.length * 6) +
      (emails.length * 3) +
      (breaches.length * 4) +
      ((res.cookies_count || 0) > 0 ? 12 : 0);
    const threatScore = Math.min(99, Math.max(12, Math.round(rawThreatScore)));
    const threatLevel = threatScore >= 80 ? 'CRITICAL' : (threatScore >= 55 ? 'HIGH' : (threatScore >= 30 ? 'ELEVATED' : 'LOW'));
    const threatColor = threatScore >= 80 ? '#f43f5e' : (threatScore >= 55 ? '#f59e0b' : (threatScore >= 30 ? '#38bdf8' : '#10b981'));

    const heroCard = document.createElement('section');
    heroCard.className = 'osint-section-card rs-anim-in';
    heroCard.style.padding = '0';
    heroCard.style.borderColor = 'rgba(255, 255, 255, 0.25)';
    heroCard.innerHTML = `
      <div style="height:112px;${bannerBg}position:relative;border-bottom:1px solid rgba(255,255,255,.08);">
        <div style="position:absolute;inset:0;background:linear-gradient(180deg,rgba(0,0,0,.15) 0%,rgba(5,5,10,.82) 100%);pointer-events:none;"></div>
        <div style="position:absolute;top:12px;right:14px;display:flex;align-items:center;gap:6px;">
          <span class="mono" style="background:rgba(0,0,0,.72);border:1px solid ${threatColor};color:${threatColor};font-size:10.5px;font-weight:800;padding:4px 10px;border-radius:6px;letter-spacing:0.7px;">● EXPOSURE: ${threatLevel} (${threatScore}/100)</span>
        </div>
        <div style="position:absolute;top:12px;left:12px;z-index:6;display:flex;gap:6px;flex-wrap:wrap;">
          <button type="button" class="osint-btn crimson" data-dl="zip" style="border:none;">📦 הורד הכל (ZIP)</button>
          <button type="button" class="osint-btn green" data-dl="html" style="background:rgba(16,185,129,.88);color:#fff;border:none;">📥 דו"ח HTML</button>
          <button type="button" class="osint-btn" data-dl="txt" style="background:rgba(15,23,42,.88);">📄 TXT</button>
          <button type="button" class="osint-btn" data-dl="csv" style="background:rgba(15,23,42,.88);">📊 CSV</button>
          <button type="button" class="osint-btn" data-dl="json" style="background:rgba(15,23,42,.88);">💾 JSON</button>
        </div>
      </div>
      <div style="padding:0 18px 18px;position:relative;">
        <div style="display:flex;align-items:flex-end;gap:14px;position:relative;top:-34px;margin-bottom:-20px;flex-wrap:wrap;">
          <div style="width:82px;height:82px;border-radius:20px;border:2.5px solid #ffffff;overflow:hidden;background:#050507;display:flex;align-items:center;justify-content:center;box-shadow:0 10px 30px rgba(255,255,255,.18);flex-shrink:0;">
            ${avatarHtml}
          </div>
          <div style="flex:1;min-width:210px;padding-top:38px;">
            <div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap;">
              <h2 style="color:#fff;font-size:22px;margin:0;font-weight:900;letter-spacing:-0.2px;">${escHtml(titleText)}</h2>
              ${badgesHtml}
            </div>
            <div style="color:#fda4af;font-size:13px;margin-top:4px;display:flex;align-items:center;gap:8px;flex-wrap:wrap;">
              ${tagText ? `<b class="mono" dir="ltr">${escHtml(tagText)}</b>` : ''}
              <span class="mono" style="color:#94a3b8;font-size:11.5px;">• ${escHtml(statusText)}</span>
            </div>
          </div>
        </div>

        <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(150px,1fr));gap:8px;margin-top:18px;">
          ${res.id ? `
            <div style="background:rgba(255,255,255,.035);border:1px solid rgba(255,255,255,.08);padding:10px 12px;border-radius:10px;cursor:pointer;" data-copy="${escHtml(res.id)}" data-label="Snowflake ID">
              <div class="mono" style="font-size:10px;color:#fda4af;font-weight:800;letter-spacing:0.6px;">SNOWFLAKE ID</div>
              <div class="mono" style="font-size:12.5px;color:#fff;font-weight:800;margin-top:3px;" dir="ltr">${escHtml(res.id)} 📋</div>
            </div>
          ` : ''}
          ${res.created_local ? `
            <div style="background:rgba(255,255,255,.035);border:1px solid rgba(255,255,255,.08);padding:10px 12px;border-radius:10px;">
              <div class="mono" style="font-size:10px;color:#94a3b8;font-weight:800;letter-spacing:0.6px;">ACCOUNT CREATED</div>
              <div class="mono" style="font-size:12.5px;color:#fff;font-weight:800;margin-top:3px;" dir="ltr">${escHtml(res.created_local)}</div>
            </div>
          ` : ''}
          ${res.age ? `
            <div style="background:rgba(255,255,255,.035);border:1px solid rgba(255,255,255,.08);padding:10px 12px;border-radius:10px;">
              <div class="mono" style="font-size:10px;color:#94a3b8;font-weight:800;letter-spacing:0.6px;">DISCORD TENURE</div>
              <div style="font-size:12.5px;color:#4ade80;font-weight:800;margin-top:3px;">${escHtml(res.age)}</div>
            </div>
          ` : ''}
          <div style="background:rgba(225,29,72,.1);border:1px solid rgba(244,63,94,.32);padding:10px 12px;border-radius:10px;">
            <div class="mono" style="font-size:10px;color:#fda4af;font-weight:800;letter-spacing:0.6px;">⚡ REDSINT TELEMETRY</div>
            <div style="font-size:12.5px;color:#fff;font-weight:800;margin-top:3px;">${signals.length} פלטפורמות · ${applications.length} אתרים · ${passwords.length} סיסמאות</div>
          </div>
        </div>
      </div>
    `;

    // 1b. EXECUTIVE SOC KPI TELEMETRY STRIP
    const kpiStrip = document.createElement('section');
    kpiStrip.className = 'soc-kpi-strip';
    kpiStrip.innerHTML = `
      <div class="soc-kpi-tile" style="--kpi-accent:${threatColor};">
        <span class="soc-kpi-lbl">THREAT EXPOSURE</span>
        <span class="soc-kpi-val" style="color:${threatColor};">${threatScore}<small style="font-size:12px;color:#64748b;">/100</small></span>
        <span class="soc-kpi-sub">רמת חשיפה: <b style="color:${threatColor};">${threatLevel}</b></span>
      </div>
      <div class="soc-kpi-tile" style="--kpi-accent:#38bdf8;">
        <span class="soc-kpi-lbl">VERIFIED SIGNALS</span>
        <span class="soc-kpi-val">${totalSignals}</span>
        <span class="soc-kpi-sub">${signals.length} שירותים מאומתים</span>
      </div>
      <div class="soc-kpi-tile" style="--kpi-accent:#8b5cf6;">
        <span class="soc-kpi-lbl">EXPOSED PLATFORMS</span>
        <span class="soc-kpi-val">${applications.length}</span>
        <span class="soc-kpi-sub">${totalAccounts} חשבונות ואתרים</span>
      </div>
      <div class="soc-kpi-tile" style="--kpi-accent:#f59e0b;">
        <span class="soc-kpi-lbl">CLEARTEXT PASSWORDS</span>
        <span class="soc-kpi-val" style="color:${passwords.length ? '#fcd34d' : '#fff'};">${passwords.length}</span>
        <span class="soc-kpi-sub">${breaches.length} דליפות עולמיות</span>
      </div>
      <div class="soc-kpi-tile" style="--kpi-accent:#ef4444;">
        <span class="soc-kpi-lbl">INFECTED HOSTS</span>
        <span class="soc-kpi-val" style="color:${victims.length ? '#f87171' : '#fff'};">${victims.length}</span>
        <span class="soc-kpi-sub">${victimFiles.length} קבצי מערכת שנבזזו</span>
      </div>
      <div class="soc-kpi-tile" style="--kpi-accent:#10b981;">
        <span class="soc-kpi-lbl">SESSION & IDENTITY</span>
        <span class="soc-kpi-val">${res.cookies_count || cookieDomains.length || 0}</span>
        <span class="soc-kpi-sub">${phones.length} טלפונים · ${emails.length} מיילים</span>
      </div>
    `;

    // 2. SUB-NAVIGATION TABS
    const subnav = document.createElement('nav');
    subnav.className = 'osint-subnav';
    const tabDefs = [
      { id: 'all', label: '🔥 הכל (מלא)', count: null },
      { id: 'graph', label: '🕸️ גרף חיבורים', count: signals.length + applications.length },
      { id: 'signals', label: '📡 פלטפורמות (Signals)', count: totalSignals },
      { id: 'apps', label: '🔑 אפליקציות וסיסמאות', count: totalAccounts || passwords.length },
      { id: 'victims', label: '💻 מחשב קורבן וקבצים', count: victims.length + victimFiles.length },
      { id: 'comms', label: '📱 טלפונים, מיילים ודליפות', count: phones.length + emails.length + breaches.length + (res.cookies_count || 0 ? 1 : 0) },
    ];
    subnav.innerHTML = tabDefs.map((t, i) => `
      <button type="button" class="osint-tab-btn ${i === 0 ? 'active' : ''}" data-otab="${t.id}">
        <span>${t.label}</span>
        ${t.count != null ? `<span class="osint-tab-count">${t.count}</span>` : ''}
      </button>
    `).join('');

    // 3. INTERACTIVE PLATFORM GRAPH SECTION
    const graphEl = buildPlatformConnectionsGraph(res);
    graphEl.dataset.osec = 'graph';

    // 4. CONNECTED PLATFORM SIGNALS SECTION (Steam, Discord, Roblox, Instagram...)
    let signalsSection = null;
    if (signals.length > 0) {
      signalsSection = document.createElement('section');
      signalsSection.className = 'osint-section-card';
      signalsSection.dataset.osec = 'signals';
      signalsSection.innerHTML = `
        <div class="osint-sec-head">
          <div class="osint-sec-title">
            <span style="font-size:24px;">📡</span>
            <div>
              <h3>פלטפורמות וזהויות מאומתות (REDSINT Signals & Properties)</h3>
              <p>חשבונות מאומתים שחולצו מתוך טוקנים וקבצי המערכת של היעד (${signals.length} שירותים · ${totalSignals} חשבונות)</p>
            </div>
          </div>
          <span class="osint-pill mono" style="background:rgba(16,185,129,.15);border-color:#10b981;color:#6ee7b7;">● REDSINT SYNCED</span>
        </div>
        <div style="display:flex;flex-direction:column;gap:14px;">
          ${signals.map(sig => {
            const brand = getAppBrand(sig.service);
            return `
              <div style="background:rgba(255,255,255,.025);border:1px solid rgba(255,255,255,.08);border-radius:14px;padding:12px 14px;">
                <div style="display:flex;align-items:center;justify-content:space-between;flex-wrap:wrap;gap:8px;margin-bottom:10px;padding-bottom:8px;border-bottom:1px solid rgba(255,255,255,.06);">
                  <div style="display:flex;align-items:center;gap:8px;">
                    <span style="font-size:20px;">${brand.icon}</span>
                    <b style="color:#fff;font-size:15.5px;">${escHtml(brand.name)}</b>
                    <span class="osint-pill" style="border-color:${brand.color};">${sig.signals_count || (sig.accounts || []).length} חשבונות</span>
                  </div>
                  <div style="font-size:12px;color:#94a3b8;">📄 ${sig.records_count || 0} רשומות · 📁 ${sig.sources_count || 0} מקורות</div>
                </div>
                ${(sig.accounts || []).map(acc => {
                  const idVal = acc.account_id || acc.value || '';
                  const disp = acc.display_name || acc.username || idVal;
                  const riskHigh = acc.risk === 'High';
                  const srcPath = (acc.source_paths || []).join(' | ') || (acc.source_types || []).join(' | ') || 'Stealer Token';
                  return `
                    <div class="signal-row-card">
                      <div style="display:flex;align-items:center;gap:12px;min-width:220px;flex:1;">
                        ${acc.avatar_url
                          ? `<img src="${escHtml(acc.avatar_url)}" style="width:44px;height:44px;border-radius:12px;object-fit:cover;border:1px solid rgba(255,255,255,.18);" onerror="this.style.display='none'">`
                          : `<div style="width:44px;height:44px;border-radius:12px;background:rgba(139,123,255,.18);display:flex;align-items:center;justify-content:center;font-size:22px;">${brand.icon}</div>`
                        }
                        <div>
                          <div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap;">
                            <b style="color:#fff;font-size:14.5px;">${escHtml(disp)}</b>
                            ${idVal && idVal !== disp ? `<span class="mono" style="color:#94a3b8;font-size:12px;" dir="ltr">#${escHtml(idVal)}</span>` : ''}
                          </div>
                          <div style="display:flex;gap:6px;flex-wrap:wrap;margin-top:5px;">
                            ${acc.username ? `<span class="osint-pill">👤 @${escHtml(acc.username)}</span>` : ''}
                            ${acc.created_at ? `<span class="osint-pill">📅 ${escHtml(acc.created_at)}</span>` : ''}
                            <span class="osint-pill" style="border-color:${riskHigh ? '#ef4444' : '#f59e0b'};color:${riskHigh ? '#fca5a5' : '#fcd34d'};">🛡️ Risk: ${escHtml(acc.risk || 'Medium')}</span>
                            <span class="osint-pill" style="direction:ltr;">📁 ${escHtml(srcPath)}</span>
                          </div>
                        </div>
                      </div>
                      <div style="display:flex;gap:6px;flex-wrap:wrap;">
                        ${acc.profile_url ? `<a href="${escHtml(acc.profile_url)}" target="_blank" rel="noopener" class="osint-btn green">↗ פרופיל חי</a>` : ''}
                        ${idVal ? `<button type="button" class="osint-btn crimson mono" data-pivot="${escHtml(idVal)}">REDSINT SEARCH</button>` : ''}
                        ${idVal ? `<button type="button" class="osint-btn" data-copy="${escHtml(idVal)}" data-label="מזהה">📋 העתק</button>` : ''}
                      </div>
                    </div>
                  `;
                }).join('')}
              </div>
            `;
          }).join('')}
        </div>
      `;
    }

    // 5. APPLICATIONS, WEBSITES, CLEARTEXT PASSWORDS, COOKIES & CROSS-REUSE GROUPED BY PLATFORM
    let appsSection = null;
    if (applications.length > 0 || passwords.length > 0) {
      const pwReuseMap = new Map();
      applications.forEach(a => {
        const d = String(a.domain || '').toLowerCase();
        (a.accounts || []).forEach(ac => {
          const pw = String(ac.password || '').trim();
          if (pw) {
            if (!pwReuseMap.has(pw)) pwReuseMap.set(pw, new Set());
            pwReuseMap.get(pw).add(d);
          }
        });
      });

      appsSection = document.createElement('section');
      appsSection.className = 'osint-section-card';
      appsSection.dataset.osec = 'apps';
      appsSection.style.borderColor = 'rgba(245, 158, 11, 0.38)';

      appsSection.innerHTML = `
        <div class="osint-sec-head">
          <div class="osint-sec-title">
            <span style="font-size:24px;">🔑</span>
            <div>
              <h3>פלטפורמות מאורגנות: התחברויות, סיסמאות, עוגיות והצלבות (${applications.length} פלטפורמות · ${totalAccounts} כניסות)</h3>
              <p>כל פרטי ההתחברות, הסיסמאות הגלויות, עוגיות הסשן וההצלבות מקובצים יחד ליד הפלטפורמה אליה הם שייכים</p>
            </div>
          </div>
          <div style="display:flex;gap:6px;flex-wrap:wrap;">
            <span class="osint-pill" style="border-color:#f59e0b;color:#fde68a;">🔑 ${passwords.length} סיסמאות ייחודיות</span>
          </div>
        </div>

        ${passwords.length ? `
          <div style="margin-bottom:14px;padding:12px 14px;border-radius:12px;background:rgba(245,158,11,.08);border:1px solid rgba(245,158,11,.28);">
            <div style="font-size:12px;color:#fcd34d;font-weight:800;margin-bottom:8px;">⚡ גלריית סיסמאות גלויות מהירה (לחץ להעתקה):</div>
            <div style="display:flex;flex-wrap:wrap;gap:7px;">
              ${passwords.map(pw => `
                <button type="button" class="osint-btn amber" style="font-family:monospace;direction:ltr;" data-copy="${escHtml(pw)}" data-label="סיסמה">
                  🔑 ${escHtml(pw)} 📋
                </button>
              `).join('')}
            </div>
          </div>
        ` : ''}

        ${applications.length ? `
          <div style="margin-bottom:12px;">
            <input type="search" class="app-domain-filter" placeholder="🔍 סנן מהר לפי שם פלטפורמה (Sony, Netflix, Discord...), אימייל או סיסמה..." style="width:100%;background:rgba(0,0,0,.55);border:1px solid rgba(255,255,255,.14);color:#fff;border-radius:10px;padding:10px 14px;font-family:inherit;font-size:13.5px;outline:none;">
          </div>
          <div class="apps-cards-list" style="display:flex;flex-direction:column;gap:10px;">
            ${applications.map(app => {
              const dom = String(app.domain || '').toLowerCase();
              const brand = getAppBrand(dom);
              const accs = app.accounts || [];
              const matchCookie = cookieDomains.find(cd => {
                const c = String(cd.domain || '').toLowerCase().replace(/^\./, '');
                return c && (dom.includes(c) || c.includes(dom));
              });
              const matchSig = signals.find(sg => {
                const sv = String(sg.service || '').toLowerCase();
                return dom.includes(sv) || (sv === 'steam' && dom.includes('steampowered')) || (sv === 'google' && dom.includes('gmail'));
              });
              return `
                <div class="app-platform-block" data-search="${escHtml((dom + ' ' + brand.name + ' ' + accs.map(a => (a.username || '') + ' ' + (a.password || '')).join(' ')).toLowerCase())}" style="border:1px solid rgba(255,255,255,.1);border-radius:13px;overflow:hidden;background:rgba(0,0,0,.45);">
                  <div style="padding:10px 14px;background:linear-gradient(90deg, ${brand.color}28 0%, rgba(0,0,0,.2) 100%);border-bottom:1px solid rgba(255,255,255,.07);display:flex;align-items:center;justify-content:space-between;flex-wrap:wrap;gap:8px;">
                    <div style="display:flex;align-items:center;gap:9px;flex-wrap:wrap;">
                      <span style="font-size:20px;">${brand.icon}</span>
                      <b style="color:#fff;font-size:15px;">${escHtml(brand.name)}</b>
                      <span class="mono" style="color:#94a3b8;font-size:11.5px;background:rgba(255,255,255,.06);padding:2px 7px;border-radius:5px;" dir="ltr">${escHtml(app.domain)}</span>
                      ${matchSig ? `<span class="osint-pill" style="border-color:#10b981;color:#6ee7b7;">📡 Verified Signal (${(matchSig.accounts || []).length})</span>` : ''}
                      ${matchCookie ? `<span class="osint-pill" style="border-color:#f59e0b;color:#fde68a;">🍪 ${matchCookie.count} עוגיות (${matchCookie.active || 0} פעילות)</span>` : ''}
                    </div>
                    <span class="osint-pill" style="border-color:${brand.color};">${accs.length} התחברויות</span>
                  </div>
                  <div style="padding:10px 12px;display:flex;flex-direction:column;gap:7px;">
                    ${accs.map(acc => {
                      const pwnDate = acc.pwned_at ? String(acc.pwned_at).slice(0, 10) : '';
                      const pwStr = String(acc.password || '').trim();
                      const sharedOn = pwStr ? Array.from(pwReuseMap.get(pwStr) || []).filter(d => d !== dom) : [];
                      return `
                        <div class="signal-row-card" style="margin:0;">
                          <div style="min-width:190px;flex:1;">
                            <div class="mono" style="color:#f1f5f9;font-weight:700;font-size:13px;word-break:break-all;" dir="ltr">👤 ${escHtml(acc.username || 'ללא משתמש')}</div>
                            ${acc.url ? `<a href="${escHtml(acc.url)}" target="_blank" rel="noopener" class="mono" style="color:#60a5fa;font-size:11px;text-decoration:none;display:inline-block;max-width:340px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;" dir="ltr">🔗 ${escHtml(acc.url.replace(/^https?:\/\//, ''))}</a>` : ''}
                            ${sharedOn.length ? `<div style="margin-top:4px;font-size:11px;color:#fbbf24;">🔁 סיסמה משותפת גם ב: <span class="mono" dir="ltr">${escHtml(sharedOn.slice(0, 5).join(', '))}${sharedOn.length > 5 ? ` (+${sharedOn.length - 5})` : ''}</span></div>` : ''}
                          </div>
                          <div style="display:flex;align-items:center;gap:6px;flex-wrap:wrap;">
                            ${acc.password ? `<span class="osint-pill" style="background:rgba(245,158,11,.16);border-color:#f59e0b;color:#fde68a;font-family:monospace;" dir="ltr">🔑 ${escHtml(acc.password)}</span>` : `<span style="color:#64748b;font-size:11.5px;">ללא סיסמה</span>`}
                            ${pwnDate ? `<span class="mono" style="color:#64748b;font-size:11px;">📅 ${escHtml(pwnDate)}</span>` : ''}
                            ${acc.username ? `<button type="button" class="osint-btn" data-copy="${escHtml(acc.username)}" data-label="משתמש">📋 משתמש</button>` : ''}
                            ${acc.password ? `<button type="button" class="osint-btn amber" data-copy="${escHtml(acc.password)}" data-label="סיסמה">📋 סיסמה</button>` : ''}
                            ${acc.username && acc.username.includes('@') ? `<button type="button" class="osint-btn crimson mono" data-pivot="${escHtml(acc.username)}">REDSINT SEARCH</button>` : ''}
                          </div>
                        </div>
                      `;
                    }).join('')}
                  </div>
                </div>
              `;
            }).join('')}
          </div>
        ` : ''}
      `;

      const filterInp = appsSection.querySelector('.app-domain-filter');
      if (filterInp) {
        filterInp.addEventListener('input', e => {
          const fq = e.target.value.trim().toLowerCase();
          appsSection.querySelectorAll('.app-platform-block').forEach(b => {
            b.hidden = fq && !b.dataset.search.includes(fq);
          });
        });
      }
    }

    // 6. VICTIM COMPUTER TELEMETRY & STOLEN FILES TREE SECTION
    let victimsSection = null;
    if (victims.length > 0 || victimFiles.length > 0) {
      victimsSection = document.createElement('section');
      victimsSection.className = 'osint-section-card';
      victimsSection.dataset.osec = 'victims';
      victimsSection.style.borderColor = 'rgba(59, 130, 246, 0.4)';

      victimsSection.innerHTML = `
        <div class="osint-sec-head">
          <div class="osint-sec-title">
            <span style="font-size:24px;">💻</span>
            <div>
              <h3>מחשבים נגועים, מזהי חומרה וקבצים שנלכדו (Victim Telemetry)</h3>
              <p>נתוני המחשב האישי, כתובות IP, אפליקציות מותקנות ועץ הקבצים שנבזז</p>
            </div>
          </div>
          <span class="osint-pill" style="border-color:#3b82f6;color:#93c5fd;">🖥️ ${victims.length} מחשבים · 📁 ${victimFiles.length} קבצים</span>
        </div>

        <div style="display:flex;flex-direction:column;gap:12px;">
          ${victims.map(v => {
            const hwid = (v.hwids || [])[0] || '';
            const users = (v.device_users || []).join(', ') || 'User';
            const ips = v.device_ips || [];
            const apps = v.installed_apps || [];
            const discIds = v.discord_ids || [];
            const pwnDate = v.pwned_at ? String(v.pwned_at).replace('T', ' ').replace('Z', '') : '';
            return `
              <div style="padding:14px;border-radius:14px;background:rgba(59,130,246,.06);border:1px solid rgba(59,130,246,.22);display:flex;flex-direction:column;gap:10px;">
                <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(175px,1fr));gap:8px;">
                  <div style="padding:10px;border-radius:10px;background:rgba(0,0,0,.4);">
                    <div style="font-size:11px;color:#93c5fd;">👤 שם משתמש במחשב</div>
                    <b class="mono" style="color:#fff;font-size:14px;">${escHtml(users)}</b>
                  </div>
                  ${hwid ? `
                    <div style="padding:10px;border-radius:10px;background:rgba(0,0,0,.4);cursor:pointer;" data-copy="${escHtml(hwid)}" data-label="HWID">
                      <div style="font-size:11px;color:#fcd34d;">🆔 מזהה חומרה (HWID)</div>
                      <b class="mono" style="color:#fde68a;font-size:11.5px;word-break:break-all;" dir="ltr">${escHtml(hwid)} 📋</b>
                    </div>
                  ` : ''}
                  ${pwnDate ? `
                    <div style="padding:10px;border-radius:10px;background:rgba(0,0,0,.4);">
                      <div style="font-size:11px;color:#fca5a5;">📅 מועד הדבקת הנוזקה</div>
                      <b class="mono" style="color:#f87171;font-size:12.5px;" dir="ltr">${escHtml(pwnDate)}</b>
                    </div>
                  ` : ''}
                  <div style="padding:10px;border-radius:10px;background:rgba(0,0,0,.4);">
                    <div style="font-size:11px;color:#86efac;">📊 קבצים ועוגיות שנבזזו</div>
                    <b style="color:#4ade80;font-size:13.5px;">📄 ${v.total_docs || 0} מסמכים · 🍪 ${v.cookies_count || 0} עוגיות</b>
                  </div>
                </div>

                ${ips.length ? `
                  <div style="display:flex;align-items:center;gap:6px;flex-wrap:wrap;">
                    <span style="font-size:12px;color:#93c5fd;font-weight:800;">🌐 כתובות IP של המחשב:</span>
                    ${ips.map(ip => `<button type="button" class="osint-btn" style="font-family:monospace;" data-copy="${escHtml(ip)}" data-label="IP">${escHtml(ip)} 📋</button>`).join('')}
                  </div>
                ` : ''}

                ${apps.length ? `
                  <div style="display:flex;align-items:center;gap:6px;flex-wrap:wrap;">
                    <span style="font-size:12px;color:#c4b5fd;font-weight:800;">🎯 תוכנות שנלכדו במחשב:</span>
                    ${apps.map(ap => `<span class="osint-pill" style="border-color:#8b7bff;color:#fff;">📂 ${escHtml(ap)}</span>`).join('')}
                  </div>
                ` : ''}

                ${discIds.length ? `
                  <div style="display:flex;align-items:center;gap:6px;flex-wrap:wrap;">
                    <span style="font-size:12px;color:#a59bff;font-weight:800;">🎮 כל חשבונות הדיסקורד שנמצאו על אותו מחשב:</span>
                    ${discIds.map(did => `<button type="button" class="osint-btn crimson mono" data-pivot="${escHtml(did)}">🆔 ${escHtml(did)} · REDSINT SEARCH</button>`).join('')}
                  </div>
                ` : ''}
              </div>
            `;
          }).join('')}

          ${victimFiles.length ? `
            <div style="padding:12px 14px;border-radius:12px;background:rgba(0,0,0,.48);border:1px solid rgba(255,255,255,.08);">
              <div style="font-size:12.5px;color:#93c5fd;font-weight:800;margin-bottom:8px;">📁 עץ קבצים שנבזזו מהמחשב (${victimFiles.length} קבצים):</div>
              <div style="max-height:210px;overflow-y:auto;display:grid;grid-template-columns:repeat(auto-fit,minmax(260px,1fr));gap:6px;">
                ${victimFiles.map(f => `
                  <div class="mono" style="padding:6px 10px;border-radius:7px;background:rgba(255,255,255,.03);border:1px solid rgba(255,255,255,.05);font-size:11.5px;color:#cbd5e1;display:flex;justify-content:space-between;gap:8px;" dir="ltr">
                    <span style="overflow:hidden;text-overflow:ellipsis;white-space:nowrap;" title="${escHtml(f.path)}">📄 ${escHtml(f.path)}</span>
                    <span style="color:#64748b;flex-shrink:0;">${fmtSize(f.size_bytes)}</span>
                  </div>
                `).join('')}
              </div>
            </div>
          ` : ''}
        </div>
      `;
    }

    // 7. PHONES, EMAILS, COOKIES, BREACHES & REGISTRY SECTION
    let commsSection = null;
    if (phones.length || emails.length || cookieDomains.length || breaches.length || identities.length || servers.length || rawRecords.length) {
      commsSection = document.createElement('section');
      commsSection.className = 'osint-section-card';
      commsSection.dataset.osec = 'comms';

      const phonesFromPwd = new Set(res.phones_from_passwords || []);
      commsSection.innerHTML = `
        <div class="osint-sec-head">
          <div class="osint-sec-title">
            <span style="font-size:24px;">📱</span>
            <div>
              <h3>טלפונים, אימיילים, עוגיות Session, שרתים ודליפות</h3>
              <p>כל אמצעי הקשר וההצלבות של היעד מרחבי הרשת</p>
            </div>
          </div>
        </div>

        ${phones.length ? `
          <div style="margin-bottom:16px;">
            <div style="font-size:13px;color:#6ee7b7;font-weight:800;margin-bottom:8px;">📱 טלפונים ישראליים מקושרים (${phones.length}):</div>
            <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(270px,1fr));gap:8px;">
              ${phones.map(p => {
                const intl = p.startsWith('0') ? '972' + p.slice(1) : p;
                const orig = (res.phone_origins || {})[p] || 'מאגרי סייבר ודיסקורד';
                const fromPw = phonesFromPwd.has(p);
                return `
                  <div class="signal-row-card" style="margin:0;border-color:${fromPw ? 'rgba(245,158,11,.4)' : 'rgba(16,185,129,.3)'};">
                    <div>
                      <div style="display:flex;align-items:center;gap:6px;">
                        <b class="mono" style="color:#fff;font-size:15px;" dir="ltr">${escHtml(p)}</b>
                        ${fromPw ? `<span class="osint-pill" style="border-color:#f59e0b;color:#fde68a;font-size:10px;">🔑 מסיסמה</span>` : ''}
                      </div>
                      <div style="color:#94a3b8;font-size:11px;margin-top:2px;">${escHtml(orig)}</div>
                    </div>
                    <div style="display:flex;gap:5px;flex-wrap:wrap;">
                      <a href="https://wa.me/${escHtml(intl)}" target="_blank" rel="noopener" class="osint-btn green">💬 ווצאפ</a>
                      <a href="tel:${escHtml(p)}" class="osint-btn">📞</a>
                      <button type="button" class="osint-btn" data-copy="${escHtml(p)}" data-label="טלפון">📋</button>
                      <button type="button" class="osint-btn" data-cross="${escHtml(p)}">⚡ הצלב במרשם</button>
                    </div>
                  </div>
                `;
              }).join('')}
            </div>
          </div>
        ` : ''}

        ${emails.length ? `
          <div style="margin-bottom:16px;">
            <div style="font-size:13px;color:#f472b6;font-weight:800;margin-bottom:8px;">📧 כתובות אימייל מקושרות (${emails.length}):</div>
            <div style="display:flex;flex-wrap:wrap;gap:8px;">
              ${emails.map(em => `
                <div style="background:rgba(236,72,153,.1);border:1px solid rgba(236,72,153,.32);border-radius:10px;padding:7px 12px;display:inline-flex;align-items:center;gap:8px;flex-wrap:wrap;">
                  <span class="mono" style="color:#fff;font-size:12.5px;" dir="ltr">${escHtml(em)}</span>
                  <button type="button" class="osint-btn" style="padding:3px 7px;font-size:11px;" data-copy="${escHtml(em)}" data-label="אימייל">📋</button>
                  <button type="button" class="osint-btn crimson mono" style="padding:3px 8px;font-size:10.5px;" data-pivot="${escHtml(em)}">REDSINT SEARCH</button>
                </div>
              `).join('')}
            </div>
          </div>
        ` : ''}

        ${identities.length ? `
          <div style="margin-bottom:16px;">
            <div style="font-size:13px;color:#60a5fa;font-weight:800;margin-bottom:8px;">🇮🇱 זהויות מוצלבות במרשם האוכלוסין (${identities.length}):</div>
            <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(250px,1fr));gap:8px;">
              ${identities.map(idn => `
                <div class="signal-row-card" style="margin:0;">
                  <div>
                    <b style="color:#fff;font-size:14px;">${escHtml((idn.first_name || '') + ' ' + (idn.last_name || ''))}</b>
                    <div style="color:#93c5fd;font-size:12px;">ת.ז: ${escHtml(idn.tz || '—')} · ${escHtml(idn.city || '')} ${escHtml(idn.address || '')}</div>
                  </div>
                  ${idn.tz ? `<button type="button" class="osint-btn green" data-cross="${escHtml(idn.tz)}">👨‍👩‍👧‍👦 עץ משפחה</button>` : ''}
                </div>
              `).join('')}
            </div>
          </div>
        ` : ''}

        ${breaches.length ? `
          <div style="margin-bottom:16px;">
            <div style="font-size:13px;color:#c084fc;font-weight:800;margin-bottom:8px;">💥 דליפות ממאגרי מידע עולמיים (${breaches.length}):</div>
            <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(250px,1fr));gap:8px;">
              ${breaches.map(br => `
                <div style="padding:10px 14px;border-radius:11px;background:rgba(168,85,247,.1);border:1px solid rgba(168,85,247,.3);">
                  <div style="display:flex;justify-content:space-between;">
                    <b style="color:#d8b4fe;font-size:13px;">${escHtml(br.dbname || 'Global Breach')}</b>
                    <span style="color:#94a3b8;font-size:11px;">${escHtml(String(br.indexed_at || '').slice(0, 10))}</span>
                  </div>
                  ${br.username ? `<div class="mono" style="color:#e2e8f0;font-size:12px;margin-top:3px;" dir="ltr">User: ${escHtml(br.username)}</div>` : ''}
                  ${br.email ? `<div class="mono" style="color:#e2e8f0;font-size:12px;" dir="ltr">Email: ${escHtml(br.email)}</div>` : ''}
                  ${br.password ? `<div class="mono" style="color:#fde68a;font-size:12px;font-weight:800;" dir="ltr">🔑 ${escHtml(br.password)}</div>` : ''}
                </div>
              `).join('')}
            </div>
          </div>
        ` : ''}

        ${cookieDomains.length ? `
          <div style="margin-bottom:16px;">
            <div style="font-size:13px;color:#fcd34d;font-weight:800;margin-bottom:8px;">🍪 עוגיות דפדפן וטוקני התחברות לפי אתר (${res.cookies_count || cookieDomains.length} עוגיות):</div>
            <div style="display:flex;flex-wrap:wrap;gap:6px;max-height:160px;overflow-y:auto;">
              ${cookieDomains.map(cd => `
                <span class="osint-pill" style="direction:ltr;border-color:${cd.active > 0 ? 'rgba(16,185,129,.4)' : 'rgba(255,255,255,.1)'};">
                  🍪 <b>${escHtml(cd.domain)}</b> <small style="color:#94a3b8;">(${cd.count})</small>
                </span>
              `).join('')}
            </div>
          </div>
        ` : ''}

        ${servers.length ? `
          <div style="margin-bottom:14px;">
            <div style="font-size:13px;color:#a59bff;font-weight:800;margin-bottom:8px;">🏰 שרתי דיסקורד משויכים (${servers.length}):</div>
            <div style="display:flex;flex-wrap:wrap;gap:6px;">
              ${servers.map(s => `<span class="osint-pill">🏰 ${escHtml(s.guild || 'Server')} ${s.username ? `(${escHtml(s.username)})` : ''}</span>`).join('')}
            </div>
          </div>
        ` : ''}

        ${rawRecords.length ? `
          <div>
            <div style="font-size:13px;color:#94a3b8;font-weight:800;margin-bottom:8px;">📂 רשומות גולמיות נוספות ממאגרים מקומיים (${rawRecords.length}):</div>
            <div style="display:flex;flex-direction:column;gap:6px;">
              ${rawRecords.map(rr => `<div class="mono" style="padding:8px 12px;border-radius:8px;background:rgba(0,0,0,.45);border:1px solid rgba(255,255,255,.06);font-size:11.5px;color:#cbd5e1;word-break:break-all;" dir="ltr">${escHtml(rr)}</div>`).join('')}
            </div>
          </div>
        ` : ''}
      `;
    }

    // Delegated event handling for all buttons inside dossier (XSS-safe!)
    root.addEventListener('click', e => {
      const copyEl = e.target.closest('[data-copy]');
      if (copyEl) {
        copyToClipboard(copyEl.dataset.copy, copyEl.dataset.label || 'נתון');
        return;
      }
      const pivEl = e.target.closest('[data-pivot]');
      if (pivEl) {
        pivotSearch(pivEl.dataset.pivot);
        return;
      }
      const crossEl = e.target.closest('[data-cross]');
      if (crossEl) {
        openCrossReference(crossEl.dataset.cross, titleText);
        return;
      }
      const dlEl = e.target.closest('[data-dl]');
      if (dlEl) {
        downloadOsintReport(res, dlEl.dataset.dl);
        return;
      }
      if (e.target.closest('[data-open-checkout]')) {
        openCheckoutModal('שדרג ל-REDSINT PREMIUM כדי לפתוח את כל 100% הממצאים הנעולים, להוריד דוחות מלאים ולקבל סריקות ללא הגבלה.');
        return;
      }
      const tabBtn = e.target.closest('[data-otab]');
      if (tabBtn) {
        const targetSec = tabBtn.dataset.otab;
        subnav.querySelectorAll('.osint-tab-btn').forEach(b => b.classList.toggle('active', b === tabBtn));
        root.querySelectorAll('[data-osec]').forEach(sec => {
          sec.hidden = targetSec !== 'all' && sec.dataset.osec !== targetSec;
        });
      }
    });

    // 8. REDSINT DEEP ENGINE SECTION (Proprietary Snowflake Forensics + Local DB Cross-Sweep)
    let deepSection = null;
    const di = res.deep_intel || {};
    const sf = di.snowflake;
    const localHits = di.local_db_hits || [];
    const hvAlerts = di.high_value_alerts || [];
    const pwFor = di.password_forensics || [];
    if (sf || localHits.length || hvAlerts.length || pwFor.length) {
      deepSection = document.createElement('section');
      deepSection.className = 'osint-section-card';
      deepSection.dataset.osec = 'all';
      deepSection.style.borderColor = 'rgba(225, 29, 72, 0.45)';
      deepSection.innerHTML = `
        <div class="osint-sec-head">
          <div class="osint-sec-title">
            <span style="font-size:24px;">🧠</span>
            <div>
              <h3>REDSINT DEEP ENGINE // חקירת עומק ופורנזיקה עצמאית</h3>
              <p>מנוע חיפוש והצלבה פנימי של REDSINT בנוסף לממצאי הסריקה החיים</p>
            </div>
          </div>
          <span class="osint-pill mono" style="border-color:#e11d48;color:#fda4af;">DEEP RECON ACTIVE</span>
        </div>

        ${sf ? `
          <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(160px,1fr));gap:8px;margin-bottom:14px;">
            <div class="ins-kv-row"><span style="color:#94a3b8;">Snowflake UTC</span><b class="mono" style="color:#fff;font-size:11.5px;" dir="ltr">${escHtml(sf.utc_iso)}</b></div>
            <div class="ins-kv-row"><span style="color:#94a3b8;">Epoch (ms)</span><b class="mono" style="color:#38bdf8;">${sf.epoch_ms}</b></div>
            <div class="ins-kv-row"><span style="color:#94a3b8;">Worker / Process</span><b class="mono" style="color:#c4b5fd;">W:${sf.worker_id} · P:${sf.process_id}</b></div>
            <div class="ins-kv-row"><span style="color:#94a3b8;">Increment</span><b class="mono" style="color:#4ade80;">#${sf.increment}</b></div>
          </div>
        ` : ''}

        ${hvAlerts.length ? `
          <div style="margin-bottom:12px;padding:10px 14px;border-radius:10px;background:rgba(225,29,72,.12);border:1px solid rgba(244,63,94,.4);">
            <div class="mono" style="font-size:11px;color:#fda4af;font-weight:800;margin-bottom:6px;">⚠️ HIGH-VALUE TARGET INDICATORS (${hvAlerts.length})</div>
            <div style="display:flex;flex-wrap:wrap;gap:6px;">
              ${hvAlerts.map(a => `<span class="osint-pill" style="border-color:#f43f5e;color:#fff;">🔥 ${escHtml(a)}</span>`).join('')}
            </div>
          </div>
        ` : ''}

        ${pwFor.length ? `
          <div style="margin-bottom:12px;padding:10px 14px;border-radius:10px;background:rgba(245,158,11,.08);border:1px solid rgba(245,158,11,.3);">
            <div class="mono" style="font-size:11px;color:#fcd34d;font-weight:800;margin-bottom:6px;">🔑 PASSWORD PATTERN FORENSICS</div>
            <div style="display:flex;flex-direction:column;gap:5px;">
              ${pwFor.slice(0, 6).map(pf => `
                <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;flex-wrap:wrap;font-size:12px;">
                  <span class="soc-cell-pw" dir="ltr">${escHtml(pf.password)}</span>
                  <span style="color:#fde68a;">${escHtml((pf.flags || []).join(' · '))}</span>
                </div>
              `).join('')}
            </div>
          </div>
        ` : ''}

        ${localHits.length ? `
          <div>
            <div class="mono" style="font-size:11px;color:#38bdf8;font-weight:800;margin-bottom:8px;">🗄️ LOCAL MULTI-DB CROSS-MATCHES (${localHits.length})</div>
            <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(260px,1fr));gap:8px;">
              ${localHits.slice(0, 12).map(h => `
                <div style="padding:10px 12px;border-radius:10px;background:rgba(255,255,255,.03);border:1px solid rgba(255,255,255,.08);">
                  <div style="display:flex;justify-content:space-between;gap:6px;margin-bottom:4px;">
                    <b style="color:#38bdf8;font-size:12px;">${escHtml(h.source)}</b>
                    <span class="mono" style="color:#94a3b8;font-size:10.5px;">${escHtml(h.matched_on)}</span>
                  </div>
                  <div style="color:#fff;font-size:13px;font-weight:700;">${escHtml(h.summary)}</div>
                  <div class="mono" style="color:#94a3b8;font-size:11px;margin-top:3px;word-break:break-all;" dir="ltr">${escHtml(h.raw)}</div>
                </div>
              `).join('')}
            </div>
          </div>
        ` : ''}
      `;
    }

    root.appendChild(heroCard);
    root.appendChild(kpiStrip);

    // 9. 50% FREE PREVIEW REDACTION VAULT BANNER
    if (res.is_partial_preview && res.full_stats) {
      const fs = res.full_stats;
      const hiddenApps = Math.max(0, (fs.applications || 0) - applications.length);
      const hiddenPws = Math.max(0, (fs.passwords || 0) - passwords.length);
      const hiddenFiles = Math.max(0, (fs.victim_files || 0) - victimFiles.length);
      const hiddenEmails = Math.max(0, (fs.emails || 0) - emails.length);
      const lockVault = document.createElement('section');
      lockVault.className = 'premium-lock-vault';
      lockVault.innerHTML = `
        <div style="flex:1;min-width:240px;">
          <div class="mono" style="color:#f43f5e;font-size:11px;font-weight:800;letter-spacing:.7px;">🔒 50% FREE PREVIEW // חצי מהממצאים נעולים בפרימיום</div>
          <h3 style="margin:4px 0;color:#fff;font-size:17px;font-weight:900;">נחשפו 50% מהממצאים בלבד (מסלול חינמי)</h3>
          <p style="margin:0;color:#cbd5e1;font-size:12.5px;">
            מוסתרים כרגע: <b style="color:#fde68a;">+${hiddenApps} פלטפורמות</b> · <b style="color:#f43f5e;">+${hiddenPws} סיסמאות גלויות</b> · <b style="color:#38bdf8;">+${hiddenFiles} קבצי מערכת</b> · <b style="color:#ec4899;">+${hiddenEmails} כתובות אימייל</b> + הורדת דוחות מלאים.
          </p>
          <div class="premium-lock-preview-blur" style="margin-top:6px;">
            [REDACTED_PASS: •••••••••] [REDACTED_COOKIE: •••••••••••••] [REDACTED_HOST: •••••••••]
          </div>
        </div>
        <button type="button" class="btn-redsint-search" data-open-checkout="1" onclick="window.rsOpenCheckout && window.rsOpenCheckout()" style="min-height:46px;padding:0 20px;">
          <span class="rs-btn-main">🔓 פתח 100% ממצאים (PREMIUM)</span>
        </button>
      `;
      root.appendChild(lockVault);
    }

    root.appendChild(subnav);
    root.appendChild(graphEl);
    if (deepSection) root.appendChild(deepSection);
    if (signalsSection) root.appendChild(signalsSection);
    if (appsSection) root.appendChild(appsSection);
    if (victimsSection) root.appendChild(victimsSection);
    if (commsSection) root.appendChild(commsSection);

    return root;
  }

  function renderRows(rows) {
    if (!resultsFeed) return;
    const fragment = document.createDocumentFragment();

    rows.forEach(row => {
      const card = createIntelCard(row);
      fragment.appendChild(card);
    });

    resultsFeed.appendChild(fragment);
  }

  // 4. Create Rich Intelligence Card
  function createIntelCard(row) {
    const meta = row.meta || {};
    const card = document.createElement('article');
    card.className = 'intel-card';

    // Initial avatar letter
    const initial = (meta.title || 'ר')[0].toUpperCase();

    // Attribute grid items
    let attrHtml = '';

    // Phone attribute
    if (meta.phone) {
      attrHtml += `
        <div class="attr-item">
          <div class="attr-info">
            <span class="attr-label">טלפון / סלולרי</span>
            <span class="attr-value" dir="ltr">${meta.phone}</span>
          </div>
          <div class="attr-actions">
            <button class="action-btn" type="button" title="העתק טלפון" onclick="window.rsCopy('${meta.phone}', 'טלפון')">📋</button>
            ${meta.whatsapp_url ? `<a href="${meta.whatsapp_url}" target="_blank" rel="noopener" class="action-btn wa" title="פתח שיחה בווצאפ">💬 ווצאפ</a>` : ''}
            ${meta.call_url ? `<a href="${meta.call_url}" class="action-btn call" title="חייג">📞</a>` : ''}
          </div>
        </div>
      `;
    }

    // TZ (Israeli ID) attribute
    if (meta.tz) {
      attrHtml += `
        <div class="attr-item">
          <div class="attr-info">
            <span class="attr-label">תעודת זהות ${meta.has_valid_luhn ? '✓' : ''}</span>
            <span class="attr-value" dir="ltr">${meta.tz}</span>
          </div>
          <div class="attr-actions">
            <button class="action-btn" type="button" title="העתק ת.ז" onclick="window.rsCopy('${meta.tz}', 'תעודת זהות')">📋</button>
            <button class="action-btn" type="button" style="background:rgba(255,42,66,.2);color:#ff8090;" title="הצלבה מלאה" onclick="window.rsCrossRef('${meta.tz}', '${meta.title}')">⚡ הצלב</button>
          </div>
        </div>
      `;
    }

    // Birth Date & Age
    if (meta.birth_date) {
      attrHtml += `
        <div class="attr-item">
          <div class="attr-info">
            <span class="attr-label">תאריך לידה</span>
            <span class="attr-value">${meta.birth_date} ${meta.age ? `(${meta.age})` : ''}</span>
          </div>
        </div>
      `;
    }

    // City & Address
    if (meta.city || meta.address) {
      const fullAddr = [meta.city, meta.address].filter(Boolean).join(' ');
      const wazeUrl = `https://waze.com/ul?q=${encodeURIComponent(fullAddr)}`;
      const mapsUrl = `https://maps.google.com/?q=${encodeURIComponent(fullAddr)}`;
      attrHtml += `
        <div class="attr-item" style="grid-column:1/-1;">
          <div class="attr-info">
            <span class="attr-label">כתובת ומגורים</span>
            <span class="attr-value">📍 ${fullAddr}</span>
          </div>
          <div class="attr-actions">
            <button class="action-btn" type="button" onclick="window.rsCopy('${fullAddr}', 'כתובת')">📋</button>
            <a href="${wazeUrl}" target="_blank" rel="noopener" class="action-btn" style="background:rgba(14,165,233,.2);color:#38bdf8;">Waze</a>
            <a href="${mapsUrl}" target="_blank" rel="noopener" class="action-btn" style="background:rgba(234,179,8,.2);color:#fde047;">Maps</a>
          </div>
        </div>
      `;
    }

    // Vehicle Plate
    if (meta.plate) {
      attrHtml += `
        <div class="attr-item" style="grid-column:1/-1;">
          <div class="attr-info">
            <span class="attr-label">לוחית רישוי ופרטי רכב</span>
            <div style="margin-top:4px;display:flex;align-items:center;gap:10px;">
              <span class="plate-badge">${meta.plate}</span>
              <span class="attr-value">${meta.vehicle_desc || ''}</span>
            </div>
          </div>
          <div class="attr-actions">
            <button class="action-btn" type="button" onclick="window.rsCopy('${meta.plate}', 'מספר רכב')">📋</button>
          </div>
        </div>
      `;
    }

    // Company ID
    if (meta.company_id) {
      attrHtml += `
        <div class="attr-item">
          <div class="attr-info">
            <span class="attr-label">מספר ח.פ / רישום</span>
            <span class="attr-value" dir="ltr">${meta.company_id}</span>
          </div>
          <div class="attr-actions">
            <button class="action-btn" type="button" onclick="window.rsCopy('${meta.company_id}', 'ח.פ')">📋</button>
          </div>
        </div>
      `;
    }

    // Discord ID
    if (meta.discord_id) {
      attrHtml += `
        <div class="attr-item">
          <div class="attr-info">
            <span class="attr-label">Snowflake Discord ID</span>
            <span class="attr-value" dir="ltr" style="font-size:12px;color:#a59bff;">${meta.discord_id}</span>
          </div>
          <div class="attr-actions">
            <button class="action-btn" type="button" onclick="window.rsCopy('${meta.discord_id}', 'מזהה דיסקורד')">📋</button>
          </div>
        </div>
      `;
    }

    // Email
    if (meta.email) {
      attrHtml += `
        <div class="attr-item">
          <div class="attr-info">
            <span class="attr-label">כתובת אימייל</span>
            <span class="attr-value" dir="ltr" style="font-size:12.5px;">${meta.email}</span>
          </div>
          <div class="attr-actions">
            <button class="action-btn" type="button" onclick="window.rsCopy('${meta.email}', 'אימייל')">📋</button>
          </div>
        </div>
      `;
    }

    // Fallback if no structured attributes matched
    if (!attrHtml) {
      attrHtml = `
        <div class="attr-item" style="grid-column:1/-1;">
          <div class="attr-info">
            <span class="attr-label">נתוני רשומה</span>
            <span class="attr-value" style="font-weight:400;font-size:12.5px;color:#cbd5e1;">${row.text || ''}</span>
          </div>
          <div class="attr-actions">
            <button class="action-btn" type="button" onclick="window.rsCopy('${(row.text || '').replace(/'/g, "\\'")}', 'רשומה')">📋</button>
          </div>
        </div>
      `;
    }

    // Cross-Ref target can be TZ, Phone, or Title
    const crossTarget = meta.tz || meta.clean_phone || meta.title;

    card.innerHTML = `
      <div class="card-top">
        <div class="card-header-info">
          <div class="card-avatar">${initial}</div>
          <div class="card-title-wrap">
            <h3 class="card-title">${meta.title || 'רשומה'}</h3>
            <span class="card-subtitle">${meta.subtitle || ''}</span>
          </div>
        </div>
        <span class="badge-source">${meta.badge || row.tab_name || 'מאגר'}</span>
      </div>

      <div class="attr-grid">
        ${attrHtml}
      </div>

      <div class="card-bottom-actions">
        <button class="btn-cross-action" type="button" onclick="window.rsCrossRef('${crossTarget}', '${(meta.title || '').replace(/'/g, "\\'")}')">
          <span>⚡ הצלבת עומק וקרובים</span>
          <small>(2 קרדיטים)</small>
        </button>
        <button class="btn-copy-summary" type="button" onclick="window.rsCopy('${(row.text || '').replace(/'/g, "\\'")}', 'סיכום תוצאה')">
          העתק הכל
        </button>
      </div>
    `;

    return card;
  }

  // 5. Cross Reference Profile Modal
  async function openCrossReference(target, nameHint = '') {
    if (!target) return;
    if (State.banned) return;

    if (crossTargetName) crossTargetName.textContent = nameHint || target;
    if (crossTargetId) crossTargetId.textContent = `יעד: ${target}`;
    if (crossDrawer) crossDrawer.hidden = false;
    document.body.style.overflow = 'hidden';

    if (crossDrawerBody) {
      crossDrawerBody.innerHTML = `
        <div class="results-loading">
          <div class="skeleton-card"></div>
          <div class="skeleton-card"></div>
        </div>
      `;
    }

    const res = await api('/api/cross_reference', 'POST', { target });
    if (res.banned) {
      showHoneypotLockout();
      return;
    }
    if (res.need_credits) {
      if (res.credits != null) updateCreditsUI(res.credits);
      closeCrossDrawer();
      openCreditsModal();
      toast('אין מספיק קרדיטים להצלבה מלאה', 3500);
      return;
    }
    if (res.credits != null) {
      updateCreditsUI(res.credits);
    }
    if (res.error) {
      if (crossDrawerBody) {
        crossDrawerBody.innerHTML = `<div class="no-results"><h3>ההצלבה נכשלה</h3><p>${res.error}</p></div>`;
      }
      return;
    }

    renderCrossDossier(res.result || {});
  }

  function renderCrossDossier(data) {
    if (!crossDrawerBody) return;
    const p = data.person || {};
    const family = data.family || {};
    const stealer = data.stealer || {};
    const vehicles = data.vehicles || [];

    if (p.fullname && crossTargetName) {
      crossTargetName.textContent = p.fullname;
    }
    if (p.tz && crossTargetId) {
      crossTargetId.textContent = `ת.ז: ${p.tz} · ${p.city || ''}`;
    }

    let html = '';

    // 1. Primary Profile Summary
    html += `
      <div class="dossier-section">
        <h4 class="dossier-title">👤 פרופיל אישי ופרטי זיהוי</h4>
        <div class="attr-grid">
          <div class="attr-item">
            <div class="attr-info"><span class="attr-label">שם מלא</span><span class="attr-value">${p.fullname || '—'}</span></div>
          </div>
          <div class="attr-item">
            <div class="attr-info"><span class="attr-label">תעודת זהות</span><span class="attr-value" dir="ltr">${p.tz || '—'}</span></div>
            <button class="action-btn" onclick="window.rsCopy('${p.tz}')">📋</button>
          </div>
          <div class="attr-item">
            <div class="attr-info"><span class="attr-label">תאריך לידה וגיל</span><span class="attr-value">${p.birth_date || '—'} ${p.age ? `(בן/בת ${p.age})` : ''}</span></div>
          </div>
          <div class="attr-item">
            <div class="attr-info"><span class="attr-label">טלפון</span><span class="attr-value" dir="ltr">${p.phone || '—'}</span></div>
            ${p.phone ? `<button class="action-btn" onclick="window.rsCopy('${p.phone}')">📋</button>` : ''}
          </div>
          <div class="attr-item" style="grid-column:1/-1;">
            <div class="attr-info"><span class="attr-label">כתובת מלאה</span><span class="attr-value">📍 ${p.full_address || p.city || '—'}</span></div>
          </div>
        </div>
      </div>
    `;

    // 2. Family Tree & Relatives
    const relatives = [];
    if (family.spouse) relatives.push(family.spouse);
    if (family.father) relatives.push(family.father);
    if (family.mother) relatives.push(family.mother);
    (family.children || []).forEach(c => relatives.push(c));
    (family.siblings || []).forEach(s => relatives.push(s));

    if (relatives.length > 0) {
      html += `
        <div class="dossier-section">
          <h4 class="dossier-title">👨‍👩‍👧‍👦 אילן יוחסין, קרובים ומעגל משפחתי (${relatives.length})</h4>
          <div class="dossier-relatives-list">
            ${relatives.map(r => `
              <div class="relative-card">
                <div style="display:flex;align-items:center;gap:10px;">
                  <span class="rel-role">${r.role || 'קרוב'}</span>
                  <div>
                    <div class="rel-name">${r.fullname || r.first_name || '—'}</div>
                    <div class="rel-tz">ת.ז ${r.tz || '—'} ${r.age ? `· גיל ${r.age}` : ''} ${r.city ? `· ${r.city}` : ''}</div>
                  </div>
                </div>
                <button class="action-btn" style="background:rgba(255,42,66,.2);color:#ff8090;" onclick="window.rsCrossRef('${r.tz}', '${r.fullname}')">
                  ⚡ חקור קרוב
                </button>
              </div>
            `).join('')}
          </div>
        </div>
      `;
    }

    // 3. Vehicles
    if (vehicles && vehicles.length) {
      html += `
        <div class="dossier-section">
          <h4 class="dossier-title">🚗 כלי רכב רשומים (${vehicles.length})</h4>
          <div class="dossier-relatives-list">
            ${vehicles.map(v => `
              <div class="relative-card">
                <div style="display:flex;align-items:center;gap:10px;">
                  <span class="plate-badge">${v.plate || v[0] || 'רכב'}</span>
                  <span style="font-size:13px;color:#fff;">${v.model || v[3] || ''} ${v.year || v[9] || ''}</span>
                </div>
              </div>
            `).join('')}
          </div>
        </div>
      `;
    }

    // 4. Stealer / Cyber Leaks
    const breaches = stealer.logs || stealer.credentials || [];
    if (breaches.length) {
      html += `
        <div class="dossier-section">
          <h4 class="dossier-title">💻 דליפות Stealer וסיסמאות (${breaches.length})</h4>
          <div class="dossier-relatives-list">
            ${breaches.map(b => `
              <div class="relative-card">
                <div>
                  <b style="color:#a59bff;font-size:13px;">${b.app || b.url || 'חשבון'}</b>
                  <div style="font-size:12px;color:#cbd5e1;font-family:monospace;">משתמש: ${b.user || b.email || '—'}</div>
                  ${b.password ? `<div style="font-size:12px;color:#f87171;font-family:monospace;">סיסמה: ${b.password}</div>` : ''}
                </div>
                ${b.password ? `<button class="action-btn" onclick="window.rsCopy('${b.password}', 'סיסמה')">📋 העתק</button>` : ''}
              </div>
            `).join('')}
          </div>
        </div>
      `;
    }

    crossDrawerBody.innerHTML = html;
  }

  function closeCrossDrawer() {
    if (crossDrawer) crossDrawer.hidden = true;
    document.body.style.overflow = '';
  }

  // 6. Voucher Redemption
  async function redeemVoucher() {
    const code = (voucherCodeInput ? voucherCodeInput.value : '').trim();
    if (!code) {
      toast('נא להקליד קוד שובר');
      return;
    }

    if (redeemVoucherBtn) redeemVoucherBtn.disabled = true;
    const res = await api('/api/redeem_voucher', 'POST', { code });
    if (redeemVoucherBtn) redeemVoucherBtn.disabled = false;

    if (voucherFeedback) {
      voucherFeedback.hidden = false;
      voucherFeedback.className = `feedback-msg ${res.ok ? 'success' : 'error'}`;
      voucherFeedback.textContent = res.message || res.error || (res.ok ? 'השובר מומש בהצלחה!' : 'שגיאה במימוש');
    }

    if (res.ok) {
      if (res.credits != null) updateCreditsUI(res.credits);
      if (voucherCodeInput) voucherCodeInput.value = '';
      toast(res.message || 'הקרדיטים נוספו בהצלחה!');
    }
  }

  function openCreditsModal() {
    if (voucherFeedback) voucherFeedback.hidden = true;
    if (creditsModal) creditsModal.hidden = false;
    document.body.style.overflow = 'hidden';
  }

  function closeCreditsModal() {
    if (creditsModal) creditsModal.hidden = true;
    document.body.style.overflow = '';
  }

  // 7. Filter Sheet Controls
  function openFilterModal() {
    if (filterModal) filterModal.hidden = false;
    document.body.style.overflow = 'hidden';
  }

  function closeFilterModal() {
    if (filterModal) filterModal.hidden = true;
    document.body.style.overflow = '';
  }

  function applyFilters() {
    State.filters.first_name = ($('filterFirstName')?.value || '').trim();
    State.filters.last_name = ($('filterLastName')?.value || '').trim();
    State.filters.tz = ($('filterTz')?.value || '').trim();
    State.filters.city = ($('filterCity')?.value || '').trim();
    updateFilterBadge();
    closeFilterModal();
    performSearch(true);
  }

  function clearFilters() {
    State.filters = { first_name: '', last_name: '', tz: '', city: '' };
    if ($('filterFirstName')) $('filterFirstName').value = '';
    if ($('filterLastName')) $('filterLastName').value = '';
    if ($('filterTz')) $('filterTz').value = '';
    if ($('filterCity')) $('filterCity').value = '';
    updateFilterBadge();
    closeFilterModal();
    performSearch(true);
  }

  // Window exports for inline card onclick handlers
  window.rsCopy = copyToClipboard;
  window.rsCrossRef = openCrossReference;
  window.rsResetSession = resetSession;

  // 8. Event Listeners Setup
  function initEvents() {
    // Search input
    if (searchInput) {
      searchInput.addEventListener('input', e => {
        if (clearSearchBtn) clearSearchBtn.hidden = !e.target.value;
      });
      searchInput.addEventListener('keydown', e => {
        if (e.key === 'Enter') {
          e.preventDefault();
          performSearch(true);
          searchInput.blur();
        }
      });
    }

    if (clearSearchBtn) {
      clearSearchBtn.addEventListener('click', () => {
        if (searchInput) searchInput.value = '';
        clearSearchBtn.hidden = true;
        performSearch(true);
      });
    }

    if (executeSearchBtn) {
      executeSearchBtn.addEventListener('click', () => performSearch(true));
    }

    // Match mode buttons
    $$('.mode-btn').forEach(btn => {
      btn.addEventListener('click', () => {
        $$('.mode-btn').forEach(b => b.classList.remove('active'));
        btn.classList.add('active');
        State.mode = btn.dataset.mode || 'phrase';
        if (State.q.trim() || hasActiveFilters()) {
          performSearch(true);
        }
      });
    });

    // Quick chips
    $$('.quick-chip').forEach(chip => {
      chip.addEventListener('click', () => {
        if (searchInput) searchInput.value = chip.dataset.query;
        if (clearSearchBtn) clearSearchBtn.hidden = false;
        performSearch(true);
      });
    });

    // Bottom Navigation
    const navSearchBtn = $('navSearchBtn');
    if (navSearchBtn) {
      navSearchBtn.addEventListener('click', () => {
        window.scrollTo({ top: 0, behavior: 'smooth' });
        if (searchInput) searchInput.focus();
      });
    }

    const navCrossBtn = $('navCrossBtn');
    if (navCrossBtn) {
      navCrossBtn.addEventListener('click', () => {
        const val = searchInput?.value.trim();
        if (val) {
          openCrossReference(val, val);
        } else {
          toast('הזן תחילה שם, טלפון או ת.ז בשורת החיפוש');
          if (searchInput) searchInput.focus();
        }
      });
    }

    const navCreditsBtn = $('navCreditsBtn');
    if (navCreditsBtn) navCreditsBtn.addEventListener('click', openCreditsModal);
    if (creditBadgeBtn) creditBadgeBtn.addEventListener('click', openCreditsModal);

    // Modal close triggers
    if (closeCreditsBtn) closeCreditsBtn.addEventListener('click', closeCreditsModal);
    if (closeFilterBtn) closeFilterBtn.addEventListener('click', closeFilterModal);
    if (closeCrossDrawerBtn) closeCrossDrawerBtn.addEventListener('click', closeCrossDrawer);

    if (toggleFilterBtn) toggleFilterBtn.addEventListener('click', openFilterModal);
    if (applyFiltersBtn) applyFiltersBtn.addEventListener('click', applyFilters);
    if (clearFiltersBtn) clearFiltersBtn.addEventListener('click', clearFilters);

    if (redeemVoucherBtn) redeemVoucherBtn.addEventListener('click', redeemVoucher);
    if (voucherCodeInput) {
      voucherCodeInput.addEventListener('keydown', e => {
        if (e.key === 'Enter') redeemVoucher();
      });
    }

    // Close modals on clicking backdrop
    [filterModal, creditsModal, crossDrawer].forEach(m => {
      if (!m) return;
      m.addEventListener('click', e => {
        if (e.target === m) {
          m.hidden = true;
          document.body.style.overflow = '';
        }
      });
    });

    // Infinite Scroll via IntersectionObserver
    if (scrollSentinel && 'IntersectionObserver' in window) {
      const observer = new IntersectionObserver(entries => {
        if (entries[0].isIntersecting && State.more && !State.loading) {
          performSearch(false);
        }
      }, { rootMargin: '400px' });
      observer.observe(scrollSentinel);
    }
  }

  // =========================================================================
  // 9. 3D HORROR / CYBER-OPS INTERACTIVE ABYSS CANVAS
  // =========================================================================
  function init3DAbyssBackground() {
    const canvas = $('bg3dCanvas');
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let w = (canvas.width = window.innerWidth);
    let h = (canvas.height = window.innerHeight);
    let mouseX = 0;
    let mouseY = 0;

    window.addEventListener('resize', () => {
      w = canvas.width = window.innerWidth;
      h = canvas.height = window.innerHeight;
    });

    window.addEventListener('pointermove', e => {
      mouseX = (e.clientX / Math.max(1, w) - 0.5) * 2;
      mouseY = (e.clientY / Math.max(1, h) - 0.5) * 2;
    });

    const nodes3d = Array.from({ length: 56 }, () => ({
      x: (Math.random() - 0.5) * 1800,
      y: (Math.random() - 0.5) * 1100,
      z: Math.random() * 1200 + 100,
      vz: 0.7 + Math.random() * 1.1,
    }));

    function render3D() {
      ctx.fillStyle = '#000000';
      ctx.fillRect(0, 0, w, h);

      const cx = w / 2 + mouseX * 42;
      const cy = h * 0.48 + mouseY * 24;
      const fov = 440;

      const projected = [];
      for (const p of nodes3d) {
        p.z -= p.vz;
        if (p.z < 65) {
          p.z = 1280;
          p.x = (Math.random() - 0.5) * 1800;
          p.y = (Math.random() - 0.5) * 1100;
        }
        const scale = fov / p.z;
        const sx = cx + p.x * scale;
        const sy = cy + p.y * scale;
        if (sx >= -40 && sx <= w + 40 && sy >= -40 && sy <= h + 40) {
          projected.push({ sx, sy, scale, z: p.z });
        }
      }

      ctx.lineWidth = 0.8;
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.13)';
      for (let i = 0; i < projected.length; i++) {
        const a = projected[i];
        for (let j = i + 1; j < projected.length; j++) {
          const b = projected[j];
          const dx = a.sx - b.sx;
          const dy = a.sy - b.sy;
          if (dx * dx + dy * dy < 19000) {
            ctx.beginPath();
            ctx.moveTo(a.sx, a.sy);
            ctx.lineTo(b.sx, b.sy);
            ctx.stroke();
          }
        }
        const rad = Math.max(1.1, Math.min(3.2, a.scale * 2.8));
        ctx.fillStyle = a.z < 500 ? 'rgba(255, 255, 255, 0.95)' : 'rgba(255, 255, 255, 0.55)';
        ctx.beginPath();
        ctx.arc(a.sx, a.sy, rad, 0, Math.PI * 2);
        ctx.fill();
      }

      requestAnimationFrame(render3D);
    }
    requestAnimationFrame(render3D);
  }

  // =========================================================================
  // 9b. HALFTONE DOTTED ORBITAL LOGO SHOWCASE (60FPS MONOCHROME CENTERPIECE)
  // =========================================================================
  function initOrbitalLogoShowcase() {
    const canvas = $('orbitalLogoCanvas');
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const W = canvas.width;
    const H = canvas.height;
    const cx = W / 2;
    const cy = H / 2 - 14;

    // Pre-compute Halftone Dot-Matrix Shield + Circuit Emblem Points (Pure B&W)
    const logoDots = [];
    const step = 6;
    for (let gy = -96; gy <= 96; gy += step) {
      for (let gx = -84; gx <= 84; gx += step) {
        const ax = Math.abs(gx);
        // Shield outer boundary
        let maxHalfW = 76;
        if (gy < -52) {
          maxHalfW = 76 * (1 - (-52 - gy) / 48);
        } else if (gy > 12) {
          const p = (gy - 12) / 84;
          maxHalfW = 76 * Math.max(0, 1 - p * p);
        }
        if (ax > maxHalfW) continue;

        // Carve crisp inner circuit channels & center split (like reference shield!)
        const isBorder = (maxHalfW - ax < 11) || (gy < -52 && Math.abs(gy + 52 + (76 - ax) * 0.62) < 9);
        const isCenterPillar = ax < 7 && gy > -72 && gy < 72;
        const isLeftTrace = gx < -14 && gx > -56 && (Math.abs(gy + 26) < 5 || Math.abs(gy - 2) < 5 || Math.abs(gy - 30) < 5);
        const isRightBolt = gx > 14 && gx < 56 && (Math.abs((gx - 34) - Math.sin(gy * 0.09) * 14) < 6);
        const isNodeDot = (Math.hypot(gx + 16, gy + 26) < 7) || (Math.hypot(gx + 16, gy - 2) < 7) || (Math.hypot(gx + 16, gy - 30) < 7);

        if (isBorder || isCenterPillar || isLeftTrace || isRightBolt || isNodeDot) {
          logoDots.push({ x: gx, y: gy, phase: (gx + gy) * 0.03 });
        }
      }
    }

    // 4 Tilted 3D Elliptical Orbital Rings with Mouse Parallax & Comet Trails
    const rings = [
      { rx: 285, ry: 94, rot: -0.26, speed: 0.58, dots: 96, satAngle: 0.4 },
      { rx: 345, ry: 116, rot: 0.28, speed: -0.44, dots: 112, satAngle: 2.6 },
      { rx: 245, ry: 82, rot: 0.06, speed: 0.36, dots: 84, satAngle: 4.7 },
      { rx: 390, ry: 132, rot: -0.10, speed: 0.25, dots: 120, satAngle: 1.5 },
    ];

    let orbMx = 0;
    let orbMy = 0;
    window.addEventListener('pointermove', e => {
      orbMx = (e.clientX / Math.max(1, window.innerWidth) - 0.5) * 0.14;
      orbMy = (e.clientY / Math.max(1, window.innerHeight) - 0.5) * 0.12;
    });

    let t = 0;
    function drawOrbital() {
      const vHome = $('viewHome');
      if (vHome && vHome.hidden) {
        requestAnimationFrame(drawOrbital);
        return;
      }
      t += 0.016;
      ctx.clearRect(0, 0, W, H);

      // Subtle radial white aura behind real server logo
      const grad = ctx.createRadialGradient(cx, cy, 42, cx, cy, 275);
      grad.addColorStop(0, 'rgba(255,255,255,0.16)');
      grad.addColorStop(1, 'rgba(255,255,255,0)');
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.arc(cx, cy, 275, 0, Math.PI * 2);
      ctx.fill();

      // Expanding Concentric Radar Shockwave Rings
      for (let wIdx = 0; wIdx < 2; wIdx++) {
        const p = (t * 0.32 + wIdx * 0.5) % 1;
        const rad = 75 + p * 230;
        ctx.strokeStyle = `rgba(255,255,255,${((1 - p) * 0.24).toFixed(3)})`;
        ctx.lineWidth = 1.2;
        ctx.beginPath();
        ctx.arc(cx, cy, rad, 0, Math.PI * 2);
        ctx.stroke();
      }

      // Draw 3D Dotted Orbital Rings + Glowing Orbiting Comets with Trails
      for (const rg of rings) {
        const rot = rg.rot + orbMx;
        const ryMod = rg.ry * (1 + orbMy);
        const cosR = Math.cos(rot);
        const sinR = Math.sin(rot);
        for (let i = 0; i < rg.dots; i++) {
          const a = (i / rg.dots) * Math.PI * 2 + t * rg.speed * 0.12;
          const ex = Math.cos(a) * rg.rx;
          const ey = Math.sin(a) * ryMod;
          const px = cx + ex * cosR - ey * sinR;
          const py = cy + ex * sinR + ey * cosR;
          const depth = (Math.sin(a) + 1) * 0.5;
          ctx.fillStyle = `rgba(255,255,255,${(0.12 + depth * 0.44).toFixed(2)})`;
          ctx.fillRect(px - 1, py - 1, 2, 2);
        }

        // Comet Trail (7 fading dots behind satellite)
        const sa = rg.satAngle + t * rg.speed;
        for (let tr = 7; tr >= 1; tr--) {
          const ta = sa - tr * 0.065 * Math.sign(rg.speed);
          const tx = Math.cos(ta) * rg.rx;
          const ty = Math.sin(ta) * ryMod;
          const tpx = cx + tx * cosR - ty * sinR;
          const tpy = cy + tx * sinR + ty * cosR;
          ctx.fillStyle = `rgba(255,255,255,${((8 - tr) * 0.09).toFixed(2)})`;
          ctx.beginPath();
          ctx.arc(tpx, tpy, Math.max(1, 3.2 - tr * 0.3), 0, Math.PI * 2);
          ctx.fill();
        }

        // Satellite Glowing Head
        const sx0 = Math.cos(sa) * rg.rx;
        const sy0 = Math.sin(sa) * ryMod;
        const spx = cx + sx0 * cosR - sy0 * sinR;
        const spy = cy + sx0 * sinR + sy0 * cosR;
        const sg = ctx.createRadialGradient(spx, spy, 1, spx, spy, 20);
        sg.addColorStop(0, 'rgba(255,255,255,1)');
        sg.addColorStop(0.35, 'rgba(255,255,255,0.5)');
        sg.addColorStop(1, 'rgba(255,255,255,0)');
        ctx.fillStyle = sg;
        ctx.beginPath();
        ctx.arc(spx, spy, 20, 0, Math.PI * 2);
        ctx.fill();
      }

      // Curved Callout Leader Lines + Animated White Data Pulses
      ctx.strokeStyle = 'rgba(255,255,255,0.28)';
      ctx.lineWidth = 1.1;
      const curves = [
        [205, 118, 275, 180, 355, 205],
        [835, 118, 765, 180, 685, 205],
        [225, 420, 315, 405, 390, 345],
      ];
      curves.forEach(([x1, y1, qx, qy, x2, y2], ci) => {
        ctx.beginPath();
        ctx.moveTo(x1, y1);
        ctx.quadraticCurveTo(qx, qy, x2, y2);
        ctx.stroke();
        ctx.fillStyle = '#ffffff';
        ctx.beginPath();
        ctx.arc(x1, y1, 2.8, 0, Math.PI * 2);
        ctx.fill();

        // Moving energy pulse along quadratic curve
        const u = (t * 0.45 + ci * 0.33) % 1;
        const inv = 1 - u;
        const px = inv * inv * x2 + 2 * inv * u * qx + u * u * x1;
        const py = inv * inv * y2 + 2 * inv * u * qy + u * u * y1;
        ctx.fillStyle = 'rgba(255,255,255,0.95)';
        ctx.beginPath();
        ctx.arc(px, py, 2.5, 0, Math.PI * 2);
        ctx.fill();
      });

      requestAnimationFrame(drawOrbital);
    }
    requestAnimationFrame(drawOrbital);
  }

  // =========================================================================
  // 10. MANDATORY AUTH GATE & SECURE PREMIUM CHECKOUT
  // =========================================================================
  function initAuthAndCheckout() {
    const authGate = $('authGateOverlay');
    const dcBox = $('authDiscordBox');
    const dcOauthBtn = $('discordOauthWebBtn');
    const dcOauthTxt = $('discordOauthWebTxt');
    const dcForm = $('authDiscordForm');
    const loginForm = $('authLoginForm');
    const regForm = $('authRegisterForm');
    const dcErr = $('authDcErr');
    const loginErr = $('authLoginErr');
    const regErr = $('authRegErr');

    $$('[data-authtab]').forEach(btn => {
      btn.addEventListener('click', () => {
        $$('[data-authtab]').forEach(b => b.classList.toggle('active', b === btn));
        const mode = btn.dataset.authtab;
        if (dcBox) dcBox.hidden = mode !== 'discord';
        if (loginForm) loginForm.hidden = mode !== 'login';
        if (regForm) regForm.hidden = mode !== 'register';
      });
    });

    let dcPollTimer = null;
    if (dcOauthBtn) {
      dcOauthBtn.addEventListener('click', async () => {
        clearInterval(dcPollTimer);
        if (dcErr) { dcErr.hidden = true; dcErr.innerHTML = ''; }
        if (dcOauthTxt) dcOauthTxt.textContent = 'ממתין לאישור בדיסקורד...';
        // Open popup synchronously inside user gesture so browsers never block it!
        let popup = null;
        try { popup = window.open('about:blank', 'rs_discord_oauth', 'width=520,height=740'); } catch (_) {}
        const r = await api('/api/auth/discord/start', 'POST', {});
        if (!r || !r.ok || !r.auth_url) {
          if (popup && !popup.closed) try { popup.close(); } catch (_) {}
          if (dcOauthTxt) dcOauthTxt.textContent = 'התחבר עם דיסקורד (Discord OAuth2)';
          if (dcErr) { dcErr.textContent = r?.error || 'שגיאה בפתיחת דיסקורד'; dcErr.hidden = false; }
          return;
        }
        if (popup && !popup.closed) {
          popup.location.href = r.auth_url;
        } else {
          // Popup blocked (e.g., strict mobile browser) -> show direct clickable link immediately
          if (dcErr) {
            dcErr.innerHTML = `הדפדפן חסם חלון קופץ. <a href="${escHtml(r.auth_url)}" target="_blank" rel="noopener" style="color:#fff;text-decoration:underline;font-weight:800;">לחץ כאן לפתיחת אישור דיסקורד ↗</a>`;
            dcErr.hidden = false;
          }
        }
        let tries = 0;
        dcPollTimer = setInterval(async () => {
          tries++;
          if (tries > 40) {
            clearInterval(dcPollTimer);
            if (dcOauthTxt) dcOauthTxt.textContent = 'התחבר עם דיסקורד (Discord OAuth2)';
            if (dcErr) {
              dcErr.innerHTML = `פג זמן ההמתנה לאישור דיסקורד (שים לב: OAuth לוקאלי דורש פתיחה במחשב שבו רץ השרת, או התחברות דרך טאב "התחברות"). <a href="${escHtml(r.auth_url)}" target="_blank" rel="noopener" style="color:#fff;text-decoration:underline;">נסה שוב ↗</a>`;
              dcErr.hidden = false;
            }
            return;
          }
          const st = await api('/api/auth/discord/status?state=' + encodeURIComponent(r.state || ''), 'GET');
          if (st && st.connected && st.user) {
            clearInterval(dcPollTimer);
            if (popup && !popup.closed) try { popup.close(); } catch (_) {}
            State.authToken = st.auth_token || '';
            localStorage.setItem('rs_auth_token', State.authToken);
            updateAuthUI(st.user);
            if (dcOauthTxt) dcOauthTxt.textContent = 'התחבר עם דיסקורד (Discord OAuth2)';
            toast(`התחברת בהצלחה כדיסקורד: ${st.user.username}!`, 3500);
          } else if (st && st.error) {
            clearInterval(dcPollTimer);
            if (dcOauthTxt) dcOauthTxt.textContent = 'התחבר עם דיסקורד (Discord OAuth2)';
            if (dcErr) { dcErr.textContent = st.error; dcErr.hidden = false; }
          }
        }, 1200);
      });
    }

    if (dcForm) {
      dcForm.addEventListener('submit', async e => {
        e.preventDefault();
        if (dcErr) dcErr.hidden = true;
        const res = await api('/api/auth/discord', 'POST', {
          discord: $('dcLoginInput')?.value || '',
          admin_key: $('dcAdminKeyInput')?.value || '',
        });
        if (!res.ok) {
          if (dcErr) { dcErr.textContent = res.error || 'שגיאת התחברות לדיסקורד'; dcErr.hidden = false; }
          return;
        }
        State.authToken = res.auth_token || '';
        localStorage.setItem('rs_auth_token', State.authToken);
        updateAuthUI(res.user);
        toast(`🎮 ${res.message || 'התחברת עם דיסקורד!'}`, 3200);
      });
    }

    if (loginForm) {
      loginForm.addEventListener('submit', async e => {
        e.preventDefault();
        if (loginErr) loginErr.hidden = true;
        const res = await api('/api/auth/login', 'POST', {
          identifier: $('loginIdentifier')?.value || '',
          password: $('loginPassword')?.value || '',
        });
        if (!res.ok) {
          if (loginErr) { loginErr.textContent = res.error || 'שגיאת התחברות'; loginErr.hidden = false; }
          return;
        }
        State.authToken = res.auth_token || '';
        localStorage.setItem('rs_auth_token', State.authToken);
        updateAuthUI(res.user);
        toast(`🔓 ברוך הבא, ${res.user.username}!`);
      });
    }

    if (regForm) {
      regForm.addEventListener('submit', async e => {
        e.preventDefault();
        if (regErr) regErr.hidden = true;
        const res = await api('/api/auth/register', 'POST', {
          username: $('regUsername')?.value || '',
          email: $('regEmail')?.value || '',
          password: $('regPassword')?.value || '',
        });
        if (!res.ok) {
          if (regErr) { regErr.textContent = res.error || 'שגיאת הרשמה'; regErr.hidden = false; }
          return;
        }
        State.authToken = res.auth_token || '';
        localStorage.setItem('rs_auth_token', State.authToken);
        updateAuthUI(res.user);
        toast(`🛡️ נרשמת בהצלחה! קיבלת 2 סריקות חינם.`);
      });
    }

    const authStatusBtn = $('authStatusBtn');
    if (authStatusBtn) {
      authStatusBtn.addEventListener('click', async () => {
        if (!State.user) {
          if (authGate) authGate.hidden = false;
          return;
        }
        if (confirm(`מחובר כמפעיל: ${State.user.username}\nלהתנתק מהחשבון?`)) {
          await api('/api/auth/logout', 'POST', {});
          State.authToken = '';
          localStorage.removeItem('rs_auth_token');
          updateAuthUI(null);
          toast('התנתקת מהמערכת');
        }
      });
    }

    // Checkout Modal Controls (PayPal Live Orders API v2 + Manual Bit/Crypto)
    const coModal = $('checkoutModal');
    const closeCoBtn = $('closeCheckoutBtn');
    const coPaypalBox = $('checkoutPaypalBox');
    const coAltBox = $('checkoutAltBox');
    const coErr = $('checkoutErr');
    const ppContainer = $('paypalButtonsContainer');
    const ppStatus = $('paypalStatusMsg');
    const ppAmountLabel = $('paypalAmountLabel');
    const ppAuthNotice = $('paypalAuthNotice');
    const ppLoginBtn = $('paypalLoginFirstBtn');
    let selectedPlan = 'pro_monthly';
    let selectedPrice = 79;
    let selectedPayMethod = 'paypal';
    let ppSdkLoaded = false;
    let ppSdkLoading = null;
    let ppButtonsMounted = false;

    if (closeCoBtn && coModal) {
      const closeCo = () => {
        coModal.hidden = true;
        coModal.style.display = 'none';
        document.body.style.overflow = '';
      };
      closeCoBtn.addEventListener('click', closeCo);
      coModal.addEventListener('click', e => {
        if (e.target === coModal) closeCo();
      });
    }

    if (ppLoginBtn) {
      ppLoginBtn.addEventListener('click', () => {
        if (coModal) { coModal.hidden = true; coModal.style.display = 'none'; document.body.style.overflow = ''; }
        if (typeof openAuthModal === 'function') openAuthModal('login');
      });
    }

    function showCoError(msg) {
      if (!coErr) return;
      coErr.textContent = msg || 'שגיאה בתשלום';
      coErr.hidden = false;
    }

    async function ensurePayPalSdk() {
      if (ppSdkLoaded && window.paypal && window.paypal.Buttons) return true;
      if (ppSdkLoading) return ppSdkLoading;
      ppSdkLoading = (async () => {
        const cfg = await api('/api/paypal/config');
        if (!cfg || !cfg.enabled || !cfg.client_id) {
          if (ppStatus) ppStatus.textContent = 'PayPal לא מוגדר כרגע בשרת — בחר Bit / PayBox.';
          return false;
        }
        return await new Promise(resolve => {
          const s = document.createElement('script');
          const cur = encodeURIComponent(cfg.currency || 'ILS');
          s.src = `https://www.paypal.com/sdk/js?client-id=${encodeURIComponent(cfg.client_id)}&currency=${cur}&intent=capture&locale=he_IL`;
          s.async = true;
          s.onload = () => { ppSdkLoaded = true; resolve(true); };
          s.onerror = () => {
            if (ppStatus) ppStatus.textContent = 'לא ניתן לטעון את PayPal SDK (בדוק חיבור אינטרנט / חוסם פרסומות).';
            resolve(false);
          };
          document.head.appendChild(s);
        });
      })();
      return ppSdkLoading;
    }

    async function mountPayPalButtons() {
      if (!ppContainer) return;
      if (coErr) coErr.hidden = true;
      if (ppAmountLabel) ppAmountLabel.textContent = `₪${selectedPrice}`;

      const loggedIn = Boolean(State.user);
      if (ppAuthNotice) ppAuthNotice.style.display = loggedIn ? 'none' : 'block';
      ppContainer.style.display = loggedIn ? 'block' : 'none';
      if (!loggedIn) {
        if (ppStatus) ppStatus.textContent = '';
        return;
      }
      if (ppButtonsMounted && ppContainer.childElementCount > 0) return;

      if (ppStatus) ppStatus.textContent = 'טוען כפתורי תשלום מאובטחים של PayPal...';
      const ok = await ensurePayPalSdk();
      if (!ok || !window.paypal || !window.paypal.Buttons) return;

      ppContainer.innerHTML = '';
      ppButtonsMounted = true;
      if (ppStatus) ppStatus.textContent = 'מאובטח ע״י PayPal Checkout · פתיחה אוטומטית מיידית';

      window.paypal.Buttons({
        style: {
          layout: 'vertical',
          color: 'white',
          shape: 'rect',
          label: 'pay',
          height: 44,
        },
        createOrder: async () => {
          if (coErr) coErr.hidden = true;
          if (ppStatus) ppStatus.textContent = 'יוצר הזמנה מאובטחת מול PayPal...';
          const res = await api('/api/paypal/create_order', 'POST', { plan: selectedPlan });
          if (!res || !res.ok || !res.order_id) {
            const msg = (res && res.error) || 'שגיאה ביצירת הזמנת PayPal';
            showCoError(msg);
            if (ppStatus) ppStatus.textContent = '';
            throw new Error(msg);
          }
          if (ppStatus) ppStatus.textContent = 'השלם את התשלום בחלון PayPal...';
          return res.order_id;
        },
        onApprove: async (data) => {
          if (ppStatus) ppStatus.textContent = 'מאמת חיוב מול שרתי PayPal ופותח את ה-PRO...';
          const res = await api('/api/paypal/capture_order', 'POST', { order_id: data.orderID });
          if (!res || !res.ok) {
            showCoError((res && res.error) || 'אימות התשלום נכשל');
            if (ppStatus) ppStatus.textContent = '';
            return;
          }
          if (res.user) updateAuthUI(res.user);
          if (coModal) { coModal.hidden = true; coModal.style.display = 'none'; document.body.style.overflow = ''; }
          if (ppStatus) ppStatus.textContent = '';
          toast(`👑 ${res.message}`, 5000);
          if (State.q && State.q.trim()) {
            performSearch(true);
          }
        },
        onCancel: () => {
          if (ppStatus) ppStatus.textContent = 'התשלום בוטל — ניתן לנסות שוב בכל עת.';
        },
        onError: (err) => {
          showCoError('שגיאה בתקשורת עם PayPal — נסה שוב או בדוק שאין חוסם חלונות קופצים.');
          if (ppStatus) ppStatus.textContent = '';
          console.error('[PayPal]', err);
        },
      }).render('#paypalButtonsContainer');
    }
    window._rsMountPayPalButtons = mountPayPalButtons;

    $$('[data-plan]').forEach(card => {
      card.addEventListener('click', () => {
        $$('[data-plan]').forEach(c => c.classList.toggle('active', c === card));
        selectedPlan = card.dataset.plan;
        selectedPrice = Number(card.dataset.price || 79);
        if (ppAmountLabel) ppAmountLabel.textContent = `₪${selectedPrice}`;
      });
    });

    $$('[data-paymethod]').forEach(tab => {
      tab.addEventListener('click', () => {
        $$('[data-paymethod]').forEach(t => t.classList.toggle('active', t === tab));
        selectedPayMethod = tab.dataset.paymethod;
        if (coPaypalBox) coPaypalBox.hidden = selectedPayMethod !== 'paypal';
        if (coAltBox) coAltBox.hidden = selectedPayMethod === 'paypal';
        if (selectedPayMethod === 'paypal') mountPayPalButtons();
      });
    });

    async function completeCheckout(payload) {
      if (coErr) coErr.hidden = true;
      const res = await api('/api/checkout', 'POST', payload);
      if (!res.ok) {
        showCoError(res.error || 'התשלום נדחה');
        return;
      }
      if (res.pending) {
        const rb = $('checkoutReasonBanner');
        if (rb) {
          rb.style.borderColor = '#ffffff';
          rb.style.color = '#ffffff';
          rb.innerHTML = `<b>⏳ הזמנה ${escHtml(res.order_id)} ממתינה לאימות תשלום!</b><br>${escHtml(res.message)}<br>פנה בדיסקורד עם מספר ההזמנה או המתן לאישור האדמין.`;
        }
        toast(`⏳ הזמנה ${res.order_id} נפתחה וממתינה לאישור אדמין`, 4500);
        return;
      }
      if (res.user) updateAuthUI(res.user);
      if (coModal) { coModal.hidden = true; coModal.style.display = 'none'; document.body.style.overflow = ''; }
      toast(`👑 ${res.message}`, 4000);
      if (State.q && State.q.trim()) {
        performSearch(true);
      }
    }

    const coAltConfirmBtn = $('coAltConfirmBtn');
    if (coAltConfirmBtn) {
      coAltConfirmBtn.addEventListener('click', () => {
        completeCheckout({ plan: selectedPlan, method: selectedPayMethod });
      });
    }

    if (creditBadgeBtn) {
      creditBadgeBtn.addEventListener('click', () => {
        if (State.user && !State.user.is_premium) {
          openCheckoutModal();
        }
      });
    }
  }

  // =========================================================================
  // 11. CINEMATIC INTRO SPLASH, MULTI-VIEW TABS & SCROLL-REVEAL ANIMATIONS
  // =========================================================================
  function initSiteViewsAndScroll() {
    const splash = $('introSplash');
    if (splash) {
      const hideSplash = () => splash.classList.add('is-done');
      setTimeout(hideSplash, 1200);
      splash.addEventListener('click', hideSplash);
    }

    const vHome = $('viewHome');
    const vSearch = $('viewSearch');
    const navHome = $('navHomeBtn');
    const navSearch = $('navSearchBtn');

    function switchMainView(view) {
      const isSearch = view === 'search';
      if (vHome) vHome.hidden = isSearch;
      if (vSearch) vSearch.hidden = !isSearch;
      if (navHome) navHome.classList.toggle('active', !isSearch);
      if (navSearch) navSearch.classList.toggle('active', isSearch);
      window.scrollTo({ top: 0, behavior: 'smooth' });
      if (isSearch && searchInput) {
        setTimeout(() => searchInput.focus(), 160);
      }
    }
    window.rsSwitchView = switchMainView;

    if (navHome) navHome.addEventListener('click', () => switchMainView('home'));
    if (navSearch) navSearch.addEventListener('click', () => switchMainView('search'));
    const brandHome = $('brandHomeTrigger');
    if (brandHome) brandHome.addEventListener('click', () => switchMainView('home'));
    const heroGo = $('heroGoSearchBtn');
    if (heroGo) heroGo.addEventListener('click', () => switchMainView('search'));
    $$('[data-go-search]').forEach(b => b.addEventListener('click', () => switchMainView('search')));

    // Scroll Progress Laser Beam
    const progBar = $('scrollProgressBar');
    if (progBar) {
      window.addEventListener('scroll', () => {
        const docH = Math.max(1, document.documentElement.scrollHeight - window.innerHeight);
        const pct = Math.min(100, Math.max(0, (window.scrollY / docH) * 100));
        progBar.style.width = `${pct.toFixed(1)}%`;
      }, { passive: true });
    }

    // Cursor-Tracking White Spotlight on Cards
    document.addEventListener('pointermove', e => {
      const card = e.target.closest('.land-card, .land-step, .land-tier-card, .soc-kpi-tile');
      if (!card) return;
      const r = card.getBoundingClientRect();
      card.style.setProperty('--mx', `${(e.clientX - r.left).toFixed(0)}px`);
      card.style.setProperty('--my', `${(e.clientY - r.top).toFixed(0)}px`);
    }, { passive: true });

    // Cyber-Decode Title Scramble Reveal right after Intro
    const bcTitle = document.querySelector('.orb-c-bc .orb-big');
    if (bcTitle) {
      const targetTxt = 'REDSINT ISRAEL';
      const chars = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789#$%';
      setTimeout(() => {
        let frame = 0;
        const iv = setInterval(() => {
          frame++;
          bcTitle.textContent = targetTxt.split('').map((ch, idx) => {
            if (ch === ' ') return ' ';
            if (idx < frame / 2) return ch;
            return chars[Math.floor(Math.random() * chars.length)];
          }).join('');
          if (frame >= targetTxt.length * 2 + 2) {
            bcTitle.textContent = targetTxt;
            clearInterval(iv);
          }
        }, 32);
      }, 1250);
    }

    // Scroll-Reveal Observer
    const revEls = $$('.scroll-reveal');
    if ('IntersectionObserver' in window && revEls.length) {
      const io = new IntersectionObserver(entries => {
        entries.forEach(en => {
          if (en.isIntersecting) {
            en.target.classList.add('is-visible');
            io.unobserve(en.target);
          }
        });
      }, { threshold: 0.12 });
      revEls.forEach(el => io.observe(el));
    } else {
      revEls.forEach(el => el.classList.add('is-visible'));
    }
  }

  // =========================================================================
  // TACTICAL SEARCH DECK, RECENT SEARCHES, CTRL+K SHORTCUT & GH-PAGES BRIDGE
  // =========================================================================
  function initSearchDeckAndShortcuts() {
    // 1. Automatic remote backend bridge when hosted on GitHub Pages (zero ?api= needed!)
    try {
      const qsApi = new URLSearchParams(window.location.search).get('api');
      if (qsApi && /^https?:\/\//i.test(qsApi)) {
        localStorage.setItem('rs_api_base', qsApi.replace(/\/+$/, ''));
      }
      const defaultGhApi = window.location.hostname.endsWith('github.io')
        ? 'https://socket-newspapers-allows-occasions.trycloudflare.com'
        : '';
      const apiBase = (window.REDSINT_API_BASE || localStorage.getItem('rs_api_base') || defaultGhApi).replace(/\/+$/, '');
      if (apiBase && !window.__rsFetchPatched) {
        window.__rsFetchPatched = true;
        const _origFetch = window.fetch.bind(window);
        window.fetch = (input, init) => {
          if (typeof input === 'string' && input.startsWith('/api/')) {
            return _origFetch(apiBase + input, init);
          }
          return _origFetch(input, init);
        };
      }
    } catch (_) {}

    // 2. Interactive Query Mode Cards in #homePlaceholder
    const inp = $('searchInput');
    $$('.deck-mode-card').forEach(btn => {
      btn.addEventListener('click', () => {
        if (!inp) return;
        const hint = btn.getAttribute('data-mode-hint');
        if (hint) inp.placeholder = hint;
        $$('.deck-mode-card').forEach(b => b.classList.remove('active'));
        btn.classList.add('active');
        inp.focus();
        const bar = inp.closest('.tactical-search-bar');
        if (bar) {
          bar.classList.remove('search-flash');
          void bar.offsetWidth;
          bar.classList.add('search-flash');
        }
      });
    });

    // 3. Recent Searches Chips (localStorage)
    const RECENT_KEY = 'rs_recent_queries_v1';
    const recentBar = $('recentSearchesBar');
    function loadRecent() {
      try {
        const arr = JSON.parse(localStorage.getItem(RECENT_KEY) || '[]');
        return Array.isArray(arr) ? arr.slice(0, 6) : [];
      } catch (_) { return []; }
    }
    function renderRecent() {
      if (!recentBar) return;
      const items = loadRecent();
      if (!items.length) { recentBar.hidden = true; return; }
      recentBar.hidden = false;
      recentBar.innerHTML = `<span class="rs-recent-lbl mono">RECENT:</span>` +
        items.map(q => `<button type="button" class="rs-recent-chip mono" data-rq="${escHtml(q)}">${escHtml(q)}</button>`).join('') +
        `<button type="button" class="rs-recent-clear" title="נקה היסטוריה">✕</button>`;
      recentBar.querySelectorAll('[data-rq]').forEach(ch => {
        ch.addEventListener('click', () => {
          if (!inp) return;
          inp.value = ch.getAttribute('data-rq') || '';
          const execBtn = $('executeSearchBtn');
          if (execBtn) execBtn.click();
        });
      });
      const clr = recentBar.querySelector('.rs-recent-clear');
      if (clr) {
        clr.addEventListener('click', () => {
          localStorage.removeItem(RECENT_KEY);
          renderRecent();
        });
      }
    }
    function pushRecent(q) {
      const clean = String(q || '').trim();
      if (clean.length < 2) return;
      const next = [clean, ...loadRecent().filter(x => x !== clean)].slice(0, 6);
      try { localStorage.setItem(RECENT_KEY, JSON.stringify(next)); } catch (_) {}
      renderRecent();
    }
    const execBtn = $('executeSearchBtn');
    if (execBtn && inp) {
      execBtn.addEventListener('click', () => pushRecent(inp.value));
      inp.addEventListener('keydown', e => {
        if (e.key === 'Enter') pushRecent(inp.value);
      });
    }
    renderRecent();
  }

  // =========================================================================
  // LIVE HOME GRAPH SIMULATOR, TELEMETRY STREAM, REDSINT LABS & MICRO-FX
  // =========================================================================
  function initHomeGraphDemo() {
    const cv = $('homeGraphDemoCanvas');
    if (!cv || !cv.getContext) return;
    const ctx = cv.getContext('2d');
    const readout = $('lgdHoverReadout');
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    let W = 760, H = 360;

    function resize() {
      const rect = cv.getBoundingClientRect();
      W = Math.max(320, Math.round(rect.width || 760));
      H = Math.max(260, Math.round(rect.height || 360));
      cv.width = W * dpr;
      cv.height = H * dpr;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    }
    resize();
    window.addEventListener('resize', resize);

    const defs = [
      { id: 'TARGET', rx: 0.50, ry: 0.50, r: 11, meta: 'PRIMARY SNOWFLAKE // 100% MATCH' },
      { id: 'PC-HOST', rx: 0.28, ry: 0.28, r: 7, meta: 'WIN11 WORKSTATION // HWID LINKED' },
      { id: 'IP-NODE', rx: 0.20, ry: 0.58, r: 7, meta: 'PUBLIC IPV4 // ISP CORRELATED' },
      { id: 'DISCORD', rx: 0.72, ry: 0.26, r: 8, meta: 'OAUTH2 VERIFIED // 14 SERVERS' },
      { id: 'STEAM', rx: 0.80, ry: 0.52, r: 7, meta: 'VERIFIED SIGNAL // 64-BIT ID' },
      { id: 'GMAIL', rx: 0.66, ry: 0.78, r: 7, meta: 'EMAIL IDENTITY // 4 BREACHES' },
      { id: 'REUSE-HUB', rx: 0.36, ry: 0.80, r: 8, meta: 'SHARED PASSWORD // 6 PLATFORMS' },
      { id: 'COOKIES', rx: 0.14, ry: 0.34, r: 6, meta: 'ACTIVE SESSIONS // 28 TOKENS' },
      { id: 'GITHUB', rx: 0.88, ry: 0.30, r: 6, meta: 'DEV ACCOUNT // EMAIL MATCH' },
      { id: 'PHONE', rx: 0.50, ry: 0.18, r: 7, meta: 'REGISTRY LINK // +972 VERIFIED' },
      { id: 'TELEGRAM', rx: 0.86, ry: 0.76, r: 6, meta: 'HANDLE MATCH // CROSS-REF' },
      { id: 'ZIP-VAULT', rx: 0.16, ry: 0.80, r: 6, meta: '32-FILE ORGANIZED ARCHIVE' },
    ];
    const links = [
      [0,1],[0,2],[0,3],[0,4],[0,5],[0,6],[0,9],
      [1,7],[1,2],[2,11],[3,8],[3,9],[4,8],[4,10],[5,6],[5,10],[6,11],[6,2]
    ];
    const nodes = defs.map((d, i) => ({
      ...d,
      phase: i * 0.73,
      ox: 0, oy: 0,
      x: d.rx * W, y: d.ry * H,
    }));
    const mouse = { x: -999, y: -999, active: false };
    cv.addEventListener('pointermove', e => {
      const r = cv.getBoundingClientRect();
      mouse.x = e.clientX - r.left;
      mouse.y = e.clientY - r.top;
      mouse.active = true;
    });
    cv.addEventListener('pointerleave', () => {
      mouse.active = false;
      if (readout) readout.textContent = 'HOVER NODE TO INSPECT';
    });

    let t = 0;
    function frame() {
      const homeView = $('viewHome');
      if (homeView && homeView.hidden) {
        requestAnimationFrame(frame);
        return;
      }
      t += 0.016;
      ctx.clearRect(0, 0, W, H);

      // Subtle monochrome dot matrix background
      ctx.fillStyle = 'rgba(255,255,255,0.09)';
      for (let gx = 20; gx < W; gx += 28) {
        for (let gy = 20; gy < H; gy += 28) {
          ctx.fillRect(gx, gy, 1.2, 1.2);
        }
      }

      // Update node positions with smooth orbital drift + mouse magnetism
      let hovered = -1;
      nodes.forEach((n, idx) => {
        const bx = n.rx * W + Math.cos(t * 0.8 + n.phase) * (idx === 0 ? 4 : 11);
        const by = n.ry * H + Math.sin(t * 0.95 + n.phase) * (idx === 0 ? 4 : 9);
        if (mouse.active) {
          const dx = mouse.x - bx;
          const dy = mouse.y - by;
          const dist = Math.hypot(dx, dy);
          if (dist < 130 && dist > 1) {
            const pull = (1 - dist / 130) * 14;
            n.ox += ((dx / dist) * pull - n.ox) * 0.12;
            n.oy += ((dy / dist) * pull - n.oy) * 0.12;
          } else {
            n.ox *= 0.9;
            n.oy *= 0.9;
          }
          if (dist < 24) hovered = idx;
        } else {
          n.ox *= 0.9;
          n.oy *= 0.9;
        }
        n.x = bx + n.ox;
        n.y = by + n.oy;
      });

      if (readout && hovered >= 0) {
        readout.textContent = `${nodes[hovered].id} // ${nodes[hovered].meta}`;
      }

      // Draw connecting vectors + traveling white data packets
      links.forEach(([aIdx, bIdx], lIdx) => {
        const a = nodes[aIdx], b = nodes[bIdx];
        const isHi = hovered === aIdx || hovered === bIdx;
        ctx.beginPath();
        ctx.moveTo(a.x, a.y);
        ctx.lineTo(b.x, b.y);
        ctx.strokeStyle = isHi ? 'rgba(255,255,255,0.78)' : 'rgba(255,255,255,0.18)';
        ctx.lineWidth = isHi ? 1.8 : 1;
        ctx.stroke();

        // Traveling energy pulse dot
        const prog = (t * 0.42 + lIdx * 0.19) % 1;
        const px = a.x + (b.x - a.x) * prog;
        const py = a.y + (b.y - a.y) * prog;
        ctx.beginPath();
        ctx.arc(px, py, isHi ? 2.6 : 1.7, 0, Math.PI * 2);
        ctx.fillStyle = isHi ? '#ffffff' : 'rgba(255,255,255,0.65)';
        ctx.fill();
      });

      // Draw nodes + labels
      nodes.forEach((n, idx) => {
        const isHi = hovered === idx || idx === 0;
        if (isHi) {
          ctx.beginPath();
          ctx.arc(n.x, n.y, n.r + 7 + Math.sin(t * 4) * 2, 0, Math.PI * 2);
          ctx.strokeStyle = 'rgba(255,255,255,0.32)';
          ctx.lineWidth = 1;
          ctx.stroke();
        }
        ctx.beginPath();
        ctx.arc(n.x, n.y, n.r, 0, Math.PI * 2);
        ctx.fillStyle = idx === 0 || hovered === idx ? '#ffffff' : '#0a0a0d';
        ctx.fill();
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = idx === 0 ? 2 : 1.4;
        ctx.stroke();

        ctx.font = '700 10px "JetBrains Mono", monospace';
        ctx.fillStyle = isHi ? '#ffffff' : 'rgba(255,255,255,0.72)';
        ctx.textAlign = 'center';
        ctx.fillText(n.id, n.x, n.y + n.r + 14);
      });

      requestAnimationFrame(frame);
    }
    requestAnimationFrame(frame);
  }

  function initLiveTelemetryTerminal() {
    const feed = $('liveTerminalFeed');
    const pingEl = $('ltbPing');
    if (!feed) return;
    const events = [
      ['SYNC', '58,188,369 records verified across 12 SQLite vaults'],
      ['AUTH', 'Zero-Trust IP & device fingerprint guard active'],
      ['GRAPH', 'Multi-hop layout engine calibrated (2200x1400 · 60FPS)'],
      ['OAUTH', 'Discord OAuth2 one-time state nonce protection ON'],
      ['CRYPTO', 'PBKDF2-HMAC-SHA256 120k iterations verified'],
      ['EXPORT', 'ZIP archive builder ready (32-file platform tree)'],
      ['LABS', 'REDSINT Desktop Pro v3.0 & Watchtower syncing'],
      ['SHIELD', 'CORS allowlist + HSTS + 1MB payload cap enforced'],
    ];
    let idx = 0;
    function pushLine() {
      const [tag, msg] = events[idx % events.length];
      idx++;
      const now = new Date();
      const ts = now.toTimeString().slice(0, 8);
      const line = document.createElement('div');
      line.className = 'ltb-line';
      line.innerHTML = `<span class="ltb-ts">${ts}</span> <span class="ltb-tag">[${tag}]</span> <span class="ltb-msg">${msg}</span>`;
      feed.appendChild(line);
      while (feed.children.length > 7) feed.removeChild(feed.firstChild);
      if (pingEl) pingEl.textContent = `${11 + Math.floor(Math.random() * 8)}ms`;
    }
    for (let i = 0; i < 5; i++) pushLine();
    setInterval(pushLine, 2400);
  }

  function initLabsAndMicroAnimations() {
    // 1. Top Nav "תוכנות בקרוב" smooth scroll
    const navLabs = $('navLabsBtn');
    if (navLabs) {
      navLabs.addEventListener('click', () => {
        const homeBtn = $('navHomeBtn');
        if (homeBtn) homeBtn.click();
        setTimeout(() => {
          const sec = $('labsRoadmapSection');
          if (sec) sec.scrollIntoView({ behavior: 'smooth', block: 'start' });
        }, 60);
      });
    }

    // 2. REDSINT LABS interactive waitlist buttons (persisted in localStorage)
    const WL_KEY = 'rs_labs_waitlist_v1';
    let saved = [];
    try { saved = JSON.parse(localStorage.getItem(WL_KEY) || '[]'); } catch (_) { saved = []; }
    if (!Array.isArray(saved)) saved = [];
    $$('[data-lab-notify]').forEach(btn => {
      const id = btn.getAttribute('data-lab-notify');
      const applyState = on => {
        btn.classList.toggle('is-joined', on);
        btn.textContent = on ? '✓ נרשמת לעדכון השקה' : '◈ עדכן אותי בהשקה';
      };
      applyState(saved.includes(id));
      btn.addEventListener('click', () => {
        const has = saved.includes(id);
        saved = has ? saved.filter(x => x !== id) : [...saved, id];
        try { localStorage.setItem(WL_KEY, JSON.stringify(saved)); } catch (_) {}
        applyState(!has);
        toast(!has ? 'נרשמת בהצלחה לרשימת ההשקה של REDSINT LABS!' : 'הוסרת מרשימת העדכונים למוצר זה');
      });
    });

    // 3. Subtle 3D Micro-Tilt on REDSINT LABS cards (desktop pointer)
    if (window.matchMedia('(pointer: fine)').matches) {
      $$('[data-tilt-card="1"]').forEach(card => {
        card.addEventListener('pointermove', e => {
          const r = card.getBoundingClientRect();
          const px = (e.clientX - r.left) / r.width - 0.5;
          const py = (e.clientY - r.top) / r.height - 0.5;
          card.style.transform = `perspective(900px) rotateY(${(px * 7).toFixed(2)}deg) rotateX(${(-py * 7).toFixed(2)}deg) translateY(-4px)`;
        });
        card.addEventListener('pointerleave', () => {
          card.style.transform = '';
        });
      });

      // 4. Magnetic Pull on Hero CTA buttons
      $$('.hero-cta-row .btn-mono-primary, .hero-cta-row .btn-mono-ghost').forEach(btn => {
        btn.addEventListener('pointermove', e => {
          const r = btn.getBoundingClientRect();
          const dx = (e.clientX - (r.left + r.width / 2)) * 0.14;
          const dy = (e.clientY - (r.top + r.height / 2)) * 0.18;
          btn.style.transform = `translate3d(${dx.toFixed(1)}px, ${dy.toFixed(1)}px, 0)`;
        });
        btn.addEventListener('pointerleave', () => {
          btn.style.transform = '';
        });
      });
    }

    // 5. Floating Back-to-Top Button
    const topBtn = $('scrollTopBtn');
    if (topBtn) {
      window.addEventListener('scroll', () => {
        topBtn.hidden = window.scrollY < 420;
      }, { passive: true });
      topBtn.addEventListener('click', () => {
        window.scrollTo({ top: 0, behavior: 'smooth' });
      });
    }

    // 6. REDSINT MOBILE COMPANION (PWA Service Worker + Native Install Prompt)
    let deferredPwaPrompt = null;
    if ('serviceWorker' in navigator && location.protocol.startsWith('http')) {
      navigator.serviceWorker.register('sw.js').catch(() => {});
    }
    window.addEventListener('beforeinstallprompt', e => {
      e.preventDefault();
      deferredPwaPrompt = e;
    });

    // 7. REDSINT LABS Interactive Tools Modal (Vault Shield, Watchtower, PWA, Discord Bot, Desktop Pro)
    const labsModal = $('labsToolModal');
    const labsTitle = $('labsModalTitle');
    const labsSub = $('labsModalSub');
    const labsBody = $('labsModalBody');
    const closeLabsBtn = $('closeLabsModalBtn');
    function closeLabsModal() {
      if (labsModal) labsModal.hidden = true;
      document.body.style.overflow = '';
    }
    if (closeLabsBtn) closeLabsBtn.addEventListener('click', closeLabsModal);
    if (labsModal) labsModal.addEventListener('click', e => { if (e.target === labsModal) closeLabsModal(); });

    async function renderWatchtowerUI() {
      if (!labsBody) return;
      labsBody.innerHTML = `<div class="mono" style="text-align:center;padding:24px;color:#a1a1aa;">טוען יעדי Watchtower...</div>`;
      const data = await api('/api/labs/watchtower', 'POST', { action: 'list' });
      if (!data || !data.ok) {
        labsBody.innerHTML = `<div style="padding:18px;text-align:center;color:#d4d4d8;">${escHtml(data?.error || 'יש להתחבר לחשבון כדי להפעיל את REDSINT WATCHTOWER.')}</div>`;
        return;
      }
      const watches = data.watches || [];
      const alerts = data.alerts || [];
      labsBody.innerHTML = `
        <form id="wtAddForm" class="auth-form" style="margin-bottom:16px;">
          <label class="form-label">
            <span>יעד לניטור 24/7 (Snowflake ID, אימייל או שם משתמש)</span>
            <input id="wtTargetInp" type="text" class="input-field mono" placeholder="1252487803686617169 / user@mail.com" dir="ltr" required>
          </label>
          <label class="form-label">
            <span>Discord Webhook להתראות אוטומטיות (אופציונלי)</span>
            <input id="wtWebhookInp" type="url" class="input-field mono" placeholder="https://discord.com/api/webhooks/..." dir="ltr">
          </label>
          <button type="submit" class="btn-redsint-search" style="width:100%;"><span class="rs-btn-main">＋ הוסף יעד לניטור Watchtower</span></button>
        </form>
        <div class="mono" style="font-size:11px;color:#a1a1aa;margin-bottom:8px;">WATCHED TARGETS (${watches.length})</div>
        <div style="display:flex;flex-direction:column;gap:8px;max-height:220px;overflow-y:auto;">
          ${watches.length ? watches.map(w => `
            <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;padding:10px 12px;border-radius:10px;background:#0a0a0d;border:1px solid rgba(255,255,255,.12);">
              <div>
                <div class="mono" style="font-weight:800;color:#fff;">${escHtml(w.target)}</div>
                <small style="color:#a1a1aa;">ממצאים אחרונים: ${Number(w.last_count || 0)}</small>
              </div>
              <div style="display:flex;gap:6px;">
                <button type="button" class="graph-ctl-btn" data-wt-check="${w.id}">סרוק עכשיו</button>
                <button type="button" class="graph-ctl-btn" data-wt-del="${w.id}">✕</button>
              </div>
            </div>
          `).join('') : '<div style="color:#71717a;font-size:13px;">עדיין לא נוספו יעדים לניטור.</div>'}
        </div>
        ${alerts.length ? `
          <div class="mono" style="font-size:11px;color:#a1a1aa;margin:14px 0 6px;">RECENT ALERTS (${alerts.length})</div>
          <div style="display:flex;flex-direction:column;gap:6px;max-height:130px;overflow-y:auto;font-size:12px;">
            ${alerts.slice(0, 8).map(a => `<div style="padding:7px 10px;border-radius:8px;background:rgba(255,255,255,.03);border:1px solid rgba(255,255,255,.08);color:#d4d4d8;">${escHtml(a.message)}</div>`).join('')}
          </div>
        ` : ''}
      `;
      const addForm = $('wtAddForm');
      if (addForm) {
        addForm.addEventListener('submit', async e => {
          e.preventDefault();
          const res = await api('/api/labs/watchtower', 'POST', {
            action: 'add',
            target: $('wtTargetInp')?.value || '',
            webhook_url: $('wtWebhookInp')?.value || '',
          });
          toast(res?.message || res?.error || 'בוצע');
          renderWatchtowerUI();
        });
      }
      labsBody.querySelectorAll('[data-wt-check]').forEach(b => {
        b.addEventListener('click', async () => {
          b.textContent = 'סורק...';
          const res = await api('/api/labs/watchtower', 'POST', { action: 'check', watch_id: Number(b.dataset.wtCheck) });
          toast(res?.message || 'סריקה הושלמה');
          renderWatchtowerUI();
        });
      });
      labsBody.querySelectorAll('[data-wt-del]').forEach(b => {
        b.addEventListener('click', async () => {
          await api('/api/labs/watchtower', 'POST', { action: 'delete', watch_id: Number(b.dataset.wtDel) });
          toast('היעד הוסר מהניטור');
          renderWatchtowerUI();
        });
      });
    }

    $$('[data-open-lab]').forEach(btn => {
      btn.addEventListener('click', async () => {
        const tool = btn.getAttribute('data-open-lab');
        if (tool === 'pwa') {
          if (deferredPwaPrompt) {
            deferredPwaPrompt.prompt();
            await deferredPwaPrompt.userChoice;
            deferredPwaPrompt = null;
            return;
          }
          if (labsModal && labsBody) {
            labsTitle.textContent = 'REDSINT MOBILE COMPANION (PWA)';
            labsSub.textContent = 'iOS & ANDROID OLED STANDALONE APP';
            labsBody.innerHTML = `
              <div style="display:flex;flex-direction:column;gap:12px;font-size:13.5px;line-height:1.7;color:#d4d4d8;">
                <p style="margin:0;">האתר מוכן עם <code>manifest.json</code> ו-<code>Service Worker</code> מלאים להתקנה כאפליקציה עצמאית בטלפון:</p>
                <div style="padding:14px;border-radius:12px;background:#0a0a0d;border:1px solid rgba(255,255,255,.14);">
                  <b style="color:#fff;">📱 ב-iPhone (Safari):</b><br>
                  לחץ על כפתור השיתוף <b>↑</b> למטה ← בחר <b>"הוסף למסך הבית" (Add to Home Screen)</b>.
                </div>
                <div style="padding:14px;border-radius:12px;background:#0a0a0d;border:1px solid rgba(255,255,255,.14);">
                  <b style="color:#fff;">🤖 ב-Android (Chrome):</b><br>
                  לחץ על 3 הנקודות <b>⋮</b> למעלה ← בחר <b>"התקן אפליקציה" (Install App)</b>.
                </div>
              </div>
            `;
            labsModal.hidden = false;
            document.body.style.overflow = 'hidden';
          }
          return;
        }
        if (!labsModal || !labsBody) return;
        labsModal.hidden = false;
        document.body.style.overflow = 'hidden';

        if (tool === 'vault_shield') {
          labsTitle.textContent = 'REDSINT VAULT SHIELD';
          labsSub.textContent = 'K-ANONYMITY PASSWORD & BREACH AUDITOR';
          labsBody.innerHTML = `
            <form id="vsForm" class="auth-form">
              <label class="form-label">
                <span>הזן סיסמה לבדיקת חוזק ודליפות (פרטי לגמרי — רק 5 תווי SHA-1 נבדקים)</span>
                <input id="vsPwInput" type="password" class="input-field mono" placeholder="הקלד סיסמה לבדיקה..." dir="ltr" required>
              </label>
              <button type="submit" class="btn-redsint-search" style="width:100%;"><span class="rs-btn-main">◈ בדוק חוסן ודליפות עכשיו</span></button>
            </form>
            <div id="vsOut" style="margin-top:16px;"></div>
          `;
          $('vsForm')?.addEventListener('submit', async e => {
            e.preventDefault();
            const out = $('vsOut');
            if (out) out.innerHTML = '<div class="mono" style="color:#a1a1aa;">בודק אנטרופיה ודליפות k-Anonymity...</div>';
            const res = await api('/api/labs/vault_shield', 'POST', { password: $('vsPwInput')?.value || '', check_breach: true });
            if (!res || !res.ok) {
              if (out) out.innerHTML = `<div style="color:#d4d4d8;">${escHtml(res?.error || 'שגיאה בבדיקה')}</div>`;
              return;
            }
            if (out) {
              out.innerHTML = `
                <div style="padding:16px;border-radius:14px;background:#0a0a0d;border:1px solid rgba(255,255,255,.22);">
                  <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:10px;">
                    <span class="mono" style="font-size:12px;color:#a1a1aa;">CYBER RESILIENCE SCORE</span>
                    <span class="mono" style="background:#fff;color:#000;padding:3px 10px;border-radius:999px;font-weight:900;">${escHtml(res.grade)} · ${res.score}/100</span>
                  </div>
                  <div class="lab-progress-bar" style="margin-bottom:12px;"><span style="width:${res.score}%"></span></div>
                  <div class="mono" style="display:grid;grid-template-columns:repeat(3,1fr);gap:8px;font-size:11.5px;margin-bottom:12px;text-align:center;">
                    <div style="padding:8px;border-radius:8px;background:rgba(255,255,255,.04);">אנטרופיה<br><b style="color:#fff;">${res.entropy_bits} bits</b></div>
                    <div style="padding:8px;border-radius:8px;background:rgba(255,255,255,.04);">זמן פיצוח<br><b style="color:#fff;">${escHtml(res.crack_estimate)}</b></div>
                    <div style="padding:8px;border-radius:8px;background:rgba(255,255,255,.04);">דליפות<br><b style="color:#fff;">${Number(res.breach_count || 0).toLocaleString()}</b></div>
                  </div>
                  <ul style="margin:0;padding-right:18px;font-size:13px;color:#d4d4d8;line-height:1.7;">
                    ${(res.warnings || []).map(w => `<li>${escHtml(w)}</li>`).join('')}
                  </ul>
                </div>
              `;
            }
          });
        } else if (tool === 'watchtower') {
          labsTitle.textContent = 'REDSINT WATCHTOWER';
          labsSub.textContent = '24/7 TARGET & EXPOSURE MONITOR';
          await renderWatchtowerUI();
        } else if (tool === 'discord_bot') {
          labsTitle.textContent = 'REDSINT BOT FOR DISCORD';
          labsSub.textContent = 'SLASH COMMANDS // labs/discord_bot.py';
          labsBody.innerHTML = `
            <div style="display:flex;flex-direction:column;gap:12px;font-size:13.5px;color:#d4d4d8;line-height:1.7;">
              <p style="margin:0;">הבוט בנוי ומוכן להרצה בתיקיית הפרויקט עם פקודות <code>/status</code>, <code>/shield</code> ו-<code>/watch</code>:</p>
              <pre class="mono" dir="ltr" style="background:#0a0a0d;border:1px solid rgba(255,255,255,.16);padding:14px;border-radius:12px;font-size:12px;overflow-x:auto;color:#fff;">pip install discord.py
set REDSINT_DISCORD_BOT_TOKEN=YOUR_BOT_TOKEN
labs\\Start_Discord_Bot.bat</pre>
            </div>
          `;
        } else if (tool === 'desktop_pro') {
          labsTitle.textContent = 'REDSINT DESKTOP PRO v3.0';
          labsSub.textContent = 'NATIVE WINDOWS APP // labs/desktop_pro.py';
          labsBody.innerHTML = `
            <div style="display:flex;flex-direction:column;gap:12px;font-size:13.5px;color:#d4d4d8;line-height:1.7;">
              <p style="margin:0;">אפליקציית שולחן העבודה מרימה אוטומטית את המנוע המקומי ופותחת חלון Windows ייעודי ללא שורת דפדפן:</p>
              <pre class="mono" dir="ltr" style="background:#0a0a0d;border:1px solid rgba(255,255,255,.16);padding:14px;border-radius:12px;font-size:12px;overflow-x:auto;color:#fff;">labs\\Launch_Desktop_Pro.bat</pre>
            </div>
          `;
        }
      });
    });
    // 8. PREMIUM PRO TOOLKIT & REDSINT CODE AI STUDIO
    const navPro = $('navProToolsBtn');
    const viewPro = $('viewProTools');
    const viewHomeEl = $('viewHome');
    const viewSearchEl = $('viewSearch');
    if (navPro && viewPro) {
      navPro.addEventListener('click', () => {
        if (viewHomeEl) viewHomeEl.hidden = true;
        if (viewSearchEl) viewSearchEl.hidden = true;
        viewPro.hidden = false;
        $$('.top-nav-tab').forEach(t => t.classList.remove('active'));
        navPro.classList.add('active');
        const lockBan = $('proLockBanner');
        if (lockBan) lockBan.hidden = Boolean(State.user && (State.user.is_premium || State.user.is_admin));
        window.scrollTo({ top: 0, behavior: 'smooth' });
      });
      [$('navHomeBtn'), $('navSearchBtn')].forEach(b => {
        if (b) b.addEventListener('click', () => { viewPro.hidden = true; });
      });
    }

    $$('[data-protool]').forEach(btn => {
      btn.addEventListener('click', () => {
        $$('[data-protool]').forEach(b => b.classList.toggle('active', b === btn));
        const key = btn.dataset.protool;
        $$('.pro-tool-panel').forEach(p => { p.hidden = p.id !== 'pt-' + key; });
      });
    });

    function formatAiReply(text) {
      const safe = escHtml(String(text || ''));
      return safe.replace(/```([a-zA-Z0-9_+-]*)\n([\s\S]*?)```/g, (_, lang, code) => {
        const id = 'cb_' + Math.random().toString(36).slice(2, 8);
        return `<div class="pro-code-block"><div class="pro-code-head mono"><span>${lang || 'code'}</span><button type="button" class="pro-chip mono" onclick="navigator.clipboard.writeText(document.getElementById('${id}').textContent);this.textContent='✓ הועתק'">העתק קוד</button></div><pre class="mono" id="${id}">${code}</pre></div>`;
      }).replace(/\*\*(.+?)\*\*/g, '<b>$1</b>').replace(/\n/g, '<br>');
    }

    $$('[data-ai-prompt]').forEach(ch => {
      ch.addEventListener('click', () => {
        const inp = $('proAiInput');
        if (inp) { inp.value = ch.dataset.aiPrompt || ''; inp.focus(); }
      });
    });

    $('proAiForm')?.addEventListener('submit', async e => {
      e.preventDefault();
      const inp = $('proAiInput'), feed = $('proAiFeed'), prov = $('proAiProvider');
      const prompt = (inp?.value || '').trim();
      if (!prompt || !feed) return;
      inp.value = '';
      feed.insertAdjacentHTML('beforeend', `<div class="pro-ai-msg user">${escHtml(prompt)}</div>`);
      const waitEl = document.createElement('div');
      waitEl.className = 'pro-ai-msg bot mono';
      waitEl.textContent = 'REDSINT CODE AI // GENERATING...';
      feed.appendChild(waitEl);
      feed.scrollTop = feed.scrollHeight;

      const r = await api('/api/pro/code_ai', 'POST', { prompt, lang: $('proAiLang')?.value || 'python' });
      if (r && r.ok && r.reply) {
        if (prov) prov.textContent = r.provider || 'ONLINE';
        const tm = $('proAiTokenMeter');
        if (tm && r.ai_tokens_remaining !== undefined) {
          tm.textContent = r.ai_tokens_remaining >= 999999 ? 'TOKENS: ∞ (ADMIN)' : `TOKENS: ${Number(r.ai_tokens_remaining).toLocaleString()}`;
        }
        const uInfo = r.usage ? ` · ${r.usage.input_tokens} in / ${r.usage.output_tokens} out (${r.usage.total_tokens} tok)` : '';
        waitEl.className = 'pro-ai-msg bot';
        waitEl.innerHTML = `<div class="mono" style="font-size:10px;color:#a1a1aa;margin-bottom:5px;">${escHtml(r.provider || 'REDSINT CODE AI')}${escHtml(uInfo)}</div><div>${formatAiReply(r.reply)}</div>`;
      } else {
        waitEl.className = 'pro-ai-msg bot';
        waitEl.innerHTML = `<div>${escHtml(r?.error || 'נדרש מנוי REDSINT PREMIUM כדי להפעיל את REDSINT CODE AI.')}</div>` +
          (r?.need_premium ? `<button type="button" class="btn-mono-primary" data-open-checkout="1" style="margin-top:10px;padding:7px 16px;font-size:12px;">שדרג ל-REDSINT PREMIUM</button>` : '');
      }
      feed.scrollTop = feed.scrollHeight;
    });

    $('proNetForm')?.addEventListener('submit', async e => {
      e.preventDefault();
      const out = $('proNetOut');
      if (out) out.innerHTML = '<div class="mono" style="color:#a1a1aa;">מריץ GeoIP + SSL + HTTP Headers...</div>';
      const r = await api('/api/pro/net_recon', 'POST', { target: $('proNetInp')?.value || '' });
      if (!r || !r.ok) {
        if (out) out.innerHTML = `<div class="pro-kv">${escHtml(r?.error || 'נדרש מנוי PREMIUM')}</div>`;
        return;
      }
      const g = r.geo || {}, s = r.ssl || {}, h = r.headers || {};
      if (out) out.innerHTML = `
        <div class="pro-kv"><small class="mono">TARGET / IP</small><b class="mono">${escHtml(r.target)} → ${escHtml(r.ip || '—')}</b></div>
        <div class="pro-kv"><small class="mono">REVERSE DNS</small><b class="mono">${escHtml(r.rdns || '—')}</b></div>
        <div class="pro-kv"><small class="mono">LOCATION / ISP</small><b>${escHtml([g.city, g.country, g.isp].filter(Boolean).join(' · ') || '—')}</b></div>
        <div class="pro-kv"><small class="mono">SSL CERTIFICATE</small><b class="mono">${escHtml(s.cn ? `${s.cn} (${s.issuer}) · Exp: ${s.not_after}` : '—')}</b></div>
        ${Object.keys(h).length ? `<div class="pro-kv" style="grid-column:1/-1;"><small class="mono">HTTP HEADERS</small><b class="mono">${escHtml(Object.entries(h).map(([k,v])=>`${k}: ${v}`).join(' | '))}</b></div>` : ''}
      `;
    });

    $('proUsrForm')?.addEventListener('submit', async e => {
      e.preventDefault();
      const out = $('proUsrOut'), sum = $('proUsrSummary');
      if (sum) sum.textContent = 'סורק 12 פלטפורמות במקביל...';
      if (out) out.innerHTML = '';
      const r = await api('/api/pro/username_scan', 'POST', { username: $('proUsrInp')?.value || '' });
      if (!r || !r.ok) { if (sum) sum.textContent = r?.error || 'נדרש מנוי PREMIUM'; return; }
      if (sum) sum.textContent = `נמצאו ${r.found_count} פרופילים פעילים עבור @${r.username}`;
      if (out) out.innerHTML = (r.results || []).map(x => `
        <a class="pro-plat-card ${x.found ? 'found' : ''}" ${x.found ? `href="${escHtml(x.url)}" target="_blank" rel="noopener"` : ''}>
          <b>${escHtml(x.platform)}</b>
          <span class="mono" style="font-size:11px;">${x.found ? 'FOUND ↗' : 'MISS'}</span>
        </a>`).join('');
    });

    $('proIocForm')?.addEventListener('submit', async e => {
      e.preventDefault();
      const out = $('proIocOut');
      const r = await api('/api/pro/decode_ioc', 'POST', { text: $('proIocInp')?.value || '' });
      if (!r || !r.ok) { if (out) out.innerHTML = `<div class="pro-kv">${escHtml(r?.error || 'נדרש מנוי PREMIUM')}</div>`; return; }
      const box = (t, arr) => arr && arr.length ? `<div class="pro-kv"><small class="mono">${t} (${arr.length})</small><b class="mono">${arr.map(escHtml).join('<br>')}</b></div>` : '';
      const sfHtml = (r.snowflakes || []).length ? `<div class="pro-kv"><small class="mono">DISCORD SNOWFLAKES</small><b class="mono">${r.snowflakes.map(s => `${escHtml(s.id)} → ${escHtml(s.created)}`).join('<br>')}</b></div>` : '';
      if (out) out.innerHTML = (box('IPv4', r.ips) + box('EMAILS', r.emails) + box('URLS', r.urls) + box('PHONES', r.phones) + sfHtml) || '<div class="pro-kv">לא נמצאו מזהים בטקסט.</div>';
    });

    // 9. FLOATING SITE SUPPORT CHAT WIDGET (/api/support_chat)
    const supFab = $('supportChatFab');
    const supBox = $('supportChatBox');
    const supClose = $('closeSupportChatBtn');
    const supFeed = $('supportChatFeed');
    const supSugs = $('supportSuggestions');
    const supForm = $('supportChatForm');
    const supInp = $('supportChatInput');

    async function sendSupportMsg(text) {
      const q = String(text || '').trim();
      if (!q || !supFeed) return;
      supFeed.insertAdjacentHTML('beforeend', `<div class="support-msg user">${escHtml(q)}</div>`);
      supFeed.scrollTop = supFeed.scrollHeight;
      const r = await api('/api/support_chat', 'POST', { message: q });
      const ans = (r && r.ok && r.reply) ? r.reply : (r?.error || 'אירעה שגיאה בחיבור לצ׳אט התמיכה.');
      const formatted = escHtml(ans)
        .replace(/\*\*(.+?)\*\*/g, '<b>$1</b>')
        .replace(/(https?:\/\/[^\s<]+)/g, '<a href="$1" target="_blank" rel="noopener" style="color:#fff;text-decoration:underline;">$1</a>')
        .replace(/\n/g, '<br>');
      supFeed.insertAdjacentHTML('beforeend', `<div class="support-msg bot">${formatted}</div>`);
      supFeed.scrollTop = supFeed.scrollHeight;
      if (supSugs && Array.isArray(r?.suggestions) && r.suggestions.length) {
        supSugs.innerHTML = r.suggestions.map(s => `<button type="button" class="pro-chip" data-sup-q="${escHtml(s)}">${escHtml(s)}</button>`).join('');
        supSugs.querySelectorAll('[data-sup-q]').forEach(b => b.addEventListener('click', () => sendSupportMsg(b.dataset.supQ)));
      }
    }

    if (supFab && supBox) {
      supFab.addEventListener('click', () => {
        supBox.hidden = !supBox.hidden;
        if (!supBox.hidden && supInp) supInp.focus();
      });
    }
    if (supClose && supBox) supClose.addEventListener('click', () => { supBox.hidden = true; });
    $$('[data-sup-q]').forEach(b => b.addEventListener('click', () => sendSupportMsg(b.dataset.supQ)));
    supForm?.addEventListener('submit', e => {
      e.preventDefault();
      if (!supInp) return;
      const v = supInp.value;
      supInp.value = '';
      sendSupportMsg(v);
    });

    // 10. ULTRA UI/UX MOTION ENGINE: 60FPS CURSOR AURA, SPOTLIGHT CARDS, RIPPLE & CMD+K PALETTE
    const aura = $('cursorAura');
    if (aura && window.matchMedia('(pointer: fine)').matches) {
      let tx = -500, ty = -500, cx = -500, cy = -500, running = false;
      const stepAura = () => {
        cx += (tx - cx) * 0.14;
        cy += (ty - cy) * 0.14;
        aura.style.transform = `translate3d(${(cx - 170).toFixed(1)}px, ${(cy - 170).toFixed(1)}px, 0)`;
        if (Math.abs(tx - cx) + Math.abs(ty - cy) > 0.6) {
          requestAnimationFrame(stepAura);
        } else {
          running = false;
        }
      };
      document.addEventListener('pointermove', e => {
        tx = e.clientX; ty = e.clientY;
        aura.classList.add('is-active');
        if (!running) { running = true; requestAnimationFrame(stepAura); }
        const card = e.target.closest?.('.bento-card, .land-card, .lab-card, .land-tier-card, .deck-mode-card, .land-step, .faq-item');
        if (card) {
          const r = card.getBoundingClientRect();
          card.style.setProperty('--mx', `${(e.clientX - r.left).toFixed(1)}px`);
          card.style.setProperty('--my', `${(e.clientY - r.top).toFixed(1)}px`);
        }
      }, { passive: true });
      document.addEventListener('pointerleave', () => aura.classList.remove('is-active'));
    }

    // Tactile Click Ripple on Primary / Ghost / Nav Buttons
    document.addEventListener('pointerdown', e => {
      const btn = e.target.closest?.('.btn-mono-primary, .btn-mono-ghost, .btn-redsint-search, .lab-notify-btn, .pro-subtab');
      if (!btn || btn.disabled) return;
      const r = btn.getBoundingClientRect();
      const size = Math.max(r.width, r.height);
      const rip = document.createElement('span');
      rip.className = 'rs-ripple';
      rip.style.cssText = `width:${size}px;height:${size}px;left:${e.clientX - r.left - size / 2}px;top:${e.clientY - r.top - size / 2}px;`;
      btn.appendChild(rip);
      setTimeout(() => rip.remove(), 580);
    });

    // Raycast/Linear-Style Command Palette (Ctrl+K / ⌘K)
    const cmdModal = $('cmdPaletteModal');
    const cmdInp = $('cmdPaletteInput');
    const cmdList = $('cmdPaletteList');
    const cmdTrig = $('cmdPaletteTrigger');
    const CMD_ACTIONS = [
      { title: '🔍 כניסה למנוע החיפוש (REDSINT SEARCH)', tag: 'SEARCH', run: () => { $('navSearchBtn')?.click(); setTimeout(() => $('searchInput')?.focus(), 70); } },
      { title: '🤖 פתח REDSINT CODE AI & כלי PRO', tag: 'PRO AI', run: () => $('navProToolsBtn')?.click() },
      { title: '🔬 תוכנות בקרוב (REDSINT LABS)', tag: 'LABS', run: () => $('navLabsBtn')?.click() },
      { title: '⚡ הצלבת זהויות (Cross-Reference)', tag: 'CROSS', run: () => $('navCrossBtn')?.click() },
      { title: '💎 שדרוג ל-REDSINT PREMIUM', tag: 'PREMIUM', run: () => $('navCreditsBtn')?.click() },
      { title: '💬 פתח צ׳אט תמיכה ועזרה באתר', tag: 'SUPPORT', run: () => { if (supBox) { supBox.hidden = false; supInp?.focus(); } } },
      { title: '🏠 חזרה לעמוד הבית הראשי', tag: 'HOME', run: () => $('navHomeBtn')?.click() },
    ];
    let cmdSelIdx = 0;
    function renderCmdList(q = '') {
      if (!cmdList) return;
      const clean = q.trim().toLowerCase();
      const filtered = CMD_ACTIONS.filter(a => !clean || a.title.toLowerCase().includes(clean) || a.tag.toLowerCase().includes(clean));
      cmdSelIdx = Math.min(cmdSelIdx, Math.max(0, filtered.length - 1));
      cmdList.innerHTML = filtered.map((a, i) => `
        <button type="button" class="cmd-item ${i === cmdSelIdx ? 'is-selected' : ''}" data-cmd-i="${i}">
          <span>${escHtml(a.title)}</span>
          <small class="mono">${escHtml(a.tag)}</small>
        </button>`).join('') || '<div class="mono" style="padding:14px;text-align:center;color:#71717a;font-size:12px;">לא נמצאו פקודות תואמות</div>';
      cmdList.querySelectorAll('[data-cmd-i]').forEach(el => {
        el.addEventListener('click', () => {
          const item = filtered[Number(el.dataset.cmdI)];
          closeCmd();
          if (item) item.run();
        });
      });
    }
    function openCmd() {
      if (!cmdModal) return;
      cmdModal.hidden = false;
      if (cmdInp) { cmdInp.value = ''; cmdInp.focus(); }
      cmdSelIdx = 0;
      renderCmdList('');
    }
    function closeCmd() { if (cmdModal) cmdModal.hidden = true; }
    cmdTrig?.addEventListener('click', openCmd);
    cmdModal?.addEventListener('click', e => { if (e.target === cmdModal) closeCmd(); });
    cmdInp?.addEventListener('input', () => { cmdSelIdx = 0; renderCmdList(cmdInp.value); });
    cmdInp?.addEventListener('keydown', e => {
      const items = [...(cmdList?.querySelectorAll('.cmd-item') || [])];
      if (e.key === 'ArrowDown' && items.length) { e.preventDefault(); cmdSelIdx = (cmdSelIdx + 1) % items.length; renderCmdList(cmdInp.value); }
      else if (e.key === 'ArrowUp' && items.length) { e.preventDefault(); cmdSelIdx = (cmdSelIdx - 1 + items.length) % items.length; renderCmdList(cmdInp.value); }
      else if (e.key === 'Enter' && items[cmdSelIdx]) { e.preventDefault(); items[cmdSelIdx].click(); }
      else if (e.key === 'Escape') { closeCmd(); }
    });
    document.addEventListener('keydown', e => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        if (cmdModal && cmdModal.hidden) openCmd(); else closeCmd();
      } else if (e.key === 'Escape' && cmdModal && !cmdModal.hidden) {
        closeCmd();
      }
    });

    // 11. LEGAL TERMS, PRIVACY & OPT-OUT MODAL
    const legalModal = $('legalModal');
    const closeLegalBtn = $('closeLegalModalBtn');
    function openLegal(tab = 'terms') {
      if (!legalModal) return;
      legalModal.hidden = false;
      $$('[data-legaltab]').forEach(b => b.classList.toggle('active', b.dataset.legaltab === tab));
      $$('.legal-tab-pane').forEach(p => { p.hidden = p.id !== 'lt-' + tab; });
    }
    $$('[data-open-legal]').forEach(b => b.addEventListener('click', e => {
      e.preventDefault();
      openLegal(b.dataset.openLegal || 'terms');
    }));
    $$('[data-legaltab]').forEach(b => b.addEventListener('click', () => openLegal(b.dataset.legaltab)));
    closeLegalBtn?.addEventListener('click', () => { if (legalModal) legalModal.hidden = true; });
    legalModal?.addEventListener('click', e => { if (e.target === legalModal) legalModal.hidden = true; });
    $('legalOptOutForm')?.addEventListener('submit', async e => {
      e.preventDefault();
      const out = $('optOutMsg');
      const r = await api('/api/legal/optout', 'POST', {
        identifier: $('optIdent')?.value || '',
        email: $('optEmail')?.value || '',
        reason: $('optReason')?.value || '',
      });
      if (out) out.textContent = r?.message || r?.error || 'הבקשה נשלחה.';
      if (r?.ok) { $('optIdent').value = ''; $('optReason').value = ''; }
    });

    // 12. HERO v6.0 INSTANT QUICK-SEARCH BAR
    $('heroQuickSearchForm')?.addEventListener('submit', e => {
      e.preventDefault();
      const q = ($('heroQuickSearchInput')?.value || '').trim();
      $('navSearchBtn')?.click();
      setTimeout(() => {
        const sInp = $('searchInput');
        if (sInp && q) {
          sInp.value = q;
          $('executeSearchBtn')?.click();
        } else if (sInp) {
          sInp.focus();
        }
      }, 80);
    });
  }

  // =========================================================================
  // 16. REDSINT OS v7.0 INTERACTIVE UPGRADES (3D TILT, CHIPS & SUITE SWITCHER)
  // =========================================================================
  function initV7Enhancements() {
    // 1. Quick-Mode Chips below Hero Search
    const hqInput = $('heroQuickSearchInput');
    $$('[data-hq-hint]').forEach(chip => {
      chip.addEventListener('click', () => {
        if (!hqInput) return;
        hqInput.placeholder = `הזן ${chip.dataset.hqHint} והקש Enter...`;
        hqInput.focus();
        hqInput.scrollIntoView({ behavior: 'smooth', block: 'center' });
      });
    });
    const cmdChip = $('hv7CmdChip');
    if (cmdChip) {
      cmdChip.addEventListener('click', () => {
        document.dispatchEvent(new KeyboardEvent('keydown', { key: 'k', ctrlKey: true, bubbles: true }));
      });
    }

    // 2. Smooth 60FPS 3D Holographic Tilt on Orbital Stage Card (Desktop pointer only)
    const stageCard = document.querySelector('.hero-v6-stage-card');
    if (stageCard && window.matchMedia && window.matchMedia('(pointer: fine)').matches) {
      let rafId = 0;
      stageCard.addEventListener('mousemove', e => {
        if (rafId) return;
        rafId = requestAnimationFrame(() => {
          rafId = 0;
          const r = stageCard.getBoundingClientRect();
          const px = (e.clientX - r.left) / r.width;
          const py = (e.clientY - r.top) / r.height;
          const rotY = (px - 0.5) * 9;
          const rotX = (0.5 - py) * 9;
          stageCard.style.setProperty('--mx', `${(px * 100).toFixed(1)}%`);
          stageCard.style.setProperty('--my', `${(py * 100).toFixed(1)}%`);
          stageCard.style.transform = `perspective(1200px) rotateX(${rotX.toFixed(2)}deg) rotateY(${rotY.toFixed(2)}deg)`;
        });
      });
      stageCard.addEventListener('mouseleave', () => {
        stageCard.style.transform = 'perspective(1200px) rotateX(0deg) rotateY(0deg)';
      });
    }

    // 3. Interactive Command Suite 4-Tab Switcher
    const suiteData = {
      search: {
        title: 'redsint://core/deep-search.sh',
        kicker: 'MODULE 01 // 58.1M INDEXED RECORDS',
        heading: 'מנוע חיפוש מאוחד ל-12 מאגרים במקביל',
        desc: 'הזן DISCORD ID, אימייל, טלפון או שם משתמש וקבל תוך שניות תיק מודיעין מלא הכולל פלטפורמות מקובצות, זיהוי מיחזור סיסמאות וייצוא ZIP מסודר למחשב.',
        lines: [
          '<span class="dim">$</span> redsint scan --target "DISCORD_ID" --depth multi-hop',
          '<span class="dim">[0.14s]</span> Indexed 12 local engines · 58,188,369 records ready',
          '<span class="dim">[0.29s]</span> Correlated platforms, IP nodes &amp; reuse clusters',
          '<span class="bright">✓ READY</span> Exportable as ZIP (32 files) / CSV / JSON / PNG',
        ],
        ctaLabel: 'פתח מסוף חיפוש עכשיו ↵',
        meta: 'LATENCY 14ms · ENCRYPTED TLS 1.3',
        action: () => $('navSearchBtn')?.click(),
      },
      graph: {
        title: 'redsint://viz/graph-2200x1400.canvas',
        kicker: 'MODULE 02 // MULTI-HOP LINK ANALYSIS',
        heading: 'גרף קשרים אינטראקטיבי עם Focus Neighborhood',
        desc: 'ויזואליזציה של כל הצמתים הקשורים ליעד (מכשירים, IP, פלטפורמות, סיסמאות משותפות) עם 4 תצורות פריסה, זום חלק וייצוא לתמונת PNG בחדות גבוהה.',
        lines: [
          '<span class="dim">$</span> redsint graph --canvas 2200x1400 --fps 60',
          '<span class="dim">[NODE]</span> Central Target → 14 Platforms · 6 Hosts · 3 Shared Hashes',
          '<span class="dim">[MODE]</span> Focus Neighborhood ON · Animated Packet Streams',
          '<span class="bright">✓ EXPORT</span> High-DPI PNG Snapshot &amp; Interactive Zoom',
        ],
        ctaLabel: 'עבור לחיפוש וגרף קשרים ↵',
        meta: 'GPU CANVAS · 2200×1400 ULTRA-HD',
        action: () => $('navSearchBtn')?.click(),
      },
      ai: {
        title: 'redsint://pro/code-ai.tokens',
        kicker: 'MODULE 03 // CLAUDE-STYLE TOKEN METERING',
        heading: 'REDSINT CODE AI וכלי OSINT מקצועיים',
        desc: 'חבילת כלים בלעדית למנויי PRO: מנוע Code AI עם מדידת input/output tokens, בדיקת IP/SSL בזמן אמת, סורק שמות משתמש ב-12 פלטפורמות ומפענח DISCORD ID.',
        lines: [
          '<span class="dim">$</span> redsint ai --model redsint-architect --meter tokens',
          '<span class="dim">[TOKENS]</span> Input: 412 · Output: 1,180 · Remaining: 48,408',
          '<span class="dim">[TOOLS]</span> Net Recon (SSL/GeoIP) · 12-Site Scanner · IOC Decoder',
          '<span class="bright">✓ PRO</span> Unlocked instantly via PayPal Live Checkout',
        ],
        ctaLabel: 'פתח כלי PRO & AI ↵',
        meta: '50K–250K AI TOKENS · LIVE RECON',
        action: () => $('navProToolsBtn')?.click(),
      },
      shield: {
        title: 'redsint://sec/zero-trust-guard.sys',
        kicker: 'MODULE 04 // HARDENED INFRASTRUCTURE',
        heading: 'Zero-Trust, IP-Guard ותשלום PayPal מאובטח',
        desc: 'התחברות מאובטחת ב-Discord OAuth2 עם Nonce חד-פעמי, זיהוי כניסות מ-IP חדש עם אישור במייל, ותשלום רשמי דרך PayPal Live (אשראי ישראלי / PayPal) עם פתיחת PRO אוטומטית.',
        lines: [
          '<span class="dim">$</span> redsint security --audit zero-trust',
          '<span class="dim">[AUTH]</span> Discord OAuth2 Nonce + PBKDF2-SHA256 (120K rounds)',
          '<span class="dim">[GUARD]</span> Device/IP Anomaly Email Verification ACTIVE',
          '<span class="bright">✓ PAYPAL</span> Live Orders API v2 · Server-Side Capture Verified',
        ],
        ctaLabel: 'פתח שדרוג PayPal מאובטח ↵',
        meta: 'HSTS · ZERO-TRUST · PAYPAL LIVE',
        action: () => openCheckoutModal('שדרג ל-REDSINT PREMIUM בצורה מאובטחת דרך PayPal / כרטיס אשראי לפתיחה מיידית.'),
      },
    };

    const panel = $('v7SuitePanel');
    const winTitle = $('v7WinTitle');
    const winKicker = $('v7WinKicker');
    const winHeading = $('v7WinHeading');
    const winDesc = $('v7WinDesc');
    const winCode = $('v7WinCode');
    const winCta = $('v7WinCta');
    const winMeta = $('v7WinMeta');
    let activeKey = 'search';

    if (winCta) {
      winCta.addEventListener('click', () => {
        const cfg = suiteData[activeKey];
        if (cfg && typeof cfg.action === 'function') cfg.action();
      });
    }

    $$('[data-suite-tab]').forEach(tab => {
      tab.addEventListener('click', () => {
        const key = tab.dataset.suiteTab;
        const cfg = suiteData[key];
        if (!cfg || key === activeKey) return;
        activeKey = key;
        $$('[data-suite-tab]').forEach(t => t.classList.toggle('active', t === tab));
        if (panel) panel.classList.add('is-switching');
        setTimeout(() => {
          if (winTitle) winTitle.textContent = cfg.title;
          if (winKicker) winKicker.textContent = cfg.kicker;
          if (winHeading) winHeading.textContent = cfg.heading;
          if (winDesc) winDesc.textContent = cfg.desc;
          if (winCode) winCode.innerHTML = cfg.lines.map(l => `<div>${l}</div>`).join('');
          if (winCta) winCta.textContent = cfg.ctaLabel;
          if (winMeta) winMeta.textContent = cfg.meta;
          if (panel) panel.classList.remove('is-switching');
        }, 160);
      });
    });

    // 4. v8 Search Console Scope Selector Pills
    const mainSearchInput = $('searchInput');
    $$('#v8SearchScopeBar .v8-scope-pill').forEach(pill => {
      pill.addEventListener('click', () => {
        $$('#v8SearchScopeBar .v8-scope-pill').forEach(p => p.classList.toggle('active', p === pill));
        if (mainSearchInput) {
          if (pill.dataset.scopePh) mainSearchInput.placeholder = pill.dataset.scopePh;
          mainSearchInput.focus();
        }
      });
    });

    // 5. v8 Floating Glass Bottom Command Dock
    const dockBtns = $$('#v8QuickDock .v8-dock-btn[data-dock-target]');
    const syncDockActive = key => {
      dockBtns.forEach(b => {
        const t = b.dataset.dockTarget;
        if (t === 'home' || t === 'search' || t === 'pro') {
          b.classList.toggle('active', t === key);
        }
      });
    };
    dockBtns.forEach(btn => {
      btn.addEventListener('click', () => {
        const t = btn.dataset.dockTarget;
        if (t === 'home') { $('navHomeBtn')?.click(); syncDockActive('home'); }
        else if (t === 'search') { $('navSearchBtn')?.click(); syncDockActive('search'); setTimeout(() => $('searchInput')?.focus(), 80); }
        else if (t === 'pro') { $('navProToolsBtn')?.click(); syncDockActive('pro'); }
        else if (t === 'checkout') { openCheckoutModal('שדרג ל-REDSINT PREMIUM דרך PayPal / כרטיס אשראי לפתיחה מיידית.'); }
        else if (t === 'cmd') { document.dispatchEvent(new KeyboardEvent('keydown', { key: 'k', ctrlKey: true, bubbles: true })); }
      });
    });
    $('navHomeBtn')?.addEventListener('click', () => syncDockActive('home'));
    $('navSearchBtn')?.addEventListener('click', () => syncDockActive('search'));
    $('navProToolsBtn')?.addEventListener('click', () => syncDockActive('pro'));
  }

  // Boot Application
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', () => {
      init3DAbyssBackground();
      initOrbitalLogoShowcase();
      initSiteViewsAndScroll();
      initSearchDeckAndShortcuts();
      initHomeGraphDemo();
      initLiveTelemetryTerminal();
      initLabsAndMicroAnimations();
      initV7Enhancements();
      initAuthAndCheckout();
      initEvents();
      bootSession();
    });
  } else {
    init3DAbyssBackground();
    initOrbitalLogoShowcase();
    initSiteViewsAndScroll();
    initSearchDeckAndShortcuts();
    initHomeGraphDemo();
    initLiveTelemetryTerminal();
    initLabsAndMicroAnimations();
    initV7Enhancements();
    initAuthAndCheckout();
    initEvents();
    bootSession();
  }
})();
