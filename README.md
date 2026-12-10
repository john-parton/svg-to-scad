# SVG to SCAD

Convert SVG paths and common shapes to cubic Bezier paths for OpenSCAD and BOSL2. The JSON is a top-level array of paths; each path has `3n + 1` control points.

Run a static server in this directory, for example `python3 -m http.server 8000`, and open `http://localhost:8000`. There is no build step. The browser loads the TypeScript compiler, SVG path parser, and fonts from CDNs, so internet access is required.

Choose an SVG, adjust the scale and Y-axis direction, and download the JSON. Scale defaults to 1 (CSS pixels); use `0.2645833333333333` to convert 96-DPI CSS pixels to millimeters. The optional viewport clip trims the path centerlines to the root SVG page before scaling and flipping; it does not produce closed filled shapes along the viewport boundary.

Percentage dimensions resolve against a 300 × 150 CSS-pixel viewport, since a standalone SVG with percentage dimensions does not specify a physical page size. Set explicit SVG dimensions when you need a specific viewport.

```openscad
include <BOSL2/std.scad>
paths = import("drawing.json");
for (path = paths) stroke(bezpath_curve(path), width=0.1);
```

This initial version supports paths, lines, polylines, polygons, rectangles, circles, and ellipses, including their SVG transforms. It does not expand `<use>` instances, outline text, or apply SVG clip paths and masks. Convert text and instances to paths before exporting. Nested SVG viewport clipping, CSS stylesheets, and fill/stroke rendering are not applied. The SVG preview shows the original file, not the converted output.

Run the clipping tests with Node.js 24: `node --test clipping.test.mjs`.
