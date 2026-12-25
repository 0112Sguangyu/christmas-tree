import * as THREE from 'three';
import { CONFIG, STATE } from './config.js?v=particles300k';
import { camera, controls, mainGroup, renderer } from './scene.js?v=particles300k';
import { settings, THEMES } from './settings.js?v=2.1';
import { handMotion } from './hand-motion.js?v=2.2';
import { stars } from './starlight.js';

export const MODES = ['TREE', 'SCATTER', 'HEART', 'GREETING', 'NAME'];
const MODE_INDEX = Object.fromEntries(MODES.map((mode, i) => [mode, i]));
const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;
const flowColors = ['pink', 'ice', 'aurora', 'gold'].map(theme => new THREE.Color(THEMES[theme].particle));
const heartY = CONFIG.particles.treeHeight / 2 + 1.55;
const floorY = -CONFIG.particles.treeHeight / 2 - 2.15;
const weights = new Float32Array(5);
const fromWeights = new Float32Array(5);
const raycaster = new THREE.Raycaster();
const pointer = new THREE.Vector2();
const projection = new THREE.Vector3();
const worldPosition = new THREE.Vector3();
const attractPlane = new THREE.Plane();
const attractPosition = new THREE.Vector3();
const cameraDirection = new THREE.Vector3();
const handCenter = new THREE.Vector2();
const palm = new THREE.Vector4(0, 0, 0, -1);
const handSweep = new THREE.Vector3();

let material, geometry, gift, giftLid, giftRibbon, reflection;
let currentTarget = 0, transitionTime = 0, transitionDuration = 1.8, introDelay = 0;
let lastMode, giftRequest, lightProgress = -1, attraction = 0, attractionGoal = 0;
let nameText = '';
let flowPhase = 0, flowTime = 0;

function sampleHeart(scale = 1) {
    let x, y;
    do {
        x = Math.random() * 2.4 - 1.2;
        y = Math.random() * 2.4 - 1.1;
    } while ((x*x + y*y - 1)**3 > x*x*y**3);
    return [x * 1.35 * scale, (y - .12) * 1.24 * scale, (Math.random() - .5) * .34 * scale];
}

function textPixels(lines, width = 768, height = 384) {
    const canvas = document.createElement('canvas');
    canvas.width = width; canvas.height = height;
    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    let fontSize = lines.length === 1 ? 160 : 135;
    const font = () => `bold ${fontSize}px Georgia, "Microsoft YaHei", "Noto Sans CJK SC", sans-serif`;
    ctx.font = font();
    while (Math.max(...lines.map(line => ctx.measureText(line).width)) > width - 36 && fontSize > 18) {
        fontSize -= 4; ctx.font = font();
    }
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#fff';
    lines.forEach((line, i) => ctx.fillText(line, width / 2, height / 2 + (i - (lines.length - 1) / 2) * fontSize * 1.14));
    const data = ctx.getImageData(0, 0, width, height).data;
    const pixels = [];
    let minX = width, maxX = 0, minY = height, maxY = 0;
    for (let y = 0; y < height; y++) {
        for (let x = 0; x < width; x++) {
            if (data[(y * width + x) * 4 + 3] < 155) continue;
            pixels.push(y * width + x);
            minX = Math.min(minX, x); maxX = Math.max(maxX, x);
            minY = Math.min(minY, y); maxY = Math.max(maxY, y);
        }
    }
    const scale = Math.min(29 / Math.max(1, maxX - minX), 16 / Math.max(1, maxY - minY));
    return { pixels, width, scale, cx: (minX + maxX) / 2, cy: (minY + maxY) / 2 };
}

function fillTextPositions(target, lines) {
    const { pixels, width, scale, cx, cy } = textPixels(lines);
    if (!pixels.length) return fillTextPositions(target, ['FOR YOU']);
    for (let i = 0; i < target.length; i += 3) {
        const pixel = pixels[Math.floor(Math.random() * pixels.length)];
        target[i] = (pixel % width - cx + Math.random()) * scale;
        target[i + 1] = (cy - Math.floor(pixel / width) + Math.random()) * scale;
        target[i + 2] = (Math.random() - .5) * 1.2;
    }
}

function nameLines(value) {
    const chars = Array.from(value || 'FOR YOU');
    if (chars.length <= 12) return [chars.join('')];
    const middle = Math.ceil(chars.length / 2);
    return [chars.slice(0, middle).join(''), chars.slice(middle).join('')];
}

export function setParticleName(value) {
    if (!geometry || value === nameText) return;
    nameText = value;
    const attr = geometry.getAttribute('aName');
    fillTextPositions(attr.array, nameLines(value));
    attr.needsUpdate = true;
}

function addGift() {
    gift = new THREE.Group();
    gift.name = 'christmas-gift';
    gift.position.y = floorY;
    const paper = new THREE.MeshStandardMaterial({ color: 0xf1dce4, roughness: .55, metalness: .05 });
    giftRibbon = new THREE.MeshStandardMaterial({ color: 0xffabc7, emissive: 0xff688e, emissiveIntensity: .55 });
    const box = (parent, w, h, d, y, surface) => {
        const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), surface);
        mesh.position.y = y; parent.add(mesh);
        return mesh;
    };
    box(gift, 1.16, .79, 1.06, .395, paper);
    box(gift, .16, .79, 1.08, .395, giftRibbon);
    box(gift, 1.18, .79, .16, .395, giftRibbon);
    giftLid = new THREE.Group();
    giftLid.position.y = .82;
    box(giftLid, 1.28, .21, 1.18, 0, paper);
    box(giftLid, .18, .22, 1.20, 0, giftRibbon);
    box(giftLid, 1.30, .22, .18, 0, giftRibbon);
    const bow = new THREE.TorusGeometry(.22, .046, 10, 24);
    for (const side of [-1, 1]) {
        const loop = new THREE.Mesh(bow, giftRibbon);
        loop.position.set(side * .22, .23, 0);
        loop.scale.set(1, .55, 1);
        loop.rotation.z = side * -.38;
        giftLid.add(loop);
    }
    gift.add(giftLid);
    mainGroup.add(gift);
}

function addReflection(positions) {
    const count = Math.min(12000, Math.floor(positions.length / 3 / 12));
    const data = new Float32Array(count * 3);
    const first = Math.round(positions.length / 3 * .041);
    for (let i = 0; i < count; i++) {
        const source = (first + Math.floor(Math.random() * (positions.length / 3 - first))) * 3;
        data[i * 3] = positions[source] * (1 + Math.random() * .12);
        data[i * 3 + 1] = floorY - (positions[source + 1] - floorY) * .10;
        data[i * 3 + 2] = positions[source + 2] * .48 + Math.random() * 3;
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(data, 3));
    const mat = new THREE.PointsMaterial({ color: 0xffb8d5, size: .065, opacity: 0, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending });
    reflection = new THREE.Points(geo, mat);
    reflection.name = 'floor-reflection';
    mainGroup.add(reflection);
}

export function createPointTree() {
    const count = CONFIG.particles.count;
    const height = CONFIG.particles.treeHeight;
    const baseRadius = CONFIG.particles.treeRadius * 1.33;
    const heartCount = Math.round(count * .006);
    const floorEnd = heartCount + Math.round(count * .035);
    const positions = new Float32Array(count * 3);
    const galaxy = new Float32Array(count * 3);
    const hearts = new Float32Array(count * 3);
    const greeting = new Float32Array(count * 3);
    const names = new Float32Array(count * 3);
    const colors = new Float32Array(count * 3);
    const styles = new Float32Array(count * 2);
    const color = new THREE.Color();
    for (let i = 0; i < count; i++) {
        const heart = i < heartCount;
        const floor = !heart && i < floorEnd;
        const ribbon = i >= floorEnd && Math.random() < .25;
        const sparkle = i >= floorEnd && Math.random() < .002;
        const j = i * 3;
        if (heart) {
            positions.set(sampleHeart(), j);
        } else if (floor) {
            const angle = Math.random() * Math.PI * 2;
            const radius = Math.random() ** 1.8 * baseRadius * 1.65;
            positions[j] = Math.cos(angle) * radius;
            positions[j + 1] = floorY + Math.random() ** 2 * .6;
            positions[j + 2] = Math.sin(angle) * radius;
        } else {
            const t = 1 - Math.pow(Math.random(), .64);
            const wrap = (.15 - t * 6.8) * Math.PI * 2;
            const angle = ribbon ? wrap + (Math.random() + Math.random() - 1) * 1.4 : Math.random() * Math.PI * 2;
            const ridge = .5 + .5 * Math.cos(angle - wrap);
            const profile = Math.pow(1 - t, .9) * (.88 + .12 * ridge ** 3);
            const shell = ribbon ? .94 + Math.random() * .13 : .58 + .42 * Math.pow(Math.random(), .35);
            const radius = baseRadius * profile * shell;
            positions[j] = Math.cos(angle) * radius;
            positions[j + 1] = (t - .5) * height + (Math.random() - .5) * .18;
            positions[j + 2] = Math.sin(angle) * radius;
        }
        // Three spiral arms, a diffuse halo, and a slightly tilted galactic plane.
        const r = 1.4 + Math.pow(Math.random(), .82) * 15.8;
        const arm = (i % 3) * Math.PI * 2 / 3;
        const a = arm + r * .43 + (Math.random() - .5) * (i % 7 === 0 ? 6 : .66);
        galaxy[j] = Math.cos(a) * r;
        galaxy[j + 1] = Math.sin(a) * r * .61 + (Math.random() - .5) * .8;
        galaxy[j + 2] = Math.sin(a) * r * .35 + (Math.random() - .5) * 2;
        hearts.set(sampleHeart(8.4), j);
        color.set(floor ? 0xffa4ca : heart ? (Math.random() < .75 ? 0xffa4ce : 0xffd8ef)
            : ribbon ? (Math.random() < .74 ? 0xff9ac6 : 0xffdfed)
            : (Math.random() < .32 ? 0xffbed8 : 0xfff4fb));
        color.toArray(colors, j);
        styles[i * 2] = Math.random();
        styles[i * 2 + 1] = floor ? 4 : heart ? 3 : sparkle ? 2 : ribbon ? 1 : 0;
    }
    fillTextPositions(greeting, ['MERRY', 'CHRISTMAS']);
    fillTextPositions(names, nameLines(settings.name));
    nameText = settings.name;
    geometry = new THREE.BufferGeometry();
    for (const [name, array, size] of [
        ['position', positions, 3], ['aGalaxy', galaxy, 3], ['aHeart', hearts, 3],
        ['aGreeting', greeting, 3], ['aName', names, 3], ['aColor', colors, 3], ['aStyle', styles, 2],
    ]) geometry.setAttribute(name, new THREE.BufferAttribute(array, size));
    material = new THREE.ShaderMaterial({
        uniforms: {
            uWeights: { value: weights }, uTime: { value: 0 },
            uPixelRatio: { value: renderer.getPixelRatio() }, uHeartY: { value: heartY },
            uPointScale: { value: 1 }, uFlatScale: { value: 1 },
            uLight: { value: -1 }, uFloor: { value: floorY },
            uTheme: { value: new THREE.Color(THEMES[settings.theme].particle) },
            uThemeMix: { value: settings.theme === 'pink' ? 0 : 1 },
            uFlow: { value: false }, uFlowTint: { value: new THREE.Color() }, uFlowTime: { value: 0 },
            uAttract: { value: attractPosition }, uAttraction: { value: 0 },
            uHandCenter: { value: handCenter }, uHandSweep: { value: handSweep }, uAspect: { value: camera.aspect },
            uPalm: { value: palm },
            uDensity: { value: Math.min(1.7, Math.sqrt(300000 / count)) },
            uMotion: { value: reducedMotion ? 0 : 1 },
            uGalaxyTilt: { value: 0 },
        },
        vertexShader: `
            attribute vec3 aGalaxy, aHeart, aGreeting, aName, aColor;
            attribute vec2 aStyle;
            uniform float uWeights[5], uTime, uPixelRatio, uHeartY, uPointScale, uFlatScale, uLight, uFloor;
            uniform float uThemeMix, uAttraction, uDensity, uMotion, uGalaxyTilt, uAspect;
            uniform bool uFlow;
            uniform float uFlowTime;
            uniform vec3 uTheme, uFlowTint, uAttract;
            uniform vec2 uHandCenter;
            uniform vec4 uPalm;
            uniform vec3 uHandSweep;
            varying vec3 vColor;
            varying float vBrightness, vSparkle;
            void main() {
                float seed = aStyle.x;
                bool ribbon = aStyle.y == 1.0;
                bool sparkle = aStyle.y == 2.0;
                bool heart = aStyle.y == 3.0;
                bool floorDust = aStyle.y == 4.0;
                float heartBeat = 1.0 + uMotion * (0.045 * sin(uTime * 2.7) + 0.025 * sin(uTime * 5.4));
                vec4 formed = modelViewMatrix * vec4(position, 1.0);
                if (heart) {
                    formed = modelViewMatrix * vec4(0.0, uHeartY, 0.0, 1.0);
                    formed.xyz += position * heartBeat;
                }
                vec4 center = viewMatrix * vec4(0.0, 1.0, 0.0, 1.0);
                float angle = uTime * .065 * uMotion;
                vec3 spiral = aGalaxy;
                spiral.xz = mat2(cos(uGalaxyTilt), -sin(uGalaxyTilt), sin(uGalaxyTilt), cos(uGalaxyTilt)) * spiral.xz;
                spiral.xy = mat2(cos(angle), -sin(angle), sin(angle), cos(angle)) * spiral.xy;
                vec4 galaxy = center + vec4(spiral * uFlatScale, 0.0);
                vec4 love = center + vec4(aHeart * uFlatScale * heartBeat, 0.0);
                vec4 greeting = center + vec4(aGreeting * uFlatScale, 0.0);
                vec4 name = center + vec4(aName * uFlatScale, 0.0);
                vec4 viewPosition = formed * uWeights[0] + galaxy * uWeights[1] + love * uWeights[2]
                    + greeting * uWeights[3] + name * uWeights[4];
                vec3 grab = (viewMatrix * vec4(uAttract, 1.0)).xyz;
                vec2 difference = grab.xy - viewPosition.xy;
                float dist = length(difference);
                float pull = uAttraction * exp(-dist * dist / 130.0);
                viewPosition.xy += difference * pull * .72;
                viewPosition.x += sin(uTime * .8 + seed * 40.0) * .035 * uMotion;
                vec4 clip = projectionMatrix * viewPosition;
                float handGlow = 0.0;
                if (uHandSweep.z > .002 && clip.w > 0.0) {
                    // The push follows the screen direction, even while the camera orbits.
                    vec2 distanceFromWake = (clip.xy / clip.w - uHandCenter + uHandSweep.xy * .65) * vec2(uAspect, 1.0);
                    float wake = 1.0 - smoothstep(.05, .67, length(distanceFromWake));
                    clip.xy += uHandSweep.xy * wake * (.85 + .3 * seed) * clip.w;
                    handGlow = wake * uHandSweep.z;
                }
                float shine = 0.0;
                if (uPalm.w >= 0.0 || uPalm.z > .001) {
                    float pulse = 1.0 - smoothstep(.0, .14, abs(clip.y / max(.01, clip.w) - uPalm.y - uPalm.w * 1.55));
                    if (ribbon && uPalm.w >= 0.0) shine = pulse * uMotion;
                    if (heart) shine = uPalm.z;
                    if (!heart && !floorDust && seed < .018) {
                        float starAngle = seed * 2792.0 + uTime * uMotion;
                        float radius = (.097 - .058 * smoothstep(.81, 1.0, uPalm.z)) * sqrt(seed / .018);
                        vec2 orbit = vec2(cos(starAngle) / uAspect, sin(starAngle)) * radius;
                        float gather = smoothstep(.0, .87, uPalm.z + seed * 7.0) * smoothstep(.0, .18, uPalm.z);
                        clip.xy = mix(clip.xy, (uPalm.xy + orbit) * clip.w, gather);
                        shine = gather;
                    }
                }
                gl_Position = clip;
                float blink = .5 + .5 * sin(uTime * (1.3 + seed * 2.1) * uMotion + seed * 60.0);
                float flash = pow(blink, 6.0);
                float size = sparkle ? 2.0 + 5.0 * flash : .75 + seed * 1.3 + (ribbon ? .35 : 0.0);
                float tree = uWeights[0];
                size *= mix(.70, 1.0, tree);
                gl_PointSize = clamp(size * uPointScale * uPixelRatio * 48.0 / max(1.0, -viewPosition.z), 1.0, 15.0 * uPixelRatio);
                float level = clamp(((heart ? uHeartY : position.y) - uFloor) / (uHeartY - uFloor), 0.0, 1.0);
                vec3 tint = uTheme;
                float ribbonGlow = 1.0;
                if (uFlow) {
                    float height = mix(clamp((viewPosition.y + 12.0) / 24.0, 0.0, 1.0), level, tree);
                    float wave = .5 + .5 * sin(uFlowTime - height * 7.0);
                    tint = mix(uTheme, uFlowTint, .12 + .74 * wave);
                    ribbonGlow += .18 * wave;
                }
                vColor = mix(aColor, mix(tint, vec3(1.0), clamp((aColor.g - .15) / .8, 0.0, 1.0)), uThemeMix);
                vec3 radial = normalize(vec3(position.x, 0.0, position.z + .00001));
                float facing = (modelViewMatrix * vec4(radial, 0.0)).z;
                float front = smoothstep(-.28, .55, facing);
                float flow = .75 + .25 * sin(uTime * 2.4 * uMotion - position.y * .68 + seed);
                float glow = floorDust ? .21 : heart ? .56 : ribbon ? mix(.19, .94, front) * (0.9 + 0.22 * flow) * ribbonGlow : .19;
                float brightness = sparkle ? .35 + .65 * flash : glow * (.45 + .55 * blink);
                float passed = uLight - level * .78;
                float lit = smoothstep(-.05, .1, passed);
                float wave = 1.0 - smoothstep(.02, .15, abs(passed));
                brightness *= 1.0 + .20 * lit + (heart ? 1.8 : 1.2) * wave;
                float galactic = (.08 + .16 * seed + .13 * flash);
                float flatGlow = (.046 + .052 * seed + .04 * blink) * uDensity;
                float heartGlow = (.083 + .085 * seed + .056 * blink) * uDensity;
                vBrightness = brightness * tree + galactic * uWeights[1] + heartGlow * uWeights[2] + flatGlow * (uWeights[3] + uWeights[4]);
                vBrightness *= 1.0 + pull * .7 + handGlow * .7 + shine * 1.8;
                vSparkle = sparkle ? 1.0 : 0.0;
            }
        `,
        fragmentShader: `
            varying vec3 vColor;
            varying float vBrightness, vSparkle;
            void main() {
                vec2 p = abs(gl_PointCoord - .5) * 2.0;
                float d2 = dot(p, p);
                if (d2 > 1.0) discard;
                float core = exp(-d2 * 5.5);
                float rays = exp(-min(p.x, p.y) * 27.0) * pow(1.0 - d2, 3.0);
                gl_FragColor = vec4(vColor * (1.0 + .7 * vSparkle), max(core, rays * vSparkle) * vBrightness);
            }
        `,
        transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    });
    const points = new THREE.Points(geometry, material);
    points.name = 'christmas-particles';
    points.frustumCulled = false;
    mainGroup.add(points);
    addReflection(positions);
    addGift();
    replayIntro();
}

export function setParticleTheme() {
    if (!material) return;
    const u = material.uniforms;
    const flowing = settings.theme === 'flow';
    if (flowing && !u.uFlow.value) {
        flowPhase = 0;
        flowTime = 0;
    }
    u.uFlow.value = flowing;
    u.uThemeMix.value = settings.theme === 'pink' ? 0 : 1;
    if (flowing) {
        updateFlowColors(0);
    } else {
        u.uTheme.value.setHex(THEMES[settings.theme].particle);
        tintDecorations(u.uTheme.value);
    }
}

function tintDecorations(color) {
    giftRibbon.color.copy(color);
    giftRibbon.emissive.copy(color);
    reflection.material.color.copy(color);
}

function sampleFlowColor(target, phase) {
    const index = Math.floor(phase);
    const count = flowColors.length;
    const blend = THREE.MathUtils.smoothstep(phase - index, 0, 1);
    target.lerpColors(flowColors[index % count], flowColors[(index + 1) % count], blend);
}

function updateFlowColors(dt) {
    const u = material.uniforms;
    flowPhase = (flowPhase + dt / 3.5) % flowColors.length;
    flowTime = (flowTime + dt * .95) % (Math.PI * 2);
    u.uFlowTime.value = flowTime;
    sampleFlowColor(u.uTheme.value, flowPhase);
    sampleFlowColor(u.uFlowTint.value, flowPhase + .9);
    tintDecorations(u.uTheme.value);
}

export function replayIntro() {
    giftRequest = null;
    lightProgress = -1;
    STATE.mode = 'TREE';
    STATE.focusTarget = null;
    weights.fill(0); weights[reducedMotion ? 0 : 1] = 1;
    lastMode = 'TREE';
    currentTarget = 0;
    fromWeights.set(weights);
    transitionTime = 0;
    transitionDuration = reducedMotion ? .01 : 4.2;
    introDelay = reducedMotion ? 0 : .65;
}

export function skipIntro() {
    if (introDelay > 0 || transitionDuration > 2.5 && transitionTime < transitionDuration) {
        introDelay = 0; fromWeights.set(weights); transitionTime = 0; transitionDuration = 1.6;
    }
}

function updateWeights(dt) {
    const target = MODE_INDEX[STATE.mode] ?? 1;
    if (STATE.mode !== lastMode) {
        lastMode = STATE.mode;
        currentTarget = target;
        fromWeights.set(weights);
        transitionTime = 0; introDelay = 0;
        transitionDuration = reducedMotion ? .08 : 1.65;
        if (target !== 0) { lightProgress = -1; giftRequest = null; }
    }
    if (introDelay > 0) { introDelay -= dt; return; }
    transitionTime = Math.min(transitionDuration, transitionTime + dt);
    let t = transitionTime / transitionDuration;
    t = t * t * (3 - 2 * t);
    for (let i = 0; i < weights.length; i++) weights[i] = fromWeights[i] * (1 - t) + (i === currentTarget ? t : 0);
}

function toScreen(position) {
    projection.copy(position).project(camera);
    const rect = renderer.domElement.getBoundingClientRect();
    return { x: rect.left + (projection.x + 1) * rect.width / 2, y: rect.top + (1 - projection.y) * rect.height / 2 };
}

export function giftScreenPosition() {
    gift.getWorldPosition(worldPosition);
    worldPosition.y += .8;
    return toScreen(worldPosition);
}

export function hitGift(x, y) {
    if (STATE.mode !== 'TREE' || weights[0] < .72 || !gift.visible) return false;
    const target = giftScreenPosition();
    if (Math.hypot(x - target.x, y - target.y) < 19) return true;
    const rect = renderer.domElement.getBoundingClientRect();
    pointer.set((x - rect.left) / rect.width * 2 - 1, 1 - (y - rect.top) / rect.height * 2);
    raycaster.setFromCamera(pointer, camera);
    return raycaster.intersectObject(gift, true).length > 0;
}

export function hitHeart(x, y) {
    if (STATE.mode === 'HEART' && weights[2] > .85) {
        const target = toScreen(worldPosition.set(0, 1, 0));
        return Math.hypot(x - target.x, y - target.y) < Math.min(innerWidth, innerHeight) * .22;
    }
    if (STATE.mode !== 'TREE' || weights[0] < .85) return false;
    worldPosition.set(0, heartY, 0).applyMatrix4(mainGroup.matrixWorld);
    const target = toScreen(worldPosition);
    return Math.hypot(x - target.x, y - target.y) < Math.max(20, innerHeight * .038);
}

export function requestGift(onBurst, onComplete) {
    if (giftRequest) return false;
    STATE.mode = 'TREE'; STATE.focusTarget = null;
    skipIntro();
    giftRequest = { onBurst, onComplete, started: false, burst: false };
    lightProgress = -1;
    return true;
}

export function isGiftOpening() { return Boolean(giftRequest); }

export function attractAt(x, y, active) {
    attractionGoal = active ? 1 : 0;
    if (!active) return;
    const rect = renderer.domElement.getBoundingClientRect();
    pointer.set((x - rect.left) / rect.width * 2 - 1, 1 - (y - rect.top) / rect.height * 2);
    raycaster.setFromCamera(pointer, camera);
    camera.getWorldDirection(cameraDirection);
    attractPlane.setFromNormalAndCoplanarPoint(cameraDirection, worldPosition.set(0, 1, 0));
    raycaster.ray.intersectPlane(attractPlane, attractPosition);
}

function updateHandSweep(dt) {
    let dx = 0, dy = 0, strength = 0;
    if (handMotion.enabled && performance.now() - handMotion.time < 220) {
        const speed = Math.hypot(handMotion.vx * camera.aspect, handMotion.vy);
        if (speed > .12) {
            strength = Math.min(.30, (speed - .12) * .17) * (reducedMotion ? .45 : 1);
            dx = handMotion.vx * strength / speed;
            dy = handMotion.vy * strength / speed;
            handCenter.set(handMotion.x, handMotion.y);
        }
    }
    const smooth = 1 - Math.exp(-(strength ? 15 : 6) * dt);
    handSweep.x += (dx - handSweep.x) * smooth;
    handSweep.y += (dy - handSweep.y) * smooth;
    handSweep.z += (strength - handSweep.z) * smooth;
}

export function updatePointTree(dt, time) {
    updateWeights(dt);
    const treeWeight = weights[0];
    const scale = THREE.MathUtils.smoothstep(treeWeight, .25, .87);
    gift.scale.setScalar(scale);
    gift.visible = scale > .02;
    if (giftRequest && treeWeight > .9) {
        if (!giftRequest.started) { giftRequest.started = true; lightProgress = 0; }
        lightProgress = Math.min(1, lightProgress + dt / (reducedMotion ? .12 : 2.25));
        if (lightProgress > .24 && !giftRequest.burst) {
            giftRequest.burst = true;
            giftRequest.onBurst(giftScreenPosition());
        }
        if (lightProgress === 1) {
            const complete = giftRequest.onComplete;
            giftRequest = null; complete();
        }
    }
    const open = lightProgress >= 0 ? THREE.MathUtils.smoothstep(lightProgress, 0, .4) : 0;
    giftLid.position.y = .82 + 1.05 * open;
    giftLid.position.x = .5 * open;
    giftLid.rotation.z = -.52 * open;
    giftRibbon.emissiveIntensity = lightProgress < 0 ? .55 : .85 + .8 * (1 - lightProgress);
    reflection.material.opacity = .19 * treeWeight;
    attraction += (attractionGoal - attraction) * (1 - Math.exp(-7 * dt));
    const u = material.uniforms;
    if (u.uFlow.value && !reducedMotion) updateFlowColors(dt);
    u.uTime.value = time;
    u.uPixelRatio.value = renderer.getPixelRatio();
    u.uPointScale.value = Math.min(1.25, Math.max(.72, innerHeight / 800));
    // Camera zoom already handles the narrow portrait tree; flat shapes are wider.
    u.uFlatScale.value = Math.min(1, .86 * camera.aspect / Math.max(.32, camera.zoom));
    u.uLight.value = lightProgress;
    u.uAttraction.value = attraction;
    u.uAspect.value = camera.aspect;
    updateHandSweep(dt);
    palm.set(2 * stars.x / innerWidth - 1, 1 - 2 * stars.y / innerHeight, stars.charge, stars.pulse);
    const tilt = STATE.mode === 'SCATTER' && STATE.hand.detected && !handMotion.enabled ? STATE.hand.x * .75
        : THREE.MathUtils.clamp(controls.getAzimuthalAngle(), -1.05, 1.05);
    u.uGalaxyTilt.value += (tilt - u.uGalaxyTilt.value) * (1 - Math.exp(-3 * dt));
}
