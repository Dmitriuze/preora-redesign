document.addEventListener("DOMContentLoaded", function () {
  // ── Состояние фильтров переживает перезагрузку ──
  // Галочки восстанавливать не надо: они уходят в адрес и приходят уже отмеченными
  // с сервера. А ручной диапазон «от … до» и раскрытые категории живут только на
  // клиенте, поэтому их храним сами.
  // sessionStorage, а не localStorage: диапазон, всплывший через неделю в новой
  // сессии, выглядел бы как поломка, а не как сохранённый выбор.
  const FILTER_STATE_KEY = "preora:catalog-filters:" + window.location.pathname;

  function filterItems() {
    return Array.from(document.querySelectorAll(".main__filters-item"));
  }

  function saveFilterState() {
    try {
      sessionStorage.setItem(
        FILTER_STATE_KEY,
        JSON.stringify({
          range: rangeInputs().map((el) => el.value),
          open: filterItems().map((item) => item.classList.contains("active")),
        })
      );
    } catch (e) {
      // Приватный режим или переполненное хранилище — состояние просто не сохранится
    }
  }

  function restoreFilterState() {
    let state;
    try {
      state = JSON.parse(sessionStorage.getItem(FILTER_STATE_KEY));
    } catch (e) {
      return;
    }
    if (!state) return;
    // Набор фильтров зависит от данных раздела: если он изменился, сохранённые
    // позиции больше ничему не соответствуют — безопаснее ничего не трогать.
    const inputs = rangeInputs();
    if (Array.isArray(state.range) && state.range.length === inputs.length) {
      state.range.forEach((value, i) => {
        inputs[i].value = value;
      });
    }
    const items = filterItems();
    if (Array.isArray(state.open) && state.open.length === items.length) {
      state.open.forEach((isOpen, i) => {
        items[i].classList.toggle("active", isOpen);
      });
    }
  }

  // До проверки hasActiveFilter ниже: восстановленный диапазон должен считаться
  // активным фильтром, иначе на мобильных панель схлопнется поверх него.
  restoreFilterState();

  // Filter panel show/hide toggle — only below 800px; from 800px up the panel stays open
  const DESKTOP_BP = 800;
  const isDesktop = () => window.innerWidth >= DESKTOP_BP;
  const filtersTop = document.querySelector(".main__filters-top");
  const filtersList = document.querySelector(".main__filters-list");
  if (filtersTop && filtersList) {
    filtersTop.addEventListener("click", () => {
      if (isDesktop()) return;
      filtersList.classList.toggle("hidden");
      filtersTop.classList.toggle("collapsed");
    });

    // Collapse on mobile by default when no active filters
    const hasActiveFilter =
      Array.from(document.querySelectorAll(".main__filters-list input[type=checkbox]")).some(
        (cb) => cb.checked
      ) ||
      Array.from(document.querySelectorAll(".main__filters-range-input")).some(
        (el) => el.value.trim() !== ""
      );

    function syncFiltersPanel() {
      if (isDesktop()) {
        // CSS keeps the list visible from 800px; drop the classes so a resize back is clean
        filtersList.classList.remove("hidden");
        filtersTop.classList.remove("collapsed");
        filtersTop.style.cursor = "";
        return;
      }
      filtersTop.style.cursor = "pointer";
    }

    syncFiltersPanel();
    if (!isDesktop() && !hasActiveFilter) {
      filtersList.classList.add("hidden");
      filtersTop.classList.add("collapsed");
    }
    window.addEventListener("resize", syncFiltersPanel);
  }

  // Accordion filters
  document.querySelectorAll(".main__filters-heading").forEach((btn) => {
    btn.addEventListener("click", function (e) {
      e.stopPropagation();
      btn.closest(".main__filters-item").classList.toggle("active");
      saveFilterState();
    });
  });

  initCardSwipers();
  initDownloadDropdowns();

  // AJAX filter
  const form = document.querySelector(".main__filters-list");
  // /catalog/ lists categories and swaps the whole list; a section page swaps just its product grid.
  const isSectionsPage = !!document.querySelector(".categories");
  const resultSelector = isSectionsPage ? ".categories" : ".main__catalog";

  function resultEl() {
    return document.querySelector(resultSelector);
  }

  // Диапазон «от … до» сужает список галочек мощности, а не выдачу товаров,
  // поэтому у полей нет name и в запрос они не уходят.
  function rangeInputs() {
    return Array.from(document.querySelectorAll(".main__filters-range-input"));
  }

  function hasRangeValue() {
    return rangeInputs().some((el) => el.value.trim() !== "");
  }

  function rangeBound(el) {
    if (!el) return null;
    const raw = el.value.trim().replace(",", ".");
    const num = parseFloat(raw);
    return raw !== "" && isFinite(num) ? num : null;
  }

  function applyPowerRange() {
    const grid = document.querySelector(".main__filters-choice-grid");
    if (!grid) return;
    const bounds = rangeInputs().map(rangeBound);
    let [from, to] = [bounds[0] ?? null, bounds[1] ?? null];
    // Границы наоборот — очевидная опечатка, меняем местами, иначе список опустеет
    if (from !== null && to !== null && from > to) [from, to] = [to, from];

    grid.querySelectorAll(".main__filters-choice-item").forEach((row) => {
      const value = parseFloat(String(row.dataset.power).replace(",", "."));
      const inRange =
        !isFinite(value) || ((from === null || value >= from) && (to === null || value <= to));
      const checkbox = row.querySelector("input[type=checkbox]");
      // Отмеченный пункт виден всегда: иначе товары фильтровались бы по условию,
      // которого не видно на экране.
      row.hidden = !(inRange || (checkbox && checkbox.checked));
    });
  }

  function syncRangeClearButtons() {
    document.querySelectorAll(".main__filters-range-field").forEach((field) => {
      const input = field.querySelector(".main__filters-range-input");
      const clearBtn = field.querySelector(".main__filters-range-clear");
      if (input && clearBtn) clearBtn.hidden = input.value.trim() === "";
    });
  }

  rangeInputs().forEach((input) => {
    input.addEventListener("input", () => {
      applyPowerRange();
      syncRangeClearButtons();
      updateResetVisibility();
      saveFilterState();
    });
  });

  document.querySelectorAll(".main__filters-range-clear").forEach((clearBtn) => {
    clearBtn.addEventListener("click", (e) => {
      // Крестик лежит внутри <label>: без этого клик уйдёт на поле и вернёт фокус,
      // а на мобильных ещё и откроет клавиатуру.
      e.preventDefault();
      e.stopPropagation();
      const input = clearBtn.closest(".main__filters-range-field").querySelector(".main__filters-range-input");
      if (input) input.value = "";
      applyPowerRange();
      syncRangeClearButtons();
      updateResetVisibility();
      saveFilterState();
    });
  });

  applyPowerRange();
  syncRangeClearButtons();

  function buildUrl() {
    const params = new URLSearchParams();
    for (const [key, value] of new FormData(form).entries()) {
      // Пустые поля иначе оставили бы в адресе висячие "param=" без значения
      if (String(value).trim() !== "") params.append(key, value);
    }
    const base = form.getAttribute("action") || window.location.pathname;
    const qs = params.toString();
    return qs ? base + "?" + qs : base;
  }

  function showOverlay() {
    const el = resultEl();
    if (!el) return;
    el.style.opacity = "0.4";
    el.style.pointerEvents = "none";
  }

  function hideOverlay() {
    const el = resultEl();
    if (!el) return;
    el.style.opacity = "";
    el.style.pointerEvents = "";
  }

  function fetchCatalog(url) {
    const el = resultEl();
    if (!el) return;
    showOverlay();
    fetch(url, { headers: { "X-Requested-With": "XMLHttpRequest" } })
      .then((r) => r.text())
      .then((html) => {
        const doc = new DOMParser().parseFromString(html, "text/html");
        const fresh = doc.querySelector(resultSelector);
        if (fresh) {
          el.innerHTML = fresh.innerHTML;
          initCardSwipers();
          initDownloadDropdowns();
        }
        hideOverlay();
        history.replaceState(null, "", url);
      })
      .catch(() => hideOverlay());
  }

  if (form) {
    form.addEventListener("change", (e) => {
      // Поля диапазона списком товаров не управляют — перезапрашивать нечего
      if (e.target && e.target.classList.contains("main__filters-range-input")) return;
      // Снятая галочка вне диапазона больше не обязана оставаться на виду
      applyPowerRange();
      updateResetVisibility();
      fetchCatalog(buildUrl());
    });

    form.addEventListener("submit", (e) => {
      e.preventDefault();
      updateResetVisibility();
      fetchCatalog(buildUrl());
    });
  }

  const resetBtn = document.querySelector(".main__filters-reset");

  function updateResetVisibility() {
    if (!resetBtn || !form) return;
    const anyChecked = Array.from(form.querySelectorAll("input[type=checkbox]")).some((cb) => cb.checked);
    resetBtn.style.display = anyChecked || hasRangeValue() ? "" : "none";
  }
  updateResetVisibility();

  if (resetBtn && form) {
    resetBtn.addEventListener("click", (e) => {
      e.preventDefault();
      e.stopPropagation();
      form.querySelectorAll("input[type=checkbox]").forEach((cb) => {
        cb.checked = false;
      });
      rangeInputs().forEach((el) => {
        el.value = "";
      });
      applyPowerRange();
      syncRangeClearButtons();
      updateResetVisibility();
      // Сброс чистит и сохранённый диапазон, иначе он вернулся бы при перезагрузке.
      // Раскрытые категории — не фильтр, их «сбросить» не трогает.
      saveFilterState();
      const base = form.getAttribute("action") || window.location.pathname;
      fetchCatalog(base);
    });
  }
});

function initCardSwipers() {
  document.querySelectorAll(".main__catalog-item").forEach((item) => {
    const gallery = item.querySelector(".main__catalog-item-gallery");
    const paginationEl = item.querySelector(".main__catalog-item-pagination");
    if (!gallery || !paginationEl) return;
    if (gallery.swiper) gallery.swiper.destroy(true, true);
    const slides = gallery.querySelectorAll(".swiper-slide").length;
    new Swiper(gallery, {
      slidesPerView: 1,
      loop: slides > 1,
      spaceBetween: 20,
      pagination: { el: paginationEl, clickable: true },
    });
  });
}

function initDownloadDropdowns() {
  document.querySelectorAll(".main__catalog-item-download-icon").forEach((btn, index) => {
    const block = document.querySelectorAll(".main__catalog-item-download-open")[index];
    if (block) btn.addEventListener("click", (e) => {
      e.preventDefault();
      e.stopPropagation();
      block.classList.toggle("active");
    });
  });

  document.querySelectorAll(".main__catalog-item-download-open-icon").forEach((btn, index) => {
    const block = document.querySelectorAll(".main__catalog-item-download-open")[index];
    if (block) btn.addEventListener("click", (e) => {
      e.stopPropagation();
      block.classList.toggle("active");
    });
  });
}
