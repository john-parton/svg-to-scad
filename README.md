# SVG to SCAD

**[Open SVG to SCAD](https://john-parton.github.io/svg-to-scad/)**

Convert SVG paths and common shapes to cubic Bezier paths for OpenSCAD and BOSL2. The JSON is a top-level array of paths; each path has `3n + 1` control points.

Run a static server in this directory, for example `python3 -m http.server 8000`, and open `http://localhost:8000`. There is no build step. The browser loads the TypeScript compiler, SVG path parser, and fonts from CDNs, so internet access is required.

Choose an SVG, adjust the scale and Y-axis direction, and download the JSON. Coordinates are converted from 96-DPI CSS pixels to millimeters, then multiplied by Scale (default 1). The optional viewport clip trims the path centerlines to the root SVG page before scaling and flipping; it does not produce closed filled shapes along the viewport boundary.

Enable Center to place the center of the SVG page at the OpenSCAD origin, regardless of where the artwork lies on the page.

Percentage dimensions resolve against the viewBox dimensions when present, or a 300 × 150 CSS-pixel fallback otherwise. Set explicit SVG dimensions when you need a specific physical page size.

```openscad
include <BOSL2/std.scad>
paths = import("drawing.json");
for (path = paths)
	stroke(bezpath_curve(path), width=0.1,
		   closed=approx(path[0], path[len(path)-1]));
```

This initial version supports paths, lines, polylines, polygons, rectangles, circles, and ellipses, including their SVG transforms. It does not expand `<use>` instances, outline text, or apply SVG clip paths and masks. Convert text and instances to paths before exporting. Nested SVG viewport clipping, CSS stylesheets, and fill/stroke rendering are not applied. The SVG preview shows the original file, not the converted output.

Run the clipping tests with Node.js 24: `node --test clipping.test.mjs`.

## GitHub Pages

Push the repository to GitHub and select **Settings > Pages > Build and deployment > Source > GitHub Actions**. The Pages workflow deploys pushes to `main` and can also be run manually. No build step is required.

## License

[0BSD](LICENSE)
