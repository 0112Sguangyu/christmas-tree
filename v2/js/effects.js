import { settings, THEMES } from './settings.js?v=2.1';

let canvas, ctx, width, height;
const sparks = [];
const hearts = [];
const meteors = [];
const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
let nextMeteor = 4, trailTime = 0;

export function initEffects() {
    canvas = document.getElementById('effects');
    ctx = canvas.getContext('2d');
    resize();
    addEventListener('resize', resize);
}

function resize() {
    width = innerWidth; height = innerHeight;
    const dpr = Math.min(2, devicePixelRatio || 1);
    canvas.width = Math.round(width * dpr); canvas.height = Math.round(height * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
}

function palette() { return THEMES[settings.theme].spark; }
function color() { const p = palette(); return p[Math.floor(Math.random() * p.length)]; }

function putSpark(x, y, vx, vy, life, radius, gravity = 40) {
    if (sparks.length >= 1200) return;
    sparks.push({ x, y, vx, vy, life, total: life, radius, gravity, color: color() });
}

export function burst(x, y, size = 1) {
    if (reduced) size *= .25;
    const count = Math.min(180, Math.round(85 * size));
    for (let i = 0; i < count; i++) {
        const angle = Math.random() * 2 * Math.PI;
        const speed = (35 + Math.random() * 170) * size;
        putSpark(x, y, Math.cos(angle) * speed, Math.sin(angle) * speed, .55 + Math.random() * 1.05,
            .7 + Math.random() * 1.3, 32);
    }
}

export function giftBurst(x, y) {
    burst(x, y, 1.55);
    for (let i = 0; i < 110; i++) {
        putSpark(x, y, (Math.random() - .5) * 150, -60 - Math.random() * 250,
            1.1 + Math.random() * .9, .8 + Math.random() * 1.25, 150);
    }
}

export function trail(x, y) {
    const now = performance.now();
    if (reduced || now - trailTime < 18) return;
    trailTime = now;
    for (let i = 0; i < 4; i++) putSpark(x, y, (Math.random() - .5) * 28, (Math.random() - .5) * 28, .35 + Math.random() * .5, .8 + Math.random(), 0);
}

export function heartRain(intensity = 1) {
    const count = Math.min(95, Math.round((reduced ? 10 : 35) * intensity));
    for (let i = 0; i < count && hearts.length < 120; i++) {
        hearts.push({ x: Math.random() * width, y: -15 - Math.random() * height * .55, speed: 45 + Math.random() * 90,
            size: 3 + Math.random() * 8, phase: Math.random() * 7, color: color(), opacity: .32 + Math.random() * .55 });
    }
}

function addMeteor() {
    meteors.push({ x: width * (.2 + Math.random() * .75), y: -8 + Math.random() * height * .25, age: 0,
        life: .65 + Math.random() * .8, vx: -150 - Math.random() * 130, vy: 80 + Math.random() * 90, color: color() });
}

function drawHeart(x, y, size) {
    ctx.beginPath();
    ctx.moveTo(x, y + size * .7);
    ctx.bezierCurveTo(x - size * 1.5, y - size * .3, x - size * .55, y - size * 1.4, x, y - size * .55);
    ctx.bezierCurveTo(x + size * .55, y - size * 1.4, x + size * 1.5, y - size * .3, x, y + size * .7);
    ctx.fill();
}

export function updateEffects(dt, time) {
    if (!ctx) return;
    ctx.clearRect(0, 0, width, height);
    if (!reduced) {
        nextMeteor -= dt;
        if (nextMeteor <= 0) { addMeteor(); nextMeteor = 6 + Math.random() * 9; }
    }
    ctx.globalCompositeOperation = 'lighter';
    for (let i = sparks.length - 1; i >= 0; i--) {
        const p = sparks[i];
        p.life -= dt;
        if (p.life <= 0) { sparks.splice(i, 1); continue; }
        p.vx *= Math.exp(-.8 * dt); p.vy = p.vy * Math.exp(-.6 * dt) + p.gravity * dt;
        p.x += p.vx * dt; p.y += p.vy * dt;
        const alpha = Math.min(1, p.life / p.total * 1.5);
        ctx.globalAlpha = alpha * .8;
        ctx.fillStyle = p.color;
        ctx.beginPath(); ctx.arc(p.x, p.y, p.radius * .65, 0, Math.PI * 2); ctx.fill();
        ctx.globalAlpha = alpha * .19;
        ctx.beginPath(); ctx.arc(p.x, p.y, p.radius * 2.2, 0, Math.PI * 2); ctx.fill();
    }
    for (let i = meteors.length - 1; i >= 0; i--) {
        const p = meteors[i]; p.age += dt;
        if (p.age >= p.life) { meteors.splice(i, 1); continue; }
        p.x += p.vx * dt; p.y += p.vy * dt;
        ctx.globalAlpha = Math.sin(Math.PI * p.age / p.life) * .8;
        const tailX = p.x - p.vx * .24, tailY = p.y - p.vy * .24;
        const gradient = ctx.createLinearGradient(p.x, p.y, tailX, tailY);
        gradient.addColorStop(0, p.color); gradient.addColorStop(1, 'transparent');
        ctx.strokeStyle = gradient; ctx.lineWidth = 1.25;
        ctx.beginPath(); ctx.moveTo(p.x, p.y); ctx.lineTo(tailX, tailY); ctx.stroke();
    }
    ctx.globalCompositeOperation = 'source-over';
    for (let i = hearts.length - 1; i >= 0; i--) {
        const p = hearts[i]; p.y += p.speed * dt;
        if (p.y > height + 25) { hearts.splice(i, 1); continue; }
        ctx.globalAlpha = p.opacity;
        ctx.fillStyle = p.color;
        drawHeart(p.x + Math.sin(time * 1.7 + p.phase) * 16, p.y, p.size);
    }
    ctx.globalAlpha = 1;
}
