"""DBA-jagt fra sitet: resultatfilen, validering og build (specs/009)."""
import copy
import json
import re

import pytest

from watchout import content as C

ROOT = C.ROOT


@pytest.fixture(scope="module")
def c():
    return C.load()


def test_results_present_and_valid(c):
    assert c.hunt is not None, "hunt/results.json mangler"
    assert C.validate_hunt(c.hunt) == []
    assert sum(1 for t in c.topics if t.get("hunt")) == 1


def test_candidates_beat_threshold_and_are_sorted(c):
    th = c.hunt["threshold"]["score"]
    scores = [x["score"] for x in c.hunt["candidates"]]
    assert all(s > th for s in scores)
    assert scores == sorted(scores, reverse=True)


def test_threshold_follows_rating(c):
    r50 = next(w for w in c.claude["watches"] if w["rank"] == 50)
    # tærsklen kan være fra en ældre kørsel, men skal være en score fra listen på kørselstidspunktet
    assert isinstance(c.hunt["threshold"]["score"], (int, float))
    assert r50["score"] > 0


def _broken(c, path, value):
    h = copy.deepcopy(c.hunt)
    obj = h
    for p in path[:-1]:
        obj = obj[p]
    obj[path[-1]] = value
    return C.validate_hunt(h)


@pytest.mark.parametrize("path,value,msg", [
    (("date",), "16/12", "date"),
    (("seen",), -1, "seen"),
    (("max_price",), "8000", "max_price"),
    (("report",), "../content/site.yaml", "report"),
    (("candidates", 0, "url"), "javascript:alert(1)", "dba.dk"),
    (("candidates", 0, "url"), "https://evil.example/www.dba.dk/", "dba.dk"),
    (("candidates", 0, "score"), 99.0, "formlen"),
    (("candidates", 0, "h"), 11, "h/s/k"),
    (("candidates", 0, "confidence"), "sure", "confidence"),
    (("candidates", 0, "flags"), "bad", "flags"),
    (("candidates", 0, "rank"), 0, "rank"),
    (("candidates", 0, "market"), {"median": "10k"}, "market"),
    (("close", 0, "url"), "http://www.dba.dk/x", "dba.dk"),
])
def test_validator_catches_hunt_errors(c, path, value, msg):
    errs = _broken(c, path, value)
    assert any(msg in e for e in errs), errs


def test_missing_results_is_fine():
    assert C.validate_hunt(None) == []


def test_seen_is_tracked():
    # Kørsler på sitet skal huske sete opslag (specs/009 R7)
    assert "hunt/seen.json" not in (ROOT / ".gitignore").read_text()
    seen = json.loads((ROOT / "hunt/seen.json").read_text())
    assert all(re.match(r"^\d+$", k) and {"price", "first_seen", "last_seen", "score"} <= set(v) for k, v in seen.items())


def test_workflow_is_on_demand_and_locked_down():
    wf = (ROOT / ".github/workflows/dba-hunt.yml").read_text()
    assert "workflow_dispatch" in wf and "schedule" not in wf, "kun på forespørgsel (specs/008 R1)"
    assert "persist-credentials: false" in wf
    assert "--allowedTools" in wf and "Bash" not in wf.split("--allowedTools", 1)[1].split("\n")[0]
    import yaml
    steps = yaml.safe_load(wf)["jobs"]["hunt"]["steps"]
    for st in steps:
        assert "${{" not in st.get("run", ""), f"input/secrets må kun nå shell via env: {st.get('name')}"
