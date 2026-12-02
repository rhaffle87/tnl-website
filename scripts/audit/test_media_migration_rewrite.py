"""Run generated migration JavaScript in Node with an in-memory MongoDB double."""

import importlib.util
import json
import shutil
import subprocess
from pathlib import Path

import pytest

RUN_LOCAL = subprocess.run
NODE = shutil.which("node")
SOURCE = Path(__file__).resolve().parents[1] / "ops" / "migrate-media-to-webp.py"


@pytest.fixture
def migrator():
    spec = importlib.util.spec_from_file_location("scoped_media_migration", SOURCE)
    module = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(module)
    return module


def execute_js(script, documents, *, conflict=False, async_results=False, config_mode=0o600, config_owner=0, config_file=True, config_symlink=False):
    if not NODE:
        pytest.skip("Node is required for the isolated mongosh JavaScript fixture")
    driver = r'''(async () => {
const vm = require('node:vm');
const input = JSON.parse(require('node:fs').readFileSync(0, 'utf8'));
const context = vm.createContext({ input });
vm.runInContext(`
  const documents = JSON.parse(JSON.stringify(input.documents));
  const calls = []; const logs = [];
  let exitCode = 0;
  const fsFixture = {
    lstatSync: () => ({ uid: input.configOwner, mode: input.configMode, isFile: () => input.configFile, isSymbolicLink: () => input.configSymlink }),
    readFileSync: () => JSON.stringify({ uri: 'mongodb://fixture:FAKE_SECRET@localhost/tnl' })
  };
  const process = { getuid: () => 0 };
  const require = (name) => { if (name === 'fs' || name === 'node:fs') return fsFixture; throw Error('unexpected require'); };
  const print = (...values) => logs.push(values.join(' '));
  const quit = (code) => { exitCode = code; throw Error('fixture quit'); };
  const EJSON = { stringify: JSON.stringify, parse: JSON.parse };
  const get = (object, path) => path.split('.').reduce((value, key) => value?.[key], object);
  const fakeDB = {
    getCollectionNames: () => Object.keys(documents),
    getCollection: (name) => ({
      find: () => { let index=0; return { forEach: (callback) => documents[name].forEach(callback), toArray: () => documents[name], hasNext: () => index < documents[name].length, next: () => documents[name][index++] }; },
      replaceOne: () => { throw Error('whole-document replacement prohibited'); },
      updateOne: (filter, update) => {
        calls.push({ name, filter, update });
        if (input.conflict) return { matchedCount: 0, modifiedCount: 0 };
        const doc = documents[name].find(item => item._id === filter._id);
        if (!doc || Object.entries(filter).some(([key, value]) => key !== '_id' && JSON.stringify(get(doc, key)) !== JSON.stringify(value.$eq)))
          return { matchedCount: 0, modifiedCount: 0 };
        for (const [path, value] of Object.entries(update.$set)) {
          const keys = path.split('.'); const last = keys.pop();
          const parent = keys.reduce((object, key) => object[key], doc); parent[last] = value;
        }
        const result = { matchedCount: 1, modifiedCount: 1 };
        return input.asyncResults ? Promise.resolve(result) : result;
      }
    })
  };
  const db = fakeDB;
  function Mongo(uri) { if (!uri.startsWith('mongodb://fixture:')) throw Error('unexpected URI'); this.getDB = () => fakeDB; }
  const URL = input.URLPlaceholder;
`, context);
context.URL = URL;
let thrown = false;
try { await vm.runInContext(input.script, context); } catch (_) { thrown = true; }
const result = vm.runInContext('({documents,calls,logs,exitCode})', context);
process.stdout.write(JSON.stringify({ ...result, thrown }));
})().catch(error => { console.error(error); process.exitCode=1; });
'''
    # URL is a host constructor; the fixture's documents remain native VM objects.
    driver = driver.replace("  const URL = input.URLPlaceholder;\n", "")
    result = RUN_LOCAL([NODE, "-e", driver], input=json.dumps({
        "script": script, "documents": documents, "conflict": conflict, "configMode": config_mode, "asyncResults": async_results,
        "configOwner": config_owner, "configFile": config_file, "configSymlink": config_symlink,
    }), text=True, capture_output=True, timeout=20)
    assert result.returncode == 0, result.stderr
    return json.loads(result.stdout)


def test_only_verified_urls_change_and_private_collections_stay_untouched(migrator):
    old = "/api/media-files/events/ok.png"
    documents = {
        "events": [{"_id": "event-1", "body": f'<img src="{old}?v=2#hero">',
                    "other": "/api/media-files/events/not-uploaded.png", "count": 7}],
        "registrations": [{"_id": "private", "proof": old}],
        "api_keys": [{"_id": "credential", "note": old}],
    }
    result = execute_js(migrator.db_rewrite_script(["/opt/tnl/media/events/ok.png"]), documents)
    assert not result["thrown"], result["logs"]
    changed = result["documents"]["events"][0]
    assert changed["body"] == f'<img src="{old[:-4]}.webp?v=2#hero">'
    assert changed["other"] == documents["events"][0]["other"]
    assert changed["count"] == 7
    assert result["documents"]["registrations"] == documents["registrations"]
    assert result["documents"]["api_keys"] == documents["api_keys"]
    assert len(result["calls"]) == 1
    assert result["calls"][0]["filter"]["body"] == {"$eq": documents["events"][0]["body"]}


@pytest.mark.parametrize("url,expected", [
    ("https://labtnl.site/api/media-files/events/ok.png", "https://labtnl.site/api/media-files/events/ok.webp"),
    ("/media-files/events/ok.png", "/media-files/events/ok.webp"),
    ("https://other.example/api/media-files/events/ok.png", None),
    ("//other.example/api/media-files/events/ok.png", None),
    ("/api/media-files/events/ok.png.bak", None),
    ("/api/media-files/uploads/ok.png", None),
])
def test_url_boundaries_and_origin(migrator, url, expected):
    documents = {"events": [{"_id": "1", "url": url}]}
    result = execute_js(migrator.db_rewrite_script(["/opt/tnl/media/events/ok.png"]), documents)
    assert not result["thrown"], result["logs"]
    assert result["documents"]["events"][0]["url"] == (expected or url)


def test_nested_arrays_unicode_and_encoded_names(migrator):
    documents = {"events": [{"_id": "1", "blocks": [{"url": "/api/media-files/events/h%C3%A9ro%20one.png"}],
                              "typed": {"_bsontype": "ObjectId", "value": "/api/media-files/events/ok.png"}}]}
    result = execute_js(migrator.db_rewrite_script(["/opt/tnl/media/events/héro one.png"]), documents)
    assert not result["thrown"], result["logs"]
    assert result["documents"]["events"][0]["blocks"][0]["url"].endswith("h%C3%A9ro%20one.webp")
    assert result["documents"]["events"][0]["typed"] == documents["events"][0]["typed"]


@pytest.mark.parametrize("name", ["héro one", "__COUNT_ONLY__", "__REPLACEMENTS__"])
def test_standalone_url_and_template_like_names_preserve_exact_file_mapping(migrator, name):
    documents = {"events": [{"_id": "1", "url": f"/api/media-files/events/{name}.png"}]}
    result = execute_js(migrator.db_rewrite_script([f"/opt/tnl/media/events/{name}.png"]), documents)
    assert not result["thrown"], result["logs"]
    from urllib.parse import quote
    assert result["documents"]["events"][0]["url"] == f"/api/media-files/events/{quote(name)}.webp"


def test_conflict_fails_without_overwriting_document(migrator):
    documents = {"events": [{"_id": "1", "url": "/api/media-files/events/ok.png"}]}
    result = execute_js(migrator.db_rewrite_script(["/opt/tnl/media/events/ok.png"]), documents, conflict=True)
    assert result["exitCode"] == 1 and result["thrown"]
    assert result["documents"] == documents
    assert "FAKE_SECRET" not in json.dumps(result["logs"])


def test_async_database_write_is_awaited_before_success_or_conflict_check(migrator):
    documents = {"events": [{"_id": "1", "url": "/api/media-files/events/ok.png"}]}
    result = execute_js(migrator.db_rewrite_script(["/opt/tnl/media/events/ok.png"]), documents, async_results=True)
    assert not result["thrown"] and result["exitCode"] == 0, result["logs"]
    assert result["documents"]["events"][0]["url"].endswith("ok.webp")
    assert "TOTAL_REWRITTEN=1" in result["logs"]


def test_count_is_read_only_and_scoped_to_selected_files(migrator):
    documents = {"events": [{"_id": "1", "one": "/api/media-files/events/ok.png", "two": "/api/media-files/events/other.png"}]}
    result = execute_js(migrator.db_rewrite_script(["/opt/tnl/media/events/ok.png"], count_only=True), documents)
    assert not result["thrown"], result["logs"]
    assert result["calls"] == [] and result["documents"] == documents
    assert "REMAINING=1" in result["logs"]


@pytest.mark.parametrize("settings", [{"config_mode": 0o644}, {"config_owner": 999}, {"config_file": False}, {"config_symlink": True}])
def test_insecure_connection_config_rejected_before_database_write(migrator, settings):
    documents = {"events": [{"_id": "1", "url": "/api/media-files/events/ok.png"}]}
    result = execute_js(migrator.db_rewrite_script(["/opt/tnl/media/events/ok.png"]), documents, **settings)
    assert result["exitCode"] == 1 and result["calls"] == []
    assert "FAKE_SECRET" not in json.dumps(result["logs"])


@pytest.mark.parametrize("path", [
    "/opt/tnl/media/uploads/proof.png", "/opt/tnl/media/events/../uploads/proof.png",
    "/tmp/foreign.png", "/opt/tnl/media/events/x\n.png", "/opt/tnl/media/events/x'quote.png",
])
def test_untrusted_source_paths_rejected_before_script_generation(migrator, path):
    with pytest.raises(ValueError):
        migrator.db_rewrite_script([path])


@pytest.mark.parametrize("count_only", [True, False])
def test_empty_allowlist_never_connects_or_stages_script(migrator, monkeypatch, count_only):
    monkeypatch.setattr(migrator, "ssh", lambda *_args, **_kwargs: pytest.fail("no remote operation for an empty allowlist"))
    expected = "REMAINING=0" if count_only else "TOTAL_REWRITTEN=0"
    assert migrator.run_db_rewrite([], count_only=count_only) == expected
