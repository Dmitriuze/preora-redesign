// Кнопка «показать еще»: запрашивает следующую страницу того же списка (с тем же
// фильтром ?type=) и дописывает её карточки в конец. Номер страницы, их количество
// и имя параметра навигации Битрикса шаблон отдаёт в data-атрибутах кнопки.
document.addEventListener("DOMContentLoaded", function () {
  const btn = document.querySelector(".news__btnMore[data-pages]");
  const list = document.querySelector(".news__list");
  if (!btn || !list) return;

  let page = Number(btn.dataset.page);
  const pages = Number(btn.dataset.pages);

  btn.addEventListener("click", () => {
    if (btn.classList.contains("loading")) return;
    btn.classList.add("loading");

    const url = new URL(window.location.href);
    url.searchParams.set(btn.dataset.param, page + 1);

    fetch(url, { headers: { "X-Requested-With": "XMLHttpRequest" } })
      .then((r) => r.text())
      .then((html) => {
        const doc = new DOMParser().parseFromString(html, "text/html");
        doc
          .querySelectorAll(".news__list .news__item")
          .forEach((item) => list.appendChild(item));
        page += 1;
        if (page >= pages) btn.remove();
      })
      .catch(() => {})
      .finally(() => btn.classList.remove("loading"));
  });
});
