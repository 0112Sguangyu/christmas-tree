export const handMotion = { enabled: true, x: 0, y: 0, vx: 0, vy: 0, time: -Infinity };

export function resetHandMotion() {
    handMotion.vx = handMotion.vy = 0;
    handMotion.time = -Infinity;
}

export function sampleHandMotion(x, y, time) {
    const dt = (time - handMotion.time) / 1000;
    // Match the mirrored camera preview and WebGL's upward-positive coordinates.
    x = 1 - 2 * x;
    y = 1 - 2 * y;
    handMotion.time = time;
    if (dt <= 0 || dt > .22) {
        handMotion.x = x;
        handMotion.y = y;
        handMotion.vx = handMotion.vy = 0;
        return;
    }
    const follow = 1 - Math.exp(-dt / .045);
    const dx = (x - handMotion.x) * follow;
    const dy = (y - handMotion.y) * follow;
    handMotion.x += dx;
    handMotion.y += dy;
    const smooth = 1 - Math.exp(-dt / .065);
    handMotion.vx += (dx / dt - handMotion.vx) * smooth;
    handMotion.vy += (dy / dt - handMotion.vy) * smooth;
}
