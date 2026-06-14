// server/database.js
const sqlite3 = require('sqlite3').verbose();
const path = require('path');
const fs = require('fs');
const bcrypt = require('bcryptjs');

const dbPath = path.join(__dirname, 'database', 'rental.db');
const dbDir = path.dirname(dbPath);

if (!fs.existsSync(dbDir)) {
    fs.mkdirSync(dbDir, { recursive: true });
}

const db = new sqlite3.Database(dbPath, (err) => {
    if (err) {
        console.error('❌ Ошибка при подключении к базе данных:', err.message);
    } else {
        console.log('✅ Подключение к SQLite базе данных установлено');
        console.log('📁 Путь к базе данных:', dbPath);
        initializeDatabase();
    }
});

function initializeDatabase() {
    console.log('🔄 Начинаем инициализацию базы данных...');
    
    // Таблица пользователей
    db.run(`CREATE TABLE IF NOT EXISTS users (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        name TEXT NOT NULL,
        email TEXT UNIQUE NOT NULL,
        password TEXT NOT NULL,
        phone TEXT,
        role TEXT DEFAULT 'user',
        created_at DATETIME DEFAULT CURRENT_TIMESTAMP
    )`, function(err) {
        if (err) {
            console.error('❌ Ошибка при создании таблицы users:', err);
            return;
        }
        console.log('✅ Таблица users создана/проверена');
        createRentalsTable();
    });
}

function createRentalsTable() {
    db.run(`CREATE TABLE IF NOT EXISTS rentals (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        title TEXT NOT NULL,
        description TEXT,
        price INTEGER NOT NULL,
        area REAL,
        city TEXT NOT NULL,
        region TEXT NOT NULL,
        district TEXT,
        rooms INTEGER,
        type TEXT NOT NULL,
        furniture TEXT,
        image_urls TEXT,
        latitude REAL,
        longitude REAL,
        owner_id INTEGER NOT NULL,
        is_active BOOLEAN DEFAULT 1,
        created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
        FOREIGN KEY (owner_id) REFERENCES users (id)
    )`, function(err) {
        if (err) {
            console.error('❌ Ошибка при создании таблицы rentals:', err);
            return;
        }
        console.log('✅ Таблица rentals создана/проверена');
        createApplicantsTable();
    });
}

function createApplicantsTable() {
    db.run(`CREATE TABLE IF NOT EXISTS applicants (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        full_name TEXT NOT NULL,
        email TEXT NOT NULL,
        phone TEXT,
        desired_district TEXT,
        max_budget INTEGER,
        min_rooms INTEGER,
        desired_area REAL,
        employment_type TEXT,
        has_children BOOLEAN DEFAULT 0,
        has_pets BOOLEAN DEFAULT 0,
        special_requirements TEXT,
        desired_type TEXT,
        rental_period TEXT,
        created_at DATETIME DEFAULT CURRENT_TIMESTAMP
    )`, function(err) {
        if (err) {
            console.error('❌ Ошибка при создании таблицы applicants:', err);
            return;
        }
        console.log('✅ Таблица applicants создана/проверена');
        createOrdersTable();
    });
}

function createOrdersTable() {
    db.run(`CREATE TABLE IF NOT EXISTS orders (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        user_id INTEGER NOT NULL,
        order_number TEXT UNIQUE NOT NULL,
        total_price INTEGER NOT NULL,
        payment_method TEXT NOT NULL,
        status TEXT DEFAULT 'pending',
        created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
        FOREIGN KEY (user_id) REFERENCES users (id)
    )`, function(err) {
        if (err) {
            console.error('❌ Ошибка при создании таблицы orders:', err);
            return;
        }
        console.log('✅ Таблица orders создана/проверена');
        createOrderItemsTable();
    });
}

function createOrderItemsTable() {
    db.run(`CREATE TABLE IF NOT EXISTS order_items (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        order_id INTEGER NOT NULL,
        rental_id INTEGER NOT NULL,
        title TEXT NOT NULL,
        price INTEGER NOT NULL,
        type TEXT NOT NULL,
        city TEXT NOT NULL,
        district TEXT,
        created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
        FOREIGN KEY (order_id) REFERENCES orders (id),
        FOREIGN KEY (rental_id) REFERENCES rentals (id)
    )`, function(err) {
        if (err) {
            console.error('❌ Ошибка при создании таблицы order_items:', err);
            return;
        }
        console.log('✅ Таблица order_items создана/проверена');
        createAdminUser();
    });
}

// В функции createAdminUser добавим больше тестовых пользователей
function createAdminUser() {
    const adminPassword = 'admin123';
    
    bcrypt.hash(adminPassword, 10, (err, hashedPassword) => {
        if (err) {
            console.error('❌ Ошибка при хешировании пароля администратора:', err);
            return;
        }
        
        // Создаем администратора
        db.run(`INSERT OR IGNORE INTO users (name, email, password, role) 
                VALUES (?, ?, ?, ?)`, 
            ['Администратор', 'admin@example.com', hashedPassword, 'admin'], 
            function(err) {
                if (err) {
                    console.error('❌ Ошибка при создании администратора:', err);
                } else if (this.changes > 0) {
                    console.log('✅ Администратор создан: admin@example.com / admin123');
                } else {
                    console.log('✅ Администратор уже существует');
                }
                
                // Создаем тестовых пользователей-владельцев
                createTestUsers();
            }
        );
    });
}

function createTestUsers() {
    const testUsers = [
        { name: 'Иван Иванов', email: 'ivanov@example.com', password: 'password123' },
        { name: 'Мария Петрова', email: 'petrova@example.com', password: 'password123' },
        { name: 'Алексей Сидоров', email: 'sidorov@example.com', password: 'password123' },
        { name: 'Елена Смирнова', email: 'smirnova@example.com', password: 'password123' }
    ];
    
    let completed = 0;
    
    testUsers.forEach(user => {
        bcrypt.hash(user.password, 10, (err, hashedPassword) => {
            if (err) {
                console.error(`❌ Ошибка при хешировании пароля для ${user.email}:`, err);
                return;
            }
            
            db.run(`INSERT OR IGNORE INTO users (name, email, password, role) 
                    VALUES (?, ?, ?, ?)`, 
                [user.name, user.email, hashedPassword, 'user'], 
                function(err) {
                    if (err) {
                        console.error(`❌ Ошибка при создании пользователя ${user.email}:`, err);
                    } else if (this.changes > 0) {
                        console.log(`✅ Пользователь создан: ${user.email}`);
                    }
                    
                    completed++;
                    if (completed === testUsers.length) {
                        addSampleData();
                    }
                }
            );
        });
    });
}

function addSampleData() {
    db.get("SELECT COUNT(*) as count FROM rentals", (err, row) => {
        if (err) {
            console.error('❌ Ошибка при проверке тестовых данных:', err);
            return;
        }
        
        if (row.count === 0) {
            console.log("🔄 Добавляем тестовые данные...");
            insertSampleData();
        } else {
            console.log("✅ Тестовые данные уже существуют");
        }
    });
}

function insertSampleData() {
    db.get("SELECT id FROM users WHERE email = 'admin@example.com'", (err, admin) => {
        if (err || !admin) {
            console.error('❌ Не удалось найти администратора для создания тестовых данных');
            return;
        }
        
        const sampleRentals = [
            {
                title: 'Современная квартира в центре Москвы',
                description: 'Просторная двухкомнатная квартира с панорамными окнами и видом на город. Современный ремонт, кухня-гостиная, санузел с джакузи. Рядом метро, парки и вся инфраструктура.',
                price: 85000,
                area: 75,
                city: 'Москва',
                region: 'Центральный федеральный округ',
                district: 'Пресненский',
                rooms: 2,
                type: 'apartment',
                furniture: JSON.stringify(['bed', 'sofa', 'table', 'chair', 'wardrobe', 'tv', 'fridge', 'washer', 'ac', 'heating']),
                image_urls: JSON.stringify([
                    'https://images.unsplash.com/photo-1502672260266-1c1ef2d93688?w=800',
                    'https://images.unsplash.com/photo-1560448204-e02f11c3d0e2?w=800',
                    'https://images.unsplash.com/photo-1586105251261-72a756497a11?w=800'
                ]),
                latitude: 55.7558,
                longitude: 37.6176,
                owner_id: admin.id
            },
            {
                title: 'Уютная студия в новостройке',
                description: 'Светлая студия с французскими окнами, современной кухней и стильным ремонтом. Идеально для одного человека или пары.',
                price: 45000,
                area: 38,
                city: 'Москва',
                region: 'Центральный федеральный округ',
                district: 'Хамовники',
                rooms: 1,
                type: 'studio',
                furniture: JSON.stringify(['bed', 'table', 'chair', 'wardrobe', 'fridge', 'ac', 'tv']),
                image_urls: JSON.stringify([
                    'https://images.unsplash.com/photo-1536376072261-38c75010e6c9?w=800',
                    'https://images.unsplash.com/photo-1595526114035-0d45ed16cfbf?w=800',
                    'https://images.unsplash.com/photo-1585412727339-54e4bae3bbf9?w=800'
                ]),
                latitude: 55.7312,
                longitude: 37.5923,
                owner_id: admin.id
            },
            {
                title: 'Комфортабельный номер в бутик-отеле',
                description: 'Элегантный номер в дизайнерском отеле с ежедневной уборкой и завтраком. Высокоскоростной Wi-Fi, Smart TV, мини-бар.',
                price: 4500,
                area: 28,
                city: 'Санкт-Петербург',
                region: 'Северо-Западный федеральный округ',
                district: 'Центральный',
                rooms: 1,
                type: 'hotel',
                furniture: JSON.stringify(['bed', 'table', 'chair', 'wardrobe', 'tv', 'fridge', 'ac', 'heating']),
                image_urls: JSON.stringify([
                    'https://images.unsplash.com/photo-1590490360182-c33d57733427?w=800',
                    'https://images.unsplash.com/photo-1566665797739-1674de7a421a?w=800',
                    'https://images.unsplash.com/photo-1587985064135-0366536eab42?w=800'
                ]),
                latitude: 59.9343,
                longitude: 30.3351,
                owner_id: admin.id
            },
            {
                title: 'Загородный дом с садом и баней',
                description: 'Просторный двухэтажный дом на охраняемой территории. Большая гостиная с камином, современная кухня, 4 спальни, собственная баня.',
                price: 120000,
                area: 180,
                city: 'Московская область',
                region: 'Центральный федеральный округ',
                district: 'Рублево-Успенское шоссе',
                rooms: 4,
                type: 'house',
                furniture: JSON.stringify(['bed', 'sofa', 'table', 'chair', 'wardrobe', 'tv', 'fridge', 'washer', 'oven', 'ac', 'heating']),
                image_urls: JSON.stringify([
                    'https://images.unsplash.com/photo-1564013799919-ab600027ffc6?w=800',
                    'https://images.unsplash.com/photo-1568605114967-8130f3a36994?w=800',
                    'https://images.unsplash.com/photo-1583608205776-bfd35f0d9f83?w=800'
                ]),
                latitude: 55.7272,
                longitude: 37.4522,
                owner_id: admin.id
            },
            {
                title: 'Апартаменты бизнес-класса',
                description: 'Просторные апартаменты с отделкой премиум-класса. Панорамные окна с видом на Москва-Сити, кухня с техникой Miele.',
                price: 150000,
                area: 95,
                city: 'Москва',
                region: 'Центральный федеральный округ',
                district: 'Деловой центр',
                rooms: 3,
                type: 'apartment',
                furniture: JSON.stringify(['bed', 'sofa', 'table', 'chair', 'wardrobe', 'tv', 'fridge', 'washer', 'oven', 'ac', 'heating']),
                image_urls: JSON.stringify([
                    'https://images.unsplash.com/photo-1600596542815-ffad4c1539a9?w=800',
                    'https://images.unsplash.com/photo-1600585154340-be6161a56a0c?w=800',
                    'https://images.unsplash.com/photo-1600607687939-ce8a6c25118c?w=800'
                ]),
                latitude: 55.7495,
                longitude: 37.5394,
                owner_id: admin.id
            },
            {
                title: 'Студия с ремонтом у метро',
                description: 'Уютная студия с современным ремонтом в 5 минутах от метро. Вся необходимая мебель и техника.',
                price: 32000,
                area: 32,
                city: 'Москва',
                region: 'Центральный федеральный округ',
                district: 'Южное Бутово',
                rooms: 1,
                type: 'studio',
                furniture: JSON.stringify(['bed', 'table', 'chair', 'wardrobe', 'fridge', 'tv', 'washer']),
                image_urls: JSON.stringify([
                    'https://images.unsplash.com/photo-1560185007-5f0bb1866cab?w=800',
                    'https://images.unsplash.com/photo-1560185008-b033106af5c3?w=800',
                    'https://images.unsplash.com/photo-1560185127-6ed189bf02f4?w=800'
                ]),
                latitude: 55.5412,
                longitude: 37.5318,
                owner_id: admin.id
            }
        ];
        
        let completed = 0;
        sampleRentals.forEach(rental => {
            const query = `INSERT INTO rentals 
                (title, description, price, area, city, region, district, rooms, type, furniture, image_urls, latitude, longitude, owner_id) 
                VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`;
                
            db.run(query, [
                rental.title, rental.description, rental.price, rental.area, 
                rental.city, rental.region, rental.district, rental.rooms, 
                rental.type, rental.furniture, rental.image_urls, rental.latitude, rental.longitude, rental.owner_id
            ], function(err) {
                if (err) {
                    console.error(`❌ Ошибка при добавлении "${rental.title}":`, err);
                } else {
                    console.log(`✅ Добавлено: "${rental.title}"`);
                }
                
                completed++;
                if (completed === sampleRentals.length) {
                    addSampleApplicants();
                }
            });
        });
    });
}

function addSampleApplicants() {
    console.log("🔄 Добавляем тестовых соискателей...");
    
    const sampleApplicants = [
        {
            full_name: 'Иванова Анна Сергеевна',
            email: 'anna@example.com',
            phone: '+7 (999) 123-45-67',
            desired_district: 'Центральный, Тверской',
            max_budget: 40000,
            min_rooms: 1,
            desired_area: 35,
            employment_type: 'Наёмная работа'
        },
        {
            full_name: 'Петров Дмитрий Владимирович',
            email: 'dmitry@example.com',
            phone: '+7 (999) 234-56-78',
            desired_district: 'Любой',
            max_budget: 50000,
            min_rooms: 2,
            desired_area: 50,
            employment_type: 'Самозанятый'
        }
    ];
    
    let completed = 0;
    sampleApplicants.forEach(applicant => {
        const query = `INSERT INTO applicants 
            (full_name, email, phone, desired_district, max_budget, min_rooms, desired_area, employment_type) 
            VALUES (?, ?, ?, ?, ?, ?, ?, ?)`;
            
        db.run(query, [
            applicant.full_name, applicant.email, applicant.phone, applicant.desired_district,
            applicant.max_budget, applicant.min_rooms, applicant.desired_area, applicant.employment_type
        ], function(err) {
            if (err) {
                console.error(`❌ Ошибка при добавлении соискателя "${applicant.full_name}":`, err);
            } else {
                console.log(`✅ Добавлен соискатель: "${applicant.full_name}"`);
            }
            
            completed++;
            if (completed === sampleApplicants.length) {
                console.log("🎉 Инициализация базы данных завершена!");
            }
        });
    });
}

module.exports = db;