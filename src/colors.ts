// Colors as the picture holds them: red, green, blue and straight alpha, one
// byte each, read as one number of 32 bits (little endian, as every system
// Open Record runs on).

/** Red, green and blue from 0 to 255, alpha from 0 to 1. */
export type Color = readonly [red: number, green: number, blue: number, alpha: number];

export function readColor(text: string | undefined, otherwise: Color): Color {
  const read = /^#([0-9a-f]{6})([0-9a-f]{2})?$/i.exec(text ?? "");
  if (!read) return otherwise;
  const rgb = Number.parseInt(read[1]!, 16);
  return [rgb >> 16, (rgb >> 8) & 255, rgb & 255, read[2] ? Number.parseInt(read[2], 16) / 255 : 1];
}

export function pixel(color: Color): number {
  const [red, green, blue, alpha] = color;
  const byte = (value: number) => Math.max(0, Math.min(255, Math.round(value)));
  return (byte(red) | (byte(green) << 8) | (byte(blue) << 16) | (byte(alpha * 255) << 24)) >>> 0;
}

/**
 * `back` with each color of `over` on a share of the pixel that no other one
 * has. A pixel of no color keeps the first one's red, green and blue: a scene
 * that shrinks the picture mixes them with those beside.
 */
export function mixed(back: Color, over: readonly (readonly [Color, number])[]): Color {
  let rest = 1;
  const sum = [0, 0, 0];
  let alpha = 0;
  const add = (color: Color, weight: number) => {
    for (let at = 0; at < 3; at += 1) sum[at]! += color[at]! * weight;
    alpha += weight;
  };
  for (const [color, share] of over) {
    add(color, color[3] * share);
    rest -= color[3] * share;
  }
  add(back, back[3] * Math.max(0, rest));
  if (alpha <= 0) {
    const [red, green, blue] = over[0]?.[0] ?? back;
    return [red, green, blue, 0];
  }
  return [sum[0]! / alpha, sum[1]! / alpha, sum[2]! / alpha, Math.min(1, alpha)];
}
