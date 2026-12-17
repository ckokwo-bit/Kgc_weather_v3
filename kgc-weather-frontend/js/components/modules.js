// Gestion des 2 modules interactifs en drawers sur le dashboard KGC Weather V3
(function () {
  'use strict';

  const bodyIds = {
    clothing: 'clothingBody',
    activities: 'activitiesBody',
  };

  let backdrop = null;
  let drawers = {};
  let currentDrawer = null;
  let previousFocus = null;

  // Échappement HTML sécurisé pour les données injectées
  function escapeHtml(value) {
    return String(value ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  // Récupération de la ville active sur le dashboard
  function getActiveCity() {
    const stored = window.storage ? window.storage.get('last_city', null) : null;
    if (stored) return stored;
    const cityEl = document.getElementById('dash-city-name');
    const domCity = cityEl ? cityEl.textContent.trim() : '';
    if (domCity && domCity !== 'Localisation...') {
      return domCity;
    }
    return 'Nairobi';
  }

  // Lecture d'une valeur numérique météo depuis window.weather ou le DOM
  function readWeatherSnapshot() {
    const current = window.weather?.current || null;
    if (current) {
      return {
        temp: Number.isFinite(Number(current.temperature)) ? Number(current.temperature) : 28,
        humidity: Number.isFinite(Number(current.humidity)) ? Number(current.humidity) : 60,
        rainProb: Number.isFinite(Number(current.rain_probability)) ? Number(current.rain_probability) : 15,
        wind: Number.isFinite(Number(current.wind_speed)) ? Number(current.wind_speed) : 10,
      };
    }

    const tempEl = document.getElementById('dash-temp');
    const parsedTemp = tempEl ? parseFloat(tempEl.textContent) : NaN;
    let humidity = 60;
    let rainProb = 15;
    let wind = 10;

    document.querySelectorAll('#dash-conditions .condition-cell').forEach((cell) => {
      const label = cell.querySelector('.text-muted')?.textContent?.toLowerCase() || '';
      const rawVal = cell.querySelector('.text-mono')?.textContent || '';
      const num = parseFloat(rawVal);
      if (!Number.isFinite(num)) return;
      if (label.includes('humid')) humidity = num;
      if (label.includes('pluie')) rainProb = num;
      if (label.includes('vent')) wind = num;
    });

    return {
      temp: Number.isFinite(parsedTemp) ? parsedTemp : 28,
      humidity,
      rainProb,
      wind,
    };
  }

  // Icônes SVG minimalistes à double trait pour les tenues
  function getClothingIcon(kind) {
    if (kind === 'shirt') {
      return '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M16 4l-2 2.2a2.8 2.8 0 0 1-4 0L8 4 4.5 6.8l1.8 3.6L8 9.6V20h8V9.6l1.7.8 1.8-3.6L16 4z" stroke-width="1.5"/><path d="M12 6.8V20M12 9.8h.01M12 13.4h.01M12 17h.01" stroke-width="1" opacity="0.65"/></svg>';
    }
    if (kind === 'pants') {
      return '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M6.5 3.5h11l1 17h-4.2L12 11l-2.3 9.5H5.5l1-17z" stroke-width="1.5"/><path d="M6.3 6.2h11.4M12 3.5v2.7M9.2 10.5l-.4 6.5M14.8 10.5l.4 6.5" stroke-width="1" opacity="0.6"/></svg>';
    }
    if (kind === 'glasses') {
      return '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3" y="9" width="7.2" height="5.6" rx="2.2" stroke-width="1.5"/><rect x="13.8" y="9" width="7.2" height="5.6" rx="2.2" stroke-width="1.5"/><path d="M10.2 11.4c1-.9 2.6-.9 3.6 0M3 10.5L4.8 6.5M21 10.5l-1.8-4" stroke-width="1.3"/><path d="M4.6 10.8l2 2M15.4 10.8l2 2" stroke-width="1" opacity="0.5"/></svg>';
    }
    if (kind === 'sweater') {
      return '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M8.5 3.5a3.5 3.5 0 0 0 7 0l4 3.5-1.5 5.5-2.5-.8V20h-7v-8.3L6 12.5 4.5 7l4-3.5z" stroke-width="1.5"/><path d="M8.5 18h7M9 5.5c1.8 1.5 4.2 1.5 6 0M10.2 10.5h3.6" stroke-width="1" opacity="0.6"/></svg>';
    }
    return '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M9 3.5h6l4.5 3.8-1.5 6-2-.6V20.5H8v-7.8l-2 .6-1.5-6L9 3.5z" stroke-width="1.5"/><path d="M12 6v14.5M9.5 3.5L12 6.8l2.5-3.3M10 14h1.4M12.6 14H14" stroke-width="1" opacity="0.6"/></svg>';
  }

  function getUserUnitPrefs() {
    const user = window.auth ? window.auth.getCurrentUser() : null;
    const guestPrefs = window.storage ? window.storage.get('guest_preferences', {}) : {};
    return {
      unit: user?.preferences?.unit || guestPrefs?.unit || 'C',
      windUnit: user?.preferences?.wind_unit || guestPrefs?.wind_unit || 'kmh',
    };
  }

  function formatDisplayTemp(tempC, unit) {
    return unit === 'F' ? `${Math.round((tempC * 9) / 5 + 32)}°F` : `${Math.round(tempC)}°C`;
  }

  // Recommandations vestimentaires selon température et humidité
  function getClothingRecommendations(temp, humidity, unit = 'C') {
    const humidNote = humidity >= 75 ? ' Humidité élevée : privilégiez des coupes respirantes.' : '';
    const tempStr = formatDisplayTemp(temp, unit);

    if (temp >= 28) {
      return {
        items: [
          {
            name: 'Chemise en lin',
            reason: `Fibre naturelle légère idéale autour de ${tempStr} pour laisser circuler l’air.${humidNote}`,
            icon: getClothingIcon('shirt'),
          },
          {
            name: 'Pantalon coton ample',
            reason: 'Coupe fluide évitant l’accumulation de chaleur lors de vos déplacements en journée.',
            icon: getClothingIcon('pants'),
          },
          {
            name: 'Lunettes de soleil',
            reason: 'Protection indispensable contre la réverbération et l’éblouissement solaire.',
            icon: getClothingIcon('glasses'),
          },
        ],
        avoid: 'Vestes doublées, cuir et textiles synthétiques qui retiennent la chaleur et l’humidité.',
      };
    }

    if (temp >= 20) {
      return {
        items: [
          {
            name: 'T-shirt coton',
            reason: `Base douce et respirante adaptée à une température modérée de ${tempStr}.${humidNote}`,
            icon: getClothingIcon('shirt'),
          },
          {
            name: 'Veste légère',
            reason: 'Pratique pour les transitions entre matinée fraîche, vent urbain et fin d’après-midi.',
            icon: getClothingIcon('sweater'),
          },
        ],
        avoid: 'Manteaux lourds et pulls épais qui risquent de devenir encombrants en milieu de journée.',
      };
    }

    return {
      items: [
        {
          name: 'Pull chaud',
          reason: `Isolation thermique confortable pour conserver la chaleur sous ${tempStr}.`,
          icon: getClothingIcon('sweater'),
        },
        {
          name: 'Manteau structuré',
          reason: 'Barrière efficace contre le vent et les variations thermiques du matin ou du soir.',
          icon: getClothingIcon('coat'),
        },
      ],
      avoid: 'Vêtements trop légers, manches courtes sans couche supérieure et tissus ajourés.',
    };
  }

  // Recommandations d'activités triées par pertinence
  function getActivityRecommendations(temp, rainProb, wind, unit = 'C', windUnit = 'kmh') {
    const list = [];
    const tempStr = formatDisplayTemp(temp, unit);
    const windStr = windUnit === 'mph' ? `${Math.round(wind * 0.621371)} mph` : `${Math.round(wind)} km/h`;

    if (rainProb < 30 && temp < 32) {
      list.push({
        name: 'Marché en plein air',
        rating: 5,
        reason: `Ciel clément (${Math.round(rainProb)}% de risque de pluie) et douceur idéale pour flâner sans hâte.`,
      });
      list.push({
        name: 'Jogging matinal',
        rating: 4,
        reason: `Température clémente de ${tempStr} propice à un effort cardiovasculaire régulier.`,
      });
    }

    if (rainProb >= 30) {
      list.push({
        name: 'Randonnée en forêt',
        rating: 1,
        reason: `Déconseillé — risque de pluie à ${Math.round(rainProb)}% rendant les sentiers glissants.`,
      });
    }

    if (wind > 20) {
      list.push({
        name: 'Pique-nique en extérieur',
        rating: 2,
        reason: `Rafales autour de ${windStr} pouvant gêner l’installation en espace ouvert.`,
      });
    }

    if (list.length < 3) {
      list.push({
        name: "Lecture à l'ombre",
        rating: 4,
        reason: 'Moment calme sous abri ou pergola pour profiter de l’air ambiant à l’abri du soleil direct.',
      });
    }

    return list.sort((a, b) => b.rating - a.rating);
  }

  // Module 2 : Tenue du jour
  function loadClothing(body) {
    const city = getActiveCity();
    const { temp, humidity } = readWeatherSnapshot();
    const { unit } = getUserUnitPrefs();
    const rec = getClothingRecommendations(temp, humidity, unit);

    const itemsHtml = rec.items
      .map(
        (item) => `
          <article class="clothing-item">
            <div class="clothing-item__visual">${item.icon}</div>
            <div class="clothing-item__info">
              <h4>${escapeHtml(item.name)}</h4>
              <p class="clothing-item__reason">${escapeHtml(item.reason)}</p>
            </div>
          </article>
        `
      )
      .join('');

    body.innerHTML = `
      <p class="clothing-intro">
        Sélection éditoriale pour <strong>${escapeHtml(city)}</strong> à ${formatDisplayTemp(temp, unit)} (${Math.round(humidity)}% d’humidité).
      </p>
      <div class="clothing-list">${itemsHtml}</div>
      <div class="clothing-avoid">
        <strong>À éviter :</strong> ${escapeHtml(rec.avoid)}
      </div>
    `;

    body.dataset.loaded = 'true';
  }

  // Module 3 : Activités recommandées
  function loadActivities(body) {
    const city = getActiveCity();
    const { temp, rainProb, wind } = readWeatherSnapshot();
    const { unit, windUnit } = getUserUnitPrefs();
    const activities = getActivityRecommendations(temp, rainProb, wind, unit, windUnit);

    const cardsHtml = activities
      .map((act) => {
        let starsHtml = '';
        for (let i = 1; i <= 5; i += 1) {
          starsHtml += `<span class="star${i <= act.rating ? ' filled' : ''}" aria-hidden="true">★</span>`;
        }
        return `
          <article class="activity-card">
            <div class="activity-card__header">
              <h4 class="activity-card__name">${escapeHtml(act.name)}</h4>
              <div class="activity-card__rating" aria-label="Note ${act.rating} sur 5">
                ${starsHtml}
              </div>
            </div>
            <p class="activity-card__reason">${escapeHtml(act.reason)}</p>
          </article>
        `;
      })
      .join('');

    body.innerHTML = `
      <p class="clothing-intro">
        Suggestions calibrées pour <strong>${escapeHtml(city)}</strong> selon la température, la pluie et le vent du moment.
      </p>
      <div class="activities-list">${cardsHtml}</div>
    `;

    body.dataset.loaded = 'true';
  }

  // Chargement à jour lors de l'ouverture du drawer
  function loadContent(name) {
    const bodyId = bodyIds[name];
    const body = bodyId ? document.getElementById(bodyId) : null;
    if (!body) return;

    if (name === 'clothing') {
      loadClothing(body);
    } else if (name === 'activities') {
      loadActivities(body);
    }
  }

  // Ouverture du drawer sélectionné
  function openDrawer(name) {
    const drawer = drawers[name];
    if (!drawer || !backdrop) return;

    if (currentDrawer && currentDrawer !== name) {
      const active = drawers[currentDrawer];
      if (active) {
        active.classList.remove('is-open');
        active.setAttribute('aria-hidden', 'true');
      }
    }

    previousFocus = document.activeElement;
    loadContent(name);

    drawer.classList.add('is-open');
    drawer.setAttribute('aria-hidden', 'false');
    backdrop.classList.add('is-open');
    backdrop.setAttribute('aria-hidden', 'false');
    currentDrawer = name;
    document.body.style.overflow = 'hidden';

    const closeBtn = drawer.querySelector('[data-close]');
    if (closeBtn) {
      window.setTimeout(() => closeBtn.focus(), 100);
    }
  }

  // Fermeture du drawer actif
  function closeDrawer() {
    if (!currentDrawer) return;
    const drawer = drawers[currentDrawer];

    if (drawer) {
      drawer.classList.remove('is-open');
      drawer.setAttribute('aria-hidden', 'true');
    }
    if (backdrop) {
      backdrop.classList.remove('is-open');
      backdrop.setAttribute('aria-hidden', 'true');
    }

    document.body.style.overflow = '';
    if (previousFocus && typeof previousFocus.focus === 'function') {
      previousFocus.focus();
    }
    currentDrawer = null;
  }

  document.addEventListener('DOMContentLoaded', () => {
    backdrop = document.getElementById('drawerBackdrop');
    drawers = {
      clothing: document.getElementById('drawerClothing'),
      activities: document.getElementById('drawerActivities'),
    };

    document.querySelectorAll('[data-drawer]').forEach((btn) => {
      btn.addEventListener('click', () => {
        openDrawer(btn.dataset.drawer);
      });
    });

    document.querySelectorAll('[data-close]').forEach((btn) => {
      btn.addEventListener('click', closeDrawer);
    });

    if (backdrop) {
      backdrop.addEventListener('click', closeDrawer);
    }

    document.addEventListener('keydown', (event) => {
      if (event.key === 'Escape') {
        closeDrawer();
      }
    });
  });

  window.modules = {
    open: openDrawer,
    close: closeDrawer,
  };
})();
