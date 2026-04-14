# Drift — Development Plan (v2)

## Project Overview
Drift is an original two-player strategy game on a 7x7 grid. Pieces have numeric values and slide until hitting a wall or another piece. When two same-color pieces collide, they merge into a single piece with a doubled value — scoring the player that many points. Opponent pieces act as blockers. The game ends when neither player can make any valid move; highest score wins. The computer opponent uses minimax with alpha-beta pruning.

---

## Tech Stack
- **Vanilla HTML/CSS/JS** — single-folder project, no build tools needed in a Codespace
- **CSS Grid** — for board layout and piece positioning
- **CSS Transitions** — for slide and merge animations
- **No external dependencies**

---

## File Structure
```
drift-4/
├── index.html        # HTML structure and layout
├── style.css         # Visual styling, animations, theme
├── game.js           # Game state, slide logic, merge logic, scoring, turn management
├── minimax.js        # Minimax algorithm, alpha-beta pruning, heuristic evaluation
└── ui.js             # DOM rendering, event listeners, animation coordination
```

---

## Development Phases

### Phase 1 — Board & Slide Mechanics (Day 1)
- [ ] Set up `index.html` with 7x7 CSS grid board
- [ ] Render pieces with their numeric values displayed
- [ ] Place starting pieces (see spec for initial layout)
- [ ] Implement slide logic: piece moves in chosen direction until blocked
- [ ] Detect blocked moves (piece can't move in a direction)
- [ ] Highlight valid directions when a piece is selected

### Phase 2 — Merge Logic & Scoring (Day 1–2)
- [ ] Detect when a sliding piece lands adjacent to a same-color piece of equal value
- [ ] Trigger merge: remove both pieces, place a doubled-value piece at the destination
- [ ] Add merged value to the active player's score
- [ ] Display live scores in the UI panel
- [ ] Prevent merging with opponent pieces (they only block)
- [ ] Handle chain merges: if a merged piece immediately touches another same-value piece, resolve again

### Phase 3 — Turn Logic & End Condition (Day 2)
- [ ] Alternate turns between Player and AI
- [ ] After each move, check if the next player has any valid moves
- [ ] If a player has no valid moves, they skip their turn
- [ ] If neither player can move → game over, show final scores and winner
- [ ] Add restart button and game over overlay

### Phase 4 — Minimax AI (Day 2–3)
- [ ] Define serializable game state object
- [ ] Implement move generator for all valid AI slides
- [ ] Build minimax with alpha-beta pruning (depth 5)
- [ ] Implement heuristic evaluation function (see spec)
- [ ] Add move ordering for pruning efficiency
- [ ] Tune depth — target under 500ms per AI move

### Phase 5 — Animations & Feel (Day 3–4)
- [ ] Smooth slide animation (CSS transform transition)
- [ ] Merge animation: pieces pulse and scale on merge, number flips to new value
- [ ] Score counter animates upward when points are added
- [ ] "AI thinking" indicator while minimax runs
- [ ] Game over animation: board dims, winner card appears

### Phase 6 — Visual Design (Day 4)
- [ ] Custom color palette and typography (see spec for theme)
- [ ] Piece tiles styled with value-based color tiers (like 2048)
- [ ] Responsive layout that fits without scrolling
- [ ] Score panel with live totals, turn indicator, move history

### Phase 7 — Testing & Tuning (Day 5)
- [ ] Play-test for fun and balance
- [ ] Verify no illegal merges or moves are possible
- [ ] Edge cases: single piece left per player, fully packed board, very high tile values
- [ ] Tune heuristic weights based on gameplay feel
- [ ] Final polish pass

---

## Key Implementation Notes

### State Representation
```js
const state = {
  // board[r][c] = { owner: 'player'|'ai', value: number } or null
  board: Array(7).fill(null).map(() => Array(7).fill(null)),
  scores: { player: 0, ai: 0 },
  turn: 'player', // 'player' | 'ai'
  moveCount: 0
}
```

### Move Representation
```js
// A move = which piece + which direction
const move = { row: 2, col: 3, dir: 'up' } // 'up' | 'down' | 'left' | 'right'
```

### Slide + Merge Resolution
```js
function applyMove(state, move) {
  // 1. Slide piece from (row, col) in dir until blocked by wall or any piece
  // 2. Check the blocking cell:
  //    - Same owner + same value → MERGE: remove both, place 2x value, add to score
  //    - Anything else → piece just stops one cell before the blocker
  // 3. Return new state (always return a copy — never mutate for minimax safety)
}
```

### Immutability for Minimax
Deep-clone state before every minimax branch. Use `structuredClone(state)` or a manual board copy. Never mutate the original state object.

---

## Milestones
| Milestone | Deliverable |
|---|---|
| End of Day 1 | Board renders, pieces slide correctly, two humans can play |
| End of Day 2 | Merges score correctly, game ends properly, turn logic solid |
| End of Day 3 | AI opponent functional |
| End of Day 4 | Full animations and visual polish |
| End of Day 5 | Tuned, tested, submission-ready |
