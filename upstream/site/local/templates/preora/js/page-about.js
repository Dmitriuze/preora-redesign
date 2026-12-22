document.addEventListener('DOMContentLoaded', function () {

  // History — three linked Swipers
  const swiperBg = new Swiper('.history__swiperBg', {
    slidesPerView: 1,
    loop: false,
    allowTouchMove: true,
    speed: 600,
    controller: {},
  });

  const swiperMain = new Swiper('.history__swiperMain', {
    slidesPerView: 1,
    loop: false,
    allowTouchMove: true,
    speed: 600,
    navigation: {
      nextEl: '.history-arrow-next',
      prevEl: '.history-arrow-prev',
    },
    controller: {},
  });

  const swiperYears = new Swiper('.history__swiperYears', {
    slidesPerView: 'auto',
    spaceBetween: '16%',
    slideToClickedSlide: true,
    centeredSlides: true,
    speed: 600,
    controller: {},

    breakpoints: {
      0: {
        slidesPerView: 4,
      },
      800: {
        slidesPerView: 5,
      },
    },
  });

  swiperMain.controller.control = [swiperBg, swiperYears];
  swiperYears.controller.control = swiperMain;
  swiperBg.controller.control = swiperMain;

  // Projects carousel
  new Swiper('.projects__swiper', {
    spaceBetween: 20,
    navigation: {
      nextEl: '.projects__swiper-btnNext',
      prevEl: '.projects__swiper-btnPrev',
    },
    pagination: {
      el: '.projects__swiper-pagination',
      clickable: true,
    },
  });

});
