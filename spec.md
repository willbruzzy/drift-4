# Drift — Game Specification (v2)

## Concept
Drift is a two-player competitive puzzle-strategy game on a 7x7 grid. Each player controls a set of numbered tiles. On your turn, slide one tile in a cardinal direction — it glides until hitting a wall or another tile. If it collides with one of your own tiles of the same value, they merge into a single tile worth double the points. Opponent tiles act as blockers but never merge with yours. The game ends when no moves remain for either player. Highest score wins.

---

## Board
- **Size:** 7 × 7 grid
- **Coordinates:** (row, col), 0-indexed from top-left
- **Cells:** Empty, or occupied by a tile `{ owner: 'player'|'ai', value: number }`

---

## Starting Layout
Each player begins with **8 tiles**, all valued at **2**.

**Player (Blue) starting positions:**
```
(0,0)=2  (0,2)=2  (0,4)=2  (0,6)=2
(6,1)=2  (6,3)=2  (6,5)=2  (6,6)=2  ← wait, see below
```

Actually use this clean alternating layout:
```
Row 0: B . B . B . B     (cols 0, 2, 4, 6)
Row 6: . B . B . B . B   (cols 1, 3, 5 — only 4 fit, use cols 1,3,5,7... adjust)
```

Use this exact layout instead:
```
Player (Blue) tiles at: (0,0), (0,2), (0,4), (0,6), (6,0), (6,2), (6,4), (6,6)
AI    (Red)   tiles at: (1,1), (1,3), (1,5), (3,0), (3,6), (5,1), (5,3), (5,5)
```

All tiles start with value **2**. The interleaved starting positions ensure pieces are separated and must be maneuvered to merge.

---

## Turns
- **Player (Blue) goes first**
- Players alternate turns
- If a player has no valid moves, they **skip** their turn
- If **both** players have no valid moves → **game over**

---

## Slide Rules
1. Select one of your tiles and choose a direction (↑ ↓ ← →)
2. The tile slides one cell at a time in that direction
3. It stops when:
   - The next cell would be off the board (stops at the wall), OR
   - The next cell is occupied by any tile (stops in its current cell)
4. **A move is invalid** if the tile cannot move at all in the chosen direction (already against a wall or immediately blocked). The player must choose again.
5. Tiles never jump over other tiles

---

## Merge Rules
After a tile slides to its final position:

1. Check the cell the tile **stopped against** (the blocker):
   - If the blocker is **your own tile** and has the **same value** → **MERGE**
   - Otherwise → no merge, tile simply rests where it stopped

2. **On merge:**
   - Both tiles are removed
   - A new tile with **doubled value** is placed at the blocker's position
   - The player scores points equal to the **doubled value**
   - Example: two `4` tiles merge → one `8` tile appears, player scores `8` points

3. **Chain merges:** After a merge, if the new tile is immediately adjacent to another same-owner, same-value tile in the direction of travel, merge again. Keep resolving until no more merges are possible. Each chain merge adds its doubled value to the score.

4. A tile that has **just been created by a merge** cannot merge again in the same turn (prevents runaway chains beyond the initial chain — this can be toggled as a rule variant).

---

## Scoring
- Score increases only on merges
- `score += mergedTileValue` (the doubled value, not the original)
- Scores are **cumulative** across the whole game
- No points for sliding without merging
- Final score is displayed prominently at game over

---

## Win Condition
When neither player can make any valid move:
- Compare `playerScore` vs `aiScore`
- Higher score wins
- Tie → draw (rare but possible)

---

## Minimax AI Specification

### Algorithm
- **Minimax with alpha-beta pruning**
- **Search depth:** 5 ply (constant `MAX_DEPTH = 5`)
- AI **maximizes** `(aiScore - playerScore)` — relative score advantage
- At depth limit, apply heuristic evaluation

### Move Ordering
Before recursing, sort candidate moves by their immediate merge value (moves that produce a merge ranked first). This produces earlier cutoffs and faster search.

### Heuristic Evaluation Function
```
h(state) = scoreDelta
         + mergeProximityBonus
         + mobilityBonus
         - opponentMergeProximityBonus
```

#### Score Delta
```
scoreDelta = (ai.score - player.score) * 10
```
Primary signal — weight heavily.

#### Merge Proximity Bonus
For each pair of AI tiles with the same value, calculate their Manhattan distance. Closer pairs = higher bonus (they're almost ready to merge).
```
for each same-value AI tile pair:
  bonus += tileValue * (10 / (distance + 1))
```

#### Mobility Bonus
```
mobilityBonus = (count of valid AI moves) * 3
```
Encourages the AI to keep options open.

#### Opponent Merge Proximity Penalty
Same as merge proximity bonus but for the player — subtract this from AI's score to discourage moves that set up the player for big merges.

#### Terminal State
```
Game over → return (aiScore - playerScore) * 1000
```

---

## UI Specification

### Layout
```
+-----------------------------------------------+
|  DRIFT                              [Restart]  |
+---------------------------+-------------------+
|                           |  🔵 YOU           |
|                           |  Score: 128       |
|      7x7 BOARD            |                   |
|                           |  🔴 AI            |
|                           |  Score: 96        |
|                           |                   |
|                           |  Turn: Your turn  |
|                           |  Moves: 22        |
+---------------------------+-------------------+
```

### Tile Color Tiers (value-based, like 2048)
| Value | Background | Text |
|---|---|---|
| 2 | `#1e3a5f` | `#93c5fd` |
| 4 | `#1e4d6b` | `#7dd3fc` |
| 8 | `#155e75` | `#38bdf8` |
| 16 | `#0e7490` | `#fff` |
| 32 | `#0369a1` | `#fff` |
| 64 | `#1d4ed8` | `#fff` |
| 128+ | `#4f46e5` | `#fff` (glow effect) |

AI (Red) tiles use the same value tiers but in a red/orange palette:
| Value | Background | Text |
|---|---|---|
| 2 | `#4c1d1d` | `#fca5a5` |
| 4 | `#7f1d1d` | `#f87171` |
| 8 | `#991b1b` | `#fca5a5` |
| 16+ | `#b91c1c` | `#fff` |

### Visual Theme — Deep Space / Neon
| Element | Style |
|---|---|
| Page background | `#0a0f1a` |
| Board background | `#0d1520` |
| Grid lines | `#1e2d40` |
| Empty cells | `#111827` slight inset shadow |
| Selected tile | White outline + `box-shadow: 0 0 16px rgba(255,255,255,0.4)` |
| Merge flash | Tile scales to 1.2x then back, brief white flash |
| Score increase | Number animates upward with `+N` float indicator |
| Font | `'Space Grotesk'` or `'Inter'` from Google Fonts |

### Animations
- **Slide:** `transition: transform 180ms ease-out` on tile movement
- **Merge:** `@keyframes mergePop` — scale 1 → 1.25 → 1 over 250ms + brightness flash
- **Score pop:** Floating `+8` label appears above score and fades up over 600ms
- **AI thinking:** Pulsing border on AI score panel while minimax runs
- **Game over:** Board fades to 40% opacity, centered overlay card with scores and winner

### Controls
- **Click** one of your tiles to select it (highlights valid directions with subtle arrows)
- **Click an arrow** or press **WASD / arrow keys** to slide in that direction
- **Escape** or click elsewhere to deselect
- **R** or Restart button resets the board

### Info Panel
- Player and AI score (large, prominent)
- Whose turn it is
- Move counter
- Last 5 moves log: e.g. `You: (0,2) ↓ → merged! +8`

---

## Constants
```js
const BOARD_SIZE = 7;
const PIECES_PER_PLAYER = 8;
const STARTING_VALUE = 2;
const MAX_DEPTH = 5;
```

---

## Edge Cases
- Tile slides but doesn't merge → no score, tile just repositions
- Tile slides zero distance (already blocked in chosen direction) → invalid move, re-prompt
- Both players stuck simultaneously → game over immediately
- One player runs out of tiles (all merged into one mega-tile) → they likely have few moves left, game continues until stuck
- Very large tile values (512+) → CSS handles with same color tier as 128+, value still displays
