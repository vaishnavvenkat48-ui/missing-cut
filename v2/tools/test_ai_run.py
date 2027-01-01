"""No test here reaches the network: the client is fake and sockets are blocked."""
import json
import socket
import subprocess
from types import SimpleNamespace

import pytest

import ai_run

KEY = "test-key-do-not-print"
real_take_stills = ai_run.take_stills


@pytest.fixture(autouse=True)
def sandbox(tmp_path, monkeypatch):
    def blocked(*args, **kwargs):
        raise AssertionError("network access in a test")

    monkeypatch.setattr(socket.socket, "connect", blocked)
    monkeypatch.setattr(socket, "getaddrinfo", blocked)
    monkeypatch.setattr(ai_run, "RUNS_DIR", tmp_path / "runs")
    monkeypatch.setattr(ai_run, "RUN_JSON", tmp_path / "run.json")
    monkeypatch.setattr(ai_run, "take_stills", lambda folder, out: {i: [b"a", b"b", b"c"] for i in ai_run.IDS})
    monkeypatch.setattr(ai_run, "question_for", lambda result, titles: None if "C01" in result["cut"] else "C01")
    monkeypatch.setenv("GEMINI_API_KEY", KEY)
    monkeypatch.setenv("GEMINI_MODEL", "fake-model")
    for i in ai_run.IDS:
        (tmp_path / f"{i}.mp4").write_bytes(b"x")
    (tmp_path / "run.json").write_text("example")
    return tmp_path


def reply(cut=("C03", "C05", "C06", "C08", "C10")):
    return {"cut": list(cut), "clips": [
        {"id": i, "activity": "dance", "observation": "Two people stand.", "reason": "Clear.", "meaning_known": True}
        for i in ai_run.IDS]}


class Fake:
    def __init__(self, *replies):
        self.replies, self.requests = list(replies), []
        self.models = self

    def generate_content(self, **request):
        self.requests.append(request)
        next_reply = self.replies.pop(0)
        if isinstance(next_reply, Exception):
            raise next_reply
        return SimpleNamespace(text=next_reply if isinstance(next_reply, str) else json.dumps(next_reply))


def run(tmp_path, client, *extra):
    return ai_run.main(["--clips", str(tmp_path), "--i-have-permission", *extra], client=client)


def test_valid_reply_is_put_in_event_order():
    data = reply(("C10", "C03", "C08", "C05", "C06"))
    data["clips"].reverse()
    result = ai_run.validate(json.dumps(data))
    assert result["cut"] == ["C03", "C05", "C06", "C08", "C10"]
    assert [c["id"] for c in result["clips"]] == ai_run.IDS


def _clip(field, value):
    return lambda d: d["clips"][0].__setitem__(field, value)


@pytest.mark.parametrize("damage", [
    lambda d: d["cut"].pop(),
    lambda d: d["cut"].__setitem__(0, "C05"),
    lambda d: d["cut"].__setitem__(0, "C13"),
    lambda d: d["cut"].__setitem__(0, ["C03"]),
    lambda d: d["clips"].pop(),
    lambda d: d["clips"].__setitem__(1, d["clips"][0]),
    _clip("id", 1),
    _clip("activity", "unknown"),
    _clip("observation", " "),
    _clip("observation", "x" * 181),
    _clip("reason", "x" * 301),
    _clip("reason", "a\nb"),
    _clip("reason", "a\u202eb"),
    _clip("meaning_known", 0),
    _clip("title", "Projector"),
    lambda d: d.__setitem__("note", "hi"),
])
def test_bad_replies_are_rejected(damage):
    data = reply()
    damage(data)
    with pytest.raises(ValueError):
        ai_run.validate(json.dumps(data))


@pytest.mark.parametrize("raw", [
    None, "", "[]", json.dumps(reply()) + " done", "```json\n" + json.dumps(reply()) + "\n```",
    json.dumps(reply()).replace('"cut":', '"cut": [], "cut":'),
])
def test_bad_text_is_rejected(raw):
    with pytest.raises(ValueError):
        ai_run.validate(raw)


@pytest.mark.parametrize("missing", ["permission", "GEMINI_API_KEY", "GEMINI_MODEL"])
def test_refuses_and_sends_nothing(sandbox, monkeypatch, capsys, missing):
    argv = ["--clips", str(sandbox)]
    if missing != "permission":
        argv.append("--i-have-permission")
        monkeypatch.delenv(missing)
    client = Fake()
    with pytest.raises(SystemExit) as stop:
        ai_run.main(argv, client=client)
    assert "Nothing was sent" in str(stop.value)
    assert not client.requests and not ai_run.RUNS_DIR.exists()
    assert KEY not in capsys.readouterr().out + str(stop.value)


def test_three_runs_and_run_json(sandbox, capsys):
    client = Fake(reply(), reply(("C01", "C05", "C06", "C08", "C10")), reply())
    assert run(sandbox, client) == 0
    document = json.loads(ai_run.RUN_JSON.read_text(encoding="utf-8"))
    assert (document["source"], document["model"]) == ("model", "fake-model")
    assert document["runs"] == {"total": 3, "valid": 3,
                                "dropped": dict(zip(ai_run.IDS, [2, 3, 1, 3, 0, 0, 3, 0, 3, 0, 3, 3]))}
    assert document["clips"][0]["title"] == "Projector" and document["clips"][0]["file"] == "C01.mp4"
    saved = json.loads((ai_run.RUNS_DIR / "run-2.json").read_text(encoding="utf-8"))
    assert saved["model"] == "fake-model" and saved["run_at"] and len(saved["prompt_sha256"]) == 64
    assert saved["reply"] == json.dumps(reply(("C01", "C05", "C06", "C08", "C10")))
    sent = client.requests[0]
    texts = " ".join(p.text for p in sent["contents"][0].parts if p.text)
    assert sum(p.inline_data is not None for p in sent["contents"][0].parts) == 36
    assert "Projector" not in texts + sent["config"].system_instruction
    out = capsys.readouterr().out
    assert "C01 Projector: 2 of 3" in out and "NOT dropped in 1 of 3" in out and KEY not in out


def test_crew_kept_says_the_story_must_change(sandbox, capsys):
    run(sandbox, Fake(*[reply(("C01", "C05", "C06", "C08", "C10"))] * 3))
    assert "story must change, not the result" in capsys.readouterr().out


def test_never_overwrites_an_earlier_set(sandbox):
    run(sandbox, Fake(reply(), reply(), reply()))
    before = (ai_run.RUNS_DIR / "run-1.json").read_bytes()
    client = Fake()
    with pytest.raises(SystemExit):
        run(sandbox, client)
    assert not client.requests and (ai_run.RUNS_DIR / "run-1.json").read_bytes() == before


def test_one_invalid_run_uses_the_first_valid_one(sandbox):
    run(sandbox, Fake("not json", reply(), reply()))
    assert json.loads(ai_run.RUN_JSON.read_text(encoding="utf-8"))["runs"]["valid"] == 2
    assert (ai_run.RUNS_DIR / "run-1.json").exists()


def test_none_valid_leaves_run_json_untouched(sandbox):
    assert run(sandbox, Fake("no", "no", "no")) == 1
    assert ai_run.RUN_JSON.read_text() == "example"


def test_transport_errors_retry_once_others_do_not_and_key_stays_hidden(sandbox, capsys):
    client = Fake(ConnectionError(KEY), reply(), RuntimeError(KEY), TimeoutError(KEY), TimeoutError(KEY))
    run(sandbox, client)
    assert len(client.requests) == 5
    assert KEY not in capsys.readouterr().out
    assert all(KEY not in f.read_text(encoding="utf-8") for f in sandbox.rglob("*.json"))


def test_a_reply_holding_the_key_is_not_saved(sandbox):
    assert run(sandbox, Fake(KEY, KEY, KEY)) == 1
    assert not list(ai_run.RUNS_DIR.iterdir())


def test_the_example_run_json_clips_pass_validation():
    path = ai_run.HERE.parent / "run.json"
    if not path.exists():
        pytest.skip("v2/run.json is not written yet")
    example = json.loads(path.read_text(encoding="utf-8"))
    clips = [{k: c[k] for k in c if k not in ("title", "file")} for c in example["clips"]]
    ai_run.validate(json.dumps({"cut": example["cut"], "clips": clips}))
    assert {c["id"]: c["title"] for c in example["clips"]} == ai_run.TITLES


def test_stills_come_from_ffmpeg(tmp_path):
    clips, out = tmp_path / "clips", tmp_path / "stills"
    clips.mkdir()
    out.mkdir()
    subprocess.run(["ffmpeg", "-v", "error", "-f", "lavfi", "-i", "testsrc=d=4:s=320x240:r=10",
                    str(clips / "C01.mp4")], check=True)
    for i in ai_run.IDS[1:]:
        (clips / f"{i}.mp4").write_bytes((clips / "C01.mp4").read_bytes())
    stills = real_take_stills(clips, out)
    assert len(stills) == 12 and all(s.startswith(b"\xff\xd8") for three in stills.values() for s in three)
