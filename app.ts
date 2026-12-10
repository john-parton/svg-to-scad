import {
  SVGPathData,
  SVGPathDataTransformer as Transformer,
} from "https://esm.sh/svg-pathdata@9.0.0";
import {
  clipPath,
  flattenPath,
  type CubicPath,
  type Point,
} from "./clipping.ts";

const fileInput = document.querySelector<HTMLInputElement>("#file")!;
const scaleInput = document.querySelector<HTMLInputElement>("#scale")!;
const flipInput = document.querySelector<HTMLInputElement>("#flip")!;
const centerInput = document.querySelector<HTMLInputElement>("#center")!;
const clipInput = document.querySelector<HTMLInputElement>("#clip")!;
const formatInputs = document.querySelectorAll<HTMLInputElement>(
  'input[name="format"]',
);
const toleranceInput = document.querySelector<HTMLInputElement>("#tolerance")!;
const toleranceSetting =
  document.querySelector<HTMLElement>("#tolerance-setting")!;
const output = document.querySelector<HTMLTextAreaElement>("#output")!;
const status = document.querySelector<HTMLElement>("#status")!;
const download = document.querySelector<HTMLButtonElement>("#download")!;
const image = document.querySelector<HTMLImageElement>("#image")!;
let source = "";
let filename = "";
let previewURL = "";
let loadSequence = 0;

function shapePath(element: SVGGeometryElement): string | null {
  const number = (name: string, fallback = 0) => {
    const property = (element as unknown as Record<string, SVGAnimatedLength>)[
      name
    ];
    return property?.baseVal?.value ?? fallback;
  };
  switch (element.localName) {
    case "path":
      return element.getAttribute("d");
    case "line":
      return `M${number("x1")} ${number("y1")} L${number("x2")} ${number("y2")}`;
    case "polyline":
    case "polygon": {
      const points = element.getAttribute("points")?.trim();
      return points
        ? `M${points}${element.localName === "polygon" ? " Z" : ""}`
        : null;
    }
    case "rect": {
      const x = number("x"),
        y = number("y"),
        width = number("width"),
        height = number("height");
      if (width <= 0 || height <= 0) return null;
      const rx = Math.min(
        element.hasAttribute("rx") ? number("rx") : number("ry"),
        width / 2,
      );
      const ry = Math.min(
        element.hasAttribute("ry") ? number("ry") : number("rx"),
        height / 2,
      );
      if (!rx || !ry) return `M${x} ${y}h${width}v${height}h${-width}z`;
      return `M${x + rx} ${y}H${x + width - rx}A${rx} ${ry} 0 0 1 ${x + width} ${y + ry}V${y + height - ry}A${rx} ${ry} 0 0 1 ${x + width - rx} ${y + height}H${x + rx}A${rx} ${ry} 0 0 1 ${x} ${y + height - ry}V${y + ry}A${rx} ${ry} 0 0 1 ${x + rx} ${y}Z`;
    }
    case "circle":
    case "ellipse": {
      const cx = number("cx"),
        cy = number("cy");
      const rx = number(element.localName === "circle" ? "r" : "rx");
      const ry = number(element.localName === "circle" ? "r" : "ry");
      return rx > 0 && ry > 0
        ? `M${cx - rx} ${cy}A${rx} ${ry} 0 1 0 ${cx + rx} ${cy}A${rx} ${ry} 0 1 0 ${cx - rx} ${cy}Z`
        : null;
    }
    default:
      return null;
  }
}

function convert(
  text: string,
  scale: number,
  flip: boolean,
  clip: boolean,
  center: boolean,
) {
  const documentNode = new DOMParser().parseFromString(text, "image/svg+xml");
  const root = documentNode.documentElement;
  if (root.localName !== "svg" || documentNode.querySelector("parsererror"))
    throw new Error("This file is not a valid SVG.");
  root
    .querySelectorAll("script, foreignObject, iframe, image, style, link")
    .forEach((element) => element.remove());
  for (const element of [root, ...root.querySelectorAll("*")]) {
    for (const attribute of [...element.attributes]) {
      if (
        /^on/i.test(attribute.name) ||
        (attribute.localName === "href" && !attribute.value.startsWith("#"))
      )
        element.removeAttributeNode(attribute);
    }
  }
  const host = document.createElement("div");
  host.style.cssText =
    "position:fixed;left:-10000px;top:0;width:300px;height:150px;visibility:hidden;overflow:hidden";
  const svg = document.importNode(root, true) as unknown as SVGSVGElement;
  const viewBox = svg.viewBox.baseVal;
  if (viewBox.width > 0 && viewBox.height > 0) {
    host.style.width = `${viewBox.width}px`;
    host.style.height = `${viewBox.height}px`;
  }
  host.append(svg);
  document.body.append(host);
  try {
    const width = svg.width.baseVal.value;
    const height = svg.height.baseVal.value;
    if (!(width > 0 && height > 0))
      throw new Error(
        "The SVG viewport must have a positive width and height.",
      );
    const paths: CubicPath[] = [];
    const warnings = new Set<string>();
    if (svg.querySelector("use"))
      warnings.add("SVG <use> instances are not yet supported");
    if (svg.querySelector("text"))
      warnings.add("Text must be converted to paths");
    if (svg.querySelector("clipPath, mask"))
      warnings.add("SVG clip paths and masks are not applied");
    for (const element of svg.querySelectorAll<SVGGeometryElement>(
      "path, line, polyline, polygon, rect, circle, ellipse",
    )) {
      if (
        element.closest("defs, clipPath, mask, symbol, marker, pattern") ||
        getComputedStyle(element).display === "none"
      )
        continue;
      const data = shapePath(element);
      const matrix = element.getCTM();
      if (!data || !matrix) continue;
      const commands = new SVGPathData(data)
        .toAbs()
        .transform(Transformer.NORMALIZE_ST())
        .transform(Transformer.NORMALIZE_HVZ(true, true, true, false))
        .transform(
          Transformer.MATRIX(
            matrix.a,
            matrix.b,
            matrix.c,
            matrix.d,
            matrix.e,
            matrix.f,
          ),
        )
        .transform(Transformer.A_TO_C())
        .transform(Transformer.QT_TO_C()).commands;
      let current: CubicPath = [];
      const flush = () => {
        if (current.length > 1) paths.push(current);
        current = [];
      };
      for (const command of commands) {
        if (command.type === SVGPathData.MOVE_TO) {
          flush();
          current = [[command.x, command.y]];
        } else if (command.type === SVGPathData.LINE_TO) {
          const start = current[current.length - 1];
          const end: Point = [command.x, command.y];
          if (start[0] === end[0] && start[1] === end[1]) continue;
          current.push(
            [
              start[0] + (end[0] - start[0]) / 3,
              start[1] + (end[1] - start[1]) / 3,
            ],
            [
              start[0] + (2 * (end[0] - start[0])) / 3,
              start[1] + (2 * (end[1] - start[1])) / 3,
            ],
            end,
          );
        } else if (command.type === SVGPathData.CURVE_TO) {
          current.push(
            [command.x1, command.y1],
            [command.x2, command.y2],
            [command.x, command.y],
          );
        }
      }
      flush();
    }
    const clipped = clip
      ? paths.flatMap((path) => clipPath(path, { width, height }))
      : paths;
    const outputScale = (scale * 25.4) / 96;
    return {
      paths: clipped.map((path) =>
        path.map(
          ([x, y]): Point => [
            (x - (center ? width / 2 : 0)) * outputScale,
            (y - (center ? height / 2 : 0)) * (flip ? -1 : 1) * outputScale,
          ],
        ),
      ),
      width: width * outputScale,
      height: height * outputScale,
      warnings: [...warnings],
    };
  } finally {
    host.remove();
  }
}

function update() {
  const polyline =
    document.querySelector<HTMLInputElement>('input[name="format"]:checked')!
      .value === "polyline";
  toleranceSetting.hidden = !polyline;
  const usageFilename = JSON.stringify(`${filename || "penrose"}.json`);
  const sampledPath = polyline ? "path" : "bezpath_curve(path)";
  document.querySelector("#usage-code")!.textContent = `include <BOSL2/std.scad>
paths = import(${usageFilename});
for (path = paths)
    stroke(${sampledPath}, width=0.1,
           closed=approx(path[0], path[len(path)-1]));`;
  output.value = "";
  download.disabled = true;
  document.querySelector("#path-count")!.textContent = "0 PATHS";
  document.querySelector("#viewport")!.textContent = "—";
  if (!source) return;
  try {
    const scale = Number(scaleInput.value);
    if (!Number.isFinite(scale) || scale <= 0)
      throw new Error("Scale must be a positive finite number.");
    const tolerance = Number(toleranceInput.value);
    if (polyline && (!Number.isFinite(tolerance) || tolerance <= 0))
      throw new Error("Polyline tolerance must be a positive finite number.");
    const result = convert(
      source,
      scale,
      flipInput.checked,
      clipInput.checked,
      centerInput.checked,
    );
    output.value = JSON.stringify(
      polyline
        ? result.paths.map((path) => flattenPath(path, tolerance))
        : result.paths,
    );
    document.querySelector("#path-count")!.textContent =
      `${result.paths.length} ${result.paths.length === 1 ? "PATH" : "PATHS"}`;
    document.querySelector("#viewport")!.textContent =
      `${Number(result.width.toFixed(3))} × ${Number(result.height.toFixed(3))} MM`;
    status.textContent = result.warnings.length
      ? result.warnings.join(". ") + "."
      : "Ready to download.";
    download.disabled = false;
  } catch (error) {
    status.textContent =
      error instanceof Error ? error.message : "Unable to convert SVG.";
  }
}

async function load(file: File) {
  const sequence = ++loadSequence;
  try {
    const text = await file.text();
    if (sequence !== loadSequence) return;
    source = text;
    filename = file.name.replace(/\.svg$/i, "") || "paths";
    if (previewURL) URL.revokeObjectURL(previewURL);
    previewURL = URL.createObjectURL(
      new Blob([source], { type: "image/svg+xml" }),
    );
    image.src = previewURL;
    image.hidden = false;
    document.querySelector<HTMLElement>(".preview-placeholder")!.hidden = true;
    document.querySelector("#source-name")!.textContent = file.name;
    document.querySelector("#file-label")!.textContent = "Choose another SVG";
    update();
  } catch (error) {
    status.textContent =
      error instanceof Error ? error.message : "Unable to read file.";
  }
}

async function loadExample() {
  const sequence = ++loadSequence;
  try {
    const response = await fetch("./examples/penrose.svg");
    if (!response.ok) throw new Error("Unable to load the example SVG.");
    const example = await response.blob();
    if (sequence !== loadSequence) return;
    await load(new File([example], "penrose.svg", { type: "image/svg+xml" }));
  } catch (error) {
    if (sequence === loadSequence)
      status.textContent =
        error instanceof Error
          ? error.message
          : "Unable to load the example SVG.";
  }
}

fileInput.addEventListener("change", () => {
  if (fileInput.files?.[0]) void load(fileInput.files[0]);
});
for (const input of [
  scaleInput,
  flipInput,
  centerInput,
  clipInput,
  toleranceInput,
  ...formatInputs,
])
  input.addEventListener("input", update);
const drop = document.querySelector<HTMLElement>(".upload")!;
drop.addEventListener("dragover", (event) => {
  event.preventDefault();
  drop.classList.add("dragging");
});
drop.addEventListener("dragleave", () => drop.classList.remove("dragging"));
drop.addEventListener("drop", (event) => {
  event.preventDefault();
  drop.classList.remove("dragging");
  if (event.dataTransfer?.files[0]) void load(event.dataTransfer.files[0]);
});
download.addEventListener("click", () => {
  const url = URL.createObjectURL(
    new Blob([output.value + "\n"], { type: "application/json" }),
  );
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = `${filename}.json`;
  anchor.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
});
void loadExample();
