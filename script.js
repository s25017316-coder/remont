const MASTER_PHONE = '77715442786';
const MASTER_PHONE_DISPLAY = '+7 771 544 27 86';
const API_URL = 'https://boiler-bot.onrender.com/api/lead';
const STORAGE_KEY = 'boiler_site_state_v2';
const RATE_LIMIT_KEY = 'boiler_lead_rate_limit_v1';
const REVIEW_STORAGE_KEY = 'boiler_site_reviews_v1';
const ANALYTICS_REVIEW_URL = 'https://boiler-analytics.onrender.com/reviews';

const MAX_REQUESTS_PER_WINDOW = 5;
const WINDOW_DURATION_MS = 20 * 60 * 1000;

const citySelect = document.getElementById('citySelect');
const customDistrictGroup = document.getElementById('customDistrictGroup');
const customDistrictInput = document.getElementById('customDistrict');
const displayLocation = document.getElementById('displayLocation');
const callbackForm = document.getElementById('callbackForm');
const callSummary = document.getElementById('callSummary');
const whatsappBtn = document.getElementById('whatsappBtn');

const clientNameInput = document.getElementById('clientName');
const clientPhoneInput = document.getElementById('clientPhone');
const boilerModelInput = document.getElementById('boilerModel');
const privacyConsentInput = document.getElementById('privacyConsent');

const defaultState = {
    entered: false,
    location: 'Алматы',
    source: 'Сайт / Поиск',
    name: '',
    phone: '',
    model: ''
};

function loadState() {
    try {
        const raw = localStorage.getItem(STORAGE_KEY);
        if (!raw) return { ...defaultState };
        return { ...defaultState, ...JSON.parse(raw) };
    } catch (_) {
        return { ...defaultState };
    }
}

function saveState(patch) {
    state = { ...state, ...patch };
    try {
        localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    } catch (_) {}
}

let state = loadState();
let selectedLocation = state.location;
let selectedSource = state.source;

function loadRateLimitData() {
    const now = Date.now();
    try {
        const raw = localStorage.getItem(RATE_LIMIT_KEY);
        if (!raw) return { timestamps: [], blockedUntil: 0 };
        const parsed = JSON.parse(raw);
        const validTimestamps = Array.isArray(parsed.timestamps)
            ? parsed.timestamps.filter(ts => typeof ts === 'number' && (now - ts) < WINDOW_DURATION_MS)
            : [];
        const blockedUntil = (typeof parsed.blockedUntil === 'number' && parsed.blockedUntil > now)
            ? parsed.blockedUntil
            : 0;
        return { timestamps: validTimestamps, blockedUntil: blockedUntil };
    } catch (_) {
        return { timestamps: [], blockedUntil: 0 };
    }
}

function saveRateLimitData(data) {
    try {
        localStorage.setItem(RATE_LIMIT_KEY, JSON.stringify(data));
    } catch (_) {}
}

function formatRemainingTime(ms) {
    const totalSeconds = Math.max(1, Math.ceil(ms / 1000));
    const minutes = Math.floor(totalSeconds / 60);
    const seconds = totalSeconds % 60;
    return minutes > 0 ? `${minutes} мин ${seconds} сек` : `${seconds} сек`;
}

function checkRateLimit() {
    const now = Date.now();
    const data = loadRateLimitData();

    if (data.blockedUntil > now) {
        return { allowed: false, remainingMs: data.blockedUntil - now, remainingAttempts: 0 };
    }

    if (data.blockedUntil !== 0 && data.blockedUntil <= now) {
        data.blockedUntil = 0;
        data.timestamps = [];
        saveRateLimitData(data);
    }

    const remainingAttempts = Math.max(0, MAX_REQUESTS_PER_WINDOW - data.timestamps.length);
    return { allowed: remainingAttempts > 0, remainingMs: 0, remainingAttempts: remainingAttempts };
}

function recordRequestAttempt() {
    const now = Date.now();
    const data = loadRateLimitData();
    data.timestamps = data.timestamps.filter(ts => (now - ts) < WINDOW_DURATION_MS);
    data.timestamps.push(now);

    if (data.timestamps.length >= MAX_REQUESTS_PER_WINDOW) {
        data.blockedUntil = now + WINDOW_DURATION_MS;
    }

    saveRateLimitData(data);
}

function updateWhatsappLink() {
    if (!whatsappBtn) return;
    const welcomeText = encodeURIComponent(`Здравствуйте! Нужен ремонт газового котла (24/7). Локация: ${selectedLocation}.`);
    whatsappBtn.href = `https://wa.me/${MASTER_PHONE}?text=${welcomeText}`;
}

function applyStateToUI() {
    if (displayLocation) {
        displayLocation.textContent = '📍 ' + selectedLocation + ' • 24/7';
    }
    if (citySelect && selectedLocation && selectedLocation !== 'Алматы') {
        const hasOption = Array.from(citySelect.options).some(opt => opt.value === selectedLocation);
        if (hasOption) citySelect.value = selectedLocation;
    }
    if (clientNameInput && state.name) clientNameInput.value = state.name;
    if (clientPhoneInput && state.phone) clientPhoneInput.value = state.phone;
    if (boilerModelInput && state.model) boilerModelInput.value = state.model;
    updateWhatsappLink();
}

applyStateToUI();

if (citySelect) {
    citySelect.addEventListener('change', function () {
        selectedLocation = this.value || 'Алматы';
        saveState({ location: selectedLocation });
        if (displayLocation) {
            displayLocation.textContent = '📍 ' + selectedLocation + ' • 24/7';
        }
        updateWhatsappLink();
    });
}

// === БЛОКИРОВКА ВВОДА КАЗАХСКИХ БУКВ В ПОЛЯХ ===
const kzLettersRegex = /[ӘәІіҢңҒғҮүҰұҚқӨөҺһ]/g;

[clientNameInput, clientPhoneInput, boilerModelInput].forEach(function (input) {
    if (!input) return;
    input.addEventListener('input', function () {
        // Проверяем и удаляем казахские буквы
        if (kzLettersRegex.test(this.value)) {
            this.value = this.value.replace(kzLettersRegex, '');
        }

        saveState({
            name: clientNameInput ? clientNameInput.value : '',
            phone: clientPhoneInput ? clientPhoneInput.value : '',
            model: boilerModelInput ? boilerModelInput.value : ''
        });
    });
});

if (callbackForm) {
    callbackForm.addEventListener('submit', function (e) {
        e.preventDefault();

        const rateStatus = checkRateLimit();
        if (!rateStatus.allowed) {
            if (callSummary) {
                callSummary.style.display = 'block';
                callSummary.innerHTML =
                    `<p style="color: #ef4444;"><strong>Превышен лимит заявок (максимум ${MAX_REQUESTS_PER_WINDOW} за 20 минут).</strong></p>` +
                    `<p>Отправка временно заблокирована. Повторите попытку через <strong>${formatRemainingTime(rateStatus.remainingMs)}</strong> или свяжитесь напрямую по телефону / WhatsApp.</p>` +
                    `<div class="summary-actions">` +
                    `<a href="tel:+${MASTER_PHONE}" class="btn-primary">Позвонить: ${MASTER_PHONE_DISPLAY}</a>` +
                    `<a href="https://wa.me/${MASTER_PHONE}" target="_blank" rel="noopener noreferrer" class="btn-secondary">Написать в WhatsApp</a>` +
                    `</div>`;
            }
            return;
        }

        if (privacyConsentInput && !privacyConsentInput.checked) {
            alert('Подтвердите согласие на обработку персональных данных.');
            return;
        }

        const name = clientNameInput ? clientNameInput.value.trim() : '';
        const phone = clientPhoneInput ? clientPhoneInput.value.trim() : '';
        const model = boilerModelInput ? (boilerModelInput.value.trim() || 'не указана') : 'не указана';
        const formLocation = (citySelect && citySelect.value) ? citySelect.value : selectedLocation;

        selectedLocation = formLocation;
        saveState({ location: selectedLocation });
        if (displayLocation) {
            displayLocation.textContent = '📍 ' + selectedLocation + ' • 24/7';
        }

        const message =
            `Новый вызов (24/7) на ${MASTER_PHONE_DISPLAY}:\n` +
            `Клиент: ${name}\n` +
            `Телефон: ${phone}\n` +
            `Локация: ${selectedLocation}\n` +
            `Котёл: ${model}\n` +
            `Источник: ${selectedSource}`;

        const waUrl = `https://wa.me/${MASTER_PHONE}?text=${encodeURIComponent(message)}`;
        const submitBtn = callbackForm.querySelector('button[type="submit"]');
        if (submitBtn) submitBtn.disabled = true;

        recordRequestAttempt();
        const afterAttemptStatus = checkRateLimit();

        fetch(API_URL, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
                name: name,
                phone: phone,
                model: model,
                location: selectedLocation,
                source: selectedSource,
                schedule: '24/7',
                masterPhone: MASTER_PHONE_DISPLAY
            })
        })
        .then(function (res) {
            if (!res.ok) throw new Error('Ошибка сервера');
            return res.json();
        })
        .then(function () {
            saveState({ name: '', phone: '', model: '' });
            callbackForm.reset();
            if (privacyConsentInput) privacyConsentInput.checked = true;

            const limitNote = afterAttemptStatus.allowed
                ? `<p style="font-size: 13px; color: #94a3b8;">Осталось доступных заявок за 20 минут: ${afterAttemptStatus.remainingAttempts} из ${MAX_REQUESTS_PER_WINDOW}.</p>`
                : `<p style="font-size: 13px; color: #f59e0b;">Достигнут лимит ${MAX_REQUESTS_PER_WINDOW} заявок за 20 минут — следующая отправка через ${formatRemainingTime(afterAttemptStatus.remainingMs)}.</p>`;

            if (callSummary) {
                callSummary.style.display = 'block';
                callSummary.innerHTML =
                    `<p style="color: #22c55e;"><strong>Заявка отправлена! Работаем 24/7.</strong></p>` +
                    `<p>Ожидайте звонка мастера на номер ${phone} (${selectedLocation}).</p>` +
                    limitNote +
                    `<div class="summary-actions">` +
                    `<a href="tel:+${MASTER_PHONE}" class="btn-primary">Позвонить сразу</a>` +
                    `<a href="${waUrl}" target="_blank" rel="noopener noreferrer" class="btn-secondary">Написать в WhatsApp</a>` +
                    `</div>`;
            }
        })
        .catch(function () {
            if (callSummary) {
                callSummary.style.display = 'block';
                callSummary.innerHTML =
                    `<p style="color: #ef4444;">Сервер не ответил. Можно сразу отправить заявку в WhatsApp (24/7):</p>` +
                    `<div class="summary-actions">` +
                    `<a href="${waUrl}" target="_blank" rel="noopener noreferrer" class="btn-primary">Открыть WhatsApp</a>` +
                    `<a href="tel:+${MASTER_PHONE}" class="btn-secondary">Позвонить</a>` +
                    `</div>`;
            }
        })
        .finally(function () {
            if (submitBtn) submitBtn.disabled = false;
        });
    });
}

document.querySelectorAll('[data-open-modal]').forEach(function (trigger) {
    trigger.addEventListener('click', function (e) {
        e.preventDefault();
        const modalId = this.getAttribute('data-open-modal');
        const modal = document.getElementById(modalId);
        if (modal) modal.classList.add('active');
    });
});

const openReviewBtn = document.getElementById('openReviewBtn');
if (openReviewBtn) {
    openReviewBtn.addEventListener('click', function() {
        document.getElementById('reviewModal').classList.add('active');
    });
}

document.querySelectorAll('[data-close-modal]').forEach(function (btn) {
    btn.addEventListener('click', function () {
        const modalId = this.getAttribute('data-close-modal');
        const modal = document.getElementById(modalId);
        if (modal) modal.classList.remove('active');
    });
});

document.querySelectorAll('.legal-modal').forEach(function (modal) {
    modal.addEventListener('click', function (e) {
        if (e.target === modal) modal.classList.remove('active');
    });
});

const reviewStars = document.querySelectorAll('.star-rating-input [data-rating]');
const reviewsList = document.getElementById('reviewsList');
const reviewsEmpty = document.getElementById('reviewsEmpty');
let selectedRating = 0;
let reviews = [];

function loadReviews() {
    try {
        const savedReviews = JSON.parse(localStorage.getItem(REVIEW_STORAGE_KEY) || '[]');
        if (!Array.isArray(savedReviews)) return [];
        return savedReviews.filter(function (review) {
            return review &&
                typeof review.name === 'string' &&
                typeof review.text === 'string' &&
                Number.isInteger(review.rating) &&
                review.rating >= 1 &&
                review.rating <= 5 &&
                typeof review.date === 'string';
        });
    } catch (error) {
        console.error('Не удалось загрузить сохраненные отзывы.', error);
        return [];
    }
}

function renderReviews() {
    if (!reviewsList || !reviewsEmpty) return;
    reviewsList.replaceChildren();
    reviewsEmpty.hidden = reviews.length > 0;

    reviews.slice().sort(function (a, b) {
        if (b.rating !== a.rating) return b.rating - a.rating;
        return new Date(b.date || 0).getTime() - new Date(a.date || 0).getTime();
    }).forEach(function (review) {
        const card = document.createElement('article');
        card.className = 'review-card';

        const meta = document.createElement('div');
        meta.className = 'review-meta';

        const reviewer = document.createElement('div');
        reviewer.className = 'reviewer-info';

        const avatar = document.createElement('span');
        avatar.className = 'avatar';
        avatar.textContent = review.name.trim().charAt(0).toUpperCase();

        const nameDate = document.createElement('div');
        nameDate.className = 'name-date';
        const name = document.createElement('h4');
        name.textContent = review.name;
        const date = document.createElement('span');
        date.textContent = new Date(review.date).toLocaleDateString('ru-RU');
        nameDate.append(name, date);
        reviewer.append(avatar, nameDate);

        const rating = document.createElement('span');
        rating.className = 'review-stars';
        rating.setAttribute('aria-label', `Оценка: ${review.rating} из 5`);
        rating.textContent = '★'.repeat(review.rating) + '☆'.repeat(5 - review.rating);
        meta.append(reviewer, rating);

        const text = document.createElement('p');
        text.className = 'review-text';
        text.textContent = review.text;
        card.append(meta, text);

        if (typeof review.photo === 'string' && review.photo) {
            const photo = document.createElement('img');
            photo.className = 'review-photo';
            photo.src = review.photo;
            photo.alt = `Фото отзыва от ${review.name}`;
            photo.loading = 'lazy';
            card.append(photo);
        }

        if (review.boiler) {
            const boiler = document.createElement('span');
            boiler.className = 'review-boiler';
            boiler.textContent = review.boiler;
            card.append(boiler);
        }

        reviewsList.append(card);
    });
}

function updateReviewStars() {
    reviewStars.forEach(function (star) {
        const isSelected = Number(star.dataset.rating) <= selectedRating;
        star.classList.toggle('active', isSelected);
        star.textContent = isSelected ? '★' : '☆';
        star.setAttribute('aria-pressed', String(Number(star.dataset.rating) === selectedRating));
    });
}

reviews = loadReviews();
renderReviews();

async function syncAnalyticsReviews() {
    try {
        const response = await fetch(ANALYTICS_REVIEW_URL);
        if (!response.ok) return;
        const remoteReviews = await response.json();
        if (!Array.isArray(remoteReviews)) return;

        const knownReviews = reviews.concat(remoteReviews).filter(function (review) {
            return review &&
                typeof review.name === 'string' &&
                typeof review.text === 'string' &&
                Number.isInteger(review.rating) &&
                review.rating >= 1 &&
                review.rating <= 5;
        }).map(function (review) {
            return Object.assign({}, review, {
                date: typeof review.date === 'string' ? review.date : new Date().toISOString()
            });
        });

        const uniqueReviews = knownReviews.filter(function (review, index, list) {
            return list.findIndex(function (item) {
                return item.name === review.name &&
                    item.text === review.text &&
                    item.rating === review.rating;
            }) === index;
        });

        reviews = uniqueReviews;
        localStorage.setItem(REVIEW_STORAGE_KEY, JSON.stringify(reviews));
        renderReviews();
    } catch (error) {
        console.error('Не удалось загрузить отзывы из аналитики.', error);
    }
}

syncAnalyticsReviews();

reviewStars.forEach(function (star) {
    star.addEventListener('click', function () {
        selectedRating = Number(this.dataset.rating);
        updateReviewStars();
    });
});

// Отправка формы отзыва
const reviewForm = document.getElementById('reviewForm');
function resizeReviewPhoto(file) {
    return new Promise(function (resolve, reject) {
        const reader = new FileReader();
        reader.onload = function () {
            const image = new Image();
            image.onload = function () {
                const maxSize = 900;
                const scale = Math.min(1, maxSize / Math.max(image.width, image.height));
                const canvas = document.createElement('canvas');
                canvas.width = Math.round(image.width * scale);
                canvas.height = Math.round(image.height * scale);
                const context = canvas.getContext('2d');
                context.drawImage(image, 0, 0, canvas.width, canvas.height);
                resolve(canvas.toDataURL('image/jpeg', 0.78));
            };
            image.onerror = reject;
            image.src = reader.result;
        };
        reader.onerror = reject;
        reader.readAsDataURL(file);
    });
}

if (reviewForm) {
    reviewForm.addEventListener('submit', async function(e) {
        e.preventDefault();

        const nameInput = this.querySelector('input[type="text"]');
        const boilerInput = this.querySelectorAll('input[type="text"]')[1];
        const reviewText = this.querySelector('textarea').value.trim();
        // Очищаем отзыв от казахских букв, если они там есть
        kzLettersRegex.lastIndex = 0;
        if (kzLettersRegex.test(reviewText)) {
            this.querySelector('textarea').value = reviewText.replace(kzLettersRegex, '');
            alert('Пожалуйста, используйте только русский язык или латиницу.');
            return; // Останавливаем отправку, чтобы человек переписал
        }

        if (!nameInput.value.trim() || !reviewText) {
            alert('Укажите имя и текст отзыва.');
            return;
        }
        if (!selectedRating) {
            alert('Пожалуйста, выберите оценку.');
            return;
        }

        const photoInput = document.getElementById('reviewPhoto');
        let photo = '';
        if (photoInput && photoInput.files && photoInput.files[0]) {
            const file = photoInput.files[0];
            if (file.size > 5 * 1024 * 1024) {
                alert('Размер фотографии не должен превышать 5 МБ.');
                return;
            }
            photo = await resizeReviewPhoto(file);
        }

        const review = {
            name: nameInput.value.trim(),
            boiler: boilerInput.value.trim(),
            text: reviewText,
            rating: selectedRating,
            date: new Date().toISOString(),
            photo: photo
        };
        const updatedReviews = reviews.concat(review);

        try {
            localStorage.setItem(REVIEW_STORAGE_KEY, JSON.stringify(updatedReviews));
        } catch (error) {
            console.error('Не удалось сохранить отзыв.', error);
            alert('Не удалось сохранить отзыв в этом браузере. Освободите место в хранилище и попробуйте снова.');
            return;
        }

        reviews = updatedReviews;
        renderReviews();

        fetch(ANALYTICS_REVIEW_URL, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(review)
        })
        .then(function (response) {
            if (!response.ok) throw new Error('Не удалось отправить отзыв');
        })
        .catch(function (error) {
            console.error(error);
        });

        alert('Спасибо! Отзыв отправлен.');
        document.getElementById('reviewModal').classList.remove('active');
        this.reset();
        selectedRating = 0;
        updateReviewStars();
    });
}

// Запуск при загрузке страницы
window.addEventListener('DOMContentLoaded', function() {
    const today = new Date().toDateString();
    if (localStorage.getItem('last_view_date') !== today) {
        localStorage.setItem('last_view_date', today);
        fetch('https://boiler-analytics.onrender.com/track', { mode: 'no-cors' }).catch(() => {});
    }
});
