import { VIEW } from './config.js';

export function canvasPoint(canvas, event) {
  const rect = canvas.getBoundingClientRect();
  return {
    x: (event.clientX - rect.left) * VIEW.width / rect.width,
    y: (event.clientY - rect.top) * VIEW.height / rect.height,
  };
}

export function attachInput(canvas, handlers) {
  let lastPoint = null;
  let lastTime = performance.now();

  canvas.addEventListener('pointermove', (event) => {
    const point = canvasPoint(canvas, event);
    const now = performance.now();
    const dt = Math.max(1, now - lastTime) / 1000;
    const velocity = lastPoint ? Math.hypot(point.x - lastPoint.x, point.y - lastPoint.y) / dt : 0;
    handlers.pointerMove(point, velocity, event);
    lastPoint = point;
    lastTime = now;
  });
  canvas.addEventListener('pointerdown', (event) => {
    canvas.setPointerCapture?.(event.pointerId);
    handlers.pointerDown(canvasPoint(canvas, event), event);
  });
  canvas.addEventListener('pointerup', (event) => handlers.pointerUp(canvasPoint(canvas, event), event));
  canvas.addEventListener('pointercancel', (event) => handlers.pointerUp(canvasPoint(canvas, event), event));
  window.addEventListener('keydown', (event) => handlers.keyDown(event));
  window.addEventListener('keyup', (event) => handlers.keyUp(event));
}

export function pointInRect(point, rect) {
  return point.x >= rect.x && point.x <= rect.x + rect.w && point.y >= rect.y && point.y <= rect.y + rect.h;
}
