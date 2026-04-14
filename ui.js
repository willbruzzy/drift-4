// ── UI state ──────────────────────────────────────────────────────────────────
let gameState    = null;
let selectedTile = null;  // { row, col } | null
let aiLocked     = false;  // true while AI is computing / animating
let animating    = false;  // true during player slide animation
let lastMergePos  = null;   // { row, col } — triggers .just-merged on re-render
let lastSpawnPos  = null;   // { row, col } — triggers .just-spawned on re-render

// ── AI Web Worker ─────────────────────────────────────────────────────────────
// Minimax runs in a background thread so the UI never freezes.
// Falls back to a deferred synchronous call when served via file:// (where
// Workers are blocked by the browser's cross-origin security policy).
async function handleAIResponse(move) {
  if (move) {
    await animateTileSlide(move.row, move.col, move.dir);
    gameState = applyMove(gameState, move);
    const h = gameState.history[0];
    if (h?.merged) {
      lastMergePos = { row: h.toRow, col: h.toCol };
      showScorePop('ai', h.scored);
    }
    if (gameState.spawnedAt) lastSpawnPos = { ...gameState.spawnedAt };
  }

  aiLocked = false;
  document.querySelector('.ai-card')?.classList.remove('thinking');
  renderAll();

  if (!gameState.gameOver && gameState.turn === 'ai') scheduleAIMove();
}

let aiWorker = null;
try {
  aiWorker = new Worker('worker.js');
  aiWorker.onmessage = e => handleAIResponse(e.data);
} catch (e) {
  // file:// protocol blocks Workers — sync fallback used instead
}

// Read current cell geometry from CSS custom properties so the animation
// stays in sync with responsive breakpoints.
function getCellSize() {
  const s = getComputedStyle(document.documentElement);
  return {
    size: parseInt(s.getPropertyValue('--cell-size'), 10) || 72,
    gap:  parseInt(s.getPropertyValue('--gap'),       10) || 4,
  };
}

// ── DOM refs ──────────────────────────────────────────────────────────────────
const boardContainerEl = document.getElementById('board-container');
const boardEl          = document.getElementById('board');
const playerScoreEl    = document.getElementById('player-score');
const aiScoreEl        = document.getElementById('ai-score');
const turnIndicatorEl  = document.getElementById('turn-indicator');
const moveCounterEl    = document.getElementById('move-counter');
const logEntriesEl     = document.getElementById('log-entries');
const gameOverOverlay  = document.getElementById('game-over-overlay');
const gameOverTitleEl  = document.getElementById('game-over-title');
const finalScoresEl    = document.getElementById('final-scores');
const restartBtn       = document.getElementById('restart-btn');
const playAgainBtn     = document.getElementById('play-again-btn');

// ── Helpers ───────────────────────────────────────────────────────────────────
const sleep = ms => new Promise(r => setTimeout(r, ms));

// Animate a tile sliding from (row, col) in dir before the state is applied.
// The tile element translates to its final grid position over 180 ms.
async function animateTileSlide(row, col, dir) {
  const cellEl = boardEl.querySelector(`.cell[data-row="${row}"][data-col="${col}"]`);
  const tileEl = cellEl?.querySelector('.tile');
  if (!tileEl) return;

  const { finalRow, finalCol } = slideDestination(gameState.board, row, col, dir);
  const { size, gap } = getCellSize();
  const dx = (finalCol - col) * (size + gap);
  const dy = (finalRow - row) * (size + gap);

  tileEl.style.transition = 'transform 180ms ease-out';
  tileEl.style.zIndex = '20';
  tileEl.style.transform = `translate(${dx}px, ${dy}px)`;

  await sleep(190); // slightly longer than the transition
}

// Show a floating "+N" label near the owner's score panel.
function showScorePop(owner, amount) {
  const cardEl = owner === 'player'
    ? document.querySelector('.player-card')
    : document.querySelector('.ai-card');
  if (!cardEl) return;
  const pop = document.createElement('div');
  pop.className = `score-pop ${owner}`;
  pop.textContent = `+${amount}`;
  cardEl.appendChild(pop);
  setTimeout(() => pop.remove(), 660);
}

// ── Init ──────────────────────────────────────────────────────────────────────
function init() {
  gameState    = createInitialState();
  selectedTile = null;
  aiLocked     = false;
  animating    = false;
  lastMergePos = null;
  lastSpawnPos = null;
  boardContainerEl.classList.remove('game-over');
  renderAll();
}

// ── Render all ────────────────────────────────────────────────────────────────
function renderAll() {
  renderBoard();
  renderInfoPanel();
  if (gameState.gameOver) showGameOver();
  else                    hideGameOver();
}

// ── Board rendering ───────────────────────────────────────────────────────────
function renderBoard() {
  boardEl.innerHTML = '';
  const mergePos = lastMergePos;
  lastMergePos   = null;
  const spawnPos = lastSpawnPos;
  lastSpawnPos   = null;

  for (let r = 0; r < BOARD_SIZE; r++) {
    for (let c = 0; c < BOARD_SIZE; c++) {
      const cellEl = document.createElement('div');
      cellEl.className = 'cell';
      cellEl.dataset.row = r;
      cellEl.dataset.col = c;

      cellEl.addEventListener('click', () => {
        if (selectedTile && !animating) {
          selectedTile = null;
          renderBoard();
        }
      });

      const tile = gameState.board[r][c];
      if (tile) cellEl.appendChild(createTileElement(tile, r, c, mergePos, spawnPos));
      boardEl.appendChild(cellEl);
    }
  }
}

function createTileElement(tile, r, c, mergePos = null, spawnPos = null) {
  const el = document.createElement('div');
  el.className = `tile ${tile.owner}`;
  el.dataset.owner = tile.owner;
  el.dataset.value = tile.value;

  const isSelected   = selectedTile?.row === r && selectedTile?.col === c;
  const isPlayerTurn = gameState.turn === 'player' && !gameState.gameOver && !aiLocked && !animating;

  if (isSelected) el.classList.add('selected');
  if (mergePos?.row === r && mergePos?.col === c) el.classList.add('just-merged');
  if (spawnPos?.row === r && spawnPos?.col === c) el.classList.add('just-spawned');

  if (tile.owner === 'player' && isPlayerTurn && tileHasMoves(gameState, r, c)) {
    el.classList.add('selectable');
    el.addEventListener('click', e => { e.stopPropagation(); selectTile(r, c); });
  }

  const valEl = document.createElement('span');
  valEl.className = 'tile-value';
  valEl.textContent = tile.value;
  valEl.style.fontSize = tileFontSize(tile.value);
  el.appendChild(valEl);

  if (isSelected && tile.owner === 'player') {
    const symbols = { up: '↑', down: '↓', left: '←', right: '→' };
    for (const dir of ['up', 'down', 'left', 'right']) {
      if (!isValidMove(gameState, r, c, dir)) continue;
      const arrow = document.createElement('div');
      arrow.className = `dir-arrow ${dir}`;
      arrow.textContent = symbols[dir];
      arrow.addEventListener('click', e => { e.stopPropagation(); executePlayerMove(r, c, dir); });
      el.appendChild(arrow);
    }
  }

  return el;
}

function tileFontSize(value) {
  if (value < 100)  return '1.35rem';
  if (value < 1000) return '1.0rem';
  return '0.78rem';
}

// ── Selection ─────────────────────────────────────────────────────────────────
function selectTile(r, c) {
  if (animating) return;
  selectedTile = (selectedTile?.row === r && selectedTile?.col === c) ? null : { row: r, col: c };
  renderBoard();
}

// ── Execute player move ───────────────────────────────────────────────────────
async function executePlayerMove(row, col, dir) {
  if (animating || aiLocked || !isValidMove(gameState, row, col, dir)) return;

  animating    = true;
  selectedTile = null;
  renderBoard(); // clear selection & arrows before animating

  await animateTileSlide(row, col, dir);

  gameState = applyMove(gameState, { row, col, dir });
  const h = gameState.history[0];
  if (h?.merged) {
    lastMergePos = { row: h.toRow, col: h.toCol };
    showScorePop('player', h.scored);
  }
  if (gameState.spawnedAt) lastSpawnPos = { ...gameState.spawnedAt };

  animating = false;
  renderAll();

  if (!gameState.gameOver && gameState.turn === 'ai') scheduleAIMove();
}

// ── AI turn ───────────────────────────────────────────────────────────────────
function scheduleAIMove(delay = 420) {
  aiLocked = true;
  turnIndicatorEl.textContent = 'AI is thinking…';
  document.querySelector('.ai-card')?.classList.add('thinking');
  if (aiWorker) {
    setTimeout(() => aiWorker.postMessage(gameState), delay);
  } else {
    setTimeout(() => handleAIResponse(getAIMove(gameState)), delay);
  }
}

// ── Info panel ────────────────────────────────────────────────────────────────
function renderInfoPanel() {
  playerScoreEl.textContent = gameState.scores.player;
  aiScoreEl.textContent     = gameState.scores.ai;
  moveCounterEl.textContent = `Moves: ${gameState.moveCount}`;

  if (!gameState.gameOver && !aiLocked) {
    if (gameState.skipNotice === 'ai') {
      turnIndicatorEl.textContent = 'AI has no moves — your turn!';
      turnIndicatorEl.classList.add('skip-notice');
    } else if (gameState.skipNotice === 'player') {
      turnIndicatorEl.textContent = 'No moves for you — AI goes again!';
      turnIndicatorEl.classList.add('skip-notice');
    } else {
      turnIndicatorEl.textContent = gameState.turn === 'player' ? 'Your Turn' : 'AI Turn';
      turnIndicatorEl.classList.remove('skip-notice');
    }
  } else {
    turnIndicatorEl.classList.remove('skip-notice');
  }

  logEntriesEl.innerHTML = '';
  for (const h of gameState.history) {
    const entry = document.createElement('div');
    entry.className = `log-entry ${h.owner}`;
    const who   = h.owner === 'player' ? 'You' : 'AI';
    const from  = `(${h.fromRow},${h.fromCol})`;
    const merge = h.merged ? ` → +${h.scored}` : '';
    entry.textContent = `${who}: ${from} ${h.dir}${merge}`;
    logEntriesEl.appendChild(entry);
  }
}

// ── Game over ─────────────────────────────────────────────────────────────────
function showGameOver() {
  boardContainerEl.classList.add('game-over');
  const titles = { player: 'You Win!', ai: 'AI Wins!', draw: 'Draw!' };
  gameOverTitleEl.textContent = titles[gameState.winner] ?? 'Game Over';
  finalScoresEl.innerHTML = `
    <div class="final-score player">🔵 You: ${gameState.scores.player}</div>
    <div class="final-score ai">🔴 AI: ${gameState.scores.ai}</div>
  `;
  gameOverOverlay.classList.remove('hidden');
}

function hideGameOver() {
  gameOverOverlay.classList.add('hidden');
}

// ── Keyboard controls ─────────────────────────────────────────────────────────
document.addEventListener('keydown', e => {
  if (e.key === 'Escape') {
    if (!animating) { selectedTile = null; renderBoard(); }
    return;
  }
  if (e.key === 'r' || e.key === 'R') { init(); return; }

  if (!selectedTile || gameState.turn !== 'player' || gameState.gameOver || aiLocked || animating) return;

  const keyMap = {
    ArrowUp: 'up', w: 'up', W: 'up',
    ArrowDown: 'down', s: 'down', S: 'down',
    ArrowLeft: 'left', a: 'left', A: 'left',
    ArrowRight: 'right', d: 'right', D: 'right',
  };
  const dir = keyMap[e.key];
  if (dir) { e.preventDefault(); executePlayerMove(selectedTile.row, selectedTile.col, dir); }
});

// ── Buttons ───────────────────────────────────────────────────────────────────
restartBtn.addEventListener('click',   init);
playAgainBtn.addEventListener('click', init);

// ── Boot ──────────────────────────────────────────────────────────────────────
init();
