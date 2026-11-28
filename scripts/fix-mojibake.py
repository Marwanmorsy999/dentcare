#!/usr/bin/env python3
"""Fix double-encoded UTF-8 (mojibake) in src/pages.tsx.

Each run of non-ASCII characters was produced when UTF-8 bytes were read as
CP1252. Round-tripping the characters back through CP1252 restores the
original UTF-8 bytes. Bytes undefined in CP1252 (0x81/0x8D/0x8F/0x90/0x9D)
are mapped straight through, matching the "best-fit" decode that produced
the corruption.
"""
import re
import sys

PATH = "src/pages.tsx"

CP1252_UNDEF = {0x81, 0x8D, 0x8F, 0x90, 0x9D}


def cp1252_bytes(s: str) -> bytes:
    out = bytearray()
    for ch in s:
        try:
            out += ch.encode("cp1252")
        except UnicodeEncodeError:
            b = ord(ch) & 0xFF
            if b in CP1252_UNDEF or ord(ch) < 0x80:
                out.append(b)
            else:
                raise
    return bytes(out)


def main() -> int:
    text = open(PATH, encoding="utf-8").read()
    runs = re.findall(r"[^\x00-\x7f]+", text)
    if not runs:
        print("No non-ASCII runs found; nothing to do.")
        return 0

    fixed_text = text
    counts: dict[str, tuple[str, int]] = {}
    total = 0
    for run in sorted(set(runs), key=len, reverse=True):
        try:
            restored = cp1252_bytes(run).decode("utf-8")
        except (UnicodeDecodeError, UnicodeEncodeError) as e:
            print(f"SKIP (cannot round-trip) {run!r}: {e}")
            continue
        n = fixed_text.count(run)
        if restored == run:
            counts[run] = (run, n)
            continue
        fixed_text = fixed_text.replace(run, restored)
        counts[run] = (restored, n)
        total += n

    open(PATH, "w", encoding="utf-8").write(fixed_text)

    print(f"Fixed {total} corrupted sequences:")
    for orig, (restored, n) in sorted(counts.items(), key=lambda kv: -kv[1][1]):
        if orig != restored:
            print(f"  {orig!r} -> {restored!r} x {n}")

    # Verify: every remaining non-ASCII run must already be valid text.
    # A char that cannot encode to CP1252 at all (e.g. →, ·) can never be
    # mojibake, since mojibake output is always CP1252-representable.
    remaining = set(re.findall(r"[^\x00-\x7f]+", fixed_text))
    bad = []
    for r in remaining:
        try:
            if cp1252_bytes(r).decode("utf-8", "strict") != r:
                bad.append(r)
        except UnicodeEncodeError:
            pass  # not CP1252-representable => genuine text
        except UnicodeDecodeError:
            pass  # round-trip yields invalid UTF-8 => genuine text
    print(f"Remaining non-ASCII runs: {len(remaining)}; still corrupted: {len(bad)}")
    for r in sorted(remaining):
        print(f"  ok {r!r}")
    return 1 if bad else 0


if __name__ == "__main__":
    sys.exit(main())
