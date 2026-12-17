// Autocomplétion des villes d'Afrique et du monde depuis assets/data/cities.json
(function () {
  let cachedCities = null;

  async function loadCities() {
    if (cachedCities) return cachedCities;
    try {
      const resp = await window.fetch('assets/data/cities.json');
      cachedCities = await resp.json();
    } catch {
      cachedCities = [];
    }
    return cachedCities;
  }

  function initCitySearch(inputId, listId) {
    const input = document.getElementById(inputId);
    const list = document.getElementById(listId);
    if (!input || !list) return;

    let matches = [];
    let activeIdx = -1;

    function close() {
      list.classList.add('hidden');
      list.innerHTML = '';
      activeIdx = -1;
    }

    function selectCity(city) {
      input.value = city.name;
      close();
      document.dispatchEvent(new CustomEvent('city:select', { detail: city }));
    }

    function renderList() {
      if (!matches.length) {
        close();
        return;
      }
      list.innerHTML = matches
        .map(
          (c, i) => `
          <button type="button" class="autocomplete-item ${i === activeIdx ? 'is-active' : ''}" data-index="${i}">
            <span>${c.name}</span>
            <span class="text-xs text-muted">${c.country}</span>
          </button>`
        )
        .join('');
      list.classList.remove('hidden');

      list.querySelectorAll('.autocomplete-item').forEach((btn) => {
        btn.addEventListener('click', () => {
          const idx = Number(btn.dataset.index);
          if (matches[idx]) selectCity(matches[idx]);
        });
      });
    }

    input.addEventListener('input', async () => {
      const q = input.value.trim().toLowerCase();
      const cities = await loadCities();
      if (!q) {
        matches = cities.slice(0, 6);
      } else {
        matches = cities
          .filter((c) => c.name.toLowerCase().includes(q) || c.country.toLowerCase().includes(q))
          .slice(0, 8);
      }
      activeIdx = -1;
      renderList();
    });

    input.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') {
        close();
        return;
      }
      if (e.key === 'ArrowDown' && matches.length) {
        e.preventDefault();
        activeIdx = (activeIdx + 1) % matches.length;
        renderList();
      } else if (e.key === 'ArrowUp' && matches.length) {
        e.preventDefault();
        activeIdx = (activeIdx - 1 + matches.length) % matches.length;
        renderList();
      } else if (e.key === 'Enter') {
        e.preventDefault();
        if (activeIdx >= 0 && matches[activeIdx]) {
          selectCity(matches[activeIdx]);
        } else if (input.value.trim()) {
          selectCity({ name: input.value.trim(), country: '' });
        }
      }
    });

    document.addEventListener('click', (e) => {
      if (!e.target.closest(`#${inputId}`) && !e.target.closest(`#${listId}`)) {
        close();
      }
    });
  }

  window.citySearch = { init: initCitySearch, loadCities };
})();
