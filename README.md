# TIDELINE GP

A top-down circuit racer on a dusk tidal flat. The whole track fits one screen: a long
bottom straight, a fast east sweeper, a tight north-east hairpin, a left-side chicane
and a wide bottom-left sweeper. Three laps against three rivals with different cars
and driving styles. Brake early for the hairpin, drift the chicane with the handbrake,
and stay off the wet sand — it is slow.

## How to play

1. Pick your car on the title screen: **DART** (light, drifty), **BULWARK** (heavy,
   fastest straight-line), or **MINNOW** (balanced, grippy). Click a card, press
   1/2/3, or use ← → then Enter.
2. Watch the countdown lights — cars are locked until GO.
3. Race 3 laps. The HUD shows lap, position, speed, lap times and the live order.
4. After the finish, Enter or click races again.

## Controls

- ↑ / W — accelerate
- ↓ / S — brake / reverse
- ← → / A D — steer
- Space — handbrake (drift)
- P / Esc — pause
- R — restart the race
- Enter / click — confirm

## Run locally

```sh
node serve.ts
# open http://localhost:8080
```

Deterministic screenshots: `?shot=start&seed=1`, `?shot=play&seed=1`,
`?shot=end&seed=1` stage real race scenes and set `window.__shotReady`.

## License

MIT. See LICENSE.
