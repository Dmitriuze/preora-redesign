document.addEventListener('DOMContentLoaded', function () {
  const btns   = document.querySelectorAll('.contacts__item-top');
  const items  = document.querySelectorAll('.contacts__item');
  const images = document.querySelectorAll('.contacts__listImg-item');

  if (items.length > 0) {
    items[0].classList.add('active');
    const firstImg = document.querySelector(
      '.contacts__listImg-item[data-target="' + items[0].id + '"]'
    );
    if (firstImg) firstImg.classList.add('active');
  }

  btns.forEach(function (btn) {
    btn.addEventListener('click', function () {
      const parentItem = btn.closest('.contacts__item');
      if (!parentItem) return;

      const isActive = parentItem.classList.contains('active');

      items.forEach(function (item) { item.classList.remove('active'); });
      images.forEach(function (img) { img.classList.remove('active'); });

      if (!isActive) {
        parentItem.classList.add('active');
        const targetImg = document.querySelector(
          '.contacts__listImg-item[data-target="' + parentItem.id + '"]'
        );
        if (targetImg) targetImg.classList.add('active');
      }
    });
  });
});
