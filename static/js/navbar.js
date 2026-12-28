(function () {
    'use strict';

    var mobileToggle = document.getElementById('mobileToggle');
    var mobileClose = document.getElementById('mobileClose');
    var navMenu = document.getElementById('navMenu');
    var navOverlay = document.getElementById('navOverlay');
    var hamburger = document.getElementById('hamburger');
    var navbar = document.getElementById('navbar');
    var navLinks = document.querySelectorAll('.nav-links a');
    var mobileAuthLinks = document.querySelectorAll('.mobile-menu-auth a');

    // ============ OUVRIR ============
    function openMenu() {
        if (!navMenu) return;
        navMenu.classList.add('open');
        if (navOverlay) navOverlay.classList.add('open');
        if (hamburger) hamburger.classList.add('active');
        document.body.style.overflow = 'hidden';
    }

    // ============ FERMER ============
    function closeMenu() {
        if (!navMenu) return;
        navMenu.classList.remove('open');
        if (navOverlay) navOverlay.classList.remove('open');
        if (hamburger) hamburger.classList.remove('active');
        document.body.style.overflow = '';
    }

    // Hamburger toggle
    if (mobileToggle) {
        mobileToggle.addEventListener('click', function (e) {
            e.stopPropagation();
            navMenu.classList.contains('open') ? closeMenu() : openMenu();
        });
    }

    // Bouton X
    if (mobileClose) {
        mobileClose.addEventListener('click', closeMenu);
    }

    // Clic overlay
    if (navOverlay) {
        navOverlay.addEventListener('click', closeMenu);
    }

    // Fermer en cliquant un lien de navigation
    navLinks.forEach(function (link) {
        link.addEventListener('click', closeMenu);
    });

    // Fermer en cliquant un lien auth dans le drawer
    mobileAuthLinks.forEach(function (link) {
        link.addEventListener('click', closeMenu);
    });

    // Touche Escape
    document.addEventListener('keydown', function (e) {
        if (e.key === 'Escape' && navMenu && navMenu.classList.contains('open')) {
            closeMenu();
        }
    });

    // Fermer si resize au-dessus de 1024px
    window.addEventListener('resize', function () {
        if (window.innerWidth > 1024 && navMenu && navMenu.classList.contains('open')) {
            closeMenu();
        }
    });

    // ============ NAVBAR SCROLL ============
    var lastScroll = 0;

    window.addEventListener('scroll', function () {
        var currentScroll = window.pageYOffset;

        if (navbar) {
            // Fond au scroll
            if (currentScroll > 50) {
                navbar.classList.add('scrolled');
            } else {
                navbar.classList.remove('scrolled');
            }

            // Hide/show au scroll
            if (currentScroll > lastScroll && currentScroll > 200) {
                navbar.classList.add('hidden');
            } else {
                navbar.classList.remove('hidden');
            }
        }

        lastScroll = currentScroll;
    });

    // ============ SYNC RECHERCHE MOBILE → DESKTOP ============
    var searchInputDesktop = document.getElementById('searchInput');
    var searchInputMobile = document.getElementById('searchInputMobile');

    // Vérification stricte : le code ne s'exécute que si LES DEUX inputs existent sur la page actuelle
    if (searchInputMobile && searchInputDesktop) {
        searchInputMobile.addEventListener('input', function () {
            if (searchInputDesktop) {
                searchInputDesktop.value = this.value;
                searchInputDesktop.dispatchEvent(new Event('input', { bubbles: true }));
            }
        });

        searchInputMobile.addEventListener('keydown', function (e) {
            if (e.key === 'Enter' && searchInputDesktop) {
                searchInputDesktop.value = this.value;
                searchInputDesktop.dispatchEvent(new Event('input', { bubbles: true }));
                searchInputDesktop.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }));
                closeMenu();
            }
        });
    }
    // ============ TOASTS AUTO-DISMISS ============
    document.querySelectorAll('.toast').forEach(function (toast) {
        setTimeout(function () {
            toast.style.animation = 'slideOutRight 0.4s ease forwards';
            setTimeout(function () {
                toast.remove();
            }, 400);
        }, 5000);
    });

})();