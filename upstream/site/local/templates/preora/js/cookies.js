document.addEventListener("DOMContentLoaded", function () {
  const banner = document.querySelector(".cookies");
  if (!banner) return;

  const btn = banner.querySelector(".cookies__btn");
  if (!btn) return;

  btn.addEventListener("click", function () {
    fetch("/ajax/cookie-accept.php", {
      method: "POST",
      headers: { "X-Requested-With": "XMLHttpRequest" },
    })
      .then(function (r) { return r.json(); })
      .then(function (data) {
        if (data.success) {
          banner.classList.add("cookies--hidden");
        }
      })
      .catch(function () {
        banner.classList.add("cookies--hidden");
      });
  });
});
