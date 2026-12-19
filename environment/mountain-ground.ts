import type { Point } from "./main-mountain";
import { seededRandom } from "./terrain";

export function groundPoint({ x, elevation }: Point) {
  return `${x.toFixed(2)} ${(-elevation).toFixed(2)}`;
}

export function terrainCurve(points: readonly Point[], tension = 1 / 6, continuation = false) {
  let path = continuation ? "" : `M${groundPoint(points[0])}`;
  for (let i = 0; i < points.length - 1; i++) {
    const a = points[i];
    const b = points[i + 1];
    const previous = points[i - 1] ?? a;
    const next = points[i + 2] ?? b;
    const control = (from: Point, end: Point, start: Point) => ({
      x: from.x + (end.x - start.x) * tension,
      elevation: from.elevation + (end.elevation - start.elevation) * tension,
    });
    path += `C${groundPoint(control(a, b, previous))} ${groundPoint(control(b, a, next))} ${groundPoint(b)}`;
  }
  return path;
}

type Coordinate = readonly [x: number, elevation: number];

const between = (a: Point, b: Point, weight: number): Point => ({
  x: a.x + (b.x - a.x) * weight,
  elevation: a.elevation + (b.elevation - a.elevation) * weight,
});

export function connectMountainGround(rim: readonly Point[], base: Point, width: number, height: number, seed: string) {
  const random = seededRandom(`main/foothills/v1/${seed}`);
  const point = ([x, elevation]: Coordinate): Point => ({ x: x * width, elevation: elevation * height });
  const irregular = (values: readonly Coordinate[], grain: number) =>
    values.map(([x, elevation]) => point([x, elevation + (random() - .5) * grain]));
  const floor = -height * 6;
  const westToe = rim[0];
  const eastToe = rim[rim.length - 1];
  const west = irregular([[-12, -.26], [-3.4, -.18], [-2.65, -.10], [-2, -.17], [-1.65, -.084],
    [-1.44, -.034], [-1.22, -.081], [-1.01, -.095], [-.84, -.066], [-.74, -.036]], .028);
  const east = irregular([[.77, -.065], [.91, -.104], [1.11, -.074], [1.34, -.042], [1.52, -.002],
    [1.76, -.090], [2.18, -.14], [2.64, -.085], [3.35, -.21], [12, -.27]], .034);
  const closeGround = `L${groundPoint({ x: east[east.length - 1].x, elevation: floor })} ${groundPoint({ x: west[0].x, elevation: floor })}Z`;
  const westSkirt = between(westToe, west[west.length - 1], .52);
  const westSlope = between(westToe, rim[1], .22);
  const eastSlope = between(eastToe, rim[rim.length - 2], .22);
  const eastSkirt = between(eastToe, east[0], .52);
  const outline = `${terrainCurve([...west, westSkirt], .115)}Q${groundPoint(westToe)} ${groundPoint(westSlope)}`
    + `L${rim.slice(1, -1).map(groundPoint).join("L")}L${groundPoint(eastSlope)}`
    + `Q${groundPoint(eastToe)} ${groundPoint(eastSkirt)}${terrainCurve([eastSkirt, ...east], .115, true)}${closeGround}`;

  // The near ridge sits below the campsite, bends through the valley and rises into the eastern foothills.
  const near = irregular([[-12, -.21], [-3, -.10], [-2.2, -.045], [-1.67, .014], [-1.29, -.045],
    [-1.02, -.068], [-.83, -.081], [-.63, -.041], [-.47, -.073], [-.32, -.116], [-.14, -.147],
    [.004, -.124], [.14, -.077], [.26, -.066], [.37, -.026], [.48, -.037], [.63, -.054],
    [.78, -.072], [1.03, -.047], [1.34, .038], [1.63, .069], [2.03, .002], [2.7, -.072], [12, -.22]], .025);
  const foreground = `${terrainCurve(near, .12)}${closeGround}`;
  const valley = irregular([[-12, -.35], [-1.54, -.28], [-1.14, -.212], [-.85, -.227], [-.64, -.265],
    [-.47, -.328], [-.24, -.369], [.03, -.423], [.29, -.411], [.59, -.455],
    [.88, -.408], [1.17, -.349], [1.43, -.335], [1.81, -.35], [12, -.38]], .016);
  const valleyFold = `${terrainCurve(valley, .15)}${closeGround}`;

  const site = base.x / width;
  const camp = base.elevation / height;
  const meadow = irregular([
    [site - .49, -.23], [site - .38, -.10], [site - .27, .012], [site - .165, .076],
    [site - .087, camp + .024], [site - .018, camp + .012], [site + .067, camp + .005],
    [site + .117, camp - .021], [site + .167, camp - .059], [site + .236, camp - .079],
    [site + .303, -.071], [site + .395, -.145], [site + .37, -.25], [site + .14, -.33],
    [site - .32, -.31], [site - .49, -.23],
  ], .012);

  const detailTop = Math.max(...near.map(({ elevation }) => elevation), ...meadow.map(({ elevation }) => elevation));
  return { outline, foreground, valleyFold, meadow: `${terrainCurve(meadow, .105)}Z`, detailTop, extent: {
    left: west[0].x, right: east[east.length - 1].x, floor,
  } };
}
