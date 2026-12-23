/* 豆包桌宠 · 主界面逻辑：首页状态 / 皮肤管理 / 模块开关 / 设置与更新 */
'use strict';

(() => {
  const $ = (id) => document.getElementById(id);

  /* ---------- UI 主题跟随皮肤（与悬浮窗一致） ---------- */
  function applyMwTheme(skin) {
    const theme = skin && skin.theme;
    if (theme && theme.mode === 'light') {
      document.body.dataset.ui = 'light';
      if (theme.accent) document.documentElement.style.setProperty('--ui-accent', theme.accent);
    } else {
      document.body.dataset.ui = 'dark';
      document.documentElement.style.removeProperty('--ui-accent');
    }
  }
  window.petAgent.getState().then((s) => applyMwTheme(s && s.skin));

  /* ---------- 导航切换 ---------- */
  function activatePage(page) {
    document.querySelectorAll('.mw-nav-item').forEach((n) => n.classList.toggle('active', n.dataset.page === page));
    ['home', 'skin', 'module', 'game', 'setting'].forEach((p) => {
      $('page-' + p).classList.toggle('hidden', p !== page);
    });
    if (page === 'home') loadHome();
    if (page === 'skin') loadSkins();
    if (page === 'module') loadModules();
    if (page === 'game') renderGamePage();
    if (page === 'setting') loadSettingsForm();
  }
  document.querySelectorAll('.mw-nav-item').forEach((el) => {
    el.addEventListener('click', () => activatePage(el.dataset.page));
  });

  /* ---------- 首页：宠物状态 ---------- */
  function loadHome() {
    window.petAgent.getState().then((s) => {
      if (!s || !s.pet) return;
      const p = s.pet;
      $('mwStage').textContent = '当前阶段：' + (p.stage ? p.stage.name : '--');
      $('mwAffection').textContent = '好感度 ' + p.affection;
      const st = p.states || {};
      setBar('mwHunger', st.hunger);
      setBar('mwMood', st.mood);
      setBar('mwEnergy', st.energy);
    });
  }
  function setBar(id, val) {
    const el = $(id);
    if (el) el.style.width = (val != null ? Math.max(0, Math.min(100, val)) : 0) + '%';
  }

  /* ---------- 皮肤 ---------- */
  let skinList = [];
  function loadSkins() {
    window.petAgent.getSkinList().then((r) => {
      if (!r || !r.ok || !r.list) return;
      skinList = r.list;
      renderSkins();
    });
  }
  function renderSkins() {
    const grid = $('mwSkinGrid');
    grid.innerHTML = '';
    for (const s of skinList) {
      const card = document.createElement('div');
      card.className = 'mw-skin-card' + (s.using ? ' using' : '');
      const thumb = s.thumb
        ? `<img class="mw-skin-thumb" src="${s.thumb}" alt="" />`
        : `<div class="mw-skin-thumb mw-skin-thumb-empty"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="3" width="18" height="18" rx="3"/><circle cx="8.5" cy="8.5" r="1.5"/><path d="m21 15-4.5-4.5L6 21"/></svg></div>`;
      card.innerHTML = `
        ${thumb}
        <div class="mw-skin-name">${s.name}</div>
        <div class="mw-skin-type">${s.type === 'live2d' ? 'Live2D 动画' : '贴图皮肤'}</div>
        ${s.desc ? `<div class="mw-skin-desc">${s.desc}</div>` : ''}
        ${s.using ? '<span class="mw-skin-badge">使用中</span>' : ''}
      `;
      card.addEventListener('click', () => {
        if (s.using) return;
        window.petAgent.setSkin(s.id).then((r) => {
          if (r && r.ok) {
            renderSkins();
            loadSkins();
            // 切肤后刷新主题（主窗口不随桌宠窗口重载，需自己取新皮肤的主题）
            window.petAgent.getState().then((st) => applyMwTheme(st && st.skin));
          }
        });
      });
      grid.appendChild(card);
    }
  }
  $('btnOpenSkinFolder').addEventListener('click', () => window.petAgent.openSkinFolder());
  $('btnRefreshSkin').addEventListener('click', loadSkins);

  /* ---------- 模块开关 ---------- */
  const MODULES = [
    { key: 'vision', name: '屏幕感知（视觉理解）', desc: '定时"看"你的屏幕，主动说话、联动表情' },
    { key: 'frontApp', name: '前台应用感知', desc: '识别你在用的应用，说应景的话（需辅助功能权限）' },
    { key: 'weather', name: '实时天气播报', desc: '定时获取你所在城市的天气并播报' },
    { key: 'monitor', name: '系统监测', desc: '电池 / 网络 / 内存 / CPU 实时监测与提醒' },
    { key: 'greeting', name: '情景台词与问候', desc: '分时段问候、专注模式、温馨提示' }
  ];
  function loadModules() {
    window.petAgent.getModules().then((r) => {
      const mods = (r && r.ok && r.modules) || {};
      const list = $('mwModuleList');
      list.innerHTML = '';
      for (const m of MODULES) {
        const row = document.createElement('div');
        row.className = 'mw-module-row';
        const on = !!mods[m.key];
        row.innerHTML = `
          <div class="mw-module-info">
            <span class="mw-module-name">${m.name}</span>
            <span class="mw-module-desc">${m.desc}</span>
          </div>
          <div class="mw-switch${on ? ' on' : ''}" data-key="${m.key}"></div>
        `;
        row.querySelector('.mw-switch').addEventListener('click', (e) => {
          const sw = e.currentTarget;
          const key = sw.dataset.key;
          const next = !sw.classList.contains('on');
          sw.classList.toggle('on', next);
          window.petAgent.setModules({ [key]: next }).then((res) => {
            if (res && res.ok && res.needRestart) {
              // 开关已生效，提示部分需重启
            }
          });
        });
        list.appendChild(row);
      }
    });
  }

  /* ---------- 设置 ---------- */
  function loadSettingsForm() {
    window.petAgent.getSettings().then((s) => {
      if (!s || !s.ok) return;
      $('mwCurVer').textContent = s.version || '--';
      $('mwApiBase').value = s.config.apiBase || '';
      $('mwApiKey').value = '';
      $('mwApiKey').placeholder = s.config.apiKeySet ? (s.config.apiKeyMasked || '已设置 Key') : '未设置 Key';
      $('mwChatModel').value = s.config.chatModel || '';
    });
  }
  $('btnSaveSettings').addEventListener('click', async () => {
    const patch = {
      apiBase: $('mwApiBase').value.trim(),
      chatModel: $('mwChatModel').value.trim()
    };
    const keyVal = $('mwApiKey').value.trim();
    if (keyVal) patch.apiKey = keyVal;
    const btn = $('btnSaveSettings');
    btn.disabled = true;
    try {
      const r = await window.petAgent.saveSettings(patch);
      $('mwUpdateStatus').textContent = (r && r.ok) ? '设置已保存，重启桌宠后生效 ✓' : '保存失败';
    } catch (e) {
      $('mwUpdateStatus').textContent = '保存失败：' + e.message;
    }
    btn.disabled = false;
  });

  /* ---------- 更新 ---------- */
  $('btnCheckUpdate').addEventListener('click', async () => {
    const btn = $('btnCheckUpdate');
    btn.disabled = true;
    $('mwUpdateStatus').textContent = '正在检查更新…';
    try {
      const r = await window.petAgent.checkUpdate();
      if (!r || !r.ok) {
        $('mwUpdateStatus').textContent = '检查失败：' + (r && r.error ? r.error : '网络异常');
        btn.disabled = false;
        return;
      }
      $('mwLatVer').textContent = r.latest || '--';
      if (r.hasUpdate) {
        $('mwUpdateStatus').textContent = '发现新版本 ' + r.latest + '！点「立即更新」自动升级';
        $('btnApplyUpdate').disabled = false;
      } else {
        $('mwUpdateStatus').textContent = '已是最新版本（' + r.current + '）';
        $('btnApplyUpdate').disabled = true;
      }
    } catch (e) {
      $('mwUpdateStatus').textContent = '检查失败：' + e.message;
    }
    btn.disabled = false;
  });
  $('btnApplyUpdate').addEventListener('click', async () => {
    $('btnApplyUpdate').disabled = true;
    $('mwUpdateStatus').textContent = '正在下载新版本并升级…请稍候（期间请勿关机）';
    try {
      const r = await window.petAgent.applyUpdate();
      $('mwUpdateStatus').textContent = (r && r.ok)
        ? '升级完成（' + r.updatedTo + '），正在自动重启…'
        : '更新失败：' + (r && r.error ? r.error : '未知错误');
    } catch (e) {
      $('mwUpdateStatus').textContent = '更新失败：' + e.message;
    }
  });

  /* ---------- 更新日志（数据源 renderer/changelog.js）---------- */
  const CHANGELOG = window.CHANGELOG || [];

  function renderChangelog() {
    const body = $('changelogBody');
    body.innerHTML = CHANGELOG.map((c) => `
      <div class="mw-log-item">
        <div class="mw-log-head">
          <span class="mw-log-ver">v${c.v}</span>
          <span class="mw-log-date">${c.date}</span>
        </div>
        <ul class="mw-log-list">${c.items.map((t) => `<li>${t}</li>`).join('')}</ul>
      </div>
    `).join('');
  }
  function openChangelog() {
    renderChangelog();
    $('changelogModal').classList.remove('hidden');
  }
  function closeChangelog() {
    $('changelogModal').classList.add('hidden');
  }
  $('mwVersionTap').addEventListener('click', openChangelog);
  $('changelogClose').addEventListener('click', closeChangelog);
  $('changelogMask').addEventListener('click', closeChangelog);
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') closeChangelog();
  });

  /* ================= 游戏库 ================= */
  const WISH_KEY = 'doubao_pet_wishlist';
  let gameState = { q: '', tag: '全部', wishOnly: false, list: [] };

  function getWishlist() {
    try {
      const raw = JSON.parse(localStorage.getItem(WISH_KEY) || '[]');
      return Array.isArray(raw) ? raw.map(Number).filter(Boolean) : [];
    } catch { return []; }
  }
  function setWishlist(ids) {
    localStorage.setItem(WISH_KEY, JSON.stringify([...new Set(ids)]));
    updateWishCount();
  }
  function toggleWish(appid) {
    const ids = getWishlist();
    const i = ids.indexOf(appid);
    if (i >= 0) ids.splice(i, 1); else ids.push(appid);
    setWishlist(ids);
    return i < 0;
  }
  function updateWishCount() {
    const n = getWishlist().length;
    if ($('mwWishCount')) $('mwWishCount').textContent = n;
  }

  function gameData() {
    const d = window.GAMES_DATA;
    return d && Array.isArray(d.games) ? d : { games: [], updated: '', count: 0 };
  }

  function filterGames() {
    const all = gameData().games;
    const q = gameState.q.trim().toLowerCase();
    const wish = getWishlist();
    return all.filter((g) => {
      if (gameState.wishOnly && !wish.includes(g.appid)) return false;
      if (gameState.tag !== '全部' && !g.genres.includes(gameState.tag)) return false;
      if (!q) return true;
      return (g.name + ' ' + (g.nameEn || '') + ' ' + g.dev).toLowerCase().includes(q);
    }).sort((a, b) => (b.weight || 0) - (a.weight || 0));
  }

  function renderTags() {
    const all = gameData().games;
    const counter = new Map();
    all.forEach((g) => g.genres.forEach((t) => counter.set(t, (counter.get(t) || 0) + 1)));
    const tags = [...counter.entries()].filter(([, n]) => n >= 2).sort((a, b) => b[1] - a[1]).map(([t]) => t);
    const list = ['全部', ...tags.slice(0, 8)];
    $('mwGameTags').innerHTML = list.map((t) =>
      `<div class="mw-game-tag${gameState.tag === t ? ' active' : ''}" data-tag="${t}">${t}</div>`
    ).join('');
    $('mwGameTags').querySelectorAll('.mw-game-tag').forEach((el) => {
      el.addEventListener('click', () => { gameState.tag = el.dataset.tag; renderTags(); renderGrid(); });
    });
  }

  function renderGrid() {
    const list = filterGames();
    gameState.list = list;
    const wish = getWishlist();
    const grid = $('mwGameGrid');
    if (!list.length) {
      grid.innerHTML = '';
      const empty = $('mwGameEmpty');
      empty.classList.remove('hidden');
      empty.textContent = gameState.wishOnly ? '愿望单还是空的，点卡片右上角的心收藏' : '没有找到匹配的游戏，换个关键词试试';
      return;
    }
    $('mwGameEmpty').classList.add('hidden');
    grid.innerHTML = list.map((g) => `
      <div class="mw-game-card" data-appid="${g.appid}">
        <div class="mw-game-cover">
          ${g.cover
            ? `<img src="${g.cover}" alt="${g.name}" loading="lazy" />`
            : `<div class="mw-game-cover-fallback">暂无封面</div>`}
          <button class="mw-game-like${wish.includes(g.appid) ? ' on' : ''}" data-like="${g.appid}" title="加入/移出愿望单">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"><path d="M12 20.5 4.6 13a4.6 4.6 0 0 1 6.5-6.5l.9.9.9-.9A4.6 4.6 0 1 1 19.4 13z"/></svg>
          </button>
          <span class="mw-game-price${g.isFree ? ' free' : ''}">${g.price}</span>
        </div>
        <div class="mw-game-body">
          <div class="mw-game-name" title="${g.name}">${g.name}</div>
          <div class="mw-game-dev">${g.dev}</div>
        </div>
      </div>
    `).join('');

    grid.querySelectorAll('.mw-game-card').forEach((card) => {
      card.addEventListener('click', () => openGameDetail(Number(card.dataset.appid)));
    });
    grid.querySelectorAll('.mw-game-like').forEach((btn) => {
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        const id = Number(btn.dataset.like);
        const added = toggleWish(id);
        btn.classList.toggle('on', added);
        if (gameState.wishOnly) renderGrid();
      });
    });
  }

  let curGame = null;
  function openGameDetail(appid) {
    const g = gameData().games.find((x) => x.appid === appid);
    if (!g) return;
    curGame = g;
    $('gdCover').src = g.cover || '';
    $('gdCover').style.display = g.cover ? 'block' : 'none';
    $('gdName').textContent = g.name;
    $('gdNameEn').textContent = g.nameEn || '';
    // 类型里若已含"免费开玩"，就不再和价格标签重复展示
    const genreChips = g.genres.filter((t) => t !== g.price);
    $('gdMeta').innerHTML = [
      `<span class="mw-game-chip accent">${g.price}</span>`,
      ...genreChips.map((t) => `<span class="mw-game-chip">${t}</span>`),
      g.release ? `<span class="mw-game-chip">${g.release}</span>` : '',
      `<span class="mw-game-chip">${g.dev}</span>`,
      g.pub && g.pub !== g.dev ? `<span class="mw-game-chip">发行：${g.pub}</span>` : ''
    ].join('');
    $('gdDesc').textContent = g.desc || '暂无简介';
    $('gdShots').innerHTML = (g.shots || []).map((s) =>
      `<img src="${s}" alt="${g.name} 截图" onerror="this.style.display='none'" />`
    ).join('');
    $('gdShots').style.display = (g.shots && g.shots.length) ? 'flex' : 'none';

    // 同类推荐：同类型按热度取前 6，排除自己
    const same = gameData().games
      .filter((x) => x.appid !== g.appid && x.genres.some((t) => g.genres.includes(t)))
      .sort((a, b) => (b.weight || 0) - (a.weight || 0))
      .slice(0, 6);
    $('gdMoreWrap').style.display = same.length ? 'block' : 'none';
    $('gdMore').innerHTML = same.map((x) => `
      <div class="mw-game-more-card" data-appid="${x.appid}">
        <img src="${x.cover || ''}" alt="${x.name}" />
        <span>${x.name}</span>
      </div>
    `).join('');
    $('gdMore').querySelectorAll('.mw-game-more-card').forEach((el) => {
      el.addEventListener('click', () => openGameDetail(Number(el.dataset.appid)));
    });
    const statParts = [];
    if (g.pub) statParts.push('发行商 ' + g.pub);
    if (g.weight) statParts.push('Steam 推荐 ' + g.weight.toLocaleString('zh-CN') + ' 条');
    if (g.release) statParts.push('发售 ' + g.release);
    $('gdStat').textContent = statParts.join(' · ');
    $('gameModal').querySelector('.mw-modal-body').scrollTop = 0;
    const wished = getWishlist().includes(g.appid);
    $('gdWish').textContent = wished ? '已在愿望单 · 点击移出' : '加入愿望单';
    $('gameModal').classList.remove('hidden');
  }
  function closeGameDetail() { $('gameModal').classList.add('hidden'); curGame = null; }

  function renderGamePage() {
    const d = gameData();
    $('mwGameMeta').textContent = d.games.length
      ? `${d.games.length} 款国外游戏 · 数据更新于 ${d.updated}`
      : '数据未载入';
    updateWishCount();
    renderTags();
    renderGrid();
  }

  if ($('mwGameSearch')) {
    $('mwGameSearch').addEventListener('input', (e) => {
      gameState.q = e.target.value;
      renderGrid();
    });
  }
  if ($('mwWishFilter')) {
    $('mwWishFilter').addEventListener('click', () => {
      gameState.wishOnly = !gameState.wishOnly;
      $('mwWishFilter').classList.toggle('active', gameState.wishOnly);
      renderGrid();
    });
  }
  if ($('gameModalMask')) $('gameModalMask').addEventListener('click', closeGameDetail);
  if ($('gameModalClose')) $('gameModalClose').addEventListener('click', closeGameDetail);
  if ($('gdWish')) {
    $('gdWish').addEventListener('click', () => {
      if (!curGame) return;
      const added = toggleWish(curGame.appid);
      $('gdWish').textContent = added ? '已在愿望单 · 点击移出' : '加入愿望单';
      renderGrid();
    });
  }
  if ($('gdGo')) {
    $('gdGo').addEventListener('click', async () => {
      if (!curGame) return;
      const r = await window.petAgent.openExternal(curGame.link);
      if (!r || !r.ok) $('gdGo').textContent = '打开失败，请手动访问 Steam';
    });
  }
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') closeGameDetail();
  });

  /* ---------- 初始化 ---------- */
  window.petAgent.getSettings().then((s) => {
    if (s && s.ok) $('mwVersion').textContent = 'v' + s.version;
  });
  updateWishCount();
  const pageFromUrl = new URLSearchParams(location.search).get('page');
  activatePage(['home', 'skin', 'module', 'game', 'setting'].includes(pageFromUrl) ? pageFromUrl : 'home');
})();
