/* Original Niwa date, time, details and success views from niwa-shopify/widget/src/js/modules/scheduler.js.
   Same UI as assets/js/modules/scheduler.js in the WordPress plugin. The SDK owns the instance,
   scopes the selectors, and supplies availability, review and booking in native-scheduler.js. */
import {inlineValidation} from './form-validation.js'
import {labels} from './labels.js'
import {languageTag} from './language-tag.js'

export function schedulerView(cfg) {
  const _config = () => cfg;
  const _text = (key, fallback) => cfg.i18n[key] || fallback;

  function _id(value) { return String(value == null ? '' : value); }

  function _allowed(rows, ids) {
    rows = Array.isArray(rows) ? rows : [];
    ids = Array.isArray(ids) ? ids.map(_id) : [];
    if (!ids.length) return rows.filter(function (row) { return row && row.active !== false; });
    return rows.filter(function (row) { return row && ids.indexOf(_id(row.id)) >= 0 && row.active !== false; });
  }

  function _el(tag, cls, text) {
    var node = document.createElement(tag);
    if (cls) node.className = cls;
    if (text !== undefined && text !== null) node.textContent = String(text);
    return node;
  }

  function _iconButton(cls, path) {
    var button = _el('button', cls);
    button.type = 'button';
    button.innerHTML = '<svg class="niwa-scheduler__icon" viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="' + path + '"/></svg>';
    return button;
  }

  function _dateKey(date) {
    var y = date.getFullYear();
    var m = String(date.getMonth() + 1).padStart(2, '0');
    var d = String(date.getDate()).padStart(2, '0');
    return y + '-' + m + '-' + d;
  }

  function _parseDate(value) {
    var match = String(value || '').match(/^(\d{4})-(\d{2})-(\d{2})/);
    return match ? new Date(Number(match[1]), Number(match[2]) - 1, Number(match[3])) : null;
  }

  function _locale() {
    return languageTag(_config().locale, document.documentElement.lang, navigator.language);
  }

  function _formatFullDate(dateKey) {
    var date = _parseDate(dateKey);
    if (!date) return String(dateKey || '');
    return new Intl.DateTimeFormat(_locale(), { weekday: 'long', month: 'long', day: 'numeric' }).format(date);
  }

  function SchedulerInstance(options) {
    this.options = options || {};
    this.cfg = _config();
    var restrictions = (this.options.question && this.options.question.appointment) || {};
    this.services = _allowed(this.cfg.services, this.options.serviceIds || restrictions.service_ids);
    this.team = _allowed(this.cfg.teamMembers, this.options.teamMemberIds || restrictions.team_member_ids);
    this.serviceId = _id(this.options.serviceId || (this.services[0] && this.services[0].id));
    if (!this.services.some(function (service) { return _id(service.id) === this.serviceId; }, this)) {
      this.serviceId = _id(this.services[0] && this.services[0].id);
    }
    this.teamId = _id(this.options.teamMemberId || '');
    this.month = new Date();
    this.month.setDate(1);
    this.month.setHours(0, 0, 0, 0);
    this.days = {};
    this.explicitAvailability = false;
    this.selectedDate = '';
    this.selectedSlot = null;
    this.step = 'date';
    this.root = null;
    this.live = null;
    this.spinner = null;
    this.content = null;
    this.calendarGrid = null;
    this.ownedHost = false;
    this.shell = null;
    this.docked = false;
    this.overlayHost = null;
    this.overlayClickHandler = null;
    this.overlayKeyHandler = null;
    this.previousFocus = null;
    this.morphBeforeCloseHandler = null;
    this.morphOpenedHandler = null;
    this.restoreOnOpen = false;
    this.resolve = null;
    this.reject = null;
    this.finished = false;
    this.stepAnimation = null;
  }

  SchedulerInstance.prototype.start = function () {
    var self = this;
    return new Promise(function (resolve, reject) {
      self.resolve = resolve;
      self.reject = reject;
      if (self.cfg.enabled === false || !self.services.length) {
        reject(new Error(_text('schedulerUnavailable', 'Online booking is not available right now.')));
        return;
      }
      self._mount();
      self._loadMonth();
    });
  };

  /* Without an explicit host the scheduler docks into the morph shell just
     above the composer pill — the exact placement the product focus uses
     (`_placeFocus` in product-experience.js) — so it REPLACES the input
     instead of scrolling away inside the chat stream. */
  SchedulerInstance.prototype._mount = function () {
    var self = this;
    var host = this.options.host;
    if (this.options.overlay) {
      host = _el('div', 'niwa-widget niwa-booking-overlay');
      // The overlay lives outside the chat. Inline bookings continue to inherit the chat theme.
      host.setAttribute('data-niwa-theme', this.options.theme || cfg.overlayTheme || 'light');
      host.setAttribute('data-clarity-mask', 'true');
      host.lang = cfg.locale;
      host.setAttribute('role', 'presentation');
      document.body.appendChild(host);
      document.body.classList.add('niwa-booking-overlay-open');
      this.overlayHost = host;
      this.ownedHost = true;
      this.previousFocus = document.activeElement;
    } else if (!host) {
      var shell = cfg.scope.querySelector('.niwa-morph, .niwa-center');
      if (shell) {
        var pill = shell.querySelector('.niwa-morph__pill, .niwa-center__pill');
        var dock = _el('div', 'niwa-scheduler-dock');
        if (pill) shell.insertBefore(dock, pill);
        else shell.appendChild(dock);
        shell.classList.add('is-scheduler-open');
        this.shell = shell;
        this.docked = true;
        host = dock;
      } else {
        var body = cfg.scope.querySelector('.niwa-shortcode__body, .niwa-morph__body, .niwa-center__body');
        if (!body) throw new Error('scheduler_host_missing');
        var wrapper = _el('div', 'niwa-scheduler-message');
        body.appendChild(wrapper);
        host = wrapper;
      }
      this.ownedHost = true;
    }

    var root = _el('section', 'niwa-scheduler');
    root.classList.add('niwa-scheduler--initializing');
    root.setAttribute('aria-label', _text('schedulerTitle', 'Book an appointment'));
    if (!this.options.host || this.options.overlay) {
      root.setAttribute('role', 'dialog');
      if (this.options.overlay) {
        root.classList.add('niwa-scheduler--overlay');
        root.setAttribute('aria-modal', 'true');
        root.setAttribute('tabindex', '-1');
      }
      var head = _el('div', 'niwa-scheduler__header');
      head.appendChild(_el('strong', 'niwa-scheduler__title', this.options.title || _text('schedulerTitle', 'Book an appointment')));
      if (this.options.dismissible !== false) {
        var close = _iconButton('niwa-scheduler__close', 'M6 6L18 18M18 6L6 18');
        close.setAttribute('aria-label', _text('close', 'Close'));
        close.addEventListener('click', this.destroy.bind(this));
        head.appendChild(close);
      }
      root.appendChild(head);
    }
    this.live = _el('div', 'niwa-scheduler__live');
    this.live.setAttribute('role', 'status');
    this.live.setAttribute('aria-live', 'polite');
    this.live.setAttribute('aria-atomic', 'true');
    root.appendChild(this.live);
    this.spinner = _el('span', 'niwa-scheduler__spinner');
    this.spinner.setAttribute('aria-hidden', 'true');
    root.appendChild(this.spinner);
    this.content = _el('div', 'niwa-scheduler__content');
    root.appendChild(this.content);
    host.appendChild(root);
    this.root = root;

    if (this.overlayHost) {
      this.overlayClickHandler = function (event) {
        if (event.target === self.overlayHost) self.destroy();
      };
      this.overlayKeyHandler = function (event) {
        if (event.key === 'Escape') {
          event.preventDefault();
          self.destroy();
          return;
        }
        if (event.key !== 'Tab' || !self.root) return;
        var focusable = self.root.querySelectorAll('button:not(:disabled), input:not(:disabled), select:not(:disabled), [href], [tabindex]:not([tabindex="-1"])');
        if (!focusable.length) return;
        var first = focusable[0];
        var last = focusable[focusable.length - 1];
        if (event.shiftKey && document.activeElement === first) {
          event.preventDefault();
          last.focus();
        } else if (!event.shiftKey && document.activeElement === last) {
          event.preventDefault();
          first.focus();
        }
      };
      this.overlayHost.addEventListener('click', this.overlayClickHandler);
      document.addEventListener('keydown', this.overlayKeyHandler);
      setTimeout(function () {
        var close = self.root && self.root.querySelector('.niwa-scheduler__close');
        if (close) close.focus();
        else if (self.root) self.root.focus();
      }, 0);
    }

    if (this.docked) {
      root.classList.add('niwa-scheduler--dock');
      root.getBoundingClientRect();
      root.classList.add('is-visible');
      var chatBody = cfg.scope.querySelector('.niwa-morph__body, .niwa-center__body');
      if (chatBody) chatBody.scrollTop = chatBody.scrollHeight;
      this.morphBeforeCloseHandler = function () { self._pauseForMorph(); };
      this.morphOpenedHandler = function () { self._resumeAfterMorph(); };
      window.addEventListener('niwa:morph:before-close', this.morphBeforeCloseHandler);
      window.addEventListener('niwa:morph:opened', this.morphOpenedHandler);
    }
  };

  SchedulerInstance.prototype._pauseForMorph = function () {
    if (!this.docked || !this.root) return;
    if (this.finished || this.step === 'contact') {
      this.destroy();
      return;
    }
    this.restoreOnOpen = true;
    this.root.hidden = true;
    this.root.classList.remove('is-visible', 'is-closing');
    if (this.shell) this.shell.classList.remove('is-scheduler-open');
  };

  SchedulerInstance.prototype._resumeAfterMorph = function () {
    if (!this.restoreOnOpen || !this.root || this.finished) return;
    this.restoreOnOpen = false;
    if (this.shell) this.shell.classList.add('is-scheduler-open');
    this.root.hidden = false;
    this.root.getBoundingClientRect();
    this.root.classList.add('is-visible');
  };

  SchedulerInstance.prototype._service = function () {
    var id = this.serviceId;
    return this.services.find(function (service) { return _id(service.id) === id; }) || this.services[0];
  };

  SchedulerInstance.prototype._eligibleTeam = function () {
    var service = this._service() || {};
    var memberIds = service.team_member_ids || service.teamMemberIds;
    var ids = Array.isArray(memberIds) ? memberIds.map(_id) : [];
    if (!ids.length) return this.team;
    return this.team.filter(function (member) { return ids.indexOf(_id(member.id)) >= 0; });
  };

  SchedulerInstance.prototype._setBusy = function (busy, message) {
    if (!this.root) return;
    this.root.classList.toggle('niwa-scheduler--busy', !!busy);
    this.root.setAttribute('aria-busy', busy ? 'true' : 'false');
    this.content.inert = !!busy;
    this.live.classList.toggle('is-error', !busy && !!message);
    this.live.textContent = message || '';
  };

  /* -- Calm segment morph ------------------------------------------------- */

  SchedulerInstance.prototype._clearStepAnimation = function () {
    if (this.stepAnimation) this.stepAnimation.cancel();
    this.stepAnimation = null;
    if (this.content) this.content.style.removeProperty('height');
  };

  SchedulerInstance.prototype._swapStep = function (step, element) {
    var content = this.content;
    if (!content) return;
    var self = this;
    var previousStep = this.step;
    var previous = content.firstElementChild;
    var initial = !previous;
    /* Read the currently painted height before cancelling an in-flight morph,
       so a fast Back/forward click continues from the visible frame. */
    var startSize = content.getBoundingClientRect().height;
    this._clearStepAnimation();
    content.style.height = startSize + 'px';
    if (previous) content.innerHTML = '';
    content.appendChild(element);
    /* Measure the new card at its natural height. `scrollHeight` while the
       old fixed height is still applied cannot report a smaller target. */
    content.style.removeProperty('height');
    var targetSize = content.getBoundingClientRect().height;
    this.step = step;

    /* Service, team and month changes refresh the date screen in place.
       Replaying an entrance animation here made a normal select change feel
       like a new card, so only real step changes morph. */
    if (!initial && previousStep === step) {
      content.style.removeProperty('height');
      return;
    }

    content.style.height = targetSize + 'px';
    var reducedMotion = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (typeof content.animate !== 'function' || reducedMotion) {
      content.style.removeProperty('height');
      return;
    }
    var animation = content.animate(
      [
        { height: startSize + 'px', opacity: initial ? 0 : 0.72 },
        { height: targetSize + 'px', opacity: 1 }
      ],
      { duration: 320, easing: 'cubic-bezier(0.2, 0, 0, 1)' }
    );
    this.stepAnimation = animation;
    animation.onfinish = function () {
      if (self.stepAnimation !== animation) return;
      self.stepAnimation = null;
      content.style.removeProperty('height');
    };
  };

  /* Header shared by all segments: round ‹ back button on the left (mirrors
     `.niwa-product-panel__back`), centered eyebrow + title, and a spacer on
     the right so the heading stays optically centered. */
  SchedulerInstance.prototype._stepHeader = function (eyebrow, title, onBack) {
    var header = _el('div', 'niwa-scheduler__step-header');
    if (onBack) {
      var back = _iconButton('niwa-scheduler__back', 'M15 6L9 12L15 18');
      back.setAttribute('aria-label', _text('back', 'Back'));
      back.addEventListener('click', onBack);
      header.appendChild(back);
    } else {
      header.appendChild(_el('span', 'niwa-scheduler__step-spacer'));
    }
    var heading = _el('div', 'niwa-scheduler__step-heading');
    if (eyebrow && !this.options.overlay) heading.appendChild(_el('span', 'niwa-scheduler__eyebrow', eyebrow));
    if (title) heading.appendChild(_el('strong', 'niwa-scheduler__step-title', title));
    header.appendChild(heading);
    header.appendChild(_el('span', 'niwa-scheduler__step-spacer'));
    return header;
  };

  /* -- Segment 1: date ---------------------------------------------------- */

  SchedulerInstance.prototype._showDateStep = function () {
    this._swapStep('date', this._buildDateStep());
  };

  SchedulerInstance.prototype._buildDateStep = function () {
    var self = this;
    var step = _el('section', 'niwa-scheduler__step niwa-scheduler__step--date');
    if (this.options.overlay) step.setAttribute('aria-label', _text('pickDate', 'Pick a date'));
    else step.appendChild(this._stepHeader(_text('pickDate', 'Pick a date'), '', null));

    var controls = _el('div', 'niwa-scheduler__controls');
    if (this.services.length) {
      var serviceLabel = _el('label', 'niwa-scheduler__field niwa-scheduler__field--select');
      serviceLabel.appendChild(_el('span', '', _text('service', 'Service')));
      var serviceSelect = _el('select', 'niwa-scheduler__select');
      this.services.forEach(function (service) {
        var option = _el('option', '', service.name || service.label || service.id);
        option.value = _id(service.id);
        option.selected = option.value === self.serviceId;
        serviceSelect.appendChild(option);
      });
      serviceSelect.addEventListener('change', function () {
        self.serviceId = this.value;
        self.teamId = '';
        self.selectedDate = '';
        self.selectedSlot = null;
        self._loadMonth();
      });
      serviceLabel.appendChild(serviceSelect);
      controls.appendChild(serviceLabel);
    }

    var eligibleTeam = this._eligibleTeam();
    if (eligibleTeam.length) {
      var teamLabel = _el('label', 'niwa-scheduler__field niwa-scheduler__field--select');
      teamLabel.appendChild(_el('span', '', _text('teamMember', 'Team member')));
      var teamSelect = _el('select', 'niwa-scheduler__select');
      var any = _el('option', '', _text('anyAvailable', 'Any available'));
      any.value = '';
      teamSelect.appendChild(any);
      eligibleTeam.forEach(function (member) {
        var option = _el('option', '', member.name || member.id);
        option.value = _id(member.id);
        option.selected = option.value === self.teamId;
        teamSelect.appendChild(option);
      });
      teamSelect.addEventListener('change', function () {
        self.teamId = this.value;
        self.selectedDate = '';
        self.selectedSlot = null;
        self._loadMonth();
      });
      teamLabel.appendChild(teamSelect);
      controls.appendChild(teamLabel);
    }
    if (controls.childElementCount) {
      controls.classList.toggle('niwa-scheduler__controls--single', controls.childElementCount === 1);
      step.appendChild(controls);
    }

    var nav = _el('div', 'niwa-scheduler__month-nav');
    var prev = _iconButton('niwa-scheduler__nav', 'M15 6L9 12L15 18');
    prev.setAttribute('aria-label', _text('previousMonth', 'Previous month'));
    var todayMonth = new Date(); todayMonth.setDate(1); todayMonth.setHours(0, 0, 0, 0);
    prev.disabled = this.month <= todayMonth;
    prev.addEventListener('click', function () { self.month.setMonth(self.month.getMonth() - 1); self._loadMonth(); });
    nav.appendChild(prev);
    nav.appendChild(_el('strong', 'niwa-scheduler__month', new Intl.DateTimeFormat(_locale(), { month: 'long', year: 'numeric' }).format(this.month)));
    var next = _iconButton('niwa-scheduler__nav', 'M9 6L15 12L9 18');
    next.setAttribute('aria-label', _text('nextMonth', 'Next month'));
    next.addEventListener('click', function () { self.month.setMonth(self.month.getMonth() + 1); self._loadMonth(); });
    nav.appendChild(next);
    step.appendChild(nav);

    var grid = _el('div', 'niwa-scheduler__calendar');
    grid.setAttribute('role', 'grid');
    var monday = new Date(2024, 0, 1);
    for (var wd = 0; wd < 7; wd++) {
      var weekday = _el('span', 'niwa-scheduler__weekday', new Intl.DateTimeFormat(_locale(), { weekday: 'short' }).format(new Date(monday.getFullYear(), monday.getMonth(), monday.getDate() + wd)));
      weekday.setAttribute('role', 'columnheader');
      grid.appendChild(weekday);
    }
    var firstOffset = (this.month.getDay() + 6) % 7;
    for (var blank = 0; blank < firstOffset; blank++) grid.appendChild(_el('span', 'niwa-scheduler__day niwa-scheduler__day--blank'));
    var count = new Date(this.month.getFullYear(), this.month.getMonth() + 1, 0).getDate();
    var startToday = new Date(); startToday.setHours(0, 0, 0, 0);
    for (var day = 1; day <= count; day++) {
      (function () {
        var date = new Date(self.month.getFullYear(), self.month.getMonth(), day);
        var key = _dateKey(date);
        var info = self.days[key];
        var isPast = date < startToday;
        var available = !isPast && !!(info && info.available);
        var btn = _el('button', 'niwa-scheduler__day', String(day));
        btn.type = 'button';
        btn.setAttribute('role', 'gridcell');
        btn.setAttribute('data-date', key);
        btn.setAttribute('aria-label', _formatFullDate(key));
        btn.disabled = !available;
        btn.classList.toggle('niwa-scheduler__day--available', available);
        btn.classList.toggle('niwa-scheduler__day--muted', !available);
        btn.classList.toggle('niwa-scheduler__day--selected', self.selectedDate === key);
        btn.setAttribute('aria-pressed', self.selectedDate === key ? 'true' : 'false');
        if (available) btn.addEventListener('click', function () { self._selectDate(key); });
        grid.appendChild(btn);
      })();
    }
    step.appendChild(grid);
    this.calendarGrid = grid;
    if (!Object.keys(this.days).some(function (key) { return self.days[key] && self.days[key].available; })) {
      step.appendChild(_el('p', 'niwa-scheduler__empty', _text('noDates', 'No available dates in this month.')));
    }
    return step;
  };

  SchedulerInstance.prototype._markSelectedDay = function (key) {
    if (!this.calendarGrid) return;
    this.calendarGrid.querySelectorAll('.niwa-scheduler__day[data-date]').forEach(function (btn) {
      var selected = btn.getAttribute('data-date') === key;
      btn.classList.toggle('niwa-scheduler__day--selected', selected);
      btn.setAttribute('aria-pressed', selected ? 'true' : 'false');
    });
  };

  /* -- Segment 2: time ---------------------------------------------------- */

  SchedulerInstance.prototype._showTimeStep = function (slots) {
    var self = this;
    var step = _el('section', 'niwa-scheduler__step niwa-scheduler__step--time');
    if (this.options.overlay) step.setAttribute('aria-label', _text('pickTime', 'Pick a time'));
    step.appendChild(this._stepHeader(
      _text('pickTime', 'Pick a time'),
      _formatFullDate(this.selectedDate),
      function () { self._showDateStep(); }
    ));
    var list = _el('div', 'niwa-scheduler__slots');
    if (!slots.length) {
      list.appendChild(_el('p', 'niwa-scheduler__empty', _text('noTimes', 'No available times for this date.')));
    }
    slots.forEach(function (slot) {
      var btn = _el('button', 'niwa-scheduler__slot', slot.label);
      btn.type = 'button';
      btn.setAttribute('aria-pressed', 'false');
      btn.addEventListener('click', function () {
        btn.setAttribute('aria-pressed', 'true');
        self._review(slot);
      });
      list.appendChild(btn);
    });
    step.appendChild(list);
    this._swapStep('time', step);
  };

  /* -- Segment 3: contact details ----------------------------------------- */

  SchedulerInstance.prototype._showContactStep = function () {
    var self = this;
    var service = this._service() || {};
    var step = _el('section', 'niwa-scheduler__step niwa-scheduler__step--contact');
    step.appendChild(this._stepHeader(
      '',
      _text('yourDetails', 'Your details'),
      function () { self._showTimeStep((self.days[self.selectedDate] || {}).slots || []); }
    ));

    var appointmentContext = _el('p', 'niwa-scheduler__appointment-context');
    appointmentContext.textContent = [
      service.name || service.label || '',
      this.team.find(member => member.id === this.teamId)?.name,
      _formatFullDate(this.selectedDate),
      this.selectedSlot ? (this.selectedSlot.time || this.selectedSlot.label) : ''
    ].filter(Boolean).join(' · ');
    appointmentContext.style.whiteSpace = 'normal';
    appointmentContext.title = appointmentContext.textContent;
    step.appendChild(appointmentContext);

    var form = _el('form', 'niwa-scheduler__contact');
    form.setAttribute('data-clarity-mask', 'true');
    var fields = [
      { key: 'name', type: 'text', autocomplete: 'name', label: _text('name', 'Name') },
      { key: 'phone', type: 'tel', autocomplete: 'tel', label: _text('phone', 'Phone') },
      { key: 'email', type: 'email', autocomplete: 'email', label: _text('email', 'Email') }
    ];
    var configuredFields = Array.isArray(this.cfg.contactFields)
      ? this.cfg.contactFields.map(String)
      : fields.map(function (spec) { return spec.key; });
    fields = fields.filter(function (spec) { return configuredFields.indexOf(spec.key) >= 0; });
    fields.forEach(function (spec) {
      var label = _el('label', 'niwa-scheduler__field');
      label.appendChild(_el('span', '', spec.label));
      var input = _el('input', 'niwa-scheduler__input');
      input.type = spec.type;
      input.name = spec.key;
      input.maxLength = spec.key === 'name' ? 100 : spec.key === 'phone' ? 40 : 254;
      input.autocomplete = spec.autocomplete;
      input.required = true;
      label.appendChild(input);
      form.appendChild(label);
    });
    var customFields = Array.isArray(this.cfg.customFields) ? this.cfg.customFields : [];
    customFields.forEach(function (spec) {
      var label = _el('label', 'niwa-scheduler__field');
      label.appendChild(_el('span', '', spec.label + (spec.required ? ' *' : '')));
      var input;
      if (spec.type === 'select') {
        input = _el('select', 'niwa-scheduler__select');
        input.add(new Option(_text('chooseOption', 'Choose an option'), ''));
        (spec.options || []).forEach(function (option) { input.add(new Option(option, option)); });
      } else if (spec.type === 'textarea') {
        input = _el('textarea', 'niwa-scheduler__input');
        input.rows = 3;
        input.maxLength = 4000;
      } else {
        input = _el('input', spec.type === 'checkbox' ? 'niwa-scheduler__checkbox' : 'niwa-scheduler__input');
        input.type = spec.type;
        if (spec.type === 'text') input.maxLength = 1000;
      }
      input.name = 'booking_field_' + spec.id;
      input.required = !!spec.required;
      label.appendChild(input);
      if (spec.type === 'checkbox') {
        label.classList.add('niwa-scheduler__field--checkbox');
        label.insertBefore(input, label.firstChild);
      }
      form.appendChild(label);
    });
    var error = _el('p', 'niwa-scheduler__form-error');
    var validate = inlineValidation(form, error, labels[new Intl.Locale(_locale()).language] || labels.en);
    form.appendChild(error);
    var submit = _el('button', 'niwa-scheduler__primary', _text('confirmBooking', 'Confirm booking'));
    submit.type = 'submit';
    form.appendChild(submit);
    form.addEventListener('submit', function (event) {
      event.preventDefault();
      if (submit.disabled || self.content?.inert || !form.isConnected || !validate()) return;
      error.textContent = '';
      submit.disabled = true;
      var contact = { name: '', phone: '', email: '' };
      fields.forEach(function (spec) {
        contact[spec.key] = form.elements[spec.key].value.trim();
      });
      contact.custom_fields = Object.create(null);
      customFields.forEach(function (spec) {
        var input = form.elements['booking_field_' + spec.id];
        contact.custom_fields[spec.id] = spec.type === 'checkbox' ? input.checked : input.value.trim();
      });
      self._book(contact).catch(function (err) { error.textContent = err.message; submit.disabled = false; });
    });
    step.appendChild(form);
    this._swapStep('contact', step);
    setTimeout(function () { if (form.isConnected && fields[0] && form.elements[fields[0].key]) form.elements[fields[0].key].focus(); }, 60);
  };

  /* -- Segment 4: success -------------------------------------------------- */

  SchedulerInstance.prototype._showSuccessStep = function () {
    var step = _el('section', 'niwa-scheduler__step niwa-scheduler__step--success');
    var badge = _el('div', 'niwa-scheduler__success-badge');
    badge.setAttribute('aria-hidden', 'true');
    badge.innerHTML = '<svg viewBox="0 0 24 24"><path d="M5 12.5l4.2 4.2L19 7"></path></svg>';
    step.appendChild(badge);
    step.appendChild(_el('p', 'niwa-scheduler__success-text', _text('bookingConfirmed', 'Your appointment is confirmed.')));
    if (this.cfg.confirmationNote) step.appendChild(_el('p', 'niwa-scheduler__success-text', this.cfg.confirmationNote));
    this._swapStep('success', step);
  };

  SchedulerInstance.prototype.destroy = function () {
    this.monthRequest = null;
    this.root?.querySelector('form')?.reset();
    this._clearStepAnimation();
    this.restoreOnOpen = false;
    if (this.overlayHost && this.overlayClickHandler) this.overlayHost.removeEventListener('click', this.overlayClickHandler);
    if (this.overlayKeyHandler) document.removeEventListener('keydown', this.overlayKeyHandler);
    this.overlayClickHandler = null;
    this.overlayKeyHandler = null;
    if (this.options.overlay) document.body.classList.remove('niwa-booking-overlay-open');
    if (this.morphBeforeCloseHandler) window.removeEventListener('niwa:morph:before-close', this.morphBeforeCloseHandler);
    if (this.morphOpenedHandler) window.removeEventListener('niwa:morph:opened', this.morphOpenedHandler);
    this.morphBeforeCloseHandler = null;
    this.morphOpenedHandler = null;
    if (this.shell) {
      this.shell.classList.remove('is-scheduler-open');
      this.shell = null;
    }
    if (this.root) {
      var root = this.root;
      var host = root.parentNode;
      var ownedHost = this.ownedHost;
      if (this.docked && root.classList.contains('is-visible')) {
        root.inert = true;
        root.classList.remove('is-visible');
        root.classList.add('is-closing');
        setTimeout(function () {
          root.remove();
          if (ownedHost && host) host.remove();
        }, 260);
      } else {
        root.remove();
        if (ownedHost && host) host.remove();
      }
    }
    this.root = null;
    this.content = null;
    this.calendarGrid = null;
    this.overlayHost = null;
    if (this.previousFocus && typeof this.previousFocus.focus === 'function') this.previousFocus.focus();
    this.previousFocus = null;
    if (!this.finished && this.resolve) {
      this.finished = true;
      this.resolve({ cancelled: true });
    }
    cfg.closed(this);
  };

  return SchedulerInstance;
}
