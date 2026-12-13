# GOLDEN GOLIATH — Hook the Sunfish King!
[![make.fun · best-fishing-game-20261213-1200](https://make.fun/badge/best-fishing-game-20261213-1200.svg)](https://make.fun/bounty/best-fishing-game-20261213-1200?utm_source=github&utm_medium=readme&utm_campaign=best-fishing-game-20261213-1200)
[![rank](https://make.fun/badge/best-fishing-game-20261213-1200/khaliefk/best-fishing-game-20261213-1200/rank.svg)](https://make.fun/bounty/best-fishing-game-20261213-1200/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-fishing-game-20261213-1200)
[![reward](https://make.fun/badge/best-fishing-game-20261213-1200/khaliefk/best-fishing-game-20261213-1200/reward.svg)](https://make.fun/bounty/best-fishing-game-20261213-1200?utm_source=github&utm_medium=readme&utm_campaign=best-fishing-game-20261213-1200)

A bright, complete fishing game for the browser. Three lakes stair-step down
green cliffs, each spilling into the next — the Sunny Shallows, the Three
Falls, and the Deep Gold, where a crowned giant of a sunfish, the Golden
Goliath, waits for whoever dares cast a gold lure into the dark.

Every day you owe the dock a target. Pick a lake tier and a bait, time your
cast, read the bobber (nibbles lie; the big dip is real), hook on the dip,
then fight the fish: hold to reel, ease off when it runs and jumps, and
never let the line tension hit the red or it snaps. Sell the catch, upgrade
your rod, line, boat and net at the dock market, and beat the day target
before dark. Tomorrow the target grows.

## How to play

- **1 / 2 / 3** — choose a lake tier (press again to cycle bait), or click
- **SPACE** — start the cast, SPACE again at peak power
- **SPACE on the big dip** — hook the fish (too soon or too late loses it)
- **Hold SPACE / mouse** — reel in; release to let tension fall
- **Dawn (06:00–09:00) and dusk (16:00–19:00)** are golden hours: rare and
  golden species bite far more readily (watch for the DAWN/DUSK BONUS badge);
  midday favours common fish
- **S** — dock market (rod, line, boat, net upgrades)
- **H** help · **P** pause · **R** restart

Nine species, each with its own colours, pattern, weight, price and bite
style: Sunny Perch, Bluegill Bandit, Coral Koi, Rainbow Trout, Emerald
Pike, Crimson Salmon, Violet Catfish, Silver Sturgeon — and the Golden
Goliath himself, worth a fortune to whoever lands him.

## Run it

Static files, no build step, no network, no external assets. Everything is
canvas drawing and synthesized WebAudio.

```sh
node serve.ts          # then open http://localhost:8080/
```

Screenshot poses (deterministic): `?shot=cover|cast|catch|shop`.

## Files

- `game/index.html` — page shell and canvas
- `game/src/main.js` — game loop, input, cast/bite/fight rules, shot poses
- `game/src/render.js` — terraced lake, fish, angler, HUD and every screen
- `game/src/species.js` — fish, spots, baits and shop gear data
- `game/src/state.js` — game state, day clock, catch log, shop bookkeeping
- `game/src/audio.js` — synthesized sound effects (WebAudio)
- `main.ts` — hand-in program: copies `game/` + `screenshots/` to the
  output directory and writes `dossier.json`
- `serve.ts` — tiny local static server
- `screenshots/` — four renders of the game itself
- `vendor/makefun-game.ts` — the kit's dossier library, unchanged

MIT licensed; see `LICENSE`.
