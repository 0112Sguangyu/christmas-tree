import * as THREE from 'three';
import { CONFIG, STATE } from './config.js?v=particles300k';
import { mainGroup, renderer } from './scene.js?v=particles300k';

let material;
let gift;
let scatter = 0;

function sampleHeart() {
    // Rejection sample the silhouette; a shallow depth keeps it from looking flat.
    let x, y;
    do {
        x = Math.random() * 2.4 - 1.2;
        y = Math.random() * 2.4 - 1.1;
    } while ((x * x + y * y - 1) ** 3 > x * x * y ** 3);
    return [x * 1.35, (y - 0.12) * 1.24, (Math.random() - 0.5) * 0.34];
}

function addGift(y) {
    gift = new THREE.Group();
    gift.position.y = y;
    const paper = new THREE.MeshStandardMaterial({ color: 0xf1dce4, roughness: 0.65 });
    const ribbon = new THREE.MeshStandardMaterial({
        color: 0xffabc7, emissive: 0xff688e, emissiveIntensity: 0.55,
    });
    const box = (w, h, d, height, surface) => {
        const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), surface);
        mesh.position.y = height;
        gift.add(mesh);
    };
    box(1.14, 0.77, 1.04, 0.385, paper);
    box(1.25, 0.18, 1.15, 0.79, paper);
    box(0.16, 0.90, 1.16, 0.45, ribbon);
    box(1.26, 0.90, 0.16, 0.45, ribbon);
    mainGroup.add(gift);
}

export function createPointTree() {
    const count = CONFIG.particles.count;
    const height = CONFIG.particles.treeHeight;
    const floorY = -height / 2 - 2.15;
    const baseRadius = CONFIG.particles.treeRadius * 1.33;
    const heartCount = Math.round(count * 0.006);
    const floorEnd = heartCount + Math.round(count * 0.035);
    const positions = new Float32Array(count * 3);
    const scattered = new Float32Array(count * 3);
    const colors = new Float32Array(count * 3);
    const styles = new Float32Array(count * 2);
    const color = new THREE.Color();
    for (let i = 0; i < count; i++) {
        const heart = i < heartCount;
        const floor = !heart && i < floorEnd;
        const ribbon = i >= floorEnd && Math.random() < 0.25;
        const sparkle = i >= floorEnd && Math.random() < 0.002;
        const j = i * 3;
        if (heart) {
            positions.set(sampleHeart(), j);
        } else if (floor) {
            const angle = Math.random() * Math.PI * 2;
            const radius = Math.random() ** 1.8 * baseRadius * 1.65;
            positions[j] = Math.cos(angle) * radius;
            positions[j + 1] = floorY + Math.random() ** 2 * 0.6;
            positions[j + 2] = Math.sin(angle) * radius;
        } else {
            const t = 1 - Math.pow(Math.random(), 0.64);
            const wrap = (0.15 - t * 6.8) * Math.PI * 2;
            const angle = ribbon
                ? wrap + (Math.random() + Math.random() - 1) * 1.4
                : Math.random() * Math.PI * 2;
            const ridge = 0.5 + 0.5 * Math.cos(angle - wrap);
            const profile = Math.pow(1 - t, 0.9) * (0.88 + 0.12 * ridge ** 3);
            const shell = ribbon ? 0.94 + Math.random() * 0.13
                : 0.58 + 0.42 * Math.pow(Math.random(), 0.35);
            const radius = baseRadius * profile * shell;
            positions[j] = Math.cos(angle) * radius;
            positions[j + 1] = (t - 0.5) * height + (Math.random() - 0.5) * 0.18;
            positions[j + 2] = Math.sin(angle) * radius;
        }
        const phi = Math.acos(2 * Math.random() - 1);
        const theta = Math.random() * Math.PI * 2;
        const distance = 10 + Math.random() * 22;
        scattered[j] = Math.sin(phi) * Math.cos(theta) * distance;
        scattered[j + 1] = Math.cos(phi) * distance;
        scattered[j + 2] = Math.sin(phi) * Math.sin(theta) * distance;
        color.set(floor ? 0xffa4ca : heart ? (Math.random() < 0.75 ? 0xffa4ce : 0xffd8ef)
            : ribbon ? (Math.random() < 0.74 ? 0xff9ac6 : 0xffdfed)
            : (Math.random() < 0.32 ? 0xffbed8 : 0xfff4fb));
        color.toArray(colors, j);
        styles[i * 2] = Math.random();
        styles[i * 2 + 1] = floor ? 4 : heart ? 3 : sparkle ? 2 : ribbon ? 1 : 0;
    }
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    geometry.setAttribute('aScatter', new THREE.BufferAttribute(scattered, 3));
    geometry.setAttribute('aColor', new THREE.BufferAttribute(colors, 3));
    geometry.setAttribute('aStyle', new THREE.BufferAttribute(styles, 2));
    material = new THREE.ShaderMaterial({
        uniforms: {
            uScatter: { value: 0 },
            uTime: { value: 0 },
            uPixelRatio: { value: renderer.getPixelRatio() },
            uHeartY: { value: height / 2 + 1.55 },
            uPointScale: { value: 1 },
        },
        vertexShader: `
            attribute vec3 aScatter;
            attribute vec3 aColor;
            attribute vec2 aStyle;
            uniform float uScatter;
            uniform float uTime;
            uniform float uPixelRatio;
            uniform float uHeartY;
            uniform float uPointScale;
            varying vec3 vColor;
            varying float vBrightness;
            varying float vSparkle;
            void main() {
                float seed = aStyle.x;
                bool ribbon = aStyle.y == 1.0;
                bool sparkle = aStyle.y == 2.0;
                bool heart = aStyle.y == 3.0;
                bool floorDust = aStyle.y == 4.0;
                vec4 formed = modelViewMatrix * vec4(position, 1.0);
                if (heart) {
                    formed = modelViewMatrix * vec4(0.0, uHeartY, 0.0, 1.0);
                    formed.xyz += position;
                }
                vec4 viewPosition = mix(formed, modelViewMatrix * vec4(aScatter, 1.0), uScatter);
                viewPosition.x += sin(uTime * 0.8 + seed * 40.0) * 0.035;
                gl_Position = projectionMatrix * viewPosition;
                float blink = 0.5 + 0.5 * sin(uTime * (1.3 + seed * 2.1) + seed * 60.0);
                float flash = pow(blink, 6.0);
                float size = sparkle ? 2.0 + 6.0 * flash : 0.75 + seed * 1.3 + (ribbon ? 0.35 : 0.0);
                gl_PointSize = clamp(size * uPointScale * uPixelRatio * 48.0 / max(1.0, -viewPosition.z), 1.0, 16.0 * uPixelRatio);
                vColor = aColor;
                vec3 radial = normalize(vec3(position.x, 0.0, position.z + 0.00001));
                float facing = (modelViewMatrix * vec4(radial, 0.0)).z;
                float front = mix(smoothstep(-0.28, 0.55, facing), 0.7, uScatter);
                float glow = floorDust ? 0.21 : heart ? 0.56 : ribbon ? mix(0.19, 0.94, front) : 0.19;
                vBrightness = sparkle ? 0.35 + 0.65 * flash : glow * (0.45 + 0.55 * blink);
                vSparkle = sparkle ? 1.0 : 0.0;
            }
        `,
        fragmentShader: `
            varying vec3 vColor;
            varying float vBrightness;
            varying float vSparkle;
            void main() {
                vec2 p = abs(gl_PointCoord - 0.5) * 2.0;
                float d2 = dot(p, p);
                if (d2 > 1.0) discard;
                float core = exp(-d2 * 5.5);
                float rays = exp(-min(p.x, p.y) * 27.0) * pow(1.0 - d2, 3.0);
                float alpha = max(core, rays * vSparkle) * vBrightness;
                gl_FragColor = vec4(vColor * (1.0 + 0.7 * vSparkle), alpha);
            }
        `,
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
    });
    const points = new THREE.Points(geometry, material);
    points.frustumCulled = false;
    mainGroup.add(points);
    addGift(floorY);
}

export function updatePointTree(dt, time) {
    if (!material) return;
    const target = STATE.mode === 'TREE' ? 0 : 1;
    scatter = THREE.MathUtils.lerp(scatter, target, 1 - Math.exp(-2 * dt));
    gift.scale.setScalar(1 - THREE.MathUtils.smoothstep(scatter, 0, 0.55));
    gift.visible = scatter < 0.55;
    material.uniforms.uScatter.value = scatter;
    material.uniforms.uTime.value = time;
    material.uniforms.uPixelRatio.value = renderer.getPixelRatio();
    material.uniforms.uPointScale.value = Math.min(1.25, Math.max(0.7, window.innerHeight / 800));
}
