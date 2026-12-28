# Family Feud for the Web — Build Plan

A browser game for running a Family Feud night: one person hosts from a laptop
and the audience watches the board on a TV or projector. No accounts. A small
relay server connects displays on other devices; the game itself runs in the
host's browser.

This file is the contract for everyone building the game. Read §1–§8 for the
design, then your work package in §9. Shared contracts live in code:

| Contract | File |
|---|---|
| State, actions, cues | `src/game/types.ts` |
| Presets and constants | `src/game/config.ts` |
| Derived values (implemented) | `src/game/selectors.ts` |
| Demo states for every screen | `src/game/demo.ts` |
| Design tokens / UI primitives | `src/styles/tokens.css`, `src/styles/ui.css` |
| Routing | `src/hooks/useHashRoute.ts`, `src/App.tsx` |

Stub modules already exist with their final signatures, and the project
typechecks today. Implement behind those signatures. Don't rename exports.

---

## 1. Goals

- **Real-show feel**: flipping answer tiles, big red X's, the bank, the ding
  and buzzer, double and triple rounds, steals, and Fast Money with a timer.
- **The host needs no rulebook**: the host screen always says what to do next
  and offers only the buttons that make sense right now.
- **Host and display are separate**: the *host* holds the answers and the
  controls. A *display* is any device that enters the host's 4-letter code, or
  a board window dragged to a plugged-in TV. One-screen setups get a
  presentation mode instead.
- **Forgiving**: undo every action, adjust scores by hand, and a refresh never
  loses the game.
- **Customizable**: built-in question packs, plus an editor with JSON
  import and export.

Out of scope for v1: a phone as a second remote, online
multiplayer, buzzer hardware, and recorded TV audio (all sounds are
synthesized).

## 2. Rules as implemented

**Main game.** It has 3, 4 or 6 rounds (or "first to 300"). Each round has a
multiplier (×1, ×1, ×2, ×3 for Classic).

1. **Face-off.** The host reads the question and shows it on the board. One
   player from each team buzzes in. The host reveals each correct answer (the
   points go to the bank) or strikes a wrong one (a single X that doesn't
   count toward the 3). The host then picks which team plays.
2. **Play.** The controlling team guesses. A correct answer is revealed and
   added to the bank. A wrong answer is a strike. If every answer is revealed,
   the controlling team wins the bank.
3. **Steal.** On the 3rd strike the other team gets one guess. If the host
   reveals an answer, it's added to the bank and the stealing team wins the
   bank. If the host strikes, the controlling team wins the bank.
4. **Round over.** The bank goes to the winner's score. The host may reveal
   the leftover answers for the audience, and these score nothing.
5. **Game over.** This comes after the last round, or when a team reaches the
   target. The host can also end early or play an extra round.

The bank always holds `points × multiplier`. Tiles show the raw survey
points.

**Fast Money** is optional and played by one team.

- There are 5 questions. Player 1 gets 20 seconds and player 2 gets 25.
- The host types each answer and matches it to a survey answer (or "no
  match"), which sets the points. The points can be edited by hand.
- Each row is revealed in two steps: the text first, then the points.
- While player 2 plays, player 1's answers are hidden on the board.
- A "Duplicate" buzzer is for player 2 repeating an answer.
- The team wins when the points shown on the board reach the target
  (default 200).

## 3. Screens, routes, windows

Routing is hash based (`src/hooks/useHashRoute.ts`), so the static build
works from any path.

| Route | Screen | Window | Owns state? |
|---|---|---|---|
| `#/` | **SetupScreen**: new game, resume, how-to | host | yes (HostGameProvider) |
| `#/host` | **HostScreen**: control panel | host | yes |
| `#/editor` | **EditorScreen**: question packs | host | yes (unused) |
| `#/board` | **BoardScreen**: asks for the host's code | board (TV) | no |
| `#/board?code=<code>` | Audience display for that host | board (popup / TV) | **no**, mirror only |
| `#/board?demo=<kind>` | Board fed by `demoState(kind)`, no sync | any | no |

`App.tsx` mounts `HostGameProvider` only for non-board routes. The board
window must never instantiate host logic.

Typical setup: open the app on a laptop and start a game. On the TV, open the
same address and enter the code from the host's top bar. If the TV is plugged
into the laptop, click "Board window" instead, drag the popup to the TV and
click it once to enable sound and go full screen. With only one screen, press
**P** for presentation mode, which turns the host window into the board while
the keyboard shortcuts keep working.

## 4. State model

See `src/game/types.ts` for the full types. Key points:

- `GameState` is the single, serializable source of truth. It contains
  everything the board needs to render.
- `screen`: `title` → `round` (repeats) → `gameOver` → optional `fastMoney`,
  which can go back to `gameOver`.
- `round.phase`: `faceoff` → `play` → (`steal`) → `done`.
- `pool` holds the unused questions, with `pool[0]` next. Fast Money questions
  are reserved separately in `fastMoneyQuestions`.
- `fx` is a one-shot effect channel: `{ id, cues, strikes? }`. Every action
  that should make a sound or flash an X sets `fx = { id: prev.id + 1, cues,
  strikes }`. Actions with no effect leave `fx` untouched.
- Views react to fx **only when `fx.id` changes after mount**, so reloads
  never replay sounds.
- The countdown is wall-clock: `remaining = remainingMs - (now - startedAt)`
  (see `timerRemaining`). A display's clock can differ from the host's, so
  displays shift `startedAt` by the difference when a state arrives
  (`shiftClock`).

## 5. Actions (engine contract)

`gameReducer(state, action)` is pure. `Date.now()` and randomness come in
through action payloads or `createGame`'s `random`. **Any action that is
invalid in the current state returns the same object reference.**

Abbreviations: `R` = `state.round`, `ctl` = `R.control`, `other(t)` =
`otherTeam(t)`, `mult` = `R.multiplier`. "Award T" means:
`teams[T].score += R.bank; R.winner = T; R.awarded = R.bank; R.phase = 'done'`.

| Action | Valid when | Effect | fx |
|---|---|---|---|
| `START_ROUND` | `canStartRound(state)` | `roundsPlayed++`; new round from `pool[0]` (pool shifts), `number = roundsPlayed`, `multiplier = multiplierFor(config, number)`, all hidden, `questionVisible=false`, `strikes=0`, `bank=0`, `control=null`, `phase='faceoff'`, `winner=null`, `awarded=0`; `screen='round'` | `['roundStart']` |
| `EXTRA_ROUND` | `screen==='gameOver'` and `pool.length>0` | In `rounds` mode, set `config.multipliers` to the multipliers of the rounds already played plus the last multiplier, so the extra round is always the final one. Then the same as START_ROUND (ignores `isGameDecided`) | `['roundStart']` |
| `SWAP_QUESTION` | `canSwapQuestion(state)` | Replace `R.question` with `pool[0]` (pool shifts; the old question is discarded), reset `revealed`, `questionVisible=false`, `bank=0` | none |
| `TOGGLE_QUESTION` | `R` exists and `screen==='round'` | Flip `questionVisible` | none |
| `REVEAL {index}` | `screen==='round'`, valid index, not yet revealed | Mark revealed and set `questionVisible=true`. By phase: **faceoff** adds `points*mult` to the bank. **play** adds to the bank; if all are now revealed, award `ctl`. **steal** adds to the bank, then awards `other(ctl)`. **done** reveals only, no points. | `['ding']`, or `['ding','fanfare']` when it awards |
| `STRIKE` | `screen==='round'`, phase ≠ done | Sets `questionVisible=true`. By phase: **faceoff** changes no counters. **play** does `strikes++`, and at 3 sets `phase='steal'`. **steal** awards `ctl`. | **faceoff**: `['strike']`, `strikes:1`. **play**: `['strike']`, `strikes:R.strikes` (after the increment). **steal**: `['strike','fanfare']`, `strikes:1` |
| `SET_CONTROL {team}` | phase `faceoff` or `play` | `control=team`; faceoff → `play` | none |
| `AWARD {team}` | `screen==='round'`, phase ≠ done | Award `team` (a manual override, bank may be 0) | `['fanfare']` |
| `ADJUST_SCORE {team,delta}` | always | `score = max(0, score+delta)` | none |
| `RENAME_TEAM {team,name}` | always | `name = name.slice(0, MAX_TEAM_NAME)` (no trim; the UI trims on blur) | none |
| `END_GAME` | `screen` is `title` or `round` | `screen='gameOver'` (an unfinished bank is not awarded; `round` is kept) | `['win']` |
| `FM_START {team}` | `screen==='gameOver'`, `fastMoneyQuestions.length>0` | Fresh `fastMoney`: given team, those questions, `player=0`, empty entries (`text:'', points:0, match:null`, both shown flags false), `hideFirst=false`, timer `durationMs = fastMoneySeconds[0]*1000`, `remainingMs = durationMs`, `startedAt=null`, `finished=false`; `screen='fastMoney'` | `['roundStart']` |
| `FM_SET_ENTRY {player,q,text?,match?,points?}` | fastMoney exists, valid q | Patch the given fields. When `match` is given (and `points` isn't), `points = match===null ? 0 : answers[match].points`. An explicit `points` wins (clamped ≥0) | none |
| `FM_REVEAL {player,q}` | fastMoney exists, valid q | If `!textShown`, set `textShown=true`. Otherwise, if `!pointsShown`, set `pointsShown=true`. Otherwise no-op | text: `['flip']`. Points: `points>0 ? ['ding'] : ['buzzer']`, plus `'win'` when the revealed total crosses `fastMoneyTarget` (before < target ≤ after) |
| `FM_SET_PLAYER {player}` | fastMoney exists | `player`; timer reset to `fastMoneySeconds[player]`; `hideFirst = player===1` | none |
| `FM_HIDE_FIRST {hide}` | fastMoney exists | `hideFirst = hide` | none |
| `FM_TIMER {op,now}` | fastMoney exists | **start**: if paused and `remainingMs>0`, set `startedAt=now`. **pause**: if running, `remainingMs = timerRemaining(timer, now)`, `startedAt=null`. **reset**: `remainingMs=durationMs`, `startedAt=null`. A start/pause that changes nothing returns the same state | none |
| `FM_TIME_UP` | fastMoney timer running | `remainingMs=0`, `startedAt=null` | `['timeUp']` |
| `FM_DUPLICATE` | fastMoney exists | (sound only) | `['duplicate']` |
| `FM_FINISH` | fastMoney exists, not finished | `finished=true`, `hideFirst=false` | won ? `['win']` : `['buzzer']` (won = `fmWon`) |
| `FM_EXIT` | `screen==='fastMoney'` | `screen='gameOver'` (fastMoney kept) | none |
| `TOGGLE_SOUND` | always | `soundOn = !soundOn` | none |

`round.winner` is non-null whenever `phase==='done'`, because every path to
`done` awards someone.

### 5.1 createGame(config, pack, random)

- Use only questions with `MIN_ANSWERS` (3) or more answers, and
  Fisher-Yates shuffle them with `random`.
- If `config.fastMoney` is on, reserve `FAST_MONEY_QUESTION_COUNT` questions.
  Prefer ones with 5 or more answers (better matching), taken from the
  shuffled order. They're removed from the pool. If the pack has too few
  questions to cover both rounds and Fast Money, the rounds take priority,
  so reserve only what's left over (possibly 0).
- Teams get `config.teamNames`, trimmed, with an empty name falling back to
  `Team N`, and score 0. Other values: `screen='title'`, `round=null`,
  `roundsPlayed=0`, `fastMoney=null`, `soundOn=true`,
  `fx={id:0,cues:[]}`, `version: 1`.

## 6. Sync, persistence, undo

**Session** (`src/sync/session.ts`): `localStorage['ff.session.v1']` holds the
host's `{code, key}`. It's created with the first game and kept across
refreshes and new games. `newCode()` replaces it, which drops every display.
The key is secret and proves ownership of the code to the relay.

**Transport** (`src/sync/channel.ts`): `openChannel({code, hostKey?, …})` sends
every message two ways at once. The relay reaches other devices.
`BroadcastChannel('family-feud:<code>')` reaches a board window in the same
browser, even without a relay. A board that hears the host directly ignores
relayed states, which could arrive late and roll it back.

- host → boards: `{type:'state', state, sentAt}`, sent after every state change
  (including `null` after `clearGame`) and after every relay reconnect. `state`
  goes through `toBoardState()` first, which blanks everything the audience
  hasn't seen. **Never post a raw `GameState`.**
- board → host: `{type:'board-hello', board}` on mount and whenever the host
  comes online (the host replies with the state), `board-ping` every 2 s, and
  `board-bye` on `pagehide`. `board` is a random id per display.

**Relay** (`server/relay.ts`, messages in `server/protocol.ts`): a WebSocket at
`relay`, relative to the page. It runs in `server/index.ts` in production and
as a Vite plugin in dev and preview.

- The first message joins a room: `{type:'join', role, code, key?}`. After that
  the relay forwards host messages to boards and board messages to hosts, and
  nothing else. It never stores or parses game state.
- The first host's key owns the code while anyone is in the room. A host with
  another key gets `relay-code-taken` and picks a new code.
- Boards get `relay-host` with `online` on join and whenever the host comes or
  goes. Everyone gets a `relay-beat` every 10 s. Clients reconnect after 25 s
  of silence, and the relay drops clients that stop answering pings.
- Phones freeze hidden pages, so when a page becomes visible again it
  reconnects at once if the connection is down or has been quiet for 15 s.

**Persistence** (`src/data/gameStorage.ts`): `localStorage['ff.game.v1']`
holds the latest state. It's written by the host after every change and read
on host startup. Wrong `version`, bad JSON or blocked storage all
return `null` and never throw. Custom packs live in
`localStorage['ff.packs.v1']` (package E).

**Host hook** (`useHostGame`):

- It wraps `gameReducer` with an undo history of up to 100 past states.
- Put the history logic in a pure `src/sync/history.ts` with unit tests. Use
  `useReducer` with no side effects in reducers, since StrictMode
  double-invokes them.
- When `next === present` (a no-op), nothing changes.
- Some actions aren't undoable and don't push history: `TOGGLE_SOUND`,
  `FM_TIMER` and `FM_TIME_UP`.
- Consecutive `FM_SET_ENTRY` actions for the same `(player, q)` that only
  change `text` coalesce into one history entry, so typing is one undo step.
- `undo()` restores the previous state but keeps the current `soundOn`. It
  also keeps the current Fast Money timer while the same player is up, so
  undoing a typo never restarts a paused clock or replays `timeUp`. It sets
  `fx = { id: present.fx.id + 1, cues: [] }`, so nothing replays and ids stay
  monotonic.
- `newGame(s)` replaces the state and clears history. `clearGame()` sets the
  state to null, clears storage and broadcasts null.
- `displays` counts boards whose last ping is under 5 s old (re-check on a 1 s
  interval). `board-bye` removes one.
- `relayOnline` is true while the relay confirms the code is ours.

**Board hook** (`useBoardGame(code)`): starts empty and applies channel `state`
messages. `link` is `live`, `no-host` or `connecting`. If the connection drops,
the last state stays on screen until the host is back.

## 7. Audio and effects

All sounds are synthesized with the Web Audio API (`src/audio/sfx.ts`). There
are no files and no licensing issues. One lazily created `AudioContext` feeds
a master gain and compressor.

| Cue | Sound | Approx. length |
|---|---|---|
| `ding` | Bright bell: sines around 1568 Hz plus an overtone, fast attack, ~1 s exponential decay | 0.45 s before the next cue |
| `strike` | Harsh "ehhhh" buzzer: two detuned square/saw waves around 110–130 Hz through a lowpass | 0.9 s |
| `buzzer` | A shorter version of strike | 0.5 s |
| `fanfare` | Triangle arpeggio C5–E5–G5–C6 with the last note held | 0.9 s |
| `roundStart` | Quick rising sweep, then a chord | 0.8 s |
| `win` | Longer fanfare (arpeggio and a major chord, ~2 s) | 2 s |
| `duplicate` | Two short mid beeps ("bip-bip") | 0.4 s |
| `timeUp` | A long buzzer | 1.2 s |
| `flip` | A soft click/tick | 0.1 s |

**Who plays sound.**

- The board window always plays sound when `state.soundOn` is true.
- The host plays only when `soundOn && displays === 0`, which covers
  single-screen and presentation mode without doubling the sound.
- Use `useFxPlayer(fx, enabled)` in both screens.
- Browsers need a user gesture before audio plays, so the board shows a
  "Click to start" overlay on first load that calls `unlockAudio()`. Typing the
  code on the display counts as that gesture, so the overlay is skipped. The host
  calls `unlockAudio()` on its first click or keydown.

**Visual effects.** These live in the `Board` component. When `fx.id`
changes (not on mount) and `fx.strikes > 0`, the board flashes that many big
X's for about 1.2 s. Tile flips are CSS transitions driven by `revealed[i]`
(and FM `textShown`/`pointsShown`), so the first render never animates.

## 8. Visual design

The look is TV game-show glam: deep stage blue, gold marquee frame,
condensed bold type, and chunky shadows. Fonts are loaded in `index.html`.

- **Anton** (`--ff-font-display`) is for the logo, scores, big numbers and
  banners.
- **Oswald** (`--ff-font-board`) is for answers and labels on the board.
- **system-ui** (`--ff-font-ui`) is for the host, setup and editor.

Use the tokens in `tokens.css`. Package-local CSS may define extra local
custom properties, but don't edit shared files. The control-room screens use
the `ui-*` classes from `ui.css` (buttons, cards, inputs, kbd, badges).

### 8.1 Board (1920×1080 stage)

- **Stage.** The design canvas is a fixed 1920×1080. It's scaled with
  `transform: scale(min(W/1920, H/1080))` to fit **its parent element**, so
  it works full-window and as the host's small preview. Use a
  `ResizeObserver` and center it, letterboxed in `--ff-navy-950`.
- **Backdrop.** A deep blue radial gradient plus slow rotating light rays from
  a conic gradient. Honor `prefers-reduced-motion`.
- **Title (`screen='title'`).** An oval logo with a gold beveled rim and a
  blue interior, with "FAMILY" over "FEUD" in Anton, white with a blue 3D
  shadow. Below it: "TEAM A vs TEAM B". When the state is null: the logo plus
  "Waiting for the host…".
- **Round.**
  - **Top row.** Team plates sit left and right (name in uppercase, score in
    big Anton type). The controlling team's plate glows gold and shows a
    "PLAYING" tag. During a steal, the other team's plate pulses red with a
    "STEAL!" tag. The bank sits in the center: a big number in a gold-framed
    box, with "ROUND 2 · DOUBLE" above it.
  - **Question bar.** It shows the prompt when `questionVisible` (at most 2
    lines, with the font shrinking for long prompts). Otherwise it shows a
    big "ROUND 2" and "DOUBLE POINTS".
  - **Board.** A gold marquee frame with light bulbs (a repeating radial
    gradient, with an optional chase). Inside are 8 slots: 2 columns × 4
    rows, filled **column-major** (1–4 on the left, 5–8 on the right). Slots
    beyond `answers.length` are dark and blank.
  - **Tile.** Unrevealed, it has a blue gradient face with the number in a
    white-rimmed oval. Revealed, it flips (rotateX, ~600 ms) to show the
    answer in uppercase, left-aligned, auto-shrunk to one line, with the
    points in a box on the right.
  - **Strike row.** Shown under the board during play and steal: 3 small
    boxes, with a red X for each strike.
  - **Strike overlay** (see §7). The X's are big and red with white rims, pop
    in with a spring, and fade.
  - **Round-over banner.** It slides up from the bottom: "THE REYES WIN 76
    POINTS!"
- **Game over.** The winner's name with "WIN!", both final scores, and CSS
  confetti made from about 80 deterministic pieces. On a tie: "IT'S A TIE!"
- **Fast Money.**
  - **Header and timer.** "FAST MONEY" in gold with the team name, and a big
    round timer showing `ceil(remaining/1000)`, which turns red at 5 s or
    less.
  - **Rows.** Two columns × 5 rows. Each row is an answer box plus a points
    box. Text appears when `textShown` and points when `pointsShown`. The
    left column is blank while `hideFirst`.
  - **Totals.** The bottom has a "TOTAL" box (`fmTotals().revealed`) and
    "GOAL 200".
  - **Result.** When `fmWon` is true, a big "WINNER!" banner and confetti.
    When `finished && !won`, a "SO CLOSE!" banner.
- **Idle cursor.** It hides after 2 s without movement (BoardScreen only).

### 8.2 Host

This is a dense, calm control room. It's laptop-first (≥1280 px) and must
still work at 1024 px.

- **Top bar.** Small logo, then "Round 2 of 4 · Double" (or "Round 5 · first
  to 300"), the TV code (grey and marked "offline" without the relay), then a
  board status badge ("Board connected" or "2 boards connected" in green, or
  "No board — sound plays here"). The buttons are Board window (B),
  Presentation (P), Undo (⌘/Ctrl+Z), Sound on/off (M), and a menu with New
  game, Question packs and New TV code.
- **"Next step" callout.** A phase-aware sentence plus the primary button.
  The copy is in §8.2.1.
- **Question card.** The prompt, a Show/Hide on board toggle (Q), and a Swap
  question button (enabled per `canSwapQuestion`).
- **Answer list.** Rows 1–8 with the number, answer, points, and a reveal
  button. Clicking a row also reveals it. Revealed rows look done (dimmed,
  with a check). In the `done` phase the button reads "Show" and scores
  nothing.
- **Strike button.** A big red X, with 3 strike pips and the bank
  (`bank`, `×mult`).
- **Team cards.**
  - Each card has an editable name (RENAME_TEAM, trimmed on blur) and the
    score.
  - Quick adjust buttons: −10, −5, +5, +10, plus a custom amount.
  - "Plays" (SET_CONTROL, faceoff and play) and "Give bank" (AWARD, any live
    phase, behind a confirm).
  - The controlling team's card is highlighted.
- **Board preview.** A small `<Board state={state} />`, about 380 px wide,
  16:9.
- **Shortcuts legend.** Collapsible.
- **Fast Money panel.** Replaces the main-round panels when
  `screen==='fastMoney'`.
  - **Header.** The team, `byPlayer` totals, total vs. goal, and
    `fmWon`/finished status.
  - **Player toggle.** "Player 1 / Player 2" (FM_SET_PLAYER).
  - **Timer.** Shows `timerRemaining` with Start/Pause/Reset; Space toggles it
    when focus isn't in an input. The host detects 0 on a ~100 ms interval
    and dispatches `FM_TIME_UP` once.
  - **Rows (one per question).**
    - The prompt, plus the survey answers as clickable chips. A chip sets
      `match` for the current player, and "No match" sets null.
    - A text input for the current player's answer.
    - A points number input (FM_SET_ENTRY points).
    - A reveal button cycling "Show answer" → "Show points" → "Shown ✓".
    - While player 2 plays, player 1's answer for that row appears as
      reference.
    - Typing auto-highlights a likely chip (case-insensitive containment
      either way), but the host still confirms it.
  - **Buttons.** Duplicate buzzer, Hide/show player 1 answers
    (FM_HIDE_FIRST), Finish Fast Money, and Back to results (FM_EXIT).
- **Presentation mode (P).** A full-window `<Board>` overlay. Shortcuts stay
  active, Esc or P exits, and a tiny corner hint shows "P to exit".
- **Open board window.**
  `window.open(routeUrl('board', { code }), 'ff-board', 'popup,width=1280,height=720')`.
- **Audio.** `useFxPlayer(state.fx, state.soundOn && displays === 0)`, and
  `unlockAudio()` on the first pointerdown or keydown.
- **No game.** If `state` is null on `#/host`, redirect to setup.
- **Scroll.** A new round or screen scrolls to the top, where the next step and
  the question are.
- **Screen lock.** `useWakeLock()` keeps the screen on for the host and for
  displays. Browsers only allow it over https.

**Phones (900 px and narrower).** One column: next step, question, answers, team
cards, then the preview.

- Strike, the strike count and the bank sit in a dock fixed to the bottom.
- In Fast Money the clock, player switch and Duplicate stay at the top instead.
- Touch devices (`pointer: coarse`) hide shortcut hints with `.ui-hide-touch`
  and get targets of at least 36 px. Copy must make sense without a keyboard.

**Installed app** (`public/manifest.webmanifest`, `public/sw.js`,
`src/pwa.ts`). It opens on `#/host`, so a phone that closed it mid-game returns
to the game. The service worker always loads pages from the network first, and
uses its saved copy only when the server can't be reached. It isn't registered
in dev.

**Keyboard shortcuts.** These are ignored while typing in an input, textarea
or select, except Esc.

| Key | Action |
|---|---|
| 1–8 | Reveal answer N |
| X | Strike |
| Q | Show/hide question |
| ← / → | Team 1 / Team 2 plays (SET_CONTROL) |
| N | Primary next step (start round, next round, finish game, Fast Money) |
| ⌘/Ctrl+Z, U | Undo |
| P | Presentation mode |
| B | Open board window |
| M | Sound on/off |
| Space | Fast Money timer start/pause |
| ? | Shortcuts help |

#### 8.2.1 Next-step copy and primary action

| State | Copy | Primary button |
|---|---|---|
| title | "Teams are ready. Start when the room is." | Start Round 1 (START_ROUND) |
| faceoff, question hidden | "Read the question aloud, then show it on the board." | Show question (TOGGLE_QUESTION) |
| faceoff | "Face-off! Reveal answers as players give them, or strike. Then pick who plays." | (team "Plays" buttons, ← / →) |
| play | "{Team} is playing. Reveal correct answers, strike wrong ones. {3−strikes} strikes left." | — |
| steal | "{Other} can steal with one guess! Reveal it to give them the bank, or strike to give it to {Team}." | — |
| done | "{Winner} won {awarded} points." Plus "Reveal leftovers for the audience if you like." | Next round (START_ROUND), or Finish game (END_GAME) when `isGameDecided` or the pool is empty |
| gameOver | "{Leader} wins!" or "It's a tie!" | Play Fast Money (FM_START with the leader, or a team choice on a tie) when `config.fastMoney` and questions are reserved. Secondary buttons: Extra round (EXTRA_ROUND) and New game |
| fastMoney | Guidance by step: enter answers, reveal, switch player, finish | — |

### 8.3 Setup and editor

**Setup (`#/`).**

- A hero logo.
- A **resume card** when a saved game exists: team names, scores, round, and
  Resume / Discard.
- **Team names**: two inputs.
- **Game length**: radio cards from `LENGTH_PRESETS`.
- **Question pack**: cards showing name, description, playable question count
  and a "Custom" badge.
- **Fast Money**: a toggle, with target and seconds under "advanced".
- **Validation**: playable questions ≥ `requiredQuestions(config)`, otherwise
  show an inline error and disable Start.
- **Start**: `createGame(config, pack)`, then `newGame(state)`, then
  `navigate('host')`.
- **Links**: "Edit question packs" and a collapsible "How to host" (the
  two-screen setup, presentation mode and shortcuts).

**Editor (`#/editor`).**

- **Layout.** A pack list on the left (built-in packs with a lock, and custom
  ones) and the editor on the right.
- **Built-in packs** are read-only, with a "Duplicate to edit" button.
- **Custom packs** have:
  - Editable name and description, and Delete pack (behind a confirm).
  - Questions as cards: the prompt, plus answer rows with text, points and
    remove.
  - "Add answer" (up to `MAX_ANSWERS`), "Sort by points", and delete
    question.
  - An "Add question" button.
- **Live validation per question.** At least 3 answers, non-empty text,
  integer points from 1 to 100, and a points total of 100 or less (shown as a
  warning).
- **Saving.** Changes autosave to `ff.packs.v1`, debounced at about 300 ms.
- **Import and export.**
  - **Import JSON** (file input) validates the file and creates a new custom
    pack with fresh ids. Errors show inline.
  - **Export JSON** downloads `<pack-name>.json`.
- **Format**: `{ "name", "description", "questions": [{ "prompt", "answers":
  [{ "text", "points" }] }] }`. Ids are optional on import.

---

## 9. Work packages and file ownership

Agents work **in parallel in the same checkout**. You may only create or edit
files you own. If you need a shared contract changed, don't edit it: work
around it locally and list the request in your final report.

| Pkg | Owner | Files (create or replace) |
|---|---|---|
| **A** | Engine | `src/game/reducer.ts`, `src/game/createGame.ts`, `src/game/reducer.test.ts`, `src/game/createGame.test.ts`, `src/game/selectors.test.ts` |
| **B** | Content | `src/data/packs/classic.ts`, `office.ts`, `pinoy.ts`, `index.ts`, `src/data/packs/packs.test.ts` |
| **C** | Board | `src/components/board/**` (Board.tsx + any sub-components + `board.css`), `src/screens/BoardScreen.tsx`, `src/screens/board-screen.css` |
| **D** | Host | `src/screens/HostScreen.tsx`, `src/components/host/**` (+ `host.css`) |
| **E** | Setup and editor | `src/screens/SetupScreen.tsx`, `src/screens/EditorScreen.tsx`, `src/components/setup/**`, `src/components/editor/**`, `src/data/packStorage.ts`, `src/data/packStorage.test.ts` |
| **F** | Infra | `src/sync/**`, `src/audio/**`, `src/data/gameStorage.ts`, `src/sync/history.test.ts`, `src/data/gameStorage.test.ts` |
| — | Lead | Everything else: `types.ts`, `config.ts`, `selectors.ts`, `demo.ts`, `define.ts`, `App.tsx`, `main.tsx`, `hooks/`, `styles/`, configs, README, PLAN |

Dependencies are contracts only. Each package codes against the signatures
in the stubs and `types.ts`, so nobody waits on anyone. Until A and F land,
the UI packages render from `demoState()`.

### Rules for every package

1. Use TypeScript strict and function components with hooks, with no new
   npm dependencies. Don't run `npm install`.
2. Put CSS in plain `.css` files imported by your components. Prefix classes
   by package (`board-`, `host-`, `setup-`, `editor-`), use tokens, and don't
   use inline style colors. Inline styles are fine for computed values such
   as transforms, font-size fitting and CSS variables.
3. Keep comments sparse and use them to explain *why*. Match the style of the
   existing files.
4. Run `npx tsc --noEmit` before you finish. Your files must be clean. Errors
   in another package's in-progress files aren't yours, but mention them if
   they block you.
5. Tests use Vitest in a node environment: `npx vitest run <files>`.
6. A dev server is already running at `http://localhost:5173` with HMR.
   Don't start another on 5173.
7. For visual checks, run
   `node <SCRATCHPAD>/tools/shot.mjs "<url>" <out.png> [--demo <kind>] [--w 1600 --h 900]`,
   then view the PNG with your Read tool. `--demo` seeds `localStorage` with
   `demoState(kind)` before loading, which is useful for `#/host`. The board
   can also use `#/board?demo=<kind>`. Kinds are listed in
   `src/game/demo.ts`. Browser console errors are printed.
8. Your final report should list the files you created, any deviations from
   the plan, any contract change requests, and known gaps.

## 10. Verification and definition of done

- `npm run typecheck`, `npm test` and `npm run build` all pass.
- Engine tests cover every action in §5, including the no-op identity cases.
- Packs pass the data test: 3–8 answers, points from 1 to 100, sorted
  descending, a total of 100 or less, unique ids and prompts, and answer
  text of 24 characters or less.
- End-to-end smoke (the lead runs it with Playwright and the system Chrome):
  1. Set up a game and open the host and board pages in one browser context.
  2. Play a round through face-off, play, 3 strikes and a steal.
  3. Check that the board mirrors the host, and that undo and refresh both
     work.
  4. Play Fast Money to a win.
  5. Screenshot every board screen at 1920×1080 and 1280×720, and the host at
     1440×900 and 1024×768.
- No console errors in any flow.

## 11. Future work

- A phone remote: a second host role on the relay that sends actions instead of
  receiving state.
- Buzzer mode: team keys on a keyboard, with a lockout.
- Survey-your-friends mode, to collect answers through a form and build packs
  from them.
- Themes and custom logos.
