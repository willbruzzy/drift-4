// ── Constants ────────────────────────────────────────────────────────────────
const BOARD_SIZE        = 7;
const PIECES_PER_PLAYER = 8;
const STARTING_VALUE    = 2;
const MAX_DEPTH         = 5;

const DIRS = {
  up:    { dr: -1, dc:  0 },
  down:  { dr:  1, dc:  0 },
  left:  { dr:  0, dc: -1 },
  right: { dr:  0, dc:  1 },
};

// ── Initial state ─────────────────────────────────────────────────────────────
function createInitialState() {
  const board = Array.from({ length: BOARD_SIZE }, () => Array(BOARD_SIZE).fill(null));

  const playerPositions = [[0,0],[0,2],[0,4],[0,6],[1,1],[1,3],[1,5],[2,3]];
  const aiPositions     = [[6,0],[6,2],[6,4],[6,6],[5,1],[5,3],[5,5],[4,3]];

  for (const [r, c] of playerPositions) {
    board[r][c] = { owner: 'player', value: STARTING_VALUE };
  }
  for (const [r, c] of aiPositions) {
    board[r][c] = { owner: 'ai', value: STARTING_VALUE };
  }

  return {
    board,
    scores:     { player: 0, ai: 0 },
    turn:       'player',
    moveCount:  0,
    gameOver:   false,
    winner:     null,       // 'player' | 'ai' | 'draw'
    skipNotice: null,       // 'player' | 'ai' — who just had their turn skipped
    spawnedAt:  null,       // { row, col } of the tile spawned last move (for animation)
    history:    [],         // last 5 move records
  };
}

// ── Slide destination ─────────────────────────────────────────────────────────
// Returns where the tile at (row, col) lands when slid in dir.
// { finalRow, finalCol, blocker: { row, col, tile } | null }
function slideDestination(board, row, col, dir) {
  const { dr, dc } = DIRS[dir];
  let r = row, c = col;

  while (true) {
    const nr = r + dr;
    const nc = c + dc;

    if (nr < 0 || nr >= BOARD_SIZE || nc < 0 || nc >= BOARD_SIZE) {
      // Stopped at wall
      return { finalRow: r, finalCol: c, blocker: null };
    }
    if (board[nr][nc] !== null) {
      // Stopped against another tile
      return { finalRow: r, finalCol: c, blocker: { row: nr, col: nc, tile: board[nr][nc] } };
    }
    r = nr;
    c = nc;
  }
}

// ── Move validation ───────────────────────────────────────────────────────────
// A move is valid if the tile slides at least one cell, or merges with an adjacent same tile.
function isValidMove(state, row, col, dir) {
  const { board } = state;
  if (!board[row][col]) return false;
  const { finalRow, finalCol, blocker } = slideDestination(board, row, col, dir);
  if (finalRow !== row || finalCol !== col) return true;
  // Tile didn't slide — valid only if it merges with the adjacent same-owner same-value tile
  const tile = board[row][col];
  return !!(blocker && blocker.tile.owner === tile.owner && blocker.tile.value === tile.value);
}

// Returns all valid moves for the given owner.
function getValidMoves(state, owner) {
  const moves = [];
  const { board } = state;
  for (let r = 0; r < BOARD_SIZE; r++) {
    for (let c = 0; c < BOARD_SIZE; c++) {
      if (board[r][c]?.owner === owner) {
        for (const dir of Object.keys(DIRS)) {
          if (isValidMove(state, r, c, dir)) {
            moves.push({ row: r, col: c, dir });
          }
        }
      }
    }
  }
  return moves;
}

// Spawn a new tile (value 2) for `owner` in a random empty cell.
// Mutates `state` in place (safe because callers always work on clones).
function spawnTile(state, owner) {
  const empty = [];
  for (let r = 0; r < BOARD_SIZE; r++) {
    for (let c = 0; c < BOARD_SIZE; c++) {
      if (!state.board[r][c]) empty.push([r, c]);
    }
  }
  if (empty.length === 0) return; // board is full
  const [r, c] = empty[Math.floor(Math.random() * empty.length)];
  state.board[r][c] = { owner, value: STARTING_VALUE };
  state.spawnedAt = { row: r, col: c };
}

// Returns true if the tile at (row, col) has at least one valid move.
function tileHasMoves(state, row, col) {
  return Object.keys(DIRS).some(dir => isValidMove(state, row, col, dir));
}

// ── Apply move (immutable) ────────────────────────────────────────────────────
// doSpawn = false during minimax lookahead (avoids branching on randomness).
function applyMove(state, move, doSpawn = true) {
  const newState = deepCloneState(state);
  newState.skipNotice = null; // reset; set below only if a skip occurs
  newState.spawnedAt  = null; // reset spawn position
  const { row, col, dir } = move;
  const { board } = newState;
  const { dr, dc } = DIRS[dir];

  const tile = { ...board[row][col] };
  const { finalRow, finalCol, blocker } = slideDestination(board, row, col, dir);

  // Remove tile from origin
  board[row][col] = null;

  let totalScored = 0;
  let merged      = false;
  let placedRow   = finalRow;
  let placedCol   = finalCol;

  if (blocker && blocker.tile.owner === tile.owner && blocker.tile.value === tile.value) {
    // ── MERGE ──
    // Sliding tile and blocker are same owner + same value → merge at blocker position.
    const mergedValue = tile.value * 2;
    board[blocker.row][blocker.col] = { owner: tile.owner, value: mergedValue };
    newState.scores[tile.owner] += mergedValue;
    totalScored += mergedValue;
    merged    = true;
    placedRow = blocker.row;
    placedCol = blocker.col;

    // ── CHAIN MERGE ──
    // Check if the newly placed tile is immediately adjacent to another
    // same-owner, same-value tile further in the direction of travel.
    // The tile created by a chain merge cannot merge again this turn (spec §4).
    const chainRow = blocker.row + dr;
    const chainCol = blocker.col + dc;
    if (chainRow >= 0 && chainRow < BOARD_SIZE && chainCol >= 0 && chainCol < BOARD_SIZE) {
      const chainTarget = board[chainRow][chainCol];
      if (chainTarget && chainTarget.owner === tile.owner && chainTarget.value === mergedValue) {
        const chainValue = mergedValue * 2;
        board[blocker.row][blocker.col] = null;
        board[chainRow][chainCol] = { owner: tile.owner, value: chainValue };
        newState.scores[tile.owner] += chainValue;
        totalScored += chainValue;
        placedRow = chainRow;
        placedCol = chainCol;
      }
    }
  } else {
    // No merge — tile rests at its final slide position.
    board[finalRow][finalCol] = tile;
  }

  newState.moveCount++;

  // Record move in history
  const sym = { up: '↑', down: '↓', left: '←', right: '→' }[dir];
  newState.history.unshift({
    owner:   tile.owner,
    fromRow: row,
    fromCol: col,
    toRow:   placedRow,
    toCol:   placedCol,
    dir:     sym,
    merged,
    scored:  totalScored,
  });
  if (newState.history.length > 5) newState.history.pop();

  // Advance turn
  const nextTurn = state.turn === 'player' ? 'ai' : 'player';
  newState.turn = nextTurn;

  // End game if either player has no moves
  const nextMoves = getValidMoves(newState, nextTurn);
  if (nextMoves.length === 0) {
    newState.gameOver = true;
    const ps = newState.scores.player;
    const as = newState.scores.ai;
    newState.winner = ps > as ? 'player' : as > ps ? 'ai' : 'draw';
  }

  if (doSpawn && !newState.gameOver) {
    spawnTile(newState, state.turn);
    // Spawn may have blocked the next player's last move — re-check.
    if (getValidMoves(newState, nextTurn).length === 0) {
      newState.gameOver = true;
      const ps = newState.scores.player;
      const as = newState.scores.ai;
      newState.winner = ps > as ? 'player' : as > ps ? 'ai' : 'draw';
    }
  }

  return newState;
}

// ── Deep clone ────────────────────────────────────────────────────────────────
function deepCloneState(state) {
  return {
    board:      state.board.map(row => row.map(cell => cell ? { ...cell } : null)),
    scores:     { ...state.scores },
    turn:       state.turn,
    moveCount:  state.moveCount,
    gameOver:   state.gameOver,
    winner:     state.winner,
    skipNotice: state.skipNotice,
    history:    state.history.map(h => ({ ...h })),
  };
}
