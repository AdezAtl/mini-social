const express = require('express');
const cors = require('cors');
const path = require('path');
const bcrypt = require('bcryptjs');
const { db, run, get, all } = require('./db');

const app = express();
const PORT = process.env.PORT || 3000;

app.use(cors());
app.use(express.json());
app.use(express.static(path.join(__dirname, 'public')));

// AUTH ENDPOINTS

// Register
app.post('/api/auth/register', async (req, res) => {
  try {
    const { username, password, name, bio, avatar } = req.body;
    if (!username || !password || !name) {
      return res.status(400).json({ error: 'Username, password, and name are required' });
    }

    const existing = await get(`SELECT id FROM users WHERE username = ?`, [username]);
    if (existing) {
      return res.status(400).json({ error: 'Username already taken' });
    }

    const hashedPassword = await bcrypt.hash(password, 10);
    const defaultAvatar = avatar || `https://api.dicebear.com/7.x/bottts/svg?seed=${username}`;

    const result = await run(
      `INSERT INTO users (username, password, name, bio, avatar) VALUES (?, ?, ?, ?, ?)`,
      [username, hashedPassword, name, bio || '', defaultAvatar]
    );

    const user = await get(
      `SELECT id, username, name, bio, avatar, created_at FROM users WHERE id = ?`,
      [result.lastID]
    );

    res.status(201).json({ user });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Login
app.post('/api/auth/login', async (req, res) => {
  try {
    const { username, password } = req.body;
    if (!username || !password) {
      return res.status(400).json({ error: 'Username and password required' });
    }

    const user = await get(`SELECT * FROM users WHERE username = ?`, [username]);
    if (!user) {
      return res.status(401).json({ error: 'Invalid username or password' });
    }

    const validPassword = await bcrypt.compare(password, user.password);
    if (!validPassword) {
      return res.status(401).json({ error: 'Invalid username or password' });
    }

    const { password: _, ...userWithoutPassword } = user;
    res.json({ user: userWithoutPassword });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// USER & PROFILE ENDPOINTS

// List all users
app.get('/api/users', async (req, res) => {
  try {
    const currentUserId = req.query.currentUserId || 0;
    const users = await all(`
      SELECT u.id, u.username, u.name, u.bio, u.avatar,
        (SELECT COUNT(*) FROM followers WHERE following_id = u.id) as followers_count,
        (SELECT COUNT(*) FROM followers WHERE follower_id = u.id) as following_count,
        (SELECT COUNT(*) FROM followers WHERE follower_id = ? AND following_id = u.id) > 0 as is_following
      FROM users u
      ORDER BY u.id DESC
    `, [currentUserId]);

    res.json({ users });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Get user profile details
app.get('/api/users/:id', async (req, res) => {
  try {
    const userId = req.params.id;
    const currentUserId = req.query.currentUserId || 0;

    const user = await get(`
      SELECT u.id, u.username, u.name, u.bio, u.avatar, u.created_at,
        (SELECT COUNT(*) FROM posts WHERE user_id = u.id) as posts_count,
        (SELECT COUNT(*) FROM followers WHERE following_id = u.id) as followers_count,
        (SELECT COUNT(*) FROM followers WHERE follower_id = u.id) as following_count,
        (SELECT COUNT(*) FROM followers WHERE follower_id = ? AND following_id = u.id) > 0 as is_following
      FROM users u
      WHERE u.id = ?
    `, [currentUserId, userId]);

    if (!user) {
      return res.status(404).json({ error: 'User not found' });
    }

    res.json({ user });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Update profile
app.put('/api/users/:id', async (req, res) => {
  try {
    const userId = req.params.id;
    const { name, bio, avatar } = req.body;

    await run(
      `UPDATE users SET name = COALESCE(?, name), bio = COALESCE(?, bio), avatar = COALESCE(?, avatar) WHERE id = ?`,
      [name, bio, avatar, userId]
    );

    const updatedUser = await get(
      `SELECT id, username, name, bio, avatar, created_at FROM users WHERE id = ?`,
      [userId]
    );

    res.json({ user: updatedUser });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Follow / Unfollow user
app.post('/api/users/:id/follow', async (req, res) => {
  try {
    const targetUserId = parseInt(req.params.id, 10);
    const { followerId } = req.body;

    if (!followerId) {
      return res.status(400).json({ error: 'followerId is required' });
    }

    if (parseInt(followerId, 10) === targetUserId) {
      return res.status(400).json({ error: 'You cannot follow yourself' });
    }

    const existing = await get(
      `SELECT id FROM followers WHERE follower_id = ? AND following_id = ?`,
      [followerId, targetUserId]
    );

    if (existing) {
      // Unfollow
      await run(`DELETE FROM followers WHERE id = ?`, [existing.id]);
      return res.json({ following: false });
    } else {
      // Follow
      await run(`INSERT INTO followers (follower_id, following_id) VALUES (?, ?)`, [followerId, targetUserId]);
      return res.json({ following: true });
    }
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// POSTS ENDPOINTS

// Get feed posts
app.get('/api/posts', async (req, res) => {
  try {
    const currentUserId = req.query.currentUserId || 0;
    const userIdFilter = req.query.userId || null;

    let query = `
      SELECT p.id, p.content, p.image_url, p.created_at, p.user_id,
        u.username, u.name, u.avatar,
        (SELECT COUNT(*) FROM likes WHERE post_id = p.id) as likes_count,
        (SELECT COUNT(*) FROM comments WHERE post_id = p.id) as comments_count,
        (SELECT COUNT(*) FROM likes WHERE post_id = p.id AND user_id = ?) > 0 as is_liked
      FROM posts p
      JOIN users u ON p.user_id = u.id
    `;
    const params = [currentUserId];

    if (userIdFilter) {
      query += ` WHERE p.user_id = ?`;
      params.push(userIdFilter);
    }

    query += ` ORDER BY p.id DESC`;

    const posts = await all(query, params);
    res.json({ posts });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Create post
app.post('/api/posts', async (req, res) => {
  try {
    const { userId, content, imageUrl } = req.body;
    if (!userId || !content) {
      return res.status(400).json({ error: 'userId and content are required' });
    }

    const result = await run(
      `INSERT INTO posts (user_id, content, image_url) VALUES (?, ?, ?)`,
      [userId, content, imageUrl || '']
    );

    const newPost = await get(`
      SELECT p.id, p.content, p.image_url, p.created_at, p.user_id,
        u.username, u.name, u.avatar,
        0 as likes_count, 0 as comments_count, 0 as is_liked
      FROM posts p
      JOIN users u ON p.user_id = u.id
      WHERE p.id = ?
    `, [result.lastID]);

    res.status(201).json({ post: newPost });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Delete post
app.delete('/api/posts/:id', async (req, res) => {
  try {
    const postId = req.params.id;
    const { userId } = req.body;

    const post = await get(`SELECT user_id FROM posts WHERE id = ?`, [postId]);
    if (!post) {
      return res.status(404).json({ error: 'Post not found' });
    }

    if (post.user_id !== parseInt(userId, 10)) {
      return res.status(403).json({ error: 'Unauthorized to delete this post' });
    }

    await run(`DELETE FROM posts WHERE id = ?`, [postId]);
    res.json({ success: true });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// LIKE / UNLIKE POST
app.post('/api/posts/:id/like', async (req, res) => {
  try {
    const postId = req.params.id;
    const { userId } = req.body;

    if (!userId) {
      return res.status(400).json({ error: 'userId is required' });
    }

    const existing = await get(`SELECT id FROM likes WHERE post_id = ? AND user_id = ?`, [postId, userId]);

    if (existing) {
      await run(`DELETE FROM likes WHERE id = ?`, [existing.id]);
      const likesCount = await get(`SELECT COUNT(*) as count FROM likes WHERE post_id = ?`, [postId]);
      return res.json({ liked: false, likesCount: likesCount.count });
    } else {
      await run(`INSERT INTO likes (post_id, user_id) VALUES (?, ?)`, [postId, userId]);
      const likesCount = await get(`SELECT COUNT(*) as count FROM likes WHERE post_id = ?`, [postId]);
      return res.json({ liked: true, likesCount: likesCount.count });
    }
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// COMMENTS ENDPOINTS

// Get post comments
app.get('/api/posts/:id/comments', async (req, res) => {
  try {
    const postId = req.params.id;
    const comments = await all(`
      SELECT c.id, c.content, c.created_at, c.user_id,
        u.username, u.name, u.avatar
      FROM comments c
      JOIN users u ON c.user_id = u.id
      WHERE c.post_id = ?
      ORDER BY c.id ASC
    `, [postId]);

    res.json({ comments });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Create comment
app.post('/api/posts/:id/comments', async (req, res) => {
  try {
    const postId = req.params.id;
    const { userId, content } = req.body;

    if (!userId || !content) {
      return res.status(400).json({ error: 'userId and content are required' });
    }

    const result = await run(
      `INSERT INTO comments (post_id, user_id, content) VALUES (?, ?, ?)`,
      [postId, userId, content]
    );

    const comment = await get(`
      SELECT c.id, c.content, c.created_at, c.user_id,
        u.username, u.name, u.avatar
      FROM comments c
      JOIN users u ON c.user_id = u.id
      WHERE c.id = ?
    `, [result.lastID]);

    res.status(201).json({ comment });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.listen(PORT, () => {
  console.log(`Social Media server listening on http://localhost:${PORT}`);
});
