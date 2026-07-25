const API_URL = '/api';

// State Management
let currentUser = localStorage.getItem('pulse_user') ? JSON.parse(localStorage.getItem('pulse_user')) : null;
let currentTab = 'feed';
let activeProfileUserId = null;

// DOM Load Initialization
document.addEventListener('DOMContentLoaded', () => {
  renderNavUserArea();
  renderSidebarUserCard();
  navigateTo('feed');
});

// Navigation Controller
function navigateTo(tab, extraParam = null) {
  currentTab = tab;
  
  document.getElementById('nav-feed-btn').classList.toggle('active', tab === 'feed');
  document.getElementById('nav-explore-btn').classList.toggle('active', tab === 'explore');
  document.getElementById('nav-profile-btn').classList.toggle('active', tab === 'profile' || tab === 'user-profile');

  document.getElementById('view-feed').classList.toggle('hidden', tab !== 'feed');
  document.getElementById('view-explore').classList.toggle('hidden', tab !== 'explore');
  document.getElementById('view-profile').classList.toggle('hidden', tab !== 'profile' && tab !== 'user-profile');

  if (tab === 'feed') {
    loadFeedPosts();
  } else if (tab === 'explore') {
    loadExploreUsers();
  } else if (tab === 'profile') {
    if (!currentUser) {
      openAuthModal('login');
      return;
    }
    activeProfileUserId = currentUser.id;
    loadUserProfile(activeProfileUserId);
  } else if (tab === 'user-profile') {
    activeProfileUserId = extraParam;
    loadUserProfile(activeProfileUserId);
  }
}

// User Nav & Sidebar Render
function renderNavUserArea() {
  const container = document.getElementById('nav-user-area');
  const createAvatar = document.getElementById('create-post-avatar');

  if (currentUser) {
    container.innerHTML = `
      <img src="${currentUser.avatar}" alt="${currentUser.name}" class="avatar" style="cursor:pointer;" onclick="navigateTo('profile')">
      <span style="font-weight:600; font-size:14px;">${currentUser.name}</span>
      <button class="btn btn-outline" onclick="handleLogout()">Log Out</button>
    `;
    if (createAvatar) createAvatar.src = currentUser.avatar;
  } else {
    container.innerHTML = `
      <button class="btn btn-outline" onclick="openAuthModal('login')">Log In</button>
      <button class="btn btn-primary" onclick="openAuthModal('register')">Sign Up</button>
    `;
    if (createAvatar) createAvatar.src = 'https://api.dicebear.com/7.x/bottts/svg?seed=guest';
  }
}

function renderSidebarUserCard() {
  const container = document.getElementById('sidebar-user-card');
  if (currentUser) {
    container.innerHTML = `
      <img src="${currentUser.avatar}" alt="${currentUser.name}" class="avatar">
      <div style="overflow:hidden;">
        <div style="font-weight:600; font-size:14px; text-overflow:ellipsis; overflow:hidden; white-space:nowrap;">${currentUser.name}</div>
        <div style="font-size:12px; color:var(--text-muted);">@${currentUser.username}</div>
      </div>
    `;
  } else {
    container.innerHTML = `
      <div style="font-size:13px; color:var(--text-muted); text-align:center; width:100%;">
        Log in to post, like, and follow creators!
      </div>
    `;
  }
}

// AUTH HANDLERS
function openAuthModal(mode = 'login') {
  document.getElementById('auth-modal').classList.remove('hidden');
  toggleAuthMode(mode);
}

function closeAuthModal() {
  document.getElementById('auth-modal').classList.add('hidden');
}

function toggleAuthMode(mode) {
  const loginForm = document.getElementById('login-form');
  const regForm = document.getElementById('register-form');
  const title = document.getElementById('modal-title');

  if (mode === 'login') {
    loginForm.classList.remove('hidden');
    regForm.classList.add('hidden');
    title.textContent = 'Sign In';
  } else {
    loginForm.classList.add('hidden');
    regForm.classList.remove('hidden');
    title.textContent = 'Create Account';
  }
}

async function handleLogin(e) {
  e.preventDefault();
  const username = document.getElementById('login-username').value.trim();
  const password = document.getElementById('login-password').value.trim();

  try {
    const res = await fetch(`${API_URL}/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ username, password })
    });
    const data = await res.json();

    if (!res.ok) throw new Error(data.error || 'Login failed');

    currentUser = data.user;
    localStorage.setItem('pulse_user', JSON.stringify(currentUser));
    closeAuthModal();
    renderNavUserArea();
    renderSidebarUserCard();
    navigateTo('feed');
  } catch (err) {
    alert(err.message);
  }
}

async function handleRegister(e) {
  e.preventDefault();
  const name = document.getElementById('reg-name').value.trim();
  const username = document.getElementById('reg-username').value.trim();
  const password = document.getElementById('reg-password').value.trim();
  const bio = document.getElementById('reg-bio').value.trim();
  const avatar = document.getElementById('reg-avatar').value.trim();

  try {
    const res = await fetch(`${API_URL}/auth/register`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name, username, password, bio, avatar })
    });
    const data = await res.json();

    if (!res.ok) throw new Error(data.error || 'Registration failed');

    currentUser = data.user;
    localStorage.setItem('pulse_user', JSON.stringify(currentUser));
    closeAuthModal();
    renderNavUserArea();
    renderSidebarUserCard();
    navigateTo('feed');
  } catch (err) {
    alert(err.message);
  }
}

function handleLogout() {
  currentUser = null;
  localStorage.removeItem('pulse_user');
  renderNavUserArea();
  renderSidebarUserCard();
  navigateTo('feed');
}

// POST CREATION
async function handleCreatePost() {
  if (!currentUser) {
    openAuthModal('login');
    return;
  }

  const content = document.getElementById('post-content-input').value.trim();
  const imageUrl = document.getElementById('post-image-input').value.trim();

  if (!content) {
    alert('Please enter post text');
    return;
  }

  try {
    const res = await fetch(`${API_URL}/posts`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        userId: currentUser.id,
        content,
        imageUrl
      })
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || 'Failed to create post');

    document.getElementById('post-content-input').value = '';
    document.getElementById('post-image-input').value = '';

    if (currentTab === 'feed') {
      loadFeedPosts();
    } else if (currentTab === 'profile' || currentTab === 'user-profile') {
      loadUserProfile(activeProfileUserId);
    }
  } catch (err) {
    alert(err.message);
  }
}

// FEED POSTS RENDER
async function loadFeedPosts() {
  const container = document.getElementById('posts-container');
  container.innerHTML = '<div class="loading-state">Loading posts...</div>';

  try {
    const userId = currentUser ? currentUser.id : 0;
    const res = await fetch(`${API_URL}/posts?currentUserId=${userId}`);
    const data = await res.json();

    if (!data.posts || data.posts.length === 0) {
      container.innerHTML = '<div class="loading-state">No posts yet. Be the first to share something!</div>';
      return;
    }

    container.innerHTML = data.posts.map(post => renderPostCard(post)).join('');
  } catch (err) {
    container.innerHTML = `<div class="loading-state">Error loading posts: ${err.message}</div>`;
  }
}

function renderPostCard(post) {
  const timeAgo = formatTime(post.created_at);
  const imageHtml = post.image_url ? `<img src="${post.image_url}" class="post-media-img" alt="Post attachment" onerror="this.style.display='none'">` : '';
  const isOwner = currentUser && currentUser.id === post.user_id;

  return `
    <div class="card post-card" id="post-${post.id}">
      <div class="post-header">
        <div class="post-author-info" onclick="navigateTo('user-profile', ${post.user_id})">
          <img src="${post.avatar}" alt="${post.name}" class="avatar">
          <div>
            <div class="author-name">${post.name}</div>
            <div class="author-username">@${post.username}</div>
          </div>
        </div>
        <div style="display:flex; align-items:center; gap:8px;">
          <span class="post-timestamp">${timeAgo}</span>
          ${isOwner ? `<button class="action-btn" title="Delete Post" onclick="handleDeletePost(${post.id})">🗑️</button>` : ''}
        </div>
      </div>

      <div class="post-body">${escapeHtml(post.content)}</div>
      ${imageHtml}

      <div class="post-actions">
        <button class="action-btn ${post.is_liked ? 'liked' : ''}" onclick="toggleLikePost(${post.id})">
          ${post.is_liked ? '❤️' : '🤍'} <span id="like-count-${post.id}">${post.likes_count}</span>
        </button>
        <button class="action-btn" onclick="toggleCommentsSection(${post.id})">
          💬 <span id="comment-count-${post.id}">${post.comments_count}</span>
        </button>
      </div>

      <div id="comments-section-${post.id}" class="comments-section hidden">
        <div id="comments-list-${post.id}" class="comments-list">
          <div style="font-size:12px; color:var(--text-muted);">Loading comments...</div>
        </div>
        <div class="add-comment-box">
          <input type="text" id="comment-input-${post.id}" placeholder="Write a comment..." class="input-field">
          <button class="btn btn-primary" onclick="handleAddComment(${post.id})">Send</button>
        </div>
      </div>
    </div>
  `;
}

// LIKE / UNLIKE HANDLER
async function toggleLikePost(postId) {
  if (!currentUser) {
    openAuthModal('login');
    return;
  }

  try {
    const res = await fetch(`${API_URL}/posts/${postId}/like`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ userId: currentUser.id })
    });
    const data = await res.json();

    if (!res.ok) throw new Error(data.error);

    const postElem = document.getElementById(`post-${postId}`);
    const likeBtn = postElem.querySelector('.action-btn');
    const likeCountElem = document.getElementById(`like-count-${postId}`);

    likeCountElem.textContent = data.likesCount;
    if (data.liked) {
      likeBtn.classList.add('liked');
      likeBtn.innerHTML = `❤️ <span id="like-count-${postId}">${data.likesCount}</span>`;
    } else {
      likeBtn.classList.remove('liked');
      likeBtn.innerHTML = `🤍 <span id="like-count-${postId}">${data.likesCount}</span>`;
    }
  } catch (err) {
    alert(err.message);
  }
}

// DELETE POST HANDLER
async function handleDeletePost(postId) {
  if (!confirm('Are you sure you want to delete this post?')) return;

  try {
    const res = await fetch(`${API_URL}/posts/${postId}`, {
      method: 'DELETE',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ userId: currentUser.id })
    });

    if (!res.ok) {
      const data = await res.json();
      throw new Error(data.error);
    }

    const postElem = document.getElementById(`post-${postId}`);
    if (postElem) postElem.remove();
  } catch (err) {
    alert(err.message);
  }
}

// COMMENTS HANDLERS
async function toggleCommentsSection(postId) {
  const section = document.getElementById(`comments-section-${postId}`);
  const isHidden = section.classList.contains('hidden');

  if (isHidden) {
    section.classList.remove('hidden');
    loadComments(postId);
  } else {
    section.classList.add('hidden');
  }
}

async function loadComments(postId) {
  const listElem = document.getElementById(`comments-list-${postId}`);
  try {
    const res = await fetch(`${API_URL}/posts/${postId}/comments`);
    const data = await res.json();

    if (!data.comments || data.comments.length === 0) {
      listElem.innerHTML = '<div style="font-size:12px; color:var(--text-muted);">No comments yet.</div>';
      return;
    }

    listElem.innerHTML = data.comments.map(c => `
      <div class="comment-item">
        <img src="${c.avatar}" class="comment-avatar" alt="${c.name}">
        <div class="comment-content-box">
          <span class="comment-author">${c.name}</span>
          <span>${escapeHtml(c.content)}</span>
        </div>
      </div>
    `).join('');
  } catch (err) {
    listElem.innerHTML = `<div style="font-size:12px; color:var(--danger-color);">Error loading comments</div>`;
  }
}

async function handleAddComment(postId) {
  if (!currentUser) {
    openAuthModal('login');
    return;
  }

  const input = document.getElementById(`comment-input-${postId}`);
  const content = input.value.trim();

  if (!content) return;

  try {
    const res = await fetch(`${API_URL}/posts/${postId}/comments`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        userId: currentUser.id,
        content
      })
    });
    const data = await res.json();

    if (!res.ok) throw new Error(data.error);

    input.value = '';
    loadComments(postId);

    // Update comment counter
    const countElem = document.getElementById(`comment-count-${postId}`);
    if (countElem) {
      countElem.textContent = parseInt(countElem.textContent, 10) + 1;
    }
  } catch (err) {
    alert(err.message);
  }
}

// EXPLORE USERS RENDER
async function loadExploreUsers() {
  const container = document.getElementById('explore-users-grid');
  container.innerHTML = '<div class="loading-state">Loading creators...</div>';

  try {
    const currentUserId = currentUser ? currentUser.id : 0;
    const res = await fetch(`${API_URL}/users?currentUserId=${currentUserId}`);
    const data = await res.json();

    if (!data.users || data.users.length === 0) {
      container.innerHTML = '<div class="loading-state">No users found.</div>';
      return;
    }

    container.innerHTML = data.users.map(user => {
      const isSelf = currentUser && currentUser.id === user.id;
      return `
        <div class="user-card">
          <img src="${user.avatar}" alt="${user.name}" class="avatar avatar-lg" style="cursor:pointer;" onclick="navigateTo('user-profile', ${user.id})">
          <div class="user-name">${user.name}</div>
          <div class="user-username">@${user.username}</div>
          <div class="user-bio">${escapeHtml(user.bio || 'No bio provided.')}</div>
          
          ${!isSelf ? `
            <button class="btn ${user.is_following ? 'btn-secondary' : 'btn-primary'} btn-block" onclick="handleFollowToggle(${user.id}, this)">
              ${user.is_following ? 'Following' : 'Follow'}
            </button>
          ` : `<button class="btn btn-outline btn-block" onclick="navigateTo('profile')">You</button>`}
        </div>
      `;
    }).join('');
  } catch (err) {
    container.innerHTML = `<div class="loading-state">Error loading users: ${err.message}</div>`;
  }
}

// FOLLOW / UNFOLLOW HANDLER
async function handleFollowToggle(targetUserId, btnElem) {
  if (!currentUser) {
    openAuthModal('login');
    return;
  }

  try {
    const res = await fetch(`${API_URL}/users/${targetUserId}/follow`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ followerId: currentUser.id })
    });
    const data = await res.json();

    if (!res.ok) throw new Error(data.error);

    if (data.following) {
      btnElem.className = 'btn btn-secondary btn-block';
      btnElem.textContent = 'Following';
    } else {
      btnElem.className = 'btn btn-primary btn-block';
      btnElem.textContent = 'Follow';
    }

    // Refresh profile if viewing profile tab
    if (currentTab === 'profile' || currentTab === 'user-profile') {
      loadUserProfile(activeProfileUserId);
    }
  } catch (err) {
    alert(err.message);
  }
}

// USER PROFILE RENDER
async function loadUserProfile(userId) {
  const headerContainer = document.getElementById('profile-header-container');
  const postsContainer = document.getElementById('profile-posts-container');

  headerContainer.innerHTML = '<div class="loading-state">Loading user profile...</div>';
  postsContainer.innerHTML = '<div class="loading-state">Loading posts...</div>';

  try {
    const currentUserId = currentUser ? currentUser.id : 0;
    const res = await fetch(`${API_URL}/users/${userId}?currentUserId=${currentUserId}`);
    const data = await res.json();

    if (!res.ok) throw new Error(data.error);

    const u = data.user;
    const isSelf = currentUser && currentUser.id === u.id;

    headerContainer.innerHTML = `
      <div class="profile-top">
        <img src="${u.avatar}" alt="${u.name}" class="avatar avatar-lg">
        <div class="profile-info" style="flex-grow:1;">
          <h2>${u.name}</h2>
          <div class="username">@${u.username}</div>
          <div class="bio">${escapeHtml(u.bio || 'No bio added yet.')}</div>
          
          <div class="profile-stats">
            <div class="stat-item">
              <span class="stat-value">${u.posts_count}</span>
              <span>Posts</span>
            </div>
            <div class="stat-item">
              <span class="stat-value">${u.followers_count}</span>
              <span>Followers</span>
            </div>
            <div class="stat-item">
              <span class="stat-value">${u.following_count}</span>
              <span>Following</span>
            </div>
          </div>
        </div>

        <div>
          ${isSelf ? `
            <button class="btn btn-outline" onclick="openEditProfileModal()">Edit Profile</button>
          ` : `
            <button class="btn ${u.is_following ? 'btn-secondary' : 'btn-primary'}" onclick="handleFollowToggle(${u.id}, this)">
              ${u.is_following ? 'Following' : 'Follow'}
            </button>
          `}
        </div>
      </div>
    `;

    // Load User Posts
    const postsRes = await fetch(`${API_URL}/posts?currentUserId=${currentUserId}&userId=${u.id}`);
    const postsData = await postsRes.json();

    if (!postsData.posts || postsData.posts.length === 0) {
      postsContainer.innerHTML = '<div class="loading-state">No posts by this user yet.</div>';
      return;
    }

    postsContainer.innerHTML = postsData.posts.map(post => renderPostCard(post)).join('');
  } catch (err) {
    headerContainer.innerHTML = `<div class="loading-state">Error loading profile: ${err.message}</div>`;
  }
}

// EDIT PROFILE MODAL HANDLERS
function openEditProfileModal() {
  if (!currentUser) return;
  document.getElementById('edit-name').value = currentUser.name;
  document.getElementById('edit-bio').value = currentUser.bio || '';
  document.getElementById('edit-avatar').value = currentUser.avatar || '';
  document.getElementById('edit-profile-modal').classList.remove('hidden');
}

function closeEditProfileModal() {
  document.getElementById('edit-profile-modal').classList.add('hidden');
}

async function handleSaveProfile(e) {
  e.preventDefault();
  if (!currentUser) return;

  const name = document.getElementById('edit-name').value.trim();
  const bio = document.getElementById('edit-bio').value.trim();
  const avatar = document.getElementById('edit-avatar').value.trim();

  try {
    const res = await fetch(`${API_URL}/users/${currentUser.id}`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name, bio, avatar })
    });
    const data = await res.json();

    if (!res.ok) throw new Error(data.error);

    currentUser = data.user;
    localStorage.setItem('pulse_user', JSON.stringify(currentUser));
    closeEditProfileModal();
    renderNavUserArea();
    renderSidebarUserCard();
    loadUserProfile(currentUser.id);
  } catch (err) {
    alert(err.message);
  }
}

// HELPERS
function formatTime(timestamp) {
  const date = new Date(timestamp);
  const now = new Date();
  const diffSecs = Math.floor((now - date) / 1000);

  if (diffSecs < 60) return 'Just now';
  if (diffSecs < 3600) return `${Math.floor(diffSecs / 60)}m ago`;
  if (diffSecs < 86400) return `${Math.floor(diffSecs / 3600)}h ago`;
  return date.toLocaleDateString();
}

function escapeHtml(str) {
  if (!str) return '';
  return str.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}
