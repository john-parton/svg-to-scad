declare module "https://esm.sh/svg-pathdata@9.0.0" {
  type MoveOrLine = { type: 2 | 16; x: number; y: number };
  type Curve = { type: 32; x: number; y: number; x1: number; y1: number; x2: number; y2: number };
  type Command = MoveOrLine | Curve | { type: 1 | 4 | 8 | 64 | 128 | 256 | 512 };
  type Transform = (command: Command) => Command | Command[];

  export class SVGPathData {
    static readonly MOVE_TO: 2;
    static readonly LINE_TO: 16;
    static readonly CURVE_TO: 32;
    constructor(path: string);
    commands: Command[];
    toAbs(): this;
    transform(transformer: Transform): this;
  }

  export const SVGPathDataTransformer: {
    NORMALIZE_ST(): Transform;
    NORMALIZE_HVZ(z: boolean, h: boolean, v: boolean, curves: boolean): Transform;
    MATRIX(a: number, b: number, c: number, d: number, e: number, f: number): Transform;
    A_TO_C(): Transform;
    QT_TO_C(): Transform;
  };
}