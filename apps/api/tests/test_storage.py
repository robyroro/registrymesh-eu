import pytest

from app.storage import LocalObjectStorage


def test_local_storage_round_trip_and_content_address(tmp_path):
    storage = LocalObjectStorage(tmp_path)
    storage.ensure_ready()
    location = storage.put_bytes("sources/fixture.json", b'{"synthetic":true}', "application/json")
    assert storage.exists(location)
    assert storage.read_bytes(location) == b'{"synthetic":true}'
    assert storage.filename(location) == "fixture.json"


def test_local_storage_rejects_external_location(tmp_path):
    storage = LocalObjectStorage(tmp_path / "objects")
    storage.ensure_ready()
    external = tmp_path / "external.txt"
    external.write_text("outside", encoding="utf-8")
    assert not storage.exists(str(external))
    with pytest.raises(FileNotFoundError):
        storage.read_bytes(str(external))
