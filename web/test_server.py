import json
import unittest
from unittest.mock import patch
from pathlib import Path
import tempfile
import subprocess
import threading
import urllib.request
import urllib.error
import server

GAME = '[White "Ada"]\n[Black "Max"]\n[Result "1-0"]\n\n1. e4 e5 2. Bc4 Nc6 3. Qh5 Nf6 4. Qxf7# 1-0'
AI = {
    "overview":"White wins.", "critical":[{"ply":7,"title":"Mate","explanation":"Qxf7#",
    "alternative":"","lesson":"Check forcing moves."}], "training":["Practice mate patterns."]
}


class ReviewTests(unittest.TestCase):
    def test_completed_pgn(self):
        _, plies = server.clean_pgn(GAME)
        self.assertEqual(plies, 7)
        for pgn in ("1. e4 *", GAME + "\n\n" + GAME, ""):
            with self.assertRaises(server.ReviewError):
                server.clean_pgn(pgn)

    def test_validate(self):
        game = {"moves":[{"ply":7}]}
        self.assertEqual(server.validate_commentary(AI, game), AI)
        with self.assertRaises(server.ReviewError):
            server.validate_commentary({**AI, "critical":[{**AI["critical"][0], "ply":500}]}, game)

    def test_native_pipeline(self):
        # The real skill/Stockfish run locally; only Codex login and model output are mocked.
        actual = subprocess.run
        def fake(cmd, **kwargs):
            if cmd[0] == "codex":
                if cmd[1:3] == ["login", "status"]:
                    return subprocess.CompletedProcess(cmd, 0, "Logged in using ChatGPT", "")
                self.assertIn("--sandbox", cmd)
                self.assertIn("read-only", cmd)
                self.assertIn("Stockfish", kwargs["input"])
                self.assertIn("Qxf7#", kwargs["input"])
                Path(cmd[cmd.index("--output-last-message")+1]).write_text(json.dumps(AI))
                return subprocess.CompletedProcess(cmd, 0, "", "")
            return actual(cmd, **kwargs)
        with patch("server.shutil.which", return_value="/usr/bin/codex"), patch("server.subprocess.run", side_effect=fake):
            review = server.run_review(GAME, 10)
        self.assertIn("Stockfish", review["game"]["engine"]["name"])
        self.assertEqual(review["game"]["moves"][-1]["move"], "Qxf7#")
        self.assertEqual(review["commentary"], AI)

    def test_reject_cross_origin(self):
        httpd = server.ThreadingHTTPServer(("127.0.0.1", 0), server.Handler)
        t = threading.Thread(target=httpd.serve_forever, daemon=True)
        t.start()
        try:
            url = f"http://127.0.0.1:{httpd.server_port}/api/commentary"
            req = urllib.request.Request(url, data=b'{}', headers={"Origin":"https://example.com","Content-Type":"application/json"})
            with self.assertRaises(urllib.error.HTTPError) as e:
                urllib.request.urlopen(req)
            self.assertEqual(e.exception.code, 403)
        finally:
            httpd.shutdown()
            httpd.server_close()


if __name__ == "__main__":
    unittest.main()
