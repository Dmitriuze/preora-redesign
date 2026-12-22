/* Protect existing AJAX forms, including cached pages, without changing their UI. */
(function () {
  'use strict';
  if (window.preoraFormProtection) return;
  window.preoraFormProtection = true;
  var originalFetch = window.fetch.bind(window);
  var pending = null;
  var cached = null;
  function challenge() {
    if (cached && Date.now() - cached.at < 30 * 60 * 1000) return Promise.resolve(cached);
    if (!pending) {
      pending = originalFetch('/ajax/form-handler.php?challenge=1', { credentials: 'same-origin', cache: 'no-store' })
        .then(function (r) { if (!r.ok) throw new Error('Form verification unavailable'); return r.json(); })
        .then(function (d) {
          if (!d.token || !d.sessid) throw new Error('Invalid form verification');
          cached = { token: d.token, sessid: d.sessid, at: Date.now() };
          return cached;
        }).finally(function () { pending = null; });
    }
    return pending;
  }
  window.fetch = function (input, options) {
    var url;
    try { url = new URL(typeof input === 'string' || input instanceof URL ? input : input.url, location.href); }
    catch (e) { return originalFetch(input, options); }
    if (url.origin !== location.origin || url.pathname !== '/ajax/form-handler.php'
        || !options || String(options.method).toUpperCase() !== 'POST' || !(options.body instanceof FormData)) {
      return originalFetch(input, options);
    }
    return challenge().then(function (proof) {
      options.body.set('preora_form_token', proof.token);
      options.body.set('sessid', proof.sessid);
      return originalFetch(input, options);
    });
  };
  // Product-page forms can submit natively; protect them as well as fetch callers.
  var waiting = new WeakSet();
  function field(form, name, value) {
    var input = form.querySelector('input[name="' + name + '"]');
    if (!input) { input = document.createElement('input'); input.type = 'hidden'; input.name = name; form.appendChild(input); }
    input.value = value;
  }
  document.addEventListener('submit', function (event) {
    var form = event.target;
    if (!(form instanceof HTMLFormElement) || new URL(form.action, location.href).origin !== location.origin
        || new URL(form.action, location.href).pathname !== '/ajax/form-handler.php') return;
    if (cached && Date.now() - cached.at < 30 * 60 * 1000) {
      field(form, 'preora_form_token', cached.token); field(form, 'sessid', cached.sessid); return;
    }
    event.preventDefault(); event.stopImmediatePropagation();
    if (waiting.has(form)) return;
    waiting.add(form);
    var submitter = event.submitter;
    challenge().then(function (proof) {
      field(form, 'preora_form_token', proof.token); field(form, 'sessid', proof.sessid);
      if (form.requestSubmit) form.requestSubmit(submitter || undefined); else form.submit();
    }).catch(function () {
      var error = form.querySelector('[data-preora-guard-error]');
      if (!error) { error = document.createElement('p'); error.setAttribute('role', 'alert'); error.setAttribute('data-preora-guard-error', ''); form.appendChild(error); }
      error.textContent = 'Не удалось отправить заявку. Обновите страницу и попробуйте ещё раз.';
    }).finally(function () { waiting.delete(form); });
  }, true);
  function traps() {
    document.querySelectorAll('form[action="/ajax/form-handler.php"]').forEach(function (form) {
      if (form.querySelector('[name="contact_fax"]')) return;
      var box = document.createElement('div');
      box.setAttribute('aria-hidden', 'true');
      box.style.cssText = 'position:absolute;width:1px;height:1px;overflow:hidden;clip-path:inset(50%);pointer-events:none;';
      ['website', 'contact_fax'].forEach(function (name) {
        var field = document.createElement('input');
        field.type = 'text'; field.name = name; field.tabIndex = -1; field.autocomplete = 'off';
        box.appendChild(field);
      });
      form.appendChild(box);
    });
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', traps); else traps();
})();
