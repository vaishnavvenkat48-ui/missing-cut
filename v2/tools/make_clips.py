#!/usr/bin/env python3
"""Make v2/clips/Cxx.mp4 and Cxx.jpg (stdlib + ffmpeg on PATH).

    py -3.12 v2/tools/make_clips.py                  the illustrated festival proxies
    py -3.12 v2/tools/make_clips.py --from FOLDER    the team's clips, named C01.mov, C02.mp4, ...

--from replaces only the IDs found in FOLDER. Nothing in clips/ changes unless every clip converts.
HDR (iPhone HLG, PQ) is tone mapped to SDR the same way the editor's engine does it.
Real footage written here is not git-ignored: check consent before committing it.
"""
import argparse
import json
import os
import subprocess
import tempfile
from pathlib import Path

V2 = Path(__file__).resolve().parents[1]
SAMPLES = V2.parent / ".runtime" / "samples"  # written by scripts/prepare_demo.py
IDS = [f"C{n:02d}" for n in range(1, 13)]
# Frame of each illustration where the activity is most obvious; real clips use the middle.
STILL = dict(zip(IDS, [78, 45, 60, 45, 0, 45, 60, 45, 30, 75, 105, 75]))
VIDEO = {"codec_name": "h264", "width": 1280, "height": 720, "pix_fmt": "yuv420p",
         "color_space": "bt709", "color_transfer": "bt709", "color_primaries": "bt709",
         "color_range": "tv", "r_frame_rate": "30/1", "nb_read_frames": "120"}
# Same conversion as api/media.py, copied so this folder works on its own. Only these reach a filter string.
HDR = ("smpte2084", "arib-std-b67")
MATRICES = ("bt709", "fcc", "bt470bg", "smpte170m", "smpte240m", "bt2020nc", "gbr")
PRIMARIES = ("bt709", "bt470m", "bt470bg", "smpte170m", "smpte240m", "bt2020", "smpte431", "smpte432")
TRANSFERS = ("bt709", "bt470m", "bt470bg", "smpte170m", "smpte240m", "iec61966-2-1",
             "bt2020-10", "bt2020-12", *HDR)


def ffmpeg(*args):
    subprocess.run(["ffmpeg", "-v", "error", "-y", *map(str, args)], check=True)


def probe(path):
    out = subprocess.run(
        ["ffprobe", "-v", "error", "-count_frames", "-show_streams", "-of", "json", str(path)],
        check=True, capture_output=True, text=True).stdout
    return json.loads(out)["streams"]


def colour(info):
    """setparams filter naming what the source pixels are, and whether they are HDR."""
    def known(key, allowed, default):
        return info.get(key) if info.get(key) in allowed else default

    hdr = info.get("color_transfer") in HDR
    # untagged: HD is 709, SD is 601
    guess = "bt709" if info["width"] >= 1280 or info["height"] >= 720 else "smpte170m"
    pix = info.get("pix_fmt") or ""
    rgb = pix.startswith(("rgb", "bgr", "gbr", "argb", "abgr", "0rgb", "0bgr", "pal8"))
    matrix = "gbr" if rgb else known("color_space", MATRICES, "bt2020nc" if hdr else guess)
    primaries = known("color_primaries", PRIMARIES, "bt2020" if hdr else guess)
    transfer = known("color_transfer", TRANSFERS, guess)
    full = info.get("color_range") == "pc" or (
        info.get("color_range") != "tv" and (rgb or pix.startswith("yuvj")))
    return (f"setparams=colorspace={matrix}:color_primaries={primaries}:color_trc={transfer}"
            f":range={'pc' if full else 'tv'}"), hdr


def encode(source, target, crf):
    tags, hdr = colour(next(s for s in probe(source) if s["codec_type"] == "video"))
    if hdr:  # linear light at 203 nit reference white (BT.2408), then roll off only the highlights
        resize = ""
        convert = ("zscale=t=linear:npl=203,format=gbrpf32le,zscale=p=bt709,"
                   "tonemap=mobius:param=0.8:desat=0,zscale=t=bt709:m=bt709:r=tv,")
    else:
        resize = ":out_color_matrix=bt709:out_primaries=bt709:out_transfer=bt709:out_range=tv"
        convert = ""
    ffmpeg("-i", source, "-map", "0:v:0", "-an", "-sn", "-dn", "-map_metadata", "-1",
           "-vf", f"{tags},fps=30,"
                  "scale=w='if(gt(dar,16/9),1280,max(2,trunc(360*dar)*2))'"
                  ":h='if(gt(dar,16/9),max(2,trunc(640/dar)*2),720)'"
                  f"{resize},{convert}format=yuv420p,pad=1280:720:(ow-iw)/2:(oh-ih)/2,setsar=1,"
                  # drops HDR side data; tpad forgives a clip a few frames short of four seconds
                  "sidedata=mode=delete,tpad=stop_mode=clone:stop=3",
           "-frames:v", "120", "-c:v", "libx264", "-preset", "veryslow", "-crf", crf,
           "-tune", "animation" if crf > 20 else "film",
           "-color_primaries", "bt709", "-color_trc", "bt709", "-colorspace", "bt709",
           "-color_range", "tv", "-movflags", "+faststart", target)


def check(path):
    streams = probe(path)
    got = {key: streams[0].get(key) for key in VIDEO}
    if len(streams) != 1 or got != VIDEO:
        raise SystemExit(f"{path.name}: wrong output ({len(streams)} streams, {got}). "
                         "A source must be at least four seconds long.")


def sources(folder):
    if folder is None:
        clips = json.loads((SAMPLES / "manifest.json").read_text())["packs"]["fest"]["clips"]
        return {i: SAMPLES / "fest" / i / clips[i]["media_version"] / "proxy.mp4" for i in IDS}
    found = {}
    for path in sorted(folder.iterdir()):
        ident = path.stem.upper()
        if ident in IDS and path.suffix.lower() in {".mp4", ".mov", ".m4v", ".mkv", ".webm"}:
            if ident in found:
                raise SystemExit(f"Two files for {ident} in {folder}: keep one.")
            found[ident] = path
    if not found:
        raise SystemExit(f"No C01 to C12 video files in {folder}.")
    return found


def main():
    parser = argparse.ArgumentParser(description=__doc__,
                                     formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument("--from", dest="folder", type=Path, help="folder of real four-second clips")
    parser.add_argument("--out", type=Path, default=V2 / "clips")
    args = parser.parse_args()
    found = sources(args.folder)
    if args.folder:
        print("Reminder: these files will be public once committed. Check that everyone in them agreed.")
    args.out.mkdir(parents=True, exist_ok=True)
    with tempfile.TemporaryDirectory(dir=args.out) as tmp:
        for ident, source in found.items():
            clip = Path(tmp, f"{ident}.mp4")
            encode(source, clip, 24 if args.folder is None else 20)
            check(clip)
            frame = STILL[ident] if args.folder is None else 60
            ffmpeg("-i", clip, "-vf", f"select=eq(n\\,{frame}),"
                   # browsers read JPEG as BT.601, so convert from the clip's BT.709
                   "scale=1280:720:in_color_matrix=bt709:out_color_matrix=bt601:out_range=pc,format=yuvj420p",
                   "-frames:v", "1", "-q:v", "4", Path(tmp, f"{ident}.jpg"))
        for made in Path(tmp).iterdir():
            os.replace(made, args.out / made.name)
    files = [args.out / f"{i}.{ext}" for i in IDS for ext in ("mp4", "jpg")]
    total = sum(f.stat().st_size for f in files if f.exists())
    print(f"{len(found)} clips written to {args.out}; clips and stills there total {total / 1e6:.2f} MB")
    kept = [i for i in IDS if i not in found]
    if kept:
        print("Not in the folder, left as they were:", " ".join(kept))


if __name__ == "__main__":
    main()
