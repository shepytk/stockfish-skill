#!/usr/bin/env python3
"""Stockfish analysis for completed chess games or study positions."""
import argparse, json, os, shutil, sys
import platform
from pathlib import Path
import chess
import chess.engine
import chess.pgn


def engine_path(explicit):
    arch = {"x86_64":"x86-64","aarch64":"arm64","arm64":"arm64"}.get(platform.machine())
    cached = Path(os.getenv("XDG_CACHE_HOME", str(Path.home()/".cache")))/"stockfish-coach"/f"sf_19-{arch}"/"stockfish"
    path = explicit or os.getenv("STOCKFISH_BIN") or shutil.which("stockfish") or (str(cached) if cached.is_file() else "/usr/games/stockfish")
    if not os.path.isfile(path) and not shutil.which(path):
        raise SystemExit("Stockfish missing. Run scripts/setup_engine.sh or provide --engine.")
    return path


def score_dict(score):
    white = score.white()
    return {"white_cp": white.score(), "white_mate": white.mate(), "white_mate_sign": (1 if white.score(mate_score=10000)>0 else -1) if white.is_mate() else None}


def pv_san(board, pv):
    return board.variation_san(pv[:10]) if pv else ""


def games(args):
    if args.pgn:
        with open(args.pgn, encoding="utf-8-sig") as src:
            while game := chess.pgn.read_game(src):
                if game.errors or game.headers.get("Result") == "*" or game.board().chess960:
                    continue
                try:
                    board = game.board()
                    if type(board) is not chess.Board:
                        continue
                    moves = list(game.mainline_moves())
                    yield dict(game.headers), board, moves
                except ValueError:
                    continue
    else:
        with open(args.ndjson, encoding="utf-8") as src:
            for line in src:
                try:
                    g = json.loads(line)
                    if g.get("variant") != "standard" or g.get("status") in {"created","started","aborted","noStart"}:
                        continue
                    b = chess.Board()
                    moves = []
                    for san in g.get("moves","").split():
                        moves.append(b.push_san(san))
                    if not moves:
                        continue
                    headers = {"GameId":g["id"], "White":g["players"]["white"].get("user",{}).get("name",""), "Black":g["players"]["black"].get("user",{}).get("name",""), "WhiteElo":g["players"]["white"].get("rating"), "BlackElo":g["players"]["black"].get("rating"), "Opening":g.get("opening",{}).get("name"), "Speed":g.get("speed"), "Result":{"white":"1-0","black":"0-1"}.get(g.get("winner"),"1/2-1/2")}
                    yield headers, chess.Board(), moves
                except (KeyError, ValueError, TypeError) as e:
                    print(f"Skipped invalid game: {e}",file=sys.stderr)


def analyze_game(engine, limit, headers, board, moves, player):
    color = None
    if player:
        match = [c for c,n in [(chess.WHITE,"White"),(chess.BLACK,"Black")] if headers.get(n,"").casefold() == player.casefold()]
        if not match:
            return None
        color = match[0]
    rows = []
    prev = None
    for i,move in enumerate(moves):
        if prev is None:
            prev = engine.analyse(board, limit)
        before = prev
        san = board.san(move)
        mover = board.turn
        fen = board.fen()
        best = pv_san(board,before.get("pv",[]))
        board.push(move)
        if board.is_game_over():
            outcome = board.outcome()
            score = chess.engine.Mate(0) if outcome.winner is not None else chess.engine.Cp(0)
            if outcome.winner is not None and outcome.winner == board.turn:
                score = chess.engine.MateGiven
            after = {"score":chess.engine.PovScore(score,board.turn), "pv":[]}
        else:
            after = engine.analyse(board,limit)
        if color is None or mover == color:
            s1,s2 = before["score"].pov(mover),after["score"].pov(mover)
            loss=max(0,s1.score(mate_score=10000)-s2.score(mate_score=10000))
            rows.append({"ply":i+1,"side":"white" if mover else "black","move":san,"fen_before":fen,"before":score_dict(before["score"]),"after":score_dict(after["score"]),"best_line":best,"centipawn_loss":loss if not(s1.is_mate() or s2.is_mate()) else None,"ranking_loss":loss,"mate_transition":s1.is_mate() or s2.is_mate()})
        prev=after
    losses=[r["centipawn_loss"] for r in rows if r["centipawn_loss"] is not None]
    return {"headers":headers,"analyzed_plies":len(rows),"mean_centipawn_loss":sum(losses)/len(losses) if losses else None,"numeric_loss_plies":len(losses),"moves":rows}


def main():
    p=argparse.ArgumentParser(description=__doc__)
    source=p.add_mutually_exclusive_group(required=True)
    source.add_argument("--fen")
    source.add_argument("--pgn")
    source.add_argument("--ndjson")
    p.add_argument("--player")
    p.add_argument("--engine")
    p.add_argument("--depth",type=int,default=15)
    p.add_argument("--seconds",type=float)
    p.add_argument("--multipv",type=int,default=3)
    p.add_argument("--max-games",type=int,default=10)
    p.add_argument("--offset",type=int,default=0)
    p.add_argument("--output")
    a=p.parse_args()
    if a.depth<1 or a.multipv<1 or a.max_games<0 or a.offset<0 or (a.seconds is not None and a.seconds<=0):
        p.error("Search limits and offsets must be valid positive values (max-games/offset may be zero).")
    limit=chess.engine.Limit(time=a.seconds) if a.seconds else chess.engine.Limit(depth=a.depth)
    with chess.engine.SimpleEngine.popen_uci(engine_path(a.engine),timeout=60) as e:
        if "stockfish" not in e.id.get("name","").lower():
            raise SystemExit("The executable did not identify itself as Stockfish.")
        e.configure({"Threads":1,"Hash":64})
        results={"engine":e.id,"limit": {"seconds":a.seconds} if a.seconds else {"depth":a.depth}}
        if a.fen:
            b=chess.Board(a.fen)
            if not b.is_valid():
                raise SystemExit("Invalid FEN position")
            if b.is_game_over():
                results["outcome"]=str(b.outcome())
            else:
                results["lines"]=[{"rank":i+1,**score_dict(x["score"]),"line":pv_san(b,x.get("pv",[])),"depth":x.get("depth")} for i,x in enumerate(e.analyse(b,limit,multipv=a.multipv))]
        else:
            results["games"]=[]
            seen=0
            for headers,board,moves in games(a):
                if a.player and a.player.casefold() not in [str(headers.get("White","")).casefold(),str(headers.get("Black","")).casefold()]:
                    continue
                seen+=1
                if seen<=a.offset:
                    continue
                result=analyze_game(e,limit,headers,board,moves,a.player)
                if result is not None:
                    results["games"].append(result)
                    print(f"Analyzed eligible game {seen}",file=sys.stderr)
                if a.max_games and len(results["games"])>=a.max_games:
                    break
            results["processed_games"]=len(results["games"])
            results["offset"]=a.offset
    output=json.dumps(results,indent=2,ensure_ascii=False)
    if a.output: Path(a.output).write_text(output,encoding="utf-8")
    else: print(output)

if __name__=="__main__":
    main()
