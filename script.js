// ===== Налаштування =====
// На хостингу з PHP форма відправляє заявку в send.php → Telegram.
// Якщо PHP немає (GitHub Pages, відкриття файлу локально) — форма працює в демо-режимі.
const ENDPOINT = 'send.php';
const NO_PHP_STATUSES = [404, 405, 501]; // так відповідає статичний хостинг на POST

const WORK_START = 9;  // перший запис о 09:00
const WORK_END = 20;   // останній запис о 20:00

// ===== Шапка: фон при прокрутці =====
const header = document.getElementById('header');
const onScroll = () => header.classList.toggle('scrolled', window.scrollY > 20);
window.addEventListener('scroll', onScroll);
onScroll();

// ===== Мобільне меню =====
const burger = document.getElementById('burger');
const nav = document.getElementById('nav');

burger.addEventListener('click', () => {
  const open = nav.classList.toggle('open');
  burger.classList.toggle('active', open);
  document.body.style.overflow = open ? 'hidden' : '';
});

nav.querySelectorAll('a').forEach(link => link.addEventListener('click', () => {
  nav.classList.remove('open');
  burger.classList.remove('active');
  document.body.style.overflow = '';
}));

// ===== Плавна поява блоків =====
const revealItems = document.querySelectorAll('.service, .master, .review, .form, .booking__info');
revealItems.forEach(el => el.classList.add('reveal'));

const observer = new IntersectionObserver(entries => {
  entries.forEach(entry => {
    if (entry.isIntersecting) {
      entry.target.classList.add('visible');
      observer.unobserve(entry.target);
    }
  });
}, { threshold: 0.15 });
revealItems.forEach(el => observer.observe(el));

// ===== Дата і час запису =====
const dateInput = document.getElementById('date');
const timeSelect = document.getElementById('time');

const pad = n => String(n).padStart(2, '0');
const toISODate = d => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;

const today = new Date();
dateInput.min = toISODate(today);
const maxDate = new Date();
maxDate.setDate(maxDate.getDate() + 30);
dateInput.max = toISODate(maxDate);

function fillTimeSlots() {
  const isToday = dateInput.value === toISODate(new Date());
  const nowHour = new Date().getHours();

  timeSelect.innerHTML = '<option value="">Оберіть час</option>';
  for (let h = WORK_START; h <= WORK_END; h++) {
    if (isToday && h <= nowHour) continue; // минулий час сьогодні не показуємо
    const option = document.createElement('option');
    option.value = option.textContent = `${pad(h)}:00`;
    timeSelect.appendChild(option);
  }
  if (timeSelect.options.length === 1) {
    timeSelect.innerHTML = '<option value="">На цю дату вільного часу немає</option>';
  }
}
dateInput.addEventListener('change', fillTimeSlots);
fillTimeSlots();

// ===== Маска телефону: +38 (0XX) XXX-XX-XX =====
const phoneInput = document.getElementById('phone');

phoneInput.addEventListener('input', () => {
  let digits = phoneInput.value.replace(/\D/g, '');
  if (digits.startsWith('38')) digits = digits.slice(2);
  digits = digits.slice(0, 10);

  let result = '+38';
  if (digits.length > 0) result += ' (' + digits.slice(0, 3);
  if (digits.length >= 3) result += ')';
  if (digits.length > 3) result += ' ' + digits.slice(3, 6);
  if (digits.length > 6) result += '-' + digits.slice(6, 8);
  if (digits.length > 8) result += '-' + digits.slice(8, 10);
  phoneInput.value = result;
});

// ===== Валідація =====
const form = document.getElementById('bookingForm');
const submitBtn = document.getElementById('submitBtn');

const rules = {
  name: v => v.trim().length >= 2 || 'Вкажіть ім\'я (мінімум 2 літери)',
  phone: v => v.replace(/\D/g, '').length === 12 || 'Вкажіть повний номер телефону',
  service: v => v !== '' || 'Оберіть послугу',
  date: v => v !== '' || 'Оберіть дату',
  time: v => v !== '' || 'Оберіть час',
};

function validateField(name) {
  const field = form.elements[name];
  const row = field.closest('.form__row');
  const result = rules[name](field.value);
  const ok = result === true;
  row.classList.toggle('invalid', !ok);
  row.querySelector('.form__error').textContent = ok ? '' : result;
  return ok;
}

Object.keys(rules).forEach(name => {
  form.elements[name].addEventListener('blur', () => validateField(name));
  form.elements[name].addEventListener('change', () => validateField(name));
});

// ===== Сповіщення =====
const toast = document.getElementById('toast');
let toastTimer;

function showToast(text, isError = false) {
  toast.textContent = text;
  toast.classList.toggle('error', isError);
  toast.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => toast.classList.remove('show'), 5000);
}

// ===== Відправка заявки =====
form.addEventListener('submit', async (e) => {
  e.preventDefault();

  const allValid = Object.keys(rules).map(validateField).every(Boolean);
  if (!allValid) {
    showToast('Перевірте, будь ласка, поля форми', true);
    return;
  }

  const data = Object.fromEntries(new FormData(form));
  submitBtn.disabled = true;
  submitBtn.textContent = 'Відправляємо...';

  try {
    let demo = location.protocol === 'file:';

    if (!demo) {
      const response = await fetch(ENDPOINT, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(data),
      });
      if (NO_PHP_STATUSES.includes(response.status)) {
        demo = true;
      } else {
        const json = await response.json().catch(() => ({}));
        if (!response.ok || !json.ok) throw new Error(json.error || 'Помилка сервера');
      }
    }

    if (demo) {
      // Демо: показуємо в консолі, що отримав би адміністратор у Telegram
      console.log('Демо-заявка (на хостингу з PHP піде в Telegram):', data);
    }

    showToast(demo
      ? `Дякуємо, ${data.name}! Це демо — на робочому сайті заявка прийде адміну в Telegram.`
      : `Дякуємо, ${data.name}! Заявку прийнято — чекайте підтвердження.`);
    form.reset();
    fillTimeSlots();
  } catch (err) {
    showToast('Не вдалося відправити заявку. Спробуйте ще раз або зателефонуйте нам.', true);
    console.error(err);
  } finally {
    submitBtn.disabled = false;
    submitBtn.textContent = 'Записатися';
  }
});
