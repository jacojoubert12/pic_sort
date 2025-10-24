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
let isRecentFullWidthView = false;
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
    return string.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

// Tab switching
function showTab(tabName) {
    const tabs = document.querySelectorAll('.tab-content');
    const buttons = document.querySelectorAll('.tab-button');
    
    tabs.forEach(tab => {
        tab.classList.remove('active');
    });
    
    buttons.forEach(button => {
        button.classList.remove('active');
    });
    
    const selectedTab = document.getElementById(tabName + '-tab');
    const selectedButton = document.querySelector(`[onclick="showTab('${tabName}')"]`);
    
    if (selectedTab) {
        selectedTab.classList.add('active');
    }
    
    if (selectedButton) {
        selectedButton.classList.add('active');
    }
    
    // Initialize content based on tab
    switch(tabName) {
        case 'compare':
            if (currentPair.length === 0) {
                loadNewPair();
            }
            break;
        case 'results':
            loadResults();
            break;
        case 'explorer':
            if (!explorerCurrentPath) {
                loadExplorerDirectory(settings.sourcePath);
            }
            loadDirectoryTree();
            break;
        case 'generate':
            loadRecentGenerations();
            updateQueueDisplay();
            break;
        case 'settings':
            loadSettings();
            break;
    }
}

// Image loading and display
async function loadNewPair() {
    try {
        const response = await fetch('/api/images');
        const data = await response.json();
        
        if (data.images && data.images.length >= 2) {
            currentPair = data.images.slice(0, 2);
            imageData = data.imageData || {};
            displayImages();
        } else {
            console.log('No images available for comparison');
        }
    } catch (error) {
        console.error('Error loading images:', error);
    }
}

function displayImages() {
    if (currentPair.length < 2) return;
    
    const image1 = document.getElementById('image1');
    const image2 = document.getElementById('image2');
    
    if (image1 && image2) {
        image1.src = `/images/${encodeURIComponent(currentPair[0])}`;
        image1.onclick = () => selectImage(currentPair[0]);
        
        image2.src = `/images/${encodeURIComponent(currentPair[1])}`;
        image2.onclick = () => selectImage(currentPair[1]);
    }
}

async function selectImage(imageName) {
    try {
        const response = await fetch('/api/select', {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
            },
            body: JSON.stringify({ selected: imageName })
        });
        
        if (response.ok) {
            loadNewPair();
        }
    } catch (error) {
        console.error('Error selecting image:', error);
    }
}

// Results tab
async function loadResults() {
    try {
        const response = await fetch('/api/results');
        const data = await response.json();
        
        const resultsContainer = document.getElementById('results-grid');
        if (!resultsContainer) return;
        
        if (data.results && data.results.length > 0) {
            let html = '';
            data.results.forEach(result => {
                const status = result.winner ? 'winner' : result.status || '';
                html += `
                    <div class="result-item ${status}" onclick="openLightbox(['${result.path.replace(/'/g, "\\'")}'], 0)">
                        <img src="/images/${encodeURIComponent(result.path)}" alt="${result.name}">
                        <div class="result-info">
                            <div class="result-name">${result.name}</div>
                            ${result.score ? `<div class="result-score">Score: ${result.score}</div>` : ''}
                            ${status ? `<div class="result-status">${status}</div>` : ''}
                        </div>
                    </div>
                `;
            });
            resultsContainer.innerHTML = html;
        } else {
            resultsContainer.innerHTML = '<p>No results yet</p>';
        }
    } catch (error) {
        console.error('Error loading results:', error);
    }
}

// Explorer functionality
async function loadExplorerDirectory(path) {
    try {
        const response = await fetch(`/api/explorer?path=${encodeURIComponent(path)}`);
        const data = await response.json();
        
        explorerCurrentPath = path;
        const container = document.getElementById('explorer-grid');
        const pathDisplay = document.getElementById('current-path');
        
        if (pathDisplay) {
            pathDisplay.textContent = path;
        }
        
        if (!container) return;
        
        let html = '';
        
        // Don't show directories in main grid - they go in the dropdown
        // Just add a breadcrumb for current path
        if (path !== settings.sourcePath) {
            html += `<div class="breadcrumb">
                <a href="#" onclick="loadExplorerDirectory('${settings.sourcePath.replace(/'/g, "\\'")}'); return false;">Home</a>
                ${path.substring(settings.sourcePath.length).split('/').filter(p => p).map((part, idx, arr) => {
                    const partPath = settings.sourcePath + '/' + arr.slice(0, idx + 1).join('/');
                    return ` / <a href="#" onclick="loadExplorerDirectory('${partPath.replace(/'/g, "\\'")}'); return false;">${part}</a>`;
                }).join('')}
            </div>`;
        }
        
        // Add images with pagination to prevent lag
        if (data.images) {
            explorerImages = data.images;
            // Only display itemsPerPage images at a time
            const displayImages = data.images.slice(0, itemsPerPage);
            
            displayImages.forEach(img => {
                const isSelected = selectedImages.has(img.path);
                html += `
                    <div class="explorer-item image ${isSelected ? 'selected' : ''}" data-path="${img.path.replace(/'/g, "\\'")}" onclick="handleExplorerImageClick('${img.path.replace(/'/g, "\\'")}', event)">
                        ${isSelectMode ? `<input type="checkbox" class="select-checkbox" ${isSelected ? 'checked' : ''} onclick="toggleImageSelection('${img.path.replace(/'/g, "\\'")}', event)">` : ''}
                        <img src="/images/${encodeURIComponent(img.path)}" alt="${img.name}" loading="lazy">
                        <div class="explorer-name">${img.name}</div>
                    </div>
                `;
            });
            
            // Show count if more images exist
            if (data.images.length > itemsPerPage) {
                html += `<div class="load-more-container">
                    <p>Showing ${itemsPerPage} of ${data.images.length} images</p>
                    <button onclick="loadAllExplorerImages()">Load All</button>
                </div>`;
            }
        }
        
        container.innerHTML = html;
    } catch (error) {
        console.error('Error loading explorer:', error);
    }
}

function handleExplorerImageClick(path, event) {
    if (isSelectMode) {
        toggleImageSelection(path, event);
    } else {
        openLightbox([path], 0);
    }
}

function toggleSelectMode() {
    isSelectMode = !isSelectMode;
    const selectBtn = document.getElementById('select-mode-btn');
    const bulkActions = document.getElementById('bulk-actions');
    
    if (selectBtn) {
        selectBtn.textContent = isSelectMode ? 'Cancel Selection' : 'Select Mode';
    }
    
    if (bulkActions) {
        bulkActions.style.display = isSelectMode ? 'block' : 'none';
    }
    
    if (!isSelectMode) {
        selectedImages.clear();
    }
    
    // Reload current directory to update UI
    loadExplorerDirectory(explorerCurrentPath);
}

function toggleImageSelection(path, event) {
    event.stopPropagation();
    
    if (selectedImages.has(path)) {
        selectedImages.delete(path);
    } else {
        selectedImages.add(path);
    }
    
    // Update UI
    const item = document.querySelector(`[data-path="${path.replace(/'/g, "\\'")}"]`);
    if (item) {
        item.classList.toggle('selected');
        const checkbox = item.querySelector('.select-checkbox');
        if (checkbox) {
            checkbox.checked = selectedImages.has(path);
        }
    }
    
    updateSelectionCount();
}

function updateSelectionCount() {
    const countDisplay = document.getElementById('selection-count');
    if (countDisplay) {
        countDisplay.textContent = `${selectedImages.size} selected`;
    }
}

function selectAll() {
    explorerImages.forEach(img => {
        selectedImages.add(img.path);
    });
    loadExplorerDirectory(explorerCurrentPath);
    updateSelectionCount();
}

function clearSelection() {
    selectedImages.clear();
    loadExplorerDirectory(explorerCurrentPath);
    updateSelectionCount();
}

// Lightbox functionality
function openLightbox(imageList, startIndex = 0) {
    lightboxImageList = imageList;
    lightboxCurrentIndex = startIndex;
    lightboxZoom = 1;
    lightboxPanX = 0;
    lightboxPanY = 0;
    
    const lightbox = document.getElementById('lightbox');
    if (lightbox) {
        lightbox.style.display = 'flex';
        updateLightboxImage();
    }
}

function closeLightbox() {
    const lightbox = document.getElementById('lightbox');
    if (lightbox) {
        lightbox.style.display = 'none';
    }
    lightboxZoom = 1;
    lightboxPanX = 0;
    lightboxPanY = 0;
}

function updateLightboxImage() {
    if (lightboxImageList.length === 0) return;
    
    const img = document.getElementById('lightbox-image');
    const counter = document.getElementById('image-counter');
    
    if (img) {
        const imagePath = lightboxImageList[lightboxCurrentIndex];
        img.src = `/images/${encodeURIComponent(imagePath)}`;
        // Apply transforms while keeping centered
        if (lightboxZoom === 1 && lightboxPanX === 0 && lightboxPanY === 0) {
            img.style.transform = 'translate(-50%, -50%)';
        } else {
            img.style.transform = `translate(-50%, -50%) translate(${lightboxPanX}px, ${lightboxPanY}px) scale(${lightboxZoom})`;
        }
    }
    
    if (counter) {
        counter.textContent = `${lightboxCurrentIndex + 1} / ${lightboxImageList.length}`;
    }
}

function navigateLightbox(direction) {
    if (direction === 'prev' && lightboxCurrentIndex > 0) {
        lightboxCurrentIndex--;
    } else if (direction === 'next' && lightboxCurrentIndex < lightboxImageList.length - 1) {
        lightboxCurrentIndex++;
    }
    
    lightboxZoom = 1;
    lightboxPanX = 0;
    lightboxPanY = 0;
    updateLightboxImage();
}

function zoomLightbox(factor) {
    lightboxZoom *= factor;
    lightboxZoom = Math.max(0.5, Math.min(5, lightboxZoom));
    updateLightboxImage();
}

// Generation tab functionality
async function loadRecentGenerations() {
    try {
        const response = await fetch('/api/recent-generations');
        const data = await response.json();
        
        const container = document.getElementById('recent-generations');
        if (!container) return;
        
        if (data.images && data.images.length > 0) {
            const gridClass = isRecentFullWidthView ? 'explorer-grid full-width' : 'explorer-grid';
            let html = `<div class="${gridClass}">`;
            data.images.forEach(img => {
                html += `
                    <div class="explorer-item image" data-path="${img.path.replace(/'/g, "\\'")}" onclick="handleRecentGenerationClick('${img.path.replace(/'/g, "\\'")}', event)">
                        <img src="/images/${encodeURIComponent(img.path)}" alt="${img.name}" loading="lazy">
                        <div class="explorer-name">${img.name}</div>
                        <div class="explorer-actions">
                            <button class="action-btn" onclick="openLightbox(['${img.path.replace(/'/g, "\\'")}'], 0); event.stopPropagation();" title="View fullscreen">🔍</button>
                            <button class="action-btn" onclick="setReferenceImage('${img.path.replace(/'/g, "\\'")}'); event.stopPropagation();" title="Use as reference">📌</button>
                            <button class="action-btn" onclick="addToQueue('${img.path.replace(/'/g, "\\'")}'); event.stopPropagation();" title="Add to queue">➕</button>
                        </div>
                    </div>
                `;
            });
            html += '</div>';
            container.innerHTML = html;
        } else {
            container.innerHTML = '<p>No recent generations</p>';
        }
    } catch (error) {
        console.error('Error loading recent generations:', error);
    }
}

function handleRecentGenerationClick(path, event) {
    if (isSelectMode) {
        toggleImageSelection(path, event);
    } else {
        openLightbox([path], 0);
    }
}

function setReferenceImage(path) {
    referenceImage = path;
    
    // Update the reference image preview
    const preview = document.getElementById('reference-image-preview');
    if (preview) {
        preview.innerHTML = `
            <img src="/images/${encodeURIComponent(path)}" alt="Reference image">
            <div class="reference-info">Reference: ${path.split('/').pop()}</div>
        `;
        preview.style.display = 'block';
    }
    
    // Show reference controls
    const controls = document.querySelector('.reference-controls');
    if (controls) {
        controls.style.display = 'block';
    }
    
    // Switch to generate tab to show the reference
    showTab('generate');
}

// Queue management
function addToQueue(imagePath, options = {}) {
    generationQueue.push({
        id: Date.now(),
        imagePath: imagePath,
        status: 'pending',
        referenceImage: options.referenceImage || referenceImage,
        customParams: options.customParams || null
    });
    updateQueueDisplay();
}

function addSelectedToQueue() {
    selectedImages.forEach(imagePath => {
        addToQueue(imagePath);
    });
    
    // Clear selection after adding
    selectedImages.clear();
    toggleSelectMode();
    
    // Switch to generate tab
    showTab('generate');
}

function updateQueueDisplay() {
    const container = document.getElementById('queue-grid');
    if (!container) return;
    
    if (generationQueue.length === 0) {
        container.innerHTML = '<p>Queue is empty</p>';
        return;
    }
    
    let html = '<div class="queue-items">';
    generationQueue.forEach((item, index) => {
        html += `
            <div class="queue-item ${item.status}" data-id="${item.id}">
                <img src="/images/${encodeURIComponent(item.imagePath)}" alt="Queue item">
                <div class="queue-info">
                    <div class="queue-number">#${index + 1}</div>
                    <div class="queue-status">${item.status}</div>
                </div>
                <button class="remove-queue-btn" onclick="removeFromQueue(${item.id})">×</button>
            </div>
        `;
    });
    html += '</div>';
    
    container.innerHTML = html;
}

function removeFromQueue(id) {
    generationQueue = generationQueue.filter(item => item.id !== id);
    updateQueueDisplay();
}

async function processQueue() {
    if (isProcessingQueue || generationQueue.length === 0) return;
    
    isProcessingQueue = true;
    queueProcessingCancelled = false;
    currentQueueIndex = 0;
    
    const processBtn = document.getElementById('process-queue-btn');
    if (processBtn) {
        processBtn.textContent = 'Pause Queue';
        processBtn.onclick = pauseQueue;
    }
    
    while (currentQueueIndex < generationQueue.length && !queueProcessingCancelled) {
        const item = generationQueue[currentQueueIndex];
        item.status = 'processing';
        updateQueueDisplay();
        
        try {
            // Process the image with queue item data
            await generateFromImage(item.imagePath, item);
            
            item.status = 'completed';
        } catch (error) {
            console.error('Error processing queue item:', error);
            item.status = 'error';
        }
        
        updateQueueDisplay();
        currentQueueIndex++;
        
        // Add delay between generations
        if (currentQueueIndex < generationQueue.length && !queueProcessingCancelled) {
            await new Promise(resolve => setTimeout(resolve, 2000));
        }
    }
    
    isProcessingQueue = false;
    if (processBtn) {
        processBtn.textContent = 'Process Queue';
        processBtn.onclick = processQueue;
    }
}

function pauseQueue() {
    queueProcessingCancelled = true;
    const processBtn = document.getElementById('process-queue-btn');
    if (processBtn) {
        processBtn.textContent = 'Process Queue';
        processBtn.onclick = processQueue;
    }
}

async function generateFromImage(imagePath, queueItem = null) {
    // Extract metadata from the source image
    const metadataResponse = await fetch(`/api/image-metadata?path=${encodeURIComponent(imagePath)}`);
    const metadata = await metadataResponse.json();
    
    // Start with the original image's parameters
    let params = {
        prompt: metadata.prompt || '',
        negative_prompt: metadata.negative_prompt || '',
        steps: metadata.steps || 20,
        cfg_scale: metadata.cfg_scale || 7,
        width: metadata.width || 512,
        height: metadata.height || 512,
        sampler_name: metadata.sampler_name || 'Euler a',
        seed: -1 // Always use random seed for variations
    };
    
    // If this is a queue item with custom parameters, use those
    if (queueItem && queueItem.customParams) {
        params = { ...params, ...queueItem.customParams };
    }
    
    // Handle reference image and parameter inheritance
    if (referenceImage || (queueItem && queueItem.referenceImage)) {
        const refImage = queueItem?.referenceImage || referenceImage;
        
        // Get reference image metadata
        const refMetadataResponse = await fetch(`/api/image-metadata?path=${encodeURIComponent(refImage)}`);
        const refMetadata = await refMetadataResponse.json();
        
        // Append reference prompts to existing prompts
        if (refMetadata.prompt) {
            params.prompt = params.prompt ? `${params.prompt}, ${refMetadata.prompt}` : refMetadata.prompt;
        }
        if (refMetadata.negative_prompt) {
            params.negative_prompt = params.negative_prompt ? 
                `${params.negative_prompt}, ${refMetadata.negative_prompt}` : refMetadata.negative_prompt;
        }
        
        // For other settings, reference image takes priority unless custom params override
        if (!queueItem?.customParams?.steps && refMetadata.steps) {
            params.steps = refMetadata.steps;
        }
        if (!queueItem?.customParams?.cfg_scale && refMetadata.cfg_scale) {
            params.cfg_scale = refMetadata.cfg_scale;
        }
        if (!queueItem?.customParams?.sampler_name && refMetadata.sampler_name) {
            params.sampler_name = refMetadata.sampler_name;
        }
        
        // Set up img2img parameters
        params.init_images = [await imageToBase64(refImage)];
        params.denoising_strength = queueItem?.customParams?.denoising_strength || 0.75;
    }
    
    // Send generation request
    const endpoint = params.init_images ? '/api/sd-proxy/img2img' : '/api/sd-proxy/txt2img';
    const response = await fetch(endpoint, {
        method: 'POST',
        headers: {
            'Content-Type': 'application/json',
        },
        body: JSON.stringify(params)
    });
    
    if (!response.ok) {
        throw new Error('Generation failed');
    }
    
    // Wait for result
    const result = await response.json();
    
    // The server will save the image and update recent generations
    // Refresh recent generations
    await loadRecentGenerations();
}

async function imageToBase64(imagePath) {
    const response = await fetch(`/images/${encodeURIComponent(imagePath)}`);
    const blob = await response.blob();
    return new Promise((resolve, reject) => {
        const reader = new FileReader();
        reader.onloadend = () => resolve(reader.result.split(',')[1]);
        reader.onerror = reject;
        reader.readAsDataURL(blob);
    });
}

// Settings functionality
async function loadSettings() {
    const sourceInput = document.getElementById('source-path');
    const exportInput = document.getElementById('export-path');
    
    if (sourceInput) sourceInput.value = settings.sourcePath;
    if (exportInput) exportInput.value = settings.exportPath;
}

async function saveSettings() {
    const sourceInput = document.getElementById('source-path');
    const exportInput = document.getElementById('export-path');
    
    if (sourceInput) settings.sourcePath = sourceInput.value;
    if (exportInput) settings.exportPath = exportInput.value;
    
    try {
        const response = await fetch('/api/settings', {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
            },
            body: JSON.stringify(settings)
        });
        
        if (response.ok) {
            alert('Settings saved successfully');
        }
    } catch (error) {
        console.error('Error saving settings:', error);
        alert('Failed to save settings');
    }
}

// Touch gesture support for lightbox
function setupTouchGestures() {
    const lightboxImage = document.getElementById('lightbox-image');
    if (!lightboxImage) return;
    
    lightboxImage.addEventListener('touchstart', handleTouchStart, {passive: false});
    lightboxImage.addEventListener('touchmove', handleTouchMove, {passive: false});
    lightboxImage.addEventListener('touchend', handleTouchEnd, {passive: false});
    
    // Double tap to zoom
    lightboxImage.addEventListener('click', function(e) {
        const currentTime = new Date().getTime();
        const tapLength = currentTime - lastTapTime;
        
        if (tapLength < 300 && tapLength > 0) {
            // Double tap detected
            if (lightboxZoom === 1) {
                lightboxZoom = 2;
            } else {
                lightboxZoom = 1;
                lightboxPanX = 0;
                lightboxPanY = 0;
            }
            updateLightboxImage();
            e.preventDefault();
        }
        
        lastTapTime = currentTime;
    });
}

function handleTouchStart(e) {
    if (e.touches.length === 1) {
        touchStartX = e.touches[0].clientX;
        touchStartY = e.touches[0].clientY;
        
        if (lightboxZoom > 1) {
            isDragging = true;
            dragStartX = lightboxPanX;
            dragStartY = lightboxPanY;
        }
    } else if (e.touches.length === 2) {
        // Pinch to zoom
        const dx = e.touches[0].clientX - e.touches[1].clientX;
        const dy = e.touches[0].clientY - e.touches[1].clientY;
        pinchStartDistance = Math.sqrt(dx * dx + dy * dy);
    }
    
    e.preventDefault();
}

function handleTouchMove(e) {
    if (e.touches.length === 1 && isDragging && lightboxZoom > 1) {
        const dx = e.touches[0].clientX - touchStartX;
        const dy = e.touches[0].clientY - touchStartY;
        
        lightboxPanX = dragStartX + dx / lightboxZoom;
        lightboxPanY = dragStartY + dy / lightboxZoom;
        
        updateLightboxImage();
    } else if (e.touches.length === 2 && pinchStartDistance > 0) {
        const dx = e.touches[0].clientX - e.touches[1].clientX;
        const dy = e.touches[0].clientY - e.touches[1].clientY;
        const distance = Math.sqrt(dx * dx + dy * dy);
        
        const scale = distance / pinchStartDistance;
        lightboxZoom = Math.max(0.5, Math.min(5, lightboxZoom * scale));
        
        pinchStartDistance = distance;
        updateLightboxImage();
    }
    
    e.preventDefault();
}

function handleTouchEnd(e) {
    touchEndX = e.changedTouches[0].clientX;
    touchEndY = e.changedTouches[0].clientY;
    
    if (lightboxZoom === 1) {
        handleSwipe();
    }
    
    isDragging = false;
    pinchStartDistance = 0;
    
    e.preventDefault();
}

function handleSwipe() {
    const swipeThreshold = 50;
    const diffX = touchEndX - touchStartX;
    const diffY = touchEndY - touchStartY;
    
    if (Math.abs(diffX) > Math.abs(diffY) && Math.abs(diffX) > swipeThreshold) {
        if (diffX > 0) {
            navigateLightbox('prev');
        } else {
            navigateLightbox('next');
        }
    }
}

// Toggle recent generations view
function toggleRecentView() {
    isRecentFullWidthView = !isRecentFullWidthView;
    const icon = document.getElementById('recent-view-icon');
    if (icon) {
        icon.textContent = isRecentFullWidthView ? '⊡' : '⊞';
    }
    loadRecentGenerations();
}

// Auto-refresh recent generations
let refreshInterval = null;

function startAutoRefresh() {
    if (refreshInterval) {
        clearInterval(refreshInterval);
    }
    
    refreshInterval = setInterval(() => {
        const generateTab = document.getElementById('generate-tab');
        if (generateTab && generateTab.classList.contains('active')) {
            loadRecentGenerations();
        }
    }, 3000);
}

function stopAutoRefresh() {
    if (refreshInterval) {
        clearInterval(refreshInterval);
        refreshInterval = null;
    }
}

// Initialize on page load
document.addEventListener('DOMContentLoaded', function() {
    // Show compare tab by default
    showTab('compare');
    
    // Setup touch gestures
    setupTouchGestures();
    
    // Start auto-refresh
    startAutoRefresh();
    
    // Stop auto-refresh when page is hidden
    document.addEventListener('visibilitychange', function() {
        if (document.hidden) {
            stopAutoRefresh();
        } else {
            startAutoRefresh();
        }
    });
});

// Compare tab functions
async function skipBoth() {
    if (currentPair.length >= 2) {
        try {
            await fetch('/api/skip', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ images: currentPair })
            });
            loadNewPair();
        } catch (error) {
            console.error('Error skipping images:', error);
        }
    }
}

async function chooseBoth() {
    if (currentPair.length >= 2) {
        try {
            // Select both images
            await selectImage(currentPair[0]);
            await selectImage(currentPair[1]);
        } catch (error) {
            console.error('Error choosing both:', error);
        }
    }
}

function markWow(imageNum) {
    markAs(imageNum, 'wow');
}

async function markAs(imageNum, status) {
    const imagePath = currentPair[imageNum - 1];
    if (!imagePath) return;
    
    try {
        await fetch('/api/mark-status', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ path: imagePath, status: status })
        });
        // Update UI or reload
    } catch (error) {
        console.error('Error marking image:', error);
    }
}

// Results tab functions
async function exportResults() {
    try {
        const response = await fetch('/api/export', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' }
        });
        const result = await response.json();
        alert(`Exported ${result.count} images`);
    } catch (error) {
        console.error('Error exporting results:', error);
    }
}

async function exportByStatus(status) {
    try {
        const response = await fetch('/api/export', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ status: status })
        });
        const result = await response.json();
        alert(`Exported ${result.count} ${status} images`);
    } catch (error) {
        console.error('Error exporting by status:', error);
    }
}

function filterResults(filter) {
    currentFilter = filter;
    loadResults();
    // Update button states
    document.querySelectorAll('.filter-button').forEach(btn => {
        btn.classList.remove('active');
    });
    event.target.classList.add('active');
}

// Export functions for global access
window.showTab = showTab;
window.skipBoth = skipBoth;
window.chooseBoth = chooseBoth;
window.markWow = markWow;
window.markAs = markAs;
window.exportResults = exportResults;
window.exportByStatus = exportByStatus;
window.filterResults = filterResults;
window.selectImage = selectImage;
window.loadNewPair = loadNewPair;
window.loadResults = loadResults;
window.loadExplorerDirectory = loadExplorerDirectory;
window.toggleSelectMode = toggleSelectMode;
window.toggleImageSelection = toggleImageSelection;
window.selectAll = selectAll;
window.clearSelection = clearSelection;
window.openLightbox = openLightbox;
window.closeLightbox = closeLightbox;
window.navigateLightbox = navigateLightbox;
window.zoomLightbox = zoomLightbox;
window.addSelectedToQueue = addSelectedToQueue;
window.removeFromQueue = removeFromQueue;
window.processQueue = processQueue;
window.pauseQueue = pauseQueue;
window.loadRecentGenerations = loadRecentGenerations;
window.handleRecentGenerationClick = handleRecentGenerationClick;
window.setReferenceImage = setReferenceImage;
window.saveSettings = saveSettings;
window.handleExplorerImageClick = handleExplorerImageClick;
window.toggleRecentView = toggleRecentView;

// Additional missing functions
window.toggleMarkMenu = function(imageNum) {
    const menu = document.getElementById(`mark-menu-${imageNum}`);
    if (menu) {
        menu.style.display = menu.style.display === 'block' ? 'none' : 'block';
    }
};

window.reloadImage = function(imageNum) {
    const img = document.getElementById(`image${imageNum}`);
    if (img && currentPair[imageNum - 1]) {
        img.src = `/images/${encodeURIComponent(currentPair[imageNum - 1])}?t=${Date.now()}`;
    }
};

window.toggleExplorerView = function() {
    isFullWidthView = !isFullWidthView;
    const grid = document.getElementById('explorer-grid');
    const icon = document.getElementById('view-toggle-icon');
    const text = document.getElementById('view-toggle-text');
    
    if (grid) {
        grid.classList.toggle('full-width', isFullWidthView);
    }
    if (icon) {
        icon.textContent = isFullWidthView ? '⊡' : '⊞';
    }
    if (text) {
        text.textContent = isFullWidthView ? 'List' : 'Grid';
    }
    
    loadExplorerDirectory(explorerCurrentPath);
};

window.toggleFilters = function() {
    const filters = document.querySelector('.explorer-filters');
    const icon = document.querySelector('.filter-toggle-icon');
    if (filters) {
        filters.classList.toggle('collapsed');
        if (icon) {
            icon.textContent = filters.classList.contains('collapsed') ? '▶' : '▼';
        }
    }
};

window.selectAllImages = selectAll;
window.deselectAllImages = clearSelection;

window.toggleDirectory = function() {
    const content = document.querySelector('.directory-content');
    const icon = document.querySelector('.dir-toggle-icon');
    if (content) {
        content.classList.toggle('collapsed');
        if (icon) {
            icon.textContent = content.classList.contains('collapsed') ? '▶' : '▼';
        }
    }
};

// Load directory tree for the dropdown
async function loadDirectoryTree() {
    try {
        const response = await fetch('/api/simple-directory-tree');
        const data = await response.json();
        
        const container = document.getElementById('directory-list');
        if (!container) return;
        
        function renderTree(nodes, level = 0) {
            let html = '';
            nodes.forEach(node => {
                const padding = level * 20;
                html += `
                    <div class="directory-item" style="padding-left: ${padding}px">
                        <span class="directory-icon">📁</span>
                        <a href="#" onclick="loadExplorerDirectory('${node.path.replace(/'/g, "\\'")}'); return false;">
                            ${node.name}
                        </a>
                    </div>
                `;
                if (node.children && node.children.length > 0) {
                    html += renderTree(node.children, level + 1);
                }
            });
            return html;
        }
        
        container.innerHTML = renderTree(data.tree);
    } catch (error) {
        console.error('Error loading directory tree:', error);
    }
}

// Explorer filter functions
window.filterExplorerImages = function() {
    // Re-load with current filters applied
    loadExplorerDirectory(explorerCurrentPath);
};

window.searchByDateRange = function() {
    const fromDate = document.getElementById('date-from').value;
    const toDate = document.getElementById('date-to').value;
    // Apply date filter and reload
    loadExplorerDirectory(explorerCurrentPath);
};

window.clearDateRange = function() {
    document.getElementById('date-from').value = '';
    document.getElementById('date-to').value = '';
    loadExplorerDirectory(explorerCurrentPath);
};

// Bulk operations
window.bulkMarkStatus = function(status) {
    selectedImages.forEach(async (imagePath) => {
        try {
            await fetch('/api/mark-status', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ path: imagePath, status: status })
            });
        } catch (error) {
            console.error('Error marking status:', error);
        }
    });
    loadExplorerDirectory(explorerCurrentPath);
};

window.bulkAdjustScore = function(adjustment) {
    selectedImages.forEach(async (imagePath) => {
        try {
            await fetch('/api/adjust-score', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ path: imagePath, adjustment: adjustment })
            });
        } catch (error) {
            console.error('Error adjusting score:', error);
        }
    });
    loadExplorerDirectory(explorerCurrentPath);
};

// Settings functions
window.updateSourcePath = function() {
    const newPath = document.getElementById('source-path').value;
    if (newPath) {
        settings.sourcePath = newPath;
        saveSettings();
        // Reload explorer with new path
        loadExplorerDirectory(newPath);
    }
};

window.selectRecentDir = function() {
    const select = document.getElementById('recent-dirs');
    if (select && select.value) {
        document.getElementById('source-path').value = select.value;
        updateSourcePath();
    }
};

window.clearReferenceImage = function() {
    referenceImage = null;
    const preview = document.getElementById('reference-image-preview');
    if (preview) {
        preview.innerHTML = '<p>No reference image selected</p>';
    }
    const controls = document.querySelector('.reference-controls');
    if (controls) {
        controls.style.display = 'none';
    }
};

window.clearQueue = function() {
    generationQueue = [];
    updateQueueDisplay();
};

window.toggleTrueFullscreen = function() {
    if (!document.fullscreenElement) {
        document.documentElement.requestFullscreen();
    } else {
        if (document.exitFullscreen) {
            document.exitFullscreen();
        }
    }
};

window.loadAllExplorerImages = function() {
    // Load all images (warning: may cause lag)
    const container = document.getElementById('explorer-grid');
    if (!container || !explorerImages) return;
    
    let html = '';
    explorerImages.forEach(img => {
        const isSelected = selectedImages.has(img.path);
        html += `
            <div class="explorer-item image ${isSelected ? 'selected' : ''}" data-path="${img.path.replace(/'/g, "\\'")}" onclick="handleExplorerImageClick('${img.path.replace(/'/g, "\\'")}', event)">
                ${isSelectMode ? `<input type="checkbox" class="select-checkbox" ${isSelected ? 'checked' : ''} onclick="toggleImageSelection('${img.path.replace(/'/g, "\\'")}', event)">` : ''}
                <img src="/images/${encodeURIComponent(img.path)}" alt="${img.name}" loading="lazy">
                <div class="explorer-name">${img.name}</div>
            </div>
        `;
    });
    container.innerHTML = html;
};

window.showResultDetails = function(path) {
    // Show result in lightbox
    openLightbox([path], 0);
};