// public/script.js
let map;
let markers = [];
let currentUser = null;
let cart = JSON.parse(localStorage.getItem('cart')) || [];
let favorites = JSON.parse(localStorage.getItem('favorites')) || [];
let allRentals = [];
const API_BASE_URL = 'http://localhost:3000/api';

// Функция для API запросов
async function apiRequest(endpoint, options = {}) {
    const token = localStorage.getItem('token');
    
    const config = {
        headers: {
            'Content-Type': 'application/json',
            ...(token && { 'Authorization': `Bearer ${token}` }),
            ...options.headers
        },
        ...options
    };
    
    if (config.body && typeof config.body === 'object') {
        config.body = JSON.stringify(config.body);
    }
    
    try {
        const response = await fetch(`${API_BASE_URL}${endpoint}`, config);
        
        if (!response.ok) {
            const error = await response.json();
            throw new Error(error.error || 'Ошибка сервера');
        }
        
        return await response.json();
    } catch (error) {
        console.error('API Error:', error);
        throw error;
    }
}

// Инициализация при загрузке страницы
document.addEventListener('DOMContentLoaded', function() {
    initMap();
    updateCartCount();
    updateFavoritesCount();
    checkAuthStatus();
    initializeEventListeners();
    loadInitialData();
    initializeFurnitureFilters();
    createToastContainer();
    createConfirmModal();
});

// Создание контейнера для уведомлений
function createToastContainer() {
    const container = document.createElement('div');
    container.id = 'toast-container';
    container.style.cssText = `
        position: fixed;
        top: 20px;
        right: 20px;
        z-index: 10000;
        display: flex;
        flex-direction: column;
        gap: 10px;
    `;
    document.body.appendChild(container);
}

// Создание модального окна подтверждения
function createConfirmModal() {
    const modal = document.createElement('div');
    modal.id = 'confirm-modal';
    modal.className = 'modal';
    modal.innerHTML = `
        <div class="modal-content confirm-dialog">
            <div class="confirm-icon">
                <i class="fas fa-question-circle"></i>
            </div>
            <h3 id="confirm-message">Вы уверены?</h3>
            <div class="confirm-actions">
                <button class="btn-secondary" onclick="closeConfirmModal(false)">Отмена</button>
                <button class="btn-primary" id="confirm-yes-btn">Да</button>
            </div>
        </div>
    `;
    document.body.appendChild(modal);
    
    // Закрытие по Escape
    document.addEventListener('keydown', function(e) {
        if (e.key === 'Escape') {
            closeConfirmModal(false);
        }
    });
}

let confirmCallback = null;

function showConfirmModal(message, callback) {
    const modal = document.getElementById('confirm-modal');
    const messageEl = document.getElementById('confirm-message');
    const yesBtn = document.getElementById('confirm-yes-btn');
    
    if (!modal || !messageEl || !yesBtn) return;
    
    messageEl.textContent = message;
    confirmCallback = callback;
    
    yesBtn.onclick = function() {
        closeConfirmModal(true);
    };
    
    modal.classList.add('active');
}

function closeConfirmModal(result) {
    const modal = document.getElementById('confirm-modal');
    if (modal) {
        modal.classList.remove('active');
    }
    
    if (confirmCallback && result) {
        confirmCallback();
    }
    confirmCallback = null;
}

// Система уведомлений (Toast)
function showNotification(message, type = 'info') {
    const container = document.getElementById('toast-container');
    if (!container) return;
    
    const icons = {
        success: 'fa-check-circle',
        error: 'fa-exclamation-circle',
        warning: 'fa-exclamation-triangle',
        info: 'fa-info-circle'
    };
    
    const colors = {
        success: '#27ae60',
        error: '#e74c3c',
        warning: '#f39c12',
        info: '#3498db'
    };
    
    const toast = document.createElement('div');
    toast.className = 'toast-notification';
    toast.style.cssText = `
        background: white;
        border-left: 4px solid ${colors[type]};
        color: #333;
        padding: 16px 20px;
        border-radius: 8px;
        box-shadow: 0 4px 12px rgba(0,0,0,0.15);
        display: flex;
        align-items: center;
        gap: 12px;
        min-width: 300px;
        max-width: 450px;
        font-size: 0.95rem;
        transform: translateX(120%);
        transition: transform 0.3s ease;
        cursor: pointer;
    `;
    
    toast.innerHTML = `
        <i class="fas ${icons[type]}" style="color: ${colors[type]}; font-size: 1.5rem;"></i>
        <span style="flex: 1;">${message}</span>
        <i class="fas fa-times" style="color: #999; cursor: pointer; font-size: 0.9rem;"></i>
    `;
    
    container.appendChild(toast);
    
    // Анимация появления
    setTimeout(() => {
        toast.style.transform = 'translateX(0)';
    }, 100);
    
    // Автоматическое скрытие
    const hideToast = () => {
        toast.style.transform = 'translateX(120%)';
        setTimeout(() => {
            if (toast.parentNode) {
                toast.remove();
            }
        }, 300);
    };
    
    const autoHideTimeout = setTimeout(hideToast, 5000);
    
    // Закрытие по клику на крестик
    const closeBtn = toast.querySelector('.fa-times');
    if (closeBtn) {
        closeBtn.onclick = function(e) {
            e.stopPropagation();
            clearTimeout(autoHideTimeout);
            hideToast();
        };
    }
    
    // Закрытие по клику на уведомление
    toast.addEventListener('click', function() {
        clearTimeout(autoHideTimeout);
        hideToast();
    });
}

// Инициализация карты
function initMap() {
    const mapElement = document.getElementById('map');
    if (!mapElement) return;

    map = L.map('map').setView([55.7522200, 37.6155600], 10);
    
    L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
        attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
    }).addTo(map);

    const styles = `
        .leaflet-control-attribution {
            display: none !important;
        }
    `;
    const styleSheet = document.createElement("style");
    styleSheet.innerText = styles;
    document.head.appendChild(styleSheet);
}

// Инициализация фильтров мебели (только для каталога)
function initializeFurnitureFilters() {
    const furnitureOptions = [
        { value: 'bed', label: 'Кровать', icon: '🛏️' },
        { value: 'sofa', label: 'Диван', icon: '🛋️' },
        { value: 'table', label: 'Стол', icon: '🪑' },
        { value: 'chair', label: 'Стулья', icon: '💺' },
        { value: 'wardrobe', label: 'Шкаф', icon: '👔' },
        { value: 'tv', label: 'Телевизор', icon: '📺' },
        { value: 'fridge', label: 'Холодильник', icon: '❄️' },
        { value: 'washer', label: 'Стиральная машина', icon: '🧼' },
        { value: 'oven', label: 'Духовка', icon: '🔥' },
        { value: 'microwave', label: 'Микроволновка', icon: '⚡' },
        { value: 'ac', label: 'Кондиционер', icon: '🌬️' },
        { value: 'heating', label: 'Отопление', icon: '🔥' }
    ];

    // Только фильтры для каталога
    const catalogFurnitureFilters = document.getElementById('catalog-furniture-filters');
    if (catalogFurnitureFilters) {
        catalogFurnitureFilters.innerHTML = createFurnitureFiltersHTML(furnitureOptions, 'catalog');
    }
}

function createFurnitureFiltersHTML(furnitureOptions, type) {
    return `
        <div class="furniture-filter-group">
            <label>Мебель и оборудование:</label>
            <div class="furniture-checkboxes">
                ${furnitureOptions.map(item => `
                    <label class="furniture-checkbox">
                        <input type="checkbox" name="furniture" value="${item.value}" data-type="${type}">
                        <span class="furniture-icon">${item.icon}</span>
                        <span class="furniture-label">${item.label}</span>
                    </label>
                `).join('')}
            </div>
        </div>
    `;
}

// Инициализация обработчиков событий
function initializeEventListeners() {
    const loginForm = document.getElementById('login-form');
    if (loginForm) {
        loginForm.addEventListener('submit', function(e) {
            e.preventDefault();
            handleLogin();
        });
    }
    
    const registerForm = document.getElementById('register-form');
    if (registerForm) {
        registerForm.addEventListener('submit', function(e) {
            e.preventDefault();
            handleRegister();
        });
    }
    
    const addRentalForm = document.getElementById('add-rental-form');
    if (addRentalForm) {
        addRentalForm.addEventListener('submit', function(e) {
            e.preventDefault();
            handleAddRental();
        });
    }

    const addApplicantForm = document.getElementById('add-applicant-form');
    if (addApplicantForm) {
        addApplicantForm.addEventListener('submit', function(e) {
            e.preventDefault();
            handleAddApplicant();
        });
    }

    // Обработчики для фильтров мебели (только для каталога)
    document.addEventListener('change', function(e) {
        if (e.target.name === 'furniture') {
            const type = e.target.getAttribute('data-type');
            if (type === 'catalog') {
                searchCatalog();
            }
        }
    });
    
    // Гамбургер меню для мобильных
    const hamburger = document.querySelector('.hamburger');
    if (hamburger) {
        hamburger.addEventListener('click', function() {
            const navMenu = document.querySelector('.nav-menu');
            if (navMenu) {
                navMenu.classList.toggle('active');
            }
        });
    }
}

// Загрузка начальных данных
async function loadInitialData() {
    await loadRentals();
    updateCartDisplay();
    updateFavoritesDisplay();
}

// Показать/скрыть секции
function showSection(sectionId) {
    const sections = document.querySelectorAll('.section');
    sections.forEach(section => {
        section.classList.remove('active');
        section.style.animation = 'fadeOut 0.3s ease';
    });
    
    const targetSection = document.getElementById(`${sectionId}-section`);
    if (targetSection) {
        targetSection.classList.add('active');
        targetSection.style.animation = 'fadeIn 0.5s ease';
    }
    
    const navLinks = document.querySelectorAll('.nav-link');
    navLinks.forEach(link => {
        link.classList.remove('active');
    });
    
    const activeLink = document.querySelector(`[onclick="showSection('${sectionId}')"]`);
    if (activeLink) {
        activeLink.classList.add('active');
    }
    
    if (sectionId === 'cart') {
        updateCartDisplay();
    } else if (sectionId === 'favorites') {
        updateFavoritesDisplay();
    } else if (sectionId === 'admin') {
        loadAdminData();
    } else if (sectionId === 'catalog') {
        loadCatalog();
    }
}

// Аутентификация
function toggleAuth() {
    const authModal = document.getElementById('auth-modal');
    const registerModal = document.getElementById('register-modal');
    
    if (authModal.classList.contains('active')) {
        authModal.classList.remove('active');
        registerModal.classList.remove('active');
    } else {
        authModal.classList.add('active');
        registerModal.classList.remove('active');
    }
}

function switchToRegister() {
    document.getElementById('auth-modal').classList.remove('active');
    document.getElementById('register-modal').classList.add('active');
}

function switchToLogin() {
    document.getElementById('register-modal').classList.remove('active');
    document.getElementById('auth-modal').classList.add('active');
}

async function handleLogin() {
    const email = document.getElementById('email').value;
    const password = document.getElementById('password').value;
    
    try {
        const data = await apiRequest('/login', {
            method: 'POST',
            body: { email, password }
        });
        
        localStorage.setItem('token', data.token);
        localStorage.setItem('currentUser', JSON.stringify(data.user));
        currentUser = data.user;
        
        updateAuthUI();
        toggleAuth();
        showNotification('Вы успешно вошли в систему!', 'success');
        
        await loadInitialData();
    } catch (error) {
        showNotification(error.message, 'error');
    }
}

async function handleRegister() {
    const name = document.getElementById('reg-name').value;
    const email = document.getElementById('reg-email').value;
    const password = document.getElementById('reg-password').value;
    const confirm = document.getElementById('reg-confirm').value;
    
    if (password !== confirm) {
        showNotification('Пароли не совпадают', 'error');
        return;
    }
    
    try {
        const data = await apiRequest('/register', {
            method: 'POST',
            body: { name, email, password }
        });
        
        localStorage.setItem('token', data.token);
        localStorage.setItem('currentUser', JSON.stringify(data.user));
        currentUser = data.user;
        
        updateAuthUI();
        toggleAuth();
        showNotification('Вы успешно зарегистрировались!', 'success');
    } catch (error) {
        showNotification(error.message, 'error');
    }
}

async function checkAuthStatus() {
    const token = localStorage.getItem('token');
    const savedUser = localStorage.getItem('currentUser');
    
    if (token && savedUser) {
        try {
            const data = await apiRequest('/me');
            currentUser = data.user;
            updateAuthUI();
        } catch (error) {
            logout();
        }
    }
}

function logout() {
    localStorage.removeItem('token');
    localStorage.removeItem('currentUser');
    currentUser = null;
    updateAuthUI();
    showNotification('Вы вышли из системы', 'info');
}

function updateAuthUI() {
    const authSection = document.getElementById('auth-section');
    if (!authSection) return;
    
    if (currentUser) {
        authSection.innerHTML = `
            <div class="user-menu">
                <span>${currentUser.name}</span>
                <button class="btn-login" onclick="logout()">Выйти</button>
            </div>
        `;
        
        const adminLink = document.getElementById('admin-link');
        if (adminLink) {
            adminLink.style.display = currentUser.role === 'admin' ? 'block' : 'none';
        }
    } else {
        authSection.innerHTML = `<button class="btn-login" onclick="toggleAuth()">Войти</button>`;
    }
}

// Работа с объявлениями
async function searchRentals() {
    const type = document.getElementById('property-type').value;
    const city = document.getElementById('city').value;
    const region = document.getElementById('region').value;
    const minPrice = document.getElementById('minPrice').value;
    const maxPrice = document.getElementById('maxPrice').value;
    const rooms = document.getElementById('rooms').value;
    
    const filters = {};
    if (type) filters.type = type;
    if (city) filters.city = city;
    if (region) filters.region = region;
    if (minPrice) filters.minPrice = minPrice;
    if (maxPrice) filters.maxPrice = maxPrice;
    if (rooms) filters.rooms = rooms;
    
    await loadRentals(filters);
}

async function loadRentals(filters = {}) {
    try {
        const queryParams = new URLSearchParams();
        Object.keys(filters).forEach(key => {
            if (Array.isArray(filters[key])) {
                filters[key].forEach(value => queryParams.append(key, value));
            } else {
                queryParams.append(key, filters[key]);
            }
        });
        
        const rentals = await apiRequest(`/rentals?${queryParams}`);
        allRentals = rentals;
        displayRentals(rentals);
        updateMapMarkers(rentals);
    } catch (error) {
        console.error('Error loading rentals:', error);
        const rentalsList = document.getElementById('rentals-list');
        if (rentalsList) {
            rentalsList.innerHTML = '<p class="error-message">Ошибка при загрузке объявлений</p>';
        }
    }
}

function formatPrice(price, type) {
    if (type === 'hotel') {
        return `${price.toLocaleString()} ₽/сутки`;
    } else {
        return `${price.toLocaleString()} ₽/мес`;
    }
}

function displayRentals(rentals) {
    const rentalsList = document.getElementById('rentals-list');
    if (!rentalsList) return;
    
    if (rentals.length === 0) {
        rentalsList.innerHTML = '<p class="no-results">По вашему запросу ничего не найдено</p>';
        return;
    }
    
    rentalsList.innerHTML = rentals.map(rental => `
        <div class="rental-item">
            <div class="property-images">
                ${rental.image_urls && rental.image_urls.length > 0 ? `
                    <img src="${rental.image_urls[0]}" alt="${rental.title}" class="property-main-image"
                         onerror="this.style.display='none'; this.nextElementSibling.style.display='flex'">
                    <div class="property-image-placeholder" style="display:none">
                        <i class="fas fa-home fa-3x"></i>
                    </div>
                    ${rental.image_urls.length > 1 ? `<div class="image-count">+${rental.image_urls.length - 1}</div>` : ''}
                ` : `
                    <div class="property-image-placeholder">
                        <i class="fas fa-home fa-3x"></i>
                    </div>
                `}
            </div>
            <div class="property-content">
                <div class="property-header">
                    <div class="property-title-section">
                        <h4>${rental.title}</h4>
                        <div class="property-meta">
                            <span class="property-type">${getPropertyTypeName(rental.type)}</span>
                            <span class="property-price">${formatPrice(rental.price, rental.type)}</span>
                        </div>
                    </div>
                </div>
                
                <div class="property-location">
                    <i class="fas fa-map-marker-alt"></i>
                    <span>${rental.city}, ${rental.district || 'Не указан'}</span>
                </div>
                
                <div class="property-details-grid">
                    <div class="detail-item">
                        <i class="fas fa-expand-arrows-alt"></i>
                        <span>${rental.area || '–'} м²</span>
                    </div>
                    <div class="detail-item">
                        <i class="fas fa-door-open"></i>
                        <span>${rental.rooms || '–'} комн.</span>
                    </div>
                </div>
                
                ${rental.description ? `
                    <div class="property-description">
                        <p>${rental.description}</p>
                    </div>
                ` : ''}
                
                ${rental.furniture && rental.furniture.length > 0 ? `
                    <div class="furniture-section">
                        <div class="section-title">Оснащение</div>
                        <div class="furniture-tags">
                            ${rental.furniture.map(item => `
                                <span class="furniture-tag" title="${getFurnitureName(item)}">
                                    ${getFurnitureIcon(item)}
                                </span>
                            `).join('')}
                        </div>
                    </div>
                ` : ''}
                
                <div class="contact-section">
                    <div class="section-title">Контактная информация</div>
                    <div class="contact-info">
                        <div class="contact-item">
                            <i class="fas fa-user"></i>
                            <span>${rental.owner_name || 'Владелец'}</span>
                        </div>
                        <div class="contact-item" onclick="showContactModal('${getContactPhone(rental)}', '${getContactEmail(rental)}')" style="cursor: pointer;">
                            <i class="fas fa-phone"></i>
                            <span>Показать контакты</span>
                        </div>
                    </div>
                </div>
                
                <div class="rental-actions">
                    <button class="btn-primary" onclick="addToCart(${rental.id})">
                        <i class="fas fa-shopping-cart"></i> В корзину
                    </button>
                    <button class="btn-secondary" onclick="addToFavorites(${rental.id})">
                        <i class="fas fa-heart"></i> В избранное
                    </button>
                    ${currentUser && currentUser.role === 'admin' ? 
                        `<button class="btn-danger" onclick="deleteRental(${rental.id})">
                            <i class="fas fa-trash"></i> Удалить
                        </button>` : ''}
                </div>
            </div>
        </div>
    `).join('');
}

// Модальное окно для контактов
function showContactModal(phone, email) {
    const modal = document.createElement('div');
    modal.className = 'modal active';
    modal.id = 'contact-modal';
    modal.innerHTML = `
        <div class="modal-content contact-modal-content">
            <span class="close" onclick="closeContactModal()">&times;</span>
            <div class="contact-modal-header">
                <i class="fas fa-address-card"></i>
                <h2>Контактная информация</h2>
            </div>
            <div class="contact-modal-body">
                <div class="contact-detail-item">
                    <div class="contact-icon">
                        <i class="fas fa-phone"></i>
                    </div>
                    <div class="contact-detail">
                        <label>Телефон</label>
                        <a href="tel:${phone.replace(/\s+/g, '')}">${phone}</a>
                    </div>
                    <button class="btn-copy" onclick="copyToClipboard('${phone}')" title="Копировать">
                        <i class="fas fa-copy"></i>
                    </button>
                </div>
                <div class="contact-detail-item">
                    <div class="contact-icon">
                        <i class="fas fa-envelope"></i>
                    </div>
                    <div class="contact-detail">
                        <label>Email</label>
                        <a href="mailto:${email}">${email}</a>
                    </div>
                    <button class="btn-copy" onclick="copyToClipboard('${email}')" title="Копировать">
                        <i class="fas fa-copy"></i>
                    </button>
                </div>
            </div>
        </div>
    `;
    
    document.body.appendChild(modal);
    
    modal.addEventListener('click', function(e) {
        if (e.target === modal) {
            closeContactModal();
        }
    });
}

function closeContactModal() {
    const modal = document.getElementById('contact-modal');
    if (modal) {
        modal.remove();
    }
}

function copyToClipboard(text) {
    navigator.clipboard.writeText(text).then(() => {
        showNotification('Скопировано в буфер обмена', 'success');
    }).catch(() => {
        showNotification('Не удалось скопировать', 'error');
    });
}

// Каталог
async function loadCatalog() {
    await loadCatalogRentals();
}

async function searchCatalog() {
    const type = document.getElementById('catalog-type').value;
    const city = document.getElementById('catalog-city').value;
    const region = document.getElementById('catalog-region').value;
    const minPrice = document.getElementById('catalog-min-price').value;
    const maxPrice = document.getElementById('catalog-max-price').value;
    const rooms = document.getElementById('catalog-rooms').value;
    
    const furnitureCheckboxes = document.querySelectorAll('#catalog-furniture-filters input[name="furniture"]:checked');
    const furniture = Array.from(furnitureCheckboxes).map(cb => cb.value);
    
    const filters = {};
    if (type) filters.type = type;
    if (city) filters.city = city;
    if (region) filters.region = region;
    if (minPrice) filters.minPrice = minPrice;
    if (maxPrice) filters.maxPrice = maxPrice;
    if (rooms) filters.rooms = rooms;
    if (furniture.length > 0) filters.furniture = furniture;
    
    await loadCatalogRentals(filters);
}

function displayCatalogRentals(rentals) {
    const catalogResults = document.getElementById('catalog-results');
    if (!catalogResults) return;
    
    if (rentals.length === 0) {
        catalogResults.innerHTML = '<p class="no-results">По вашему запросу ничего не найдено</p>';
        return;
    }
    
    catalogResults.innerHTML = rentals.map(rental => `
        <div class="property-card">
            <div class="property-images">
                ${rental.image_urls && rental.image_urls.length > 0 ? `
                    <img src="${rental.image_urls[0]}" alt="${rental.title}" class="property-main-image"
                         onerror="this.style.display='none'; this.nextElementSibling.style.display='flex'">
                    <div class="property-image-placeholder" style="display:none">
                        <i class="fas fa-home fa-3x"></i>
                    </div>
                    ${rental.image_urls.length > 1 ? `<div class="image-count">+${rental.image_urls.length - 1}</div>` : ''}
                ` : `
                    <div class="property-image-placeholder">
                        <i class="fas fa-home fa-3x"></i>
                    </div>
                `}
            </div>
            <div class="property-content">
                <div class="property-header">
                    <div class="property-title-section">
                        <h4>${rental.title}</h4>
                        <div class="property-meta">
                            <span class="property-type">${getPropertyTypeName(rental.type)}</span>
                            <span class="property-price">${formatPrice(rental.price, rental.type)}</span>
                        </div>
                    </div>
                </div>
                
                <div class="property-location">
                    <i class="fas fa-map-marker-alt"></i>
                    <span>${rental.city}, ${rental.district || 'Не указан'}</span>
                </div>
                
                <div class="property-details-grid">
                    <div class="detail-item">
                        <i class="fas fa-expand-arrows-alt"></i>
                        <span>${rental.area || '–'} м²</span>
                    </div>
                    <div class="detail-item">
                        <i class="fas fa-door-open"></i>
                        <span>${rental.rooms || '–'} комн.</span>
                    </div>
                </div>
                
                ${rental.furniture && rental.furniture.length > 0 ? `
                    <div class="furniture-section">
                        <div class="furniture-tags">
                            ${rental.furniture.slice(0, 4).map(item => `
                                <span class="furniture-tag" title="${getFurnitureName(item)}">
                                    ${getFurnitureIcon(item)}
                                </span>
                            `).join('')}
                            ${rental.furniture.length > 4 ? `<span class="furniture-tag">+${rental.furniture.length - 4}</span>` : ''}
                        </div>
                    </div>
                ` : ''}
                
                <div class="contact-section compact">
                    <div class="contact-info">
                        <div class="contact-item">
                            <i class="fas fa-user"></i>
                            <span>${rental.owner_name || 'Владелец'}</span>
                        </div>
                        <div class="contact-item" onclick="showContactModal('${getContactPhone(rental)}', '${getContactEmail(rental)}')" style="cursor: pointer;">
                            <i class="fas fa-phone"></i>
                            <span>Показать контакты</span>
                        </div>
                    </div>
                </div>
                
                <div class="property-actions">
                    <button class="btn-primary" onclick="addToCart(${rental.id})">
                        <i class="fas fa-shopping-cart"></i> В корзину
                    </button>
                    <button class="btn-secondary" onclick="addToFavorites(${rental.id})">
                        <i class="fas fa-heart"></i>
                    </button>
                </div>
            </div>
        </div>
    `).join('');
}

function updateMapMarkers(rentals) {
    if (!map) return;
    
    markers.forEach(marker => map.removeLayer(marker));
    markers = [];
    
    rentals.forEach(rental => {
        if (rental.latitude && rental.longitude) {
            const marker = L.marker([rental.latitude, rental.longitude])
                .addTo(map)
                .bindPopup(`
                    <div class="popup-content">
                        <h4>${rental.title}</h4>
                        <p><strong>Тип:</strong> ${getPropertyTypeName(rental.type)}</p>
                        <p><strong>Цена:</strong> ${formatPrice(rental.price, rental.type)}</p>
                        <p><strong>Город:</strong> ${rental.city}</p>
                        <p><strong>Район:</strong> ${rental.district || 'Не указан'}</p>
                        <button onclick="showContactModal('${getContactPhone(rental)}', '${getContactEmail(rental)}')" class="btn-primary" style="width:100%;margin-top:10px;">
                            Показать контакты
                        </button>
                    </div>
                `);
            markers.push(marker);
        }
    });
    
    if (markers.length > 0) {
        const group = new L.featureGroup(markers);
        map.fitBounds(group.getBounds().pad(0.1));
    }
}

async function loadCatalogRentals(filters = {}) {
    try {
        const queryParams = new URLSearchParams();
        Object.keys(filters).forEach(key => {
            if (Array.isArray(filters[key])) {
                filters[key].forEach(value => queryParams.append(key, value));
            } else {
                queryParams.append(key, filters[key]);
            }
        });
        
        const rentals = await apiRequest(`/rentals?${queryParams}`);
        displayCatalogRentals(rentals);
    } catch (error) {
        console.error('Error loading catalog rentals:', error);
        const catalogResults = document.getElementById('catalog-results');
        if (catalogResults) {
            catalogResults.innerHTML = '<p class="error-message">Ошибка при загрузке объявлений</p>';
        }
    }
}

// Админка
async function loadAdminData() {
    if (!currentUser || currentUser.role !== 'admin') {
        showNotification('Доступ запрещен', 'error');
        showSection('main');
        return;
    }
    
    await loadAdminRentals();
    await loadAdminStats();
    await loadAdminUsers();
    await loadAdminApplicants();
}

async function loadAdminRentals() {
    try {
        const rentals = await apiRequest('/admin/rentals');
        displayAdminRentals(rentals);
    } catch (error) {
        console.error('Error loading admin rentals:', error);
        showNotification('Ошибка при загрузке объявлений', 'error');
    }
}

function displayAdminRentals(rentals) {
    const adminRentalsList = document.getElementById('admin-rentals-list');
    if (!adminRentalsList) return;
    
    if (rentals.length === 0) {
        adminRentalsList.innerHTML = '<p>Объявления не найдены</p>';
        return;
    }
    
    adminRentalsList.innerHTML = `
        <div class="admin-table-container">
            <table class="admin-table">
                <thead>
                    <tr>
                        <th>ID</th>
                        <th>Название</th>
                        <th>Тип</th>
                        <th>Город</th>
                        <th>Цена</th>
                        <th>Владелец</th>
                        <th>Контакты</th>
                        <th>Действия</th>
                    </tr>
                </thead>
                <tbody>
                    ${rentals.map(rental => `
                        <tr>
                            <td>${rental.id}</td>
                            <td>${rental.title}</td>
                            <td>${getPropertyTypeName(rental.type)}</td>
                            <td>${rental.city}</td>
                            <td>${formatPrice(rental.price, rental.type)}</td>
                            <td>${rental.owner_name || rental.owner_email}</td>
                            <td>${rental.owner_email}</td>
                            <td>
                                <button class="btn-danger" onclick="deleteRental(${rental.id})">Удалить</button>
                            </td>
                        </tr>
                    `).join('')}
                </tbody>
            </table>
        </div>
    `;
}

async function loadAdminStats() {
    try {
        const stats = await apiRequest('/admin/stats');
        displayAdminStats(stats);
    } catch (error) {
        console.error('Error loading admin stats:', error);
        displayAdminStats({
            totalRentals: 0,
            totalUsers: 0,
            totalApplicants: 0
        });
    }
}

function displayAdminStats(stats) {
    document.getElementById('total-rentals').textContent = stats.totalRentals || 0;
    document.getElementById('total-users').textContent = stats.totalUsers || 0;
    document.getElementById('total-applicants').textContent = stats.totalApplicants || 0;
}

async function loadAdminUsers() {
    try {
        const users = await apiRequest('/admin/users');
        displayAdminUsers(users);
    } catch (error) {
        console.error('Error loading admin users:', error);
    }
}

function displayAdminUsers(users) {
    const usersList = document.getElementById('users-list');
    if (!usersList) return;
    
    usersList.innerHTML = `
        <div class="admin-table-container">
            <table class="admin-table">
                <thead>
                    <tr>
                        <th>ID</th>
                        <th>Имя</th>
                        <th>Email</th>
                        <th>Роль</th>
                        <th>Дата регистрации</th>
                    </tr>
                </thead>
                <tbody>
                    ${users.map(user => `
                        <tr>
                            <td>${user.id}</td>
                            <td>${user.name}</td>
                            <td>${user.email}</td>
                            <td>${user.role === 'admin' ? 'Администратор' : 'Пользователь'}</td>
                            <td>${new Date(user.created_at).toLocaleDateString()}</td>
                        </tr>
                    `).join('')}
                </tbody>
            </table>
        </div>
    `;
}

// Управление вкладками админки
function openAdminTab(tabName) {
    const tabContents = document.querySelectorAll('.tab-content');
    tabContents.forEach(tab => {
        tab.classList.remove('active');
    });
    
    const tabButtons = document.querySelectorAll('.tab-button');
    tabButtons.forEach(button => {
        button.classList.remove('active');
    });
    
    document.getElementById(tabName).classList.add('active');
    event.currentTarget.classList.add('active');
    
    if (tabName === 'rentals-tab') {
        loadAdminRentals();
    } else if (tabName === 'stats-tab') {
        loadAdminStats();
    } else if (tabName === 'users-tab') {
        loadAdminUsers();
    } else if (tabName === 'applicants-tab') {
        loadAdminApplicants();
    }
}

// Добавление объявления
async function handleAddRental() {
    if (!currentUser) {
        showNotification('Для добавления объявления необходимо авторизоваться', 'error');
        toggleAuth();
        return;
    }
    
    const form = document.getElementById('add-rental-form');
    const formData = new FormData(form);
    
    const furnitureCheckboxes = form.querySelectorAll('input[name="furniture"]:checked');
    const furniture = Array.from(furnitureCheckboxes).map(cb => cb.value);

    const imageUrlsInput = formData.get('image_urls');
    const image_urls = imageUrlsInput ? imageUrlsInput.split(',').map(url => url.trim()).filter(url => url) : [];
    
    const rentalData = {
        title: formData.get('title'),
        description: formData.get('description'),
        price: parseInt(formData.get('price')),
        area: parseFloat(formData.get('area')) || null,
        city: formData.get('city'),
        region: formData.get('region'),
        district: formData.get('district'),
        rooms: parseInt(formData.get('rooms')) || null,
        type: formData.get('property_type'),
        furniture: furniture,
        image_urls: image_urls,
        latitude: parseFloat(formData.get('latitude')) || null,
        longitude: parseFloat(formData.get('longitude')) || null
    };
    
    try {
        await apiRequest('/rentals', {
            method: 'POST',
            body: rentalData
        });
        
        showNotification('Объявление успешно добавлено!', 'success');
        form.reset();
        await loadRentals();
        if (currentUser.role === 'admin') {
            await loadAdminRentals();
        }
    } catch (error) {
        showNotification(error.message, 'error');
    }
}

async function deleteRental(id) {
    showConfirmModal('Вы уверены, что хотите удалить это объявление?', async () => {
        try {
            await apiRequest(`/rentals/${id}`, {
                method: 'DELETE'
            });
            
            showNotification('Объявление успешно удалено!', 'success');
            await loadRentals();
            if (currentUser.role === 'admin') {
                await loadAdminRentals();
            }
        } catch (error) {
            showNotification(error.message, 'error');
        }
    });
}

// Соискатели
async function searchAdminApplicants() {
    const district = document.getElementById('admin-applicant-district').value;
    const maxBudget = document.getElementById('admin-applicant-max-budget').value;
    const minRooms = document.getElementById('admin-applicant-min-rooms').value;
    const employmentType = document.getElementById('admin-applicant-employment-type').value;
    
    const filters = {};
    if (district) filters.district = district;
    if (maxBudget) filters.maxBudget = maxBudget;
    if (minRooms) filters.minRooms = minRooms;
    if (employmentType) filters.employmentType = employmentType;
    
    await loadAdminApplicants(filters);
}

async function loadAdminApplicants(filters = {}) {
    try {
        const queryParams = new URLSearchParams(filters).toString();
        const applicants = await apiRequest(`/applicants?${queryParams}`);
        displayAdminApplicants(applicants);
    } catch (error) {
        console.error('Error loading applicants:', error);
    }
}

function displayAdminApplicants(applicants) {
    const container = document.getElementById('admin-applicants-container');
    if (!container) return;
    
    if (applicants.length === 0) {
        container.innerHTML = '<p class="no-results">Соискатели не найдены</p>';
        return;
    }
    
    container.innerHTML = applicants.map(applicant => `
        <div class="applicant-item">
            <div class="applicant-header">
                <h4>${applicant.full_name}</h4>
                <div class="applicant-actions">
                    <button class="btn-primary" onclick="viewApplicantContacts(${applicant.id})">Контакты</button>
                    <button class="btn-danger" onclick="deleteApplicant(${applicant.id})">Удалить</button>
                </div>
            </div>
            <div class="applicant-details">
                <p><strong>Контакты:</strong> ${applicant.email} ${applicant.phone ? '| ' + applicant.phone : ''}</p>
                <p><strong>Район:</strong> ${applicant.desired_district || 'Любой'}</p>
                <p><strong>Бюджет:</strong> ${applicant.max_budget ? applicant.max_budget.toLocaleString() + ' руб.' : 'Не указан'}</p>
                <p><strong>Комнаты:</strong> ${applicant.min_rooms || 'Не указано'}</p>
                <p><strong>Площадь:</strong> ${applicant.desired_area || 'Не указана'} м²</p>
                <p><strong>Тип занятости:</strong> ${applicant.employment_type || 'Не указано'}</p>
            </div>
            <div class="applicant-footer">
                <small>Добавлено: ${new Date(applicant.created_at).toLocaleDateString()}</small>
            </div>
        </div>
    `).join('');
}

async function viewApplicantContacts(id) {
    try {
        const contacts = await apiRequest(`/applicants/${id}/contacts`);
        showContactModal(contacts.phone || 'Не указан', contacts.email);
    } catch (error) {
        showNotification('Ошибка при получении контактов', 'error');
    }
}

async function deleteApplicant(id) {
    showConfirmModal('Вы уверены, что хотите удалить эту анкету соискателя?', async () => {
        try {
            await apiRequest(`/applicants/${id}`, {
                method: 'DELETE'
            });
            
            showNotification('Анкета соискателя успешно удалена!', 'success');
            await loadAdminApplicants();
        } catch (error) {
            showNotification(error.message, 'error');
        }
    });
}

async function handleAddApplicant() {
    if (!currentUser || currentUser.role !== 'admin') {
        showNotification('Только администраторы могут добавлять соискателей', 'error');
        return;
    }
    
    const form = document.getElementById('add-applicant-form');
    const formData = new FormData(form);
    
    const applicantData = {
        full_name: formData.get('full_name'),
        email: formData.get('email'),
        phone: formData.get('phone'),
        desired_district: formData.get('desired_district'),
        max_budget: parseInt(formData.get('max_budget')) || null,
        min_rooms: parseInt(formData.get('min_rooms')) || null,
        desired_area: parseFloat(formData.get('desired_area')) || null,
        employment_type: formData.get('employment_type')
    };
    
    try {
        await apiRequest('/applicants', {
            method: 'POST',
            body: applicantData
        });
        
        showNotification('Анкета соискателя успешно добавлена!', 'success');
        form.reset();
        await loadAdminApplicants();
    } catch (error) {
        showNotification(error.message, 'error');
    }
}

// Корзина и избранное
function addToCart(rentalId) {
    if (!currentUser) {
        showNotification('Для добавления в корзину необходимо авторизоваться', 'error');
        toggleAuth();
        return;
    }
    
    const rental = allRentals.find(r => r.id === rentalId);
    if (!rental) {
        showNotification('Объявление не найдено', 'error');
        return;
    }
    
    const existingItem = cart.find(item => item.id === rentalId);
    if (!existingItem) {
        cart.push({
            id: rental.id,
            title: rental.title,
            price: rental.price,
            type: rental.type,
            city: rental.city,
            district: rental.district,
            image_urls: rental.image_urls,
            owner_name: rental.owner_name,
            owner_email: rental.owner_email
        });
        
        localStorage.setItem('cart', JSON.stringify(cart));
        updateCartCount();
        showNotification('Объявление добавлено в корзину', 'success');
    } else {
        showNotification('Это объявление уже в корзине', 'info');
    }
}

function removeFromCart(rentalId) {
    cart = cart.filter(item => item.id !== rentalId);
    localStorage.setItem('cart', JSON.stringify(cart));
    updateCartCount();
    updateCartDisplay();
    showNotification('Объявление удалено из корзины', 'info');
}

function updateCartCount() {
    const cartCount = document.getElementById('cart-count');
    if (cartCount) {
        cartCount.textContent = cart.length;
        if (cart.length > 0) {
            cartCount.classList.add('badge-pulse');
            setTimeout(() => cartCount.classList.remove('badge-pulse'), 300);
        }
    }
}

function updateCartDisplay() {
    const cartItems = document.getElementById('cart-items');
    const totalPrice = document.getElementById('total-price');
    
    if (!cartItems || !totalPrice) return;
    
    if (cart.length === 0) {
        cartItems.innerHTML = '<p class="no-results">Корзина пуста</p>';
        totalPrice.textContent = '0';
        return;
    }
    
    cartItems.innerHTML = cart.map(item => `
        <div class="cart-item">
            <div class="cart-item-image">
                ${item.image_urls && item.image_urls.length > 0 ? 
                    `<img src="${item.image_urls[0]}" alt="${item.title}">` :
                    `<div class="property-image-placeholder"><i class="fas fa-home"></i></div>`
                }
            </div>
            <div class="cart-item-details">
                <h4>${item.title}</h4>
                <p>${getPropertyTypeName(item.type)}</p>
                <p>${item.city}, ${item.district || 'Не указан'}</p>
                <p class="property-price">${formatPrice(item.price, item.type)}</p>
                <div class="contact-info">
                    <p><strong>Контакт:</strong> ${item.owner_name || 'Владелец'}</p>
                </div>
            </div>
            <div class="cart-item-actions">
                <button class="btn-danger" onclick="removeFromCart(${item.id})">Удалить</button>
            </div>
        </div>
    `).join('');
    
    const total = cart.reduce((sum, item) => sum + item.price, 0);
    totalPrice.textContent = total.toLocaleString();
}

function addToFavorites(rentalId) {
    if (!currentUser) {
        showNotification('Для добавления в избранное необходимо авторизоваться', 'error');
        toggleAuth();
        return;
    }
    
    const rental = allRentals.find(r => r.id === rentalId);
    if (!rental) {
        showNotification('Объявление не найдено', 'error');
        return;
    }
    
    const existingItem = favorites.find(item => item.id === rentalId);
    if (!existingItem) {
        favorites.push({
            id: rental.id,
            title: rental.title,
            price: rental.price,
            type: rental.type,
            city: rental.city,
            district: rental.district,
            area: rental.area,
            rooms: rental.rooms,
            description: rental.description,
            furniture: rental.furniture,
            image_urls: rental.image_urls,
            owner_name: rental.owner_name,
            owner_email: rental.owner_email
        });
        
        localStorage.setItem('favorites', JSON.stringify(favorites));
        updateFavoritesCount();
        showNotification('Объявление добавлено в избранное', 'success');
    } else {
        showNotification('Это объявление уже в избранном', 'info');
    }
}

function removeFromFavorites(rentalId) {
    favorites = favorites.filter(item => item.id !== rentalId);
    localStorage.setItem('favorites', JSON.stringify(favorites));
    updateFavoritesCount();
    updateFavoritesDisplay();
    showNotification('Объявление удалено из избранного', 'info');
}

function updateFavoritesCount() {
    const favoritesCount = document.getElementById('favorites-count');
    if (favoritesCount) {
        favoritesCount.textContent = favorites.length;
    }
}

function updateFavoritesDisplay() {
    const favoritesList = document.getElementById('favorites-list');
    if (!favoritesList) return;
    
    if (favorites.length === 0) {
        favoritesList.innerHTML = '<p class="no-results">В избранном пока ничего нет</p>';
        return;
    }
    
    favoritesList.innerHTML = favorites.map(rental => `
        <div class="property-card">
            <div class="property-images">
                ${rental.image_urls && rental.image_urls.length > 0 ? `
                    <img src="${rental.image_urls[0]}" alt="${rental.title}" class="property-main-image"
                         onerror="this.style.display='none'; this.nextElementSibling.style.display='flex'">
                    <div class="property-image-placeholder" style="display:none">
                        <i class="fas fa-home fa-3x"></i>
                    </div>
                    ${rental.image_urls.length > 1 ? `<div class="image-count">+${rental.image_urls.length - 1}</div>` : ''}
                ` : `
                    <div class="property-image-placeholder">
                        <i class="fas fa-home fa-3x"></i>
                    </div>
                `}
            </div>
            <div class="property-content">
                <div class="property-header">
                    <div class="property-title-section">
                        <h4>${rental.title}</h4>
                        <div class="property-meta">
                            <span class="property-type">${getPropertyTypeName(rental.type)}</span>
                            <span class="property-price">${formatPrice(rental.price, rental.type)}</span>
                        </div>
                    </div>
                </div>
                
                <div class="property-location">
                    <i class="fas fa-map-marker-alt"></i>
                    <span>${rental.city}, ${rental.district}</span>
                </div>
                
                <div class="property-details-grid">
                    <div class="detail-item">
                        <i class="fas fa-expand-arrows-alt"></i>
                        <span>${rental.area} м²</span>
                    </div>
                    <div class="detail-item">
                        <i class="fas fa-door-open"></i>
                        <span>${rental.rooms} комн.</span>
                    </div>
                </div>
                
                ${rental.furniture && rental.furniture.length > 0 ? `
                    <div class="furniture-section">
                        <div class="furniture-tags">
                            ${rental.furniture.slice(0, 3).map(item => `
                                <span class="furniture-tag" title="${getFurnitureName(item)}">
                                    ${getFurnitureIcon(item)}
                                </span>
                            `).join('')}
                            ${rental.furniture.length > 3 ? `<span class="furniture-tag">+${rental.furniture.length - 3}</span>` : ''}
                        </div>
                    </div>
                ` : ''}
                
                <div class="property-actions">
                    <button class="btn-primary" onclick="addToCart(${rental.id})">В корзину</button>
                    <button class="btn-danger" onclick="removeFromFavorites(${rental.id})">Удалить</button>
                </div>
            </div>
        </div>
    `).join('');
}

// Оформление заказа
async function checkout() {
    if (!currentUser) {
        showNotification('Для оформления заказа необходимо авторизоваться', 'error');
        toggleAuth();
        return;
    }
    
    if (cart.length === 0) {
        showNotification('Корзина пуста', 'error');
        return;
    }

    showPaymentModal();
}

function showPaymentModal() {
    const totalPrice = cart.reduce((sum, item) => sum + item.price, 0);
    
    const paymentModal = document.createElement('div');
    paymentModal.className = 'modal active';
    paymentModal.id = 'payment-modal';
    paymentModal.innerHTML = `
        <div class="modal-content payment-modal-content">
            <span class="close" onclick="closePaymentModal()">&times;</span>
            <div class="payment-steps">
                <div class="step active" data-step="1">
                    <i class="fas fa-shopping-cart"></i>
                    <span>Корзина</span>
                </div>
                <div class="step-divider"></div>
                <div class="step" data-step="2">
                    <i class="fas fa-credit-card"></i>
                    <span>Оплата</span>
                </div>
                <div class="step-divider"></div>
                <div class="step" data-step="3">
                    <i class="fas fa-check"></i>
                    <span>Готово</span>
                </div>
            </div>
            
            <div class="payment-step-content" id="step-1-content">
                <h3>Ваш заказ</h3>
                <div class="order-summary">
                    ${cart.map(item => `
                        <div class="order-item">
                            <span>${item.title}</span>
                            <span>${formatPrice(item.price, item.type)}</span>
                        </div>
                    `).join('')}
                    <div class="order-total">
                        <strong>Итого: ${totalPrice.toLocaleString()} руб.</strong>
                    </div>
                </div>
                <button class="btn-primary" onclick="goToPaymentStep(2)">Продолжить</button>
            </div>
            
            <div class="payment-step-content" id="step-2-content" style="display:none;">
                <h3>Способ оплаты</h3>
                <div class="payment-methods">
                    <label class="payment-method">
                        <input type="radio" name="paymentMethod" value="card" checked>
                        <span>💳 Банковская карта</span>
                    </label>
                </div>
                
                <div class="payment-form" id="card-payment-form">
                    <div class="form-group">
                        <label>Номер карты</label>
                        <input type="text" placeholder="0000 0000 0000 0000" maxlength="19" class="card-input">
                    </div>
                    <div class="form-row">
                        <div class="form-group">
                            <label>Срок действия</label>
                            <input type="text" placeholder="ММ/ГГ" maxlength="5" class="card-date">
                        </div>
                        <div class="form-group">
                            <label>CVV</label>
                            <input type="text" placeholder="000" maxlength="3" class="card-cvv">
                        </div>
                    </div>
                    <div class="form-group">
                        <label>Имя владельца</label>
                        <input type="text" placeholder="IVAN IVANOV" class="card-name">
                    </div>
                </div>
                
                <div class="payment-actions">
                    <button class="btn-secondary" onclick="goToPaymentStep(1)">Назад</button>
                    <button class="btn-primary btn-pay" onclick="processPayment()">
                        💳 Оплатить ${totalPrice.toLocaleString()} руб.
                    </button>
                </div>
                
                <div class="payment-security">
                    <i class="fas fa-lock"></i>
                    <span>Ваши данные защищены SSL-шифрованием</span>
                </div>
            </div>
            
            <div class="payment-step-content" id="step-3-content" style="display:none;">
                <div class="payment-success">
                    <i class="fas fa-check-circle"></i>
                    <h3>Оплата успешно выполнена!</h3>
                    <p>Спасибо за ваш заказ. Чек отправлен на вашу почту.</p>
                    <button class="btn-primary" onclick="closePaymentModal()">Закрыть</button>
                </div>
            </div>
        </div>
    `;
    
    document.body.appendChild(paymentModal);
    
    // Обработчики для форматирования ввода карты
    setTimeout(() => {
        const cardInput = document.querySelector('.card-input');
        if (cardInput) {
            cardInput.addEventListener('input', function(e) {
                let value = e.target.value.replace(/\s+/g, '').replace(/[^0-9]/gi, '');
                let parts = [];
                for (let i = 0; i < value.length; i += 4) {
                    parts.push(value.substring(i, i + 4));
                }
                e.target.value = parts.join(' ');
            });
        }
        
        const cardDate = document.querySelector('.card-date');
        if (cardDate) {
            cardDate.addEventListener('input', function(e) {
                let value = e.target.value.replace(/\D/g, '');
                if (value.length >= 2) {
                    e.target.value = value.substring(0, 2) + '/' + value.substring(2, 4);
                } else {
                    e.target.value = value;
                }
            });
        }
    }, 100);
}

function goToPaymentStep(step) {
    // Обновляем шаги
    document.querySelectorAll('.step').forEach(s => s.classList.remove('active'));
    document.querySelector(`.step[data-step="${step}"]`).classList.add('active');
    
    // Обновляем контент
    document.querySelectorAll('.payment-step-content').forEach(c => c.style.display = 'none');
    document.getElementById(`step-${step}-content`).style.display = 'block';
}

function closePaymentModal() {
    const modal = document.getElementById('payment-modal');
    if (modal) {
        modal.remove();
    }
}

async function processPayment() {
    const totalPrice = cart.reduce((sum, item) => sum + item.price, 0);
    
    const payButton = document.querySelector('.btn-pay');
    if (payButton) {
        payButton.innerHTML = '<i class="fas fa-spinner fa-spin"></i> Обработка...';
        payButton.disabled = true;
    }

    try {
        await new Promise(resolve => setTimeout(resolve, 2000));
        
        const result = await apiRequest('/orders', {
            method: 'POST',
            body: {
                cartItems: cart,
                totalPrice: totalPrice,
                paymentMethod: 'card',
                userEmail: currentUser.email
            }
        });

        if (result.success) {
            goToPaymentStep(3);
            
            cart = [];
            localStorage.setItem('cart', JSON.stringify(cart));
            updateCartCount();
            updateCartDisplay();
            
            showNotification(`Оплата прошла успешно! Номер заказа: ${result.orderNumber}`, 'success');
        } else {
            throw new Error('Ошибка при обработке платежа');
        }
        
    } catch (error) {
        showNotification(error.message, 'error');
        if (payButton) {
            payButton.innerHTML = `💳 Оплатить ${totalPrice.toLocaleString()} руб.`;
            payButton.disabled = false;
        }
    }
}

// Вспомогательные функции
function getPropertyTypeName(type) {
    const types = {
        'apartment': 'Квартира',
        'studio': 'Студия',
        'house': 'Дом',
        'hotel': 'Гостиница'
    };
    return types[type] || type;
}

function getFurnitureName(furniture) {
    const furnitureNames = {
        'bed': 'Кровать',
        'sofa': 'Диван',
        'table': 'Стол',
        'chair': 'Стулья',
        'wardrobe': 'Шкаф',
        'tv': 'Телевизор',
        'fridge': 'Холодильник',
        'washer': 'Стиральная машина',
        'oven': 'Духовка',
        'microwave': 'Микроволновка',
        'ac': 'Кондиционер',
        'heating': 'Отопление'
    };
    return furnitureNames[furniture] || furniture;
}

function getFurnitureIcon(furniture) {
    const furnitureIcons = {
        'bed': '🛏️',
        'sofa': '🛋️',
        'table': '🪑',
        'chair': '💺',
        'wardrobe': '👔',
        'tv': '📺',
        'fridge': '❄️',
        'washer': '🧼',
        'oven': '🔥',
        'microwave': '⚡',
        'ac': '🌬️',
        'heating': '🔥'
    };
    return furnitureIcons[furniture] || '📦';
}

function getContactPhone(rental) {
    const demoPhones = [
        '+7 (985) 123-45-67',
        '+7 (916) 234-56-78', 
        '+7 (903) 345-67-89',
        '+7 (926) 456-78-90',
        '+7 (925) 567-89-01',
        '+7 (495) 123-45-67'
    ];
    return demoPhones[rental.id % demoPhones.length] || '+7 (XXX) XXX-XX-XX';
}

function getContactEmail(rental) {
    const demoEmails = [
        'ivanov@example.com',
        'petrov@example.com',
        'sidorova@example.com',
        'smirnov@example.com',
        'kuznetsova@example.com'
    ];
    return rental.owner_email || demoEmails[rental.id % demoEmails.length];
}