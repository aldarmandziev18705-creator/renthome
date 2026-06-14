// server/app.js
const express = require('express');
const cors = require('cors');
const path = require('path');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const nodemailer = require('nodemailer');
const db = require('./database');

const app = express();
const PORT = process.env.PORT || 3000;
const JWT_SECRET = process.env.JWT_SECRET || 'your-secret-key-change-in-production';

// Альтернативная настройка почтового транспорта
const transporter = nodemailer.createTransport({
    host: 'smtp.gmail.com',
    port: 587,
    secure: false,
    auth: {
        user: 'aldarmandziev18705@gmail.com',
        pass: 'wley rvbn thgi ssne'
    },
    tls: {
        rejectUnauthorized: false
    }
});

// Функция для форматирования цены
function formatPrice(price, type) {
    if (type === 'hotel') {
        return `${parseInt(price).toLocaleString('ru-RU')} руб./сутки`;
    } else {
        return `${parseInt(price).toLocaleString('ru-RU')} руб./мес`;
    }
}

// Middleware
app.use(cors());
app.use(express.json());
app.use(express.static(path.join(__dirname, '../public')));

// Middleware для проверки JWT токена
const authenticateToken = (req, res, next) => {
    const authHeader = req.headers['authorization'];
    const token = authHeader && authHeader.split(' ')[1];

    if (!token) {
        return res.status(401).json({ error: 'Токен доступа отсутствует' });
    }

    jwt.verify(token, JWT_SECRET, (err, user) => {
        if (err) {
            return res.status(403).json({ error: 'Недействительный токен' });
        }
        req.user = user;
        next();
    });
};

// Middleware для проверки прав администратора
const requireAdmin = (req, res, next) => {
    if (req.user.role !== 'admin') {
        return res.status(403).json({ error: 'Требуются права администратора' });
    }
    next();
};

// Упрощенная функция для отправки чека на почту
async function sendReceiptEmail(userEmail, orderData, cartItems) {
    try {
        const itemsList = cartItems.map(item => 
            `• ${item.title} - ${formatPrice(item.price, item.type)}`
        ).join('\n');

        const totalPrice = cartItems.reduce((sum, item) => sum + item.price, 0);

        const mailOptions = {
            from: 'aldarmandziev18705@gmail.com',
            to: userEmail,
            subject: `Чек заказа №${orderData.orderNumber} - RentHome`,
            text: `
RentHome - Сервис аренды жилья

Ваш заказ успешно оплачен!
Спасибо за использование нашего сервиса.

Детали заказа:
• Номер заказа: ${orderData.orderNumber}
• Дата заказа: ${new Date().toLocaleString('ru-RU')}
• Способ оплаты: ${orderData.paymentMethod === 'card' ? 'Банковская карта' : orderData.paymentMethod}

Арендованные объекты:
${itemsList}

Итого: ${formatPrice(totalPrice, 'apartment')}

С уважением,
Команда RentHome
            `
        };

        console.log('📧 Попытка отправки письма на:', userEmail);
        const result = await transporter.sendMail(mailOptions);
        console.log('✅ Чек отправлен на почту:', userEmail);
        return result;
    } catch (error) {
        console.error('❌ Ошибка при отправке чека:', error.message);
        // Не выбрасываем ошибку, чтобы не прерывать процесс заказа
        return null;
    }
}

// Проверка подключения к почтовому серверу
async function testEmailConnection() {
    try {
        await transporter.verify();
        console.log('✅ Подключение к почтовому серверу установлено');
        return true;
    } catch (error) {
        console.error('❌ Ошибка подключения к почтовому серверу:', error.message);
        return false;
    }
}

// Тестовый маршрут для проверки почты
app.get('/api/test-email', async (req, res) => {
    try {
        const testResult = await testEmailConnection();
        if (testResult) {
            res.json({ success: true, message: 'Почтовый сервер доступен' });
        } else {
            res.json({ success: false, message: 'Почтовый сервер недоступен' });
        }
    } catch (error) {
        res.status(500).json({ success: false, message: error.message });
    }
});

// API маршруты для аутентификации

// Регистрация
app.post('/api/register', async (req, res) => {
    try {
        const { name, email, password } = req.body;

        if (!name || !email || !password) {
            return res.status(400).json({ error: 'Все поля обязательны для заполнения' });
        }

        if (password.length < 6) {
            return res.status(400).json({ error: 'Пароль должен содержать минимум 6 символов' });
        }

        // Проверка существующего пользователя
        db.get('SELECT id FROM users WHERE email = ?', [email], async (err, row) => {
            if (err) {
                console.error('Ошибка при проверке пользователя:', err);
                return res.status(500).json({ error: 'Ошибка сервера' });
            }

            if (row) {
                return res.status(400).json({ error: 'Пользователь с таким email уже существует' });
            }

            // Хеширование пароля
            const hashedPassword = await bcrypt.hash(password, 10);

            // Создание пользователя
            db.run(
                'INSERT INTO users (name, email, password, role) VALUES (?, ?, ?, ?)',
                [name, email, hashedPassword, 'user'],
                function(err) {
                    if (err) {
                        console.error('Ошибка при создании пользователя:', err);
                        return res.status(500).json({ error: 'Ошибка при создании пользователя' });
                    }

                    // Генерация JWT токена
                    const token = jwt.sign(
                        { id: this.lastID, email, role: 'user' },
                        JWT_SECRET,
                        { expiresIn: '24h' }
                    );

                    res.status(201).json({
                        message: 'Пользователь успешно зарегистрирован',
                        token,
                        user: {
                            id: this.lastID,
                            name,
                            email,
                            role: 'user'
                        }
                    });
                }
            );
        });
    } catch (error) {
        console.error('Ошибка при регистрации:', error);
        res.status(500).json({ error: 'Ошибка сервера' });
    }
});

// Авторизация
app.post('/api/login', (req, res) => {
    const { email, password } = req.body;

    if (!email || !password) {
        return res.status(400).json({ error: 'Email и пароль обязательны' });
    }

    // Поиск пользователя
    db.get('SELECT * FROM users WHERE email = ?', [email], async (err, row) => {
        if (err) {
            console.error('Ошибка при поиске пользователя:', err);
            return res.status(500).json({ error: 'Ошибка сервера' });
        }

        if (!row) {
            return res.status(401).json({ error: 'Неверный email или пароль' });
        }

        // Проверка пароля
        try {
            const isValidPassword = await bcrypt.compare(password, row.password);
            
            if (!isValidPassword) {
                return res.status(401).json({ error: 'Неверный email или пароль' });
            }

            // Генерация JWT токена
            const token = jwt.sign(
                { id: row.id, email: row.email, role: row.role },
                JWT_SECRET,
                { expiresIn: '24h' }
            );

            res.json({
                message: 'Успешная авторизация',
                token,
                user: {
                    id: row.id,
                    name: row.name,
                    email: row.email,
                    role: row.role
                }
            });
        } catch (error) {
            console.error('Ошибка при проверке пароля:', error);
            res.status(500).json({ error: 'Ошибка сервера' });
        }
    });
});

// Получение данных текущего пользователя
app.get('/api/me', authenticateToken, (req, res) => {
    db.get('SELECT id, name, email, role FROM users WHERE id = ?', [req.user.id], (err, row) => {
        if (err) {
            console.error('Ошибка при получении данных пользователя:', err);
            return res.status(500).json({ error: 'Ошибка сервера' });
        }

        if (!row) {
            return res.status(404).json({ error: 'Пользователь не найден' });
        }

        res.json({ user: row });
    });
});

// API маршруты для объявлений

// Получить все объявления
app.get('/api/rentals', (req, res) => {
    const { 
        type, 
        city, 
        region, 
        minPrice, 
        maxPrice, 
        rooms,
        furniture
    } = req.query;
    
    let query = `
        SELECT r.*, u.name as owner_name 
        FROM rentals r 
        LEFT JOIN users u ON r.owner_id = u.id 
        WHERE r.is_active = 1
    `;
    const params = [];
    
    if (type && type !== 'all') {
        query += ' AND r.type = ?';
        params.push(type);
    }
    
    if (city) {
        query += ' AND r.city LIKE ?';
        params.push(`%${city}%`);
    }
    
    if (region) {
        query += ' AND r.region LIKE ?';
        params.push(`%${region}%`);
    }
    
    if (minPrice) {
        query += ' AND r.price >= ?';
        params.push(minPrice);
    }
    
    if (maxPrice) {
        query += ' AND r.price <= ?';
        params.push(maxPrice);
    }
    
    if (rooms) {
        query += ' AND r.rooms = ?';
        params.push(rooms);
    }
    
    if (furniture) {
        const furnitureItems = Array.isArray(furniture) ? furniture : [furniture];
        furnitureItems.forEach((item, index) => {
            query += ` AND r.furniture LIKE ?`;
            params.push(`%"${item}"%`);
        });
    }
    
    query += ' ORDER BY r.created_at DESC';
    
    db.all(query, params, (err, rows) => {
        if (err) {
            console.error('Ошибка при получении объявлений:', err);
            res.status(500).json({ error: err.message });
            return;
        }
        
        // Парсим JSON данные
        const rentalsWithParsedData = rows.map(rental => {
            try {
                if (rental.furniture) {
                    rental.furniture = JSON.parse(rental.furniture);
                } else {
                    rental.furniture = [];
                }
                if (rental.image_urls) {
                    rental.image_urls = JSON.parse(rental.image_urls);
                } else {
                    rental.image_urls = [];
                }
            } catch (e) {
                console.error('Ошибка парсинга данных:', e);
                rental.furniture = [];
                rental.image_urls = [];
            }
            return rental;
        });
        
        res.json(rentalsWithParsedData);
    });
});

// Получить объявления для админки
app.get('/api/admin/rentals', authenticateToken, requireAdmin, (req, res) => {
    const query = `
        SELECT r.*, u.name as owner_name, u.email as owner_email 
        FROM rentals r 
        LEFT JOIN users u ON r.owner_id = u.id 
        ORDER BY r.created_at DESC
    `;
    
    db.all(query, [], (err, rows) => {
        if (err) {
            console.error('Ошибка при получении объявлений для админки:', err);
            res.status(500).json({ error: err.message });
            return;
        }
        
        // Парсим JSON данные
        const rentalsWithParsedData = rows.map(rental => {
            try {
                if (rental.furniture) {
                    rental.furniture = JSON.parse(rental.furniture);
                } else {
                    rental.furniture = [];
                }
                if (rental.image_urls) {
                    rental.image_urls = JSON.parse(rental.image_urls);
                } else {
                    rental.image_urls = [];
                }
            } catch (e) {
                rental.furniture = [];
                rental.image_urls = [];
            }
            return rental;
        });
        
        res.json(rentalsWithParsedData);
    });
});

// Добавить новое объявление
app.post('/api/rentals', authenticateToken, (req, res) => {
    const { 
        title, 
        description, 
        price, 
        area, 
        city,
        region,
        district, 
        rooms, 
        type,
        furniture,
        image_urls,
        latitude, 
        longitude 
    } = req.body;

    if (!title || !price || !city || !region || !type) {
        return res.status(400).json({ error: 'Обязательные поля: название, цена, город, регион, тип' });
    }
    
    const query = `INSERT INTO rentals 
        (title, description, price, area, city, region, district, rooms, type, furniture, image_urls, latitude, longitude, owner_id) 
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`;
    
    const furnitureJson = furniture ? JSON.stringify(furniture) : '[]';
    const imageUrlsJson = image_urls ? JSON.stringify(image_urls) : '[]';
    
    db.run(query, [
        title, description, price, area, city, region, district, rooms, type, furnitureJson, imageUrlsJson,
        latitude, longitude, req.user.id
    ], function(err) {
        if (err) {
            console.error('Ошибка при добавлении объявления:', err);
            res.status(500).json({ error: err.message });
            return;
        }
        
        res.status(201).json({ 
            message: 'Объявление успешно добавлено',
            id: this.lastID
        });
    });
});

// Удалить объявление
app.delete('/api/rentals/:id', authenticateToken, (req, res) => {
    const { id } = req.params;
    
    // Проверка прав доступа
    db.get('SELECT owner_id FROM rentals WHERE id = ?', [id], (err, rental) => {
        if (err) {
            console.error('Ошибка при проверке прав доступа:', err);
            return res.status(500).json({ error: 'Ошибка сервера' });
        }

        if (!rental) {
            return res.status(404).json({ error: 'Объявление не найдено' });
        }

        if (rental.owner_id !== req.user.id && req.user.role !== 'admin') {
            return res.status(403).json({ error: 'Нет прав для удаления этого объявления' });
        }
    
        db.run('DELETE FROM rentals WHERE id = ?', [id], function(err) {
            if (err) {
                console.error('Ошибка при удалении объявления:', err);
                res.status(500).json({ error: err.message });
                return;
            }
            res.json({ message: 'Объявление успешно удалено' });
        });
    });
});

// API маршруты для соискателей
app.get('/api/applicants', authenticateToken, requireAdmin, (req, res) => {
    const { district, maxBudget, minRooms, employmentType } = req.query;
    
    let query = `
        SELECT id, full_name, email, phone, desired_district, max_budget, min_rooms, 
               desired_area, employment_type, created_at 
        FROM applicants WHERE 1=1
    `;
    const params = [];
    
    if (district) {
        query += ' AND desired_district LIKE ?';
        params.push(`%${district}%`);
    }
    
    if (maxBudget) {
        query += ' AND max_budget <= ?';
        params.push(maxBudget);
    }
    
    if (minRooms) {
        query += ' AND min_rooms >= ?';
        params.push(minRooms);
    }
    
    if (employmentType) {
        query += ' AND employment_type = ?';
        params.push(employmentType);
    }
    
    query += ' ORDER BY created_at DESC';
    
    db.all(query, params, (err, rows) => {
        if (err) {
            console.error('Ошибка при получении соискателей:', err);
            res.status(500).json({ error: err.message });
            return;
        }
        
        res.json(rows);
    });
});

// Получить контакты соискателя
app.get('/api/applicants/:id/contacts', authenticateToken, requireAdmin, (req, res) => {
    const { id } = req.params;
    
    db.get('SELECT id, full_name, phone, email FROM applicants WHERE id = ?', [id], (err, row) => {
        if (err) {
            console.error('Ошибка при получении контактов соискателя:', err);
            res.status(500).json({ error: err.message });
            return;
        }
        
        if (!row) {
            res.status(404).json({ error: 'Соискатель не найден' });
            return;
        }
        
        res.json(row);
    });
});

// Добавить соискателя
app.post('/api/applicants', authenticateToken, requireAdmin, (req, res) => {
    const { 
        full_name, 
        email, 
        phone, 
        desired_district, 
        max_budget, 
        min_rooms, 
        desired_area, 
        employment_type
    } = req.body;

    if (!full_name || !email) {
        return res.status(400).json({ error: 'ФИО и email обязательны' });
    }
    
    const query = `INSERT INTO applicants 
        (full_name, email, phone, desired_district, max_budget, min_rooms, desired_area, employment_type) 
        VALUES (?, ?, ?, ?, ?, ?, ?, ?)`;
    
    db.run(query, [
        full_name, email, phone, desired_district, max_budget, min_rooms, desired_area, employment_type
    ], function(err) {
        if (err) {
            console.error('Ошибка при добавлении соискателя:', err);
            res.status(500).json({ error: err.message });
            return;
        }
        res.json({ 
            id: this.lastID, 
            message: 'Анкета соискателя успешно добавлена' 
        });
    });
});

// Удалить соискателя
app.delete('/api/applicants/:id', authenticateToken, requireAdmin, (req, res) => {
    const { id } = req.params;
    
    db.run('DELETE FROM applicants WHERE id = ?', [id], function(err) {
        if (err) {
            console.error('Ошибка при удалении соискателя:', err);
            res.status(500).json({ error: err.message });
            return;
        }
        res.json({ message: 'Соискатель успешно удален' });
    });
});

// Статистика для админки
app.get('/api/admin/stats', authenticateToken, requireAdmin, (req, res) => {
    const stats = {};
    
    const queries = [
        { key: 'totalRentals', query: 'SELECT COUNT(*) as count FROM rentals WHERE is_active = 1' },
        { key: 'totalUsers', query: 'SELECT COUNT(*) as count FROM users' },
        { key: 'totalApplicants', query: 'SELECT COUNT(*) as count FROM applicants' }
    ];
    
    let completed = 0;
    
    queries.forEach(({ key, query }) => {
        db.get(query, [], (err, row) => {
            if (err) {
                console.error(`Ошибка при получении статистики ${key}:`, err);
                stats[key] = 0;
            } else {
                stats[key] = row.count;
            }
            
            completed++;
            if (completed === queries.length) {
                res.json(stats);
            }
        });
    });
});

// Получить всех пользователей для админки
app.get('/api/admin/users', authenticateToken, requireAdmin, (req, res) => {
    db.all('SELECT id, name, email, role, created_at FROM users ORDER BY created_at DESC', [], (err, rows) => {
        if (err) {
            console.error('Ошибка при получении пользователей:', err);
            res.status(500).json({ error: err.message });
            return;
        }
        
        res.json(rows);
    });
});

// Оформление заказа - УПРОЩЕННАЯ ВЕРСИЯ
app.post('/api/orders', authenticateToken, async (req, res) => {
    const { cartItems, totalPrice, paymentMethod, userEmail } = req.body;

    if (!cartItems || !Array.isArray(cartItems) || cartItems.length === 0) {
        return res.status(400).json({ error: 'Корзина пуста' });
    }

    const orderNumber = 'ORD-' + Date.now();

    try {
        // Сохраняем заказ в базу данных
        const query = `INSERT INTO orders (user_id, order_number, total_price, payment_method, status) 
                      VALUES (?, ?, ?, ?, ?)`;
        
        db.run(query, [
            req.user.id,
            orderNumber,
            totalPrice,
            paymentMethod,
            'completed'
        ], async function(err) {
            if (err) {
                console.error('Ошибка при сохранении заказа:', err);
                return res.status(500).json({ error: 'Ошибка при сохранении заказа' });
            }
            
            const orderId = this.lastID;
            
            // Сохраняем items заказа
            const itemQuery = `INSERT INTO order_items (order_id, rental_id, title, price, type, city, district) 
                             VALUES (?, ?, ?, ?, ?, ?, ?)`;
            
            let itemsCompleted = 0;
            
            cartItems.forEach(item => {
                db.run(itemQuery, [
                    orderId,
                    item.id,
                    item.title,
                    item.price,
                    item.type,
                    item.city,
                    item.district || ''
                ], (err) => {
                    if (err) {
                        console.error('Ошибка при сохранении item заказа:', err);
                    }
                    
                    itemsCompleted++;
                    if (itemsCompleted === cartItems.length) {
                        // Пытаемся отправить чек на почту (асинхронно, не блокируем ответ)
                        sendReceiptEmail(userEmail, { orderNumber, totalPrice, paymentMethod }, cartItems)
                            .then(() => {
                                console.log('✅ Чек успешно отправлен');
                            })
                            .catch((emailError) => {
                                console.log('⚠️ Чек не отправлен, но заказ сохранен');
                            });
                        
                        // Всегда возвращаем успех, так как заказ сохранен
                        res.json({
                            success: true,
                            orderNumber,
                            message: 'Оплата прошла успешно! Заказ сохранен.'
                        });
                    }
                });
            });
        });

    } catch (error) {
        console.error('❌ Ошибка при оформлении заказа:', error);
        res.status(500).json({ 
            success: false,
            error: `Ошибка при обработке заказа: ${error.message}` 
        });
    }
});

// Главная страница
app.get('/', (req, res) => {
    res.sendFile(path.join(__dirname, '../public', 'index.html'));
});

// Запуск сервера с проверкой почты
app.listen(PORT, async () => {
    console.log(`🚀 Сервер запущен на http://localhost:${PORT}`);
    
    // Проверяем подключение к почтовому серверу при запуске
    await testEmailConnection();
});