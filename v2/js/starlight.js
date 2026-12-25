import { STATE } from './config.js?v=particles300k';
import { settings } from './settings.js?v=2.1';
import { trail, burst } from './effects.js?v=2.1';

export const stars = { enabled: false, owner: '', x: 0, y: 0, charge: 0, pulse: -1, message: '', squeezed: false };
let candidate = 0, previous = 0, stable = '', poseSince = 0, releaseTime = 0;

export function cancelStars() {
    stars.owner = stable = '';
    stars.squeezed = false;
    candidate = previous = 0;
    if (stars.message && STATE.mode === stars.message) STATE.mode = 'TREE';
    stars.message = '';
}

export function gather(owner, x, y) {
    if (!stars.enabled || stars.message || STATE.mode !== 'TREE' || (stars.owner && stars.owner !== owner)) return;
    if (!stars.owner) {
        stars.owner = owner;
        stars.charge = 0;
    }
    stars.x = x;
    stars.y = y;
}

export function sendStars(owner) {
    if (stars.owner !== owner) return;
    stars.owner = '';
    stars.squeezed = false;
    stars.pulse = 0;
    burst(stars.x, stars.y, 1.6);
    stars.message = settings.name ? 'NAME' : 'GREETING';
    releaseTime = performance.now();
}

export function losePalm() {
    if (stars.owner === 'palm') cancelStars();
    candidate = previous = 0;
    stable = '';
}

export function readPalm(x, y, pose, now) {
    if (stars.owner === 'pointer' || stars.message) return;
    if (now - previous > 350) losePalm();
    previous = now;
    if (pose !== stable) {
        stable = pose;
        poseSince = now;
    }
    if (!stars.owner) {
        if (pose !== 'open' || Math.hypot(x - stars.x, y - stars.y) > 35) {
            candidate = 0;
        }
        if (!candidate && pose === 'open') {
            candidate = now;
            stars.x = x; stars.y = y;
        }
        if (candidate && now - candidate >= 500) gather('palm', x, y);
        return;
    }
    gather('palm', stars.x + (x - stars.x) * .55, stars.y + (y - stars.y) * .55);
    if (now - poseSince < 110) return;
    if (pose === 'fist') stars.squeezed = true;
    if (pose === 'open' && stars.squeezed) sendStars('palm');
}

export function updateStars(dt) {
    const now = performance.now();
    if (stars.owner === 'palm' && now - previous > 450) losePalm();
    if (stars.owner && STATE.mode !== 'TREE') cancelStars();
    if (stars.owner) {
        trail(stars.x, stars.y);
        stars.pulse = 0;
    } else if (stars.pulse >= 0) {
        stars.pulse += dt;
        if (stars.pulse > 1.3) stars.pulse = -1;
    }
    const goal = stars.squeezed ? 1 : stars.owner ? .8 : 0;
    stars.charge += (goal - stars.charge) * (1 - Math.exp(-6 * dt));
    if (!stars.message) return;
    const age = now - releaseTime;
    if (STATE.mode !== 'TREE' && STATE.mode !== stars.message) cancelStars();
    else if (age > 5400) cancelStars();
    else if (age > 650) STATE.mode = stars.message;
}
