import { CONFIG, STATE, applyQuality } from './config.js?v=particles300k';
import { initScene, scene, camera, composer, controls, mainGroup, clock } from './scene.js?v=particles300k';
import { createSnow, updateSnow } from './snow.js?v=particles300k';
import { initPhotos, loadInitialPhotos } from './photos.js?v=particles300k';
import { updateParticles } from './particle.js?v=particles300k';
import { createPointTree, updatePointTree, MODES } from './point-tree.js?v=2.3';
import { initEffects, updateEffects } from './effects.js?v=2.1';
import { hideLoader, initUI, mobileLayout, updateUI } from './ui.js?v=2.4';
import { updateStars } from './starlight.js';
import { handMotion } from './hand-motion.js?v=2.2';

const demo = new URLSearchParams(location.search).get('demo') === '1';
const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
let demoTime = 0, demoIndex = 0;

function fitTreeToViewport() {
    if (demo) {
        camera.zoom = Math.min(1, camera.aspect / .76);
    } else if (mobileLayout.matches) {
        const titleBottom = document.querySelector('.greeting').getBoundingClientRect().bottom;
        const center = Math.max(innerHeight / 2, (titleBottom + innerHeight) / 2 - 24);
        const roomAboveCenter = Math.max(innerHeight * .14, center - titleBottom - 16);
        camera.zoom = Math.min(1, camera.aspect / .65, roomAboveCenter / (innerHeight * .38));
        camera.setViewOffset(innerWidth, innerHeight, 0, innerHeight / 2 - center, innerWidth, innerHeight);
        return;
    } else {
        const reserveTop = innerWidth <= 1050 ? 150 : 110;
        const available = Math.max(innerHeight * .28, innerHeight - reserveTop - 145);
        camera.zoom = Math.min(1, camera.aspect / .76, available / (innerHeight * .82));
    }
    camera.clearViewOffset();
}

function boot() {
    applyQuality();
    initScene();
    scene.background.setHex(0x07080c);
    scene.fog.color.copy(scene.background);
    createPointTree();
    createSnow();
    initPhotos();
    initEffects();
    initUI(demo);
    fitTreeToViewport();
    addEventListener('resize', fitTreeToViewport);
    new ResizeObserver(fitTreeToViewport).observe(document.querySelector('.greeting'));
    animate();
    hideLoader();
    loadInitialPhotos();
}

function animate() {
    requestAnimationFrame(animate);
    const dt = Math.min(clock.getDelta(), .1);
    const elapsed = clock.elapsedTime;
    if (demo) {
        demoTime += dt;
        if (demoTime > (demoIndex === 0 ? 8 : 5)) {
            demoTime = 0;
            demoIndex = (demoIndex + 1) % MODES.length;
            STATE.mode = MODES[demoIndex];
        }
    }
    if (!reduced) {
        if (STATE.mode === 'SCATTER' && STATE.hand.detected && !handMotion.enabled) {
            STATE.rotation.y += (STATE.hand.x * Math.PI * .9 - STATE.rotation.y) * 3 * dt;
            STATE.rotation.x += (STATE.hand.y * Math.PI * .25 - STATE.rotation.x) * 3 * dt;
        } else if (!STATE.userControllingCamera) {
            STATE.rotation.y += (STATE.mode === 'TREE' ? .26 : .08) * dt;
            STATE.rotation.x += (0 - STATE.rotation.x) * 2 * dt;
        }
    }
    mainGroup.rotation.set(STATE.rotation.x, STATE.rotation.y, 0);
    mainGroup.updateMatrixWorld(true);
    controls.update();
    updateParticles(dt, STATE.mode, STATE.focusTarget);
    updateStars(dt);
    updatePointTree(dt, elapsed);
    updateSnow(dt);
    updateEffects(dt, elapsed);
    updateUI();
    composer.render();
}

try { boot(); }
catch (error) {
    console.error('[Christmas V2]', error);
    document.getElementById('loader').textContent = '当前设备无法初始化 3D 渲染，请尝试其他浏览器。';
}
