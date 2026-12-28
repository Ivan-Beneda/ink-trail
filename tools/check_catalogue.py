"""Audit a finished Ink Trail export using Babel and Python gettext.

Run with four positional arguments. No files are created or changed.
Use the editor to validate source/target graphs before running this check.
"""
from argparse import ArgumentParser
from gettext import GNUTranslations
from io import BytesIO
from pathlib import Path
import json

from babel.messages.mofile import write_mo
from babel.messages.pofile import read_po, write_po


def bounded(path, limit):
    with path.open("rb") as stream:
        data = stream.read(limit + 1)
    if len(data) > limit:
        raise ValueError("File exceeds the editor size limit")
    return data


def passages(path):
    book = json.loads(bounded(path, 1 << 20))
    lines = {"story/title": book["title"]}
    for scene in book["nodes"]:
        name = scene["id"]
        lines[name + "/title"] = scene["title"]
        if scene["text"].strip():
            lines[name + "/body"] = scene["text"]
        for number, action in enumerate(scene["choices"], 1):
            key = "/".join((
                name, "choice", str(number), action["to"],
                action["require"] or "-", action["give"] or "-",
            ))
            lines[key] = action["label"]
    return lines


def check(args):
    source, target = passages(args.source), passages(args.target)
    if source.keys() != target.keys():
        raise ValueError("Source and target contexts differ")
    raw = bounded(args.catalogue, 2 << 20)
    catalogue = read_po(
        BytesIO(raw), locale=args.language, charset="utf-8", abort_invalid=True
    )
    if len(catalogue) != len(source):
        raise ValueError("Unexpected number of catalogue entries")
    for entry in catalogue:
        if not entry.id:
            continue
        key = entry.context
        if entry.fuzzy or not entry.string:
            raise ValueError(f"Unfinished entry at {key}")
        if entry.id != source.get(key) or entry.string != target.get(key):
            raise ValueError(f"Different text at {key}")

    reflow = BytesIO()
    write_po(reflow, catalogue, width=44, sort_output=True, no_location=True)
    reflow.seek(0)
    parsed = read_po(
        reflow, locale=args.language, charset="utf-8", abort_invalid=True
    )
    compiled = BytesIO()
    write_mo(compiled, parsed)
    compiled.seek(0)
    messages = GNUTranslations(compiled)
    for context, original in source.items():
        if messages.pgettext(context, original) != target[context]:
            raise ValueError(f"MO round-trip failed at {context}")
    print(f"{len(source)} contextual translations match after PO and MO round-trip")


if __name__ == "__main__":
    cli = ArgumentParser(description=__doc__)
    cli.add_argument("source", type=Path, help="Source JSON from Ink Trail")
    cli.add_argument("target", type=Path, help="Translated JSON from Ink Trail")
    cli.add_argument("catalogue", type=Path, help="Completed PO from the same translation")
    cli.add_argument("language", choices=["sk", "en"], help="Target language")
    try:
        check(cli.parse_args())
    except (ValueError, KeyError, TypeError, OSError) as exc:
        cli.error(str(exc))
