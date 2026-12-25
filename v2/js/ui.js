import { STATE } from './config.js?v=particles300k';
import { controls, renderer } from './scene.js?v=particles300k';
import { handleImageUpload } from './photos.js?v=particles300k';
import { saveImage } from './capture.js?v=2.1';
import { initGestures, stopGestures } from './gestures.js?v=2.4';
import { stars, cancelStars, gather, sendStars } from './starlight.js';
import { handMotion, resetHandMotion } from './hand-motion.js?v=2.2';
import { settings, normalizeSettings, shareURL, applyTheme, DEFAULT_WISH } from './settings.js?v=2.1';
import { attractAt, hitGift, hitHeart, isGiftOpening, replayIntro, requestGift, setParticleName, setParticleTheme, skipIntro } from './point-tree.js?v=2.3';
import { burst, giftBurst, heartRain, trail } from './effects.js?v=2.1';
import { chime, isMusicPlaying, toggleMusic, unlockMusic } from './audio.js?v=2.0';

const $ = (id) => document.getElementById(id);
const shapeLabels = { TREE: 'THE CHRISTMAS TREE', SCATTER: 'A GALAXY OF WISHES', HEART: 'ALL MY LOVE', GREETING: 'MERRY CHRISTMAS', NAME: 'JUST FOR YOU', FOCUS: 'SWEET MEMORIES' };
const publicBase = 'https://0112sguangyu.github.io/christmas-tree/v2/';
const local = ['localhost', '127.0.0.1', '[::1]'].includes(location.hostname);
export const mobileLayout = matchMedia('(max-width: 600px), (max-height: 500px) and (pointer: coarse)');
let lastMode, toastTimer, cameraActive = false, demo = false, heartTaps = [], musicButton;

function toast(text) {
    const el = $('toast');
    el.textContent = text;
    el.hidden = false;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => { el.hidden = true; }, 2300);
}

function dialogOpen() { return Boolean(document.querySelector('dialog[open]')); }

function showDialog(id) {
    cancelStars();
    if (dialogOpen()) return;
    closeSettings(mobileLayout.matches);
    $(id).showModal();
}

function setSettingsOpen(open, restoreFocus = false) {
    const panel = $('settings-panel'), trigger = $('more-btn');
    if (!open && !panel.hidden && restoreFocus) trigger.focus();
    panel.hidden = !open;
    $('settings-backdrop').hidden = !open || !mobileLayout.matches;
    trigger.setAttribute('aria-expanded', String(open));
    if (open && mobileLayout.matches) panel.scrollTop = 0;
}

function closeSettings(restoreFocus = false) {
    setSettingsOpen(false, restoreFocus);
}

function placeMenuControls() {
    const dock = document.querySelector('.dock'), share = $('share-btn');
    closeSettings();
    if (mobileLayout.matches) {
        $('mobile-actions').append(musicButton, share);
        $('mobile-controls').append(dock);
    } else {
        document.querySelector('.top-actions').prepend(musicButton, share);
        document.querySelector('.bottom').insertBefore(dock, document.querySelector('.footnote'));
    }
}

function setMode(mode) {
    cancelStars();
    skipIntro();
    STATE.mode = mode;
    STATE.focusTarget = null;
    updateUI();
}

function setImmersive(enabled) {
    document.body.classList.toggle('ui-hidden', enabled);
    $('restore-btn').hidden = !enabled || demo;
    closeSettings();
}

function updateMusicButton() {
    const active = isMusicPlaying();
    const label = active ? '暂停音乐' : '播放音乐';
    musicButton.setAttribute('aria-pressed', String(active));
    musicButton.setAttribute('aria-label', label);
    musicButton.title = label;
    musicButton.querySelector('.action-label').textContent = label;
    musicButton.querySelector('use').setAttribute('href', active ? '#i-music' : '#i-muted');
}

function setSettings(value, changeURL = false) {
    Object.assign(settings, normalizeSettings(value));
    applyTheme();
    setParticleTheme();
    setParticleName(settings.name);
    $('dedication').textContent = settings.name ? `A LITTLE WISH FOR ${settings.name}` : 'A LITTLE WISH FOR YOU';
    $('subtitle').textContent = settings.name ? `${settings.name}，愿你的每一个心愿，都被星光点亮。` : '愿你的每一个心愿，都被星光点亮。';
    document.querySelectorAll('[data-theme]').forEach(button => button.setAttribute('aria-pressed', String(button.dataset.theme === settings.theme)));
    if (changeURL) {
        const url = new URL(shareURL(settings));
        const current = new URL(location.href);
        for (const key of ['quality', 'demo']) if (current.searchParams.has(key)) url.searchParams.set(key, current.searchParams.get(key));
        history.replaceState(null, '', url);
    }
}

function shareDraft() {
    return normalizeSettings({ name: $('recipient').value, from: $('sender').value, wish: $('custom-wish').value, theme: settings.theme });
}

function refreshShareLink() {
    $('share-link').value = shareURL(shareDraft(), local ? publicBase : location.href);
}

function openShare() {
    $('recipient').value = settings.name;
    $('sender').value = settings.from;
    $('custom-wish').value = settings.wish;
    refreshShareLink();
    showDialog('share-dialog');
}

async function copyShare(event) {
    event.preventDefault();
    refreshShareLink();
    const link = $('share-link');
    try {
        await navigator.clipboard.writeText(link.value);
        toast(local ? '链接已复制，第二版上线后即可分享' : '专属链接已复制');
        $('share-dialog').close();
    } catch {
        link.focus(); link.select();
        try {
            if (document.execCommand('copy')) {
                $('share-dialog').close();
                toast(local ? '链接已复制，第二版上线后即可分享' : '专属链接已复制');
            }
            else toast('请长按或按 Ctrl+C 复制链接');
        } catch { toast('请长按或按 Ctrl+C 复制链接'); }
    }
}

function showWish(secret = false) {
    $('wish-to').textContent = secret ? 'A SECRET WISH' : settings.name ? `TO ${settings.name}` : 'A WISH FOR YOU';
    $('wish-title').textContent = secret ? '你就是最美的星光' : 'Merry Christmas';
    $('wish-message').textContent = secret ? `${settings.name ? settings.name + '，' : ''}愿你永远被温柔以待，\n永远拥有热爱生活、相信美好的勇气。` : settings.wish || DEFAULT_WISH;
    $('wish-sign').textContent = settings.from ? `From ${settings.from}` : 'With love, always.';
    showDialog('wish-dialog');
}

function openGift() {
    cancelStars();
    if (demo || dialogOpen()) return;
    closeSettings(mobileLayout.matches);
    const accepted = requestGift(({ x, y }) => {
        giftBurst(x, y); chime(true);
    }, () => {
        heartRain(.8);
        showWish();
    });
    if (accepted) updateUI();
}

function onHeart(x, y, secretEnabled) {
    burst(x, y, .7); heartRain(); chime();
    if (!secretEnabled) return;
    const now = performance.now();
    heartTaps = heartTaps.filter(time => now - time < 2000);
    heartTaps.push(now);
    if (heartTaps.length >= 3) {
        heartTaps = [];
        heartRain(2);
        showWish(true);
    }
}

function bindPointer(canvas) {
    const pointers = new Set();
    let tap = null, timer, held = false, lastTap = null;

    function cancelPress() {
        clearTimeout(timer);
        if (stars.owner === 'pointer') cancelStars();
        if (held) {
            attractAt(0, 0, false);
            controls.enableRotate = true;
        }
        held = false;
        tap = null;
    }

    canvas.addEventListener('pointerdown', event => {
        if (demo || dialogOpen() || event.button !== 0) return;
        closeSettings();
        pointers.add(event.pointerId);
        if (pointers.size !== 1) { cancelPress(); lastTap = null; return; }
        tap = { id: event.pointerId, x: event.clientX, y: event.clientY, startX: event.clientX, startY: event.clientY };
        timer = setTimeout(() => {
            if (!tap || pointers.size !== 1) return;
            held = true;
            lastTap = null;
            controls.enableRotate = false;
            if (stars.enabled && STATE.mode === 'TREE' && !isGiftOpening()) {
                cancelStars();
                gather('pointer', tap.x, tap.y);
            } else attractAt(tap.x, tap.y, true);
            burst(tap.x, tap.y, .32);
        }, 420);
    });

    window.addEventListener('pointermove', event => {
        if (tap?.id === event.pointerId) {
            tap.x = event.clientX; tap.y = event.clientY;
            if (stars.owner === 'pointer') gather('pointer', tap.x, tap.y);
            else if (held) attractAt(tap.x, tap.y, true);
            else if (Math.hypot(tap.x - tap.startX, tap.y - tap.startY) > 9) {
                cancelPress(); lastTap = null;
            }
        }
        if (pointers.has(event.pointerId) && pointers.size === 1) trail(event.clientX, event.clientY);
    }, true);

    window.addEventListener('pointerup', event => {
        pointers.delete(event.pointerId);
        if (tap?.id !== event.pointerId) return;
        const x = event.clientX, y = event.clientY;
        const wasHeld = held;
        const moved = Math.hypot(x - tap.startX, y - tap.startY) > 10;
        if (stars.owner === 'pointer') {
            sendStars('pointer');
            cancelPress();
            return;
        }
        cancelPress();
        if (wasHeld) { burst(x, y, 1.25); chime(); return; }
        if (moved || dialogOpen()) return;
        if (hitGift(x, y)) { lastTap = null; openGift(); return; }
        if (STATE.mode === 'TREE' && hitHeart(x, y)) { lastTap = null; onHeart(x, y, true); return; }
        const now = performance.now();
        if (lastTap && now - lastTap.time < 350 && Math.hypot(x - lastTap.x, y - lastTap.y) < 44) {
            lastTap = null;
            setMode(STATE.mode === 'HEART' ? 'TREE' : 'HEART');
            burst(x, y, 1.1);
            if (STATE.mode === 'HEART') heartRain(.65);
            chime();
            return;
        }
        lastTap = { x, y, time: now };
        if (STATE.mode === 'HEART' && hitHeart(x, y)) onHeart(x, y, false);
        else { burst(x, y); chime(); }
    }, true);

    window.addEventListener('pointercancel', event => {
        pointers.delete(event.pointerId); cancelPress(); lastTap = null;
    }, true);
    window.addEventListener('blur', () => { pointers.clear(); cancelPress(); lastTap = null; });
}

export function initUI(demoMode = false) {
    demo = demoMode;
    musicButton = $('music-btn');
    setSettings(settings);
    updateMusicButton();
    updateUI();
    if (demo) { setImmersive(true); return; }
    placeMenuControls();
    mobileLayout.addEventListener('change', placeMenuControls);
    const autoStart = event => {
        if (!musicButton.contains(event.target)) unlockMusic().then(updateMusicButton);
    };
    document.addEventListener('pointerdown', autoStart, { once: true, capture: true });
    document.addEventListener('click', autoStart, { once: true, capture: true });
    document.addEventListener('keydown', autoStart, { once: true, capture: true });
    musicButton.addEventListener('click', async () => { await toggleMusic(); updateMusicButton(); });
    document.querySelectorAll('.shape-btn[data-mode]').forEach(button => button.addEventListener('click', () => {
        setMode(button.dataset.mode);
        if (mobileLayout.matches) closeSettings(true);
    }));
    $('gift-btn').addEventListener('click', openGift);
    $('share-btn').addEventListener('click', openShare);
    $('more-btn').addEventListener('click', () => setSettingsOpen($('settings-panel').hidden));
    $('close-settings').addEventListener('click', () => closeSettings(true));
    $('settings-backdrop').addEventListener('click', () => closeSettings(true));
    $('theme-options').addEventListener('click', event => {
        const theme = event.target.closest('[data-theme]')?.dataset.theme;
        if (theme) setSettings({ ...settings, theme }, true);
    });
    $('replay-btn').addEventListener('click', () => { cancelStars(); closeSettings(mobileLayout.matches); replayIntro(); updateUI(); });
    $('hide-btn').addEventListener('click', () => setImmersive(true));
    $('restore-btn').addEventListener('click', () => setImmersive(false));
    $('help-btn').addEventListener('click', () => showDialog('help-dialog'));
    $('save-btn').addEventListener('click', async () => {
        const button = $('save-btn');
        button.disabled = true;
        try { toast(await saveImage() ? '图片已保存' : '无法保存图片'); }
        catch { toast('无法保存图片'); }
        finally { button.disabled = false; }
    });
    $('file-input').addEventListener('change', handleImageUpload);
    $('folder-input').addEventListener('change', handleImageUpload);
    $('hold-stars').checked = stars.enabled;
    $('hand-follow').checked = handMotion.enabled;
    $('hold-stars').addEventListener('change', event => {
        cancelStars();
        resetHandMotion();
        stars.enabled = event.target.checked;
        $('hand-follow').disabled = stars.enabled;
        if (stars.enabled) {
            setMode('TREE');
            toast(cameraActive ? '张掌停留，握拳后再张手' : '长按聚光，拖动后松手送祝福');
        }
    });
    $('hand-follow').addEventListener('change', event => {
        handMotion.enabled = event.target.checked;
        resetHandMotion();
    });
    $('camera-btn').addEventListener('click', async () => {
        const button = $('camera-btn');
        if (cameraActive) {
            stopGestures(); cameraActive = false;
        } else {
            button.disabled = true;
            try { cameraActive = await initGestures(); }
            catch { cameraActive = false; }
            finally { button.disabled = false; }
            if (!cameraActive) toast('摄像头或手势模型不可用');
        }
        button.setAttribute('aria-pressed', String(cameraActive));
        button.querySelector('span').textContent = cameraActive ? '关闭手势' : '开启手势';
        $('webcam-wrapper').hidden = !cameraActive;
        if (cameraActive) closeSettings(mobileLayout.matches);
    });
    addEventListener('pagehide', stopGestures);
    $('share-form').addEventListener('input', refreshShareLink);
    $('share-form').addEventListener('submit', copyShare);
    $('preview-btn').addEventListener('click', () => {
        setSettings(shareDraft(), true);
        $('share-dialog').close(); setMode('NAME');
    });
    document.querySelectorAll('[data-close]').forEach(button => button.addEventListener('click', () => button.closest('dialog').close()));
    bindPointer(renderer.domElement);
    addEventListener('keydown', event => {
        if (event.altKey || event.ctrlKey || event.metaKey || dialogOpen() || ['INPUT', 'TEXTAREA'].includes(event.target?.tagName)) return;
        const modes = { t: 'TREE', s: 'SCATTER', '1': 'TREE', '2': 'SCATTER', '3': 'HEART', '4': 'GREETING', '5': 'NAME' };
        const key = event.key.toLowerCase();
        if (modes[key]) setMode(modes[key]);
        else if (key === 'h') setImmersive(!document.body.classList.contains('ui-hidden'));
        else if (key === 'escape') { closeSettings(true); setImmersive(false); }
        else if (key === 'd') $('debug-info').hidden = !$('debug-info').hidden;
    });
}

export function updateUI() {
    if (lastMode !== STATE.mode) {
        lastMode = STATE.mode;
        document.querySelectorAll('[data-mode]').forEach(button => button.setAttribute('aria-pressed', String(button.dataset.mode === lastMode)));
        const label = $('shape-label');
        label.replaceChildren(document.createElement('span'), ` ${shapeLabels[lastMode] || ''} `, document.createElement('span'));
    }
    $('gift-btn').disabled = isGiftOpening();
}

export function setStatus(text) { $('status-info').textContent = text; }
export function setDebug(text) { $('debug-info').textContent = text; }

export function hideLoader() {
    const loader = $('loader');
    loader.style.opacity = '0';
    setTimeout(() => { loader.hidden = true; }, 650);
}
