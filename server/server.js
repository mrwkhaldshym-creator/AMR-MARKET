const express = require('express');
const mysql = require('mysql2/promise');
const cors = require('cors');

const app = express();
app.use(express.json());
app.use(cors());

const dbConfig = {
  host: process.env.DB_HOST || 'localhost',
  user: process.env.DB_USER || 'root',
  password: process.env.DB_PASSWORD || '',
  database: process.env.DB_NAME || 'amr_market',
  port: process.env.DB_PORT || 3306,
};

let db;

async function connectDB() {
  try {
    db = await mysql.createConnection(dbConfig);
    console.log('تم الاتصال بقاعدة البيانات');
    await createTables();
  } catch (err) {
    console.error('خطأ في الاتصال:', err.message);
  }
}

async function createTables() {
  await db.execute(`
    CREATE TABLE IF NOT EXISTS users (
      id INT AUTO_INCREMENT PRIMARY KEY,
      phone VARCHAR(20) UNIQUE NOT NULL,
      name VARCHAR(100),
      role ENUM('customer','merchant','marketer','delivery','admin') DEFAULT 'customer',
      otp VARCHAR(6),
      otp_expires_at DATETIME,
      is_verified BOOLEAN DEFAULT FALSE,
      wallet_yer DECIMAL(15,2) DEFAULT 0,
      wallet_sar DECIMAL(15,2) DEFAULT 0,
      created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
    )
  `);

  await db.execute(`
    CREATE TABLE IF NOT EXISTS stores (
      id INT AUTO_INCREMENT PRIMARY KEY,
      owner_id INT NOT NULL,
      name VARCHAR(150) NOT NULL,
      slug VARCHAR(150) UNIQUE,
      description TEXT,
      logo_url VARCHAR(255),
      is_verified BOOLEAN DEFAULT FALSE,
      is_active BOOLEAN DEFAULT TRUE,
      created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
      FOREIGN KEY (owner_id) REFERENCES users(id)
    )
  `);

  await db.execute(`
    CREATE TABLE IF NOT EXISTS products (
      id INT AUTO_INCREMENT PRIMARY KEY,
      store_id INT NOT NULL,
      name VARCHAR(200) NOT NULL,
      description TEXT,
      price DECIMAL(15,2) NOT NULL,
      currency ENUM('YER','SAR') DEFAULT 'YER',
      stock INT DEFAULT 0,
      image_url VARCHAR(255),
      category VARCHAR(100),
      is_active BOOLEAN DEFAULT TRUE,
      created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
      FOREIGN KEY (store_id) REFERENCES stores(id)
    )
  `);

  console.log('تم إنشاء الجداول');
}

app.get('/', (req, res) => {
  res.json({
    app: 'AMR MARKET API',
    version: '1.0.0',
    status: 'running',
    time: new Date().toISOString(),
  });
});

app.post('/api/auth/send-otp', async (req, res) => {
  try {
    const { phone, role } = req.body;
    if (!phone) return res.status(400).json({ error: 'رقم الهاتف مطلوب' });

    const otp = '1234';
    const expiresAt = new Date(Date.now() + 5 * 60 * 1000);

    const [users] = await db.execute('SELECT id FROM users WHERE phone = ?', [phone]);

    if (users.length === 0) {
      await db.execute(
        'INSERT INTO users (phone, role, otp, otp_expires_at) VALUES (?, ?, ?, ?)',
        [phone, role || 'customer', otp, expiresAt]
      );
    } else {
      await db.execute(
        'UPDATE users SET otp = ?, otp_expires_at = ? WHERE phone = ?',
        [otp, expiresAt, phone]
      );
    }

    res.json({ success: true, message: 'تم إرسال رمز التحقق', dev_otp: otp });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.post('/api/auth/verify-otp', async (req, res) => {
  try {
    const { phone, otp } = req.body;
    const [users] = await db.execute('SELECT * FROM users WHERE phone = ?', [phone]);

    if (users.length === 0) return res.status(404).json({ error: 'المستخدم غير موجود' });

    const user = users[0];
    if (user.otp !== otp) return res.status(400).json({ error: 'رمز التحقق خطأ' });

    await db.execute('UPDATE users SET is_verified = TRUE, otp = NULL WHERE id = ?', [user.id]);

    res.json({
      success: true,
      user: {
        id: user.id,
        phone: user.phone,
        name: user.name,
        role: user.role,
        wallet_yer: user.wallet_yer,
        wallet_sar: user.wallet_sar,
      },
    });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

const PORT = process.env.PORT || 3000;
app.listen(PORT, () => {
  console.log('AMR MARKET API يعمل على المنفذ ' + PORT);
  connectDB();
});
