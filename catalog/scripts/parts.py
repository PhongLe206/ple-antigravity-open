"""Inspect or rebuild a trusted, macro-free OOXML package without following links."""
import argparse
import json
import re
import stat
from pathlib import Path, PurePosixPath
from zipfile import ZipFile, ZIP_DEFLATED
from defusedxml.ElementTree import fromstring

LIMIT = 256 * 1024**2
MAIN = {".docx":"word/document.xml", ".pptx":"ppt/presentation.xml", ".xlsx":"xl/workbook.xml"}


def checked(entries, ext):
    seen = set()
    total = 0
    for key, size, load in entries:
        if ("\\" in key or ":" in key or key.startswith("/") or
                any(part in ("", ".", "..") or part.endswith((" ", ".")) or
                    re.fullmatch(r"(?:aux|con|nul|prn|com[0-9]|lpt[0-9])(?:\..*)?", part, re.I)
                    for part in key.split("/"))):
            raise ValueError("Unsafe archive entry")
        total += size
        folded = key.casefold()
        if folded in seen or total > LIMIT or len(seen) >= 10000:
            raise ValueError("Duplicate part or oversized archive")
        if folded.endswith("vbaproject.bin") or folded.startswith("_xmlsignatures/"):
            raise ValueError("Do not edit signed or macro-enabled documents")
        seen.add(folded)
        data = load()
        if len(data) != size:
            raise ValueError("Inconsistent part size")
        if folded.endswith((".xml",".rels")):
            fromstring(data)
        yield key, data
    for required in ("[Content_Types].xml","_rels/.rels", MAIN[ext]):
        if required.casefold() not in seen:
            raise ValueError("Missing " + required)


def disk_parts(folder):
    if not folder.is_dir() or folder.is_symlink():
        raise ValueError("Expected a parts directory")
    for file in sorted(folder.rglob("*")):
        if file.is_symlink() or (hasattr(file,"is_junction") and file.is_junction()):
            raise ValueError("No linked parts")
        if file.is_file():
            yield file.relative_to(folder).as_posix(), file.stat().st_size, file.read_bytes


def archive_parts(archive):
    for item in archive.infolist():
        if stat.S_ISLNK(item.external_attr >> 16):
            raise ValueError("No linked parts")
        if not item.is_dir():
            yield item.filename, item.file_size, lambda: archive.read(item)


def execute(action, source, output=None):
    if action != "validate" and (not output or output.is_symlink() or output.exists()):
        raise ValueError("Choose a new output")
    if action == "pack":
        if output.resolve().is_relative_to(source.resolve()):
            raise ValueError("Keep the output outside the parts folder")
        parts = dict(checked(disk_parts(source),output.suffix))
        with ZipFile(output,"x",ZIP_DEFLATED) as z:
            for name, data in parts.items():
                z.writestr(name,data)
    else:
        with ZipFile(source) as z:
            parts = dict(checked(archive_parts(z),source.suffix))
        if action == "unpack":
            output.mkdir()
            for name,data in parts.items():
                path = output / PurePosixPath(name)
                path.parent.mkdir(parents=True,exist_ok=True)
                with path.open("xb") as dest:
                    dest.write(data)
    return {"parts":len(parts),"bytes":sum(map(len,parts.values()))}


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("action", choices=["pack","unpack","validate"])
    parser.add_argument("source",type=Path)
    parser.add_argument("output",nargs="?",type=Path)
    opts = parser.parse_args()
    print(json.dumps(execute(opts.action,opts.source,opts.output)))
