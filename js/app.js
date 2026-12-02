import { supabase } from './supabaseClient.js';
import { uploadImageToStorage } from './storage.js';
import { MiniGamesController } from './games.js';

const DEFAULT_WORD_IMG = 'https://placehold.co/640x400/EAE2D3/5C4D40?text=Ti%E1%BA%BFng+H%C3%A0+T%C4%A9nh';
const DEFAULT_COMMUNITY_IMG = 'https://placehold.co/640x400/EAE2D3/5C4D40?text=H%C3%A0+T%C4%A9nh';

const WORDS_PER_PAGE = 9;
const VIDEOS_PER_PAGE = 6;
const COMMUNITY_PER_PAGE = 6;
const ADMIN_PAGE_SIZE = 15;
const MAIN_TABS = ['dictionary', 'videos', 'community', 'games', 'about', 'admin'];
const ADMIN_SUB_TABS = ['pending', 'words', 'videos', 'posts'];

const state = {
    isAdmin: false,
    user: null,
    profile: null,
    approvedWords: [],
    pendingWords: [],
    approvedVideos: [],
    pendingVideos: [],
    approvedPosts: [],
    pendingPosts: [],
    currentVideoTab: 'all',
    selectedWordId: null,
    selectedPostId: null,
    activeTab: 'dictionary',       // 'dictionary' | 'videos' | 'community' | 'games' | 'about' | 'admin'
    activeAdminSubTab: 'pending',  // 'pending' | 'words' | 'videos' | 'posts'
    activeLetter: '',
    communitySearch: '',
    cloudStatus: { status: 'syncing', text: 'Đang kết nối...' },
    wordPage: 1,
    videoPage: 1,
    communityPage: 1,
    adminWordPage: 1,
    adminVideoPage: 1,
    adminPostPage: 1,
    adminWordSearch: '',
    adminVideoSearch: '',
    adminPostSearch: ''
};

const games = new MiniGamesController('gameActiveBox');

function escapeHtml(str) {
    if (!str) return '';
    return String(str)
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&#039;');
}

function sanitizeHttpUrl(url) {
    if (!url) return null;
    const trimmed = String(url).trim();
    if (!trimmed) return null;
    try {
        const parsed = new URL(trimmed);
        if (parsed.protocol === 'http:' || parsed.protocol === 'https:') {
            return parsed.href;
        }
    } catch {
        return null;
    }
    return null;
}

function linkifySafeText(text) {
    if (!text) return '';
    const str = String(text);
    const urlRegex = /https?:\/\/[^\s<>"'`]+/gi;
    let result = '';
    let lastIndex = 0;

    for (const match of str.matchAll(urlRegex)) {
        const matchIndex = match.index;
        let rawUrl = match[0];
        let trailing = '';

        while (rawUrl.length > 0) {
            const lastChar = rawUrl.slice(-1);
            if (/[.,;:!?]/.test(lastChar)) {
                trailing = lastChar + trailing;
                rawUrl = rawUrl.slice(0, -1);
            } else if (lastChar === ')') {
                const opens = (rawUrl.match(/\(/g) || []).length;
                const closes = (rawUrl.match(/\)/g) || []).length;
                if (closes > opens) {
                    trailing = lastChar + trailing;
                    rawUrl = rawUrl.slice(0, -1);
                } else {
                    break;
                }
            } else {
                break;
            }
        }

        result += escapeHtml(str.slice(lastIndex, matchIndex));

        const safeUrl = sanitizeHttpUrl(rawUrl);
        if (safeUrl) {
            result += `<a href="${escapeHtml(safeUrl)}" target="_blank" rel="noopener noreferrer" class="text-terracotta underline hover:text-terracotta-dark font-medium break-all">${escapeHtml(rawUrl)}</a>`;
        } else {
            result += escapeHtml(rawUrl);
        }

        result += escapeHtml(trailing);
        lastIndex = matchIndex + match[0].length;
    }

    result += escapeHtml(str.slice(lastIndex));
    return result;
}

function extractYouTubeId(url) {
    if (!url) return null;
    const patterns = [
        /(?:youtube\.com\/watch\?v=|youtu\.be\/|youtube\.com\/embed\/|youtube\.com\/shorts\/)([a-zA-Z0-9_-]{11})/
    ];
    for (const pattern of patterns) {
        const match = url.match(pattern);
        if (match && match[1]) return match[1];
    }
    return null;
}

// --- TOAST & TRẠNG THÁI KẾT NỐI ---
let toastTimer = null;
function showToast(message, isError = false) {
    const toast = document.getElementById('toast');
    const toastMsg = document.getElementById('toastMsg');
    if (!toast || !toastMsg) return;

    const icon = toast.querySelector('i');
    if (icon) {
        icon.className = isError
            ? 'fa-solid fa-circle-exclamation text-rose-400 text-base'
            : 'fa-solid fa-circle-check text-amber-400 text-base';
    }

    toastMsg.textContent = message;
    toast.classList.remove('translate-y-24', 'opacity-0');

    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => {
        toast.classList.add('translate-y-24', 'opacity-0');
    }, 3200);
}

function updateCloudStatusVisibility() {
    const dotWrapper = document.getElementById('cloudStatusDot');
    const statusText = document.getElementById('cloudStatusText');
    if (!dotWrapper || !statusText) return;

    const { status, text } = state.cloudStatus;
    const shouldShow = state.isAdmin || status === 'error';

    dotWrapper.className = 'ed-cloud-status flex-shrink-0';
    if (status === 'connected') dotWrapper.classList.add('is-connected');
    else if (status === 'error') dotWrapper.classList.add('is-error');
    if (!shouldShow) dotWrapper.classList.add('hidden');

    const dot = dotWrapper.querySelector('span:first-child');
    statusText.textContent = text;
    if (dot) {
        if (status === 'connected') dot.className = 'w-1.5 h-1.5 rounded-full bg-sage';
        else if (status === 'error') dot.className = 'w-1.5 h-1.5 rounded-full bg-rose-700';
        else dot.className = 'w-1.5 h-1.5 rounded-full bg-amber-600 animate-ping';
    }
}

function setCloudStatus(status, text) {
    state.cloudStatus = { status, text };
    updateCloudStatusVisibility();
}

function isPressPost(post, safeSourceUrl) {
    if (safeSourceUrl) return true;
    const author = String(post?.author || '');
    return /(?:báo|cổng thông tin|đài|ttxvn|vnexpress|tuổi trẻ|thanh niên|nhân dân|dantri|vietnamnet|vtv|vov)/i.test(author);
}

function getSourceDisplayName(safeSourceUrl, author) {
    const trimmedAuthor = String(author || '').trim();
    if (trimmedAuthor && /(?:báo|cổng thông tin|đài|ttxvn|vnexpress|tuổi trẻ|thanh niên|nhân dân|dantri|vietnamnet|vtv|vov)/i.test(trimmedAuthor)) {
        return trimmedAuthor;
    }
    try {
        return new URL(safeSourceUrl).hostname.replace(/^www\./, '');
    } catch {
        return trimmedAuthor || 'Nguồn tham khảo';
    }
}

function resolveEditorialImg(url, fallback) {
    const safe = sanitizeHttpUrl(url);
    if (!safe) return fallback;
    if (/placehold\.co|via\.placeholder\.com/i.test(safe) && !safe.includes('EAE2D3')) {
        return fallback;
    }
    return safe;
}

// --- CHUẨN HÓA CHỮ CÁI, ĐỐI CHIẾU TRÙNG & PHÂN TRANG DÙNG CHUNG ---
function normalizeFirstChar(word) {
    if (!word) return '';
    const first = String(word).trim().normalize('NFC').charAt(0);
    if (!first) return '';
    if (first === 'đ' || first === 'Đ') return 'Đ';
    return first.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toUpperCase();
}

function normalizeWordExact(text) {
    return String(text || '')
        .trim()
        .replace(/\s+/g, ' ')
        .normalize('NFC')
        .toLowerCase();
}

function normalizeWordFolded(text) {
    return normalizeWordExact(text)
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .replace(/đ/g, 'd');
}

function findDuplicateWords(rawWord, { excludeId = null, includePending = true } = {}) {
    const exactKey = normalizeWordExact(rawWord);
    const foldedKey = normalizeWordFolded(rawWord);
    const result = {
        exactApproved: [],
        foldedApproved: [],
        exactPending: [],
        foldedPending: []
    };

    if (!exactKey) return result;

    const classify = (list, exactBucket, foldedBucket) => {
        for (const item of list) {
            if (!item || !item.word) continue;
            if (excludeId !== null && item.id === excludeId) continue;
            const itemExact = normalizeWordExact(item.word);
            if (itemExact === exactKey) {
                exactBucket.push(item);
            } else if (foldedKey && normalizeWordFolded(item.word) === foldedKey) {
                foldedBucket.push(item);
            }
        }
    };

    classify(state.approvedWords, result.exactApproved, result.foldedApproved);
    if (includePending) {
        classify(state.pendingWords, result.exactPending, result.foldedPending);
    }
    return result;
}

function paginateItems(items, currentPage, pageSize) {
    const totalPages = Math.max(1, Math.ceil(items.length / pageSize));
    const safePage = Math.min(Math.max(1, currentPage), totalPages);
    const start = (safePage - 1) * pageSize;
    return {
        pageItems: items.slice(start, start + pageSize),
        currentPage: safePage,
        totalPages
    };
}

function renderPagination(containerId, totalItems, currentPage, totalPages, onPageFnName) {
    const container = document.getElementById(containerId);
    if (!container) return;

    if (totalItems === 0) {
        container.innerHTML = '';
        return;
    }

    const pages = [];
    if (totalPages <= 7) {
        for (let i = 1; i <= totalPages; i++) pages.push(i);
    } else {
        pages.push(1);
        const start = Math.max(2, currentPage - 1);
        const end = Math.min(totalPages - 1, currentPage + 1);
        if (start > 2) pages.push('...');
        for (let i = start; i <= end; i++) pages.push(i);
        if (end < totalPages - 1) pages.push('...');
        pages.push(totalPages);
    }

    const prevBtn = `
        <button type="button" class="page-btn gap-1" onclick="${onPageFnName}(${currentPage - 1})" ${currentPage <= 1 ? 'disabled' : ''}>
            <svg class="ed-icon ed-icon-sm" viewBox="0 0 24 24" aria-hidden="true"><polyline points="15 18 9 12 15 6"/></svg>
            <span>Trang trước</span>
        </button>
    `;

    const pageBtns = pages.map(p => {
        if (p === '...') {
            return `<span class="px-1.5 text-sm text-vintage-700 select-none">...</span>`;
        }
        return `<button type="button" class="page-btn ${p === currentPage ? 'active' : ''}" onclick="${onPageFnName}(${p})">${p}</button>`;
    }).join('');

    const nextBtn = `
        <button type="button" class="page-btn gap-1" onclick="${onPageFnName}(${currentPage + 1})" ${currentPage >= totalPages ? 'disabled' : ''}>
            <span>Trang sau</span>
            <svg class="ed-icon ed-icon-sm" viewBox="0 0 24 24" aria-hidden="true"><polyline points="9 18 15 12 9 6"/></svg>
        </button>
    `;

    const info = `<span class="text-sm font-medium text-vintage-700 ml-1 sm:ml-2">Trang ${currentPage} / ${totalPages}</span>`;
    container.innerHTML = `${prevBtn}<div class="flex items-center gap-1 flex-wrap justify-center">${pageBtns}</div>${nextBtn}${info}`;
}

// --- ĐIỀU HƯỚNG TAB CHÍNH & SUB-TAB ADMIN ---
function applyMainTabVisibility() {
    if (!state.isAdmin && state.activeTab === 'admin') {
        state.activeTab = 'dictionary';
    }

    MAIN_TABS.forEach(tab => {
        const panel = document.getElementById(`panel-${tab}`);
        const navBtn = document.getElementById(`navTab-${tab}`);
        const isCurrent = tab === state.activeTab && (tab !== 'admin' || state.isAdmin);
        if (panel) panel.classList.toggle('hidden', !isCurrent);
        if (navBtn) navBtn.classList.toggle('active', isCurrent);
    });

    const navTabAdmin = document.getElementById('navTab-admin');
    if (navTabAdmin) navTabAdmin.classList.toggle('hidden', !state.isAdmin);

    const heroSection = document.getElementById('heroSection');
    if (heroSection) heroSection.classList.toggle('hidden', state.activeTab !== 'dictionary');

    const videosHero = document.getElementById('videosHero');
    if (videosHero) videosHero.classList.toggle('hidden', state.activeTab !== 'videos');

    const communityHero = document.getElementById('communityHero');
    if (communityHero) communityHero.classList.toggle('hidden', state.activeTab !== 'community');

    const gamesHero = document.getElementById('gamesHero');
    if (gamesHero) gamesHero.classList.toggle('hidden', state.activeTab !== 'games');

    const totalPending = state.pendingWords.length + state.pendingVideos.length + state.pendingPosts.length;
    const noticeBar = document.getElementById('adminNoticeBar');
    if (noticeBar) {
        const showBanner = state.isAdmin && totalPending > 0 && state.activeTab !== 'admin';
        noticeBar.classList.toggle('hidden', !showBanner);
    }
}

window.switchMainTab = function (tab, subTab = null, shouldScroll = true) {
    if (!MAIN_TABS.includes(tab)) tab = 'dictionary';
    if (tab === 'admin' && !state.isAdmin) tab = 'dictionary';

    state.activeTab = tab;

    if (tab === 'admin' && subTab) {
        switchAdminSubTab(subTab);
    }

    const commModal = document.getElementById('communityDetailModal');
    if (commModal && !commModal.classList.contains('hidden')) {
        commModal.classList.remove('is-closing');
        commModal.classList.add('hidden');
        state.selectedPostId = null;
        syncBackgroundScrollLock();
    }

    applyMainTabVisibility();
    window.observeRevealElements?.();

    if (state.activeTab === 'admin' && state.isAdmin) {
        loadAdminSiteVisits();
    }

    if (shouldScroll) {
        window.scrollTo({ top: 0, behavior: 'smooth' });
    }
};

window.switchAdminSubTab = function (subTab) {
    if (!ADMIN_SUB_TABS.includes(subTab)) subTab = 'pending';
    state.activeAdminSubTab = subTab;

    ADMIN_SUB_TABS.forEach(t => {
        document.getElementById(`adminSubPanel-${t}`)?.classList.toggle('hidden', t !== subTab);
        document.getElementById(`adminSubTab-${t}`)?.classList.toggle('active', t === subTab);
    });
};

window.filterByLetter = function (letter) {
    state.activeLetter = letter || '';
    state.wordPage = 1;
    document.querySelectorAll('#letterFilter .letter-btn').forEach(btn => {
        btn.classList.toggle('active', (btn.dataset.letter || '') === state.activeLetter);
    });
    renderWords();
};

window.setWordPage = function (page) {
    state.wordPage = Math.max(1, page);
    renderWords();
    document.getElementById('panel-dictionary')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
};

window.setVideoPage = function (page) {
    state.videoPage = Math.max(1, page);
    renderVideos();
    document.getElementById('panel-videos')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
};

window.setCommunityPage = function (page) {
    state.communityPage = Math.max(1, page);
    renderCommunityPosts();
    document.getElementById('panel-community')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
};

window.setAdminWordPage = function (page) {
    state.adminWordPage = Math.max(1, page);
    renderAdminWordList();
    document.getElementById('panel-admin')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
};

window.setAdminVideoPage = function (page) {
    state.adminVideoPage = Math.max(1, page);
    renderAdminVideoList();
    document.getElementById('panel-admin')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
};

window.setAdminPostPage = function (page) {
    state.adminPostPage = Math.max(1, page);
    renderAdminPostList();
    document.getElementById('panel-admin')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
};

// --- AUTH & GIAO DIỆN HEADER / PHÂN QUYỀN ---
function updateChatHeaderAvatar() {
    const el = document.getElementById('chatUserAvatar');
    if (!el) return;
    if (!state.user) {
        el.textContent = '?';
        return;
    }
    const safeAvatar = sanitizeHttpUrl(state.profile?.avatar_url);
    if (safeAvatar) {
        el.innerHTML = `<img src="${escapeHtml(safeAvatar)}" class="w-full h-full object-cover" onerror="this.onerror=null;this.parentElement.textContent='${escapeHtml((state.profile?.full_name || state.user.email || '?').charAt(0).toUpperCase())}'">`;
    } else {
        el.textContent = (state.profile?.full_name || state.user.email || '?').charAt(0).toUpperCase();
    }
}

function updateHeaderUI() {
    const loginBtn = document.getElementById('loginBtn');
    const userMenuWrapper = document.getElementById('userMenuWrapper');
    const adminPanelLink = document.getElementById('adminPanelLink');
    const adminNotice = document.getElementById('adminImageEditNotice');
    const navTabAdmin = document.getElementById('navTab-admin');

    if (state.user) {
        if (loginBtn) loginBtn.classList.add('hidden');
        if (userMenuWrapper) userMenuWrapper.classList.remove('hidden');

        // Render Avatar
        const avatarEl = document.getElementById('userAvatarEl');
        if (avatarEl) {
            const safeAvatar = sanitizeHttpUrl(state.profile?.avatar_url);
            if (safeAvatar) {
                avatarEl.innerHTML = `<img src="${escapeHtml(safeAvatar)}" class="w-full h-full object-cover" onerror="this.onerror=null;this.parentElement.textContent='${escapeHtml((state.profile?.full_name || state.user.email || '?').charAt(0).toUpperCase())}'">`;
            } else {
                const initial = (state.profile?.full_name || state.user.email || '?').charAt(0).toUpperCase();
                avatarEl.textContent = initial;
            }
        }

        const dropName = document.getElementById('dropUserName');
        if (dropName) {
            dropName.textContent = state.profile?.full_name || state.user.email?.split('@')[0] || 'Người dùng';
        }

        const dropRole = document.getElementById('dropUserRole');
        if (dropRole) {
            dropRole.innerHTML = state.isAdmin
                ? `<span class="w-1.5 h-1.5 rounded-full bg-terracotta"></span><span>Quản trị viên (Admin)</span>`
                : `<span class="w-1.5 h-1.5 rounded-full bg-sage"></span><span>Thành viên</span>`;
        }

        if (adminPanelLink) adminPanelLink.classList.toggle('hidden', !state.isAdmin);
        if (adminNotice) adminNotice.classList.toggle('hidden', !state.isAdmin);
        if (navTabAdmin) navTabAdmin.classList.toggle('hidden', !state.isAdmin);
    } else {
        if (loginBtn) loginBtn.classList.remove('hidden');
        if (userMenuWrapper) userMenuWrapper.classList.add('hidden');
        if (adminPanelLink) adminPanelLink.classList.add('hidden');
        if (adminNotice) adminNotice.classList.add('hidden');
        if (navTabAdmin) navTabAdmin.classList.add('hidden');
        if (state.activeTab === 'admin') {
            state.activeTab = 'dictionary';
        }
    }

    updateCloudStatusVisibility();
    applyMainTabVisibility();
    renderWords();
    renderVideos();
    renderCommunityPosts();
    renderAdminPanel();
    updateChatHeaderAvatar();
}

window.updateAdminUI = updateHeaderUI;

function renderAdminPagedList({
    containerId,
    paginationId,
    items,
    keyword,
    filterFn,
    currentPage,
    setPageStateFn,
    setPageFnName,
    emptyMessage,
    renderRowFn
}) {
    const container = document.getElementById(containerId);
    if (!container) return;

    const kw = (keyword || '').trim().toLowerCase();
    const filtered = kw ? items.filter(item => filterFn(item, kw)) : items;
    const { pageItems, currentPage: safePage, totalPages } = paginateItems(filtered, currentPage, ADMIN_PAGE_SIZE);
    setPageStateFn(safePage);

    if (filtered.length === 0) {
        container.innerHTML = `<p class="text-center text-sm text-vintage-700 py-6 italic bg-vintage-100 rounded border border-vintage-300">${escapeHtml(emptyMessage)}</p>`;
        renderPagination(paginationId, 0, 1, 1, setPageFnName);
        return;
    }

    container.innerHTML = pageItems.map(renderRowFn).join('');
    renderPagination(paginationId, filtered.length, safePage, totalPages, setPageFnName);
}

function renderAdminWordList() {
    const input = document.getElementById('adminWordSearch');
    if (input) state.adminWordSearch = input.value;
    renderAdminPagedList({
        containerId: 'adminWordListContainer',
        paginationId: 'adminWordPagination',
        items: state.approvedWords,
        keyword: state.adminWordSearch,
        filterFn: (w, kw) =>
            (w.word && w.word.toLowerCase().includes(kw)) ||
            (w.meaning && w.meaning.toLowerCase().includes(kw)),
        currentPage: state.adminWordPage,
        setPageStateFn: p => { state.adminWordPage = p; },
        setPageFnName: 'setAdminWordPage',
        emptyMessage: 'Không tìm thấy từ vựng nào phù hợp.',
        renderRowFn: w => `
            <div class="ed-admin-row">
                <span class="truncate min-w-0 text-vintage-900"><b>${escapeHtml(w.word)}</b> — ${escapeHtml(w.meaning)}</span>
                <div class="flex items-center gap-1.5 flex-shrink-0">
                    <button type="button" onclick="quickEditImage(${w.id})" class="ed-btn ed-btn-secondary ed-btn-compact" title="Sửa ảnh">Sửa ảnh</button>
                    <button type="button" onclick="deleteOfficialWord(${w.id})" class="ed-btn ed-btn-danger ed-btn-compact" title="Xóa từ">Xóa từ</button>
                </div>
            </div>
        `
    });
}

function renderAdminVideoList() {
    const input = document.getElementById('adminVideoSearch');
    if (input) state.adminVideoSearch = input.value;
    renderAdminPagedList({
        containerId: 'adminVideoListContainer',
        paginationId: 'adminVideoPagination',
        items: state.approvedVideos,
        keyword: state.adminVideoSearch,
        filterFn: (v, kw) => v.title && v.title.toLowerCase().includes(kw),
        currentPage: state.adminVideoPage,
        setPageStateFn: p => { state.adminVideoPage = p; },
        setPageFnName: 'setAdminVideoPage',
        emptyMessage: 'Không tìm thấy video nào phù hợp.',
        renderRowFn: v => `
            <div class="ed-admin-row">
                <div class="flex items-center gap-3 min-w-0">
                    <span class="ed-kicker flex-shrink-0 ${v.category === 'folksong' ? '' : 'ed-kicker-sage'}">${v.category === 'folksong' ? 'Ví Giặm' : 'Giao tiếp'}</span>
                    <span class="truncate font-semibold text-vintage-900">${escapeHtml(v.title)}</span>
                </div>
                <button type="button" onclick="deleteOfficialVideo(${v.id})" class="ed-btn ed-btn-danger ed-btn-compact flex-shrink-0" title="Xóa video">Xóa</button>
            </div>
        `
    });
}

function renderAdminPostList() {
    const input = document.getElementById('adminPostSearch');
    if (input) state.adminPostSearch = input.value;
    renderAdminPagedList({
        containerId: 'adminCommunityListContainer',
        paginationId: 'adminPostPagination',
        items: state.approvedPosts,
        keyword: state.adminPostSearch,
        filterFn: (p, kw) =>
            (p.title && p.title.toLowerCase().includes(kw)) ||
            (p.author && p.author.toLowerCase().includes(kw)),
        currentPage: state.adminPostPage,
        setPageStateFn: p => { state.adminPostPage = p; },
        setPageFnName: 'setAdminPostPage',
        emptyMessage: 'Không tìm thấy bài viết nào phù hợp.',
        renderRowFn: p => `
            <div class="ed-admin-row">
                <div class="min-w-0">
                    <span class="font-bold text-vintage-900 truncate block">${escapeHtml(p.title)}</span>
                    <span class="text-xs text-vintage-700">Tác giả: ${escapeHtml(p.author)}</span>
                </div>
                <button type="button" onclick="deleteOfficialCommunity(${p.id})" class="ed-btn ed-btn-danger ed-btn-compact flex-shrink-0" title="Xóa bài viết">Xóa</button>
            </div>
        `
    });
}

window.filterAdminWordList = function () {
    state.adminWordPage = 1;
    renderAdminWordList();
};

window.filterAdminVideoList = function () {
    state.adminVideoPage = 1;
    renderAdminVideoList();
};

window.filterAdminPostList = function () {
    state.adminPostPage = 1;
    renderAdminPostList();
};

async function applySession(session) {
    state.user = session?.user || null;
    state.profile = null;
    state.isAdmin = false;

    if (state.user) {
        try {
            const { data, error } = await supabase
                .from('profiles')
                .select('full_name, avatar_url, role')
                .eq('id', state.user.id)
                .maybeSingle();

            if (!error && data) {
                state.profile = data;
                state.isAdmin = (data.role === 'admin');
            } else {
                const meta = state.user.user_metadata || {};
                const fullName = meta.full_name || meta.name || state.user.email?.split('@')[0] || 'Thành viên mới';
                const avatarUrl = meta.avatar_url || meta.picture || null;
                state.profile = {
                    full_name: fullName,
                    avatar_url: avatarUrl,
                    role: 'user'
                };
                state.isAdmin = false;
            }
        } catch (err) {
            console.error('Lỗi khi truy vấn thông tin profile:', err);
        }
    }
}

async function initAuth() {
    const { data: { session } } = await supabase.auth.getSession();
    await applySession(session);

    supabase.auth.onAuthStateChange(async (_event, newSession) => {
        await applySession(newSession);
        updateHeaderUI();
        loadAllData(false);
    });
}

// User Menu Dropdown
window.toggleUserMenu = function () {
    document.getElementById('userDropdown')?.classList.toggle('hidden');
};

window.closeUserMenu = function () {
    document.getElementById('userDropdown')?.classList.add('hidden');
};

document.addEventListener('click', (e) => {
    const wrapper = document.getElementById('userMenuWrapper');
    if (wrapper && !wrapper.contains(e.target)) {
        window.closeUserMenu();
    }
});

// Modal Login & Auth Actions
window.openLoginModal = function () {
    document.getElementById('loginModal')?.classList.remove('hidden');
};

window.closeLoginModal = function () {
    document.getElementById('loginModal')?.classList.add('hidden');
    document.getElementById('emailLoginForm')?.reset();
};

window.signInWithGoogle = async function () {
    try {
        const { error } = await supabase.auth.signInWithOAuth({
            provider: 'google',
            options: {
                redirectTo: window.location.origin
            }
        });
        if (error) throw error;
    } catch (err) {
        showToast(err.message || 'Lỗi đăng nhập Google!', true);
    }
};

window.submitEmailLogin = async function (event) {
    event.preventDefault();
    const email = document.getElementById('loginEmail')?.value.trim();
    const password = document.getElementById('loginPassword')?.value;
    const btn = document.getElementById('emailLoginBtn');

    if (!email || !password) return;

    try {
        if (btn) {
            btn.disabled = true;
            btn.textContent = 'Đang xác thực...';
        }
        const { error } = await supabase.auth.signInWithPassword({ email, password });
        if (error) throw error;

        closeLoginModal();
        showToast('Đăng nhập thành công!');
    } catch (err) {
        showToast(err.message || 'Sai email hoặc mật khẩu!', true);
    } finally {
        if (btn) {
            btn.disabled = false;
            btn.textContent = 'Đăng nhập';
        }
    }
};

window.signOut = async function () {
    try {
        await supabase.auth.signOut();
        state.user = null;
        state.profile = null;
        state.isAdmin = false;
        closeUserMenu();
        if (state.activeTab === 'admin') {
            switchMainTab('dictionary', null, false);
        }
        updateHeaderUI();
        showToast('Đã đăng xuất tài khoản!');
    } catch (err) {
        showToast(err.message || 'Lỗi đăng xuất!', true);
    }
};

// Modal Profile (Hồ sơ của tôi)
window.openProfileModal = function () {
    closeUserMenu();
    if (!state.user) {
        openLoginModal();
        return;
    }
    const modal = document.getElementById('profileModal');
    if (!modal) return;

    const avatarLarge = document.getElementById('profileAvatarLarge');
    const safeAvatar = sanitizeHttpUrl(state.profile?.avatar_url);
    if (avatarLarge) {
        if (safeAvatar) {
            avatarLarge.innerHTML = `<img src="${escapeHtml(safeAvatar)}" class="w-full h-full object-cover">`;
        } else {
            avatarLarge.textContent = (state.profile?.full_name || state.user.email || '?').charAt(0).toUpperCase();
        }
    }

    const emailDisplay = document.getElementById('profileEmailDisplay');
    if (emailDisplay) emailDisplay.textContent = state.user.email || '';

    const roleBadge = document.getElementById('profileRoleBadge');
    if (roleBadge) {
        roleBadge.textContent = state.isAdmin ? 'Quản trị viên (Admin)' : 'Thành viên cộng đồng';
        roleBadge.className = state.isAdmin ? 'ed-kicker' : 'ed-kicker ed-kicker-sage';
    }

    const nameInput = document.getElementById('profileFullName');
    if (nameInput) nameInput.value = state.profile?.full_name || '';

    modal.classList.remove('hidden');
};

window.closeProfileModal = function () {
    document.getElementById('profileModal')?.classList.add('hidden');
};

window.saveProfileName = async function () {
    if (!state.user) return;
    const nameInput = document.getElementById('profileFullName');
    const newName = nameInput?.value.trim();
    if (!newName) {
        showToast('Vui lòng nhập tên hiển thị!', true);
        return;
    }

    try {
        const { error } = await supabase
            .from('profiles')
            .update({ full_name: newName, updated_at: new Date().toISOString() })
            .eq('id', state.user.id);
        if (error) throw error;

        if (!state.profile) {
            state.profile = { full_name: newName, role: 'user' };
        } else {
            state.profile.full_name = newName;
        }

        closeProfileModal();
        updateHeaderUI();
        showToast('Đã cập nhật tên hiển thị!');
    } catch (err) {
        showToast(err.message || 'Lỗi khi cập nhật hồ sơ!', true);
    }
};

// Modal My Contributions (Từ tôi đóng góp)
window.openMyContributions = async function () {
    closeUserMenu();
    if (!state.user) {
        openLoginModal();
        return;
    }
    const modal = document.getElementById('myContribModal');
    const listEl = document.getElementById('myContribList');
    if (!modal || !listEl) return;

    listEl.innerHTML = '<p class="text-xs text-vintage-700 italic py-6 text-center">Đang tải danh sách đóng góp của bạn...</p>';
    modal.classList.remove('hidden');

    try {
        const { data, error } = await supabase
            .from('words')
            .select('id, word, meaning, status, created_at')
            .eq('user_id', state.user.id)
            .order('created_at', { ascending: false });

        if (error) throw error;

        if (!data || data.length === 0) {
            listEl.innerHTML = '<p class="text-sm text-vintage-700 italic py-8 text-center bg-vintage-200/40 rounded border border-vintage-300">Bạn chưa đóng góp từ vựng nào. Hãy bấm nút "Đóng góp từ ngữ" để chia sẻ từ đầu tiên nhé!</p>';
            return;
        }

        listEl.innerHTML = data.map(w => {
            let statusBadge = '';
            if (w.status === 'approved') {
                statusBadge = '<span class="ed-kicker ed-kicker-sage flex-shrink-0">Đã duyệt</span>';
            } else if (w.status === 'pending') {
                statusBadge = '<span class="ed-kicker flex-shrink-0">Chờ duyệt</span>';
            } else {
                statusBadge = '<span class="ed-kicker text-rose-800 flex-shrink-0">Từ chối</span>';
            }

            const dateStr = w.created_at ? new Date(w.created_at).toLocaleDateString('vi-VN') : '';

            return `
                <div class="ed-admin-row">
                    <div class="min-w-0">
                        <div class="flex items-center gap-1.5 flex-wrap">
                            <span class="font-bold text-base font-serif text-terracotta">${escapeHtml(w.word)}</span>
                            <span class="text-vintage-700 text-sm">— ${escapeHtml(w.meaning)}</span>
                        </div>
                        ${dateStr ? `<span class="text-xs text-vintage-700 block mt-0.5">Ngày gửi: ${dateStr}</span>` : ''}
                    </div>
                    ${statusBadge}
                </div>
            `;
        }).join('');
    } catch (err) {
        listEl.innerHTML = `<p class="text-sm text-rose-800 py-4 text-center">Lỗi tải dữ liệu: ${escapeHtml(err.message)}</p>`;
    }
};

window.closeMyContributions = function () {
    document.getElementById('myContribModal')?.classList.add('hidden');
};

window.toggleAdminMode = function () {
    if (state.user) {
        signOut();
    } else {
        openLoginModal();
    }
};

// --- TẢI DỮ LIỆU TỪ SUPABASE ---
async function loadAllData(showNotify = false) {
    setCloudStatus('syncing', 'Đang đồng bộ...');
    try {
        const [wordsRes, videosRes, postsRes] = await Promise.all([
            supabase.from('words').select('*').order('created_at', { ascending: false }),
            supabase.from('videos').select('*').order('created_at', { ascending: false }),
            supabase.from('community_posts').select('*').order('created_at', { ascending: false })
        ]);

        if (wordsRes.error) throw wordsRes.error;
        if (videosRes.error) throw videosRes.error;
        if (postsRes.error) throw postsRes.error;

        const allWords = wordsRes.data || [];
        const allVideos = videosRes.data || [];
        const allPosts = postsRes.data || [];

        state.approvedWords = allWords.filter(item => item.status === 'approved');
        state.pendingWords = allWords.filter(item => item.status === 'pending');

        state.approvedVideos = allVideos.filter(item => item.status === 'approved');
        state.pendingVideos = allVideos.filter(item => item.status === 'pending');

        state.approvedPosts = allPosts.filter(item => item.status === 'approved');
        state.pendingPosts = allPosts.filter(item => item.status === 'pending');

        renderWords();
        renderVideos();
        renderCommunityPosts();
        renderAdminPanel();
        if (state.isAdmin && state.activeTab === 'admin') {
            await loadAdminSiteVisits();
        }
        games.setWords(state.approvedWords);

        setCloudStatus('connected', 'Đã đồng bộ Supabase');
        if (showNotify) showToast('Đã cập nhật dữ liệu mới nhất từ đám mây!');
    } catch (err) {
        console.error('Lỗi tải dữ liệu:', err);
        setCloudStatus('error', 'Lỗi kết nối');
        showToast('Không thể tải dữ liệu từ Supabase. Kiểm tra kết nối mạng!', true);
    }
}

window.syncFromCloud = function (notify = true) {
    loadAllData(notify);
};

// --- HIỂN THỊ & LỌC TỪ VỰNG ---
function renderWords() {
    const grid = document.getElementById('wordGrid');
    const emptyState = document.getElementById('emptyState');
    const resultCount = document.getElementById('resultCount');
    const keyword = (document.getElementById('searchInput')?.value || '').trim().toLowerCase();
    const letter = state.activeLetter;

    if (!grid) return;

    const filtered = state.approvedWords.filter(w => {
        const matchKeyword = !keyword || (
            (w.word && w.word.toLowerCase().includes(keyword)) ||
            (w.meaning && w.meaning.toLowerCase().includes(keyword)) ||
            (w.context && w.context.toLowerCase().includes(keyword)) ||
            (w.poetry && w.poetry.toLowerCase().includes(keyword))
        );
        const matchLetter = !letter || normalizeFirstChar(w.word) === letter;
        return matchKeyword && matchLetter;
    });

    if (resultCount) resultCount.textContent = `${filtered.length} từ`;

    if (filtered.length === 0) {
        grid.innerHTML = '';
        state.wordPage = 1;
        emptyState?.classList.remove('hidden');
        renderPagination('wordPagination', 0, 1, 1, 'setWordPage');
        return;
    }

    const { pageItems, currentPage, totalPages } = paginateItems(filtered, state.wordPage, WORDS_PER_PAGE);
    state.wordPage = currentPage;

    emptyState?.classList.add('hidden');
    grid.innerHTML = pageItems.map(item => {
        const imgSrc = resolveEditorialImg(item.image_url, DEFAULT_WORD_IMG);
        const adminControls = state.isAdmin ? `
            <div class="flex items-center gap-1.5 flex-shrink-0" onclick="event.stopPropagation()">
                <button type="button" onclick="quickEditImage(${item.id})" class="ed-btn ed-btn-secondary ed-btn-compact" title="Sửa ảnh">Sửa ảnh</button>
                <button type="button" onclick="deleteOfficialWord(${item.id})" class="ed-btn ed-btn-danger ed-btn-compact" title="Xóa từ này">Xóa</button>
            </div>
        ` : '';

        return `
            <article onclick="openWordDetail(${item.id})" class="ed-card ed-card-clickable ed-word-card">
                <div class="ed-card-media">
                    <img src="${escapeHtml(imgSrc)}" alt="${escapeHtml(item.word)}" onerror="this.onerror=null;this.src='${DEFAULT_WORD_IMG}'">
                </div>
                <div class="ed-card-body">
                    <div class="flex items-center justify-between gap-2">
                        <span class="ed-kicker">Phương ngữ</span>
                        ${adminControls}
                    </div>
                    <h4 class="ed-card-title">${escapeHtml(item.word)}</h4>
                    <div>
                        <p class="text-sm font-semibold text-vintage-900 line-clamp-2">${escapeHtml(item.meaning)}</p>
                    </div>
                    <p class="ed-context-quote line-clamp-2">
                        "${escapeHtml(item.context || 'Đang cập nhật ngữ cảnh...')}"
                    </p>
                </div>
            </article>
        `;
    }).join('');

    renderPagination('wordPagination', filtered.length, currentPage, totalPages, 'setWordPage');
    window.observeRevealElements?.();
}

window.filterDictionary = function () {
    state.wordPage = 1;
    renderWords();
};

function syncBackgroundScrollLock() {
    const detailOpen = !document.getElementById('detailModal')?.classList.contains('hidden');
    const readerOpen = !document.getElementById('communityDetailModal')?.classList.contains('hidden');
    const shouldLock = detailOpen || readerOpen;
    document.documentElement.classList.toggle('ed-scroll-locked', shouldLock);
    document.body.classList.toggle('ed-scroll-locked', shouldLock);
}

// --- MODAL CHI TIẾT TỪ & PHÁT ÂM ---
window.openWordDetail = function (id) {
    const wordObj = state.approvedWords.find(w => w.id === id);
    if (!wordObj) return;

    state.selectedWordId = id;
    document.getElementById('modalImage').src = resolveEditorialImg(wordObj.image_url, DEFAULT_WORD_IMG);
    document.getElementById('modalWord').textContent = wordObj.word;
    document.getElementById('modalMeaning').textContent = wordObj.meaning;
    document.getElementById('modalContext').textContent = wordObj.context ? `"${wordObj.context}"` : 'Chưa có ngữ cảnh minh họa.';
    document.getElementById('modalPoetry').textContent = wordObj.poetry || 'Chưa có câu ca dao, tục ngữ liên quan.';

    const editBtn = document.getElementById('modalEditImgBtn');
    const delBtn = document.getElementById('modalDeleteWordBtn');
    if (state.isAdmin) {
        editBtn?.classList.remove('hidden');
        delBtn?.classList.remove('hidden');
    } else {
        editBtn?.classList.add('hidden');
        delBtn?.classList.add('hidden');
    }

    document.getElementById('detailModal')?.classList.remove('hidden');
    syncBackgroundScrollLock();
};

window.closeModal = function () {
    document.getElementById('detailModal')?.classList.add('hidden');
    state.selectedWordId = null;
    syncBackgroundScrollLock();
};

window.speakNativeWord = function () {
    const wordText = document.getElementById('modalWord')?.textContent;
    if (!wordText || !('speechSynthesis' in window)) {
        showToast('Trình duyệt không hỗ trợ đọc giọng nói.', true);
        return;
    }
    window.speechSynthesis.cancel();
    const utterance = new SpeechSynthesisUtterance(wordText);
    utterance.lang = 'vi-VN';
    utterance.rate = 0.9;
    window.speechSynthesis.speak(utterance);
};

// --- VIDEO GIAO TIẾP & VÍ GIẶM ---
function renderVideos() {
    const grid = document.getElementById('videoGrid');
    if (!grid) return;

    const list = state.approvedVideos.filter(v =>
        state.currentVideoTab === 'all' ? true : v.category === state.currentVideoTab
    );

    if (list.length === 0) {
        grid.innerHTML = `<p class="col-span-full text-center text-sm text-vintage-700 py-8 italic">Chưa có video nào trong mục này.</p>`;
        state.videoPage = 1;
        renderPagination('videoPagination', 0, 1, 1, 'setVideoPage');
        return;
    }

    const { pageItems, currentPage, totalPages } = paginateItems(list, state.videoPage, VIDEOS_PER_PAGE);
    state.videoPage = currentPage;

    grid.innerHTML = pageItems.map(vid => {
        const videoId = extractYouTubeId(vid.youtube_url);
        const embedUrl = videoId ? `https://www.youtube.com/embed/${videoId}` : '';
        const isFolk = vid.category === 'folksong';
        const kickerClass = isFolk ? '' : 'ed-kicker-sage';
        const badgeText = isFolk ? 'Ví Giặm' : 'Giao tiếp';

        const deleteBtn = state.isAdmin ? `
            <button type="button" onclick="deleteOfficialVideo(${vid.id})" class="ed-btn ed-btn-danger ed-btn-compact flex-shrink-0" title="Xóa video">Xóa</button>
        ` : '';

        return `
            <article class="ed-card ed-video-card">
                <div class="ed-video-media">
                    ${embedUrl
                ? `<iframe src="${embedUrl}" frameborder="0" allowfullscreen loading="lazy"></iframe>`
                : `<div class="w-full h-full flex items-center justify-center text-vintage-100 text-sm p-4 text-center">Link YouTube không hợp lệ</div>`
            }
                </div>
                <div class="ed-card-body">
                    <div class="flex items-center justify-between gap-2">
                        <span class="ed-kicker ${kickerClass}">${badgeText}</span>
                        ${deleteBtn}
                    </div>
                    <h4 class="ed-card-title line-clamp-2">${escapeHtml(vid.title)}</h4>
                    <p class="ed-card-text italic line-clamp-2">${escapeHtml(vid.description || 'Đang cập nhật mô tả văn hóa...')}</p>
                </div>
            </article>
        `;
    }).join('');

    renderPagination('videoPagination', list.length, currentPage, totalPages, 'setVideoPage');
    window.observeRevealElements?.();
}

window.switchVideoTab = function (tab) {
    state.currentVideoTab = tab;
    state.videoPage = 1;
    const tabs = {
        all: document.getElementById('tabVidAll'),
        communication: document.getElementById('tabVidComm'),
        folksong: document.getElementById('tabVidSong')
    };

    Object.entries(tabs).forEach(([key, btn]) => {
        if (!btn) return;
        btn.className = key === tab ? 'ed-filter-tab active' : 'ed-filter-tab';
    });

    renderVideos();
};

// --- CỘNG ĐỒNG & DI SẢN ---
window.filterCommunityPosts = function () {
    state.communitySearch = document.getElementById('communitySearchInput')?.value || '';
    state.communityPage = 1;
    renderCommunityPosts();
};

function renderCommunityPosts() {
    const grid = document.getElementById('communityFeedGrid');
    if (!grid) return;

    const searchInput = document.getElementById('communitySearchInput');
    if (searchInput) state.communitySearch = searchInput.value;
    const kw = (state.communitySearch || '').trim().toLowerCase();

    const filteredPosts = kw
        ? state.approvedPosts.filter(p =>
            (p.title && p.title.toLowerCase().includes(kw)) ||
            (p.author && p.author.toLowerCase().includes(kw)) ||
            (p.content && p.content.toLowerCase().includes(kw))
        )
        : state.approvedPosts;

    if (filteredPosts.length === 0) {
        grid.innerHTML = `<p class="col-span-full text-center text-sm text-vintage-700 py-8 italic">${kw ? 'Không tìm thấy bài viết phù hợp với từ khóa.' : 'Chưa có bài viết cộng đồng nào.'}</p>`;
        state.communityPage = 1;
        renderPagination('communityPagination', 0, 1, 1, 'setCommunityPage');
        return;
    }

    const { pageItems, currentPage, totalPages } = paginateItems(filteredPosts, state.communityPage, COMMUNITY_PER_PAGE);
    state.communityPage = currentPage;

    grid.innerHTML = pageItems.map((post, index) => {
        const imgSrc = resolveEditorialImg(post.image_url, DEFAULT_COMMUNITY_IMG);
        const safeSourceUrl = sanitizeHttpUrl(post.source_url);
        const isPress = isPressPost(post, safeSourceUrl);
        const categoryLabel = isPress ? 'Tin từ báo' : 'Bài từ cộng đồng';
        const kickerClass = isPress ? '' : 'ed-kicker-sage';
        const sourceName = safeSourceUrl ? getSourceDisplayName(safeSourceUrl, post.author) : '';
        const issueIndex = String((currentPage - 1) * COMMUNITY_PER_PAGE + index + 1).padStart(2, '0');
        const colophonText = sourceName
            ? `Nguồn: ${sourceName}`
            : (isPress ? 'Tư liệu báo chí' : 'Lưu trữ di sản Hà Tĩnh');
        const authorLine = post.author
            ? `<p class="ed-community-byline">Đăng bởi: <span>${escapeHtml(post.author)}</span></p>`
            : '';

        const deleteBtn = state.isAdmin ? `
            <button type="button" onclick="event.stopPropagation(); deleteOfficialCommunity(${post.id})" class="ed-btn ed-btn-danger ed-btn-compact flex-shrink-0" title="Xóa bài viết">Xóa</button>
        ` : '';

        return `
            <article onclick="openCommunityDetail(${post.id})" class="ed-card ed-card-clickable ed-community-card">
                <div class="ed-card-media">
                    <img src="${escapeHtml(imgSrc)}" alt="${escapeHtml(post.title)}" onerror="this.onerror=null;this.src='${DEFAULT_COMMUNITY_IMG}'">
                </div>
                <div class="ed-card-body">
                    <div class="ed-community-kicker-row">
                        <span class="ed-kicker ${kickerClass}">${categoryLabel}</span>
                        <div class="flex items-center gap-2">
                            <span class="ed-community-folio-num" aria-hidden="true">Số ${issueIndex}</span>
                            ${deleteBtn}
                        </div>
                    </div>
                    <h4 class="ed-card-title line-clamp-2">${escapeHtml(post.title)}</h4>
                    ${authorLine}
                    <p class="ed-card-text line-clamp-3">${escapeHtml(post.content)}</p>
                </div>
                <div class="ed-card-footer ed-community-colophon">
                    <span class="ed-community-source-label">${escapeHtml(colophonText)}</span>
                    <span class="ed-community-edition-tag" aria-hidden="true">${isPress ? 'Báo chí' : 'Di sản'}</span>
                </div>
            </article>
        `;
    }).join('');

    renderPagination('communityPagination', filteredPosts.length, currentPage, totalPages, 'setCommunityPage');
    window.observeRevealElements?.();
}

function syncCommunityReaderTopOffset() {
    const modal = document.getElementById('communityDetailModal');
    const navBar = document.getElementById('mainNavBar');
    if (!modal || !navBar || modal.classList.contains('hidden')) return;
    const rect = navBar.getBoundingClientRect();
    const topPx = Math.max(0, Math.round(rect.bottom));
    modal.style.setProperty('--ed-reader-top', `${topPx}px`);
}

window.addEventListener('resize', () => {
    syncCommunityReaderTopOffset();
}, { passive: true });

window.openCommunityDetail = function (id) {
    const post = state.approvedPosts.find(p => p.id === id)
        || (state.isAdmin ? state.pendingPosts.find(p => p.id === id) : null);
    if (!post) return;

    state.selectedPostId = id;
    const imgSrc = resolveEditorialImg(post.image_url, DEFAULT_COMMUNITY_IMG);
    const safeSourceUrl = sanitizeHttpUrl(post.source_url);
    const isPress = isPressPost(post, safeSourceUrl);

    const imgEl = document.getElementById('commDetailImage');
    const badgeEl = document.getElementById('commDetailBadge');
    const titleEl = document.getElementById('commDetailTitle');
    const authorEl = document.getElementById('commDetailAuthor');
    const contentEl = document.getElementById('commDetailContent');
    const sourceBtn = document.getElementById('commDetailSourceBtn');

    if (imgEl) imgEl.src = imgSrc;
    if (badgeEl) {
        badgeEl.textContent = isPress ? 'Tin từ báo' : 'Bài từ cộng đồng';
        badgeEl.className = isPress ? 'ed-kicker' : 'ed-kicker ed-kicker-sage';
    }
    if (titleEl) titleEl.textContent = post.title || '';
    if (authorEl) {
        authorEl.textContent = post.author ? `Người đăng: ${post.author}` : '';
        authorEl.classList.toggle('hidden', !post.author);
    }
    if (contentEl) contentEl.innerHTML = linkifySafeText(post.content || '');

    if (sourceBtn) {
        if (safeSourceUrl) {
            const sourceName = getSourceDisplayName(safeSourceUrl, post.author);
            sourceBtn.href = safeSourceUrl;
            sourceBtn.innerHTML = `<span>Nguồn: ${escapeHtml(sourceName)}</span><span class="ed-arrow" aria-hidden="true">↗</span>`;
            sourceBtn.classList.remove('hidden');
        } else {
            sourceBtn.href = '#';
            sourceBtn.classList.add('hidden');
        }
    }

    const modal = document.getElementById('communityDetailModal');
    if (modal) {
        modal.classList.remove('is-closing', 'hidden');
        syncCommunityReaderTopOffset();
        syncBackgroundScrollLock();
        const scrollWrap = modal.querySelector('.ed-reader-scroll');
        if (scrollWrap) scrollWrap.scrollTop = 0;
    }
};

window.closeCommunityDetail = function () {
    const modal = document.getElementById('communityDetailModal');
    state.selectedPostId = null;
    if (!modal || modal.classList.contains('hidden')) {
        syncBackgroundScrollLock();
        return;
    }

    const prefersReduced = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    if (prefersReduced) {
        modal.classList.remove('is-closing');
        modal.classList.add('hidden');
        syncBackgroundScrollLock();
        return;
    }

    if (modal.classList.contains('is-closing')) return;
    modal.classList.add('is-closing');
    setTimeout(() => {
        modal.classList.add('hidden');
        modal.classList.remove('is-closing');
        syncBackgroundScrollLock();
    }, 220);
};

// --- ĐÓNG GÓP NỘI DUNG MỚI (GỬI CHỜ DUYỆT) ---
window.updateContribDuplicateWarning = function () {
    const input = document.getElementById('contribWord');
    const alertBox = document.getElementById('contribWordDuplicateAlert');
    if (!input || !alertBox) return;

    const raw = input.value.trim();
    if (!raw) {
        alertBox.innerHTML = '';
        alertBox.classList.add('hidden');
        return;
    }

    const matches = findDuplicateWords(raw, { includePending: true });
    const exactApp = matches.exactApproved[0];
    const foldedApp = matches.foldedApproved[0];
    const exactPend = matches.exactPending[0];
    const foldedPend = matches.foldedPending[0];

    let message = '';
    if (exactApp) {
        message = `Từ <strong>"${escapeHtml(exactApp.word)}"</strong> đã có trong từ điển (${escapeHtml(exactApp.meaning)}). Bạn vẫn có thể gửi nếu muốn bổ sung ngữ cảnh hoặc địa phương khác.`;
    } else if (foldedApp) {
        message = `Có từ gần giống trong từ điển: <strong>"${escapeHtml(foldedApp.word)}"</strong> — ${escapeHtml(foldedApp.meaning)}. Hãy kiểm tra lại hoặc gửi nếu đây là từ khác.`;
    } else if (exactPend) {
        message = `Từ <strong>"${escapeHtml(exactPend.word)}"</strong> hiện đang có trong danh sách chờ duyệt. Bạn vẫn có thể gửi nếu bổ sung thêm thông tin.`;
    } else if (foldedPend) {
        message = `Có từ gần giống đang chờ duyệt: <strong>"${escapeHtml(foldedPend.word)}"</strong>. Bạn vẫn có thể gửi nếu đây là cách viết hoặc ngữ cảnh khác.`;
    }

    if (!message) {
        alertBox.innerHTML = '';
        alertBox.classList.add('hidden');
        return;
    }

    alertBox.innerHTML = `
        <svg class="ed-icon ed-icon-sm text-terracotta flex-shrink-0 mt-0.5" viewBox="0 0 24 24" aria-hidden="true">
            <path d="M10.29 3.86 1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0z" />
            <line x1="12" y1="9" x2="12" y2="13" />
            <line x1="12" y1="17" x2="12.01" y2="17" />
        </svg>
        <span>${message}</span>
    `;
    alertBox.classList.remove('hidden');
};

window.openAddModal = () => {
    document.getElementById('contributeModal')?.classList.remove('hidden');
    updateContribDuplicateWarning();
};
window.closeAddModal = () => {
    document.getElementById('contributeModal')?.classList.add('hidden');
    document.getElementById('singleWordForm')?.reset();
    updateContribDuplicateWarning();
};

window.submitNewWord = async function (event) {
    event.preventDefault();
    const word = document.getElementById('contribWord').value.trim();
    const meaning = document.getElementById('contribMeaning').value.trim();
    const context = document.getElementById('contribContext').value.trim();
    const poetry = document.getElementById('contribPoetry').value.trim();
    const contributorNote = document.getElementById('contribContributorNote')?.value.trim() || '';
    const imageUrlInput = document.getElementById('contribImage').value.trim();
    const imageFile = document.getElementById('contribImageFile').files[0];

    if (!word || !meaning) return;

    const finalContext = contributorNote
        ? (context ? `${context}\n[Người đóng góp: ${contributorNote}]` : `[Người đóng góp: ${contributorNote}]`)
        : (context || null);

    const submitBtn = event.target.querySelector('button[type="submit"]');
    try {
        submitBtn.disabled = true;
        submitBtn.textContent = 'Đang gửi...';

        let finalImageUrl = imageUrlInput || null;
        if (imageFile) {
            finalImageUrl = await uploadImageToStorage(imageFile, 'words');
        }

        const { error } = await supabase.from('words').insert([{
            word,
            meaning,
            context: finalContext,
            poetry: poetry || null,
            image_url: finalImageUrl,
            status: 'pending',
            user_id: state.user?.id || null
        }]);

        if (error) throw error;

        closeAddModal();
        showToast('Đã gửi đóng góp! Từ vựng đang chờ Admin phê duyệt.');
        if (state.isAdmin) await loadAllData(false);
    } catch (err) {
        showToast(err.message || 'Gửi đóng góp thất bại!', true);
    } finally {
        submitBtn.disabled = false;
        submitBtn.textContent = 'Gửi đóng góp';
    }
};

window.openBatchModal = () => document.getElementById('batchModal')?.classList.remove('hidden');
window.closeBatchModal = () => {
    document.getElementById('batchModal')?.classList.add('hidden');
    const fileInput = document.getElementById('batchFileinput');
    if (fileInput) fileInput.value = '';
};

window.processBatchUpload = async function () {
    const fileInput = document.getElementById('batchFileinput');
    const file = fileInput?.files?.[0];
    if (!file) {
        showToast('Vui lòng chọn tệp JSON trước!', true);
        return;
    }

    try {
        const text = await file.text();
        const parsed = JSON.parse(text);
        const list = Array.isArray(parsed) ? parsed : (parsed.officialWords || parsed.words || []);

        if (!Array.isArray(list) || list.length === 0) {
            throw new Error('Tệp JSON không chứa danh sách từ hợp lệ.');
        }

        const rows = list
            .filter(item => item.word && item.meaning)
            .map(item => ({
                word: String(item.word).trim(),
                meaning: String(item.meaning).trim(),
                context: item.context ? String(item.context).trim() : null,
                poetry: item.poetry ? String(item.poetry).trim() : null,
                image_url: (item.image || item.image_url || '').startsWith('http') ? (item.image || item.image_url) : null,
                status: 'pending'
            }));

        if (rows.length === 0) {
            throw new Error('Không tìm thấy từ nào đủ trường "word" và "meaning".');
        }

        const { error } = await supabase.from('words').insert(rows);
        if (error) throw error;

        closeBatchModal();
        showToast(`Đã gửi ${rows.length} từ vựng vào hàng chờ phê duyệt!`);
        if (state.isAdmin) await loadAllData(false);
    } catch (err) {
        showToast(err.message || 'Lỗi đọc tệp JSON!', true);
    }
};

window.openVideoModal = () => document.getElementById('videoModal')?.classList.remove('hidden');
window.closeVideoModal = () => {
    document.getElementById('videoModal')?.classList.add('hidden');
    document.getElementById('videoForm')?.reset();
};

window.submitNewVideo = async function (event) {
    event.preventDefault();
    const title = document.getElementById('vidTitle').value.trim();
    const category = document.getElementById('vidCategory').value;
    const youtube_url = document.getElementById('vidUrl').value.trim();
    const description = document.getElementById('vidDesc').value.trim();

    if (!extractYouTubeId(youtube_url)) {
        showToast('Đường dẫn YouTube không hợp lệ!', true);
        return;
    }

    const submitBtn = event.target.querySelector('button[type="submit"]');
    try {
        submitBtn.disabled = true;
        submitBtn.textContent = 'Đang gửi...';

        const { error } = await supabase.from('videos').insert([{
            title,
            category,
            youtube_url,
            description: description || null,
            status: 'pending'
        }]);

        if (error) throw error;

        closeVideoModal();
        showToast('Đã gửi video tư liệu! Đang chờ Admin phê duyệt.');
        if (state.isAdmin) await loadAllData(false);
    } catch (err) {
        showToast(err.message || 'Lỗi gửi video!', true);
    } finally {
        submitBtn.disabled = false;
        submitBtn.textContent = 'Gửi video lên';
    }
};

window.openCommunityModal = () => document.getElementById('communityModal')?.classList.remove('hidden');
window.closeCommunityModal = () => {
    document.getElementById('communityModal')?.classList.add('hidden');
    document.getElementById('communityForm')?.reset();
};

window.submitNewCommunityPost = async function (event) {
    event.preventDefault();
    const title = document.getElementById('commTitle').value.trim();
    const author = document.getElementById('commAuthor').value.trim();
    const content = document.getElementById('commContent').value.trim();
    const imageUrlInput = document.getElementById('commImage').value.trim();
    const sourceUrlInput = document.getElementById('commSourceUrl')?.value.trim() || '';
    const imageFile = document.getElementById('commImageFile').files[0];

    const safeSourceUrl = sourceUrlInput ? sanitizeHttpUrl(sourceUrlInput) : null;
    if (sourceUrlInput && !safeSourceUrl) {
        showToast('Đường dẫn bài báo / nguồn tham khảo phải bắt đầu bằng http:// hoặc https://!', true);
        return;
    }

    const safeImageInputUrl = imageUrlInput ? sanitizeHttpUrl(imageUrlInput) : null;
    if (!imageFile && imageUrlInput && !safeImageInputUrl) {
        showToast('Đường dẫn ảnh trực tiếp phải bắt đầu bằng http:// hoặc https://!', true);
        return;
    }

    const submitBtn = event.target.querySelector('button[type="submit"]');
    try {
        submitBtn.disabled = true;
        submitBtn.textContent = 'Đang gửi...';

        let finalImageUrl = safeImageInputUrl || null;
        if (imageFile) {
            finalImageUrl = await uploadImageToStorage(imageFile, 'community');
        }

        const { error } = await supabase.from('community_posts').insert([{
            title,
            author,
            content,
            image_url: finalImageUrl,
            source_url: safeSourceUrl,
            status: 'pending'
        }]);

        if (error) throw error;

        closeCommunityModal();
        showToast('Đã gửi bài viết văn hóa! Đang chờ Admin phê duyệt.');
        if (state.isAdmin) await loadAllData(false);
    } catch (err) {
        showToast(err.message || 'Lỗi gửi bài viết!', true);
    } finally {
        submitBtn.disabled = false;
        submitBtn.textContent = 'Gửi bài đăng';
    }
};

// --- BẢNG QUẢN TRỊ & KIỂM DUYỆT (CHỈ ADMIN) ---
function renderAdminPanel() {
    const adminNavLabel = document.getElementById('adminNavLabel');
    const noticeBar = document.getElementById('adminNoticeBar');

    if (!state.isAdmin) {
        noticeBar?.classList.add('hidden');
        if (adminNavLabel) adminNavLabel.textContent = 'Quản trị';
        const visitsBox = document.getElementById('adminSiteVisitsBox');
        if (visitsBox) {
            visitsBox.innerHTML = '';
            visitsBox.classList.add('hidden');
        }
        return;
    }

    const totalPending = state.pendingWords.length + state.pendingVideos.length + state.pendingPosts.length;
    const pendingBadge = document.getElementById('pendingCountBadge');
    const pendingContainer = document.getElementById('pendingListContainer');
    const noPendingMsg = document.getElementById('noPendingMsg');

    // Cập nhật badge số chờ duyệt trên tab Quản trị
    if (adminNavLabel) {
        adminNavLabel.innerHTML = totalPending > 0
            ? `Quản trị <span class="admin-tab-badge">${totalPending}</span>`
            : 'Quản trị';
    }

    // Cập nhật số lượng trên 4 sub-tab
    const subPendingBtn = document.getElementById('adminSubTab-pending');
    const subWordsBtn = document.getElementById('adminSubTab-words');
    const subVideosBtn = document.getElementById('adminSubTab-videos');
    const subPostsBtn = document.getElementById('adminSubTab-posts');

    if (subPendingBtn) {
        subPendingBtn.innerHTML = totalPending > 0
            ? `Chờ duyệt <span class="admin-tab-badge">${totalPending}</span>`
            : `Chờ duyệt (0)`;
    }
    if (subWordsBtn) subWordsBtn.textContent = `Từ vựng (${state.approvedWords.length})`;
    if (subVideosBtn) subVideosBtn.textContent = `Video (${state.approvedVideos.length})`;
    if (subPostsBtn) subPostsBtn.textContent = `Bài viết (${state.approvedPosts.length})`;

    if (pendingBadge) pendingBadge.textContent = `${totalPending} chờ duyệt`;

    if (totalPending > 0) {
        noticeBar?.classList.toggle('hidden', state.activeTab === 'admin');
        noPendingMsg?.classList.add('hidden');
    } else {
        noticeBar?.classList.add('hidden');
        noPendingMsg?.classList.remove('hidden');
    }

    if (pendingContainer) {
        const pendingHtml = [
            ...state.pendingWords.map(w => {
                const dup = findDuplicateWords(w.word, { excludeId: w.id, includePending: true });
                const dupMatch = dup.exactApproved[0] || dup.foldedApproved[0];
                const pendingPeer = dup.exactPending[0] || dup.foldedPending[0];
                const isExactApproved = dup.exactApproved.length > 0;
                const warnParts = [];

                if (dupMatch) {
                    warnParts.push(
                        `${isExactApproved ? 'Trùng từ đã duyệt' : 'Gần giống từ đã duyệt'}: <strong>"${escapeHtml(dupMatch.word)}"</strong> — ${escapeHtml(dupMatch.meaning)}`
                    );
                } else if (pendingPeer) {
                    warnParts.push(
                        `Có bản chờ duyệt khác: <strong>"${escapeHtml(pendingPeer.word)}"</strong> — ${escapeHtml(pendingPeer.meaning)}`
                    );
                }

                const warnHtml = warnParts.length > 0 ? `
                    <div class="ed-dup-inline-warn">
                        <svg class="ed-icon ed-icon-sm text-terracotta flex-shrink-0 mt-0.5" viewBox="0 0 24 24" aria-hidden="true">
                            <path d="M10.29 3.86 1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0z" />
                            <line x1="12" y1="9" x2="12" y2="13" />
                            <line x1="12" y1="17" x2="12.01" y2="17" />
                        </svg>
                        <span>${warnParts.join(' · ')}</span>
                    </div>
                ` : '';

                return `
                <div class="ed-pending-row${warnParts.length > 0 ? ' is-duplicate' : ''}">
                    <div class="space-y-1">
                        <span class="ed-kicker">Từ vựng mới</span>
                        <p class="font-bold text-base text-vintage-900 font-serif">${escapeHtml(w.word)} — <span class="font-sans font-normal text-sm">${escapeHtml(w.meaning)}</span></p>
                        ${w.context ? `<p class="text-sm text-vintage-700 italic">"${escapeHtml(w.context)}"</p>` : ''}
                        ${warnHtml}
                    </div>
                    <div class="flex items-center gap-2 self-end sm:self-center flex-shrink-0">
                        <button type="button" onclick="approveItem('words', ${w.id})" class="ed-btn ed-btn-sage ed-btn-compact">Duyệt</button>
                        <button type="button" onclick="rejectItem('words', ${w.id})" class="ed-btn ed-btn-danger ed-btn-compact">Từ chối</button>
                    </div>
                </div>
            `;
            }),
            ...state.pendingVideos.map(v => `
                <div class="ed-pending-row">
                    <div class="space-y-1 min-w-0">
                        <span class="ed-kicker">Video mới</span>
                        <p class="font-bold text-base text-vintage-900 font-serif">${escapeHtml(v.title)}</p>
                        <p class="text-sm text-vintage-700 truncate max-w-md">${escapeHtml(v.youtube_url)}</p>
                    </div>
                    <div class="flex items-center gap-2 self-end sm:self-center flex-shrink-0">
                        <button type="button" onclick="approveItem('videos', ${v.id})" class="ed-btn ed-btn-sage ed-btn-compact">Duyệt</button>
                        <button type="button" onclick="rejectItem('videos', ${v.id})" class="ed-btn ed-btn-danger ed-btn-compact">Từ chối</button>
                    </div>
                </div>
            `),
            ...state.pendingPosts.map(p => {
                const safeSourceUrl = sanitizeHttpUrl(p.source_url);
                const sourceLinkHtml = safeSourceUrl ? `
                    <p class="text-sm text-sage font-medium break-all pt-0.5">
                        Nguồn bài báo:
                        <a href="${escapeHtml(safeSourceUrl)}" target="_blank" rel="noopener noreferrer" class="ed-arrow-link inline-flex items-center gap-1 underline hover:text-terracotta">
                            <span>${escapeHtml(safeSourceUrl)}</span><span class="ed-arrow" aria-hidden="true">↗</span>
                        </a>
                    </p>
                ` : '';

                return `
                <div class="ed-pending-row">
                    <div class="space-y-1 min-w-0">
                        <span class="ed-kicker ed-kicker-sage">Bài viết mới</span>
                        <p class="font-bold text-base text-vintage-900 font-serif">${escapeHtml(p.title)} <span class="font-sans font-normal text-sm text-vintage-700">(${escapeHtml(p.author)})</span></p>
                        <p class="text-sm text-vintage-700 line-clamp-2">${escapeHtml(p.content)}</p>
                        ${sourceLinkHtml}
                    </div>
                    <div class="flex items-center gap-2 self-end sm:self-center flex-shrink-0">
                        <button type="button" onclick="approveItem('community_posts', ${p.id})" class="ed-btn ed-btn-sage ed-btn-compact">Duyệt</button>
                        <button type="button" onclick="rejectItem('community_posts', ${p.id})" class="ed-btn ed-btn-danger ed-btn-compact">Từ chối</button>
                    </div>
                </div>
            `;
            })
        ];
        pendingContainer.innerHTML = pendingHtml.join('');
    }

    // Danh sách quản lý nội dung đã duyệt (có tìm kiếm + phân trang 15 dòng/trang)
    renderAdminWordList();
    renderAdminVideoList();
    renderAdminPostList();
}

window.scrollToAdminPanel = function () {
    if (state.isAdmin) {
        switchMainTab('admin', 'pending');
    }
};

window.approveItem = async function (table, id) {
    if (!state.isAdmin) return;
    if (table === 'words') {
        const pendingWord = state.pendingWords.find(w => w.id === id);
        if (pendingWord) {
            const dup = findDuplicateWords(pendingWord.word, { excludeId: id, includePending: false });
            const existing = dup.exactApproved[0] || dup.foldedApproved[0];
            if (existing) {
                const confirmed = confirm(
                    `Cảnh báo từ trùng: "${pendingWord.word}" đã có trong từ điển ("${existing.word}" — ${existing.meaning}). Bạn vẫn muốn duyệt thêm bản ghi này?`
                );
                if (!confirmed) return;
            }
        }
    }
    try {
        const { error } = await supabase.from(table).update({ status: 'approved' }).eq('id', id);
        if (error) throw error;
        showToast('Đã phê duyệt và đăng công khai!');
        await loadAllData(false);
    } catch (err) {
        showToast(err.message || 'Lỗi khi duyệt nội dung!', true);
    }
};

window.rejectItem = async function (table, id) {
    if (!state.isAdmin) return;
    if (!confirm('Bạn có chắc muốn từ chối đóng góp này?')) return;
    try {
        const { error } = await supabase.from(table).update({ status: 'rejected' }).eq('id', id);
        if (error) throw error;
        showToast('Đã từ chối đóng góp!');
        await loadAllData(false);
    } catch (err) {
        showToast(err.message || 'Lỗi khi từ chối!', true);
    }
};

window.quickEditImage = async function (id) {
    if (!state.isAdmin) return;
    const wordObj = state.approvedWords.find(w => w.id === id);
    if (!wordObj) return;

    const newUrl = prompt(`Nhập URL ảnh mới cho từ "${wordObj.word}":`, wordObj.image_url || '');
    if (newUrl === null) return;

    try {
        const { error } = await supabase
            .from('words')
            .update({ image_url: newUrl.trim() || null })
            .eq('id', id);
        if (error) throw error;
        showToast(`Đã cập nhật ảnh cho từ "${wordObj.word}"!`);
        await loadAllData(false);
        if (state.selectedWordId === id) openWordDetail(id);
    } catch (err) {
        showToast(err.message || 'Không thể cập nhật ảnh!', true);
    }
};

window.deleteOfficialWord = async function (id) {
    if (!state.isAdmin) return;
    if (!confirm('Bạn có chắc chắn muốn xóa từ vựng này khỏi từ điển?')) return;
    try {
        const { error } = await supabase.from('words').delete().eq('id', id);
        if (error) throw error;
        if (state.selectedWordId === id) closeModal();
        showToast('Đã xóa từ vựng!');
        await loadAllData(false);
    } catch (err) {
        showToast(err.message || 'Lỗi khi xóa từ!', true);
    }
};

window.deleteOfficialVideo = async function (id) {
    if (!state.isAdmin) return;
    if (!confirm('Xóa video tư liệu này?')) return;
    try {
        const { error } = await supabase.from('videos').delete().eq('id', id);
        if (error) throw error;
        showToast('Đã xóa video!');
        await loadAllData(false);
    } catch (err) {
        showToast(err.message || 'Lỗi khi xóa video!', true);
    }
};

window.deleteOfficialCommunity = async function (id) {
    if (!state.isAdmin) return;
    if (!confirm('Xóa bài viết văn hóa này?')) return;
    try {
        const { error } = await supabase.from('community_posts').delete().eq('id', id);
        if (error) throw error;
        if (state.selectedPostId === id) closeCommunityDetail();
        showToast('Đã xóa bài viết!');
        await loadAllData(false);
    } catch (err) {
        showToast(err.message || 'Lỗi khi xóa bài viết!', true);
    }
};

window.promptEditImageFromModal = function () {
    if (state.selectedWordId) quickEditImage(state.selectedWordId);
};

window.promptDeleteWordFromModal = function () {
    if (state.selectedWordId) deleteOfficialWord(state.selectedWordId);
};

// --- XUẤT / NHẬP JSON BACKUP ---
window.exportDataJSON = function () {
    const payload = {
        exportedAt: new Date().toISOString(),
        officialWords: state.approvedWords,
        officialVideos: state.approvedVideos,
        officialCommunityPosts: state.approvedPosts
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `tu-dien-ha-tinh-backup-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
    showToast('Đã xuất tệp sao lưu JSON!');
};

window.importDataJSON = async function (event) {
    const file = event.target.files?.[0];
    if (!file || !state.isAdmin) return;

    try {
        const text = await file.text();
        const data = JSON.parse(text);
        const words = data.officialWords || data.words || [];
        if (!Array.isArray(words) || words.length === 0) {
            throw new Error('Không tìm thấy dữ liệu từ vựng trong tệp JSON.');
        }

        const rows = words
            .filter(w => w.word && w.meaning)
            .map(w => ({
                word: String(w.word).trim(),
                meaning: String(w.meaning).trim(),
                context: w.context || null,
                poetry: w.poetry || null,
                image_url: (w.image_url || w.image || '').startsWith('http') ? (w.image_url || w.image) : null,
                status: 'approved'
            }));

        const { error } = await supabase.from('words').insert(rows);
        if (error) throw error;

        showToast(`Đã nhập thành công ${rows.length} từ vựng!`);
        await loadAllData(false);
    } catch (err) {
        showToast(err.message || 'Lỗi nhập JSON!', true);
    } finally {
        event.target.value = '';
    }
};

// --- BINDING SỰ KIỆN MINI-GAMES ---
function syncGameTabEditorialStyles(mode) {
    const map = {
        multipleChoice: document.getElementById('tabMultipleChoice'),
        fillBlank: document.getElementById('tabFillBlank'),
        unscramble: document.getElementById('tabUnscramble')
    };
    Object.entries(map).forEach(([k, btn]) => {
        if (!btn) return;
        btn.className = k === mode ? 'ed-game-tab active' : 'ed-game-tab';
    });
}

window.switchGameMode = (mode) => {
    games.switchMode(mode);
    syncGameTabEditorialStyles(mode);
};
window.checkMCQAnswer = (sel, cor) => games.checkMCQ(sel, cor);
window.nextMCQ = () => { games.mcqState.index += 1; games.renderMCQ(); };
window.restartMCQ = () => { games.resetAll(); games.renderMCQ(); };

window.checkFillBlank = () => games.checkFillBlank();
window.nextFillBlank = () => { games.fillState.index += 1; games.renderFillBlank(); };
window.restartFillBlank = () => { games.resetAll(); games.renderFillBlank(); };

window.checkUnscramble = () => games.checkUnscramble();
window.nextUnscramble = () => { games.unscrambleState.index += 1; games.renderUnscramble(); };
window.restartUnscramble = () => { games.resetAll(); games.renderUnscramble(); };

// ===== CHAT CỘNG ĐỒNG REALTIME =====
let chatChannel = null;
let presenceChannel = null;
let chatLastSent = 0;
let chatTooltipTimer = null;

function hideChatTooltip() {
    clearTimeout(chatTooltipTimer);
    document.getElementById('chatFabTooltip')?.classList.add('is-hidden');
}

function initChatTooltip() {
    const tip = document.getElementById('chatFabTooltip');
    if (!tip) return;
    tip.classList.remove('is-hidden');
    clearTimeout(chatTooltipTimer);
    chatTooltipTimer = setTimeout(() => {
        tip.classList.add('is-hidden');
    }, 5000);
}

window.openChatPanel = function () {
    hideChatTooltip();
    document.getElementById('chatPanel')?.classList.remove('hidden');
    initChatUI();
    subscribeChat();
};

window.closeChatPanel = function () {
    document.getElementById('chatPanel')?.classList.add('hidden');
    unsubscribeChat();
};

const OVERLAY_MODAL_IDS = [
    'loginModal',
    'profileModal',
    'myContribModal',
    'detailModal',
    'contributeModal',
    'batchModal',
    'videoModal',
    'communityModal',
    'communityDetailModal'
];

function hasAnyOpenModal() {
    return OVERLAY_MODAL_IDS.some(id => {
        const el = document.getElementById(id);
        return Boolean(el && !el.classList.contains('hidden'));
    });
}

function initChatDismissHandlers() {
    document.addEventListener('click', (e) => {
        const chatPanel = document.getElementById('chatPanel');
        if (!chatPanel || chatPanel.classList.contains('hidden')) return;
        if (!(e.target instanceof Node) || !e.target.isConnected) return;

        const chatFab = document.getElementById('chatFab');
        const chatTooltip = document.getElementById('chatFabTooltip');
        const loginModal = document.getElementById('loginModal');

        if (
            chatPanel.contains(e.target) ||
            chatFab?.contains(e.target) ||
            chatTooltip?.contains(e.target) ||
            loginModal?.contains(e.target) ||
            hasAnyOpenModal()
        ) {
            return;
        }

        window.closeChatPanel();
    });

    document.addEventListener('keydown', (e) => {
        if (e.key !== 'Escape') return;
        const detailModal = document.getElementById('detailModal');
        if (detailModal && !detailModal.classList.contains('hidden')) {
            window.closeModal();
            return;
        }
        const commDetailModal = document.getElementById('communityDetailModal');
        if (commDetailModal && !commDetailModal.classList.contains('hidden')) {
            window.closeCommunityDetail();
            return;
        }
        const chatPanel = document.getElementById('chatPanel');
        if (!chatPanel || chatPanel.classList.contains('hidden')) return;
        if (hasAnyOpenModal()) return;

        window.closeChatPanel();
    });
}

function initChatUI() {
    updateChatHeaderAvatar();
    const isLoggedIn = Boolean(state.user);
    document.getElementById('chatGuestPrompt')?.classList.toggle('hidden', isLoggedIn);
    document.getElementById('chatUserInput')?.classList.toggle('hidden', !isLoggedIn);
    document.getElementById('chatEditPinnedBtn')?.classList.toggle('hidden', !state.isAdmin);

    loadPinnedMessage();
    loadChatMessages();
    setupPresence();
}

async function loadPinnedMessage() {
    try {
        const { data, error } = await supabase
            .from('chat_settings')
            .select('pinned_message')
            .eq('id', 1)
            .maybeSingle();

        const bar = document.getElementById('chatPinnedBar');
        const textEl = document.getElementById('chatPinnedText');
        if (data?.pinned_message && bar && textEl) {
            textEl.textContent = data.pinned_message;
            bar.classList.remove('hidden');
        } else {
            bar?.classList.add('hidden');
        }
    } catch (err) {
        console.error('Lỗi tải thông báo ghim:', err);
    }
}

window.openEditPinnedMessage = async function () {
    if (!state.isAdmin) return;
    const currentText = document.getElementById('chatPinnedText')?.textContent || '';
    const newMsg = prompt('Nội dung thông báo ghim phòng chat:', currentText);
    if (newMsg === null) return;

    try {
        const { error } = await supabase
            .from('chat_settings')
            .upsert({ id: 1, pinned_message: newMsg.trim() || null, updated_at: new Date().toISOString() });

        if (error) throw error;
        await loadPinnedMessage();
        showToast('Đã cập nhật thông báo ghim!');
    } catch (err) {
        showToast(err.message || 'Lỗi cập nhật ghim!', true);
    }
};

async function loadChatMessages() {
    const container = document.getElementById('chatMessages');
    if (!container) return;

    try {
        const { data, error } = await supabase
            .from('chat_messages')
            .select('*')
            .order('created_at', { ascending: true })
            .limit(50);

        if (error) throw error;

        if (!data || data.length === 0) {
            container.innerHTML = '<p class="text-sm text-vintage-700 italic py-8 text-center bg-vintage-200/40 rounded border border-vintage-300">Chưa có tin nhắn nào. Hãy là người đầu tiên mở đầu câu chuyện nhé!</p>';
            return;
        }

        container.innerHTML = data.map(renderChatMessage).join('');
        container.scrollTop = container.scrollHeight;
    } catch (err) {
        container.innerHTML = `<p class="text-sm text-rose-800 italic py-4 text-center">Lỗi tải tin nhắn: ${escapeHtml(err.message)}</p>`;
    }
}

function renderChatMessage(msg) {
    const isMine = Boolean(state.user && msg.user_id && msg.user_id === state.user.id);
    const date = msg.created_at ? new Date(msg.created_at) : new Date();
    const timeStr = date.toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' });

    const safeAvatar = sanitizeHttpUrl(msg.sender_avatar);
    const senderName = msg.sender_name || 'Ẩn danh';
    const initial = senderName.charAt(0).toUpperCase();

    const avatarHtml = safeAvatar
        ? `<img src="${escapeHtml(safeAvatar)}" class="w-7 h-7 rounded-full object-cover border border-vintage-300 flex-shrink-0" onerror="this.onerror=null;this.parentElement.innerHTML='<div class=\\'w-7 h-7 rounded-full bg-terracotta flex items-center justify-center text-white text-xs font-bold flex-shrink-0\\'>${escapeHtml(initial)}</div>'">`
        : `<div class="w-7 h-7 rounded-full bg-terracotta flex items-center justify-center text-white text-xs font-bold flex-shrink-0">${escapeHtml(initial)}</div>`;

    const adminBadge = msg.is_admin_badge
        ? `<span class="ed-kicker ml-1.5">Admin</span>`
        : '';

    const canDelete = state.isAdmin || (state.user && msg.user_id === state.user.id);
    const deleteBtn = canDelete
        ? `<button type="button" onclick="deleteChatMessage(${msg.id})" class="text-vintage-700 hover:text-rose-800 ml-1.5 cursor-pointer transition inline-flex items-center" title="Xóa tin nhắn" aria-label="Xóa tin nhắn"><svg class="ed-icon ed-icon-sm" viewBox="0 0 24 24"><polyline points="3 6 5 6 21 6"/><path d="M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6"/></svg></button>`
        : '';

    if (isMine) {
        return `
            <div class="flex justify-end gap-2 items-end group" data-msg-id="${msg.id}">
                <div class="max-w-[82%] flex flex-col items-end">
                    <div class="flex items-center gap-1 mb-0.5 pr-0.5">
                        ${deleteBtn}
                        <span class="text-xs text-vintage-700">${timeStr}</span>
                    </div>
                    <div class="ed-chat-bubble-mine break-words">
                        ${linkifySafeText(msg.content)}
                    </div>
                </div>
                ${avatarHtml}
            </div>
        `;
    } else {
        return `
            <div class="flex justify-start gap-2 items-end group" data-msg-id="${msg.id}">
                ${avatarHtml}
                <div class="max-w-[82%] flex flex-col items-start">
                    <div class="flex items-center gap-1 mb-0.5 pl-0.5">
                        <span class="text-xs font-bold text-vintage-900">${escapeHtml(senderName)}${adminBadge}</span>
                        <span class="text-xs text-vintage-700 ml-1">${timeStr}</span>
                        ${deleteBtn}
                    </div>
                    <div class="ed-chat-bubble-other break-words">
                        ${linkifySafeText(msg.content)}
                    </div>
                </div>
            </div>
        `;
    }
}

function subscribeChat() {
    if (chatChannel) return;

    chatChannel = supabase.channel('chat_messages_realtime')
        .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'chat_messages' }, payload => {
            const container = document.getElementById('chatMessages');
            if (!container) return;
            if (container.querySelector('p.italic')) {
                container.innerHTML = '';
            }
            container.insertAdjacentHTML('beforeend', renderChatMessage(payload.new));
            container.scrollTop = container.scrollHeight;
        })
        .on('postgres_changes', { event: 'DELETE', schema: 'public', table: 'chat_messages' }, payload => {
            const target = document.querySelector(`[data-msg-id="${payload.old.id}"]`);
            if (target) target.remove();
        })
        .subscribe();
}

function unsubscribeChat() {
    if (chatChannel) {
        supabase.removeChannel(chatChannel);
        chatChannel = null;
    }
    if (presenceChannel) {
        supabase.removeChannel(presenceChannel);
        presenceChannel = null;
    }
}

function setupPresence() {
    if (presenceChannel) {
        supabase.removeChannel(presenceChannel);
        presenceChannel = null;
    }

    const presenceKey = state.user?.id || ('anon_' + Math.random().toString(36).substring(2, 9));
    presenceChannel = supabase.channel('chat_presence', {
        config: { presence: { key: presenceKey } }
    })
        .on('presence', { event: 'sync' }, () => {
            const presenceState = presenceChannel.presenceState();
            const count = Math.max(1, Object.keys(presenceState).length);
            const el = document.getElementById('chatOnlineCount');
            if (el) {
                el.innerHTML = `<span class="w-1.5 h-1.5 rounded-full bg-sage animate-pulse"></span><span>${count} người đang online</span>`;
            }
        })
        .subscribe(async status => {
            if (status === 'SUBSCRIBED') {
                await presenceChannel.track({
                    user_id: state.user?.id || null,
                    online_at: new Date().toISOString()
                });
            }
        });
}

window.sendChatMessage = async function () {
    if (!state.user) {
        openLoginModal();
        return;
    }

    const input = document.getElementById('chatInput');
    const content = input?.value.trim();
    if (!content) return;

    if (content.length > 500) {
        showToast('Tin nhắn tối đa 500 ký tự!', true);
        return;
    }

    const now = Date.now();
    if (now - chatLastSent < 3000) {
        showToast('Vui lòng đợi 3 giây giữa các tin nhắn!', true);
        return;
    }

    const senderName = state.profile?.full_name || state.user.email?.split('@')[0] || 'Thành viên';
    const senderAvatar = state.profile?.avatar_url || null;

    try {
        const { error } = await supabase.from('chat_messages').insert([{
            user_id: state.user.id,
            sender_name: senderName,
            sender_avatar: senderAvatar,
            is_admin_badge: Boolean(state.isAdmin),
            content
        }]);

        if (error) throw error;

        input.value = '';
        const charCount = document.getElementById('chatCharCount');
        if (charCount) charCount.textContent = '0 / 500';
        chatLastSent = now;
    } catch (err) {
        showToast(err.message || 'Lỗi gửi tin nhắn!', true);
    }
};

window.deleteChatMessage = async function (id) {
    if (!confirm('Xóa tin nhắn này?')) return;
    try {
        const { error } = await supabase.from('chat_messages').delete().eq('id', id);
        if (error) throw error;
        document.querySelector(`[data-msg-id="${id}"]`)?.remove();
        showToast('Đã xóa tin nhắn!');
    } catch (err) {
        showToast(err.message || 'Lỗi khi xóa tin nhắn!', true);
    }
};

window.setChatChip = function (text) {
    const input = document.getElementById('chatInput');
    if (input) {
        input.value = text + ': ';
        input.focus();
        const charCount = document.getElementById('chatCharCount');
        if (charCount) charCount.textContent = `${input.value.length} / 500`;
    }
};

// --- THỐNG KÊ LƯỢT TRUY CẬP WEB (CHỈ ADMIN ĐƯỢC XEM) ---
function getVietnamDateStr(daysAgo = 0) {
    const target = new Date(Date.now() - daysAgo * 86400000);
    return new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Ho_Chi_Minh' }).format(target);
}

async function trackSiteVisitOnce() {
    if (window.__hatinhPageVisitTracked) return;
    window.__hatinhPageVisitTracked = true;

    try {
        const { error } = await supabase.rpc('increment_site_visit');
        if (error) {
            console.warn('Chưa ghi nhận được lượt truy cập:', error.message);
        }
    } catch (err) {
        console.warn('Lỗi ghi nhận lượt truy cập:', err);
    }
}

async function loadAdminSiteVisits() {
    const box = document.getElementById('adminSiteVisitsBox');
    if (!box) return;

    if (!state.isAdmin || state.activeTab !== 'admin') {
        if (!state.isAdmin) {
            box.innerHTML = '';
            box.classList.add('hidden');
        }
        return;
    }

    box.classList.remove('hidden');
    if (!box.dataset.loaded) {
        box.innerHTML = `
            <div class="ed-admin-visits-head">
                <span class="ed-kicker">Thống kê lượt truy cập</span>
                <span class="text-xs text-vintage-700">Đang tải số liệu...</span>
            </div>
        `;
    }

    try {
        const { data, error } = await supabase
            .from('site_visits')
            .select('visit_date, visit_count')
            .order('visit_date', { ascending: false });

        if (error) throw error;
        if (!state.isAdmin) return;

        const rows = data || [];
        const todayStr = getVietnamDateStr(0);
        const twoDaysStart = getVietnamDateStr(1);
        const sevenDaysStart = getVietnamDateStr(6);

        let todayCount = 0;
        let last2DaysCount = 0;
        let last7DaysCount = 0;
        let totalCount = 0;

        for (const row of rows) {
            const count = Number(row.visit_count) || 0;
            const dateStr = String(row.visit_date || '');
            totalCount += count;
            if (dateStr === todayStr) todayCount += count;
            if (dateStr >= twoDaysStart && dateStr <= todayStr) last2DaysCount += count;
            if (dateStr >= sevenDaysStart && dateStr <= todayStr) last7DaysCount += count;
        }

        const fmt = (n) => n.toLocaleString('vi-VN');
        box.dataset.loaded = '1';
        box.innerHTML = `
            <div class="ed-admin-visits-head">
                <span class="ed-kicker">Thống kê lượt truy cập trang web</span>
                <span class="text-xs text-vintage-700">Tính theo giờ Việt Nam · Chỉ hiển thị với Admin</span>
            </div>
            <div class="ed-admin-visits-grid">
                <div class="ed-visit-stat">
                    <span class="ed-visit-stat-label">Hôm nay</span>
                    <span class="ed-visit-stat-value">${fmt(todayCount)}</span>
                </div>
                <div class="ed-visit-stat">
                    <span class="ed-visit-stat-label">2 ngày qua</span>
                    <span class="ed-visit-stat-value">${fmt(last2DaysCount)}</span>
                </div>
                <div class="ed-visit-stat">
                    <span class="ed-visit-stat-label">7 ngày qua</span>
                    <span class="ed-visit-stat-value">${fmt(last7DaysCount)}</span>
                </div>
                <div class="ed-visit-stat is-total">
                    <span class="ed-visit-stat-label">Tổng cộng</span>
                    <span class="ed-visit-stat-value">${fmt(totalCount)}</span>
                </div>
            </div>
        `;
    } catch (err) {
        if (!state.isAdmin) return;
        box.innerHTML = `
            <div class="ed-admin-visits-head">
                <span class="ed-kicker">Thống kê lượt truy cập trang web</span>
                <span class="text-xs text-terracotta">Chưa đọc được bảng site_visits (${escapeHtml(err.message || 'kiểm tra SQL/RLS')})</span>
            </div>
        `;
    }
}

// --- KHỞI CHẠY ỨNG DỤNG ---
document.addEventListener('DOMContentLoaded', async () => {
    trackSiteVisitOnce();
    initChatTooltip();
    initChatDismissHandlers();
    await initAuth();
    updateHeaderUI();
    switchMainTab('dictionary', null, false);
    switchAdminSubTab('pending');
    syncGameTabEditorialStyles(games.mode);
    await loadAllData(false);

    const chatInput = document.getElementById('chatInput');
    if (chatInput) {
        chatInput.addEventListener('input', function () {
            const charCount = document.getElementById('chatCharCount');
            if (charCount) charCount.textContent = `${this.value.length} / 500`;
        });
    }
});