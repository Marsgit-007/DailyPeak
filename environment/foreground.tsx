import { seededRandom } from "./terrain";

const pine = "M0 -108 8 -84 5 -85 17 -62 11 -65 24 -40 17 -42 30 -16 21 -19 36 -4 4 -6 4 4 -4 4 -4 -6 -31 -4 -23 -17 -28 -15 -17 -40 -22 -38 -12 -64 -17 -62 -6 -88 -9 -85Z";
const branch = "M-2 1 0 -46 3 -42 9 -54 11 -53 5 -36 17 -38 18 -35 4 -28 3 -17 20 -27 22 -25 3 -10 3 1Z";
const grass = "M-14 1Q-15 -12 -25 -19Q-13 -17 -7 -8Q-10 -31 -20 -41Q-7 -37 -1 -12Q-2 -29 2 -50Q8 -39 5 -13Q12 -31 27 -35Q17 -24 13 -8Q21 -19 31 -15Q23 -9 22 1Z";

export function Foreground({ seed, aspect, portrait, ridge }: { seed: string; aspect: number; portrait: number; ridge: number }) {
  const random = seededRandom(`${seed}/fore-edge/v1`);
  const sideScale = (1 + portrait * 0.11) / Math.max(0.58, Math.min(1.5, aspect));
  const y = 915 - portrait * 9;
  return <g data-foreground="" pointerEvents="none" fill={`color-mix(in srgb, var(--trees-${ridge}) 81%, #24343f)`}>
    <path d="M-50 894 30 879 63 884 81 896 119 901 154 932 197 943 222 967 280 1010H-50Z" />
    <path d="M1050 862 1007 870 980 879 949 883 929 901 894 907 863 928 821 956 776 1015H1050Z" />
    <path d="M-20 897 30 879 64 884 82 898 49 893 10 900 -5 918Z M1040 869 982 879 948 885 927 902 899 909 942 905 982 890Z"
      fill="#d7c3b8" opacity="0.10" />
    {[[35, y - 31, 1.04], [85, y - 13, 0.66], [112, y - 7, 0.44], [970, y - 31, 0.83], [933, y - 12, 0.57]].map(([x, base, scale], index) => (
      <g key={x} transform={`translate(${x} ${base}) scale(${sideScale * (scale + random() * 0.12)} ${scale})`}>
        <path data-wind-anchor="pine" d={pine} style={{ transform: `skewX(var(--near-sway-${index % 3}, 0deg))` }} />
      </g>
    ))}
    {[[10, 901], [60, 892], [121, 916], [156, 943], [197, 959], [815, 971], [888, 925], [958, 892], [1004, 879]].map(([x, base], index) => (
      <g key={x} transform={`translate(${x} ${base}) scale(${sideScale * (0.33 + random() * 0.37)} ${0.34 + random() * 0.35})`}>
        <path data-wind-anchor={index % 4 === 0 ? "branch" : "grass"} d={index % 4 === 0 ? branch : grass}
          style={{ transform: `skewX(var(--grass-sway-${index % 3}, 0deg))` }} />
      </g>
    ))}
  </g>;
}
