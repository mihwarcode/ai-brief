(function () {
  'use strict';

  var CACHE_KEY = 'aibrief_cache_v1';
  var DATA_URL = './data/news.json';

  var PRIORITY_COMPANIES = [
    { id: 'openai', name: 'OpenAI', badgeClass: 'bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 border-emerald-500/25' },
    { id: 'google', name: 'Google', badgeClass: 'bg-blue-500/10 text-blue-700 dark:text-blue-300 border-blue-500/25' },
    { id: 'anthropic', name: 'Anthropic', badgeClass: 'bg-amber-500/10 text-amber-700 dark:text-amber-300 border-amber-500/25' },
    { id: 'microsoft', name: 'Microsoft', badgeClass: 'bg-sky-500/10 text-sky-700 dark:text-sky-300 border-sky-500/25' },
    { id: 'nvidia', name: 'NVIDIA', badgeClass: 'bg-lime-500/10 text-lime-700 dark:text-lime-300 border-lime-500/25' },
    { id: 'alibaba', name: 'Alibaba Cloud', badgeClass: 'bg-orange-500/10 text-orange-700 dark:text-orange-300 border-orange-500/25' },
    { id: 'deepseek', name: 'DeepSeek', badgeClass: 'bg-indigo-500/10 text-indigo-700 dark:text-indigo-300 border-indigo-500/25' },
    { id: 'meta', name: 'Meta', badgeClass: 'bg-violet-500/10 text-violet-700 dark:text-violet-300 border-violet-500/25' }
  ];

  var PRIORITY_IDS = {};
  var PRIORITY_ORDER = {};
  for (var i = 0; i < PRIORITY_COMPANIES.length; i++) {
    PRIORITY_IDS[PRIORITY_COMPANIES[i].id] = true;
    PRIORITY_ORDER[PRIORITY_COMPANIES[i].id] = i;
  }

  // Tiny inline SVG icons (eliminates ~400 KB Lucide CDN dependency)
  var ICONS = {
    star: '<svg class="w-3 h-3 shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2"/></svg>',
    calendar: '<svg class="w-3 h-3 shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M8 2v4"/><path d="M16 2v4"/><rect width="18" height="18" x="3" y="4" rx="2"/><path d="M3 10h18"/></svg>',
    calendarLg: '<svg class="w-3.5 h-3.5 shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M8 2v4"/><path d="M16 2v4"/><rect width="18" height="18" x="3" y="4" rx="2"/><path d="M3 10h18"/></svg>',
    badgeCheck: '<svg class="w-3.5 h-3.5 shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3.85 8.62a4 4 0 0 1 4.78-4.77 4 4 0 0 1 6.74 0 4 4 0 0 1 4.78 4.78 4 4 0 0 1 0 6.74 4 4 0 0 1-4.77 4.78 4 4 0 0 1-6.75 0 4 4 0 0 1-4.78-4.77 4 4 0 0 1 0-6.76Z"/><path d="m9 12 2 2 4-4"/></svg>',
    bookOpen: '<svg class="w-4 h-4 shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M2 3h6a4 4 0 0 1 4 4v14a3 3 0 0 0-3-3H2z"/><path d="M22 3h-6a4 4 0 0 0-4 4v14a3 3 0 0 1 3-3h7z"/></svg>',
    shieldCheck: '<svg class="w-3.5 h-3.5 shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M20 13c0 5-3.5 7.5-7.66 8.95a1 1 0 0 1-.67-.01C7.5 20.5 4 18 4 13V6a1 1 0 0 1 1-1c2 0 4.5-1.2 6.24-2.72a1.17 1.17 0 0 1 1.52 0C14.51 3.81 17 5 19 5a1 1 0 0 1 1 1z"/><path d="m9 12 2 2 4-4"/></svg>',
    globe: '<svg class="w-3.5 h-3.5 shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="10"/><path d="M12 2a14.5 14.5 0 0 0 0 20 14.5 14.5 0 0 0 0-20"/><path d="M2 12h20"/></svg>'
  };

  var I18N = {
    ar: {
      brandSubtitle: 'موجز الذكاء الاصطناعي',
      heroLine1: 'الضجيج كثير.',
      heroLine2: 'الصورة الواضحة',
      heroLine3: 'نادرة.',
      heroSubtitle: 'AI Brief يختصر لك أهم أخبار الذكاء الاصطناعي في دقائق: ماذا حدث، لماذا يهم، وما المصدر الأصلي.',
      exploreBtn: 'استكشف أهم الأخبار',
      refreshNowBtn: 'حدّث الآن',
      refreshingBtn: 'جاري التحديث...',
      refreshedToast: 'تم تحديث الأخبار بنجاح',
      refreshErrorToast: 'تعذّر تحديث الأخبار، تحقق من الاتصال',
      statArticlesLabel: 'خبراً منتقى',
      statCategoriesLabel: 'تصنيفات',
      statSourcesLabel: 'مصادر أصلية',
      topStoryLabel: '01 / الخبر الأهم',
      updatedBadge: 'مُحدث',
      lastUpdatedPrefix: 'آخر تحديث:',
      readArticleBtn: 'اقرأ المقال',
      searchPlaceholder: 'ابحث عن خبر، نموذج، أو شركة (مثلاً: OpenAI, Gemini, DeepSeek)...',
      filterByDate: 'اختر يوماً:',
      allDates: 'جميع الأيام',
      todayWord: 'اليوم',
      allCompanies: 'الكل',
      otherCompaniesChip: 'باقي الشركات',
      priorityHeading: 'أهم أخبار الشركات الرائدة',
      otherHeading: 'باقي أخبار شركات الذكاء الاصطناعي',
      otherSubheading: 'مرتبة تلقائياً حسب الأهمية والتأثير في القطاع',
      verifiedBadge: 'موثق 100%',
      priorityBadge: 'أولوية قصوى',
      viewPostBtn: 'رؤية المنشور',
      keyHighlightsLabel: 'أبرز النقاط الموثقة',
      copyLinkBtn: 'نسخ رابط المصدر',
      copiedToast: 'تم نسخ رابط الموقع الرسمي بنجاح',
      visitOfficialBtn: 'زيارة الموقع الرسمي',
      emptyDayTitle: 'لا توجد أخبار لهذا اليوم',
      emptyDayDesc: 'لم يتم رصد أخبار رسمية جديدة من شركات الذكاء الاصطناعي في هذا التاريخ المحدد.',
      emptyFilterTitle: 'لا توجد نتائج مطابقة لبحثك',
      emptyFilterDesc: 'جرّب تغيير كلمة البحث أو اختيار شركة أخرى أو عرض جميع الأيام.',
      showAllNewsBtn: 'عرض جميع الأخبار الحديثة',
      errorTitle: 'تعذّر تحميل الأخبار حالياً',
      errorDesc: 'تحقق من اتصال الإنترنت ثم أعد المحاولة.',
      retryBtn: 'إعادة المحاولة',
      newsCountSuffix: 'أخبار',
      singleNewsSuffix: 'خبر',
      importanceLabel: 'الأهمية',
      developedBy: 'طور بواسطة محور كود',
      scrollTopAria: 'العودة إلى الأعلى',
      closeAria: 'إغلاق',
      switchLangAria: 'تبديل اللغة',
      toggleThemeAria: 'تبديل الوضع الداكن/الفاتح',
      clearSearchAria: 'مسح البحث'
    },
    en: {
      brandSubtitle: 'AI Intelligence Digest',
      heroLine1: 'Too much noise.',
      heroLine2: 'Clear signal',
      heroLine3: 'is rare.',
      heroSubtitle: 'AI Brief distills the most important AI news in minutes: what happened, why it matters, and the original source.',
      exploreBtn: 'Explore Top News',
      refreshNowBtn: 'Refresh now',
      refreshingBtn: 'Refreshing...',
      refreshedToast: 'News refreshed successfully',
      refreshErrorToast: 'Could not refresh news. Check your connection.',
      statArticlesLabel: 'Curated briefs',
      statCategoriesLabel: 'Categories',
      statSourcesLabel: 'Official sources',
      topStoryLabel: '01 / Top Story',
      updatedBadge: 'Updated',
      lastUpdatedPrefix: 'Last updated:',
      readArticleBtn: 'Read article',
      searchPlaceholder: 'Search news, models, or companies (e.g., OpenAI, Gemini, DeepSeek)...',
      filterByDate: 'Pick a day:',
      allDates: 'All Days',
      todayWord: 'Today',
      allCompanies: 'All',
      otherCompaniesChip: 'Other Companies',
      priorityHeading: 'Top Priority AI Leaders',
      otherHeading: 'Other AI Companies',
      otherSubheading: 'Automatically ranked by industry importance & impact',
      verifiedBadge: '100% Verified',
      priorityBadge: 'Priority',
      viewPostBtn: 'View Post',
      keyHighlightsLabel: 'Verified Key Takeaways',
      copyLinkBtn: 'Copy Official Link',
      copiedToast: 'Official source URL copied',
      visitOfficialBtn: 'Visit Official Website',
      emptyDayTitle: 'No news for today',
      emptyDayDesc: 'No verified official announcements were published by tracked AI companies on this date.',
      emptyFilterTitle: 'No matching news found',
      emptyFilterDesc: 'Try adjusting your search query, selecting another company, or viewing all recent days.',
      showAllNewsBtn: 'Show All Recent News',
      errorTitle: 'Unable to load news right now',
      errorDesc: 'Please check your internet connection and try again.',
      retryBtn: 'Retry',
      newsCountSuffix: 'articles',
      singleNewsSuffix: 'article',
      importanceLabel: 'Impact',
      developedBy: 'Developed by Mihwarcode',
      scrollTopAria: 'Back to top',
      closeAria: 'Close',
      switchLangAria: 'Switch Language',
      toggleThemeAria: 'Toggle Dark/Light Mode',
      clearSearchAria: 'Clear search'
    }
  };

  function getStored(key, fallback) {
    try {
      var v = localStorage.getItem(key);
      return v !== null ? v : fallback;
    } catch (e) {
      return fallback;
    }
  }

  function setStored(key, value) {
    try {
      localStorage.setItem(key, value);
    } catch (e) {
      // Ignore storage quota or privacy mode errors
    }
  }

  function escapeHtml(str) {
    return String(str == null ? '' : str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function safeUrl(raw) {
    try {
      var u = new URL(String(raw || ''));
      if (u.protocol === 'https:' || u.protocol === 'http:') return u.href;
    } catch (e) {}
    return '#';
  }

  function pad2(num) {
    return num < 10 ? '0' + num : String(num);
  }

  function getLocalTodayIso() {
    var d = new Date();
    return d.getFullYear() + '-' + pad2(d.getMonth() + 1) + '-' + pad2(d.getDate());
  }

  var state = {
    lang: getStored('aibrief_lang', 'ar') === 'en' ? 'en' : 'ar',
    theme: getStored('aibrief_theme', 'dark') === 'light' ? 'light' : 'dark',
    selectedDate: 'all',
    selectedCompany: 'all',
    searchQuery: '',
    activePostId: null,
    featuredPostId: null,
    articles: [],
    lastUpdated: '',
    loading: true,
    refreshing: false,
    hasError: false
  };

  var els = {
    html: document.documentElement,
    themeColorMeta: document.getElementById('themeColorMeta'),
    brandHomeLink: document.getElementById('brandHomeLink'),
    langToggleBtn: document.getElementById('langToggleBtn'),
    langToggleText: document.getElementById('langToggleText'),
    themeToggleBtn: document.getElementById('themeToggleBtn'),
    themeIconSun: document.getElementById('themeIconSun'),
    themeIconMoon: document.getElementById('themeIconMoon'),
    refreshNewsBtn: document.getElementById('refreshNewsBtn'),
    refreshIcon: document.getElementById('refreshIcon'),
    refreshBtnText: document.getElementById('refreshBtnText'),
    statArticlesCount: document.getElementById('statArticlesCount'),
    statCategoriesCount: document.getElementById('statCategoriesCount'),
    statSourcesCount: document.getElementById('statSourcesCount'),
    heroLastUpdated: document.getElementById('heroLastUpdated'),
    heroLastUpdatedText: document.getElementById('heroLastUpdatedText'),
    heroFeaturedCategoryText: document.getElementById('heroFeaturedCategoryText'),
    heroFeaturedTitle: document.getElementById('heroFeaturedTitle'),
    heroFeaturedSummary: document.getElementById('heroFeaturedSummary'),
    heroFeaturedDate: document.getElementById('heroFeaturedDate'),
    heroReadArticleBtn: document.getElementById('heroReadArticleBtn'),
    searchInput: document.getElementById('searchInput'),
    clearSearchBtn: document.getElementById('clearSearchBtn'),
    datePicker: document.getElementById('datePicker'),
    datePillsContainer: document.getElementById('datePillsContainer'),
    companyChipsContainer: document.getElementById('companyChipsContainer'),
    skeletonLoader: document.getElementById('skeletonLoader'),
    errorStateSection: document.getElementById('errorStateSection'),
    retryFetchBtn: document.getElementById('retryFetchBtn'),
    emptyStateSection: document.getElementById('emptyStateSection'),
    emptyStateTitle: document.getElementById('emptyStateTitle'),
    emptyStateDesc: document.getElementById('emptyStateDesc'),
    resetFiltersBtn: document.getElementById('resetFiltersBtn'),
    prioritySection: document.getElementById('prioritySection'),
    priorityGrid: document.getElementById('priorityGrid'),
    priorityCountBadge: document.getElementById('priorityCountBadge'),
    otherSection: document.getElementById('otherSection'),
    otherGrid: document.getElementById('otherGrid'),
    otherCountBadge: document.getElementById('otherCountBadge'),
    postModal: document.getElementById('postModal'),
    closeModalBtn: document.getElementById('closeModalBtn'),
    modalBadges: document.getElementById('modalBadges'),
    modalTitle: document.getElementById('modalTitle'),
    modalMeta: document.getElementById('modalMeta'),
    modalBody: document.getElementById('modalBody'),
    modalHighlights: document.getElementById('modalHighlights'),
    modalOfficialLink: document.getElementById('modalOfficialLink'),
    copySourceUrlBtn: document.getElementById('copySourceUrlBtn'),
    scrollToTopBtn: document.getElementById('scrollToTopBtn'),
    toast: document.getElementById('toast'),
    toastText: document.getElementById('toastText')
  };

  var toastTimer = null;

  function t(key) {
    return (I18N[state.lang] && I18N[state.lang][key]) || key;
  }

  function showToast(msg) {
    if (toastTimer) clearTimeout(toastTimer);
    els.toastText.textContent = msg;
    els.toast.classList.remove('hidden');
    toastTimer = setTimeout(function () {
      els.toast.classList.add('hidden');
    }, 3000);
  }

  function formatDateDisplay(isoDate, style) {
    if (!isoDate || typeof isoDate !== 'string') return '';
    try {
      var parts = isoDate.split('-').map(Number);
      var dt = new Date(parts[0], parts[1] - 1, parts[2]);
      var locale = state.lang === 'ar'
        ? (style === 'hero' ? 'ar-u-ca-gregory-nu-arab' : 'ar-u-ca-gregory-nu-latn')
        : 'en-US';
      return dt.toLocaleDateString(locale, {
        year: 'numeric',
        month: style === 'hero' ? 'long' : 'short',
        day: 'numeric'
      });
    } catch (e) {
      return isoDate;
    }
  }

  function formatShortDate(isoDate) {
    if (!isoDate) return '';
    try {
      var parts = isoDate.split('-').map(Number);
      var dt = new Date(parts[0], parts[1] - 1, parts[2]);
      var locale = state.lang === 'ar' ? 'ar-u-ca-gregory-nu-latn' : 'en-US';
      return dt.toLocaleDateString(locale, { month: 'short', day: 'numeric' });
    } catch (e) {
      return isoDate;
    }
  }

  function getLocalizedField(field, lang) {
    if (!field) return '';
    if (typeof field === 'string') return field;
    return field[lang] || field.en || field.ar || '';
  }

  function getCompanyBadgeClass(companyId) {
    for (var i = 0; i < PRIORITY_COMPANIES.length; i++) {
      if (PRIORITY_COMPANIES[i].id === companyId) return PRIORITY_COMPANIES[i].badgeClass;
    }
    return 'bg-slate-500/10 text-slate-700 dark:text-slate-300 border-slate-500/25';
  }

  function formatLastUpdated(isoTimestamp) {
    if (!isoTimestamp) return '';
    try {
      var dt = new Date(isoTimestamp);
      if (isNaN(dt.getTime())) return '';
      var locale = state.lang === 'ar' ? 'ar-u-ca-gregory-nu-latn' : 'en-US';
      var dateText = dt.toLocaleDateString(locale, {
        year: 'numeric',
        month: 'long',
        day: 'numeric'
      });
      return t('lastUpdatedPrefix') + ' ' + dateText;
    } catch (e) {
      return '';
    }
  }

  function renderLastUpdated() {
    if (!els.heroLastUpdated || !els.heroLastUpdatedText) return;
    var text = formatLastUpdated(state.lastUpdated);
    if (text) {
      els.heroLastUpdatedText.textContent = text;
      els.heroLastUpdated.classList.remove('hidden');
      els.heroLastUpdated.classList.add('inline-flex');
    } else {
      els.heroLastUpdatedText.textContent = '';
      els.heroLastUpdated.classList.add('hidden');
      els.heroLastUpdated.classList.remove('inline-flex');
    }
  }

  function compareArticlesByDateThenImportance(a, b) {
    var dA = String(a.date || '2000-01-01');
    var dB = String(b.date || '2000-01-01');
    if (dB !== dA) return dB > dA ? 1 : -1;
    var impDiff = (b.importance || 0) - (a.importance || 0);
    if (impDiff !== 0) return impDiff;
    var oA = Object.prototype.hasOwnProperty.call(PRIORITY_ORDER, a.companyId) ? PRIORITY_ORDER[a.companyId] : 99;
    var oB = Object.prototype.hasOwnProperty.call(PRIORITY_ORDER, b.companyId) ? PRIORITY_ORDER[b.companyId] : 99;
    return oA - oB;
  }

  function getTopFeaturedArticle(list) {
    if (!list || list.length === 0) return null;
    var sorted = list.slice().sort(function (a, b) {
      var tA = a.tier === 1 ? 0 : 1;
      var tB = b.tier === 1 ? 0 : 1;
      if (tA !== tB) return tA - tB;
      return compareArticlesByDateThenImportance(a, b);
    });
    return sorted[0];
  }

  function applyTheme() {
    if (state.theme === 'dark') {
      els.html.classList.add('dark');
      els.themeIconSun.classList.remove('hidden');
      els.themeIconMoon.classList.add('hidden');
      if (els.themeColorMeta) els.themeColorMeta.setAttribute('content', '#070d18');
    } else {
      els.html.classList.remove('dark');
      els.themeIconSun.classList.add('hidden');
      els.themeIconMoon.classList.remove('hidden');
      if (els.themeColorMeta) els.themeColorMeta.setAttribute('content', '#f8fafc');
    }
    setStored('aibrief_theme', state.theme);
  }

  function applyLanguage() {
    els.html.lang = state.lang;
    els.html.dir = state.lang === 'ar' ? 'rtl' : 'ltr';
    els.langToggleText.textContent = state.lang === 'ar' ? 'EN' : 'عربي';
    document.title = state.lang === 'ar'
      ? 'AI Brief — موجز الذكاء الاصطناعي'
      : 'AI Brief — AI Intelligence Digest';
    els.searchInput.placeholder = t('searchPlaceholder');

    els.scrollToTopBtn.setAttribute('aria-label', t('scrollTopAria'));
    els.scrollToTopBtn.setAttribute('title', t('scrollTopAria'));
    els.closeModalBtn.setAttribute('aria-label', t('closeAria'));
    els.langToggleBtn.setAttribute('aria-label', t('switchLangAria'));
    els.themeToggleBtn.setAttribute('aria-label', t('toggleThemeAria'));
    els.clearSearchBtn.setAttribute('aria-label', t('clearSearchAria'));

    var nodes = document.querySelectorAll('[data-i18n]');
    for (var i = 0; i < nodes.length; i++) {
      var key = nodes[i].getAttribute('data-i18n');
      if (key) nodes[i].textContent = t(key);
    }

    setStored('aibrief_lang', state.lang);
  }

  function renderHero() {
    var list = state.articles;
    if (!list || list.length === 0) {
      els.statArticlesCount.textContent = '--';
      els.statCategoriesCount.textContent = '--';
      els.statSourcesCount.textContent = '--';
      els.heroReadArticleBtn.disabled = true;
      state.featuredPostId = null;
      return;
    }

    var categories = {};
    var sources = {};
    for (var i = 0; i < list.length; i++) {
      var a = list[i];
      var catKey = getLocalizedField(a.category, 'en') || getLocalizedField(a.category, 'ar');
      if (catKey) categories[catKey] = true;
      var srcKey = a.officialDomain || a.companyId;
      if (srcKey) sources[srcKey] = true;
    }

    els.statArticlesCount.textContent = pad2(list.length);
    els.statCategoriesCount.textContent = pad2(Object.keys(categories).length);
    els.statSourcesCount.textContent = pad2(Object.keys(sources).length);
    renderLastUpdated();

    var top = getTopFeaturedArticle(list);
    if (!top) return;

    state.featuredPostId = top.id;
    els.heroFeaturedCategoryText.textContent = getLocalizedField(top.category, state.lang);
    els.heroFeaturedTitle.textContent = getLocalizedField(top.title, state.lang);
    els.heroFeaturedSummary.textContent = getLocalizedField(top.summary, state.lang);
    els.heroFeaturedDate.textContent = formatDateDisplay(top.date, 'hero');
    els.heroReadArticleBtn.disabled = false;
  }

  function renderDatePills() {
    var todayIso = getLocalTodayIso();
    var uniqueDatesMap = {};
    for (var i = 0; i < state.articles.length; i++) {
      if (state.articles[i].date) uniqueDatesMap[state.articles[i].date] = true;
    }
    var sortedDates = Object.keys(uniqueDatesMap).sort().reverse().slice(0, 4);

    var pills = [{ value: 'all', label: t('allDates') }];
    for (var j = 0; j < sortedDates.length; j++) {
      var dt = sortedDates[j];
      var shortLabel = formatShortDate(dt);
      var lbl = dt === todayIso ? t('todayWord') + ' (' + shortLabel + ')' : shortLabel;
      pills.push({ value: dt, label: lbl });
    }

    els.datePillsContainer.innerHTML = pills.map(function (p) {
      var active = state.selectedDate === p.value;
      return '<button type="button" data-date-pill="' + escapeHtml(p.value) + '" class="px-3.5 py-1.5 rounded-full text-xs font-bold whitespace-nowrap transition-colors border cursor-pointer ' +
        (active
          ? 'bg-cyan-600 text-white border-cyan-600 shadow-sm'
          : 'bg-slate-100 dark:bg-slate-800/80 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-700 hover:border-cyan-500/50') +
        '">' + escapeHtml(p.label) + '</button>';
    }).join('');

    els.datePicker.value = state.selectedDate === 'all' ? '' : state.selectedDate;
  }

  function renderCompanyChips() {
    var chips = [{ id: 'all', label: t('allCompanies') }]
      .concat(PRIORITY_COMPANIES.map(function (c) { return { id: c.id, label: c.name }; }))
      .concat([{ id: 'others', label: t('otherCompaniesChip') }]);

    els.companyChipsContainer.innerHTML = chips.map(function (c) {
      var active = state.selectedCompany === c.id;
      return '<button type="button" data-company-chip="' + escapeHtml(c.id) + '" class="px-3 py-1.5 rounded-xl text-xs font-bold whitespace-nowrap transition-colors border cursor-pointer ' +
        (active
          ? 'bg-slate-900 dark:bg-white text-white dark:text-slate-900 border-slate-900 dark:border-white shadow-sm'
          : 'bg-white dark:bg-[#070d18]/70 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-800 hover:border-cyan-500/50') +
        '">' + escapeHtml(c.label) + '</button>';
    }).join('');
  }

  function createCardHTML(article) {
    var badgeClass = getCompanyBadgeClass(article.companyId);
    var title = escapeHtml(getLocalizedField(article.title, state.lang));
    var summary = escapeHtml(getLocalizedField(article.summary, state.lang));
    var category = escapeHtml(getLocalizedField(article.category, state.lang));
    var dateStr = escapeHtml(formatDateDisplay(article.date, 'card'));
    var companyName = escapeHtml(article.companyName);
    var idAttr = escapeHtml(article.id);
    var isPriority = article.tier === 1;

    return '<article class="news-card group flex flex-col justify-between bg-white dark:bg-[#111c30] rounded-2xl p-5 border border-slate-200/90 dark:border-slate-800 hover:border-cyan-500/50 dark:hover:border-cyan-400/40 shadow-sm hover:shadow-lg transition-colors duration-200">' +
      '<div class="space-y-3.5">' +
        '<div class="flex items-center justify-between gap-2 flex-wrap">' +
          '<div class="flex items-center gap-1.5 flex-wrap">' +
            '<span class="inline-flex items-center px-2.5 py-1 rounded-lg text-xs font-extrabold border ' + badgeClass + '">' + companyName + '</span>' +
            (isPriority ? '<span class="inline-flex items-center gap-1 px-2 py-1 rounded-lg text-[11px] font-bold bg-amber-500/10 text-amber-700 dark:text-amber-300 border border-amber-500/20">' + ICONS.star + escapeHtml(t('priorityBadge')) + '</span>' : '') +
          '</div>' +
          '<span class="text-[11px] font-semibold text-slate-500 dark:text-slate-400 flex items-center gap-1">' + ICONS.calendar + dateStr + '</span>' +
        '</div>' +
        '<div class="space-y-2">' +
          '<h3 class="text-base sm:text-lg font-extrabold text-slate-900 dark:text-white leading-snug line-clamp-2 group-hover:text-cyan-700 dark:group-hover:text-[#22d3ee] transition-colors">' + title + '</h3>' +
          '<p class="text-xs sm:text-sm text-slate-600 dark:text-slate-300 leading-relaxed line-clamp-3">' + summary + '</p>' +
        '</div>' +
      '</div>' +
      '<div class="mt-5 pt-4 border-t border-slate-100 dark:border-slate-800/80 space-y-3">' +
        '<div class="flex items-center justify-between gap-2 text-[11px]">' +
          '<span class="px-2.5 py-0.5 rounded-full bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 font-semibold">' + category + '</span>' +
          '<span class="inline-flex items-center gap-1 text-emerald-700 dark:text-emerald-400 font-bold">' + ICONS.badgeCheck + escapeHtml(t('verifiedBadge')) + '</span>' +
        '</div>' +
        '<button type="button" data-open-post="' + idAttr + '" class="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-slate-900 hover:bg-cyan-600 dark:bg-slate-800 dark:hover:bg-[#22d3ee] text-white dark:hover:text-slate-950 text-xs sm:text-sm font-bold transition-colors cursor-pointer">' +
          ICONS.bookOpen +
          '<span>' + escapeHtml(t('viewPostBtn')) + '</span>' +
        '</button>' +
      '</div>' +
    '</article>';
  }

  function renderNews() {
    if (state.loading && state.articles.length === 0) {
      els.skeletonLoader.classList.remove('hidden');
      els.errorStateSection.classList.add('hidden');
      els.emptyStateSection.classList.add('hidden');
      els.prioritySection.classList.add('hidden');
      els.otherSection.classList.add('hidden');
      return;
    }

    els.skeletonLoader.classList.add('hidden');

    if (state.hasError && state.articles.length === 0) {
      els.errorStateSection.classList.remove('hidden');
      els.emptyStateSection.classList.add('hidden');
      els.prioritySection.classList.add('hidden');
      els.otherSection.classList.add('hidden');
      return;
    }

    els.errorStateSection.classList.add('hidden');

    var q = state.searchQuery.trim().toLowerCase();

    var filtered = state.articles.filter(function (a) {
      if (state.selectedDate !== 'all' && a.date !== state.selectedDate) return false;
      if (state.selectedCompany === 'others') {
        if (PRIORITY_IDS[a.companyId]) return false;
      } else if (state.selectedCompany !== 'all') {
        if (a.companyId !== state.selectedCompany) return false;
      }
      if (q) {
        var hay = [
          a.companyName,
          getLocalizedField(a.title, 'ar'),
          getLocalizedField(a.title, 'en'),
          getLocalizedField(a.summary, 'ar'),
          getLocalizedField(a.summary, 'en'),
          getLocalizedField(a.category, 'ar'),
          getLocalizedField(a.category, 'en')
        ].join(' ').toLowerCase();
        if (hay.indexOf(q) === -1) return false;
      }
      return true;
    });

    var priorityItems = filtered
      .filter(function (a) { return a.tier === 1; })
      .sort(compareArticlesByDateThenImportance);

    var otherItems = filtered
      .filter(function (a) { return a.tier !== 1; })
      .sort(compareArticlesByDateThenImportance);

    if (priorityItems.length === 0 && otherItems.length === 0) {
      els.prioritySection.classList.add('hidden');
      els.otherSection.classList.add('hidden');
      els.emptyStateSection.classList.remove('hidden');

      if (state.selectedDate !== 'all') {
        els.emptyStateTitle.textContent = t('emptyDayTitle');
        els.emptyStateDesc.textContent = t('emptyDayDesc');
      } else {
        els.emptyStateTitle.textContent = t('emptyFilterTitle');
        els.emptyStateDesc.textContent = t('emptyFilterDesc');
      }
      return;
    }

    els.emptyStateSection.classList.add('hidden');

    if (priorityItems.length > 0) {
      els.prioritySection.classList.remove('hidden');
      els.priorityGrid.innerHTML = priorityItems.map(createCardHTML).join('');
      els.priorityCountBadge.textContent = priorityItems.length + ' ' + (priorityItems.length === 1 ? t('singleNewsSuffix') : t('newsCountSuffix'));
    } else {
      els.prioritySection.classList.add('hidden');
    }

    if (otherItems.length > 0) {
      els.otherSection.classList.remove('hidden');
      els.otherGrid.innerHTML = otherItems.map(createCardHTML).join('');
      els.otherCountBadge.textContent = otherItems.length + ' ' + (otherItems.length === 1 ? t('singleNewsSuffix') : t('newsCountSuffix'));
    } else {
      els.otherSection.classList.add('hidden');
    }
  }

  function openPostModal(postId) {
    var article = null;
    for (var i = 0; i < state.articles.length; i++) {
      if (state.articles[i].id === postId) {
        article = state.articles[i];
        break;
      }
    }
    if (!article) return;

    state.activePostId = postId;

    var badgeClass = getCompanyBadgeClass(article.companyId);
    els.modalBadges.innerHTML =
      '<span class="inline-flex items-center px-3 py-1 rounded-lg text-xs font-extrabold border ' + badgeClass + '">' + escapeHtml(article.companyName) + '</span>' +
      '<span class="inline-flex items-center px-2.5 py-1 rounded-lg text-xs font-semibold bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300">' + escapeHtml(getLocalizedField(article.category, state.lang)) + '</span>' +
      '<span class="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-bold bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 border border-emerald-500/20">' + ICONS.shieldCheck + escapeHtml(t('verifiedBadge')) + '</span>';

    els.modalTitle.textContent = getLocalizedField(article.title, state.lang);
    els.modalMeta.innerHTML =
      '<span class="inline-flex items-center gap-1">' + ICONS.calendarLg + escapeHtml(formatDateDisplay(article.date, 'card')) + '</span>' +
      '<span>•</span>' +
      '<span class="inline-flex items-center gap-1">' + ICONS.globe + escapeHtml(article.officialDomain) + '</span>' +
      '<span>•</span>' +
      '<span class="inline-flex items-center gap-1 font-bold text-cyan-700 dark:text-[#22d3ee]">' + escapeHtml(t('importanceLabel')) + ': ' + escapeHtml(article.importance) + '/100</span>';

    var paragraphs = (article.fullText && article.fullText[state.lang]) || [getLocalizedField(article.summary, state.lang)];
    els.modalBody.innerHTML = paragraphs.map(function (p) {
      return '<p>' + escapeHtml(p) + '</p>';
    }).join('');

    var highlights = (article.highlights && article.highlights[state.lang]) || [];
    els.modalHighlights.innerHTML = highlights.map(function (h) {
      return '<li>' + escapeHtml(h) + '</li>';
    }).join('');

    els.modalOfficialLink.href = safeUrl(article.officialUrl);
    els.postModal.classList.remove('hidden');
    document.body.style.overflow = 'hidden';
  }

  function closePostModal() {
    state.activePostId = null;
    els.postModal.classList.add('hidden');
    document.body.style.overflow = '';
  }

  function copyToClipboard(text) {
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(text).then(function () {
        showToast(t('copiedToast'));
      }).catch(function () {
        fallbackCopy(text);
      });
    } else {
      fallbackCopy(text);
    }
  }

  function fallbackCopy(text) {
    var ta = document.createElement('textarea');
    ta.value = text;
    ta.style.position = 'fixed';
    ta.style.opacity = '0';
    document.body.appendChild(ta);
    ta.select();
    try {
      document.execCommand('copy');
      showToast(t('copiedToast'));
    } catch (e) {}
    document.body.removeChild(ta);
  }

  function loadCachedArticles() {
    try {
      var raw = localStorage.getItem(CACHE_KEY);
      if (!raw) return false;
      var parsed = JSON.parse(raw);
      if (parsed && Array.isArray(parsed.articles) && parsed.articles.length > 0) {
        state.articles = parsed.articles;
        state.lastUpdated = parsed.last_updated || '';
        state.loading = false;
        return true;
      }
    } catch (e) {}
    return false;
  }

  function fetchArticles(isManualRefresh) {
    if (isManualRefresh && state.refreshing) return;

    if (isManualRefresh) {
      state.refreshing = true;
      els.refreshNewsBtn.disabled = true;
      els.refreshIcon.classList.add('animate-spin');
      els.refreshBtnText.textContent = t('refreshingBtn');
    } else {
      state.hasError = false;
    }

    var url = isManualRefresh ? DATA_URL + '?t=' + Date.now() : DATA_URL;
    var fetchOpts = isManualRefresh ? { cache: 'reload' } : { cache: 'no-cache' };

    return fetch(url, fetchOpts)
      .then(function (resp) {
        if (!resp.ok) throw new Error('HTTP ' + resp.status);
        return resp.json();
      })
      .then(function (payload) {
        if (!payload || !Array.isArray(payload.articles)) {
          throw new Error('Invalid news payload');
        }
        state.articles = payload.articles;
        state.lastUpdated = payload.last_updated || '';
        state.loading = false;
        state.hasError = false;
        setStored(CACHE_KEY, JSON.stringify({ articles: payload.articles, last_updated: payload.last_updated || '' }));
        renderHero();
        renderDatePills();
        renderNews();
        if (state.activePostId) openPostModal(state.activePostId);
        if (isManualRefresh) showToast(t('refreshedToast'));
      })
      .catch(function () {
        state.loading = false;
        if (state.articles.length === 0) state.hasError = true;
        renderNews();
        if (isManualRefresh) showToast(t('refreshErrorToast'));
      })
      .finally(function () {
        if (isManualRefresh) {
          state.refreshing = false;
          els.refreshNewsBtn.disabled = false;
          els.refreshIcon.classList.remove('animate-spin');
          els.refreshBtnText.textContent = t('refreshNowBtn');
        }
      });
  }

  function resetAllFilters() {
    state.selectedDate = 'all';
    state.selectedCompany = 'all';
    state.searchQuery = '';
    els.searchInput.value = '';
    els.clearSearchBtn.classList.add('hidden');
    renderDatePills();
    renderCompanyChips();
    renderNews();
  }

  // Event Listeners
  els.langToggleBtn.addEventListener('click', function () {
    state.lang = state.lang === 'ar' ? 'en' : 'ar';
    applyLanguage();
    renderHero();
    renderDatePills();
    renderCompanyChips();
    renderNews();
    if (state.activePostId) openPostModal(state.activePostId);
  });

  els.themeToggleBtn.addEventListener('click', function () {
    state.theme = state.theme === 'dark' ? 'light' : 'dark';
    applyTheme();
  });

  els.refreshNewsBtn.addEventListener('click', function () {
    fetchArticles(true);
  });

  els.retryFetchBtn.addEventListener('click', function () {
    state.loading = true;
    state.hasError = false;
    renderNews();
    fetchArticles(false);
  });

  els.heroReadArticleBtn.addEventListener('click', function () {
    if (state.featuredPostId) openPostModal(state.featuredPostId);
  });

  els.heroFeaturedTitle.addEventListener('click', function () {
    if (state.featuredPostId) openPostModal(state.featuredPostId);
  });

  els.searchInput.addEventListener('input', function (e) {
    state.searchQuery = e.target.value;
    els.clearSearchBtn.classList.toggle('hidden', !state.searchQuery);
    renderNews();
  });

  els.clearSearchBtn.addEventListener('click', function () {
    state.searchQuery = '';
    els.searchInput.value = '';
    els.clearSearchBtn.classList.add('hidden');
    renderNews();
  });

  els.datePicker.addEventListener('change', function (e) {
    state.selectedDate = e.target.value || 'all';
    renderDatePills();
    renderNews();
  });

  els.datePillsContainer.addEventListener('click', function (e) {
    var btn = e.target.closest('[data-date-pill]');
    if (!btn) return;
    state.selectedDate = btn.getAttribute('data-date-pill');
    renderDatePills();
    renderNews();
  });

  els.companyChipsContainer.addEventListener('click', function (e) {
    var btn = e.target.closest('[data-company-chip]');
    if (!btn) return;
    state.selectedCompany = btn.getAttribute('data-company-chip');
    renderCompanyChips();
    renderNews();
  });

  els.resetFiltersBtn.addEventListener('click', resetAllFilters);

  els.brandHomeLink.addEventListener('click', function () {
    resetAllFilters();
  });

  document.addEventListener('click', function (e) {
    var openBtn = e.target.closest('[data-open-post]');
    if (openBtn) {
      openPostModal(openBtn.getAttribute('data-open-post'));
    }
  });

  els.closeModalBtn.addEventListener('click', closePostModal);
  els.postModal.addEventListener('click', function (e) {
    if (e.target === els.postModal) closePostModal();
  });
  document.addEventListener('keydown', function (e) {
    if (e.key === 'Escape' && state.activePostId) closePostModal();
  });

  els.copySourceUrlBtn.addEventListener('click', function () {
    for (var i = 0; i < state.articles.length; i++) {
      if (state.articles[i].id === state.activePostId) {
        copyToClipboard(safeUrl(state.articles[i].officialUrl));
        break;
      }
    }
  });

  // Scroll-to-Top Button (passive + rAF throttled for 60fps on weak devices)
  var scrollTicking = false;
  function updateScrollTopVisibility() {
    var y = window.scrollY || document.documentElement.scrollTop || 0;
    if (y > 260) {
      els.scrollToTopBtn.classList.add('is-visible');
    } else {
      els.scrollToTopBtn.classList.remove('is-visible');
    }
    scrollTicking = false;
  }

  window.addEventListener('scroll', function () {
    if (!scrollTicking) {
      scrollTicking = true;
      window.requestAnimationFrame(updateScrollTopVisibility);
    }
  }, { passive: true });

  els.scrollToTopBtn.addEventListener('click', function () {
    var reduceMotion = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    window.scrollTo({ top: 0, behavior: reduceMotion ? 'auto' : 'smooth' });
  });

  // Initialize immediately
  applyTheme();
  applyLanguage();
  loadCachedArticles();
  renderHero();
  renderDatePills();
  renderCompanyChips();
  renderNews();
  updateScrollTopVisibility();
  fetchArticles(false);
})();
