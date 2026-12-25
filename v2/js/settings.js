export const THEMES = {
    pink: { color: '#f1b9d3', rgb: '241 185 211', particle: 0xff9ac6, spark: ['#ffe8f4', '#ff9ac6', '#f8dbaa'] },
    ice: { color: '#acd8ff', rgb: '172 216 255', particle: 0x77baff, spark: ['#edfaff', '#8fcaff', '#b7e9f4'] },
    gold: { color: '#f5cf9d', rgb: '245 207 157', particle: 0xffc270, spark: ['#fff1d6', '#ffce8e', '#f8a6a3'] },
    aurora: { color: '#9be7c5', rgb: '155 231 197', particle: 0x69e5ad, spark: ['#d6fff0', '#76e5b3', '#b4e0ff'] },
    flow: { color: '#e4d1f5', rgb: '228 209 245', particle: 0xff9ac6, spark: ['#ffabd1', '#9dccff', '#80e5ba', '#f5ce92'] },
};

export const DEFAULT_WISH = '愿你所爱的人平安喜乐，\n也愿你的每一个小小心愿都被点亮。\n圣诞快乐，万事胜意。';

function limit(value, length) {
    return Array.from(String(value ?? '').replace(/[\u0000-\u0008\u000b-\u001f]/g, '').trim()).slice(0, length).join('');
}

export function normalizeSettings(input) {
    return {
        name: limit(input.name, 24).replace(/[\r\n]+/g, ' '),
        from: limit(input.from, 24).replace(/[\r\n]+/g, ' '),
        wish: limit(input.wish, 120),
        theme: Object.prototype.hasOwnProperty.call(THEMES, input.theme) ? input.theme : 'pink',
    };
}

const query = new URLSearchParams(location.search);
export const settings = normalizeSettings(Object.fromEntries(query));

export function shareURL(input, base = location.href) {
    const value = normalizeSettings(input);
    const url = new URL(base);
    url.search = '';
    url.hash = '';
    if (value.name) url.searchParams.set('name', value.name);
    if (value.from) url.searchParams.set('from', value.from);
    if (value.wish) url.searchParams.set('wish', value.wish);
    if (value.theme !== 'pink') url.searchParams.set('theme', value.theme);
    return url.href;
}

export function applyTheme() {
    const theme = THEMES[settings.theme];
    document.documentElement.style.setProperty('--accent', theme.color);
    document.documentElement.style.setProperty('--accent-rgb', theme.rgb);
}
