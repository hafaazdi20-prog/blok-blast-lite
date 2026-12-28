(() => {
  'use strict';

  const GRID_SIZE = 8;
  const TRAY_SIZE = 3;
  const STORAGE_KEYS = {
    bestScore: 'block_blast_lite_best_score_v1',
    muted: 'block_blast_lite_muted_v1',
  };

  // Vibrant jewel block colors mapped to CSS classes in styles.css
  const COLORS = [
    'sky',
    'coral',
    'amber',
    'emerald',
    'cobalt',
    'tangerine',
    'teal',
    'lime',
  ];

  // Helper to normalize matrix definitions
  function rotateMatrix90(mat) {
    const rows = mat.length;
    const cols = mat[0].length;
    const rotated = Array.from({ length: cols }, () => Array(rows).fill(0));
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        rotated[c][rows - 1 - r] = mat[r][c];
      }
    }
    return rotated;
  }

  function uniqueRotations(baseMatrix) {
    const seen = new Set();
    const result = [];
    let current = baseMatrix;
    for (let i = 0; i < 4; i++) {
      const key = current.map((row) => row.join('')).join('|');
      if (!seen.has(key)) {
        seen.add(key);
        result.push(current);
      }
      current = rotateMatrix90(current);
    }
    return result;
  }

  function countCells(matrix) {
    let total = 0;
    for (let r = 0; r < matrix.length; r++) {
      for (let c = 0; c < matrix[r].length; c++) {
        if (matrix[r][c]) total++;
      }
    }
    return total;
  }

  // Weighted polyomino pool for classic Block Blast balance
  const SHAPE_FAMILIES = [
    { id: 'dot', weight: 6, colorHint: 'amber', rotations: uniqueRotations([[1]]) },
    { id: 'domino', weight: 10, colorHint: 'sky', rotations: uniqueRotations([[1, 1]]) },
    { id: 'tri-line', weight: 12, colorHint: 'teal', rotations: uniqueRotations([[1, 1, 1]]) },
    { id: 'tri-corner', weight: 12, colorHint: 'lime', rotations: uniqueRotations([[1, 0], [1, 1]]) },
    { id: 'tetra-line', weight: 9, colorHint: 'cobalt', rotations: uniqueRotations([[1, 1, 1, 1]]) },
    { id: 'square-2', weight: 14, colorHint: 'amber', rotations: uniqueRotations([[1, 1], [1, 1]]) },
    { id: 'tetra-l', weight: 10, colorHint: 'tangerine', rotations: uniqueRotations([[1, 0], [1, 0], [1, 1]]) },
    { id: 'tetra-j', weight: 10, colorHint: 'sky', rotations: uniqueRotations([[0, 1], [0, 1], [1, 1]]) },
    { id: 'tetra-t', weight: 11, colorHint: 'coral', rotations: uniqueRotations([[1, 1, 1], [0, 1, 0]]) },
    { id: 'tetra-s', weight: 8, colorHint: 'emerald', rotations: uniqueRotations([[0, 1, 1], [1, 1, 0]]) },
    { id: 'tetra-z', weight: 8, colorHint: 'coral', rotations: uniqueRotations([[1, 1, 0], [0, 1, 1]]) },
    { id: 'rect-2x3', weight: 5, colorHint: 'cobalt', rotations: uniqueRotations([[1, 1, 1], [1, 1, 1]]) },
    { id: 'big-l', weight: 7, colorHint: 'tangerine', rotations: uniqueRotations([[1, 0, 0], [1, 0, 0], [1, 1, 1]]) },
    { id: 'penta-line', weight: 5, colorHint: 'teal', rotations: uniqueRotations([[1, 1, 1, 1, 1]]) },
    { id: 'square-3', weight: 6, colorHint: 'coral', rotations: uniqueRotations([[1, 1, 1], [1, 1, 1], [1, 1, 1]]) },
  ];

  // Safe localStorage helpers
  function loadStorage(key, fallback) {
    try {
      const value = window.localStorage.getItem(key);
      return value === null ? fallback : value;
    } catch {
      return fallback;
    }
  }

  function saveStorage(key, value) {
    try {
      window.localStorage.setItem(key, value);
    } catch {
      // Ignore storage quota or privacy mode errors
    }
  }

  // Lightweight Web Audio API Synthesizer (zero external assets)
  class SoundEngine {
    constructor(initialMuted = false) {
      this.ctx = null;
      this.muted = initialMuted;
    }

    ensureContext() {
      if (this.muted) return null;
      if (!this.ctx) {
        const AudioCtx = window.AudioContext || window.webkitAudioContext;
        if (!AudioCtx) return null;
        this.ctx = new AudioCtx();
      }
      if (this.ctx.state === 'suspended') {
        this.ctx.resume().catch(() => {});
      }
      return this.ctx;
    }

    setMuted(muted) {
      this.muted = Boolean(muted);
    }

    playPickup() {
      const ctx = this.ensureContext();
      if (!ctx) return;
      const now = ctx.currentTime;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(340, now);
      osc.frequency.exponentialRampToValueAtTime(520, now + 0.055);
      gain.gain.setValueAtTime(0.06, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.065);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now);
      osc.stop(now + 0.07);
    }

    playPlace(cellCount = 3) {
      const ctx = this.ensureContext();
      if (!ctx) return;
      const now = ctx.currentTime;

      // Soft warm thud
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      const baseFreq = Math.max(135, 225 - cellCount * 9);
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(baseFreq * 1.4, now);
      osc.frequency.exponentialRampToValueAtTime(baseFreq * 0.65, now + 0.09);
      gain.gain.setValueAtTime(0.16, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.11);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now);
      osc.stop(now + 0.12);

      // Subtle tactile click overtone
      const click = ctx.createOscillator();
      const clickGain = ctx.createGain();
      click.type = 'sine';
      click.frequency.setValueAtTime(620, now);
      click.frequency.exponentialRampToValueAtTime(280, now + 0.03);
      clickGain.gain.setValueAtTime(0.05, now);
      clickGain.gain.exponentialRampToValueAtTime(0.001, now + 0.035);
      click.connect(clickGain);
      clickGain.connect(ctx.destination);
      click.start(now);
      click.stop(now + 0.04);
    }

    playInvalid() {
      const ctx = this.ensureContext();
      if (!ctx) return;
      const now = ctx.currentTime;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(190, now);
      osc.frequency.linearRampToValueAtTime(135, now + 0.09);
      gain.gain.setValueAtTime(0.07, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.11);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now);
      osc.stop(now + 0.12);
    }

    playClear(linesCleared = 1, streak = 1) {
      const ctx = this.ensureContext();
      if (!ctx) return;
      const now = ctx.currentTime;

      // Ascending major pentatonic chime
      const scale = [523.25, 587.33, 659.25, 783.99, 880.0, 1046.5, 1174.66, 1318.5];
      const noteCount = Math.min(scale.length, 2 + linesCleared);
      const pitchShift = Math.min(2, Math.max(0, streak - 1));

      for (let i = 0; i < noteCount; i++) {
        const start = now + i * 0.045;
        const freq = scale[Math.min(scale.length - 1, i + pitchShift)];
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = i === noteCount - 1 ? 'triangle' : 'sine';
        osc.frequency.setValueAtTime(freq, start);
        osc.frequency.exponentialRampToValueAtTime(freq * 1.015, start + 0.18);

        const peak = 0.09 + Math.min(0.06, linesCleared * 0.015);
        gain.gain.setValueAtTime(0.001, start);
        gain.gain.linearRampToValueAtTime(peak, start + 0.012);
        gain.gain.exponentialRampToValueAtTime(0.001, start + 0.28 + i * 0.04);

        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start(start);
        osc.stop(start + 0.36 + i * 0.04);
      }
    }

    playPerfectClear() {
      const ctx = this.ensureContext();
      if (!ctx) return;
      const now = ctx.currentTime;
      const notes = [523.25, 659.25, 783.99, 1046.5, 1318.5, 1567.98];
      notes.forEach((freq, i) => {
        const start = now + i * 0.06;
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'triangle';
        osc.frequency.setValueAtTime(freq, start);
        gain.gain.setValueAtTime(0.001, start);
        gain.gain.linearRampToValueAtTime(0.11, start + 0.015);
        gain.gain.exponentialRampToValueAtTime(0.001, start + 0.42);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start(start);
        osc.stop(start + 0.44);
      });
    }

    playNewTray() {
      const ctx = this.ensureContext();
      if (!ctx) return;
      const now = ctx.currentTime;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(420, now);
      osc.frequency.exponentialRampToValueAtTime(660, now + 0.09);
      gain.gain.setValueAtTime(0.035, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.11);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now);
      osc.stop(now + 0.12);
    }

    playGameOver() {
      const ctx = this.ensureContext();
      if (!ctx) return;
      const now = ctx.currentTime;
      const notes = [392.0, 349.23, 311.13, 261.63];
      notes.forEach((freq, i) => {
        const start = now + i * 0.11;
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'triangle';
        osc.frequency.setValueAtTime(freq, start);
        gain.gain.setValueAtTime(0.001, start);
        gain.gain.linearRampToValueAtTime(0.09, start + 0.02);
        gain.gain.exponentialRampToValueAtTime(0.001, start + 0.34);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start(start);
        osc.stop(start + 0.36);
      });
    }
  }

  // DOM References
  const el = {
    boardFrame: document.getElementById('board-frame'),
    boardGrid: document.getElementById('board-grid'),
    fxLayer: document.getElementById('board-fx-layer'),
    streakBanner: document.getElementById('streak-banner'),
    currentScore: document.getElementById('current-score'),
    bestScore: document.getElementById('best-score'),
    muteToggle: document.getElementById('mute-toggle'),
    restartBtn: document.getElementById('restart-btn'),
    dragLayer: document.getElementById('drag-layer'),
    traySlots: [
      document.getElementById('tray-slot-0'),
      document.getElementById('tray-slot-1'),
      document.getElementById('tray-slot-2'),
    ],
    gameOverOverlay: document.getElementById('game-over-overlay'),
    newBestTag: document.getElementById('new-best-tag'),
    finalScore: document.getElementById('final-score'),
    finalBestScore: document.getElementById('final-best-score'),
    statLines: document.getElementById('stat-lines'),
    statBestCombo: document.getElementById('stat-best-combo'),
    statPieces: document.getElementById('stat-pieces'),
    playAgainBtn: document.getElementById('play-again-btn'),
  };

  // Game State
  const state = {
    grid: createEmptyGrid(),
    tray: [null, null, null],
    score: 0,
    bestScore: Math.max(0, parseInt(loadStorage(STORAGE_KEYS.bestScore, '0'), 10) || 0),
    newBestAchieved: false,
    streak: 0,
    bestStreak: 0,
    linesClearedTotal: 0,
    piecesPlacedTotal: 0,
    isGameOver: false,
    nextPieceId: 1,
    gameOverTimer: null,
    streakTimer: null,
    ghostKeys: [],
    previewClearKeys: [],
    cellEls: [], // 2D array [r][c]
  };

  const sound = new SoundEngine(loadStorage(STORAGE_KEYS.muted, '0') === '1');

  // Active drag session
  let drag = null;

  function createEmptyGrid() {
    return Array.from({ length: GRID_SIZE }, () => Array(GRID_SIZE).fill(null));
  }

  // Build 8x8 grid cells once
  function initBoardDOM() {
    const fragment = document.createDocumentFragment();
    state.cellEls = Array.from({ length: GRID_SIZE }, () => Array(GRID_SIZE).fill(null));
    for (let r = 0; r < GRID_SIZE; r++) {
      for (let c = 0; c < GRID_SIZE; c++) {
        const cell = document.createElement('div');
        cell.className = 'cell';
        cell.setAttribute('role', 'gridcell');
        cell.dataset.r = String(r);
        cell.dataset.c = String(c);
        state.cellEls[r][c] = cell;
        fragment.appendChild(cell);
      }
    }
    el.boardGrid.innerHTML = '';
    el.boardGrid.appendChild(fragment);
  }

  function updateMuteUI() {
    el.muteToggle.classList.toggle('is-muted', sound.muted);
    el.muteToggle.setAttribute('aria-pressed', String(sound.muted));
    el.muteToggle.setAttribute('aria-label', sound.muted ? 'Unmute sound effects' : 'Mute sound effects');
  }

  function bumpElement(node) {
    node.classList.remove('bump');
    void node.offsetWidth;
    node.classList.add('bump');
    setTimeout(() => node.classList.remove('bump'), 180);
  }

  function updateScoreUI(animated = false) {
    el.currentScore.textContent = state.score.toLocaleString();
    el.bestScore.textContent = state.bestScore.toLocaleString();
    if (animated) {
      bumpElement(el.currentScore);
      if (state.score >= state.bestScore && state.score > 0 && state.newBestAchieved) {
        bumpElement(el.bestScore);
      }
    }
  }

  function addScore(points) {
    state.score += points;
    if (state.score > state.bestScore) {
      state.bestScore = state.score;
      state.newBestAchieved = true;
      saveStorage(STORAGE_KEYS.bestScore, String(state.bestScore));
    }
    updateScoreUI(true);
  }

  // Board geometry measurement (handles any viewport / DPI / resize cleanly)
  function measureGridMetrics() {
    const gridRect = el.boardGrid.getBoundingClientRect();
    const frameRect = el.boardFrame.getBoundingClientRect();
    const c0 = state.cellEls[0][0].getBoundingClientRect();
    const cRight = state.cellEls[0][1].getBoundingClientRect();
    const cDown = state.cellEls[1][0].getBoundingClientRect();
    const stepX = cRight.left - c0.left;
    const stepY = cDown.top - c0.top;
    return {
      gridRect,
      frameRect,
      cellW: c0.width,
      cellH: c0.height,
      stepX,
      stepY,
      gapX: Math.max(0, stepX - c0.width),
      gapY: Math.max(0, stepY - c0.height),
    };
  }

  // Random piece generation
  function pickWeightedFamily(excludedIds = new Set()) {
    const candidates = SHAPE_FAMILIES.filter((f) => !excludedIds.has(f.id));
    const pool = candidates.length > 0 ? candidates : SHAPE_FAMILIES;
    const totalWeight = pool.reduce((sum, f) => sum + f.weight, 0);
    let roll = Math.random() * totalWeight;
    for (const family of pool) {
      roll -= family.weight;
      if (roll <= 0) return family;
    }
    return pool[pool.length - 1];
  }

  function generateTrayPieces() {
    const pieces = [];
    const usedBigIds = new Set();
    const usedColors = new Set();
    const bigIds = new Set(['square-3', 'penta-line', 'rect-2x3']);

    for (let i = 0; i < TRAY_SIZE; i++) {
      const family = pickWeightedFamily(usedBigIds);
      if (bigIds.has(family.id)) {
        usedBigIds.add(family.id);
      }
      const rot = family.rotations[Math.floor(Math.random() * family.rotations.length)];
      // Try picking distinct vibrant colors per tray for quick visual differentiation
      const availableColors = COLORS.filter((c) => !usedColors.has(c));
      const color = availableColors[Math.floor(Math.random() * availableColors.length)] || COLORS[Math.floor(Math.random() * COLORS.length)];
      usedColors.add(color);

      pieces.push({
        uid: state.nextPieceId++,
        familyId: family.id,
        matrix: rot,
        rows: rot.length,
        cols: rot[0].length,
        cellCount: countCells(rot),
        color,
      });
    }
    return pieces;
  }

  // Core grid placement checks
  function canPlace(matrix, anchorRow, anchorCol) {
    const rows = matrix.length;
    const cols = matrix[0].length;
    if (anchorRow < 0 || anchorCol < 0 || anchorRow + rows > GRID_SIZE || anchorCol + cols > GRID_SIZE) {
      return false;
    }
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        if (matrix[r][c] && state.grid[anchorRow + r][anchorCol + c] !== null) {
          return false;
        }
      }
    }
    return true;
  }

  function canPieceFitAnywhere(matrix) {
    const maxR = GRID_SIZE - matrix.length;
    const maxC = GRID_SIZE - matrix[0].length;
    for (let r = 0; r <= maxR; r++) {
      for (let c = 0; c <= maxC; c++) {
        if (canPlace(matrix, r, c)) return true;
      }
    }
    return false;
  }

  function getCompletedLinesIfPlaced(matrix, anchorRow, anchorCol) {
    const rowsToClear = [];
    const colsToClear = [];

    const isOccupiedAfter = (r, c) => {
      if (state.grid[r][c] !== null) return true;
      const mr = r - anchorRow;
      const mc = c - anchorCol;
      return (
        mr >= 0 &&
        mr < matrix.length &&
        mc >= 0 &&
        mc < matrix[0].length &&
        matrix[mr][mc] === 1
      );
    };

    for (let r = 0; r < GRID_SIZE; r++) {
      let full = true;
      for (let c = 0; c < GRID_SIZE; c++) {
        if (!isOccupiedAfter(r, c)) {
          full = false;
          break;
        }
      }
      if (full) rowsToClear.push(r);
    }

    for (let c = 0; c < GRID_SIZE; c++) {
      let full = true;
      for (let r = 0; r < GRID_SIZE; r++) {
        if (!isOccupiedAfter(r, c)) {
          full = false;
          break;
        }
      }
      if (full) colsToClear.push(c);
    }

    return { rowsToClear, colsToClear };
  }

  function findCurrentCompletedLines() {
    const rows = [];
    const cols = [];
    for (let r = 0; r < GRID_SIZE; r++) {
      if (state.grid[r].every((v) => v !== null)) rows.push(r);
    }
    for (let c = 0; c < GRID_SIZE; c++) {
      let full = true;
      for (let r = 0; r < GRID_SIZE; r++) {
        if (state.grid[r][c] === null) {
          full = false;
          break;
        }
      }
      if (full) cols.push(c);
    }
    return { rows, cols };
  }

  function isBoardCompletelyEmpty() {
    for (let r = 0; r < GRID_SIZE; r++) {
      for (let c = 0; c < GRID_SIZE; c++) {
        if (state.grid[r][c] !== null) return false;
      }
    }
    return true;
  }

  // Rendering helpers
  function setCellAppearance(r, c, color) {
    const cell = state.cellEls[r][c];
    cell.className = color ? `cell filled color-${color}` : 'cell';
  }

  function renderBoardFull() {
    for (let r = 0; r < GRID_SIZE; r++) {
      for (let c = 0; c < GRID_SIZE; c++) {
        setCellAppearance(r, c, state.grid[r][c]);
      }
    }
  }

  function clearGhostPreview() {
    for (const [r, c] of state.ghostKeys) {
      setCellAppearance(r, c, state.grid[r][c]);
    }
    for (const [r, c] of state.previewClearKeys) {
      state.cellEls[r][c].classList.remove('will-clear');
    }
    state.ghostKeys = [];
    state.previewClearKeys = [];
  }

  function showGhostPreview(piece, anchorRow, anchorCol) {
    clearGhostPreview();

    const ghostKeys = [];
    for (let r = 0; r < piece.rows; r++) {
      for (let c = 0; c < piece.cols; c++) {
        if (piece.matrix[r][c]) {
          const gr = anchorRow + r;
          const gc = anchorCol + c;
          const cell = state.cellEls[gr][gc];
          cell.classList.add('ghost', `color-${piece.color}`);
          ghostKeys.push([gr, gc]);
        }
      }
    }
    state.ghostKeys = ghostKeys;

    const { rowsToClear, colsToClear } = getCompletedLinesIfPlaced(piece.matrix, anchorRow, anchorCol);
    if (rowsToClear.length > 0 || colsToClear.length > 0) {
      const seen = new Set();
      const previewClearKeys = [];
      for (const r of rowsToClear) {
        for (let c = 0; c < GRID_SIZE; c++) {
          const k = r * GRID_SIZE + c;
          if (!seen.has(k)) {
            seen.add(k);
            state.cellEls[r][c].classList.add('will-clear');
            previewClearKeys.push([r, c]);
          }
        }
      }
      for (const c of colsToClear) {
        for (let r = 0; r < GRID_SIZE; r++) {
          const k = r * GRID_SIZE + c;
          if (!seen.has(k)) {
            seen.add(k);
            state.cellEls[r][c].classList.add('will-clear');
            previewClearKeys.push([r, c]);
          }
        }
      }
      state.previewClearKeys = previewClearKeys;
    }
  }

  function buildPieceGridElement(piece, cellPx, gapPx, cellClassName) {
    const wrapper = document.createElement('div');
    wrapper.style.gridTemplateColumns = `repeat(${piece.cols}, ${cellPx}px)`;
    wrapper.style.gridTemplateRows = `repeat(${piece.rows}, ${cellPx}px)`;
    wrapper.style.gap = `${gapPx}px`;

    for (let r = 0; r < piece.rows; r++) {
      for (let c = 0; c < piece.cols; c++) {
        const div = document.createElement('div');
        if (piece.matrix[r][c]) {
          div.className = `${cellClassName} block-tile color-${piece.color}`;
        } else {
          div.style.visibility = 'hidden';
        }
        wrapper.appendChild(div);
      }
    }
    return wrapper;
  }

  function computeTrayCellSize(slotEl, piece) {
    const rect = slotEl.getBoundingClientRect();
    const maxW = Math.max(40, rect.width - 14);
    const maxH = Math.max(40, rect.height - 14);
    const gap = 2.5;
    // Scale relative to a 5x5 bounding box so 1x1 doesn't look gigantic and 5x1 always fits
    const refDim = Math.max(5, piece.rows, piece.cols);
    const byRef = Math.min((maxW - gap * (refDim - 1)) / refDim, (maxH - gap * (refDim - 1)) / refDim);
    const byActual = Math.min((maxW - gap * (piece.cols - 1)) / piece.cols, (maxH - gap * (piece.rows - 1)) / piece.rows);
    // Slight cap so pieces feel visually harmonious inside the tray
    return Math.max(10, Math.min(24, byActual, byRef * 1.18));
  }

  function renderTray(animateNew = false) {
    for (let i = 0; i < TRAY_SIZE; i++) {
      const slotEl = el.traySlots[i];
      const piece = state.tray[i];
      slotEl.innerHTML = '';
      slotEl.classList.remove('empty', 'unplaceable', 'dragging');

      if (!piece) {
        slotEl.classList.add('empty');
        continue;
      }

      const cellSize = computeTrayCellSize(slotEl, piece);
      const pieceEl = buildPieceGridElement(piece, cellSize, 2.5, 'tray-cell');
      pieceEl.classList.add('tray-piece');
      if (animateNew) {
        pieceEl.classList.add('spawn-in');
        pieceEl.style.animationDelay = `${i * 55}ms`;
      }
      slotEl.appendChild(pieceEl);
    }
    updateTrayAffordance();
  }

  function updateTrayAffordance() {
    let anyCanFit = false;
    for (let i = 0; i < TRAY_SIZE; i++) {
      const piece = state.tray[i];
      const slotEl = el.traySlots[i];
      if (!piece) {
        slotEl.classList.remove('unplaceable');
        continue;
      }
      const fits = canPieceFitAnywhere(piece.matrix);
      slotEl.classList.toggle('unplaceable', !fits);
      if (fits) anyCanFit = true;
    }
    return anyCanFit;
  }

  // Visual FX: clearing clones, burst particles, floating score popups
  function spawnClearFX(clearedCells, metrics, linesCleared, streak, totalBonus, isPerfect) {
    const { frameRect } = metrics;
    const avgCell = (metrics.cellW + metrics.cellH) / 2;

    let sumX = 0;
    let sumY = 0;

    clearedCells.forEach(({ r, c, color }, index) => {
      const cellRect = state.cellEls[r][c].getBoundingClientRect();
      const left = cellRect.left - frameRect.left;
      const top = cellRect.top - frameRect.top;
      const cx = left + cellRect.width / 2;
      const cy = top + cellRect.height / 2;
      sumX += cx;
      sumY += cy;

      // Pop & fade clone
      const clone = document.createElement('div');
      clone.className = `clearing-clone color-${color}`;
      clone.style.left = `${left}px`;
      clone.style.top = `${top}px`;
      clone.style.width = `${cellRect.width}px`;
      clone.style.height = `${cellRect.height}px`;
      clone.style.animationDelay = `${Math.min(70, (index % 8) * 10)}ms`;
      el.fxLayer.appendChild(clone);
      setTimeout(() => clone.remove(), 460);

      // Burst particles (keep lightweight for smooth 60fps mobile perf)
      const pCount = linesCleared >= 2 ? 4 : 3;
      for (let p = 0; p < pCount; p++) {
        const particle = document.createElement('div');
        particle.className = `fx-particle color-${color}`;
        const size = Math.max(4, Math.round(avgCell * (0.14 + Math.random() * 0.14)));
        const angle = (Math.PI * 2 * p) / pCount + (Math.random() - 0.5) * 0.9;
        const speed = avgCell * (0.65 + Math.random() * 1.15);
        const dx = Math.cos(angle) * speed;
        const dy = Math.sin(angle) * speed - avgCell * 0.25;
        const rot = (Math.random() - 0.5) * 320;
        const dur = 380 + Math.random() * 200;

        particle.style.width = `${size}px`;
        particle.style.height = `${size}px`;
        particle.style.left = `${cx - size / 2}px`;
        particle.style.top = `${cy - size / 2}px`;
        particle.style.background = `var(--c-${color}-light)`;
        particle.style.setProperty('--dx', `${dx.toFixed(1)}px`);
        particle.style.setProperty('--dy', `${dy.toFixed(1)}px`);
        particle.style.setProperty('--rot', `${rot.toFixed(0)}deg`);
        particle.style.setProperty('--dur', `${dur.toFixed(0)}ms`);
        el.fxLayer.appendChild(particle);
        setTimeout(() => particle.remove(), dur + 40);
      }
    });

    // Subtle board shake on multi-line clears
    if (isPerfect) {
      el.boardFrame.classList.remove('board-perfect');
      void el.boardFrame.offsetWidth;
      el.boardFrame.classList.add('board-perfect');
    } else if (linesCleared >= 2) {
      el.boardFrame.classList.remove('board-shake');
      void el.boardFrame.offsetWidth;
      el.boardFrame.classList.add('board-shake');
    }

    // Center floating bonus popup
    const centerX = clearedCells.length > 0 ? sumX / clearedCells.length : frameRect.width / 2;
    const centerY = clearedCells.length > 0 ? sumY / clearedCells.length : frameRect.height / 2;
    const label = isPerfect
      ? `PERFECT +${totalBonus}`
      : linesCleared >= 2
      ? `COMBO x${linesCleared} +${totalBonus}`
      : streak >= 2
      ? `STREAK x${streak} +${totalBonus}`
      : `+${totalBonus}`;

    spawnScorePopup(
      label,
      Math.max(58, Math.min(frameRect.width - 58, centerX)),
      Math.max(36, Math.min(frameRect.height - 36, centerY)),
      isPerfect ? 'is-perfect' : linesCleared >= 2 || streak >= 2 ? 'is-combo' : ''
    );
  }

  function spawnScorePopup(text, x, y, extraClass = '') {
    const popup = document.createElement('div');
    popup.className = `score-popup ${extraClass}`.trim();
    popup.textContent = text;
    popup.style.left = `${x}px`;
    popup.style.top = `${y}px`;
    el.fxLayer.appendChild(popup);
    setTimeout(() => popup.remove(), extraClass === 'is-perfect' ? 1150 : extraClass === 'is-place' ? 600 : 860);
  }

  function showStreakBanner(streak) {
    clearTimeout(state.streakTimer);
    if (streak < 2) {
      el.streakBanner.classList.remove('visible');
      return;
    }
    el.streakBanner.textContent = `Streak ×${streak}`;
    el.streakBanner.classList.add('visible');
    state.streakTimer = setTimeout(() => {
      el.streakBanner.classList.remove('visible');
    }, 2400);
  }

  // Place piece onto grid, score, clear lines, refill tray, check game over
  function commitPlacement(slotIndex, anchorRow, anchorCol) {
    const piece = state.tray[slotIndex];
    if (!piece || !canPlace(piece.matrix, anchorRow, anchorCol)) return false;

    const metrics = measureGridMetrics();
    clearGhostPreview();

    let sumX = 0;
    let sumY = 0;
    let count = 0;

    // 1. Write cells to grid
    for (let r = 0; r < piece.rows; r++) {
      for (let c = 0; c < piece.cols; c++) {
        if (piece.matrix[r][c]) {
          const gr = anchorRow + r;
          const gc = anchorCol + c;
          state.grid[gr][gc] = piece.color;
          setCellAppearance(gr, gc, piece.color);
          const cellEl = state.cellEls[gr][gc];
          cellEl.classList.add('just-placed');
          setTimeout(() => cellEl.classList.remove('just-placed'), 240);

          const rect = cellEl.getBoundingClientRect();
          sumX += rect.left - metrics.frameRect.left + rect.width / 2;
          sumY += rect.top - metrics.frameRect.top + rect.height / 2;
          count++;
        }
      }
    }

    // Consume piece from tray
    state.tray[slotIndex] = null;
    state.piecesPlacedTotal++;

    // Placement points (1 point per cell)
    addScore(piece.cellCount);
    sound.playPlace(piece.cellCount);

    // 2. Check completed rows & columns simultaneously
    const { rows, cols } = findCurrentCompletedLines();
    const linesCleared = rows.length + cols.length;

    if (linesCleared > 0) {
      const seen = new Set();
      const clearedCells = [];
      for (const r of rows) {
        for (let c = 0; c < GRID_SIZE; c++) {
          const key = r * GRID_SIZE + c;
          if (!seen.has(key)) {
            seen.add(key);
            clearedCells.push({ r, c, color: state.grid[r][c] });
          }
        }
      }
      for (const c of cols) {
        for (let r = 0; r < GRID_SIZE; r++) {
          const key = r * GRID_SIZE + c;
          if (!seen.has(key)) {
            seen.add(key);
            clearedCells.push({ r, c, color: state.grid[r][c] });
          }
        }
      }

      // Clear logical state immediately for snappy rapid play
      for (const { r, c } of clearedCells) {
        state.grid[r][c] = null;
        setCellAppearance(r, c, null);
      }

      state.streak++;
      state.bestStreak = Math.max(state.bestStreak, state.streak);
      state.linesClearedTotal += linesCleared;

      const baseLineBonus = 10 * linesCleared * linesCleared; // 1->10, 2->40, 3->90, 4->160
      const streakMult = state.streak >= 2 ? Math.min(state.streak, 5) : 1;
      const isPerfect = isBoardCompletelyEmpty();
      const totalBonus = baseLineBonus * streakMult + (isPerfect ? 300 : 0);

      addScore(totalBonus);
      spawnClearFX(clearedCells, metrics, linesCleared, state.streak, totalBonus, isPerfect);
      showStreakBanner(state.streak);

      if (isPerfect) {
        sound.playPerfectClear();
      } else {
        sound.playClear(linesCleared, state.streak);
      }
    } else {
      state.streak = 0;
      el.streakBanner.classList.remove('visible');
      spawnScorePopup(`+${piece.cellCount}`, sumX / Math.max(1, count), sumY / Math.max(1, count), 'is-place');
    }

    // 3. Refill tray ONLY after all 3 pieces have been placed
    const trayEmpty = state.tray.every((p) => p === null);
    if (trayEmpty) {
      state.tray = generateTrayPieces();
      renderTray(true);
      sound.playNewTray();
    } else {
      renderTray(false);
    }

    // 4. Detect Game Over
    const anyFits = updateTrayAffordance();
    if (!anyFits) {
      scheduleGameOver(linesCleared > 0 ? 520 : 300);
    }

    return true;
  }

  function scheduleGameOver(delayMs) {
    if (state.isGameOver) return;
    state.isGameOver = true;
    clearTimeout(state.gameOverTimer);
    state.gameOverTimer = setTimeout(() => {
      sound.playGameOver();
      el.finalScore.textContent = state.score.toLocaleString();
      el.finalBestScore.textContent = state.bestScore.toLocaleString();
      el.statLines.textContent = String(state.linesClearedTotal);
      el.statBestCombo.textContent = state.bestStreak > 0 ? `×${state.bestStreak}` : '—';
      el.statPieces.textContent = String(state.piecesPlacedTotal);
      el.newBestTag.hidden = !state.newBestAchieved;
      el.gameOverOverlay.hidden = false;
      el.gameOverOverlay.classList.add('entering');
      el.playAgainBtn.focus({ preventScroll: true });
    }, delayMs);
  }

  function hideGameOver() {
    clearTimeout(state.gameOverTimer);
    el.gameOverOverlay.hidden = true;
    el.gameOverOverlay.classList.remove('entering');
  }

  // Drag & Drop (Pointer Events — unified mouse + touch)
  function updateDragPosition(clientX, clientY, pointerType) {
    if (!drag) return;

    const { metrics, piece, pieceW, pieceH, elDrag } = drag;
    const isTouch = pointerType === 'touch';
    const liftY = isTouch ? Math.max(54, metrics.cellH * 1.15) + pieceH * 0.5 : pieceH * 0.5;
    const left = clientX - pieceW * 0.5;
    const top = clientY - liftY;

    elDrag.style.transform = `translate3d(${left.toFixed(1)}px, ${top.toFixed(1)}px, 0)`;

    const anchorCol = Math.round((left - metrics.gridRect.left) / metrics.stepX);
    const anchorRow = Math.round((top - metrics.gridRect.top) / metrics.stepY);

    if (canPlace(piece.matrix, anchorRow, anchorCol)) {
      if (drag.anchorRow !== anchorRow || drag.anchorCol !== anchorCol) {
        drag.anchorRow = anchorRow;
        drag.anchorCol = anchorCol;
        drag.isValid = true;
        showGhostPreview(piece, anchorRow, anchorCol);
      }
    } else if (drag.isValid || drag.anchorRow !== null) {
      drag.anchorRow = null;
      drag.anchorCol = null;
      drag.isValid = false;
      clearGhostPreview();
    }
  }

  function snapBackAndCleanup(dragSession, playSound = false) {
    clearGhostPreview();
    if (playSound) sound.playInvalid();

    const { elDrag, slotIndex, metrics } = dragSession;
    const slotEl = el.traySlots[slotIndex];
    const trayPieceEl = slotEl ? slotEl.querySelector('.tray-piece') : null;

    if (trayPieceEl && document.body.contains(elDrag)) {
      const targetRect = trayPieceEl.getBoundingClientRect();
      const targetScaleX = targetRect.width / Math.max(1, dragSession.pieceW);
      const targetScaleY = targetRect.height / Math.max(1, dragSession.pieceH);
      const scale = Math.min(targetScaleX, targetScaleY);

      elDrag.classList.add('snapping');
      // Force layout before applying target transform
      void elDrag.offsetWidth;
      elDrag.style.transform = `translate3d(${targetRect.left.toFixed(1)}px, ${targetRect.top.toFixed(1)}px, 0) scale(${scale.toFixed(3)})`;
      elDrag.style.opacity = '0.88';

      setTimeout(() => {
        elDrag.remove();
        if (slotEl) slotEl.classList.remove('dragging');
      }, 200);
    } else {
      elDrag.remove();
      if (slotEl) slotEl.classList.remove('dragging');
    }
  }

  function cancelActiveDrag() {
    if (!drag) return;
    const session = drag;
    drag = null;
    snapBackAndCleanup(session, false);
  }

  function onSlotPointerDown(slotIndex, event) {
    if (state.isGameOver || drag) return;
    if (event.button !== 0 && event.pointerType === 'mouse') return;

    const piece = state.tray[slotIndex];
    if (!piece) return;

    event.preventDefault();
    sound.ensureContext();

    const slotEl = el.traySlots[slotIndex];
    const metrics = measureGridMetrics();
    const elDrag = buildPieceGridElement(piece, metrics.cellW, metrics.gapX, 'drag-cell');
    elDrag.classList.add('drag-piece');
    el.dragLayer.appendChild(elDrag);

    const pieceW = piece.cols * metrics.cellW + Math.max(0, piece.cols - 1) * metrics.gapX;
    const pieceH = piece.rows * metrics.cellH + Math.max(0, piece.rows - 1) * metrics.gapY;

    slotEl.classList.add('dragging');

    drag = {
      pointerId: event.pointerId,
      pointerType: event.pointerType,
      slotIndex,
      piece,
      metrics,
      elDrag,
      pieceW,
      pieceH,
      anchorRow: null,
      anchorCol: null,
      isValid: false,
    };

    try {
      slotEl.setPointerCapture(event.pointerId);
    } catch {
      // Fallback safely if pointer capture isn't supported
    }

    sound.playPickup();
    updateDragPosition(event.clientX, event.clientY, event.pointerType);
  }

  function onGlobalPointerMove(event) {
    if (!drag || event.pointerId !== drag.pointerId) return;
    event.preventDefault();
    updateDragPosition(event.clientX, event.clientY, drag.pointerType);
  }

  function onGlobalPointerUp(event) {
    if (!drag || event.pointerId !== drag.pointerId) return;
    const session = drag;
    drag = null;

    if (session.isValid && session.anchorRow !== null && session.anchorCol !== null) {
      session.elDrag.remove();
      const slotEl = el.traySlots[session.slotIndex];
      if (slotEl) slotEl.classList.remove('dragging');
      commitPlacement(session.slotIndex, session.anchorRow, session.anchorCol);
    } else {
      snapBackAndCleanup(session, true);
    }
  }

  function startNewGame() {
    cancelActiveDrag();
    hideGameOver();
    clearTimeout(state.streakTimer);
    el.streakBanner.classList.remove('visible');
    el.fxLayer.innerHTML = '';

    state.grid = createEmptyGrid();
    state.score = 0;
    state.newBestAchieved = false;
    state.streak = 0;
    state.bestStreak = 0;
    state.linesClearedTotal = 0;
    state.piecesPlacedTotal = 0;
    state.isGameOver = false;
    state.ghostKeys = [];
    state.previewClearKeys = [];

    renderBoardFull();
    updateScoreUI(false);
    state.tray = generateTrayPieces();
    renderTray(true);
  }

  function toggleMute() {
    sound.setMuted(!sound.muted);
    saveStorage(STORAGE_KEYS.muted, sound.muted ? '1' : '0');
    updateMuteUI();
    if (!sound.muted) {
      sound.playPickup();
    }
  }

  // Event bindings
  function bindEvents() {
    el.traySlots.forEach((slotEl, index) => {
      slotEl.addEventListener('pointerdown', (e) => onSlotPointerDown(index, e));
    });

    window.addEventListener('pointermove', onGlobalPointerMove, { passive: false });
    window.addEventListener('pointerup', onGlobalPointerUp);
    window.addEventListener('pointercancel', onGlobalPointerUp);

    el.muteToggle.addEventListener('click', toggleMute);
    el.restartBtn.addEventListener('click', startNewGame);
    el.playAgainBtn.addEventListener('click', startNewGame);

    window.addEventListener('keydown', (e) => {
      if (e.key === 'm' || e.key === 'M') {
        toggleMute();
      } else if (e.key === 'Escape' && drag) {
        cancelActiveDrag();
      } else if ((e.key === 'Enter' || e.key === ' ') && state.isGameOver && !el.gameOverOverlay.hidden) {
        if (document.activeElement !== el.muteToggle && document.activeElement !== el.restartBtn) {
          e.preventDefault();
          startNewGame();
        }
      }
    });

    let resizeTimer = null;
    window.addEventListener('resize', () => {
      if (drag) cancelActiveDrag();
      clearTimeout(resizeTimer);
      resizeTimer = setTimeout(() => {
        renderTray(false);
      }, 100);
    });
  }

  // Initialize
  function init() {
    initBoardDOM();
    updateMuteUI();
    bindEvents();
    startNewGame();
  }

  init();
})();
