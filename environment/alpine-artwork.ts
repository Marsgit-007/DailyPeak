import { seededRandom } from "./terrain";
import { groundPoint as coordinate, terrainCurve as curve } from "./mountain-ground";
import type { AlpineTreatment, LocalObject, MountainSpec, Point } from "./main-mountain";

type Treatment = Exclude<AlpineTreatment, "original">;
type ProfilePoint = readonly [x: number, elevation: number];

const profiles = {
  soft: {
    west: [[-.65, .015], [-.54, .15], [-.47, .24], [-.35, .28], [-.27, .37], [-.25, .48], [-.18, .60],
      [-.16, .73], [-.08, .81], [-.012, .94]],
    east: [[.103, .965], [.17, .85], [.224, .80], [.282, .81], [.325, .76], [.38, .62], [.43, .54],
      [.49, .37], [.55, .28], [.605, .20], [.65, .015]],
    relief: .59, snow: .79, accents: 3,
  },
  sculpted: {
    west: [[-.65, .015], [-.57, .11], [-.49, .24], [-.37, .29], [-.30, .36], [-.28, .53], [-.18, .60],
      [-.145, .76], [-.057, .81], [-.032, .938]],
    east: [[.11, .962], [.15, .864], [.206, .811], [.269, .855], [.315, .813], [.353, .684],
      [.42, .608], [.466, .425], [.562, .284], [.58, .205], [.65, .015]],
    relief: .95, snow: .88, accents: 5,
  },
  monumental: {
    west: [[-.65, .015], [-.54, .12], [-.42, .22], [-.385, .31], [-.29, .35], [-.235, .51],
      [-.21, .66], [-.185, .75], [-.067, .805], [-.029, .948]],
    east: [[.13, .964], [.18, .868], [.212, .824], [.268, .841], [.338, .73], [.369, .61],
      [.441, .49], [.478, .34], [.57, .232], [.65, .015]],
    relief: .59, snow: .76, accents: 1,
  },
} satisfies Record<Treatment, {
  west: ProfilePoint[]; east: ProfilePoint[]; relief: number; snow: number; accents: number;
}>;

const interpolate = (a: Point, b: Point, t: number): Point => ({
  x: a.x + (b.x - a.x) * t, elevation: a.elevation + (b.elevation - a.elevation) * t,
});

// Sample rounded corners so route containment and the rendered silhouette use the same boundary.
function roundCrest(points: Point[], radius: number) {
  const result = [points[0]];
  for (let i = 1; i < points.length - 1; i++) {
    const bend = points[i];
    const entry = interpolate(bend, points[i - 1], radius);
    const exit = interpolate(bend, points[i + 1], radius);
    for (let step = 0; step <= 5; step++) {
      const t = step / 5;
      result.push(interpolate(interpolate(entry, bend, t), interpolate(bend, exit, t), t));
    }
  }
  result.push(points[points.length - 1]);
  return result;
}

export function refineAlpine(treatment: Treatment, spec: MountainSpec, width: number, height: number,
  anchors: { base: Point; ridge: Point; summit: Point }, snowline: number) {
  const { west, east, relief, snow: snowOpacity, accents } = profiles[treatment];
  const { base, ridge, summit } = anchors;
  const random = seededRandom(`main/alpine/v1/${spec.seed.trim() || "ridge-4192"}`);
  const ruggedness = spec.ruggedness / 100;
  const roundness = (treatment === "sculpted" ? .32 : .45) - .13 * ruggedness;
  const point = ([x, elevation]: ProfilePoint): Point => ({ x: x * width, elevation: elevation * height });
  const crest = (side: ProfilePoint[]) => side.map(([x, elevation]) => point(elevation < .02
    ? [x, elevation]
    : [x + (random() - .5) * (.008 + ruggedness * .018) + (summit.x / width - .058) * elevation,
      elevation + (random() - .5) * (.005 + ruggedness * .014)]));
  const heel = [[.57, -.075], [.35, -.136], [.08, -.161], [-.23, -.14], [-.53, -.085]] as const;
  const westRim = roundCrest([...crest(west), summit], roundness);
  const eastRim = crest(east);
  const footprint = [
    ...westRim,
    ...roundCrest([summit, ...eastRim, ...heel.map(point), point(west[0])], roundness).slice(1, -1),
  ];
  const rim = [...westRim, ...roundCrest([summit, ...eastRim], roundness).slice(1)];
  const bounds = { left: -.65 * width, right: .65 * width, bottom: -.161 * height, top: height };
  const outline = `M${footprint.map(coordinate).join("L")}Z`;

  const skyward = (from: ProfilePoint[], end: ProfilePoint[], tension?: number) =>
    `${curve(from.map(point), tension)}L${end.map(point).map(coordinate).join("L")}Z`;
  const ribbon = (shape: ProfilePoint[], tension?: number) => `${curve(shape.map(point), tension)}Z`;
  const peakX = summit.x / width;
  const mainRib = [
    [peakX, 1], [peakX + .02, .917], [peakX + .011, .879], [peakX + .030, .815],
    [peakX + .035, .713], [peakX + .016, .662], [peakX + .07, .51], [peakX + .049, .39], [peakX + .122, .27],
    [.29, .09], [.42, -.21],
  ] satisfies ProfilePoint[];
  const eastRib = [
    [.279, .85], [.287, .738], [.256, .65], [.31, .566], [.34, .49], [.40, .403], [.436, .263], [.59, -.21],
  ] satisfies ProfilePoint[];
  const westRib = [
    [-.055, .91], [-.09, .797], [-.146, .735], [-.124, .615], [-.198, .49], [-.225, .38], [-.35, .27], [-.48, .145], [-.56, -.21],
  ] satisfies ProfilePoint[];
  const ridgeX = ridge.x / width;
  const ridgeY = ridge.elevation / height;
  const ledge = ribbon([
    [ridgeX - .198, ridgeY + .135], [ridgeX - .138, ridgeY + .052], [ridgeX - .064, ridgeY + .018],
    [ridgeX + .019, ridgeY + .015], [ridgeX + .065, ridgeY + .027], [ridgeX + .097, ridgeY + .024],
    [ridgeX + .155, ridgeY - .01], [ridgeX + .231, ridgeY - .037], [ridgeX + .208, ridgeY - .104],
    [ridgeX + .087, ridgeY - .041], [ridgeX + .043, ridgeY - .03], [ridgeX - .012, ridgeY - .028],
    [ridgeX - .095, ridgeY - .009], [ridgeX - .155, ridgeY + .052], [ridgeX - .198, ridgeY + .135],
  ], .115);
  const seams: ProfilePoint[][] = [
    [[.16,.796],[.143,.71],[.224,.57],[.24,.48],[.186,.55],[.14,.631],[.127,.703],[.16,.796]],
    [[-.08,.784],[-.089,.68],[-.153,.574],[-.178,.441],[-.183,.539],[-.118,.68],[-.08,.784]],
    [[.414,.465],[.445,.385],[.453,.313],[.399,.221],[.42,.311],[.422,.397],[.414,.465]],
    [[.111,.923],[.137,.846],[.184,.77],[.184,.797],[.148,.866],[.111,.923]],
    [[-.30,.415],[-.282,.32],[-.386,.229],[-.368,.27],[-.313,.317],[-.30,.415]],
  ];
  const details = seams.slice(0, Math.round(accents * spec.complexity / 65)).map((shape) => ribbon(shape, .10)).join(" ");

  const coverage = spec.snow / 100;
  const fall = .29 + .81 * coverage;
  const snowEdge: ProfilePoint[] = treatment === "sculpted" ? [
    [-.8, .053], [-.142, .056], [-.098, -.012], [-.066, .047], [-.022, .08], [.013, -.022],
    [.05, -.098], [.068, -.066], [.066, -.016], [.113, .065], [.146, .054],
    [.174, -.045], [.203, -.077], [.209, .014], [.236, .058], [.267, .023], [.302, -.047], [.82, .001],
  ] : treatment === "monumental" ? [
    [-.8, .049], [-.151, .038], [-.089, .037], [-.046, .069], [.002, .018],
    [.056, -.051], [.073, -.075], [.098, -.028], [.149, .058], [.221, .044], [.278, .068], [.82, .068],
  ] : [
    [-.8, .037], [-.244, .047], [-.163, .002], [-.137, -.031], [-.122, -.009], [-.101, .043],
    [-.046, .074], [.004, .023], [.051, -.064], [.076, -.075], [.096, -.020],
    [.132, .056], [.157, .061], [.205, .013], [.231, -.051], [.259, -.037], [.296, .022], [.82, .057],
  ];
  const snow = coverage > 0 ? skyward(snowEdge.map(([x, rise]) =>
    [x + (peakX - .058) * .70, Math.min(.995, snowline + rise * fall)]),
    [[.9, 1.1], [-.9, 1.1]], treatment === "sculpted" ? .085 : .12) : "";
  const drift = coverage > .38 && treatment !== "monumental" ? ribbon([
    [.154, snowline - .057], [.161, snowline - .078], [.195, snowline - .116],
    [.168, snowline - .106], [.153, snowline - .083], [.154, snowline - .057],
  ], .08) : "";
  const snowRib = ribbon([
    [peakX + .015, .948], [peakX + .051, .888], [peakX + .067, .834], [peakX + .118, .77],
    [peakX + .061, .801], [peakX + .029, .859], [peakX + .036, .89], [peakX + .015, .948],
  ], .09);

  const objects: LocalObject[] = [{
    kind: "shelter", point: { x: base.x - 10, elevation: base.elevation + 2 }, size: 17, flip: 1, band: 0,
  }];
  const local = (anchor: Point, kind: LocalObject["kind"], x: number, elevation: number, size: number, band: number) => ({
    kind, point: { x: anchor.x + x * width, elevation: anchor.elevation + elevation * height }, size, flip: x < 0 ? -1 : 1, band,
  });
  objects.push(local(base, "rock", -.029, -.011, 8, 0), local(base, "rock", .028, -.025, 11, 0),
    local(ridge, "rock", -.028, -.012, 11, 0), local(ridge, "rock", .034, -.007, 7, 0));
  const groves = [[-.106,.014],[.103,-.012],[-.161,-.027],[.155,.035],[.226,.054]] as const;
  for (const [x, y] of groves) {
    for (let i = 0; i < 7; i++) {
      const step = (random() - .5) * .084;
      const drop = random() * .035;
      const size = 10 + random() * 21;
      const density = random();
      if (density < spec.vegetation / 100) objects.push(local(base, i < 5 ? "pine" : "grass",
        x + step, y - drop, i < 5 ? size : size * .44, i % 3));
    }
  }
  objects.sort((a, b) => b.point.elevation - a.point.elevation);
  return {
    outline, footprint, rim, bounds, objects, relief, snowOpacity, ledge, details,
    westFace: skyward(westRib, [[-.83, -.21], [-.80, 1.09], [peakX, 1.04]]),
    eastFace: skyward(mainRib, [[.85, -.21], [.85, 1.10], [peakX, 1.1]]),
    shoulder: skyward(eastRib, [[.85, -.21], [.85, .91], [.30, .91]]),
    snow, drift, snowRib,
    snowFloor: snow ? (snowline - Math.max(.098 * fall, drift ? .116 : 0)) * height : Infinity,
  };
}
