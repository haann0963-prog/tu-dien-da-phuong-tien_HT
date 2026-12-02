// ==========================================================================
// EDITORIAL INTERACTION EFFECTS (ĐỢT 2)
// Hiệu ứng mực, ánh sáng đèn dầu, con dấu & scroll reveal (60fps, transform/opacity)
// ==========================================================================

const REDUCED_MOTION_QUERY = window.matchMedia('(prefers-reduced-motion: reduce)');
const FINE_HOVER_QUERY = window.matchMedia('(hover: hover) and (pointer: fine)');

function prefersReducedMotion() {
    return REDUCED_MOTION_QUERY.matches;
}

// --------------------------------------------------------------------------
// 1. VÒNG MỰC LAN NHẸ (Subtle Ink Ripple) khi click thẻ bài / nút nghe
// --------------------------------------------------------------------------
function spawnInkRipple(target, clientX, clientY) {
    if (!target || prefersReducedMotion()) return;

    const rect = target.getBoundingClientRect();
    if (!rect.width || !rect.height) return;

    const diameter = Math.max(rect.width, rect.height);
    const hasPointerCoords = clientX !== 0 || clientY !== 0;
    const x = hasPointerCoords ? clientX - rect.left : rect.width / 2;
    const y = hasPointerCoords ? clientY - rect.top : rect.height / 2;

    const ripple = document.createElement('span');
    ripple.className = 'ed-ink-ripple';
    ripple.style.width = `${diameter}px`;
    ripple.style.height = `${diameter}px`;
    ripple.style.left = `${x - diameter / 2}px`;
    ripple.style.top = `${y - diameter / 2}px`;

    target.appendChild(ripple);

    let cleaned = false;
    const cleanup = () => {
        if (cleaned) return;
        cleaned = true;
        ripple.remove();
    };

    ripple.addEventListener('animationend', cleanup, { once: true });
    setTimeout(cleanup, 580);
}

function initInkRipple() {
    document.addEventListener('click', (event) => {
        if (prefersReducedMotion()) return;
        const target = event.target.closest('.ed-card-clickable, .ed-speak-btn');
        if (!target) return;
        spawnInkRipple(target, event.clientX, event.clientY);
    });
}

// --------------------------------------------------------------------------
// 2. ÁNH SÁNG ĐÈN DẦU THEO CHUỘT (Warm Spotlight trên Hero Banner)
// --------------------------------------------------------------------------
function bindSpotlight(banner) {
    if (!banner || banner.dataset.spotlightBound === '1') return;
    banner.dataset.spotlightBound = '1';

    let rafId = 0;
    let lastX = 0;
    let lastY = 0;

    const updateSpotlight = () => {
        rafId = 0;
        if (prefersReducedMotion() || !FINE_HOVER_QUERY.matches) return;
        const rect = banner.getBoundingClientRect();
        banner.style.setProperty('--mouse-x', `${(lastX - rect.left).toFixed(1)}px`);
        banner.style.setProperty('--mouse-y', `${(lastY - rect.top).toFixed(1)}px`);
        banner.classList.add('has-spotlight');
    };

    banner.addEventListener('mousemove', (event) => {
        if (prefersReducedMotion() || !FINE_HOVER_QUERY.matches) return;
        lastX = event.clientX;
        lastY = event.clientY;
        if (!rafId) {
            rafId = requestAnimationFrame(updateSpotlight);
        }
    }, { passive: true });

    banner.addEventListener('mouseleave', () => {
        if (rafId) {
            cancelAnimationFrame(rafId);
            rafId = 0;
        }
        banner.classList.remove('has-spotlight');
    });
}

function initHeroSpotlight() {
    if (!FINE_HOVER_QUERY.matches) return;
    document.querySelectorAll('.ed-hero, .ed-community-hero').forEach(bindSpotlight);
}

// --------------------------------------------------------------------------
// 3. NÚT CHAT NỔI "HÍT" NHẸ THEO CHUỘT (Subtle Magnetic FAB)
// --------------------------------------------------------------------------
function initMagneticFab() {
    const fab = document.getElementById('chatFab');
    if (!fab || !FINE_HOVER_QUERY.matches) return;

    const MAGNETIC_RADIUS = 95;
    const MAX_PULL_PX = 5.5;
    let rafId = 0;
    let cursorX = 0;
    let cursorY = 0;
    let isPulled = false;

    const resetFab = () => {
        if (!isPulled) return;
        isPulled = false;
        fab.style.setProperty('--fab-x', '0px');
        fab.style.setProperty('--fab-y', '0px');
    };

    const updateFab = () => {
        rafId = 0;
        if (prefersReducedMotion() || !FINE_HOVER_QUERY.matches) {
            resetFab();
            return;
        }

        // Bỏ qua nhanh nếu con trỏ ở xa góc dưới phải
        if (cursorX < window.innerWidth - 180 || cursorY < window.innerHeight - 180) {
            resetFab();
            return;
        }

        const rect = fab.getBoundingClientRect();
        const centerX = rect.left + rect.width / 2;
        const centerY = rect.top + rect.height / 2;
        const dx = cursorX - centerX;
        const dy = cursorY - centerY;
        const distance = Math.hypot(dx, dy);

        if (distance <= MAGNETIC_RADIUS) {
            const strength = 1 - distance / MAGNETIC_RADIUS;
            const pullX = (dx / (distance || 1)) * MAX_PULL_PX * strength;
            const pullY = (dy / (distance || 1)) * MAX_PULL_PX * strength;
            isPulled = true;
            fab.style.setProperty('--fab-x', `${pullX.toFixed(2)}px`);
            fab.style.setProperty('--fab-y', `${pullY.toFixed(2)}px`);
        } else {
            resetFab();
        }
    };

    document.addEventListener('mousemove', (event) => {
        if (prefersReducedMotion() || !FINE_HOVER_QUERY.matches) return;
        cursorX = event.clientX;
        cursorY = event.clientY;
        if (!rafId) {
            rafId = requestAnimationFrame(updateFab);
        }
    }, { passive: true });

    document.addEventListener('mouseleave', resetFab);
    fab.addEventListener('click', resetFab);
}

// --------------------------------------------------------------------------
// 4. SCROLL REVEAL THEO NHỊP (Staggered Fade-up 60ms)
// --------------------------------------------------------------------------
function initScrollReveal() {
    const grids = [
        document.getElementById('wordGrid'),
        document.getElementById('videoGrid'),
        document.getElementById('communityFeedGrid')
    ].filter(Boolean);

    if (grids.length === 0) return;

    const revealCardImmediately = (card) => {
        card.classList.remove('ed-reveal');
        card.classList.add('is-revealed', 'is-visible', 'ed-reveal-settled');
    };

    const scheduleRevealWithFallback = (card, delayIndex) => {
        card.style.setProperty('--stagger-index', String(delayIndex));

        requestAnimationFrame(() => {
            requestAnimationFrame(() => {
                card.classList.add('is-revealed', 'is-visible');
            });
        });

        // Cơ chế an toàn 400ms (+ độ trễ nhịp): đảm bảo không bao giờ bị kẹt ở opacity: 0
        setTimeout(() => {
            card.classList.add('is-revealed', 'is-visible', 'ed-reveal-settled');
        }, delayIndex * 60 + 400);
    };

    const revealObserver = new IntersectionObserver((entries, observer) => {
        let batchIndex = 0;

        entries.forEach((entry) => {
            if (!entry.isIntersecting) return;

            const card = entry.target;
            observer.unobserve(card);

            if (prefersReducedMotion()) {
                revealCardImmediately(card);
                return;
            }

            scheduleRevealWithFallback(card, batchIndex++);
        });
    }, {
        threshold: 0.02,
        rootMargin: '0px 0px 40px 0px'
    });

    const observeRevealElements = () => {
        const viewportH = window.innerHeight || document.documentElement.clientHeight;

        grids.forEach((grid) => {
            const panel = grid.closest('section');
            if (panel && panel.classList.contains('hidden')) return;

            const cards = grid.querySelectorAll('.ed-card');
            let visibleIndex = 0;

            cards.forEach((card) => {
                if (card.classList.contains('is-visible')) return;

                if (prefersReducedMotion()) {
                    revealCardImmediately(card);
                    return;
                }

                if (!card.classList.contains('ed-reveal')) {
                    card.classList.add('ed-reveal');
                }

                const rect = card.getBoundingClientRect();
                const isAlreadyInViewport = rect.height > 0 && rect.top < viewportH && rect.bottom > 0;

                if (isAlreadyInViewport) {
                    revealObserver.unobserve(card);
                    card.dataset.revealObserved = '1';
                    scheduleRevealWithFallback(card, visibleIndex++);
                } else if (card.dataset.revealObserved !== '1') {
                    card.dataset.revealObserved = '1';
                    revealObserver.observe(card);
                }
            });
        });
    };

    // Theo dõi khi danh sách từ/bài viết được render lại từ Supabase hoặc lọc chữ cái / tìm kiếm
    const gridObserver = new MutationObserver(() => {
        observeRevealElements();
    });
    grids.forEach((grid) => {
        gridObserver.observe(grid, { childList: true });
    });

    // Theo dõi khi chuyển tab để kích hoạt reveal cho thẻ trong tab mới mở
    const panelObserver = new MutationObserver(() => {
        observeRevealElements();
    });
    ['panel-dictionary', 'panel-videos', 'panel-community'].forEach((id) => {
        const panel = document.getElementById(id);
        if (panel) {
            panelObserver.observe(panel, { attributes: true, attributeFilter: ['class'] });
        }
    });

    window.observeRevealElements = observeRevealElements;
    window.refreshEditorialReveal = observeRevealElements;
    observeRevealElements();
}

// --------------------------------------------------------------------------
// 5. CHỈ BÁO GẠCH CHÂN TRƯỢT MƯỢT CHO THANH TAB CHÍNH (Editorial Tab Glide)
// --------------------------------------------------------------------------
function initNavTabGlide() {
    const navBar = document.getElementById('mainNavBar');
    const track = navBar?.querySelector('.min-w-max');
    if (!navBar || !track) return;

    let indicator = track.querySelector('.ed-nav-glide');
    if (!indicator) {
        indicator = document.createElement('span');
        indicator.className = 'ed-nav-glide';
        indicator.setAttribute('aria-hidden', 'true');
        track.appendChild(indicator);
    }

    const syncIndicator = () => {
        const activeBtn = track.querySelector('.main-nav-btn.active:not(.hidden)');
        if (!activeBtn) {
            navBar.classList.remove('has-nav-glide');
            return;
        }
        const insetX = 10;
        const x = activeBtn.offsetLeft + insetX;
        const w = Math.max(24, activeBtn.offsetWidth - insetX * 2);
        track.style.setProperty('--nav-glide-x', `${x}px`);
        track.style.setProperty('--nav-glide-scale', (w / 100).toFixed(4));
        navBar.classList.add('has-nav-glide');
    };

    const classObserver = new MutationObserver(() => {
        requestAnimationFrame(syncIndicator);
    });
    track.querySelectorAll('.main-nav-btn').forEach((btn) => {
        classObserver.observe(btn, { attributes: true, attributeFilter: ['class'] });
    });

    window.addEventListener('resize', () => requestAnimationFrame(syncIndicator), { passive: true });
    document.fonts?.ready?.then(() => requestAnimationFrame(syncIndicator));
    requestAnimationFrame(syncIndicator);
}

// --------------------------------------------------------------------------
// 6. ĐỒNG BỘ LỚP FULL-BLEED CHO TAB ĐỀ TÀI VISEF (#panel-about)
// --------------------------------------------------------------------------
function initAboutFullBleedSync() {
    const mainEl = document.querySelector('main.ed-main');
    const aboutPanel = document.getElementById('panel-about');
    if (!mainEl || !aboutPanel) return;

    const sync = () => {
        mainEl.classList.toggle('is-about-active', !aboutPanel.classList.contains('hidden'));
    };

    const observer = new MutationObserver(sync);
    observer.observe(aboutPanel, { attributes: true, attributeFilter: ['class'] });
    sync();
}

// --------------------------------------------------------------------------
// 7. HƯỚNG DẪN NGƯỜI LỚN TUỔI & CHẾ ĐỘ CHỮ TO DỄ ĐỌC
// --------------------------------------------------------------------------
function initElderSupport() {
    const FONT_KEY = 'hatinh_large_text';
    const GUIDE_KEY = 'hatinh_elder_guide_open';

    const fontBtn = document.getElementById('elderFontToggleBtn');
    const fontLabel = document.getElementById('elderFontToggleLabel');
    const guideBtn = document.getElementById('elderGuideToggleBtn');
    const guideLabel = document.getElementById('elderGuideToggleLabel');
    const guideSteps = document.getElementById('elderGuideSteps');

    const applyLargeText = (enabled) => {
        document.documentElement.classList.toggle('ed-large-text', enabled);
        if (fontBtn) {
            fontBtn.classList.toggle('is-active', enabled);
            fontBtn.setAttribute('aria-pressed', String(enabled));
        }
        if (fontLabel) {
            fontLabel.textContent = enabled ? 'Tăng cỡ chữ: Đang bật' : 'Tăng cỡ chữ';
        }
    };

    const applyGuideOpen = (open) => {
        if (guideSteps) {
            guideSteps.classList.toggle('hidden', !open);
        }
        if (guideBtn) {
            guideBtn.setAttribute('aria-expanded', String(open));
        }
        if (guideLabel) {
            guideLabel.textContent = open ? 'Thu gọn hướng dẫn' : 'Xem hướng dẫn 4 bước';
        }
    };

    let savedFont = false;
    let savedGuideOpen = true;
    try {
        savedFont = localStorage.getItem(FONT_KEY) === '1';
        const rawGuide = localStorage.getItem(GUIDE_KEY);
        savedGuideOpen = rawGuide === null ? true : rawGuide === '1';
    } catch {
        savedFont = false;
        savedGuideOpen = true;
    }

    applyLargeText(savedFont);
    applyGuideOpen(savedGuideOpen);

    fontBtn?.addEventListener('click', () => {
        const next = !document.documentElement.classList.contains('ed-large-text');
        applyLargeText(next);
        try {
            localStorage.setItem(FONT_KEY, next ? '1' : '0');
        } catch {
            // Bỏ qua nếu trình duyệt chặn storage
        }
    });

    guideBtn?.addEventListener('click', () => {
        const isOpen = guideSteps ? !guideSteps.classList.contains('hidden') : true;
        const next = !isOpen;
        applyGuideOpen(next);
        try {
            localStorage.setItem(GUIDE_KEY, next ? '1' : '0');
        } catch {
            // Bỏ qua nếu trình duyệt chặn storage
        }
    });
}

// --------------------------------------------------------------------------
// KHỞI TẠO TOÀN BỘ HIỆU ỨNG ĐỢT 2
// --------------------------------------------------------------------------
document.addEventListener('DOMContentLoaded', () => {
    initInkRipple();
    initHeroSpotlight();
    initMagneticFab();
    initScrollReveal();
    initNavTabGlide();
    initAboutFullBleedSync();
    initElderSupport();
});

// Dấu tem mực: nhấn thẻ từ -> scale(0.97) -> 1 (không chạm logic mở chi tiết)
document.addEventListener('click', (e) => {
    const card = e.target.closest && e.target.closest('.ed-word-card');
    if (!card) return;
    card.classList.remove('is-stamped');
    void card.offsetWidth;
    card.classList.add('is-stamped');
    setTimeout(() => card.classList.remove('is-stamped'), 260);
}, true);
