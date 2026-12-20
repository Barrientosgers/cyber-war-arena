// The static background: a hexagon grid with a dark vignette. It never changes, so it is drawn
// once to an offscreen canvas (on every resize) and then just copied each frame.

export function createBackground(width: number, height: number, dpr: number): HTMLCanvasElement {
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(width * dpr);
  canvas.height = Math.round(height * dpr);
  const g = canvas.getContext('2d') as CanvasRenderingContext2D;
  g.setTransform(dpr, 0, 0, dpr, 0, 0);
  g.fillStyle = '#070B10';
  g.fillRect(0, 0, width, height);

  const radius = 16;
  const hexWidth = radius * Math.sqrt(3);
  g.strokeStyle = '#162333';
  g.lineWidth = 1;
  // One path for the whole grid and a single stroke: far cheaper than one stroke per hexagon.
  g.beginPath();
  for (let row = 0, y = 0; y < height + radius * 2; row++, y += radius * 1.5) {
    for (let x = row % 2 ? hexWidth / 2 : 0; x < width + hexWidth; x += hexWidth) {
      for (let i = 0; i < 6; i++) {
        const a = Math.PI / 6 + (i * Math.PI) / 3;
        const px = x + radius * Math.cos(a);
        const py = y + radius * Math.sin(a);
        if (i === 0) g.moveTo(px, py);
        else g.lineTo(px, py);
      }
      g.closePath();
    }
  }
  g.stroke();

  const vignette = g.createRadialGradient(
    width / 2,
    height / 2,
    Math.min(width, height) * 0.3,
    width / 2,
    height / 2,
    Math.max(width, height) * 0.75,
  );
  vignette.addColorStop(0, 'rgba(7,11,16,0)');
  vignette.addColorStop(1, 'rgba(3,5,8,.85)');
  g.fillStyle = vignette;
  g.fillRect(0, 0, width, height);
  return canvas;
}
