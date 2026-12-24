// Stroke-only numerals, in the manner of vector arcade monitors.
// Each glyph is a list of polylines on a 4 x 6 grid.

const GLYPHS: Record<string, number[][]> = {
  '0': [[1, 0, 3, 0, 4, 1, 4, 5, 3, 6, 1, 6, 0, 5, 0, 1, 1, 0]],
  '1': [[1, 1, 2, 0, 2, 6], [1, 6, 3, 6]],
  '2': [[0, 1, 1, 0, 3, 0, 4, 1, 4, 2, 0, 6, 4, 6]],
  '3': [[0, 0, 4, 0, 2, 2.4, 3, 2.4, 4, 3.4, 4, 5, 3, 6, 1, 6, 0, 5]],
  '4': [[3, 6, 3, 0, 0, 4, 4, 4]],
  '5': [[4, 0, 0, 0, 0, 2.5, 3, 2.5, 4, 3.5, 4, 5, 3, 6, 0, 6]],
  '6': [[3.5, 0, 1.5, 0, 0, 2, 0, 5, 1, 6, 3, 6, 4, 5, 4, 3.5, 3, 2.6, 0, 2.6]],
  '7': [[0, 0, 4, 0, 1.5, 6]],
  '8': [[1, 2.8, 0, 2, 0, 1, 1, 0, 3, 0, 4, 1, 4, 2, 3, 2.8, 1, 2.8, 0, 3.8, 0, 5, 1, 6, 3, 6, 4, 5, 4, 3.8, 3, 2.8]],
  '9': [[0.5, 6, 2.5, 6, 4, 4, 4, 1, 3, 0, 1, 0, 0, 1, 0, 2.5, 1, 3.4, 4, 3.4]],
  '+': [[2, 1.5, 2, 4.5], [0.5, 3, 3.5, 3]],
  '×': [[0.6, 2.2, 3.4, 5], [3.4, 2.2, 0.6, 5]],
};

const ADVANCE = 5.6;

/** Width of `text` relative to its height. */
export const textAspect = (text: string) => (text.length * ADVANCE - (ADVANCE - 4)) / 6;

export function strokeText(ctx: CanvasRenderingContext2D, text: string, cx: number, cy: number, height: number) {
  const s = height / 6;
  let x = cx - (textAspect(text) * height) / 2;
  const y = cy - height / 2;
  ctx.beginPath();
  for (const char of text) {
    for (const line of GLYPHS[char] ?? []) {
      ctx.moveTo(x + line[0] * s, y + line[1] * s);
      for (let i = 2; i < line.length; i += 2) ctx.lineTo(x + line[i] * s, y + line[i + 1] * s);
    }
    x += ADVANCE * s;
  }
  ctx.stroke();
}
