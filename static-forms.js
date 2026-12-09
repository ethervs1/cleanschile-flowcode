/*
 * Versión estática: los formularios (cotización del tema, WPForms y Forminator)
 * ya no se envían a WordPress. Se arma el mensaje y se abre WhatsApp.
 */
(function () {
  'use strict';

  var PHONE = (window.ccData && window.ccData.whatsapp) || '56985201631';

  // Sin WordPress: cortar las llamadas que los plugins hacen a admin-ajax.php
  var isAjax = function (url) { return /admin-ajax\.php/.test(String(url)); };
  var origOpen = XMLHttpRequest.prototype.open;
  var origSend = XMLHttpRequest.prototype.send;
  XMLHttpRequest.prototype.open = function (method, url) {
    this.__ccBlocked = isAjax(url);
    return origOpen.apply(this, arguments);
  };
  XMLHttpRequest.prototype.send = function () {
    if (this.__ccBlocked) return;
    return origSend.apply(this, arguments);
  };
  if (window.fetch) {
    var origFetch = window.fetch;
    window.fetch = function (input) {
      if (isAjax(input && input.url ? input.url : input)) {
        return Promise.resolve(new Response('{"success":false}', { headers: { 'Content-Type': 'application/json' } }));
      }
      return origFetch.apply(this, arguments);
    };
  }
  var SELECTOR = 'form.cc-form, form.wpforms-form, form.forminator-custom-form';
  var SKIP_NAME = /(nonce|_hp$|^cc_|hp$|referer|^page_|^form_|render_id|current_url|^action$|time_token|wpforms\[id\]|post_id|token)/i;

  function clean(text) {
    return (text || '').replace(/\*/g, '').replace(/\s+/g, ' ').trim();
  }

  function labelFor(form, el) {
    var label = el.id && form.querySelector('label[for="' + el.id + '"]');
    if (el.type === 'radio' || el.type === 'checkbox') {
      // Buscar el título del grupo subiendo por los contenedores
      var node = el.parentElement;
      for (var i = 0; i < 4 && node && node !== form; i++, node = node.parentElement) {
        var title = node.querySelector('legend, .forminator-label, .cc-form__label-like, .cc-form__label, .wpforms-field-label');
        if (title && !title.contains(el)) return clean(title.textContent);
      }
    }
    if (label) return clean(label.textContent);
    var wrap = el.closest('label');
    if (wrap) return clean(wrap.textContent);
    return clean(el.getAttribute('placeholder') || el.name);
  }

  function valueOf(form, el) {
    if (el.tagName === 'SELECT') {
      var opt = el.options[el.selectedIndex];
      return opt && opt.value ? clean(opt.textContent) : '';
    }
    if (el.type === 'radio' || el.type === 'checkbox') {
      if (!el.checked) return '';
      var l = el.id && form.querySelector('label[for="' + el.id + '"]');
      return clean((l && l.textContent) || (el.closest('label') || {}).textContent || el.value);
    }
    return clean(el.value);
  }

  function buildMessage(form) {
    var lines = [];
    var seen = {};
    var hasFile = false;
    Array.prototype.forEach.call(form.elements, function (el) {
      if (!el.name || el.disabled || SKIP_NAME.test(el.name)) return;
      if (el.type === 'hidden' || el.type === 'submit' || el.type === 'button') return;
      if (el.type === 'file') { if (el.files && el.files.length) hasFile = true; return; }
      var value = valueOf(form, el);
      if (!value) return;
      var label = labelFor(form, el);
      var key = label + '|' + el.name;
      if (seen[key]) return;
      seen[key] = true;
      lines.push('• ' + (label && label !== value ? label + ': ' : '') + value);
    });
    var text = 'Hola, visité la web de Cleans Chile. Quiero cotizar:\n' + lines.join('\n');
    if (hasFile) text += '\n\nTe envío las fotos de mi auto por este chat.';
    return text;
  }

  function showSuccess(form, url) {
    var box = document.createElement('div');
    box.className = 'cc-form-cotizacion__exito';
    box.setAttribute('role', 'status');
    box.innerHTML = '<p>¡Listo! Abrimos WhatsApp con tu solicitud. Envía el mensaje y te respondemos en menos de 12 horas hábiles.</p>' +
      '<a href="' + url + '" class="cc-btn cc-btn--whatsapp" target="_blank" rel="noopener">Abrir WhatsApp</a>';
    form.parentNode.replaceChild(box, form);
  }

  // Fase de captura: se ejecuta antes que los manejadores de WordPress/plugins
  window.addEventListener('submit', function (e) {
    var form = e.target;
    if (!form.matches || !form.matches(SELECTOR)) return;
    e.preventDefault();
    e.stopImmediatePropagation();
    if (typeof form.reportValidity === 'function' && !form.reportValidity()) return;
    var url = 'https://wa.me/' + PHONE + '?text=' + encodeURIComponent(buildMessage(form));
    window.open(url, '_blank', 'noopener');
    showSuccess(form, url);
  }, true);
})();
