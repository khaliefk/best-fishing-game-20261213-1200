# Lantern Tide

[![make.fun · best-fishing-game-20261213-1200](https://make.fun/badge/best-fishing-game-20261213-1200.svg)](https://make.fun/bounty/best-fishing-game-20261213-1200?utm_source=github&utm_medium=readme&utm_campaign=best-fishing-game-20261213-1200)
[![rank](https://make.fun/badge/best-fishing-game-20261213-1200/khaliefk/best-fishing-game-20261213-1200/rank.svg)](https://make.fun/bounty/best-fishing-game-20261213-1200/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-fishing-game-20261213-1200)
[![reward](https://make.fun/badge/best-fishing-game-20261213-1200/khaliefk/best-fishing-game-20261213-1200/reward.svg)](https://make.fun/bounty/best-fishing-game-20261213-1200?utm_source=github&utm_medium=readme&utm_campaign=best-fishing-game-20261213-1200)

You fish three evenings from a lantern boat and owe 600 coins for the light.
The catch is the tide clock. Fish prices ride the tide phase, from slack water
at base price to high tide at nearly double, so every fish in the creel asks
the same question: sell now, or hold out for the peak and risk the light going?

A brighter lantern pulls rare fish in from the deep. It also pulls in glass
eels, which take your bait and leave. Both facts matter by the second evening.

## How to play

- Hold SPACE or the mouse to charge a cast, release to throw. A short cast
  fishes shallow water, a long one sinks the bait to the deep zone.
- Fish nose the bait first. When the big ! pops, press SPACE to hook.
- Hold to reel the fish in. Watch the tension bar: reeling through a surge
  snaps the line, and leaving it slack too long lets the fish shake free.
- Press B any time to open the creel log and shop. Sell the catch, then spend
  coins on a stronger rod, glow bait, a brighter lantern, or a bigger creel.
- Each evening ends when the sun touches the water. After the third evening
  the coins are counted and graded, S down to D.

Nine species cruise three depth zones, from sardines in the shallows to the
tide serpent down deep. Sound is synthesized in the browser; M mutes, P
pauses, R restarts, X reels the bait back in.

## Run it locally

```
node serve.ts
```

Then open http://localhost:8080. No build step and no network: the game is
plain canvas and ES modules in `game/`, and every picture is drawn in code.

Screenshot states are built in for capture: `?shot=cover`, `?shot=play`,
`?shot=fight`, and `?shot=shop`, each with `&seed=1` for a fixed frame.
`shots.json` lists the four frames in `screenshots/`.

## Hand in

```
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
```

That copies `game/` and `screenshots/` into `out/` and writes `dossier.json`
there with the vendored make.fun library in `vendor/`.
