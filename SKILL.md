---
name: stockfish
description: Analyze completed chess games, PGN, FEN positions, Lichess game links and public player histories with the real Stockfish UCI engine. Use for engine-backed best moves, blunders, missed tactics, centipawn loss, evaluation graphs, opening comparisons, endgame review, and personalized chess coaching.
---

# Stockfish chess coach

Use the engine for concrete evaluations and legal variations; use your reasoning to explain plans, positional concepts and practical improvements. Analyze completed games or study positions only; do not assist with moves in a live competitive game.

## Workflow

1. Obtain the actual moves (PGN, FEN, or completed public Lichess export). For a Lichess user, fetch NDJSON with `curl -fL -H 'Accept: application/x-ndjson' 'https://lichess.org/api/games/user/USERNAME?max=100&moves=true&opening=true&clocks=true'`. Validate that each record has an ID, players and moves; exclude unfinished games and unsupported variants. Respect rate limits; do not issue overlapping requests. For an individual game use `https://lichess.org/game/export/GAMEID` with `Accept: application/x-chess-pgn`. If unavailable use supplied PGN or ask for an export.
2. Resolve a real Stockfish executable from `STOCKFISH_BIN`, PATH, or /usr/games/stockfish. Install python-chess into a temporary environment when unavailable (`python -m pip install --target /tmp/sf-python python-chess==1.999`, then prefix commands with `PYTHONPATH=/tmp/sf-python`). If Stockfish is absent and network access permits, run `scripts/setup_engine.sh` (downloads official Linux release into a user cache and prints the executable path). On other OSes use the installed official engine. If installation fails, report it and distinguish manual analysis from actual engine output; never fabricate evaluation scores.
3. Run `scripts/analyze.py` with an appropriate search budget. For one game use depth 15–18 if latency permits; for large histories use 0.03–0.1 seconds per position initially and deepen critical positions. Use the same search settings for comparisons; report version, settings, sample size, excluded games and limitations. Avoid analyzing all thousands of games at deep settings in one turn; chunk into manageable batches, report progress and avoid claiming unprocessed coverage. Use the user's name from PGN/Lichess to calculate their losses.
4. Interpret results: evaluation is from White's perspective, positive means White advantage. Centipawn loss is a nonnegative difference in the mover's perspective; mate scores are separate and use a proxy only for ranking. Do not equate centipawn loss with Elo or Lichess accuracy. On a short time search, confirm surprising errors with deeper analysis and legal lines. Highlight three to five key positions, best alternatives, causes and concrete training recommendations.

## Commands

Resolve the directory of this SKILL.md and use absolute paths to the bundled scripts.

- `python scripts/analyze.py --fen 'FEN' --depth 18 --multipv 3`
- `python scripts/analyze.py --pgn game.pgn --player popudo --depth 15`
- `python scripts/analyze.py --ndjson games.ndjson --player popudo --seconds 0.05 --max-games 25 --offset 0 --output result.json`
- Use `--max-games 0` for every eligible input game only when enough time is available; increase `--offset` to continue batches. For reports calculate aggregates from processed games only, distinguish rapid/blitz/bullet, White/Black and opening labels. Compare score with expected score given opponent ratings; avoid overinterpreting small samples.

For chessboard images reconstruct the position with python-chess rather than guessing piece placements. Use PGN/FEN and legal SAN variations. For coaching, prioritize repeatable patterns and targeted exercises over engine dump.
