const sqlite3 = require('sqlite3').verbose();
const path = require('path');
const bcrypt = require('bcryptjs');

const dbPath = path.resolve(__dirname, 'social.db');
const db = new sqlite3.Database(dbPath);

// Helper wrapper for async query execution
function run(sql, params = []) {
  return new Promise((resolve, reject) => {
    db.run(sql, params, function (err) {
      if (err) reject(err);
      else resolve(this);
    });
  });
}

function get(sql, params = []) {
  return new Promise((resolve, reject) => {
    db.get(sql, params, (err, row) => {
      if (err) reject(err);
      else resolve(row);
    });
  });
}

function all(sql, params = []) {
  return new Promise((resolve, reject) => {
    db.all(sql, params, (err, rows) => {
      if (err) reject(err);
      else resolve(rows);
    });
  });
}

// Database Initialization
async function initDb() {
  db.serialize(async () => {
    await run(`
      CREATE TABLE IF NOT EXISTS users (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        username TEXT UNIQUE NOT NULL,
        password TEXT NOT NULL,
        name TEXT NOT NULL,
        bio TEXT DEFAULT '',
        avatar TEXT DEFAULT '',
        created_at DATETIME DEFAULT CURRENT_TIMESTAMP
      )
    `);

    await run(`
      CREATE TABLE IF NOT EXISTS posts (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        user_id INTEGER NOT NULL,
        content TEXT NOT NULL,
        image_url TEXT DEFAULT '',
        created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
        FOREIGN KEY(user_id) REFERENCES users(id) ON DELETE CASCADE
      )
    `);

    await run(`
      CREATE TABLE IF NOT EXISTS comments (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        post_id INTEGER NOT NULL,
        user_id INTEGER NOT NULL,
        content TEXT NOT NULL,
        created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
        FOREIGN KEY(post_id) REFERENCES posts(id) ON DELETE CASCADE,
        FOREIGN KEY(user_id) REFERENCES users(id) ON DELETE CASCADE
      )
    `);

    await run(`
      CREATE TABLE IF NOT EXISTS likes (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        post_id INTEGER NOT NULL,
        user_id INTEGER NOT NULL,
        created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
        UNIQUE(post_id, user_id),
        FOREIGN KEY(post_id) REFERENCES posts(id) ON DELETE CASCADE,
        FOREIGN KEY(user_id) REFERENCES users(id) ON DELETE CASCADE
      )
    `);

    await run(`
      CREATE TABLE IF NOT EXISTS followers (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        follower_id INTEGER NOT NULL,
        following_id INTEGER NOT NULL,
        created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
        UNIQUE(follower_id, following_id),
        FOREIGN KEY(follower_id) REFERENCES users(id) ON DELETE CASCADE,
        FOREIGN KEY(following_id) REFERENCES users(id) ON DELETE CASCADE
      )
    `);

    // Seed default demo users if database is empty
    const userCount = await get(`SELECT COUNT(*) as count FROM users`);
    if (userCount.count === 0) {
      console.log('Seeding initial demo data...');
      const hashedPassword = await bcrypt.hash('password123', 10);
      
      // User 1: Alex Morgan
      const u1 = await run(
        `INSERT INTO users (username, password, name, bio, avatar) VALUES (?, ?, ?, ?, ?)`,
        ['alex', hashedPassword, 'Alex Morgan', 'Full-stack builder & tech enthusiast 🚀', 'https://images.unsplash.com/photo-1534528741775-53994a69daeb?w=150&auto=format&fit=crop&q=80']
      );

      // User 2: Sarah Chen
      const u2 = await run(
        `INSERT INTO users (username, password, name, bio, avatar) VALUES (?, ?, ?, ?, ?)`,
        ['sarah', hashedPassword, 'Sarah Chen', 'Designer, photographer & coffee addict ☕', 'https://images.unsplash.com/photo-1494790108377-be9c29b29330?w=150&auto=format&fit=crop&q=80']
      );

      // User 3: David Kim
      const u3 = await run(
        `INSERT INTO users (username, password, name, bio, avatar) VALUES (?, ?, ?, ?, ?)`,
        ['david', hashedPassword, 'David Kim', 'Exploring sound, code & nature 🌿', 'https://images.unsplash.com/photo-1507003211169-0a1dd7228f2d?w=150&auto=format&fit=crop&q=80']
      );

      // Seed follows
      await run(`INSERT INTO followers (follower_id, following_id) VALUES (?, ?)`, [u1.lastID, u2.lastID]);
      await run(`INSERT INTO followers (follower_id, following_id) VALUES (?, ?)`, [u2.lastID, u3.lastID]);
      await run(`INSERT INTO followers (follower_id, following_id) VALUES (?, ?)`, [u3.lastID, u1.lastID]);

      // Seed Posts
      const p1 = await run(
        `INSERT INTO posts (user_id, content, image_url) VALUES (?, ?, ?)`,
        [u1.lastID, 'Just launched our new mini social media application! Feedback is welcome 🎉', 'https://images.unsplash.com/photo-1618005182384-a83a8bd57fbe?w=800&auto=format&fit=crop&q=80']
      );

      const p2 = await run(
        `INSERT INTO posts (user_id, content, image_url) VALUES (?, ?, ?)`,
        [u2.lastID, 'Morning coffee and UI design sketch session ☕🎨', 'https://images.unsplash.com/photo-1501339847302-ac426a4a7cbb?w=800&auto=format&fit=crop&q=80']
      );

      // Seed Comments & Likes
      await run(`INSERT INTO comments (post_id, user_id, content) VALUES (?, ?, ?)`, [p1.lastID, u2.lastID, 'Looks awesome! Congrats Alex!']);
      await run(`INSERT INTO comments (post_id, user_id, content) VALUES (?, ?, ?)`, [p1.lastID, u3.lastID, 'Sleek design!']);
      await run(`INSERT INTO likes (post_id, user_id) VALUES (?, ?)`, [p1.lastID, u2.lastID]);
      await run(`INSERT INTO likes (post_id, user_id) VALUES (?, ?)`, [p1.lastID, u3.lastID]);
      await run(`INSERT INTO likes (post_id, user_id) VALUES (?, ?)`, [p2.lastID, u1.lastID]);

      console.log('Demo data seeded successfully!');
    }
  });
}

initDb().catch(console.error);

module.exports = { db, run, get, all };
