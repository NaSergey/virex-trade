"""Pack independently encoded Kokoro MP3s for fetching a single recording by byte range."""
import argparse
import hashlib
import json
from pathlib import Path


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("catalog", type=Path)
    parser.add_argument("clips", type=Path)
    parser.add_argument("assets", type=Path)
    parser.add_argument("index", type=Path)
    args = parser.parse_args()
    entries = json.loads(args.catalog.read_text(encoding="utf-8"))
    clips = {}
    pack = bytearray()
    for entry in sorted(entries, key=lambda entry: entry["id"]):
        clip_id = entry["id"]
        if clip_id in clips:
            raise ValueError(f"Duplicate clip: {clip_id}")
        data = (args.clips / f"{clip_id}.mp3").read_bytes()
        if len(data) < 1000:
            raise ValueError(f"Incomplete MP3: {clip_id}")
        clips[clip_id] = [len(pack), len(data)]
        pack.extend(data)

    name = hashlib.sha256(pack).hexdigest()[:16] + ".bin"
    args.assets.mkdir(parents=True, exist_ok=True)
    (args.assets / name).write_bytes(pack)
    args.index.write_text(json.dumps({"pack": name, "clips": clips}, separators=(",", ":")) + "\n", encoding="utf-8")
    print(f"{len(clips)} clips, {len(pack) / 1e6:.2f} MB in {name}")


if __name__ == "__main__":
    main()
