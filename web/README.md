# Stockfish Coach for GitHub Pages

Run from web/ with Node 22+, npm and Python 3.

    sh build.sh
    python -m http.server 8112 -d dist

Open http://localhost:8112 and try the example. For a smoke test with the server running, install Python Playwright and its Chromium browser, then run `python smoke.py`. Set CHROMIUM to override the executable.

## Publishing later

From web/ run `sh build.sh` and copy the contents of dist/ into a clean ../docs/ directory on the publishing branch. Commit docs/ including .nojekyll, push, then select that branch and /docs in Settings → Pages → Deploy from a branch. Free personal accounts require a public repository. Review all history before making a repository public. Only the generated site needs to be hosted.

## Data and compatibility

Open one finished standard PGN or import a games JSON report produced by scripts/analyze.py. Export downloads the selected game in the same games envelope. The browser ports the Python scoring logic to JavaScript using chess.js and Stockfish.js Lite single-threaded WebAssembly. Engine versions, depth and search history can change scores. Mate transitions are ranked separately from numeric averages. The board shows the position before each move. The commentary panel uses local, rule-based explanations based on engine scores, legal move features, best variations, and critical positions. It is not generative AI and does not infer a player's intentions or rating. No Python server, Lichess requests or external AI service.

Guest history lives in memory. Creating a profile saves current reviews and downloads a secret .key file. Keep it safe and separate from shared devices. Logging in uses the file locally. History is encrypted with AES-GCM in localStorage. Keys do not sync data or restore cleared storage. Export reviews before changing devices, origins or clearing data. Exports are plaintext. Use one tab per profile to avoid overwriting changes. Browser storage is limited. Other scripts hosted on the same origin share storage, so use a trusted origin and browser. This is local unlocking, not identity verification or site access control.

Stockfish.js 17.1.0 is GPLv3. Keep the included license and corresponding source link when distributing. chess.js includes its BSD license.


## Private Codex companion

The GitHub Pages site remains static. It provides browser-local engine commentary without an account. For AI commentary using your own ChatGPT/Codex plan, run the private companion on your computer (Linux/WSL recommended). **Do not expose it on a public server or forward its port.** It uses your signed-in Codex CLI; it is not a shared API.

From the repository root on the web-coach branch:

```sh
python3 -m venv .venv
. .venv/bin/activate
pip install python-chess==1.999
bash scripts/setup_engine.sh
npm install -g @openai/codex
codex login
codex login status
cd web
sh build.sh
python server.py
```

Open http://127.0.0.1:8112 (the private version of the same website). Analyze a completed game, select your coaching perspective (White, Black, or both), then select **Generate with Codex**. The companion reconstructs the complete standard PGN, runs the repository's original `scripts/analyze.py` at depth 15, and gives the native engine report and original `SKILL.md` to Codex for an evidence-based coaching report. The resulting review includes the native Stockfish scores, clickable critical positions, and training advice. The report is saved/exported with the selected review, under the existing browser profile behavior. The user must have a supported Codex CLI and ChatGPT plan with Codex available. Account allowance applies. If you have Stockfish installed separately, set STOCKFISH_BIN to the executable. Optionally use `python server.py --depth 18` for deeper analysis.

This mode is opt-in. The PGN stays on the loopback companion for native engine analysis, but the game metadata, positions, moves and resulting evaluations, together with the skill instructions, are sent to OpenAI via Codex to generate the commentary. Codex is run in read-only mode with ephemeral sessions, and the companion removes temporary files after each request. The companion does not save credentials or publish your review. ChatGPT's data controls and Codex allowance apply. A signed-in ChatGPT account is required; API-key authentication is intentionally not accepted. The local browser storage origin differs from the public GitHub Pages site; use JSON export/import to transfer reviews. A single completed game up to 300 half-moves is supported per request.

Run the companion's automated validation tests with `python -m unittest test_server.py` from web/.
