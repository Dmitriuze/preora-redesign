document.addEventListener("DOMContentLoaded", function () {
  // Product gallery swiper
  const mainSwiper = document.querySelector(".banner__swiper");
  if (mainSwiper) {
    const slidesCount = mainSwiper.querySelectorAll(".swiper-slide").length;
    new Swiper(mainSwiper, {
      slidesPerView: 1,
      loop: slidesCount > 1,
      spaceBetween: 20,
      pagination: {
        el: ".banner__swiper-pagination",
        clickable: true,
      },
    });
  }

  // Download dropdown toggle
  const btnBlock = document.querySelector(".banner__btns-advanced");
  const btn = document.querySelector(".banner__btnDownload");
  if (btn && btnBlock) {
    btn.addEventListener("click", function () {
      btnBlock.classList.toggle("active");
    });
  }

  // Specification tabs
  const buttons = document.querySelectorAll(".specification__btn");
  const items = document.querySelectorAll(".specification__card");
  const itemsMobile = document.querySelectorAll(".specification__cardMobile");

  if (buttons.length > 0) {
    buttons[0].classList.add("active");
    if (items[0]) items[0].classList.add("active");
    if (itemsMobile[0]) itemsMobile[0].classList.add("active");

    buttons.forEach((btn) => {
      btn.addEventListener("click", () => {
        document
          .querySelectorAll(
            ".specification__btn, .specification__card, .specification__cardMobile"
          )
          .forEach((el) => el.classList.remove("active"));

        btn.classList.add("active");

        const target = document.querySelector(
          `.specification__card[data-target="${btn.id}"]`
        );
        if (target) target.classList.add("active");

        const targetMobile = document.querySelector(
          `.specification__cardMobile[data-target="${btn.id}"]`
        );
        if (targetMobile) targetMobile.classList.add("active");
      });
    });
  }

  // Phone input mask (+7 (999) 999-99-99)
  const telInput = document.getElementById("tel-mask");
  if (telInput) {
    function formatPhone(val) {
      let v = val.replace(/\D/g, "");
      if (v.length > 0 && v[0] === "8") v = "7" + v.slice(1);
      if (v.length > 0 && v[0] !== "7") v = "7" + v;
      v = v.slice(0, 11);
      let out = "";
      if (v.length > 0) out = "+7";
      if (v.length > 1) out += " (" + v.slice(1, 4);
      if (v.length > 4) out += ") " + v.slice(4, 7);
      if (v.length > 7) out += "-" + v.slice(7, 9);
      if (v.length > 9) out += "-" + v.slice(9, 11);
      return out;
    }

    telInput.addEventListener("input", function () {
      const pos = this.selectionStart;
      this.value = formatPhone(this.value);
    });

    telInput.addEventListener("focus", function () {
      if (!this.value) this.value = "+7 ";
    });

    telInput.addEventListener("keydown", function (e) {
      if (e.key === "Backspace" && (this.value === "+7 " || this.value === "+7")) {
        e.preventDefault();
        this.value = "";
      }
    });
  }
});
