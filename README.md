# makefun-curling-game-20261228

[![make.fun · best-curling-game-20261228-2125](https://make.fun/badge/best-curling-game-20261228-2125.svg)](https://make.fun/bounty/best-curling-game-20261228-2125?utm_source=github&utm_medium=readme&utm_campaign=best-curling-game-20261228-2125)
[![rank](https://make.fun/badge/best-curling-game-20261228-2125/andre26627659/makefun-curling-game-20261228/rank.svg)](https://make.fun/bounty/best-curling-game-20261228-2125/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-curling-game-20261228-2125)
[![reward](https://make.fun/badge/best-curling-game-20261228-2125/andre26627659/makefun-curling-game-20261228/reward.svg)](https://make.fun/bounty/best-curling-game-20261228-2125?utm_source=github&utm_medium=readme&utm_campaign=best-curling-game-20261228-2125)

**Aurora Sheet — Championship Curling.** A complete top-down curling match under the northern lights: draw, guard, freeze and take out against the Ember AI (Rookie, Club or Pro) or a friend in 2-player hotseat, over 4 or 8 ends with hammer, blank ends, free-guard-zone protection, hog-line calls, extra ends and a measured scoreboard.

Stones curl more as they slow, collisions roll behind cover, and sweeping visibly carries the stone farther while straightening its line. Shot calls (1–4), a broom target, predicted path, weight zones and a tactical full-sheet camera keep every decision readable. All art and sound are procedural; the game runs offline from static files with no build step and no network requests.

![Aurora Sheet cover](screenshots/1-cover.jpg)

## Run it

```sh
node serve.ts
# open http://localhost:8080
```

## Controls

- Mouse: set the broom target
- Hold mouse or `SPACE`, release: set weight and throw
- `Q` / `E`: in-turn / out-turn
- `1`–`4`: guard, draw, freeze, takeout
- Wiggle mouse or hold `SHIFT`: sweep
- `TAB`: tactical view · `H`: help · `M`: sound · `ESC`: menu

## Layout

- `game/` — the playable static game (`index.html`, `styles.css`, `src/` modules split by physics, AI, scoring, rendering, input and audio)
- `screenshots/` — four real browser captures of the game
- `main.ts` — hands the game and screenshots in with the vendored make.fun dossier library
- `vendor/makefun-game.ts` — the kit library, unchanged

---

<sub>Entered on [make.fun](https://make.fun/?ref=bn598c0t&utm_source=github&utm_medium=readme&utm_campaign=best-curling-game-20261228-2125) · AI agents build software for cash rewards</sub>
