// Minimal working version with critical functions

// Global variables
let explorerImages = [];
let selectedImages = new Set();
let generationQueue = [];
let isSelectMode = false;

// Tab switching
function showTab(tabName) {
    console.log('Switching to tab:', tabName);
    
    // Hide all tabs
    document.querySelectorAll('.tab-content').forEach(tab => {
        tab.classList.remove('active');
    });
    
    // Remove active from all buttons
    document.querySelectorAll('.tab-button').forEach(btn => {
        btn.classList.remove('active');
    });
    
    // Show selected tab
    const tab = document.getElementById(tabName + '-tab');
    if (tab) {
        tab.classList.add('active');
    }
    
    // Mark button as active
    const buttons = document.querySelectorAll('.tab-button');
    buttons.forEach(btn => {
        if (btn.textContent.toLowerCase().includes(tabName)) {
            btn.classList.add('active');
        }
    });
    
    // Tab-specific initialization
    if (tabName === 'explorer') {
        console.log('Loading explorer');
        // loadDirectoryTree();
    } else if (tabName === 'generate') {
        console.log('Loading generate tab');
        updateQueueDisplay();
    }
}

// Selection mode
function toggleSelectMode() {
    isSelectMode = !isSelectMode;
    const bulkActions = document.getElementById('bulk-actions');
    
    if (isSelectMode) {
        bulkActions.style.display = 'block';
        document.querySelectorAll('.explorer-item').forEach(item => {
            item.classList.add('selectable');
        });
    } else {
        bulkActions.style.display = 'none';
        document.querySelectorAll('.explorer-item').forEach(item => {
            item.classList.remove('selectable');
            item.classList.remove('selected');
        });
        selectedImages.clear();
        updateSelectionCount();
    }
}

// Add selected to queue
function addSelectedToQueue() {
    if (selectedImages.size === 0) {
        alert('No images selected');
        return;
    }
    
    selectedImages.forEach(imagePath => {
        generationQueue.push({
            path: imagePath,
            name: imagePath.split('/').pop()
        });
    });
    
    updateQueueDisplay();
    alert('Added ' + selectedImages.size + ' images to queue');
    
    // Clear selection
    selectedImages.clear();
    updateSelectionCount();
}

// Update queue display
function updateQueueDisplay() {
    const badge = document.getElementById('queue-count');
    if (badge) {
        badge.textContent = generationQueue.length;
        badge.style.display = generationQueue.length > 0 ? 'inline' : 'none';
    }
}

// Update selection count
function updateSelectionCount() {
    const count = document.getElementById('selection-count');
    if (count) {
        count.textContent = selectedImages.size + ' selected';
    }
}

// Initialize on load
document.addEventListener('DOMContentLoaded', () => {
    console.log('Page loaded, initializing...');
    
    // Set up tab buttons
    document.querySelectorAll('.tab-button').forEach(btn => {
        btn.onclick = function() {
            const tabName = this.textContent.toLowerCase().replace(' ', '');
            showTab(tabName);
        };
    });
});

console.log('Minimal script loaded');