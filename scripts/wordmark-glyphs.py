"""Generates src/components/wordmark/glyphs.json from DM Sans.

Usage: pip install fonttools brotli uharfbuzz && python3 scripts/wordmark-glyphs.py

Each morph is a pair of outlines resampled to the same number of points, so the browser can turn one
letter into the other by interpolating point by point. ANCHORS pins matching features (stems, terminals,
bowls) to each other; without them the shapes would twist into each other instead of reshaping.
"""

import io
import json
import math
from pathlib import Path

import uharfbuzz as hb
from fontTools.pens.recordingPen import DecomposingRecordingPen
from fontTools.ttLib import TTFont
from fontTools.varLib.instancer import instantiateVariableFont

ROOT = Path(__file__).resolve().parent.parent
FONT = ROOT / "node_modules/@fontsource-variable/dm-sans/files/dm-sans-latin-wght-normal.woff2"
OUT = ROOT / "src/components/wordmark/glyphs.json"

BOLD, REGULAR = 700, 400
DOMAIN_SCALE = 1.15
POINT_SPACING = 40


class Weight:
    def __init__(self, wght):
        font = instantiateVariableFont(TTFont(FONT), {"wght": wght})
        font.flavor = None
        self.glyphs, self.cmap = font.getGlyphSet(), font.getBestCmap()
        buffer = io.BytesIO()
        font.save(buffer)
        self.shaper = hb.Font(hb.Face(buffer.getvalue()))

    def advances(self, text):
        buffer = hb.Buffer()
        buffer.add_str(text)
        buffer.guess_segment_properties()
        hb.shape(self.shaper, buffer)
        return [p.x_advance for p in buffer.glyph_positions]

    def segments(self, char):
        """Contours as lists of quadratic segments (start, control, end); lines have no control point."""
        pen = DecomposingRecordingPen(self.glyphs)
        self.glyphs[self.cmap[ord(char)]].draw(pen)
        contours, here = [], None
        for op, args in pen.value:
            if op == "moveTo":
                contours.append([])
                here = args[0]
            elif op == "lineTo":
                contours[-1].append((here, None, args[0]))
                here = args[0]
            elif op == "qCurveTo":
                *controls, end = args
                for i, control in enumerate(controls):
                    last = i == len(controls) - 1
                    to = end if last else tuple((a + b) / 2 for a, b in zip(control, controls[i + 1]))
                    contours[-1].append((here, control, to))
                    here = to
            elif op == "closePath" and here != contours[-1][0][0]:
                contours[-1].append((here, None, contours[-1][0][0]))
        return contours

    def path(self, char, contour=None):
        contours = self.segments(char)
        parts = []
        for segments in contours if contour is None else [contours[contour]]:
            x, y = segments[0][0]
            parts.append(f"M{x:.0f} {-y:.0f}")
            for _, control, (x, y) in segments:
                parts.append(f"L{x:.0f} {-y:.0f}" if control is None else f"Q{control[0]:.0f} {-control[1]:.0f} {x:.0f} {-y:.0f}")
            parts.append("Z")
        return "".join(parts)

    def polyline(self, char, contour=0):
        points = []
        for a, control, b in self.segments(char)[contour]:
            steps = 1 if control is None else 16
            for i in range(steps):
                t = i / steps
                c = control or a
                points.append(a if t == 0 else tuple((1 - t) ** 2 * p + 2 * t * (1 - t) * q + t * t * r for p, q, r in zip(a, c, b)))
        return points


def densify(points):
    out = []
    for a, b in zip(points, points[1:] + points[:1]):
        steps = max(1, math.ceil(math.dist(a, b) / 8))
        out += [(a[0] + (b[0] - a[0]) * i / steps, a[1] + (b[1] - a[1]) * i / steps) for i in range(steps)]
    return out


def split(points, anchors):
    """Cuts a closed polyline into the runs between consecutive anchors, walking in outline order."""
    dense = densify(points)
    count = len(dense)
    cuts, cursor = [], None
    for anchor in anchors:
        order = range(count) if cursor is None else range(cursor, cuts[0] + count + 1)
        best = min(order, key=lambda i: math.dist(dense[i % count], anchor))
        cuts.append(best)
        cursor = best
    cuts.append(cuts[0] + count)
    return [[dense[i % count] for i in range(a, b + 1)] for a, b in zip(cuts, cuts[1:])]


def length(run):
    return sum(math.dist(a, b) for a, b in zip(run, run[1:]))


def resample(run, steps):
    total, out, travelled, i = length(run), [], 0, 0
    for step in range(steps):
        target = total * step / steps
        while i < len(run) - 2 and travelled + math.dist(run[i], run[i + 1]) < target:
            travelled += math.dist(run[i], run[i + 1])
            i += 1
        gap = math.dist(run[i], run[i + 1]) if len(run) > 1 else 0
        k = (target - travelled) / gap if gap else 0
        out.append(run[i] if not gap else tuple(a + (b - a) * k for a, b in zip(run[i], run[i + 1])))
    return out


def morph(a, b, anchors, spacing=POINT_SPACING):
    before, after = [], []
    for run_a, run_b in zip(split(a, [p for p, _ in anchors]), split(b, [q for _, q in anchors])):
        steps = max(1, round(max(length(run_a), length(run_b)) / spacing))
        before += resample(run_a, steps)
        after += resample(run_b, steps)
    flat = lambda points: [round(v) for x, y in points for v in (x, -y)]
    return [flat(before), flat(after)]


def matching(a, b):
    """For outlines the font already draws with the same structure, every point has an obvious partner."""
    assert len(a) == len(b)
    return [(p[0], q[0]) for p, q in zip(a, b)]


def main():
    bold, regular = Weight(BOLD), Weight(REGULAR)

    d_outer = [
        ((51, 252), (69, 350)), ((160, 470), (69, 700)), ((293, 516), (250, 700)), ((453, 440), (360, 700)),
        ((453, 720), (440, 690)), ((588, 720), (590, 610)), ((588, 0), (590, 95)), ((468, 0), (440, 10)),
        ((454, 70), (360, 0)), ((290, -12), (250, 0)), ((140, 45), (69, 0)),
    ]  # fmt: skip
    d_inner = [
        ((457, 252), (523, 350)), ((322, 398), (340, 580)), ((222, 350), (204, 585)),
        ((188, 252), (204, 350)), ((222, 155), (204, 116)), ((322, 105), (340, 118)),
    ]  # fmt: skip
    n_to_n = [
        ((66, 0), (69, 0)), ((66, 504), (69, 700)), ((185, 504), (204, 700)), ((195, 422), (526, 218)),
        ((362, 516), (526, 700)), ((530, 420), (661, 700)), ((556, 0), (661, 0)), ((422, 0), (526, 0)),
        ((201, 290), (204, 481)), ((201, 0), (204, 0)),
    ]  # fmt: skip

    s_to_s = [
        ((272, -12), (310, -12)), ((39, 159), (44, 211)), ((174, 159), (188, 211)), ((270, 91), (309, 101)),
        ((349, 146), (414, 186)), ((245, 211), (231, 319)), ((54, 358), (60, 511)), ((258, 516), (298, 712)),
        ((466, 362), (540, 509)), ((340, 362), (395, 509)), ((258, 412), (296, 598)), ((185, 366), (202, 520)),
        ((288, 307), (365, 404)), ((484, 153), (557, 195)),
    ]  # fmt: skip

    # Slitting the d open on its right side makes it one outline, like the c it turns into.
    outer, inner = bold.polyline("d", 0), bold.polyline("d", 1)
    stem = next(i for i, (a, b) in enumerate(zip(outer, outer[1:])) if a[1] > 700 and b[1] == 0 and a[0] > 580)
    right = max(range(len(inner)), key=lambda i: inner[i][0])
    slit = [(588, 252)] + outer[stem + 1 :] + outer[: stem + 1] + [(588, 252), (457, 252)] + inner[right + 1 :] + inner[:right] + [(457, 252)]
    d_to_c = [
        ((588, 252), (523, 159)), ((588, 0), (508, 113)), ((468, 0), (482, 72)), ((454, 70), (455, 45)),
        ((290, -12), (297, -12)), ((51, 252), (49, 251)), ((293, 516), (297, 516)), ((453, 440), (445, 470)),
        ((453, 720), (485, 430)), ((588, 720), (511, 385)), ((588, 252), (523, 345)), ((457, 252), (437, 345)),
        ((322, 398), (296, 444)), ((188, 252), (135, 252)), ((322, 105), (296, 59)), ((457, 252), (437, 159)),
    ]  # fmt: skip

    v_to_u = [
        ((283, 0), (253, -12)), ((201, 0), (100, 70)), ((16, 504), (61, 504)), ((158, 504), (145, 504)),
        ((283, 127), (271, 60)), ((409, 504), (420, 504)), ((549, 504), (504, 504)), ((365, 0), (504, 0)),
        ((340, 0), (428, 0)), ((315, 0), (423, 88)),
    ]  # fmt: skip

    morphs = {
        "D": [morph(bold.polyline("d", 0), bold.polyline("D", 0), d_outer), morph(bold.polyline("d", 1), bold.polyline("D", 1), d_inner)],
        "N": [morph(bold.polyline("n"), bold.polyline("N"), n_to_n)],
        "S": [morph(bold.polyline("s"), bold.polyline("S"), s_to_s)],
        "c": [morph(slit, regular.polyline("c"), d_to_c)],
        "e": [morph(bold.polyline("e"), regular.polyline("e"), matching(bold.segments("e")[0], regular.segments("e")[0]))],
        "u": [morph(bold.polyline("v"), regular.polyline("u"), v_to_u)],
        "dot": [morph(bold.polyline("."), regular.polyline("i", 1), matching(bold.segments(".")[0], regular.segments("i")[1]), spacing=15)],
    }

    domain, x = [], 0
    for advance in bold.advances("dsns.dev"):
        domain.append(round(x))
        x += advance * DOMAIN_SCALE

    name, x = [], 0
    for word in ("Dominic", "Newton", "Seung"):
        for advance in bold.advances(word[0]) + regular.advances(word[1:]):
            name.append(round(x))
            x += advance
        x += 250
    width = round(x - 250)

    data = {
        "width": width,
        "domainScale": DOMAIN_SCALE,
        "domain": domain,
        "name": name,
        "morphs": morphs,
        "letters": {"s": bold.path("s"), "i": regular.path("i", 0), **{c: regular.path(c) for c in "omntgew"}},
    }
    OUT.write_text(json.dumps(data, separators=(",", ":")) + "\n")
    print(f"{OUT.relative_to(ROOT)}: {OUT.stat().st_size} bytes")


if __name__ == "__main__":
    main()
