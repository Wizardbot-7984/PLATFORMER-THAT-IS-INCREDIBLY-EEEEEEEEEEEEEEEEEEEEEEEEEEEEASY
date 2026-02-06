(() => {
  const canvas = document.getElementById('game');
  const ctx = canvas.getContext('2d');
  const UI = { level: document.getElementById('level'), menu: document.getElementById('menuOverlay') };

  const SCALE = 2;
  const WIDTH = 400, HEIGHT = 260; // logical canvas size
  canvas.width = WIDTH; canvas.height = HEIGHT;
  canvas.style.width = (WIDTH * SCALE) + 'px';
  canvas.style.height = (HEIGHT * SCALE) + 'px';
  ctx.imageSmoothingEnabled = false;

  const TILE = 20; // logical tile size

  // Levels: 0=empty,1=solid,2=goal,3=spike
  const levels = loadStoredLevels() || [
    { name: 'Starter Meadow', map: [
        '00000000000000000000','00000000000000000000','00000000000000000000','00000000000000000000',
        '00000000000000000000','00000000000110000000','00000000011111000000','00000000100001000000',
        '00000000100001000000','11111111100001111111'] },
    { name: 'Small Climb', map: [
        '00000000000000000000','00000000000000000000','00000100000000000000','00011100000000000002',
        '00000100000000000000','00000000000011110000','00000001110000000000','00000001000000000000',
        '00000001000000000000','11111111000001111111'] },
    { name: 'Gap & Jump', map: [
        '00000000000000000000','00000000000000000000','00000000000000000000','00000000111000000002',
        '00000000000000000000','00001110000001110000','00000000000000000000','00000000000110000000',
        '00000000000000000000','11111111111111111111'] },
    { name: 'Rooftops', map: [
        '00000000000000000000','00000001000000000000','00000111100000111002','00000000000000000000',
        '00001110000011100000','00000000000100000000','00000011111100000000','00000000000000000000',
        '00000000000000000000','11111111111111111111'] },
    { name: 'Pitfall', map: [
        '00000000000000000000','00000000000000000000','00000000000000000000','00000000000000000000',
        '00000000000000000000','00001110000000111000','00000000000000000000','00000000310000000002',
        '00000000000000000000','11111000000000011111'] },
    { name: 'Ascending', map: [
        '00000000000000000000','00000000000000000000','00000000000000000000','00000000000010000002',
        '00000000000111000000','00000000000001000000','00000000000001100000','00000000000011100000',
        '00000000000000000000','11111111111111111111'] },
    { name: 'Final Hop', map: [
        '00000000000000000000','00000000000000000000','00000000000000000000','00000000111000000000',
        '00000000000000000110','00001110000000000002','00000000000000000000','00000000000110000000',
        '00000000000000000000','11111111111111111111'] }
  ];

  let levelIndex = 0;

  const player = { x: 30, y: 0, w: 13, h: 17, vx: 0, vy: 0, onGround: false };
  const keys = {};

  window.addEventListener('keydown', e => { keys[e.key] = true; if (e.key === 'r') resetLevel(); });
  window.addEventListener('keyup', e => {
    keys[e.key] = false;
    // variable jump: cut upward velocity when jump released
    if (e.key === ' ' || e.key === 'w' || e.key === 'W' || e.key === 'ArrowUp') {
      if (player.vy < -4) player.vy = -4;
    }
  });

  // improved jump and physics
  const GRAV = 0.8, FRICTION = 0.8, MAXDX = 3.5, JUMP = -12;

  // UI refs
  const openMenuBtn = document.getElementById('openMenu');
  const menuOverlay = document.getElementById('menuOverlay');
  const levelSelect = document.getElementById('levelSelect');
  const btnLoad = document.getElementById('btnLoad');
  const btnOpenEditor = document.getElementById('btnOpenEditor');
  const btnCloseMenu = document.getElementById('btnCloseMenu');
  const editorOverlay = document.getElementById('editorOverlay');
  const editorCanvas = document.getElementById('editorCanvas');
  const editorCtx = editorCanvas.getContext('2d');
  const toolButtons = Array.from(document.querySelectorAll('#editorTools .tool'));
  const btnSaveLevel = document.getElementById('btnSaveLevel');
  const btnCancelEdit = document.getElementById('btnCancelEdit');
  const inputNewLevelName = document.getElementById('newLevelName');

  let editorMap = null; // 2D array numeric
  let editorTool = 1; // default block

  function loadStoredLevels() {
    try {
      const raw = localStorage.getItem('platformer_levels');
      if (!raw) return null;
      return JSON.parse(raw);
    } catch (e) { return null; }
  }

  function storeLevels() {
    try { localStorage.setItem('platformer_levels', JSON.stringify(levels)); } catch (e) {}
  }

  function getMap() { return levels[levelIndex].map.map(row => row.split('').map(Number)); }

  function resetLevel() {
    player.x = 30; player.y = 0; player.vx = 0; player.vy = 0; player.onGround = false;
    document.getElementById('level').textContent = `Level: ${levelIndex + 1} - ${levels[levelIndex].name}`;
  }

  function populateLevelSelect() {
    levelSelect.innerHTML = '';
    levels.forEach((lvl, i) => {
      const o = document.createElement('option'); o.value = i; o.textContent = `${i+1} - ${lvl.name}`;
      levelSelect.appendChild(o);
    });
  }

  function showMenu() { populateLevelSelect(); menuOverlay.classList.remove('hidden'); }
  function hideMenu() { menuOverlay.classList.add('hidden'); }

  openMenuBtn.addEventListener('click', () => showMenu());
  btnCloseMenu.addEventListener('click', () => hideMenu());
  btnLoad.addEventListener('click', () => {
    const idx = parseInt(levelSelect.value, 10); if (!isNaN(idx)) { levelIndex = idx; resetLevel(); }
    hideMenu();
  });
  btnOpenEditor.addEventListener('click', () => { hideMenu(); openEditor(); });

  // Editor setup
  function openEditor() {
    // setup editor map as copy of selected level
    const base = levels[levelSelect.value || levelIndex];
    const rows = base.map.slice();
    editorMap = rows.map(r => r.split('').map(Number));
    // size editor canvas to logical tiles
    const w = editorMap[0].length * TILE, h = editorMap.length * TILE;
    editorCanvas.width = w; editorCanvas.height = h;
    editorCanvas.style.width = (w * SCALE) + 'px';
    editorCanvas.style.height = (h * SCALE) + 'px';
    editorCtx.imageSmoothingEnabled = false;
    inputNewLevelName.value = base.name + ' (copy)';
    editorOverlay.classList.remove('hidden');
    drawEditor();
  }

  function closeEditor() { editorOverlay.classList.add('hidden'); editorMap = null; }

  function drawEditor() {
    if (!editorMap) return;
    editorCtx.fillStyle = '#7fd'; editorCtx.fillRect(0,0,editorCanvas.width,editorCanvas.height);
    for (let y = 0; y < editorMap.length; y++) {
      for (let x = 0; x < editorMap[0].length; x++) {
        const t = editorMap[y][x];
        const sx = x * TILE, sy = y * TILE;
        if (t === 1) { editorCtx.fillStyle = '#3a7'; editorCtx.fillRect(sx,sy,TILE,TILE); editorCtx.strokeStyle='#174'; editorCtx.strokeRect(sx,sy,TILE,TILE); }
        else if (t === 2) { editorCtx.fillStyle = '#ffb'; editorCtx.fillRect(sx+4,sy+4,TILE-8,TILE-8); }
        else if (t === 3) { // spikes
          editorCtx.fillStyle = '#c00'; editorCtx.fillRect(sx, sy+TILE/2, TILE, TILE/2);
          editorCtx.fillStyle = '#fff'; editorCtx.beginPath(); editorCtx.moveTo(sx,sy+TILE/2);
          editorCtx.lineTo(sx+TILE/2,sy); editorCtx.lineTo(sx+TILE,sy+TILE/2); editorCtx.fill();
        }
        editorCtx.strokeStyle = '#0002'; editorCtx.strokeRect(sx,sy,TILE,TILE);
      }
    }
  }

  editorCanvas.addEventListener('click', (ev) => {
    if (!editorMap) return;
    const rect = editorCanvas.getBoundingClientRect();
    const cx = (ev.clientX - rect.left) / (rect.width / editorCanvas.width);
    const cy = (ev.clientY - rect.top) / (rect.height / editorCanvas.height);
    const tx = Math.floor(cx / TILE), ty = Math.floor(cy / TILE);
    if (tx >= 0 && tx < editorMap[0].length && ty >= 0 && ty < editorMap.length) {
      editorMap[ty][tx] = editorTool;
      drawEditor();
    }
  });

  toolButtons.forEach(b => b.addEventListener('click', () => {
    toolButtons.forEach(x => x.classList.remove('active'));
    b.classList.add('active'); editorTool = parseInt(b.dataset.tool, 10);
  }));
  // mark default
  toolButtons.find(b => b.dataset.tool === String(editorTool)).classList.add('active');

  btnSaveLevel.addEventListener('click', () => {
    if (!editorMap) return;
    const name = inputNewLevelName.value.trim() || ('Level ' + (levels.length+1));
    const mapRows = editorMap.map(row => row.map(n => String(n)).join(''));
    levels.push({ name, map: mapRows });
    storeLevels();
    populateLevelSelect();
    closeEditor();
  });
  btnCancelEdit.addEventListener('click', () => closeEditor());

  // tile utilities
  function resolveCollisions(map) {
    const left = Math.floor((player.x) / TILE);
    const right = Math.floor((player.x + player.w) / TILE);
    const top = Math.floor((player.y) / TILE);
    const bottom = Math.floor((player.y + player.h) / TILE);

    for (let y = top; y <= bottom; y++) {
      for (let x = left; x <= right; x++) {
        const t = (y < 0 || y >= map.length || x < 0 || x >= map[0].length) ? 1 : map[y][x];
        if (t === 1) {
          const tx = x * TILE, ty = y * TILE;
          const overlapX = Math.min(player.x + player.w, tx + TILE) - Math.max(player.x, tx);
          const overlapY = Math.min(player.y + player.h, ty + TILE) - Math.max(player.y, ty);
          if (overlapX > 0 && overlapY > 0) {
            if (overlapX < overlapY) {
              if (player.x < tx) player.x -= overlapX; else player.x += overlapX; player.vx = 0;
            } else {
              if (player.y < ty) { player.y -= overlapY; player.vy = 0; player.onGround = true; }
              else { player.y += overlapY; player.vy = 0; }
            }
          }
        } else if (t === 2) {
          const tx = x * TILE, ty = y * TILE;
          if (player.x < tx + TILE && player.x + player.w > tx && player.y < ty + TILE && player.y + player.h > ty) nextLevel();
        } else if (t === 3) {
          // spikes kill instantly
          const tx = x * TILE, ty = y * TILE;
          if (player.x < tx + TILE && player.x + player.w > tx && player.y < ty + TILE && player.y + player.h > ty) die();
        }
      }
    }
  }

  function die() { resetLevel(); }

  function nextLevel() { levelIndex = (levelIndex + 1) % levels.length; resetLevel(); }

  function update() {
    const map = getMap();
    const left = keys.ArrowLeft || keys.a || keys.A;
    const right = keys.ArrowRight || keys.d || keys.D;
    const up = keys.ArrowUp || keys.w || keys.W || keys[' '];

    if (left) player.vx = Math.max(player.vx - 1.2, -MAXDX);
    if (right) player.vx = Math.min(player.vx + 1.2, MAXDX);
    if (!left && !right) player.vx *= FRICTION;

    if (up && player.onGround) { player.vy = JUMP; player.onGround = false; }

    player.vy += GRAV;
    player.x += player.vx; player.y += player.vy;

    player.onGround = false; resolveCollisions(map);
  }

  function draw() {
    ctx.clearRect(0,0,WIDTH,HEIGHT);
    const camX = Math.max(0, Math.min(player.x - WIDTH/2 + player.w/2, getMap()[0].length * TILE - WIDTH));
    ctx.fillStyle = '#7fd'; ctx.fillRect(0,0,WIDTH,HEIGHT);

    const map = getMap();
    for (let y = 0; y < map.length; y++) {
      for (let x = 0; x < map[0].length; x++) {
        const t = map[y][x]; const sx = x * TILE - camX, sy = y * TILE;
        if (t === 1) {
          ctx.fillStyle = '#3a7'; ctx.fillRect(sx, sy, TILE, TILE);
          ctx.fillStyle = '#2a5'; ctx.fillRect(sx, sy + TILE/2, TILE, TILE/2);
          ctx.strokeStyle = '#174'; ctx.strokeRect(sx, sy, TILE, TILE);
        } else if (t === 2) {
          ctx.fillStyle = '#ffb'; ctx.fillRect(sx+4, sy+4, TILE-8, TILE-8);
        } else if (t === 3) {
          // spike graphics
          ctx.fillStyle = '#c00'; ctx.fillRect(sx, sy+TILE/2, TILE, TILE/2);
          ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.moveTo(sx,sy+TILE/2); ctx.lineTo(sx+TILE/2,sy); ctx.lineTo(sx+TILE,sy+TILE/2); ctx.fill();
        }
      }
    }

    ctx.fillStyle = '#222'; ctx.fillRect(player.x - camX, player.y, player.w, player.h);
    ctx.fillStyle = '#fff'; ctx.fillRect(player.x - camX + Math.floor(player.w/4), player.y + Math.floor(player.h/4), 3, 3);

    ctx.fillStyle = '#0008'; ctx.fillRect(4, HEIGHT-22, 160, 18);
    ctx.fillStyle = '#fff'; ctx.font = '8px Arial'; ctx.fillText(`Level ${levelIndex+1}: ${levels[levelIndex].name}`, 8, HEIGHT-8);
  }

  function loop() { update(); draw(); requestAnimationFrame(loop); }

  // init
  populateLevelSelect(); resetLevel(); loop();
})();
