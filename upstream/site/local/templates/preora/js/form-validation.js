window.submitPreoraLead = async function (form, body = new FormData(form)) {
  const response = await fetch(form.action, {
    method: "POST",
    body,
    headers: { "X-Requested-With": "XMLHttpRequest" },
  });
  if (!response.ok) throw new Error("HTTP " + response.status);

  const result = await response.json();
  if (result.success === true && typeof window.ym === "function") {
    try {
      window.ym(114957100, "reachGoal", "lead_sent");
      window.ym(114957100, "reachGoal", form.dataset.leadGoal);
    } catch (error) {
      console.warn("Не удалось отправить цели в Яндекс Метрику.", error);
    }
  }
  return result;
};

document.addEventListener("DOMContentLoaded", function () {
  const telInputs = document.querySelectorAll("#tel-mask");
  telInputs.forEach(function (el) {
    IMask(el, { mask: "+{7} (000) 000-00-00" });
  });

  function validateForm(form) {
    const importantInputs = form.querySelectorAll(".importantInput");
    const checkbox = form.querySelector('.checkbox input[type="checkbox"]');
    const submitButton = form.querySelector(".application__form-toSend");
    const telInput = form.querySelector("#tel-mask");
    const requiredLength = 18;

    let isValid = true;

    importantInputs.forEach((input) => {
      const value = input.value.trim();
      if (!value) {
        isValid = false;
      } else if (input.type === "email") {
        const emailPattern = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
        if (!emailPattern.test(value)) {
          isValid = false;
        }
      }
    });

    if (checkbox && !checkbox.checked) {
      isValid = false;
    }

    if (telInput) {
      const value = telInput.value.trim();
      if (value.length !== requiredLength) {
        isValid = false;
      }
    }

    if (submitButton) {
      if (isValid && form.getAttribute("aria-busy") !== "true") {
        submitButton.classList.remove("notActive");
        submitButton.removeAttribute("disabled");
      } else {
        submitButton.classList.add("notActive");
        submitButton.setAttribute("disabled", "");
      }
    }
  }

  function setupFileInput(fileInput, fileListContainer) {
    const files = new Map();
    if (!fileInput || !fileListContainer) return files;
    fileInput.addEventListener("change", () => {
      Array.from(fileInput.files).forEach((file) => {
        if (files.has(file.name)) return;
        files.set(file.name, file);
        const fileItem = document.createElement("div");
        fileItem.className = "header__application-item-file-item icon-box";
        fileItem.innerHTML = `
          <div class="icon header__application-item-file-trash" style="cursor:pointer;">
            <img class="iconDefault" src="/local/templates/preora/img/icons/trash.svg" alt="" />
            <img class="iconActive" src="/local/templates/preora/img/icons/trash-hover.svg" alt="" />
          </div>
          <p class="header__application-item-file-name"></p>
        `;
        fileItem.querySelector(".header__application-item-file-name").textContent = file.name;
        fileItem.querySelector(".header__application-item-file-trash").addEventListener("click", (event) => {
          event.preventDefault();
          files.delete(file.name);
          fileItem.remove();
        });
        fileListContainer.appendChild(fileItem);
      });
      fileInput.value = "";
    });
    return files;
  }

  function setupPageLead(form, fileInput, files) {
    const submitButton = form.querySelector(".application__form-toSend");
    const message = document.createElement("p");
    message.setAttribute("role", "status");
    form.after(message);

    form.addEventListener("submit", async (event) => {
      event.preventDefault();
      if (submitButton.disabled) return;

      form.setAttribute("aria-busy", "true");
      validateForm(form);
      message.textContent = "";

      try {
        const body = new FormData(form);
        if (fileInput) {
          body.delete(fileInput.name);
          for (const file of files.values()) {
            body.append(fileInput.name, file);
          }
        }

        const result = await window.submitPreoraLead(form, body);
        if (result.success === true) {
          form.remove();
          message.textContent = result.message || "Заявка отправлена!";
          return;
        }
        message.textContent = result.message || "Ошибка при отправке.";
      } catch {
        message.textContent = "Не удалось отправить заявку. Попробуйте позже.";
      }

      form.removeAttribute("aria-busy");
      validateForm(form);
    });
  }

  document.querySelectorAll(".application__form").forEach((form) => {
    form.querySelectorAll('.importantInput, .checkbox input[type="checkbox"]').forEach((el) => {
      el.addEventListener("input", () => validateForm(form));
      el.addEventListener("change", () => validateForm(form));
    });

    const fileInput = form.querySelector('input[type="file"]');
    const files = setupFileInput(
      fileInput,
      form.querySelector(".application__form-item-file-list")
    );
    if (form.dataset.leadGoal) setupPageLead(form, fileInput, files);

    validateForm(form);

    const telInput = form.querySelector("#tel-mask");
    if (telInput) {
      const requiredLength = 18;
      const updateButtonState = () => {
        const parentLabel = telInput.closest(".application__form-item");
        if (parentLabel) {
          if (telInput.value.trim().length === requiredLength) {
            parentLabel.classList.remove("error");
            parentLabel.classList.add("done");
          } else {
            parentLabel.classList.remove("done");
          }
        }
        validateForm(form);
      };

      telInput.addEventListener("blur", () => {
        const value = telInput.value.trim();
        const parentLabel = telInput.closest(".application__form-item");
        if (!parentLabel) return;
        if (value.length === 0) {
          parentLabel.classList.remove("done");
          parentLabel.classList.add("error");
        } else if (value.length < requiredLength) {
          parentLabel.classList.add("error");
          parentLabel.classList.remove("done");
        } else if (value.length === requiredLength) {
          parentLabel.classList.remove("error");
          parentLabel.classList.add("done");
        }
        validateForm(form);
      });

      telInput.addEventListener("input", updateButtonState);
    }
  });
});
