/**
 * Модалка «мощность по запросу» (quote-modal.php), открывается кнопкой в фильтре каталога.
 *
 * Валидация своя: main.js обслуживает форму из шапки по глобальным
 * селекторам (.importantInput, #phone-mask, .checkbox-input), а form-validation.js — формы
 * .application__form. Ни один из этих селекторов на разметку модалки не попадает намеренно,
 * иначе поля отсюда учитывались бы в валидации чужой формы.
 */
document.addEventListener("DOMContentLoaded", function () {
  const modal = document.getElementById("quoteForm");
  if (!modal) return;

  const form = modal.querySelector(".quoteForm__form");
  const result = modal.querySelector(".quoteForm__result");
  const submitBtn = form.querySelector(".quoteForm__submit");
  const powerLabel = modal.querySelector(".quoteForm__power-value");
  const powerInput = form.querySelector('input[name="power"]');
  const requiredInputs = Array.from(form.querySelectorAll(".js-quote-required"));
  const agree = form.querySelector(".js-quote-agree");
  const telInput = form.querySelector("#quoteFormTel");
  const fileInput = form.querySelector('input[type="file"]');
  const fileList = form.querySelector(".quoteForm__file-list");
  const body = document.body;

  const PHONE_LENGTH = 18; // «+7 (999) 999-99-99» целиком
  const MAX_FILE_SIZE = 10 * 1024 * 1024; // столько же принимает form-handler.php
  const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
  const ICONS = "/local/templates/preora/img/icons";

  if (telInput && typeof IMask !== "undefined") {
    IMask(telInput, { mask: "+{7} (000) 000-00-00" });
  }

  // DataTransfer держит сами File-объекты: после удаления файла из списка input.files
  // пересобирается из него, иначе FormData отправит уже удалённые файлы
  let fileStore = new DataTransfer();
  // Форма после успешной отправки скрыта — при следующем открытии её надо вернуть
  let isSent = false;
  let isSubmitting = false;

  function isValid(input) {
    const value = input.value.trim();
    if (input === telInput) return value.length === PHONE_LENGTH;
    if (input.type === "email") return EMAIL_REGEX.test(value);
    return value !== "";
  }

  function refreshSubmitState() {
    const ok = !isSubmitting && !isSent && agree.checked && requiredInputs.every(isValid);
    submitBtn.disabled = !ok;
    submitBtn.classList.toggle("notActive", !ok);
  }

  requiredInputs.forEach((input) => {
    const box = input.closest(".input-box");
    input.addEventListener("input", refreshSubmitState);
    input.addEventListener("focus", () => box.classList.remove("error"));
    input.addEventListener("blur", () => {
      const valid = isValid(input);
      box.classList.toggle("error", !valid);
      box.classList.toggle("done", valid);
      refreshSubmitState();
    });
  });

  agree.addEventListener("change", refreshSubmitState);

  function resetForm() {
    form.reset();
    fileStore = new DataTransfer();
    fileInput.files = fileStore.files;
    fileList.innerHTML = "";
    form.querySelectorAll(".input-box").forEach((box) => {
      box.classList.remove("error", "done");
    });
    result.hidden = true;
    result.textContent = "";
    result.classList.remove("quoteForm__result--error");
    form.hidden = false;
    isSent = false;
    refreshSubmitState();
  }

  function openModal(power) {
    if (isSent) resetForm();
    powerLabel.textContent = power;
    powerInput.value = power;
    modal.classList.add("active");
    modal.setAttribute("aria-hidden", "false");
    body.classList.add("no-scroll");
  }

  function closeModal() {
    modal.classList.remove("active");
    modal.setAttribute("aria-hidden", "true");
    body.classList.remove("no-scroll");
  }

  document.addEventListener("click", (e) => {
    const trigger = e.target.closest(".js-application-quote");
    if (trigger) {
      e.preventDefault();
      openModal(trigger.getAttribute("data-quote-power") || "");
      return;
    }
    if (modal.classList.contains("active") && e.target.closest("[data-quote-close]")) {
      closeModal();
    }
  });

  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape" && modal.classList.contains("active")) closeModal();
  });

  fileInput.addEventListener("change", () => {
    Array.from(fileInput.files).forEach((file) => {
      if (file.size > MAX_FILE_SIZE) {
        const note = document.createElement("p");
        note.className = "quoteForm__file-error";
        note.textContent = `«${file.name}» не добавлен — превышает 10 МБ`;
        fileList.appendChild(note);
        setTimeout(() => note.remove(), 5000);
        return;
      }

      const alreadyAdded = Array.from(fileList.querySelectorAll(".quoteForm__file-item")).some(
        (el) => el.getAttribute("data-name") === file.name,
      );
      if (alreadyAdded) return;

      fileStore.items.add(file);

      const item = document.createElement("div");
      item.className = "quoteForm__file-item icon-box";
      item.setAttribute("data-name", file.name);
      item.innerHTML = `
        <div class="icon quoteForm__file-trash" title="Убрать файл">
          <img class="iconDefault" src="${ICONS}/trash.svg" alt="" />
          <img class="iconActive" src="${ICONS}/trash-hover.svg" alt="" />
        </div>
        <p class="quoteForm__file-name"></p>
      `;
      // textContent, а не innerHTML: имя файла приходит от пользователя
      item.querySelector(".quoteForm__file-name").textContent = file.name;

      item.querySelector(".quoteForm__file-trash").addEventListener("click", () => {
        const rest = new DataTransfer();
        Array.from(fileStore.files).forEach((f) => {
          if (f.name !== file.name) rest.items.add(f);
        });
        fileStore = rest;
        fileInput.files = fileStore.files;
        item.remove();
      });

      fileList.appendChild(item);
    });

    fileInput.files = fileStore.files;
  });

  function showResult(message, isError) {
    result.textContent = message;
    result.classList.toggle("quoteForm__result--error", isError);
    result.hidden = false;
    if (!isError) {
      form.hidden = true;
      isSent = true;
    }
  }

  form.addEventListener("submit", (e) => {
    e.preventDefault();
    if (submitBtn.disabled) return;

    isSubmitting = true;
    refreshSubmitState();

    window.submitPreoraLead(form)
      .then((data) => {
        if (data.success === true) {
          showResult(data.message || "Заявка отправлена!", false);
        } else {
          showResult(data.message || "Ошибка при отправке.", true);
        }
      })
      .catch(() => {
        showResult("Не удалось отправить заявку. Попробуйте позже.", true);
      })
      .finally(() => {
        isSubmitting = false;
        refreshSubmitState();
      });
  });

  refreshSubmitState();
});
