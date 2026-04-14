// ── minimax.js ────────────────────────────────────────────────────────────────
// Minimax with alpha-beta pruning, move ordering, and heuristic evaluation.

// ── Heuristic evaluation ──────────────────────────────────────────────────────
function evaluate(state) {
  // Terminal state: scale heavily so any win/loss dominates heuristic noise
  if (state.gameOver) {
    return (state.scores.ai - state.scores.player) * 1000;
  }

  // Primary signal: score advantage (weight increased — merging must be attractive)
  const scoreDelta = (state.scores.ai - state.scores.player) * 20;

  // Merge proximity: reward AI same-value pairs that are close together
  const aiProximity = mergeProximityBonus(state, 'ai');

  // Penalty: discourage leaving the player set up for big merges
  const playerProximity = mergeProximityBonus(state, 'player');

  // Mobility edge: reward having MORE moves than the player.
  // With the new win condition (game ends when either player is stuck),
  // the AI should actively try to trap the player rather than hoard tiles.
  // Raw mobility bonus is removed — it was discouraging merges by rewarding tile count.
  const aiMoves     = getValidMoves(state, 'ai').length;
  const playerMoves = getValidMoves(state, 'player').length;
  const mobilityEdge = (aiMoves - playerMoves) * 5;

  return scoreDelta + aiProximity - playerProximity + mobilityEdge;
}

// For each pair of same-value tiles belonging to `owner`, reward proximity.
// Spec formula: tileValue * (10 / (distance + 1))
function mergeProximityBonus(state, owner) {
  const tiles = [];
  const { board } = state;
  for (let r = 0; r < BOARD_SIZE; r++) {
    for (let c = 0; c < BOARD_SIZE; c++) {
      const cell = board[r][c];
      if (cell?.owner === owner) tiles.push({ r, c, value: cell.value });
    }
  }

  let bonus = 0;
  for (let i = 0; i < tiles.length; i++) {
    for (let j = i + 1; j < tiles.length; j++) {
      if (tiles[i].value === tiles[j].value) {
        const dist = Math.abs(tiles[i].r - tiles[j].r) + Math.abs(tiles[i].c - tiles[j].c);
        bonus += tiles[i].value * (10 / (dist + 1));
      }
    }
  }
  return bonus;
}

// ── Move ordering ─────────────────────────────────────────────────────────────
// Merging moves ranked first → earlier alpha-beta cutoffs.
function orderedMoves(state, moves) {
  return moves.map(move => {
    const { row, col, dir } = move;
    const tile = state.board[row][col];
    const { blocker } = slideDestination(state.board, row, col, dir);
    let mergeValue = 0;
    if (blocker && blocker.tile.owner === tile.owner && blocker.tile.value === tile.value) {
      mergeValue = tile.value * 2;
    }
    return { move, mergeValue };
  })
  .sort((a, b) => b.mergeValue - a.mergeValue)
  .map(({ move }) => move);
}

// ── Minimax with alpha-beta ───────────────────────────────────────────────────
function minimax(state, depth, alpha, beta) {
  if (state.gameOver || depth === 0) return evaluate(state);

  const moves = getValidMoves(state, state.turn);
  // Fallback: shouldn't occur — applyMove handles skips — but be safe
  if (moves.length === 0) return evaluate(state);

  const ordered = orderedMoves(state, moves);

  if (state.turn === 'ai') {
    // Maximising
    let best = -Infinity;
    for (const move of ordered) {
      best = Math.max(best, minimax(applyMove(state, move, false), depth - 1, alpha, beta));
      alpha = Math.max(alpha, best);
      if (beta <= alpha) break;
    }
    return best;
  } else {
    // Minimising
    let best = Infinity;
    for (const move of ordered) {
      best = Math.min(best, minimax(applyMove(state, move, false), depth - 1, alpha, beta));
      beta = Math.min(beta, best);
      if (beta <= alpha) break;
    }
    return best;
  }
}

// ── Public entry point ────────────────────────────────────────────────────────
function getAIMove(state) {
  const moves = getValidMoves(state, 'ai');
  if (moves.length === 0) return null;

  const ordered = orderedMoves(state, moves);
  let bestMove  = ordered[0];
  let bestScore = -Infinity;

  for (const move of ordered) {
    const score = minimax(applyMove(state, move, false), MAX_DEPTH - 1, -Infinity, Infinity);
    if (score > bestScore) {
      bestScore = score;
      bestMove  = move;
    }
  }

  return bestMove;
}
