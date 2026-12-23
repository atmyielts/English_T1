"""Redraw IELTS Academic Writing Task 1 pictures from their saved data.

  python scripts/content/ielts-task1-charts.py SPEC.json OUT.png

SPEC.json is a task1_spec.json from the content pipeline. Boxes and columns grow
to fit their words, nothing is cut off, no two series share a colour, and bars
start at zero. Data values are drawn exactly as saved.
"""
import json
import math
import sys
import textwrap

import matplotlib

matplotlib.use("Agg")
import matplotlib.pyplot as plt
import matplotlib.ticker
from matplotlib.patches import FancyArrowPatch, FancyBboxPatch, Rectangle

plt.rcParams.update({"font.family": ["Arial", "DejaVu Sans"], "font.size": 15, "hatch.linewidth": 1.2})
INK, MUTED, LINE = "#1b2430", "#4a5563", "#8a94a3"
COLOURS = ["#1f5fa8", "#d97706", "#2e8558", "#b83232", "#6d5ba6", "#50687b", "#c4a000", "#3aa6b9"]
HATCH = ["", "//", "..", "xx", "\\\\", "--"]
MARKS = ["o", "s", "^", "D", "P", "v", "X", "*"]
DPI = 200


def text_width(fig, words, size, weight="normal"):
    """Width of the words in inches."""
    probe = fig.text(0, 0, words, fontsize=size, fontweight=weight)
    box = probe.get_window_extent(renderer=fig.canvas.get_renderer())
    probe.remove()
    return box.width / fig.dpi


def wrap_to(fig, words, inches, size, weight="normal"):
    lines, line = [], ""
    for word in str(words).split():
        trial = f"{line} {word}".strip()
        if line and text_width(fig, trial, size, weight) > inches:
            lines.append(line)
            line = word
        else:
            line = trial
    return lines + [line]


def canvas(width, height, title):
    fig = plt.figure(figsize=(width, height), dpi=DPI, facecolor="white")
    fig.text(0.5, 1 - 0.38 / height, title, ha="center", va="center", fontsize=20, fontweight="bold", color=INK)
    ax = fig.add_axes([0, 0, 1, 1])
    ax.set_xlim(0, width)
    ax.set_ylim(0, height)
    ax.axis("off")
    return fig, ax


def process(spec, out):
    steps = spec["process"]["steps"]
    cyclical = spec["process"].get("is_cyclical")
    per_row = 3 if len(steps) <= 6 or len(steps) == 9 else 4
    box_w, gap_x, gap_y, margin = (3.25, 0.75, 0.75, 0.45) if per_row == 3 else (2.65, 0.6, 0.75, 0.35)
    width = 2 * margin + per_row * box_w + (per_row - 1) * gap_x
    probe = plt.figure(figsize=(width, 5), dpi=DPI)
    boxes = []
    for step in steps:
        name = step["label"].split(". ", 1)[-1] if step["label"][:1].isdigit() else step["label"]
        boxes.append((wrap_to(probe, name, box_w - 0.85, 14.5, "bold"), wrap_to(probe, step.get("description", ""), box_w - 0.36, 12.5)))
    plt.close(probe)
    head = lambda b: max(0.42, 0.25 * len(b[0]))
    box_h = max(head(b) + 0.215 * len(b[1]) for b in boxes) + 0.5
    rows = -(-len(steps) // per_row)
    height = 0.95 + rows * box_h + (rows - 1) * gap_y + (0.75 if cyclical else 0.4)
    fig, ax = canvas(width, height, spec["title"])
    spots = []
    for i, (name, about) in enumerate(boxes):
        row, col = divmod(i, per_row)
        col = per_row - 1 - col if row % 2 else col
        x, y = margin + col * (box_w + gap_x), height - 0.85 - row * (box_h + gap_y) - box_h
        spots.append((x, y, row))
        ax.add_patch(FancyBboxPatch((x, y), box_w, box_h, boxstyle="round,pad=0,rounding_size=0.08", fc="#f3f7fb", ec=INK, lw=1.4))
        ax.text(x + 0.38, y + box_h - 0.38, str(i + 1), ha="center", va="center", color="white", fontsize=13, fontweight="bold",
                bbox=dict(boxstyle="circle,pad=0.32", fc=COLOURS[0], ec="none"))
        one = len(name) == 1
        ax.text(x + 0.72, y + box_h - (0.38 if one else 0.2), "\n".join(name), va="center" if one else "top", fontsize=14.5, fontweight="bold", color=INK, linespacing=1.2)
        ax.text(x + 0.18, y + box_h - 0.32 - head((name, about)), "\n".join(about), va="top", fontsize=12.5, color=INK, linespacing=1.25)
    arrow = dict(arrowstyle="-|>", mutation_scale=20, lw=2, color=MUTED, shrinkA=3, shrinkB=3)
    for (x0, y0, r0), (x1, y1, r1) in zip(spots, spots[1:]):
        if r0 == r1:
            a, b = ((x0 + box_w, y0 + box_h / 2), (x1, y1 + box_h / 2)) if x1 > x0 else ((x0, y0 + box_h / 2), (x1 + box_w, y1 + box_h / 2))
        else:
            a, b = (x0 + box_w / 2, y0), (x1 + box_w / 2, y1 + box_h)
        ax.add_patch(FancyArrowPatch(a, b, **arrow))
    if cyclical:
        (xl, yl, _), (xf, yf, _) = spots[-1], spots[0]
        ax.add_patch(FancyArrowPatch((xl + box_w / 2, yl + box_h), (xf + box_w / 2, yf), linestyle=(0, (4, 3)), **arrow))
        ax.text(xl + box_w / 2 + 0.16, (yl + box_h + yf) / 2, "cycle repeats", va="center", fontsize=12, style="italic", color=MUTED)
    fig.savefig(out)


def table(spec, out):
    t = spec["table"]
    heads, names, rows = t["column_headers"], t["row_headers"], t["rows"]
    if len(heads) == len(rows[0]) + 1:
        corner, heads = heads[0], heads[1:]
    else:
        corner = (spec.get("x_axis") or {}).get("label") or ""
    probe = plt.figure(figsize=(10, 5), dpi=DPI)
    first = max(text_width(probe, n, 15, "bold") for n in [*names, corner]) + 0.5
    col = max(1.9, min(2.6, max(max(text_width(probe, w, 15, "bold") for w in h.split()) for h in heads) + 0.5))
    wrapped = [wrap_to(probe, h, col - 0.3, 15, "bold") for h in heads]
    plt.close(probe)
    head_h, row_h, margin = 0.32 + 0.27 * max(map(len, wrapped)), 0.56, 0.4
    note = spec.get("source_caption") or ""
    total = first + col * len(heads)
    width = max(total + 2 * margin, 9.0)
    probe = plt.figure(figsize=(width, 5), dpi=DPI)
    width = max(width, text_width(probe, spec["title"], 20, "bold") + 0.8)
    plt.close(probe)
    left = (width - total) / 2
    height = 0.85 + head_h + row_h * len(rows) + (0.75 if note else 0.4)
    fig, ax = canvas(width, height, spec["title"])
    top = height - 0.8
    edges = [left, *[left + first + col * i for i in range(len(heads) + 1)]]
    ax.add_patch(Rectangle((left, top - head_h), total, head_h, fc="#e4ebf3", ec="none"))
    for c, words in enumerate([[corner], *wrapped]):
        x = left + 0.2 if c == 0 else (edges[c] + edges[c + 1]) / 2
        ax.text(x, top - head_h / 2, "\n".join(words), ha="left" if c == 0 else "center", va="center", fontsize=15, fontweight="bold", color=INK, linespacing=1.2)
    for r, (name, cells) in enumerate(zip(names, rows)):
        y = top - head_h - row_h * (r + 0.5)
        ax.text(left + 0.2, y, name, va="center", fontsize=15, fontweight="bold", color=INK)
        for c, cell in enumerate(cells):
            ax.text((edges[c + 1] + edges[c + 2]) / 2, y, str(cell), ha="center", va="center", fontsize=15, color=INK)
    bottom = top - head_h - row_h * len(rows)
    for x in edges:
        ax.plot([x, x], [bottom, top], color=MUTED, lw=1.1)
    for y in [top, *[top - head_h - row_h * i for i in range(len(rows) + 1)]]:
        ax.plot([left, left + total], [y, y], color=MUTED, lw=1.1)
    if note:
        ax.text(left, bottom - 0.32, note, fontsize=12, color=MUTED, va="center")
    fig.savefig(out)


def unit_label(axis):
    label, unit = axis.get("label") or "", axis.get("unit") or ""
    return label if not unit or unit.lower() in label.lower() else f"{label} ({unit})"


def plot(ax, spec, small=False):
    kind, series = spec["chart_type"], spec["series"]
    if kind == "pie_chart":
        values = [s["values"][0] for s in series]
        wedges, _ = ax.pie(values, startangle=90, counterclock=False, colors=COLOURS, wedgeprops=dict(ec="white", lw=2))
        angle = 90.0
        for v in values:
            mid = math.radians(angle - 180 * v / sum(values))
            angle -= 360 * v / sum(values)
            ax.text(0.72 * math.cos(mid), 0.72 * math.sin(mid), f"{v:g}%", ha="center", va="center", color="white", fontsize=13 if small else 16, fontweight="bold")
        ax.legend(wedges, [s["name"] for s in series], loc="center left", bbox_to_anchor=(1.0, 0.5), frameon=False, fontsize=13 if small else 15)
        return
    cats = [str(c) for c in spec["x_axis"]["categories"]]
    y = spec["y_axis"]
    if kind == "line_graph":
        years = [float(c) for c in cats] if all(c.isdigit() for c in cats) else list(range(len(cats)))
        for i, s in enumerate(series):
            ax.plot(years, s["values"], color=COLOURS[i], marker=MARKS[i], ms=8, lw=2.6, label=s["name"], clip_on=False, zorder=3)
        ax.set_xticks(years, cats)
        low = y.get("min_value") or 0
    else:
        n, w = len(series), 0.78 / len(series)
        for i, s in enumerate(series):
            ax.bar([c + (i - (n - 1) / 2) * w for c in range(len(cats))], s["values"], w, color=COLOURS[i], hatch=HATCH[i], ec="white", lw=0.8, label=s["name"], zorder=3)
        crowded = len(cats) > 6
        ax.set_xticks(range(len(cats)), ["\n".join(textwrap.wrap(c, 11 if crowded else 14, break_long_words=False)) for c in cats],
                      fontsize=11.5 if crowded else None)
        low = 0  # A bar's length is its value.
    peak = max(v for s in series for v in s["values"])
    high = y.get("max_value") or 0
    ax.set_ylim(low, max(high, peak) if high >= peak else peak * 1.08)
    ax.set_ylabel(unit_label(y), labelpad=10)
    ax.set_xlabel(spec["x_axis"].get("label") or "", labelpad=8)
    ax.grid(axis="y", color="#d5dae1", ls="--", lw=0.9, zorder=0)
    ax.spines[["top", "right"]].set_visible(False)
    ax.yaxis.set_major_formatter(matplotlib.ticker.FuncFormatter(lambda v, _: f"{v:,.0f}" if float(v).is_integer() else f"{v:g}"))
    if len(series) > 1:
        # Above the plot, so it can never cover the data.
        columns = min(len(series), 2 if small else 4)
        ax.legend(loc="lower left", bbox_to_anchor=(0, 1.0), ncol=columns, frameon=False, fontsize=12.5 if small else 14.5, borderaxespad=0.2, columnspacing=1.6)


def chart(spec, out):
    fig, ax = plt.subplots(figsize=(11, 6.9), dpi=DPI)
    fig.suptitle(spec["title"], fontsize=20, fontweight="bold", color=INK, y=0.97)
    plot(ax, spec)
    fig.tight_layout(rect=(0, 0, 1, 0.96))
    fig.savefig(out, bbox_inches="tight", pad_inches=0.3)


def panels(spec, out):
    fig, axes = plt.subplots(1, len(spec["panels"]), figsize=(13.5, 7), dpi=DPI)
    fig.suptitle(spec["title"], fontsize=20, fontweight="bold", color=INK, y=0.975)
    for ax, panel in zip(axes, spec["panels"]):
        rows = -(-len(panel["series"]) // 2) if panel["chart_type"] != "pie_chart" and len(panel["series"]) > 1 else 0
        ax.set_title("\n".join(textwrap.wrap(panel["title"], 40)), fontsize=16, fontweight="bold", color=INK, pad=10 + 21 * rows)
        plot(ax, panel, small=True)
    fig.tight_layout(rect=(0, 0, 1, 0.96), w_pad=3.5)
    fig.savefig(out)


FILL = {"river": "#b9dcea", "sea": "#cbe6f0", "road": "#c9ced6", "beach": "#f3ecc6", "park": "#d3e7c2", "field": "#ebdfb0", "woodland": "#aed29d", "path": "#e2d3b3", "parking": "#dde1ea", "building": "#f6e4cd"}
BELOW = ("sea", "river", "beach", "road", "field", "woodland", "park", "path")


# Saved positions where two things overlapped: title -> {label: changes}.
MOVED = {
    "Development of Portsea Seaside Resort": {"Hotel Car Park": {"x": 19, "width": 18}, "Fishing Pier": {"y": 85, "height": 10}, "Restaurant": {"y": 85, "height": 6}, "Shops": {"x": 59, "width": 22}},
    "Redevelopment of Portside Waterfront": {"Shops": {"y": 24}, "Restaurants": {"y": 24}, "Apartments": {"y": 47}, "Park": {"y": 42}},
}


def maps(spec, out):
    data = spec["map_spec"]
    moved = MOVED.get(spec["title"], {})
    for f in [*data.get("shared_features", []), *(f for p in data["panels"] for f in p["features"])]:
        f.update(moved.get(f["label"], {}))
        if f["label"].lower() in FILL:
            f["kind"] = f["label"].lower()
    compass = any(f["kind"] == "river" for f in data.get("shared_features", []))
    side, gap, margin = 6.3, 0.45, 0.35
    width, height = 2 * side + gap + 2 * margin, side + 1.75
    fig, ax = canvas(width, height, spec["title"])
    for p, panel in enumerate(data["panels"]):
        ox, oy = margin + p * (side + gap), 0.3
        ax.text(ox + side / 2, oy + side + 0.3, panel["period_label"], ha="center", va="center", fontsize=17, fontweight="bold", color=INK)
        ax.add_patch(Rectangle((ox, oy), side, side, fc="#fbfaf6", ec=INK, lw=1.5))
        things = sorted([*data.get("shared_features", []), *panel["features"]], key=lambda f: (BELOW.index(f["kind"]) if f["kind"] in BELOW else 9, -f["width"] * f["height"]))
        solid = [f for f in things if f["kind"] not in BELOW]
        for f in things:
            x0, x1 = max(0, f["x"] - f["width"] / 2), min(100, f["x"] + f["width"] / 2)
            y0, y1 = max(0, f["y"] - f["height"] / 2), min(100, f["y"] + f["height"] / 2)
            s = side / 100
            ax.add_patch(Rectangle((ox + x0 * s, oy + y0 * s), (x1 - x0) * s, (y1 - y0) * s, fc=FILL.get(f["kind"], "#e8dccb"), ec=MUTED if f["kind"] in BELOW else INK, lw=1.0 if f["kind"] in BELOW else 1.3))
            w, h = (x1 - x0) * s, (y1 - y0) * s
            lines = wrap_to(fig, f["label"], max(w - 0.12, 0.2), 12.5, "bold")
            fits = max(text_width(fig, l, 12.5, "bold") for l in lines) <= w - 0.06 and len(lines) * 0.22 <= h
            cx, cy = ox + (x0 + x1) / 2 * s, oy + (y0 + y1) / 2 * s
            style = dict(fontsize=12.5, fontweight="bold", color=INK, zorder=9, linespacing=1.15)
            if f["kind"] in BELOW and w > 1.2:
                # Keep the name of a wide area clear of whatever stands on it.
                label_w = text_width(fig, f["label"], 12.5, "bold") / s
                spots = [(x0 + x1) / 2, x0 + 2 + label_w / 2, x1 - 2 - label_w / 2, *([25, 75] if x1 - x0 > 90 else [])]
                middle = (y0 + y1) / 2
                clear = [c for c in spots if not any(abs(c - b["x"]) < (label_w + b["width"]) / 2 + 1 and abs(middle - b["y"]) < b["height"] / 2 + 2 for b in solid)]
                cx = ox + (clear or spots)[0] * s
            if fits or (f["kind"] in BELOW and w > 1.2 and h >= 0.2):
                ax.text(cx, cy, "\n".join(lines) if fits else f["label"], ha="center", va="center", **style)
            else:
                ax.text(cx + w / 2 + 0.1, cy, f["label"], ha="left", va="center", bbox=dict(fc="white", ec="none", alpha=0.85, pad=1.5), **style)
        if compass:
            ax.annotate("N", (ox + side - 0.28, oy + side - 0.72 + 0.62), (ox + side - 0.28, oy + side - 0.82), ha="center", va="center", fontsize=13, fontweight="bold", color=INK, zorder=10, arrowprops=dict(arrowstyle="-|>", color=INK, lw=1.8))
    fig.savefig(out)


DRAW = {"process_diagram": process, "table": table, "map_changes": maps, "multi_panel": panels}


def main(path, out):
    spec = json.load(open(path, encoding="utf-8-sig"))
    DRAW.get(spec["chart_type"], chart)(spec, out)
    plt.close("all")


if __name__ == "__main__":
    main(sys.argv[1], sys.argv[2])
