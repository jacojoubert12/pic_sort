// Global variables and state
let currentPair = [];
let imageData = {};
let settings = {
    sourcePath: '/media/ai/Lexar/Other/Gen/incoming/output',
    exportPath: '/media/ai/Lexar/Other/Gen/best/sorted_results'
};
let currentSourcePath = null;
let images = [];
let explorerImages = [];
let explorerTags = [];
let explorerCurrentPath = '';
let selectedImages = new Set();
let isSelectMode = false;
let generationQueue = [];
let referenceImage = null;
let selectedGenerationImage = null;
let isProcessingQueue = false;
let currentQueueIndex = 0;
let queueProcessingCancelled = false;
let window = window || {};

// Lightbox state
let lightboxImageList = [];
let lightboxCurrentIndex = 0;
let lightboxZoom = 1;
let lightboxPanX = 0;
let lightboxPanY = 0;
let isDragging = false;
let dragStartX = 0;
let dragStartY = 0;
let pinchStartDistance = 0;

// View state
let isFullWidthView = false;
let currentFilter = 'all';
let currentPage = 1;
const itemsPerPage = 50;

// Touch/swipe support
let touchStartX = 0;
let touchStartY = 0;
let touchEndX = 0;
let touchEndY = 0;
let lastTapTime = 0;
let tapTimeout = null;

// Helper function to escape regex special characters
function escapeRegex(string) {
    return string.replace(/[.*+?^${}()|[\]\\]/g, '\\\\$&');
}

// Initialize on DOM ready
document.addEventListener('DOMContentLoaded', init);

async function init() {
    await loadSettings();
    currentSourcePath = settings.sourcePath;
    await loadScores();
    await loadImages();
    loadNewPair();
    updateStats();
    setupLightboxSwipe();
    setupGenerationUI();
    startApiStatusMonitoring();
    
    // Auto-refresh recent generations every 3 seconds
    loadRecentGenerations();
    setInterval(loadRecentGenerations, 3000);
    
    // Check for directory changes periodically
    setInterval(checkForDirectoryChange, 5000);
}

async function checkForDirectoryChange() {
    const response = await fetch('/api/settings');
    if (response.ok) {
        const serverSettings = await response.json();
        if (serverSettings.sourcePath !== currentSourcePath) {
            // Directory changed in another tab
            if (confirm('The source directory was changed in another tab. Reload to use the new directory?')) {
                location.reload();
            }
        }
    }
}

async function loadSettings() {
    try {
        const response = await fetch('/api/settings');
        if (response.ok) {
            const data = await response.json();
            settings = data;
            document.getElementById('source-path').value = settings.sourcePath;
            document.getElementById('export-path').value = settings.exportPath;
            
            // Load recent directories
            loadRecentDirectories();
            
            // Load scores info
            loadScoresInfo();
        }
    } catch (error) {
        console.error('Error loading settings:', error);
    }
}

async function loadScores() {
    try {
        const response = await fetch('/api/scores');
        if (response.ok) {
            const scores = await response.json();
            // Clear imageData and only load scores for current directory
            imageData = {};
            Object.keys(scores).forEach(path => {
                if (path.startsWith(settings.sourcePath)) {
                    imageData[path] = scores[path];
                }
            });
        }
    } catch (error) {
        console.error('Error loading scores:', error);
    }
}

async function loadImages() {
    try {
        const response = await fetch('/api/images');
        if (response.ok) {
            images = await response.json();
            // Only initialize scores for images that don't exist yet AND are in current directory
            let hasNewImages = false;
            images.forEach(img => {
                if (img.startsWith(settings.sourcePath) && !imageData[img]) {
                    imageData[img] = { score: 0, comparisons: 0 };
                    hasNewImages = true;
                }
            });
            
            // Only save if there are new images
            if (hasNewImages) {
                await saveScores();
            }
            
            // Filter images to only those in the current source directory
            images = images.filter(img => img.startsWith(settings.sourcePath));
        }
    } catch (error) {
        console.error('Error loading images:', error);
    }
}

function getUncomparedImages() {
    return images.filter(img => {
        const data = imageData[img];
        // IMPORTANT: Only return images from the current source directory
        return img.startsWith(settings.sourcePath) && data.status !== 'bad';
    });
}

function toggleMarkMenu(imageIndex) {
    const menu = document.getElementById('mark-menu-' + imageIndex);
    menu.classList.toggle('show');
    
    // Close the other menu
    const otherIndex = imageIndex === 1 ? 2 : 1;
    document.getElementById('mark-menu-' + otherIndex).classList.remove('show');
    
    // Close on outside click
    setTimeout(() => {
        document.addEventListener('click', function closeMenu(e) {
            if (!e.target.closest('.mark-menu') && !e.target.closest('.mark-link')) {
                menu.classList.remove('show');
                document.removeEventListener('click', closeMenu);
            }
        });
    }, 0);
}

async function markAs(imageIndex, status) {
    const imagePath = currentPair[imageIndex - 1];
    
    if (!imageData[imagePath]) {
        imageData[imagePath] = { score: 0, comparisons: 0 };
    }
    
    imageData[imagePath].status = status;
    
    // Close menu
    document.getElementById('mark-menu-' + imageIndex).classList.remove('show');
    
    // Visual feedback
    const wrapper = document.querySelector('#image' + imageIndex).closest('.image-wrapper');
    wrapper.style.animation = 'flash 0.3s';
    setTimeout(() => wrapper.style.animation = '', 300);
    
    await saveScores();
    
    // Don't auto-advance if marking as "almost" or if both have wow status
    const otherIndex = imageIndex === 1 ? 2 : 1;
    const otherImage = currentPair[otherIndex - 1];
    const bothWow = imageData[imagePath]?.status === 'wow' && imageData[otherImage]?.status === 'wow';
    
    if (status !== 'almost' && !bothWow) {
        setTimeout(loadNewPair, 300);
    }
}

async function markWow(imageIndex) {
    const imagePath = currentPair[imageIndex - 1];
    
    if (!imageData[imagePath]) {
        imageData[imagePath] = { score: 0, comparisons: 0 };
    }
    
    // Add 100 points and mark as wow
    imageData[imagePath].score += 100;
    imageData[imagePath].status = 'wow';
    
    await saveScores();
    updateStats();
    
    // If both images are marked as wow, don't auto-advance
    const otherIndex = imageIndex === 1 ? 2 : 1;
    const otherImage = currentPair[otherIndex - 1];
    if (imageData[otherImage]?.status !== 'wow') {
        loadNewPair();
    }
}

async function reloadImage(imageIndex) {
    // Get a new random image that's not the current one
    const currentImage = currentPair[imageIndex - 1];
    const availableImages = getUncomparedImages().filter(img => 
        img !== currentPair[0] && img !== currentPair[1]
    );
    
    if (availableImages.length === 0) {
        alert('No more images available');
        return;
    }
    
    const newImage = availableImages[Math.floor(Math.random() * availableImages.length)];
    currentPair[imageIndex - 1] = newImage;
    
    // Update the display
    const img = document.getElementById('image' + imageIndex);
    img.src = '/api/image?path=' + encodeURIComponent(newImage);
    
    // Visual feedback
    img.style.opacity = '0';
    setTimeout(() => img.style.opacity = '1', 100);
}

function chooseBoth() {
    // Skip both images without changing scores
    loadNewPair();
}

function skipBoth() {
    // Skip both images without changing scores
    loadNewPair();
}

function loadNewPair() {
    const availableImages = getUncomparedImages();
    
    if (availableImages.length < 2) {
        document.querySelector('.comparison-container').innerHTML = 
            '<div style="text-align: center; padding: 50px;"><h2>No more images to compare!</h2></div>';
        return;
    }
    
    // Get two random images
    const shuffled = availableImages.sort(() => 0.5 - Math.random());
    currentPair = [shuffled[0], shuffled[1]];
    
    // Update display
    const img1 = document.getElementById('image1');
    const img2 = document.getElementById('image2');
    
    img1.src = '/api/image?path=' + encodeURIComponent(currentPair[0]);
    img2.src = '/api/image?path=' + encodeURIComponent(currentPair[1]);
    
    // Add click handlers for choosing
    img1.onclick = () => chooseImage(0);
    img2.onclick = () => chooseImage(1);
    
    updateStats();
}

async function chooseImage(winnerIndex) {
    const winner = currentPair[winnerIndex];
    const loser = currentPair[1 - winnerIndex];
    
    // Update scores
    if (!imageData[winner]) imageData[winner] = { score: 0, comparisons: 0 };
    if (!imageData[loser]) imageData[loser] = { score: 0, comparisons: 0 };
    
    imageData[winner].score += 1;
    imageData[winner].comparisons += 1;
    imageData[loser].comparisons += 1;
    
    // Visual feedback
    const winnerImg = document.getElementById('image' + (winnerIndex + 1));
    winnerImg.style.transform = 'scale(1.05)';
    winnerImg.style.boxShadow = '0 0 20px #4CAF50';
    
    await saveScores();
    
    setTimeout(() => {
        winnerImg.style.transform = '';
        winnerImg.style.boxShadow = '';
        loadNewPair();
    }, 300);
}

async function saveScores() {
    try {
        const response = await fetch('/api/scores', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(imageData)
        });
        
        if (!response.ok) {
            console.error('Failed to save scores');
        }
    } catch (error) {
        console.error('Error saving scores:', error);
    }
}

function updateStats() {
    let totalComparisons = 0;
    Object.values(imageData).forEach(data => {
        totalComparisons += data.comparisons || 0;
    });
    
    document.getElementById('total-comparisons').textContent = Math.floor(totalComparisons / 2);
    document.getElementById('images-remaining').textContent = getUncomparedImages().length;
}

async function resetScores() {
    if (!confirm('Are you sure you want to reset all scores? This cannot be undone!')) {
        return;
    }
    
    imageData = {};
    images.forEach(img => {
        if (img.startsWith(settings.sourcePath)) {
            imageData[img] = { score: 0, comparisons: 0 };
        }
    });
    
    await saveScores();
    updateStats();
    loadNewPair();
}

// Tab switching
async function showTab(tabName) {
    document.querySelectorAll('.tab-content').forEach(tab => {
        tab.classList.remove('active');
    });
    document.querySelectorAll('.tab-button').forEach(btn => {
        btn.classList.remove('active');
    });

    document.getElementById(tabName + '-tab').classList.add('active');
    if (event && event.target) {
        event.target.classList.add('active');
    }

    if (tabName === 'results') {
        updateResultsTab();
    } else if (tabName === 'explorer') {
        loadDirectoryTree();
        // Restore view state
        const savedViewState = localStorage.getItem('explorerFullWidth');
        if (savedViewState === 'true' && !isFullWidthView) {
            toggleExplorerView();
        }
    } else if (tabName === 'generate') {
        loadSDModels();
        loadRecentGenerations();
    }
}

// Results tab functions
function updateResultsTab() {
    // Get all images with scores
    const scoredImages = Object.entries(imageData)
        .filter(([path, data]) => path.startsWith(settings.sourcePath))
        .sort((a, b) => b[1].score - a[1].score);
    
    // Update counts
    const totalImages = scoredImages.length;
    const wowCount = scoredImages.filter(([_, data]) => data.status === 'wow').length;
    const fixCount = scoredImages.filter(([_, data]) => data.status === 'face-fix').length;
    
    document.getElementById('total-images').textContent = totalImages;
    document.getElementById('wow-count').textContent = wowCount;
    document.getElementById('fix-count').textContent = fixCount;
    
    // Apply filter
    let filtered = filterResults(currentFilter);
    document.getElementById('showing-count').textContent = filtered.length;
    
    // Pagination
    const totalPages = Math.ceil(filtered.length / itemsPerPage);
    document.getElementById('total-pages').textContent = totalPages;
    document.getElementById('current-page').textContent = currentPage;
    
    // Enable/disable pagination buttons
    document.getElementById('prev-page').disabled = currentPage === 1;
    document.getElementById('next-page').disabled = currentPage === totalPages;
    
    // Display current page
    const start = (currentPage - 1) * itemsPerPage;
    const end = start + itemsPerPage;
    const pageItems = filtered.slice(start, end);
    
    displayResults(pageItems);
}

function filterResults(filter) {
    currentFilter = filter;
    
    // Update active button
    document.querySelectorAll('.filter-button').forEach(btn => {
        btn.classList.remove('active');
    });
    event.target.classList.add('active');
    
    // Filter images
    let filtered = Object.entries(imageData)
        .filter(([path, data]) => path.startsWith(settings.sourcePath));
    
    switch(filter) {
        case 'wow':
            filtered = filtered.filter(([_, data]) => data.status === 'wow');
            break;
        case 'face-fix':
            filtered = filtered.filter(([_, data]) => data.status === 'face-fix');
            break;
        case 'deformed':
            filtered = filtered.filter(([_, data]) => data.status === 'deformed');
            break;
        case 'artifact':
            filtered = filtered.filter(([_, data]) => data.status === 'artifact');
            break;
        case 'almost':
            filtered = filtered.filter(([_, data]) => data.status === 'almost');
            break;
        case 'bad':
            filtered = filtered.filter(([_, data]) => data.status === 'bad');
            break;
        case 'unmarked':
            filtered = filtered.filter(([_, data]) => !data.status);
            break;
    }
    
    // Sort by score
    filtered.sort((a, b) => b[1].score - a[1].score);
    
    // Reset to page 1
    currentPage = 1;
    
    updateResultsTab();
    return filtered;
}

function displayResults(items) {
    const grid = document.getElementById('results-grid');
    grid.innerHTML = '';
    
    items.forEach(([path, data], index) => {
        const item = document.createElement('div');
        item.className = 'result-item';
        
        const globalIndex = (currentPage - 1) * itemsPerPage + index;
        
        const statusLabels = {
            'wow': 'WOW',
            'face-fix': 'FACE FIX',
            'deformed': 'DEFORMED',
            'artifact': 'ARTIFACT',
            'almost': 'ALMOST',
            'bad': 'BAD'
        };
        
        let html = '<img src="/api/image?path=' + encodeURIComponent(path) + '" loading="lazy" alt="Result image">';
        
        if (data.status) {
            html += '<div class="status-badge">';
            html += statusLabels[data.status] || data.status;
            html += '<span class="remove-status" onclick="removeStatus(\\'' + path.replace(/'/g, "\\\\'") + '\\'); event.stopPropagation();">×</span>';
            html += '</div>';
        }
        
        html += '<button class="edit-score" onclick="editScore(\\'' + path.replace(/'/g, "\\\\'") + '\\'); event.stopPropagation();">✏️</button>';
        html += '<div class="result-info">';
        html += '<div class="result-rank">#' + (globalIndex + 1) + '</div>';
        html += '<div class="result-score">Score: ' + data.score + '</div>';
        html += '</div>';
        
        item.innerHTML = html;
        
        item.onclick = (e) => {
            if (!e.target.classList.contains('edit-score')) {
                openLightbox(path);
            }
        };
        
        grid.appendChild(item);
    });
}

function previousPage() {
    if (currentPage > 1) {
        currentPage--;
        updateResultsTab();
    }
}

function nextPage() {
    const filtered = filterResults(currentFilter);
    const totalPages = Math.ceil(filtered.length / itemsPerPage);
    
    if (currentPage < totalPages) {
        currentPage++;
        updateResultsTab();
    }
}

async function removeStatus(imagePath) {
    if (imageData[imagePath]) {
        delete imageData[imagePath].status;
        await saveScores();
        updateResultsTab();
    }
}

function editScore(imagePath) {
    const currentScore = imageData[imagePath]?.score || 0;
    const newScore = prompt('Enter new score:', currentScore);
    
    if (newScore !== null && !isNaN(newScore)) {
        if (!imageData[imagePath]) {
            imageData[imagePath] = { score: 0, comparisons: 0 };
        }
        imageData[imagePath].score = parseInt(newScore);
        saveScores();
        updateResultsTab();
    }
}

// Lightbox functions
function openLightbox(imagePath) {
    const lightbox = document.getElementById('lightbox');
    const img = document.getElementById('lightbox-image');
    
    // Get list of current images for navigation
    if (currentFilter === 'all') {
        lightboxImageList = Object.entries(imageData)
            .filter(([path]) => path.startsWith(settings.sourcePath))
            .sort((a, b) => b[1].score - a[1].score)
            .map(([path]) => path);
    } else {
        lightboxImageList = filterResults(currentFilter).map(([path]) => path);
    }
    
    lightboxCurrentIndex = lightboxImageList.indexOf(imagePath);
    
    img.src = '/api/image?path=' + encodeURIComponent(imagePath);
    lightbox.style.display = 'flex';
    
    updateLightboxScore();
    resetZoom();
}

function closeLightbox() {
    document.getElementById('lightbox').style.display = 'none';
    resetZoom();
}

function navigateLightbox(direction) {
    lightboxCurrentIndex += direction;
    
    if (lightboxCurrentIndex < 0) {
        lightboxCurrentIndex = lightboxImageList.length - 1;
    } else if (lightboxCurrentIndex >= lightboxImageList.length) {
        lightboxCurrentIndex = 0;
    }
    
    const imagePath = lightboxImageList[lightboxCurrentIndex];
    document.getElementById('lightbox-image').src = '/api/image?path=' + encodeURIComponent(imagePath);
    
    updateLightboxScore();
    resetZoom();
}

function updateLightboxScore() {
    const imagePath = lightboxImageList[lightboxCurrentIndex];
    const score = imageData[imagePath]?.score || 0;
    document.getElementById('lightbox-score').textContent = score;
}

let scoreAdjustInterval;

function startAdjustScore(direction) {
    adjustScore(direction);
    scoreAdjustInterval = setInterval(() => adjustScore(direction), 100);
}

function stopAdjustScore() {
    clearInterval(scoreAdjustInterval);
}

async function adjustScore(direction) {
    const imagePath = lightboxImageList[lightboxCurrentIndex];
    
    if (!imageData[imagePath]) {
        imageData[imagePath] = { score: 0, comparisons: 0 };
    }
    
    imageData[imagePath].score += direction;
    updateLightboxScore();
    
    // Debounce saving
    clearTimeout(window.scoreSaveTimeout);
    window.scoreSaveTimeout = setTimeout(() => {
        saveScores();
        updateResultsTab();
    }, 500);
}

function toggleTrueFullscreen() {
    const lightbox = document.getElementById('lightbox');
    const fullscreenBtn = document.querySelector('.lightbox-fullscreen');
    const scoreControls = document.querySelector('.lightbox-score-controls');
    const prevBtn = document.querySelector('.lightbox-prev');
    const nextBtn = document.querySelector('.lightbox-next');
    const img = document.getElementById('lightbox-image');
    
    if (!document.fullscreenElement) {
        lightbox.requestFullscreen().then(() => {
            // In fullscreen - maximize image
            img.style.maxWidth = '100%';
            img.style.maxHeight = '100%';
            fullscreenBtn.textContent = '⤦';
            
            // Hide voting controls in fullscreen
            if (scoreControls) scoreControls.style.display = 'none';
            if (prevBtn) prevBtn.style.display = 'none';
            if (nextBtn) nextBtn.style.display = 'none';
        }).catch(err => {
            console.error('Error attempting to enable fullscreen: ' + err.message);
        });
    } else {
        document.exitFullscreen();
    }
}

// Export functions
async function exportResults() {
    try {
        const response = await fetch('/api/export', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ type: 'best' })
        });
        
        if (response.ok) {
            const result = await response.json();
            alert('Successfully exported ' + result.count + ' images to ' + settings.exportPath);
        } else {
            alert('Export failed');
        }
    } catch (error) {
        console.error('Error exporting:', error);
        alert('Export failed: ' + error.message);
    }
}

async function exportByStatus(status) {
    try {
        const response = await fetch('/api/export', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ type: status })
        });
        
        if (response.ok) {
            const result = await response.json();
            const folder = status === 'best' ? settings.exportPath : settings.exportPath + '/' + status;
            alert('Successfully exported ' + result.count + ' ' + status + ' images to ' + folder);
        } else {
            alert('Export failed');
        }
    } catch (error) {
        console.error('Error exporting:', error);
        alert('Export failed: ' + error.message);
    }
}

// Settings functions
async function updateSourcePath() {
    const newPath = document.getElementById('source-path').value;
    if (newPath && newPath !== settings.sourcePath) {
        settings.sourcePath = newPath;
        await saveSettings();
        location.reload();
    }
}

async function updateExportPath() {
    const newPath = document.getElementById('export-path').value;
    if (newPath && newPath !== settings.exportPath) {
        settings.exportPath = newPath;
        await saveSettings();
    }
}

async function saveSettings() {
    try {
        const response = await fetch('/api/settings', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(settings)
        });
        
        if (!response.ok) {
            alert('Failed to save settings');
        }
    } catch (error) {
        console.error('Error saving settings:', error);
        alert('Failed to save settings');
    }
}

async function loadRecentDirectories() {
    if (settings.recentDirs && settings.recentDirs.length > 0) {
        const select = document.getElementById('recent-dirs');
        select.innerHTML = '<option value="">-- Select recent directory --</option>';
        
        settings.recentDirs.forEach(dir => {
            const option = document.createElement('option');
            option.value = dir;
            option.textContent = dir;
            select.appendChild(option);
        });
    }
}

function selectRecentDir() {
    const select = document.getElementById('recent-dirs');
    const selectedDir = select.value;
    
    if (selectedDir) {
        document.getElementById('source-path').value = selectedDir;
        updateSourcePath();
    }
}

async function loadScoresInfo() {
    try {
        const response = await fetch('/api/scores-info');
        if (response.ok) {
            const info = await response.json();
            document.getElementById('scores-info').textContent = 
                'Using scores file: ' + info.scoresFile;
            
            // Show info about recent directories
            if (info.recentDirs && info.recentDirs.length > 0) {
                let infoText = 'Recent directories:\\n';
                info.recentDirs.forEach(dir => {
                    infoText += dir.path + ' (' + dir.imageCount + ' scored)';
                    if (dir.isCurrent) infoText += ' [CURRENT]';
                    infoText += '\\n';
                });
                console.log(infoText);
            }
        }
    } catch (error) {
        console.error('Error loading scores info:', error);
    }
}

// Continue in next part...// Explorer tab functions
async function loadDirectoryTree() {
    const debugPath = '/media/ai/Lexar/Other/Gen';
    console.log('Loading directory tree from:', debugPath);
    
    try {
        const simpleResponse = await fetch('/api/simple-directory-tree?path=' + encodeURIComponent(debugPath));
        const simpleResult = await simpleResponse.json();
        console.log('Simple directory result:', simpleResult);
        
        // Now try the full tree
        const response = await fetch('/api/directory-tree?path=' + encodeURIComponent(debugPath));
        
        if (!response.ok) {
            console.error('Directory tree request failed:', response.status);
            return;
        }
        
        const directories = await response.json();
        console.log('Received directories:', directories);
        
        const container = document.getElementById('directory-list');
        container.innerHTML = '';
        
        if (directories.length === 0) {
            container.innerHTML = '<p style="color: #999;">No directories with images found</p>';
            return;
        }
        
        // Render directory tree
        renderDirectoryTree(directories, container, 0);
        
        // Try to expand and select the default directory
        const defaultPath = '/media/ai/Lexar/Other/Gen/incoming/output';
        setTimeout(() => {
            const defaultItem = document.querySelector('.dir-item[data-path="' + CSS.escape(defaultPath) + '"]');
            if (defaultItem) {
                console.log('Found default directory item, selecting it');
                selectDirectory(defaultPath, defaultItem);
            }
        }, 100);
        
    } catch (error) {
        console.error('Error loading directory tree:', error);
        document.getElementById('directory-list').innerHTML = 
            '<p style="color: #f44;">Error loading directories: ' + error.message + '</p>';
    }
}

function renderDirectoryTree(directories, container, level) {
    directories.forEach(dir => {
        const item = document.createElement('div');
        item.className = 'dir-item';
        item.style.paddingLeft = (level * 20 + 10) + 'px';
        item.setAttribute('data-path', dir.path);
        
        let html = '';
        if (dir.hasSubdirs) {
            html += '<span class="dir-toggle" onclick="toggleSubdirs(this, \\'' + dir.path.replace(/'/g, "\\\\'") + '\\')">▶</span> ';
        } else {
            html += '<span class="dir-spacer"></span>';
        }
        html += dir.name;
        
        item.innerHTML = html;
        
        item.onclick = function(e) {
            if (!e.target.classList.contains('dir-toggle')) {
                selectDirectory(dir.path, this);
            }
        };
        
        container.appendChild(item);
        
        if (dir.subdirs && dir.subdirs.length > 0) {
            const subdirContainer = document.createElement('div');
            subdirContainer.className = 'subdirs collapsed';
            subdirContainer.setAttribute('data-parent', dir.path);
            renderDirectoryTree(dir.subdirs, subdirContainer, level + 1);
            container.appendChild(subdirContainer);
        }
    });
}

function toggleSubdirs(toggleElement, dirPath) {
    const subdirs = document.querySelector('.subdirs[data-parent="' + CSS.escape(dirPath) + '"]');
    if (subdirs) {
        subdirs.classList.toggle('collapsed');
        toggleElement.textContent = subdirs.classList.contains('collapsed') ? '▶' : '▼';
    }
}

async function selectDirectory(path, element, autoExpand = true) {
    // Update active state
    document.querySelectorAll('.dir-item').forEach(item => {
        item.classList.remove('active');
    });
    element.classList.add('active');
    
    explorerCurrentPath = path;
    document.getElementById('current-dir-name').textContent = path.split('/').pop();
    
    // Load images from directory
    const response = await fetch('/api/directory-images?path=' + encodeURIComponent(path));
    if (response.ok) {
        const data = await response.json();
        explorerImages = data.images;
        explorerTags = data.allTags;
        
        // Auto-expand to deepest subdirectory if requested and only one subdirectory exists
        if (autoExpand && data.subdirectories && data.subdirectories.length === 1) {
            const subdirPath = data.subdirectories[0];
            const subdirElement = document.querySelector('.dir-item[data-path="' + CSS.escape(subdirPath) + '"]');
            if (subdirElement) {
                setTimeout(() => selectDirectory(subdirPath, subdirElement, true), 100);
                return;
            }
        }
        
        // Update tag filter dropdown
        const tagFilter = document.getElementById('explorer-tag-filter');
        tagFilter.innerHTML = '<option value="">All tags</option>';
        explorerTags.forEach(tag => {
            const option = document.createElement('option');
            option.value = tag;
            option.textContent = tag;
            tagFilter.appendChild(option);
        });
        
        // Force date-desc sort on first load if it's the default
        const sortSelect = document.getElementById('explorer-sort');
        if (sortSelect.value === 'date-desc' && !window.explorerSortApplied) {
            window.explorerSortApplied = true;
        }
        
        displayExplorerImages(explorerImages);
        document.getElementById('dir-image-count').textContent = explorerImages.length + ' images';
    }
}

function displayExplorerImages(images) {
    const grid = document.getElementById('explorer-grid');
    grid.innerHTML = '';
    
    if (images.length === 0) {
        grid.innerHTML = '<p style="text-align: center; color: #999;">No images in this directory</p>';
        return;
    }
    
    images.forEach(img => {
        const item = document.createElement('div');
        item.className = 'explorer-item' + (isFullWidthView ? ' full-width' : '');
        item.setAttribute('data-path', img.path);
        
        const safeId = img.path.replace(/[^a-zA-Z0-9]/g, '_');
        
        const checkboxHtml = isSelectMode ? 
            '<input type="checkbox" class="select-checkbox" onclick="toggleImageSelection(\\'' + 
            img.path.replace(/'/g, "\\\\'") + '\\', event)">' : '';
        
        let html = checkboxHtml;
        html += '<img src="/api/image?path=' + encodeURIComponent(img.path) + '" loading="lazy" alt="' + img.name + '">';
        html += '<div class="explorer-item-info">';
        html += '<div class="explorer-item-name" title="' + img.name + '">' + img.name + '</div>';
        
        if (img.status) {
            html += '<div class="explorer-status">' + img.status + '</div>';
        }
        
        html += '<div class="explorer-tags" id="tags-' + safeId + '">';
        if (img.tags && img.tags.length > 0) {
            img.tags.forEach(tag => {
                html += '<span class="tag">' + tag + '</span>';
            });
        }
        html += '</div>';
        
        html += '<div class="explorer-actions">';
        html += '<button onclick="editTags(\\'' + img.path.replace(/'/g, "\\\\'") + '\\')">Tags</button>';
        html += '<button onclick="useForGeneration(\\'' + img.path.replace(/'/g, "\\\\'") + '\\')">Generate</button>';
        html += '</div>';
        html += '</div>';
        
        item.innerHTML = html;
        
        // Add click handler for non-button clicks
        item.onclick = function(e) {
            if (!e.target.matches('button') && !e.target.matches('input') && !e.target.matches('.tag')) {
                if (isSelectMode) {
                    const checkbox = this.querySelector('.select-checkbox');
                    if (checkbox) {
                        checkbox.checked = !checkbox.checked;
                        toggleImageSelection(img.path, e);
                    }
                } else {
                    openLightboxFromExplorer(img.path);
                }
            }
        };
        
        grid.appendChild(item);
    });
}

async function editTags(imagePath) {
    const img = explorerImages.find(i => i.path === imagePath);
    if (!img) return;
    
    const safeId = imagePath.replace(/[^a-zA-Z0-9]/g, '_');
    const container = document.getElementById('tags-' + safeId);
    
    // Create inline editor
    const currentTags = img.tags || [];
    
    let editorHtml = '<div class="tag-editor">';
    editorHtml += '<input type="text" id="tag-input-' + safeId + '" placeholder="Add tag...">';
    editorHtml += '<select id="tag-select-' + safeId + '">';
    editorHtml += '<option value="">Common tags...</option>';
    
    // Add common tags
    const commonTags = ['favorite', 'best', 'good', 'ok', 'bad', 'delete', 'reference', 'inspiration'];
    commonTags.forEach(tag => {
        if (!currentTags.includes(tag)) {
            editorHtml += '<option value="' + tag + '">' + tag + '</option>';
        }
    });
    
    // Add existing tags from all images
    explorerTags.forEach(tag => {
        if (!currentTags.includes(tag) && !commonTags.includes(tag)) {
            editorHtml += '<option value="' + tag + '">' + tag + '</option>';
        }
    });
    
    editorHtml += '</select>';
    editorHtml += '<button onclick="saveTags(\\'' + imagePath.replace(/'/g, "\\\\'") + '\\')">Save</button>';
    editorHtml += '<button onclick="cancelTagEdit(\\'' + imagePath.replace(/'/g, "\\\\'") + '\\')">Cancel</button>';
    editorHtml += '</div>';
    
    // Show current tags with remove buttons
    editorHtml += '<div class="current-tags">';
    currentTags.forEach(tag => {
        editorHtml += '<span class="tag editable">' + tag;
        editorHtml += '<span class="remove-tag" onclick="removeTag(\\'' + imagePath.replace(/'/g, "\\\\'") + '\\', \\'' + tag + '\\')">×</span>';
        editorHtml += '</span>';
    });
    editorHtml += '</div>';
    
    container.innerHTML = editorHtml;
    
    // Focus input
    const input = document.getElementById('tag-input-' + safeId);
    const select = document.getElementById('tag-select-' + safeId);
    
    input.focus();
    
    // Handle select change
    select.onchange = function() {
        if (this.value) {
            input.value = this.value;
            this.value = '';
            input.focus();
        }
    };
    
    // Handle enter key
    input.onkeypress = function(e) {
        if (e.key === 'Enter') {
            saveTags(imagePath);
        }
    };
}

async function saveTags(imagePath) {
    const img = explorerImages.find(i => i.path === imagePath);
    if (!img) return;
    
    const safeId = imagePath.replace(/[^a-zA-Z0-9]/g, '_');
    
    const input = document.getElementById('tag-input-' + safeId);
    const currentTags = img.tags || [];
    
    // Add new tag if provided
    if (input && input.value.trim()) {
        const newTag = input.value.trim().toLowerCase();
        if (!currentTags.includes(newTag)) {
            currentTags.push(newTag);
        }
    }
    
    // Update local data
    img.tags = currentTags;
    
    // Save to server
    try {
        const response = await fetch('/api/image-tags', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
                imagePath: imagePath,
                tags: currentTags,
                directory: explorerCurrentPath
            })
        });
        
        if (response.ok) {
            // Update tag list
            if (!explorerTags.includes(input.value.trim().toLowerCase()) && input.value.trim()) {
                explorerTags.push(input.value.trim().toLowerCase());
                explorerTags.sort();
            }
            
            // Refresh display
            cancelTagEdit(imagePath);
            
            // Update tag filter dropdown
            const tagFilter = document.getElementById('explorer-tag-filter');
            if (tagFilter.value) {
                filterExplorerImages();
            }
        }
    } catch (error) {
        console.error('Error saving tags:', error);
    }
}

function cancelTagEdit(imagePath) {
    const img = explorerImages.find(i => i.path === imagePath);
    if (!img) return;
    
    const safeId = imagePath.replace(/[^a-zA-Z0-9]/g, '_');
    const container = document.getElementById('tags-' + safeId);
    
    // Restore normal tag display
    let html = '';
    if (img.tags && img.tags.length > 0) {
        img.tags.forEach(tag => {
            html += '<span class="tag">' + tag + '</span>';
        });
    }
    
    container.innerHTML = html;
}

async function removeTag(imagePath, tagToRemove) {
    const img = explorerImages.find(i => i.path === imagePath);
    if (!img || !img.tags) return;
    
    img.tags = img.tags.filter(tag => tag !== tagToRemove);
    await saveTags(imagePath);
}

// Filter explorer images
function filterExplorerImages() {
    const searchText = document.getElementById('explorer-search').value.toLowerCase();
    const tagFilter = document.getElementById('explorer-tag-filter').value;
    const statusFilter = document.getElementById('explorer-status-filter').value;
    const sortBy = document.getElementById('explorer-sort').value;
    const hideBad = document.getElementById('hide-bad').checked;
    const dateFrom = document.getElementById('date-from').value;
    const dateTo = document.getElementById('date-to').value;
    
    // Debug date filtering
    if (dateFrom || dateTo) {
        console.log('=== DATE FILTER DEBUG ===');
        console.log('Filter range:', { from: dateFrom || 'none', to: dateTo || 'none' });
        console.log('Total images before filter:', explorerImages.length);
        
        // Show first 10 images with their dates
        console.log('First 10 images:', explorerImages.slice(0, 10).map(img => {
            if (!img.mtime) return { name: img.name, mtime: 'NO DATE' };
            const imgDate = new Date(img.mtime);
            return {
                name: img.name,
                mtime: img.mtime,
                UTC: imgDate.toISOString().split('T')[0],
                local: imgDate.getFullYear() + '-' + String(imgDate.getMonth() + 1).padStart(2, '0') + '-' + String(imgDate.getDate()).padStart(2, '0'),
                localTime: imgDate.toString()
            };
        }));
    }
    
    let filtered = explorerImages.filter(img => {
        if (searchText && !img.name.toLowerCase().includes(searchText)) {
            return false;
        }
        
        if (tagFilter && (!img.tags || !img.tags.includes(tagFilter))) {
            return false;
        }
        
        if (statusFilter) {
            if (statusFilter === 'none' && img.status) return false;
            if (statusFilter !== 'none' && img.status !== statusFilter) return false;
        }
        
        if (hideBad && img.status === 'bad') {
            return false;
        }
        
        // Date range filtering
        if ((dateFrom || dateTo) && img.mtime) {
            const imgDate = new Date(img.mtime);
            
            // Convert to local date string for comparison (YYYY-MM-DD)
            const year = imgDate.getFullYear();
            const month = String(imgDate.getMonth() + 1).padStart(2, '0');
            const day = String(imgDate.getDate()).padStart(2, '0');
            const imgDateStr = year + '-' + month + '-' + day;
            
            if (dateFrom && imgDateStr < dateFrom) {
                return false;
            }
            if (dateTo && imgDateStr > dateTo) {
                return false;
            }
        }
        
        return true;
    });
    
    // Sort images
    if (sortBy === 'name') {
        filtered.sort((a, b) => a.name.localeCompare(b.name));
    } else if (sortBy === 'score-desc') {
        filtered.sort((a, b) => (b.score || 0) - (a.score || 0));
    } else if (sortBy === 'score-asc') {
        filtered.sort((a, b) => (a.score || 0) - (b.score || 0));
    } else if (sortBy === 'date-desc' || sortBy === '') {
        // Default to date-desc if no sort specified
        filtered.sort((a, b) => {
            if (!a.mtime && !b.mtime) return 0;
            if (!a.mtime) return 1;
            if (!b.mtime) return -1;
            return new Date(b.mtime) - new Date(a.mtime);
        });
    } else if (sortBy === 'date-asc') {
        filtered.sort((a, b) => {
            if (!a.mtime && !b.mtime) return 0;
            if (!a.mtime) return -1;
            if (!b.mtime) return 1;
            return new Date(a.mtime) - new Date(b.mtime);
        });
    }
    
    if (dateFrom || dateTo) {
        console.log('Filtered images count:', filtered.length);
        console.log('=== END DATE FILTER DEBUG ===');
    }
    
    displayExplorerImages(filtered);
    document.getElementById('dir-image-count').textContent = filtered.length + ' of ' + explorerImages.length + ' images';
}

// Continue in next part...// Final part

// Lightbox functions for explorer
function openLightboxFromExplorer(imagePath) {
    const lightbox = document.getElementById('lightbox');
    const img = document.getElementById('lightbox-image');
    
    lightboxImageList = explorerImages.map(i => i.path);
    lightboxCurrentIndex = lightboxImageList.indexOf(imagePath);
    
    img.src = '/api/image?path=' + encodeURIComponent(imagePath);
    lightbox.style.display = 'flex';
    
    // Hide score controls since we're in explorer
    document.querySelector('.lightbox-score-controls').style.display = 'none';
    
    resetZoom();
}

// Zoom functions
function resetZoom() {
    lightboxZoom = 1;
    lightboxPanX = 0;
    lightboxPanY = 0;
    updateZoomTransform();
}

function updateZoomTransform() {
    const img = document.getElementById('lightbox-image');
    const translateX = -50 + (lightboxPanX / window.innerWidth * 100);
    const translateY = -50 + (lightboxPanY / window.innerHeight * 100);
    img.style.transform = 'translate(' + translateX + '%, ' + translateY + '%) scale(' + lightboxZoom + ')';
}

// Selection mode
function toggleSelectMode() {
    isSelectMode = \!isSelectMode;
    const bulkActions = document.getElementById('bulk-actions');
    const button = document.querySelector('.toggle-select-mode');
    
    if (isSelectMode) {
        bulkActions.style.display = 'block';
        button.textContent = 'Exit Select Mode';
        document.querySelectorAll('.explorer-item').forEach(item => {
            item.classList.add('selectable');
        });
    } else {
        bulkActions.style.display = 'none';
        button.textContent = 'Select Mode';
        document.querySelectorAll('.explorer-item').forEach(item => {
            item.classList.remove('selectable');
            item.classList.remove('selected');
        });
        selectedImages.clear();
        updateSelectionCount();
    }
}

function toggleImageSelection(imagePath, event) {
    event.stopPropagation();
    
    const item = document.querySelector('.explorer-item[data-path="' + CSS.escape(imagePath) + '"]');
    
    if (selectedImages.has(imagePath)) {
        selectedImages.delete(imagePath);
        item.classList.remove('selected');
    } else {
        selectedImages.add(imagePath);
        item.classList.add('selected');
    }
    
    updateSelectionCount();
}

function selectAllImages() {
    const filtered = filterExplorerImagesInternal();
    filtered.forEach(img => {
        selectedImages.add(img.path);
        const item = document.querySelector('.explorer-item[data-path="' + CSS.escape(img.path) + '"]');
        if (item) {
            item.classList.add('selected');
            const checkbox = item.querySelector('.select-checkbox');
            if (checkbox) checkbox.checked = true;
        }
    });
    updateSelectionCount();
}

function deselectAllImages() {
    selectedImages.clear();
    document.querySelectorAll('.explorer-item').forEach(item => {
        item.classList.remove('selected');
        const checkbox = item.querySelector('.select-checkbox');
        if (checkbox) checkbox.checked = false;
    });
    updateSelectionCount();
}

function updateSelectionCount() {
    document.getElementById('selection-count').textContent = selectedImages.size + ' selected';
}

function filterExplorerImagesInternal() {
    const searchText = document.getElementById('explorer-search').value.toLowerCase();
    const tagFilter = document.getElementById('explorer-tag-filter').value;
    const statusFilter = document.getElementById('explorer-status-filter').value;
    const hideBad = document.getElementById('hide-bad').checked;
    const dateFrom = document.getElementById('date-from').value;
    const dateTo = document.getElementById('date-to').value;
    
    return explorerImages.filter(img => {
        if (searchText && \!img.name.toLowerCase().includes(searchText)) {
            return false;
        }
        
        if (tagFilter && (\!img.tags || \!img.tags.includes(tagFilter))) {
            return false;
        }
        
        if (statusFilter) {
            if (statusFilter === 'none' && img.status) return false;
            if (statusFilter \!== 'none' && img.status \!== statusFilter) return false;
        }
        
        if (hideBad && img.status === 'bad') {
            return false;
        }
        
        if ((dateFrom || dateTo) && img.mtime) {
            const imgDate = new Date(img.mtime);
            const imgDateStr = imgDate.toISOString().split('T')[0];
            
            if (dateFrom && imgDateStr < dateFrom) return false;
            if (dateTo && imgDateStr > dateTo) return false;
        }
        
        return true;
    });
}

async function bulkMarkStatus(status) {
    if (selectedImages.size === 0) {
        alert('No images selected');
        return;
    }
    
    const updates = [];
    for (const imagePath of selectedImages) {
        if (\!imageData[imagePath]) {
            imageData[imagePath] = { score: 0, comparisons: 0 };
        }
        
        if (status === 'bad') {
            imageData[imagePath].score = 0;
            imageData[imagePath].status = 'bad';
        } else {
            imageData[imagePath].status = status;
        }
        
        // Update in explorerImages too
        const img = explorerImages.find(i => i.path === imagePath);
        if (img) {
            img.status = status;
            if (status === 'bad') img.score = 0;
        }
    }
    
    // Save scores
    await saveScores();
    
    // Re-render using filterExplorerImages to maintain sorting
    alert('Marked ' + selectedImages.size + ' images as ' + status);
    deselectAllImages();
    filterExplorerImages();
}

function bulkAdjustScore(amount) {
    if (selectedImages.size === 0) {
        alert('No images selected');
        return;
    }
    
    selectedImages.forEach(imagePath => {
        if (\!imageData[imagePath]) {
            imageData[imagePath] = { score: 0, comparisons: 0 };
        }
        imageData[imagePath].score += amount;
        
        // Update in explorerImages too
        const img = explorerImages.find(i => i.path === imagePath);
        if (img) {
            img.score = imageData[imagePath].score;
        }
    });
    
    saveScores();
    alert('Adjusted score by ' + amount + ' for ' + selectedImages.size + ' images');
}

// Add to queue
async function addSelectedToQueue() {
    if (selectedImages.size === 0) {
        alert('No images selected');
        return;
    }
    
    let added = 0;
    for (const imagePath of selectedImages) {
        if (\!generationQueue.find(item => item.path === imagePath)) {
            // Extract metadata
            let metadata = {};
            try {
                const response = await fetch('/api/image-metadata?path=' + encodeURIComponent(imagePath));
                if (response.ok) {
                    metadata = await response.json();
                    console.log('Extracted metadata for', imagePath, metadata);
                } else {
                    console.error('Failed to extract metadata:', response.status);
                }
            } catch (error) {
                console.error('Error extracting metadata:', error);
            }
            
            generationQueue.push({
                path: imagePath,
                name: imagePath.split('/').pop(),
                metadata: metadata,
                id: Date.now() + Math.random()
            });
            added++;
        }
    }
    
    updateQueueDisplay();
    alert('Added ' + added + ' images to queue');
    
    // Clear selection
    deselectAllImages();
}

// Generation functions
function setupGenerationUI() {
    // Set up ADetailer toggle
    const adetailerCheckbox = document.getElementById('adetailer-enabled');
    if (adetailerCheckbox) {
        adetailerCheckbox.addEventListener('change', function() {
            document.getElementById('adetailer-options').style.display = 
                this.checked ? 'block' : 'none';
        });
    }
    
    // Load models
    loadSDModels();
}

async function loadSDModels() {
    try {
        const response = await fetch('/api/sd-proxy/sd-models');
        if (response.ok) {
            const models = await response.json();
            const select = document.getElementById('sd-model');
            select.innerHTML = models.map(model => 
                '<option value="' + model.title + '">' + model.model_name + '</option>'
            ).join('');
        }
    } catch (error) {
        console.error('Error loading models:', error);
    }
}

function updateQueueDisplay() {
    const badge = document.getElementById('queue-count');
    if (badge) {
        badge.textContent = generationQueue.length;
        badge.style.display = generationQueue.length > 0 ? 'inline' : 'none';
    }
    
    updateUnifiedQueueDisplay();
}

function updateUnifiedQueueDisplay() {
    const container = document.getElementById('queue-grid');
    const countElement = document.getElementById('queue-items-count');
    
    if (countElement) {
        countElement.textContent = generationQueue.length;
    }
    
    if (\!container) return;
    
    if (generationQueue.length === 0) {
        container.innerHTML = '<p class="empty-message">No items in queue</p>';
        return;
    }
    
    container.innerHTML = generationQueue.map((item, index) => {
        const imageSrc = item.path || '';
        return '<div class="queue-item" data-index="' + index + '">' +
            '<img src="/api/image?path=' + encodeURIComponent(imageSrc) + '" ' +
            'onclick="editQueueItem(' + index + ')">' +
            '<div class="queue-item-controls">' +
            '<button onclick="moveQueueItem(' + index + ', -1); event.stopPropagation();" ' +
            'title="Move up" ' + (index === 0 ? 'disabled' : '') + '>↑</button>' +
            '<button onclick="moveQueueItem(' + index + ', 1); event.stopPropagation();" ' +
            'title="Move down" ' + (index === generationQueue.length - 1 ? 'disabled' : '') + '>↓</button>' +
            '<button onclick="removeFromQueue(' + index + '); event.stopPropagation();" title="Remove">×</button>' +
            '</div>' +
            '<div class="queue-item-overlay">' +
            (item.prompt ? item.prompt.substring(0, 50) + '...' : 'No prompt') +
            '</div>' +
            '</div>';
    }).join('');
}

function removeFromQueue(index) {
    generationQueue.splice(index, 1);
    updateQueueDisplay();
}

// Lightbox swipe support
function setupLightboxSwipe() {
    const lightbox = document.getElementById('lightbox');
    const img = document.getElementById('lightbox-image');
    let isPinching = false;
    
    // Ensure buttons work when zoomed
    const controls = lightbox.querySelector('.lightbox-controls');
    if (controls) {
        controls.style.zIndex = '20';
    }
    
    // Make sure close and fullscreen buttons are on top
    const closeBtn = lightbox.querySelector('.lightbox-close');
    const fullscreenBtn = lightbox.querySelector('.lightbox-fullscreen');
    if (closeBtn) closeBtn.style.zIndex = '100';
    if (fullscreenBtn) fullscreenBtn.style.zIndex = '100';
    
    lightbox.addEventListener('touchstart', (e) => {
        if (e.touches.length === 2) {
            // Pinch zoom start
            isPinching = true;
            const touch1 = e.touches[0];
            const touch2 = e.touches[1];
            pinchStartDistance = Math.hypot(
                touch2.clientX - touch1.clientX,
                touch2.clientY - touch1.clientY
            );
        } else if (e.touches.length === 1 && lightboxZoom > 1) {
            // Pan when zoomed
            isDragging = true;
            dragStartX = e.touches[0].clientX - lightboxPanX;
            dragStartY = e.touches[0].clientY - lightboxPanY;
        } else {
            touchStartX = e.changedTouches[0].screenX;
            touchStartY = e.changedTouches[0].screenY;
        }
    });
    
    lightbox.addEventListener('touchmove', (e) => {
        if (isPinching && e.touches.length === 2) {
            e.preventDefault();
            const touch1 = e.touches[0];
            const touch2 = e.touches[1];
            const currentDistance = Math.hypot(
                touch2.clientX - touch1.clientX,
                touch2.clientY - touch1.clientY
            );
            
            const scale = currentDistance / pinchStartDistance;
            lightboxZoom = Math.max(1, Math.min(5, lightboxZoom * scale));
            pinchStartDistance = currentDistance;
            
            updateZoomTransform();
        } else if (isDragging && e.touches.length === 1) {
            e.preventDefault();
            lightboxPanX = e.touches[0].clientX - dragStartX;
            lightboxPanY = e.touches[0].clientY - dragStartY;
            updateZoomTransform();
        }
    });
    
    lightbox.addEventListener('touchend', (e) => {
        if (isPinching) {
            isPinching = false;
            if (lightboxZoom < 1.2) {
                resetZoom();
            }
        } else if (isDragging) {
            isDragging = false;
        } else {
            // Check for double tap
            const currentTime = new Date().getTime();
            const tapLength = currentTime - lastTapTime;
            
            if (tapLength < 300 && tapLength > 0) {
                // Double tap detected
                e.preventDefault();
                e.stopPropagation();
                
                if (lightboxZoom > 1) {
                    // Reset zoom
                    lightboxZoom = 1;
                    lightboxPanX = 0;
                    lightboxPanY = 0;
                    updateZoomTransform();
                } else {
                    // Zoom to 2x at tap location
                    const rect = img.getBoundingClientRect();
                    const x = e.changedTouches[0].clientX - rect.left;
                    const y = e.changedTouches[0].clientY - rect.top;
                    
                    // Calculate pan to center on tap point
                    const centerX = rect.width / 2;
                    const centerY = rect.height / 2;
                    
                    lightboxZoom = 2;
                    lightboxPanX = (centerX - x) * (lightboxZoom - 1);
                    lightboxPanY = (centerY - y) * (lightboxZoom - 1);
                    
                    updateZoomTransform();
                }
            } else {
                // Single tap - wait to see if it's a double tap
                lastTapTime = currentTime;
                
                // Handle swipe after a delay
                tapTimeout = setTimeout(() => {
                    touchEndX = e.changedTouches[0].screenX;
                    touchEndY = e.changedTouches[0].screenY;
                    handleSwipe();
                }, 300);
            }
        }
    }, { passive: false });
}

function handleSwipe() {
    // Only handle swipes when not zoomed
    if (lightboxZoom > 1) return;
    
    const swipeThreshold = 50;
    const diffX = touchEndX - touchStartX;
    const diffY = touchEndY - touchStartY;
    
    // Only handle horizontal swipes
    if (Math.abs(diffX) > Math.abs(diffY) && Math.abs(diffX) > swipeThreshold) {
        if (diffX > 0) {
            // Swipe right - previous image
            navigateLightbox(-1);
        } else {
            // Swipe left - next image
            navigateLightbox(1);
        }
    }
}

// Recent generations
async function loadRecentGenerations() {
    try {
        const response = await fetch('/api/recent-generations?limit=20');
        if (response.ok) {
            const data = await response.json();
            displayRecentGenerations(data.images);
        }
    } catch (error) {
        console.error('Error loading recent generations:', error);
    }
}

function displayRecentGenerations(images) {
    const container = document.getElementById('recent-generations');
    
    if (\!container) return;
    
    if (\!images || images.length === 0) {
        container.innerHTML = '<p class="empty-message">No recent generations</p>';
        return;
    }
    
    container.innerHTML = images.map((image, idx) => {
        return '<div class="recent-item" data-path="' + image.path + '">' +
            '<img src="/api/image?path=' + encodeURIComponent(image.path) + '" ' +
            'alt="' + image.name + '" ' +
            'title="' + image.date + ' - ' + image.mode + '" ' +
            'onclick="openRecentImageFullscreen(\'' + image.path.replace(/'/g, "\\'") + '\', ' + idx + ')">' +
            '<div class="recent-item-actions">' +
            '<button onclick="event.stopPropagation(); useAsReference(\'' + image.path.replace(/'/g, "\\'") + '\')">Ref</button>' +
            '<button onclick="event.stopPropagation(); loadGeneratedImage(\'' + image.path.replace(/'/g, "\\'") + '\')">Use</button>' +
            '<button onclick="event.stopPropagation(); addRecentToQueue(\'' + image.path.replace(/'/g, "\\'") + '\')">Queue</button>' +
            '</div>' +
            '</div>';
    }).join('');
}

// Utility functions
function showNotification(message) {
    const status = document.getElementById('generation-status');
    if (status) {
        status.innerHTML = '<div class="success">' + message + '</div>';
        setTimeout(() => {
            if (status) status.innerHTML = '';
        }, 3000);
    }
}

// API monitoring
function startApiStatusMonitoring() {
    updateApiQueueStatus();
    setInterval(updateApiQueueStatus, 2000);
}

async function updateApiQueueStatus() {
    try {
        const response = await fetch('/api/queue-status');
        if (response.ok) {
            const data = await response.json();
            const statusEl = document.getElementById('api-queue-status');
            const countEl = document.getElementById('api-queue-count');
            
            if (statusEl) {
                statusEl.textContent = data.isProcessing ? 'Processing' : 'Ready';
            }
            if (countEl) {
                countEl.textContent = data.queueLength;
            }
        }
    } catch (error) {
        // Ignore errors
    }
}

// Placeholder functions for remaining features
function editQueueItem(index) {
    console.log('Edit queue item:', index);
}

function moveQueueItem(index, direction) {
    console.log('Move queue item:', index, direction);
}

function generateImage() {
    console.log('Generate image');
}

function processQueue() {
    console.log('Process queue');
}

function clearQueue() {
    if (confirm('Clear all items from queue?')) {
        generationQueue = [];
        updateQueueDisplay();
    }
}

function handleFabClick() {
    console.log('FAB clicked');
}

function useAsReference(path) {
    console.log('Use as reference:', path);
}

function loadGeneratedImage(path) {
    console.log('Load generated image:', path);
}

function addRecentToQueue(path) {
    console.log('Add recent to queue:', path);
}

function openRecentImageFullscreen(path, index) {
    console.log('Open recent fullscreen:', path, index);
}

function toggleExplorerView() {
    isFullWidthView = \!isFullWidthView;
    const button = document.querySelector('.view-toggle');
    const iconEl = document.getElementById('view-toggle-icon');
    const textEl = document.getElementById('view-toggle-text');
    
    if (isFullWidthView) {
        iconEl.textContent = '⊡';
        textEl.textContent = 'Grid';
    } else {
        iconEl.textContent = '⊞';
        textEl.textContent = 'Full';
    }
    
    // Save preference
    localStorage.setItem('explorerFullWidth', isFullWidthView);
    
    // Re-render images
    filterExplorerImages();
}

function useForGeneration(imagePath) {
    console.log('Use for generation:', imagePath);
    showTab('generate');
}

function searchByDateRange() {
    filterExplorerImages();
}

function clearDateRange() {
    document.getElementById('date-from').value = '';
    document.getElementById('date-to').value = '';
    filterExplorerImages();
}

function toggleDirectory() {
    const content = document.querySelector('.directory-content');
    const icon = document.querySelector('.dir-toggle-icon');
    
    if (content.classList.contains('collapsed')) {
        content.classList.remove('collapsed');
        icon.textContent = '▼';
    } else {
        content.classList.add('collapsed');
        icon.textContent = '▶';
    }
}

function toggleFilters() {
    const filters = document.querySelector('.explorer-filters');
    const icon = document.querySelector('.filter-toggle-icon');
    
    if (filters.classList.contains('collapsed')) {
        filters.classList.remove('collapsed');
        icon.textContent = '▼';
    } else {
        filters.classList.add('collapsed');
        icon.textContent = '▶';
    }
}

let filterTimeout;
function debounceFilter() {
    clearTimeout(filterTimeout);
    filterTimeout = setTimeout(filterExplorerImages, 300);
}

// Keyboard shortcuts
document.addEventListener('keydown', (e) => {
    // Only in lightbox
    if (document.getElementById('lightbox').style.display === 'flex') {
        if (e.key === 'ArrowLeft') {
            navigateLightbox(-1);
        } else if (e.key === 'ArrowRight') {
            navigateLightbox(1);
        } else if (e.key === 'Escape') {
            closeLightbox();
        }
    }
});

console.log('Script loaded successfully');
