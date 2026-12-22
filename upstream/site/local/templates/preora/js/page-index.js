document.addEventListener("DOMContentLoaded", function () {
  const swiperMain = new Swiper(".main__swiper", {
    slidesPerView: 1,
    loop: true,
    spaceBetween: 20,

    pagination: {
      el: ".main__swiper-pagination",
      clickable: true,
    },

    navigation: {
      nextEl: ".main__swiper-btnNext",
      prevEl: ".main__swiper-btnPrev",
    },
  });
});
document.addEventListener("DOMContentLoaded", function () {
  const swiperMain = new Swiper(".products__swiper", {
    slidesPerView: "auto",
    loop: false,
    spaceBetween: "auto",

    navigation: {
      nextEl: ".products__mid-btnNext",
      prevEl: ".products__mid-btnPrev",
    },

    breakpoints: {
      0: { slidesPerView: 1.5, spaceBetween: 16 },
      900: { slidesPerView: 2.5, spaceBetween: 20 },
      1300: { slidesPerView: 3, spaceBetween: 30 },
    },
  });

  var productSlides = document.querySelectorAll(".products__swiper .swiper-slide");
  var productNav = document.querySelector(".products__mid-navigation");
  if (productNav) {
    function updateProductsNav() {
      var isDesktop = window.innerWidth >= 1300;
      productNav.style.visibility = (isDesktop && productSlides.length < 3) ? "hidden" : "";
    }
    updateProductsNav();
    window.addEventListener("resize", updateProductsNav);
  }
});
document.addEventListener("DOMContentLoaded", function () {
  const buttons = document.querySelectorAll(".solutions__item");
  if (buttons.length === 0) return;

  function activateSolution(btn) {
    document
      .querySelectorAll(".solutions__item")
      .forEach((el) => el.classList.remove("active"));
    document
      .querySelectorAll(".solutions__activeItem-item[data-target]")
      .forEach((el) => el.classList.remove("active"));
    document
      .querySelectorAll(".solutions__activeItemMobile-item")
      .forEach((el) => el.classList.remove("active"));

    btn.classList.add("active");

    const desktop = document.querySelector(
      `.solutions__activeItem-item[data-target="${btn.id}"]`,
    );
    if (desktop) desktop.classList.add("active");

    const mobile = document.querySelector(
      `.solutions__activeItemMobile-item[data-target-mobile="${btn.id}"]`,
    );
    if (mobile) mobile.classList.add("active");
  }

  activateSolution(buttons[0]);
  buttons.forEach((btn) =>
    btn.addEventListener("click", () => activateSolution(btn)),
  );
});
document.addEventListener("DOMContentLoaded", function () {
  const swiperMain = new Swiper(".service__swiper", {
    slidesPerView: "auto",
    loop: false,
    spaceBetween: "auto",

    navigation: {
      nextEl: ".service__mid-btnNext",
      prevEl: ".service__mid-btnPrev",
    },

    breakpoints: {
      0: { slidesPerView: 1.5, spaceBetween: 16 },
      900: { slidesPerView: 2.5, spaceBetween: 20 },
      1300: { slidesPerView: 3, spaceBetween: 30 },
    },
  });
});
