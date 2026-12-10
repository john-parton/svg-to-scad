# SVG to SCAD

**[Open SVG to SCAD](https://john-parton.github.io/svg-to-scad/)**

Convert SVG paths and common shapes to cubic Bézier paths or polylines for OpenSCAD and BOSL2. The JSON is a top-level array of paths. Bézier paths contain `3n + 1` control points; polylines contain ordinary points ready for `stroke()`.

Run a static server in this directory, for example `python3 -m http.server 8000`, and open `http://localhost:8000`. There is no build step. The browser loads the TypeScript compiler, SVG path parser, and fonts from CDNs, so internet access is required.

Choose an SVG, adjust the scale and Y-axis direction, and download the JSON. Coordinates are converted from 96-DPI CSS pixels to millimeters, then multiplied by Scale (default 1). The optional viewport clip trims the path centerlines to the root SVG page before scaling and flipping; it does not produce closed filled shapes along the viewport boundary.

Center is enabled by default, placing the center of the SVG page at the OpenSCAD origin regardless of where the artwork lies on the page. Disable it to retain the page's original origin.

Percentage dimensions resolve against the viewBox dimensions when present, or a 300 × 150 CSS-pixel fallback otherwise. Set explicit SVG dimensions when you need a specific physical page size.

## OpenSCAD Example

The app loads the [flattened Penrose tiling](examples/penrose.svg) as an example. Download its `penrose.json` and import it in OpenSCAD:

```openscad
include <BOSL2/std.scad>
paths = import("penrose.json");
for (path = paths)
	stroke(bezpath_curve(path), width=0.1,
		   closed=approx(path[0], path[len(path)-1]));
```

The JSON stores closed paths with matching first and last points. `bezpath_curve()` removes the duplicate endpoint while sampling, so the example checks the original Bézier path and passes the result to `stroke()`. This draws the closing edge for closed paths without connecting the ends of open paths. Viewport clipping can turn a closed path into open pieces; they should remain open. An open SVG path that happens to end where it starts is indistinguishable from a closed one in the exported JSON.

For polyline exports, pass each `path` directly to `stroke()` instead of calling `bezpath_curve()`. Straight segments remain straight, while curves are subdivided to the selected tolerance in output millimeters, after scaling. Lower tolerance values produce more points. SVG arcs are approximated as Bézier curves before this step, so the tolerance does not include that earlier approximation. The page's Usage snippet follows the selected format.

The Penrose example is adapted from [Penrose Tiling (Rhombi)](<https://commons.wikimedia.org/wiki/File:Penrose_Tiling_(Rhombi).svg>) by Inductiveload, released into the public domain. The example was flattened in Inkscape to replace `<use>` elements with paths.

This initial version supports paths, lines, polylines, polygons, rectangles, circles, and ellipses, including their SVG transforms. It does not expand `<use>` instances, outline text, or apply SVG clip paths and masks. Convert text and instances to paths before exporting. Nested SVG viewport clipping, CSS stylesheets, and fill/stroke rendering are not applied. The SVG preview shows the original file, not the converted output.

Run the clipping tests with Node.js 24: `node --test clipping.test.mjs`.

## GitHub Pages

Push the repository to GitHub and select **Settings > Pages > Build and deployment > Source > GitHub Actions**. The Pages workflow deploys pushes to `main` and can also be run manually. No build step is required.

## License

[0BSD](LICENSE)
