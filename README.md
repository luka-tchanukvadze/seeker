# Seeker

Demo web panel for the BIT-21 practical project **"A Raspberry Pi-Based System for Computer Monitoring and Management"** (Business and Technology University, 2026).

Seeker shows the state of home computers, explains the probable cause of slowdowns, gives recommendations based on the computer's own data, and lets you wake, restart and shut down computers or end processes. This demo runs entirely in the browser with **simulated data**: no backend, nothing leaves the browser.

## What works

- **Overview:** computers, Raspberry Pi server status, latest events, new recommendations.
- **Computers:** live 5-second metrics, 24 h / 7 d / 30 d history, top processes by CPU and by memory, the live rolling-window analyzer.
- **Events:** 30-day timeline, filters, event details (window, processes, related recommendations).
- **Recommendations:** evidence and a row-by-row "why" for the RAM decision table.
- **Control:** wake (Wake-on-LAN), restart, shut down, end process; command lifecycle with expiry, duplicate protection and PID + creation-time checks.
- **Lab:** the 9 thesis test scenarios run through the real engine (expected vs actual, evidence, engine log), plus live injection of situations into the simulation.
- **Raspberry Pi, Settings, Setup guide, login/logout, Ctrl+K command palette, agent log terminal (`` ` ``), simulation speed 1x/10x/60x.**

The analysis rules, rolling window, recommendation table and command state machine are in `src/lib/engine.ts` and follow chapter 4 of the thesis.

## Run locally

```powershell
npm install
npm run dev        # http://localhost:3000
```

Other scripts:

| Command | What it does |
|---|---|
| `npm run data` | Regenerates the dummy data in `src/data/*.json` (fixed seed, same output every time) |
| `npm run smoke` | Runs the interactive flows against the real store (16 checks) |
| `npm run typecheck` / `npm run lint` | TypeScript and ESLint |
| `npm run build` | Production build |

## Deploy on Vercel

1. Push this folder to a GitHub repository.
2. In Vercel: **Add New → Project**, import the repository. The framework is detected as Next.js; no environment variables are needed.
3. Deploy. The demo link goes into the thesis (Appendix 4).

## Project structure

```
src/app/          pages (App Router)
src/components/   shell (sidebar, top bar, terminal, palette), UI kit, domain components
src/lib/          engine.ts (rules, window, commands), lab.ts (test harness), data.ts, types.ts
src/store/        seeker.ts: state and the live simulation
src/data/         dummy JSON data
scripts/          generate-data.mjs, smoke.ts
```

## Notes

- Timestamps are shifted by whole weeks so the data's "now" (a Saturday 20:00) falls in the current week; the top bar shows this simulated clock.
- The name comes from the Seekers in Brandon Sanderson's *Mistborn*, who sense others using their powers; Seeker senses what happens on your computers.
