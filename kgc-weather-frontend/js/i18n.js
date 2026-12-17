// Système d'internationalisation instantané FR / EN — KGC Weather V3
(function () {
  const STORAGE_KEY = 'kgc_lang';

  const DICT = {
    fr: {
      // Navigation
      'nav.home': 'Accueil',
      'nav.dashboard': 'Météo',
      'nav.planner': 'Planificateur',
      'nav.chat': 'Chat',
      'nav.rewards': 'Récompenses',
      'nav.series': 'Ma Série',
      'nav.help': 'Aide',
      'nav.register': 'Créer un compte',
      'nav.login': 'Connexion',
      'nav.profile': 'Profil',
      'nav.logout': 'Se déconnecter',
      'nav.admin': 'Admin',
      'nav.settings': 'Paramètres',
      'nav.search_placeholder': 'Changer de ville...',
      'nav.geolocate': 'Me géolocaliser',
      // Dashboard
      'dash.live': 'Temps réel',
      'dash.feels': 'Ressenti',
      'dash.action_analysis_title': 'Analyse KGC AI',
      'dash.action_analysis_desc': 'Découvrez l’analyse gratuite du jour',
      'dash.action_clothing_title': 'Vêtements',
      'dash.action_clothing_desc': 'La tenue adaptée à ce temps',
      'dash.action_activities_title': 'Activités',
      'dash.action_activities_desc': 'Idées de sorties et déplacements',
      'dash.analysis_label': 'Lecture IA',
      'dash.analysis_title': 'Synthèse du jour',
      'dash.analysis_subtitle': 'Lecture contextuelle gratuite et mise à jour en direct',
      'dash.conditions_label': 'Mesures en direct',
      'dash.conditions_title': 'Conditions atmosphériques',
      'dash.hourly_label': 'Prévisions 24h',
      'dash.hourly_title': 'Évolution horaire',
      'dash.hourly_subtitle': 'Courbe thermique et probabilité de pluie sur la journée',
      'dash.seven_day_label': 'Tendance 7 jours',
      'dash.seven_day_title': 'Semaine à venir',
      'dash.seven_day_subtitle': 'Maximales en terracotta et minimales en bleu-gris',
      'dash.feedback_prompt': 'Ce bulletin vous est utile ?',
      'dash.share': 'Partager',
      // Cadrans
      'dial.sun': 'Soleil',
      'dial.night_cycle': 'Cycle nocturne',
      'dial.wind': 'Vent',
      'dial.humidity': 'Humidité',
      'dial.humidity_sub': 'Humidité relative',
      'dial.pressure': 'Pression',
      'dial.sunrise': 'Lever',
      'dial.sunset': 'Coucher',
      // Chat
      'chat.limit_reached': 'Limite atteinte (5/5). Continuer avec 15 coins ?',
      'chat.remaining': 'gratuits',
      'chat.unlimited': 'Messages illimités',
      // Séries & PWA
      'series.title': 'Ma Série',
      'pwa.install': 'Installer l’app',
      'pwa.offline': 'Vous êtes hors-ligne — Mode hors-ligne',
      // Erreurs & Auth
      'err.city_not_found': 'Ville introuvable',
      'err.weather_unavailable': 'Météo indisponible',
      'err.access_denied': 'Accès refusé',
      'err.network': 'Connexion impossible, vérifiez le serveur',
      // Aide
      'help.eyebrow': 'Documentation',
      'help.title': 'Centre d’aide',
      'help.desc': 'Toutes les réponses essentielles pour lire vos prévisions, utiliser l’analyse gratuite et personnaliser KGC Weather.',
      'help.search_placeholder': 'Rechercher une question (ex : lune, vent, chat, thème...)',
      'help.back': '← Retour au bulletin météo',
      'help.empty': 'Aucun résultat ne correspond à votre recherche.',
    },
    en: {
      // Navigation
      'nav.home': 'Home',
      'nav.dashboard': 'Weather',
      'nav.planner': 'Planner',
      'nav.chat': 'Chat',
      'nav.rewards': 'Rewards',
      'nav.series': 'Streak',
      'nav.help': 'Help',
      'nav.register': 'Create account',
      'nav.login': 'Sign in',
      'nav.profile': 'Profile',
      'nav.logout': 'Sign out',
      'nav.admin': 'Admin',
      'nav.settings': 'Settings',
      'nav.search_placeholder': 'Change city...',
      'nav.geolocate': 'Locate me',
      // Dashboard
      'dash.live': 'Live',
      'dash.feels': 'Feels like',
      'dash.action_analysis_title': 'KGC AI Analysis',
      'dash.action_analysis_desc': 'Explore today’s free insight',
      'dash.action_clothing_title': 'Clothing',
      'dash.action_clothing_desc': 'Outfits suited for this weather',
      'dash.action_activities_title': 'Activities',
      'dash.action_activities_desc': 'Outings and travel suggestions',
      'dash.analysis_label': 'AI Reading',
      'dash.analysis_title': 'Daily brief',
      'dash.analysis_subtitle': 'Free contextual summary updated live',
      'dash.conditions_label': 'Live measurements',
      'dash.conditions_title': 'Atmospheric conditions',
      'dash.hourly_label': '24h Forecast',
      'dash.hourly_title': 'Hourly trend',
      'dash.hourly_subtitle': 'Temperature curve and rain probability today',
      'dash.seven_day_label': '7-Day Outlook',
      'dash.seven_day_title': 'Week ahead',
      'dash.seven_day_subtitle': 'Highs in terracotta and lows in slate blue',
      'dash.feedback_prompt': 'Was this forecast helpful?',
      'dash.share': 'Share',
      // Dials
      'dial.sun': 'Sun',
      'dial.night_cycle': 'Night cycle',
      'dial.wind': 'Wind',
      'dial.humidity': 'Humidity',
      'dial.humidity_sub': 'Relative humidity',
      'dial.pressure': 'Pressure',
      'dial.sunrise': 'Sunrise',
      'dial.sunset': 'Sunset',
      // Chat
      'chat.limit_reached': 'Daily limit reached (5/5). Continue for 15 coins?',
      'chat.remaining': 'free left',
      'chat.unlimited': 'Unlimited messages',
      // Streaks & PWA
      'series.title': 'My Streak',
      'pwa.install': 'Install app',
      'pwa.offline': 'You are offline — Offline mode',
      // Errors & Auth
      'err.city_not_found': 'City not found',
      'err.weather_unavailable': 'Weather unavailable',
      'err.access_denied': 'Access denied',
      'err.network': 'Connection failed, please check the server',
      // Help
      'help.eyebrow': 'Documentation',
      'help.title': 'Help Center',
      'help.desc': 'Everything you need to read forecasts, use the free AI analysis, and personalize KGC Weather.',
      'help.search_placeholder': 'Search a question (e.g. moon, wind, chat, theme...)',
      'help.back': '← Back to weather dashboard',
      'help.empty': 'No results match your search.',
    },
  };

  function getLang() {
    const stored = window.localStorage ? window.localStorage.getItem(STORAGE_KEY) : null;
    if (stored === 'en' || stored === 'fr') return stored;
    const guestPrefs = window.storage ? window.storage.get('guest_preferences', null) : null;
    if (guestPrefs && (guestPrefs.language === 'en' || guestPrefs.language === 'fr')) {
      return guestPrefs.language;
    }
    return 'fr';
  }

  function t(key, fallback = '') {
    const lang = getLang();
    return (DICT[lang] && DICT[lang][key]) || (DICT.fr && DICT.fr[key]) || fallback || key;
  }

  function applyTranslations(root = document) {
    const lang = getLang();
    document.documentElement.setAttribute('lang', lang);

    root.querySelectorAll('[data-i18n]').forEach((el) => {
      const key = el.getAttribute('data-i18n');
      if (key) el.textContent = t(key, el.textContent);
    });

    root.querySelectorAll('[data-i18n-placeholder]').forEach((el) => {
      const key = el.getAttribute('data-i18n-placeholder');
      if (key) el.setAttribute('placeholder', t(key, el.getAttribute('placeholder') || ''));
    });

    root.querySelectorAll('[data-i18n-title]').forEach((el) => {
      const key = el.getAttribute('data-i18n-title');
      if (key) el.setAttribute('title', t(key, el.getAttribute('title') || ''));
    });

    const toggleBtn = document.getElementById('navbar-lang-toggle');
    if (toggleBtn) {
      toggleBtn.textContent = lang === 'fr' ? 'EN' : 'FR';
      toggleBtn.setAttribute('title', lang === 'fr' ? 'Switch to English' : 'Passer en français');
    }
  }

  function setLang(nextLang) {
    const clean = nextLang === 'en' ? 'en' : 'fr';
    try {
      window.localStorage.setItem(STORAGE_KEY, clean);
    } catch {
      // Ignorer
    }
    if (window.storage) {
      const guestPrefs = window.storage.get('guest_preferences', {}) || {};
      window.storage.set('guest_preferences', { ...guestPrefs, language: clean });
    }
    applyTranslations();
    document.dispatchEvent(new CustomEvent('lang:change', { detail: { language: clean } }));
    return clean;
  }

  function toggleLang() {
    return setLang(getLang() === 'fr' ? 'en' : 'fr');
  }

  document.addEventListener('DOMContentLoaded', () => applyTranslations());

  window.i18n = {
    getLang,
    setLang,
    toggleLang,
    t,
    apply: applyTranslations,
    dict: DICT,
  };
})();
