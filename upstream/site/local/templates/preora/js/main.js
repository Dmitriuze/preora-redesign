document.addEventListener("DOMContentLoaded", function () {
  // // open item from item drop-down list from item
  const buttonsDropdownLeftItem = document.querySelectorAll(
    ".header__dropDownItem-left-item",
  );
  const itemsDropdownLeftItem = document.querySelectorAll(
    ".header__dropDownItem-right-list",
  );
  buttonsDropdownLeftItem.forEach((btn) => {
    btn.addEventListener("mouseenter", () => {
      document
        .querySelectorAll(
          ".header__dropDownItem-left-item, .header__dropDownItem-right-list",
        )
        .forEach((el) => el.classList.remove("active"));

      btn.classList.add("active");

      const target = document.querySelector(
        `.header__dropDownItem-right-list[data-target="${btn.id}"]`,
      );
      if (target) target.classList.add("active");
    });
  });

  // open drop-down application-list
  const btnsOpen = document.querySelectorAll(".header__right-btn");
  const dropdownApplicationList = document.querySelector(
    ".header__application",
  );
  const btnClosed = document.querySelectorAll(".header__application-cross");
  const body = document.body;
  const background = document.querySelector(".transitionContainer");

  //++ open mobile menu
  const mobileMenu = document.querySelector(".header__mobileMenu");
  const btnOpenMobileMenu = document.querySelector(".header__btnOpen");
  const headerLine = document.querySelector(".header__line");

  btnOpenMobileMenu.addEventListener("click", function () {
    if (btnOpenMobileMenu.classList.contains("closed")) {
      headerLine.classList.remove("active");
      dropdownApplicationList.classList.remove("active");
      background.classList.remove("active");
      btnOpenMobileMenu.classList.remove("closed");
      mobileMenu.classList.remove("openApplication");
      mobileMenu.classList.remove("active");
      mobileMenu.classList.remove("activeItem");
      body.classList.remove("no-scroll");
      btnsOpen.forEach((btnOpen) => {
        btnOpen.classList.remove("ban");
      });
      itemsMenu.forEach((itemMenu) => {
        itemMenu.classList.remove("active");
      });
    } else {
      headerLine.classList.add("active");
      mobileMenu.classList.add("active");
      btnOpenMobileMenu.classList.add("closed");
      body.classList.add("no-scroll");
    }
  });

  function openApplication() {
    if (!dropdownApplicationList) return;

    dropdownApplicationList.classList.add("active");
    body.classList.add("no-scroll");
    if (background) background.classList.add("active");
    if (mobileMenu) {
      mobileMenu.classList.remove("active");
      mobileMenu.classList.add("openApplication");
    }
  }

  btnsOpen.forEach((btnOpen) => {
    btnOpen.addEventListener("click", function () {
      openApplication();
      btnOpen.classList.add("ban");
    });
  });

  btnClosed.forEach((btn) => {
    btn.addEventListener("click", function () {
      dropdownApplicationList.classList.remove("active");
      btnsOpen.forEach((btnOpen) => {
        btnOpen.classList.remove("ban");
      });
      body.classList.remove("no-scroll");
      background.classList.remove("active");
    });
  });

  background.addEventListener("click", function () {
    dropdownApplicationList.classList.remove("active");
    btnsOpen.forEach((btnOpen) => {
      btnOpen.classList.remove("ban");
    });
    body.classList.remove("no-scroll");
    background.classList.remove("active");
  });

  // // when pressing the Esc key on the keyboard
  // document.addEventListener("keydown", function (event) {
  //   if (event.key === "Escape" || event.key === "Esc") {
  //     dropdownApplicationList.classList.remove("active");
  //     btnOpen.classList.remove("ban");
  //     body.classList.remove("no-scroll");
  //     background.classList.remove("active");
  //   }
  // });

  // lists on mobile menu
  //--// const mobileMenu = document.querySelector(".header__mobileMenu");
  const itemsMenu = document.querySelectorAll(".header__mobileMenu-menu-item");
  const arrowsMenuItem = document.querySelectorAll(
    ".header__mobileMenu-menu-item-arrow",
  );

  const itemsListMenu = document.querySelectorAll(
    ".header__mobileMenu-menu-item-item",
  );
  const arrowsMenuItemItemList = document.querySelectorAll(
    ".header__mobileMenu-menu-item-list-item > .header__mobileMenu-menu-item-list-item-arrow",
  );

  function updateMobileMenuActiveClass() {
    const hasActive = Array.from(arrowsMenuItem).some((arrow) =>
      arrow
        .closest(".header__mobileMenu-menu-item")
        .classList.contains("active"),
    );
    if (hasActive) {
      mobileMenu.classList.add("activeItem");
    } else {
      mobileMenu.classList.remove("activeItem");
    }
  }

  arrowsMenuItem.forEach((arrow, index) => {
    arrow.addEventListener("click", (e) => {
      e.preventDefault();
      e.stopPropagation();
      const parentItem = itemsMenu[index];
      parentItem.classList.toggle("active");
      updateMobileMenuActiveClass();
    });
  });

  // Intercept the parent link click for items that have children — toggle instead of navigate
  document.querySelectorAll(".header__mobileMenu-menu-name").forEach((link) => {
    if (!link.querySelector(".header__mobileMenu-menu-item-arrow")) return;
    link.addEventListener("click", (e) => {
      e.preventDefault();
      link.closest(".header__mobileMenu-menu-item").classList.toggle("active");
      updateMobileMenuActiveClass();
    });
  });

  arrowsMenuItemItemList.forEach((arrow, index) => {
    arrow.addEventListener("click", (e) => {
      e.stopPropagation();
      const parentItem = itemsListMenu[index];
      parentItem.classList.toggle("active");
      updateMobileMenuActiveClass();
    });
  });

  // drop-down inside application-list
  const btns = document.querySelectorAll(
    ".header__application-item-extendable",
  );

  btns.forEach(function (btn) {
    btn.addEventListener("click", function (e) {
      e.stopPropagation();
      const container = btn.closest(".header__application-item-list");

      container.classList.toggle("active");

      if (container.classList.contains("active")) {
        const items = container.querySelectorAll(
          ".header__application-item-list-item",
        );
        items.forEach(function (item) {
          item.addEventListener("click", function () {
            const input = container.querySelector(
              ".header__application-item-input",
            );
            input.value = item.textContent.trim();

            container.classList.remove("active");
          });
        });
      }
    });
  });

  document.addEventListener("click", function () {
    document
      .querySelectorAll(".header__application-item-list")
      .forEach(function (container) {
        container.classList.remove("active");
      });
  });

  // for telephone
  IMask(document.getElementById("phone-mask"), {
    mask: "+{7} (000) 000-00-00",
  });

  // validation
  const applicationForm = document.querySelector(".header__application-form");
  const importantInputs = Array.from(applicationForm.querySelectorAll(".importantInput"));
  const checkbox = applicationForm.querySelector(".checkbox-input");
  const submitBtn = applicationForm.querySelector(".header__application-toSend");

  const phoneRegex = /^\+7 \(\d{3}\) \d{3}-\d{2}-\d{2}$/;
  const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

  const subjectInput = document.querySelector(".header__application-item-list input");
  let selectedOption = subjectInput ? subjectInput.value.trim() : "";

  const listItems = document.querySelectorAll(
    ".header__application-item-list-list p",
  );

  listItems.forEach((item) => {
    item.addEventListener("click", () => {
      const input = document.querySelector(
        ".header__application-item-list input",
      );
      input.value = item.textContent.trim();
      selectedOption = item.textContent.trim();

      const inputBox = input.closest(".input-box");
      inputBox.classList.remove("error");

      checkFormValidity();
    });
  });

  function validateInput(input) {
    const value = input.value.trim();
    if (input.id === "phone-mask") {
      return phoneRegex.test(value);
    } else if (input.type === "email") {
      return emailRegex.test(value);
    } else {
      return value !== "";
    }
  }

  document.querySelectorAll(".importantInput").forEach((input) => {
    input.addEventListener("blur", () => {
      const inputBox = input.closest(".input-box");
      if (!validateInput(input)) {
        inputBox.classList.add("error");
        inputBox.classList.remove("done");
      } else {
        inputBox.classList.remove("error");
        inputBox.classList.add("done");
      }
      checkFormValidity();
    });

    input.addEventListener("focus", () => {
      const inputBox = input.closest(".input-box");
      inputBox.classList.remove("error");
    });
  });

  function checkFormValidity() {
    const canSubmit = checkbox.checked && Boolean(selectedOption) && importantInputs.every(validateInput);
    submitBtn.classList.toggle("notActive", !canSubmit);
    submitBtn.disabled = !canSubmit;
  }

  importantInputs.forEach((input) => {
    input.addEventListener("input", checkFormValidity);
  });
  checkbox.addEventListener("change", checkFormValidity);

  const commentTextarea = document.querySelector(
    ".header__application-item-textarea",
  );

  commentTextarea.addEventListener("blur", () => {
    const inputBox = commentTextarea.closest(".input-box");
    if (commentTextarea.value.trim().length >= 1) {
      inputBox.classList.add("done");
    } else {
      inputBox.classList.remove("done");
    }
  });

  // // for file
  const fileInput = document.querySelector(
    '.header__application-item-file input[type="file"]',
  );
  const fileListContainer = document.querySelector(
    ".header__application-item-file-list",
  );
  // DataTransfer keeps the actual File objects so FormData picks them up on submit
  const fileStore = new DataTransfer();

  fileInput.addEventListener("change", () => {
    const MAX_FILE_SIZE = 10 * 1024 * 1024; // 10 MB
    Array.from(fileInput.files).forEach((file) => {
      if (file.size > MAX_FILE_SIZE) {
        const errEl = document.createElement("p");
        errEl.style.cssText = "color:#c00;font-size:12px;margin:4px 0;";
        errEl.textContent = `«${file.name}» не добавлен — превышает 10 МБ`;
        fileListContainer.appendChild(errEl);
        setTimeout(() => errEl.remove(), 5000);
        return;
      }
      const alreadyAdded = Array.from(
        fileListContainer.querySelectorAll(".header__application-item-file-item"),
      ).some((el) => el.getAttribute("data-name") === file.name);
      if (alreadyAdded) return;

      fileStore.items.add(file);

      const fileItem = document.createElement("div");
      fileItem.className = "header__application-item-file-item icon-box";
      fileItem.setAttribute("data-name", file.name);

      fileItem.innerHTML = `
        <div class="icon header__application-item-file-trash" style="cursor:pointer;">
          <img class="iconDefault" src="./images/icons/trash.svg" alt="" />
          <img class="iconActive" src="./images/icons/trash-hover.svg" alt="" />
        </div>
        <p class="header__application-item-file-name">${file.name}</p>
      `;

      fileItem.querySelector(".header__application-item-file-trash").addEventListener("click", () => {
        const removeName = fileItem.getAttribute("data-name");
        const updated = new DataTransfer();
        Array.from(fileStore.files).forEach((f) => {
          if (f.name !== removeName) updated.items.add(f);
        });
        fileStore.items.clear();
        Array.from(updated.files).forEach((f) => fileStore.items.add(f));
        fileInput.files = fileStore.files;
        fileItem.remove();
      });

      fileListContainer.appendChild(fileItem);
    });

    // Sync input.files with fileStore so FormData captures all selected files
    fileInput.files = fileStore.files;
  });

  // open drop-down list from item
  const buttons = document.querySelectorAll(".header__item");
  const header = document.querySelector(".header__main");

  buttons.forEach((button) => {
    const targetId = button.id;
    if (!targetId) return;
    const item = document.querySelector(
      `.header__dropDownItem[data-target="${targetId}"]`,
    );
    if (!item) return;

    const activate = () => {
      buttons.forEach((btn) => btn.classList.remove("active"));
      document
        .querySelectorAll(".header__dropDownItem")
        .forEach((it) => it.classList.remove("active"));
      button.classList.add("active");
      item.classList.add("active");

      // Auto-activate first left item if none is active yet
      const anyActive = item.querySelector(".header__dropDownItem-left-item.active");
      if (!anyActive) {
        const firstLeft = item.querySelector(".header__dropDownItem-left-item");
        if (firstLeft) {
          firstLeft.classList.add("active");
          const firstTarget = item.querySelector(
            `.header__dropDownItem-right-list[data-target="${firstLeft.id}"]`
          );
          if (firstTarget) firstTarget.classList.add("active");
        }
      }
    };

    const deactivate = () => {
      button.classList.remove("active");
      item.classList.remove("active");
    };

    button.addEventListener("mouseenter", activate);
    item.addEventListener("mouseenter", activate);
    item.addEventListener("mouseleave", deactivate);
  });

  document.addEventListener("mousemove", (e) => {
    if (!header.contains(e.target)) {
      buttons.forEach((btn) => btn.classList.remove("active"));
      document
        .querySelectorAll(".header__dropDownItem")
        .forEach((it) => it.classList.remove("active"));
    }
  });

  // AJAX form submission — handled inline in header-application-form.php

  // "Получить предложение" buttons open the application form.
  // The "4800 кВА" filter item is NOT handled here: it opens its own modal (quote-modal.js).
  document.addEventListener("click", (e) => {
    if (e.target.closest(".banner__btnLink")) {
      openApplication();
    }
  });
});
