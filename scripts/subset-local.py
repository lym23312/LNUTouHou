import hashlib
import io
import json
import os
from pathlib import Path
import re
import shutil
import sys

from fontTools import subset
from fontTools.ttLib import TTFont


ROOT = Path(__file__).resolve().parent.parent
APACHE = "Apache-2.0.txt"
OFL = "OFL.txt"
APPROVED = {
    ("Source Han Sans CN", 100): (7704352, APACHE, "4059a1eeb685cc8602ab294164cb3adf974ebab720c49f1caf280781ae26e0c4"),
    ("Source Han Sans CN", 300): (8297476, APACHE, "317e53f4b71c757b9c2317354570f03dacae2321cbd6eb3f256c0b71c45610da"),
    ("Source Han Sans CN", 500): (8390148, APACHE, "f748b45d0253b2a9b80315a287daca65874f297122683c9e9eaf2ca16cbc283f"),
    ("Source Han Sans CN", 900): (8785564, APACHE, "f178cae1188a31e7f5bdb268da9253b32c893aec56e0977118371aaf4cfc90f6"),
    ("Source Han Serif SC", 900): (22915736, OFL, "143ccfcf27f4eb2cb4be1d39fb0c07a426d25c2ed7d61ac815c22523df80ba3c"),
    ("Chenyuluoyan", 100): (4511804, OFL, "1f04002cc0906d2bda376fb133d4a8160805db0113e92baf6da54aeafde88bd7"),
}


def original(size, digest):
    folders = [
        Path(os.environ["WINDIR"]) / "Fonts",
        Path(os.environ["LOCALAPPDATA"]) / "Microsoft/Windows/Fonts",
    ]
    for folder in folders:
        if not folder.is_dir():
            continue
        for path in folder.iterdir():
            if path.suffix.lower() not in {".ttf", ".otf"} or path.stat().st_size != size:
                continue
            data = path.read_bytes()
            if hashlib.sha256(data).hexdigest() == digest:
                return TTFont(io.BytesIO(data), recalcTimestamp=False)
    raise ValueError("没有找到与已核准 SHA-256 一致的字体原件。")


def rename(font, name, change):
    names = font["name"]
    for record in names.names:
        if record.nameID in {1, 3, 4, 6, 16, 18, 20, 21, 25}:
            record.string = name
        elif record.nameID == 10:
            record.string = change + "\n" + record.toUnicode()
    if "CFF " in font:
        cff = font["CFF "].cff
        cff.fontNames[0] = name
        top = cff.topDictIndex[0]
        top.FamilyName = top.FullName = name
        for i, fd in enumerate(top.FDArray):
            fd.FontName = f"{name}-FD{i}"


def build(job):
    family, weight, text = job["family"], job["weight"], job["text"]
    dest, name = Path(job["directory"]), job["name"]
    if (family, weight) not in APPROVED:
        raise ValueError(f"尚未核准分发此字体及字重：{family} {weight}。")
    if not dest.is_absolute() or not re.fullmatch(r"LNU-Face-[A-Za-z0-9-]{1,48}", name):
        raise ValueError("需要绝对输出路径和有效的 LNU-Face 子集名称。")
    if re.search("source|chenyuluoyan", name, re.I):
        raise ValueError("子集名称不得使用保留字体名。")
    size, licence, digest = APPROVED[family, weight]
    font = original(size, digest)
    requested = set(map(ord, text))
    included = requested.intersection(font.getBestCmap())
    if not included:
        return {"characters": 0, "missing": len(requested)}

    names = font["name"]
    change = f"Modified for LNU Touhou: subsetted, renamed to {name} and packaged as WOFF."
    lines = [name + ".woff", change, "", f"Original font: {family} {weight}", names.getDebugName(5)]
    for code in (0, 7, 9, 10, 13, 14):
        for record in names.names:
            if record.nameID == code:
                value = record.toUnicode().replace("\r\n", "\n").strip()
                if not any(value in line for line in lines):
                    lines.append(value)
    lines += ["", f"Full licence: {licence}", ""]

    options = subset.Options()
    options.name_IDs = ["*"]
    options.name_languages = ["*"]
    options.name_legacy = True
    options.hinting = True
    options.notdef_outline = True
    subsetter = subset.Subsetter(options=options)
    subsetter.populate(unicodes=included)
    subsetter.subset(font)
    rename(font, name, change)
    font.flavor = "woff"
    result = io.BytesIO()
    font.save(result)

    dest.mkdir(parents=True, exist_ok=True)
    source = ROOT / ("scripts/licenses" if licence == APACHE else "public/fonts") / licence
    if not (dest / licence).exists():
        shutil.copyfile(source, dest / licence)
    (dest / f"{name}.txt").write_text("\n".join(lines), encoding="utf-8")
    (dest / f"{name}.woff").write_bytes(result.getvalue())
    return {"glyphs": len(font.getGlyphOrder()), "characters": len(included), "missing": len(requested - included)}


if __name__ == "__main__":
    try:
        print(json.dumps(build(json.load(sys.stdin))))
    except (ValueError, OSError, KeyError, TypeError) as error:
        sys.exit(f"本机字体子集生成失败：{error}")
