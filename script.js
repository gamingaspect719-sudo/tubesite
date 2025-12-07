let videos = [];

document.addEventListener('DOMContentLoaded', () => {
    fetchVideos();
    setupEventListeners();
});

async function fetchVideos() {
    try {
        const res = await fetch('/api/videos');
        if (!res.ok) throw new Error('Failed to load videos');
        videos = await res.json();
        renderVideos(videos);
        setupFeaturedVideo();
    } catch (err) {
        console.error(err);
        showNotification('Failed to load videos from server');
    }
}

// Render videos to grid
function renderVideos(videosToRender) {
    const grid = document.getElementById('videosGrid');
    const emptyState = document.getElementById('emptyState');
    
    if (!videosToRender || videosToRender.length === 0) {
        grid.innerHTML = '';
        emptyState.style.display = 'block';
        return;
    }
    
    emptyState.style.display = 'none';
    grid.innerHTML = videosToRender.map(video => `
        <div class="video-card" data-video-id="${video.id}">
            <div class="video-thumbnail">
                <div class="video-thumbnail-img">${video.originalname ? '' : '🎬'}</div>
                <div class="video-duration">${video.duration || ''}</div>
            </div>
            <div class="video-card-info">
                <div class="video-card-title" title="${escapeHtml(video.title)}">${escapeHtml(video.title)}</div>
                <div class="video-card-channel">${escapeHtml(video.channel || 'Unknown')}</div>
                <div class="video-card-stats">
                    <span>👁️ ${formatNumber(video.views || 0)}</span>
                    <span>👍 ${formatNumber(video.likes || 0)}</span>
                </div>
            </div>
        </div>
    `).join('');
    
    // Add click handlers to video cards
    document.querySelectorAll('.video-card').forEach(card => {
        card.addEventListener('click', (e) => {
            const videoId = parseInt(card.dataset.videoId);
            openVideoModal(videoId);
        });
    });
}

// Setup featured video
function setupFeaturedVideo() {
    if (!videos || videos.length === 0) return;
    const featured = videos[0];
    document.getElementById('featuredTitle').textContent = featured.title || 'Featured Video';
    document.getElementById('featuredDesc').textContent = featured.description || '';
    document.getElementById('featuredViews').textContent = formatNumber(featured.views || 0);
    document.getElementById('featuredLikes').textContent = formatNumber(featured.likes || 0);
    // set featured video source if available
    const featuredVideoEl = document.getElementById('featuredVideo');
    if (featured.url) {
        featuredVideoEl.querySelector('source').src = featured.url;
        featuredVideoEl.load();
    }
}

// Open video modal
function openVideoModal(videoId) {
    const video = videos.find(v => v.id === videoId);
    if (!video) return;
    
    const modal = document.getElementById('videoModal');
    document.getElementById('modalTitle').textContent = video.title || '';
    document.getElementById('modalDesc').textContent = video.description || '';
    document.getElementById('modalViews').textContent = formatNumber(video.views || 0);
    document.getElementById('modalLikes').textContent = formatNumber(video.likes || 0);

    const modalVideo = document.getElementById('modalVideo');
    modalVideo.pause();
    modalVideo.querySelector('source').src = video.url || '';
    modalVideo.load();

    // increment view on server
    fetch(`/api/videos/${video.id}/view`, { method: 'POST' }).catch(()=>{});

    modal.classList.add('active');
    document.body.style.overflow = 'hidden';
}

// Close modal
function closeVideoModal() {
    const modal = document.getElementById('videoModal');
    const modalVideo = document.getElementById('modalVideo');
    modalVideo.pause();
    modal.classList.remove('active');
    document.body.style.overflow = 'auto';
}

// Format large numbers
function formatNumber(num) {
    if (!num && num !== 0) return '';
    if (num >= 1000000) {
        return (num / 1000000).toFixed(1) + 'M';
    }
    if (num >= 1000) {
        return (num / 1000).toFixed(1) + 'K';
    }
    return num.toString();
}

// Setup event listeners
function setupEventListeners() {
    // Close modal
    document.querySelector('.close-modal').addEventListener('click', closeVideoModal);
    document.getElementById('videoModal').addEventListener('click', (e) => {
        if (e.target === document.getElementById('videoModal')) {
            closeVideoModal();
        }
    });
    
    // Search functionality
    document.getElementById('searchBtn').addEventListener('click', performSearch);
    document.getElementById('searchInput').addEventListener('keypress', (e) => {
        if (e.key === 'Enter') {
            performSearch();
        }
    });
    
    // Category filtering
    document.querySelectorAll('.category-link').forEach(link => {
        link.addEventListener('click', (e) => {
            e.preventDefault();
            filterByCategory(link.dataset.category);
            
            // Update active state
            document.querySelectorAll('.category-link').forEach(l => 
                l.style.fontWeight = 'normal'
            );
            link.style.fontWeight = '700';
        });
    });
    
    // Modal buttons
    document.querySelector('.btn-like').addEventListener('click', () => {
        const title = document.getElementById('modalTitle').textContent;
        const video = videos.find(v => v.title === title);
        if (!video) return;
        fetch(`/api/videos/${video.id}/like`, { method: 'POST' })
            .then(() => {
                // update local state & UI
                video.likes = (video.likes || 0) + 1;
                document.getElementById('modalLikes').textContent = formatNumber(video.likes);
                showNotification('👍 Liked');
            }).catch(()=> showNotification('Failed to like'));
    });
    
    document.querySelector('.btn-share').addEventListener('click', () => {
        const url = window.location.origin + document.getElementById('modalVideo').querySelector('source').src;
        navigator.clipboard?.writeText(url).then(() => showNotification('📤 Link copied to clipboard!')).catch(()=> showNotification('Unable to copy'));
    });
    
    document.querySelector('.btn-download').addEventListener('click', () => {
        const src = document.getElementById('modalVideo').querySelector('source').src;
        if (!src) return showNotification('No file to download');
        const a = document.createElement('a');
        a.href = src;
        a.download = '';
        document.body.appendChild(a);
        a.click();
        a.remove();
        showNotification('📥 Download started');
    });
    
    // Admin delete - prompts for admin key then sends DELETE request
    const deleteBtn = document.querySelector('.btn-delete-admin');
    if (deleteBtn) {
        deleteBtn.addEventListener('click', async () => {
            const title = document.getElementById('modalTitle').textContent;
            const video = videos.find(v => v.title === title);
            if (!video) return showNotification('Video not found');
            const key = prompt('Enter admin key to delete this video');
            if (!key) return;
            try {
                const res = await fetch(`/api/videos/${video.id}`, { method: 'DELETE', headers: { 'x-api-key': key } });
                if (!res.ok) {
                    const err = await res.json().catch(()=> ({}));
                    return showNotification('Delete failed: ' + (err.error || res.statusText));
                }
                showNotification('🗑️ Video deleted');
                closeVideoModal();
                // refresh list
                fetchVideos();
            } catch (err) {
                console.error(err);
                showNotification('Delete failed');
            }
        });
    }
}

// Search videos
function performSearch() {
    const query = document.getElementById('searchInput').value.toLowerCase().trim();
    
    if (!query) {
        renderVideos(videos);
        return;
    }
    
    const results = videos.filter(video => 
        (video.title || '').toLowerCase().includes(query) ||
        (video.channel || '').toLowerCase().includes(query) ||
        (video.description || '').toLowerCase().includes(query)
    );
    
    renderVideos(results);
}

// Filter by category
function filterByCategory(category) {
    if (category === 'all') {
        renderVideos(videos);
    } else {
        const filtered = videos.filter(v => v.category === category);
        renderVideos(filtered);
    }
}

// Show notification
function showNotification(message) {
    const notification = document.createElement('div');
    notification.style.cssText = `
        position: fixed;
        bottom: 20px;
        right: 20px;
        background-color: #ff0000;
        color: white;
        padding: 15px 25px;
        border-radius: 4px;
        z-index: 3000;
        animation: slideIn 0.3s ease;
        font-weight: 600;
    `;
    notification.textContent = message;
    document.body.appendChild(notification);
    
    setTimeout(() => {
        notification.style.animation = 'slideOut 0.3s ease';
        setTimeout(() => notification.remove(), 300);
    }, 3000);
}

// Add animations to stylesheet
const style = document.createElement('style');
style.textContent = `
    @keyframes slideIn {
        from {
            transform: translateX(400px);
            opacity: 0;
        }
        to {
            transform: translateX(0);
            opacity: 1;
        }
    }
    
    @keyframes slideOut {
        from {
            transform: translateX(0);
            opacity: 1;
        }
        to {
            transform: translateX(400px);
            opacity: 0;
        }
    }
`;
document.head.appendChild(style);

function escapeHtml(str) {
    if (!str) return '';
    return String(str).replace(/[&<>"']/g, function (s) {
        return ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":"&#39;"})[s];
    });
}