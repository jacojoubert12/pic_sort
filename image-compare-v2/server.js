const express = require('express');
const fs = require('fs-extra');
const path = require('path');
const https = require('https');
const multer = require('multer');
const db = require('./db');

const app = express();
const PORT = 4000;

// Check for --localhost flag
const HOST = process.argv.includes('--localhost') ? 'localhost' : '0.0.0.0';

const DATA_DIR = path.join(__dirname, 'data');
const SETTINGS_FILE = path.join(DATA_DIR, 'settings.json');

const DEFAULT_SETTINGS = {
    sourcePath: '/media/ai/Lexar/Other/Gen/incoming/output',
    exportPath: '/media/ai/Lexar/Other/Gen/best/sorted_results',
    recentDirs: []
};

app.use(express.json({ limit: '50mb' }));

// Enable CORS for all origins (needed for network access)
app.use((req, res, next) => {
    res.header('Access-Control-Allow-Origin', '*');
    res.header('Access-Control-Allow-Headers', 'Origin, X-Requested-With, Content-Type, Accept');
    res.header('Access-Control-Allow-Methods', 'GET, POST, PUT, DELETE, OPTIONS');
    if (req.method === 'OPTIONS') {
        return res.sendStatus(200);
    }
    next();
});

app.use(express.static('public'));

fs.ensureDirSync(DATA_DIR);

// Configure multer for image uploads
const uploadDir = path.join(__dirname, 'uploads');
fs.ensureDirSync(uploadDir);

const storage = multer.diskStorage({
  destination: function (req, file, cb) {
    cb(null, uploadDir);
  },
  filename: function (req, file, cb) {
    // Generate unique filename with timestamp
    const timestamp = new Date().toISOString().replace(/:/g, '-').replace(/\./g, '-');
    const ext = path.extname(file.originalname);
    const name = path.basename(file.originalname, ext);
    cb(null, `${timestamp}_${name}${ext}`);
  }
});

const upload = multer({
  storage: storage,
  limits: {
    fileSize: 50 * 1024 * 1024, // 50MB limit
  },
  fileFilter: function (req, file, cb) {
    // Check if file is an image
    if (file.mimetype.startsWith('image/')) {
      cb(null, true);
    } else {
      cb(new Error('Only image files are allowed!'), false);
    }
  }
});

// Serve images from file paths - using middleware approach
app.use('/images', (req, res, next) => {
    const imagePath = decodeURIComponent(req.path.substring(1)); // Remove leading '/'

    // Security check - ensure the path is absolute and exists
    if (!path.isAbsolute(imagePath)) {
        return res.status(400).send('Invalid path');
    }

    // Send the file
    res.sendFile(imagePath, (err) => {
        if (err) {
            console.error('Error serving image:', err);
            // Only send response if headers haven't been sent yet
            if (!res.headersSent) {
                res.status(404).send('Image not found');
            }
        }
    });
});

async function getSettings() {
    try {
        if (await fs.pathExists(SETTINGS_FILE)) {
            return await fs.readJson(SETTINGS_FILE);
        }
    } catch (error) {
        console.error('Error reading settings:', error);
    }
    return DEFAULT_SETTINGS;
}

async function saveSettings(settings) {
    // Update recent directories
    if (!settings.recentDirs) {
        settings.recentDirs = [];
    }

    // Add current directory to recent if not already there
    const currentDir = settings.sourcePath;
    settings.recentDirs = settings.recentDirs.filter(dir => dir !== currentDir);
    settings.recentDirs.unshift(currentDir);

    // Keep only last 10 directories
    settings.recentDirs = settings.recentDirs.slice(0, 10);

    await fs.writeJson(SETTINGS_FILE, settings, { spaces: 2 });
}

// Save generated images to disk
async function saveGeneratedImages(images, mode, requestData) {
    const savedPaths = [];
    const date = new Date();
    const dateStr = date.toISOString().split('T')[0]; // YYYY-MM-DD
    const timeStr = date.toTimeString().split(' ')[0].replace(/:/g, '-'); // HH-MM-SS
    
    // Use the standard output directory
    const outputBase = '/media/ai/Lexar/Other/Gen/incoming/output/image_compare';
    
    // Create directory structure: outputs/YYYY-MM-DD/txt2img or img2img
    const dayDir = path.join(outputBase, dateStr);
    const modeDir = path.join(dayDir, mode);
    await fs.ensureDir(modeDir);
    
    // Get counter for this directory
    const existingFiles = await fs.readdir(modeDir);
    const pngFiles = existingFiles.filter(f => f.endsWith('.png'));
    let counter = pngFiles.length;
    
    for (let i = 0; i < images.length; i++) {
        counter++;
        const filename = `${String(counter).padStart(5, '0')}-${timeStr}.png`;
        const filepath = path.join(modeDir, filename);
        
        // Decode base64 and save
        const buffer = Buffer.from(images[i], 'base64');
        
        // Add metadata to PNG
        const pngWithMetadata = await addPNGMetadata(buffer, {
            prompt: requestData.prompt || '',
            negative_prompt: requestData.negative_prompt || '',
            steps: requestData.steps,
            sampler: requestData.sampler_name,
            cfg_scale: requestData.cfg_scale,
            seed: requestData.seed,
            width: requestData.width,
            height: requestData.height,
            model: requestData.model || 'unknown',
            denoising_strength: requestData.denoising_strength
        });
        
        await fs.writeFile(filepath, pngWithMetadata);
        savedPaths.push(filepath);
        console.log(`Saved generated image: ${filepath}`);
    }
    
    return savedPaths;
}

// Add metadata to PNG file
async function addPNGMetadata(buffer, metadata) {
    // Build parameters string similar to Automatic1111
    let paramString = metadata.prompt;
    if (metadata.negative_prompt) {
        paramString += `\nNegative prompt: ${metadata.negative_prompt}`;
    }
    paramString += `\nSteps: ${metadata.steps}, Sampler: ${metadata.sampler}, CFG scale: ${metadata.cfg_scale}, Seed: ${metadata.seed}, Size: ${metadata.width}x${metadata.height}`;
    if (metadata.model) {
        paramString += `, Model: ${metadata.model}`;
    }
    if (metadata.denoising_strength !== undefined) {
        paramString += `, Denoising strength: ${metadata.denoising_strength}`;
    }
    
    // For now, return the original buffer
    // TODO: Implement proper PNG tEXt chunk insertion
    return buffer;
}

async function scanImages(directory) {
    const images = [];
    const extensions = ['.jpg', '.jpeg', '.png', '.gif', '.webp', '.bmp'];
    
    async function scanDir(dir) {
        try {
            if (!await fs.pathExists(dir)) {
                console.error(`Directory does not exist: ${dir}`);
                return;
            }

            const entries = await fs.readdir(dir, { withFileTypes: true });
            
            for (const entry of entries) {
                const fullPath = path.join(dir, entry.name);
                
                if (entry.isDirectory()) {
                    await scanDir(fullPath);
                } else if (entry.isFile()) {
                    const ext = path.extname(entry.name).toLowerCase();
                    if (extensions.includes(ext)) {
                        images.push(fullPath);
                    }
                }
            }
        } catch (error) {
            console.error(`Error scanning directory ${dir}:`, error);
        }
    }
    
    await scanDir(directory);
    console.log(`Found ${images.length} images in ${directory}`);
    return images;
}

app.get('/api/settings', async (req, res) => {
    const settings = await getSettings();
    
    // Set the standard output path
    settings.outputsPath = '/media/ai/Lexar/Other/Gen/incoming/output/image_compare';
    
    res.json(settings);
});

app.post('/api/settings', async (req, res) => {
    await saveSettings(req.body);
    res.json({ success: true });
});

// Image upload endpoint for img2img
app.post('/api/upload-image', upload.single('image'), async (req, res) => {
    try {
        if (!req.file) {
            return res.status(400).json({ error: 'No image file uploaded' });
        }

        const uploadedFile = req.file;
        const uploadedPath = uploadedFile.path;

        // Return the absolute path to the uploaded file
        const absolutePath = path.resolve(uploadedPath);

        res.json({
            success: true,
            imagePath: absolutePath,
            filename: uploadedFile.filename,
            originalName: uploadedFile.originalname,
            size: uploadedFile.size
        });

    } catch (error) {
        console.error('Upload error:', error);
        res.status(500).json({ error: 'Failed to upload image' });
    }
});

// Get score for a specific image
app.get('/api/image-score', async (req, res) => {
    const { path: imagePath } = req.query;
    if (!imagePath) {
        return res.status(400).json({ error: 'path parameter required' });
    }

    try {
        const imageScore = db.getScore(imagePath);
        console.log(`[SCORE] Getting score for: ${imagePath}, score: ${imageScore.score}`);

        res.json({
            path: imagePath,
            score: imageScore.score || 0,
            status: imageScore.status
        });
    } catch (error) {
        console.error('[SCORE] Error getting image score:', error);
        res.status(500).json({ error: 'Failed to get image score' });
    }
});

app.get('/api/scores', async (req, res) => {
    const scores = db.getAllScoresAsObject();
    res.json(scores);
});

app.get('/api/scores-info', async (req, res) => {
    const settings = await getSettings();
    const totalCount = db.getTotalCount();

    res.json({
        sourcePath: settings.sourcePath,
        databaseFile: 'scores.db',
        totalScores: totalCount,
        system: 'SQLite'
    });
});

app.post('/api/scores', async (req, res) => {
    const newScores = req.body;
    const currentCount = db.getTotalCount();
    const newCount = Object.keys(newScores).length;

    console.log(`[POST-SCORES] Current entries: ${currentCount}, New entries: ${newCount}`);

    // Reject if new data has significantly fewer entries (possible data loss)
    if (newCount < currentCount * 0.9) {  // Allow up to 10% reduction
        console.error(`[POST-SCORES] REJECTED! Possible data loss: ${currentCount} -> ${newCount}`);
        return res.status(400).json({
            error: 'Data loss detected. New data has significantly fewer entries than current data.',
            current: currentCount,
            new: newCount
        });
    }

    // Migrate/bulk insert from JSON object
    try {
        for (const [imagePath, scoreData] of Object.entries(newScores)) {
            db.setScore(imagePath, scoreData.score || 0, scoreData.status || null);
        }
        console.log(`[POST-SCORES] Successfully saved ${newCount} entries`);
        res.json({ success: true });
    } catch (error) {
        console.error('[POST-SCORES] Error saving scores:', error);
        res.status(500).json({ error: 'Failed to save scores' });
    }
});

app.get('/api/images', async (req, res) => {
    const settings = await getSettings();
    const images = await scanImages(settings.sourcePath);

    // Get scores for the images
    const scores = db.getAllScoresAsObject();

    // Shuffle images for random selection
    const shuffled = [...images].sort(() => Math.random() - 0.5);

    // Return in the expected format
    res.json({
        images: shuffled,
        imageData: scores,
        total: images.length
    });
});

// Get results (images with scores/status)
app.get('/api/results', async (req, res) => {
    // Get settings to get current source path
    let settings = DEFAULT_SETTINGS;
    if (await fs.pathExists(SETTINGS_FILE)) {
        settings = await fs.readJson(SETTINGS_FILE);
    }

    const sourcePath = settings.sourcePath || DEFAULT_SETTINGS.sourcePath;
    console.log(`[RESULTS] Using source path: ${sourcePath}`);

    // Get results filtered by source directory
    const dbResults = db.getResultsByPath(sourcePath);

    console.log(`[RESULTS] Fetching results from SQLite - Total entries: ${dbResults.length}`);

    const results = dbResults.map(row => ({
        path: row.path,
        name: path.basename(row.path),
        score: row.score || 0,
        status: row.status,
        winner: row.status === 'wow'
    }));

    console.log(`[RESULTS] Filter complete - Total results: ${results.length}`);
    console.log(`[RESULTS] Top 5 results: ${results.slice(0, 5).map(r => `${r.path.split('/').pop()} (${r.score})`).join(', ')}`);

    res.json({ results });
});

// Handle image selection in compare mode
app.post('/api/select', async (req, res) => {
    const { selected } = req.body;

    // Increment score for selected image
    db.adjustScore(selected, 1);

    res.json({ success: true });
});

// Skip both images in compare mode
app.post('/api/skip', async (req, res) => {
    // Just return success, no scoring needed for skipped images
    res.json({ success: true });
});

// Mark image with status (wow, face-fix, etc.)
app.post('/api/mark-status', async (req, res) => {
    const { path: imagePath, status } = req.body;

    db.markStatus(imagePath, status);

    // Special handling for 'wow' status
    if (status === 'wow') {
        const currentScore = db.getScore(imagePath);
        if (!currentScore.score || currentScore.score < 100) {
            db.setScore(imagePath, 100, status);
        }
    }

    res.json({ success: true });
});

// Adjust score endpoint for vote buttons
app.post('/api/adjust-score', async (req, res) => {
    const { path: imagePath, adjustment } = req.body;

    console.log(`[ADJUST-SCORE] Request: path=${imagePath}, adjustment=${adjustment}`);

    if (!imagePath || typeof adjustment !== 'number') {
        console.error('[ADJUST-SCORE] Invalid request:', { imagePath, adjustment });
        return res.status(400).json({ error: 'Invalid path or adjustment' });
    }

    try {
        const totalBefore = db.getTotalCount();
        console.log(`[ADJUST-SCORE] Total entries before: ${totalBefore}`);

        const oldScore = db.getScore(imagePath).score || 0;
        const newScore = db.adjustScore(imagePath, adjustment);

        const totalAfter = db.getTotalCount();
        console.log(`[ADJUST-SCORE] Score updated: ${oldScore} → ${newScore}, total entries: ${totalAfter}`);

        if (totalAfter < totalBefore * 0.9) {
            console.error(`[ADJUST-SCORE] WARNING: Data loss detected! ${totalBefore} → ${totalAfter}`);
            return res.status(500).json({
                error: 'Data integrity issue detected',
                totalBefore,
                totalAfter
            });
        }

        res.json({
            success: true,
            newScore: newScore,
            entriesPreserved: totalAfter
        });
    } catch (error) {
        console.error('[ADJUST-SCORE] Error adjusting score:', error);
        res.status(500).json({ error: 'Failed to adjust score' });
    }
});

app.get('/api/image', async (req, res) => {
    const imagePath = req.query.path;
    
    if (!imagePath) {
        return res.status(400).send('No path provided');
    }
    
    try {
        if (await fs.pathExists(imagePath)) {
            res.sendFile(imagePath);
        } else {
            res.status(404).send('Image not found');
        }
    } catch (error) {
        res.status(500).send('Error loading image');
    }
});

app.post('/api/export', async (req, res) => {
    try {
        const settings = await getSettings();
        const scores = db.getAllScoresAsObject();
        const exportType = req.body.type || 'best';

        let targetPath = settings.exportPath;
        let images = [];

        if (exportType === 'best') {
            // Best images (excluding bad ones)
            images = Object.entries(scores)
                .filter(([_, data]) => data.score > 0 && data.status !== 'bad')
                .sort((a, b) => b[1].score - a[1].score);
        } else {
            // Export by status
            targetPath = path.join(settings.exportPath, exportType);
            images = Object.entries(scores)
                .filter(([_, data]) => data.status === exportType)
                .sort((a, b) => b[1].score - a[1].score);
        }

        await fs.ensureDir(targetPath);

        let count = 0;
        for (const [imagePath, _] of images) {
            if (await fs.pathExists(imagePath)) {
                const ext = path.extname(imagePath);
                const paddedNumber = String(count + 1).padStart(5, '0');
                const newName = `${paddedNumber}${ext}`;
                const destPath = path.join(targetPath, newName);

                await fs.copy(imagePath, destPath);
                count++;
            }
        }

        res.json({ success: true, count, path: targetPath });
    } catch (error) {
        console.error('Error exporting images:', error);
        res.status(500).json({ error: 'Export failed' });
    }
});

app.get('/api/directory-tree', async (req, res) => {
    const basePath = req.query.path || '/';
    console.log('Directory tree request for:', basePath);
    
    async function buildTree(dirPath, depth = 0, maxDepth = 3) {
        if (depth > maxDepth) return [];
        
        const entries = [];
        try {
            // Check if directory exists
            if (!await fs.pathExists(dirPath)) {
                console.log('Directory does not exist:', dirPath);
                return entries;
            }
            
            const items = await fs.readdir(dirPath, { withFileTypes: true });
            console.log(`Found ${items.length} items in ${dirPath}`);
            
            for (const item of items) {
                if (item.isDirectory() && !item.name.startsWith('.')) {
                    const fullPath = path.join(dirPath, item.name);
                    const hasImagesInTree = await containsImagesRecursive(fullPath);
                    
                    if (hasImagesInTree) {
                        console.log(`Directory ${fullPath} has images`);
                        const subdirs = await buildTree(fullPath, depth + 1, maxDepth);
                        entries.push({
                            name: item.name,
                            path: fullPath,
                            hasSubdirs: subdirs.length > 0,
                            subdirs: subdirs
                        });
                    }
                }
            }
        } catch (error) {
            console.error(`Error reading directory ${dirPath}:`, error.message);
        }
        
        // Sort entries - if they look like dates (YYYY-MM-DD format), sort newest first
        entries.sort((a, b) => {
            const datePattern = /^\d{4}-\d{2}-\d{2}$/;
            const aIsDate = datePattern.test(a.name);
            const bIsDate = datePattern.test(b.name);
            
            if (aIsDate && bIsDate) {
                // Both are dates, sort newest first
                return b.name.localeCompare(a.name);
            } else if (aIsDate) {
                // a is date, b is not - dates come first
                return -1;
            } else if (bIsDate) {
                // b is date, a is not - dates come first
                return 1;
            } else {
                // Neither are dates, sort alphabetically
                return a.name.localeCompare(b.name);
            }
        });
        
        return entries;
    }
    
    async function containsImages(dirPath) {
        try {
            const files = await fs.readdir(dirPath);
            const imageExtensions = ['.jpg', '.jpeg', '.png', '.gif', '.webp', '.bmp'];
            return files.some(file => 
                imageExtensions.includes(path.extname(file).toLowerCase())
            );
        } catch {
            return false;
        }
    }
    
    async function containsImagesRecursive(dirPath, depth = 0, maxDepth = 2) {
        if (depth > maxDepth) return false;
        
        try {
            const items = await fs.readdir(dirPath, { withFileTypes: true });
            
            for (const item of items) {
                if (item.isFile()) {
                    const ext = path.extname(item.name).toLowerCase();
                    if (['.jpg', '.jpeg', '.png', '.gif', '.webp', '.bmp'].includes(ext)) {
                        return true;
                    }
                } else if (item.isDirectory() && !item.name.startsWith('.')) {
                    const hasImages = await containsImagesRecursive(
                        path.join(dirPath, item.name), 
                        depth + 1, 
                        maxDepth
                    );
                    if (hasImages) return true;
                }
            }
        } catch (error) {
            console.error(`Error checking directory ${dirPath}:`, error);
        }
        
        return false;
    }
    
    const tree = await buildTree(basePath);
    console.log(`Returning ${tree.length} directories`);
    res.json(tree);
});

app.get('/api/simple-directory-tree', async (req, res) => {
    const basePath = req.query.path || '/';
    
    try {
        if (!await fs.pathExists(basePath)) {
            return res.json({ error: 'Path does not exist', path: basePath });
        }
        
        const items = await fs.readdir(basePath, { withFileTypes: true });
        const dirs = items
            .filter(item => item.isDirectory() && !item.name.startsWith('.'))
            .map(item => ({
                name: item.name,
                path: path.join(basePath, item.name)
            }))
            .sort((a, b) => {
                const datePattern = /^\d{4}-\d{2}-\d{2}$/;
                const aIsDate = datePattern.test(a.name);
                const bIsDate = datePattern.test(b.name);
                
                if (aIsDate && bIsDate) {
                    // Both are dates, sort newest first
                    return b.name.localeCompare(a.name);
                } else if (aIsDate) {
                    // a is date, b is not - dates come first
                    return -1;
                } else if (bIsDate) {
                    // b is date, a is not - dates come first
                    return 1;
                } else {
                    // Neither are dates, sort alphabetically
                    return a.name.localeCompare(b.name);
                }
            });
        
        res.json({ path: basePath, directories: dirs });
    } catch (error) {
        res.json({ error: error.message, path: basePath });
    }
});

// Explorer API - get directories and images for a path (including subdirectories)
app.get('/api/explorer', async (req, res) => {
    const dirPath = req.query.path || sourcePath;
    const includeSubdirs = req.query.includeSubdirs !== 'false';
    
    try {
        const directories = [];
        const allImages = [];
        
        // Function to recursively scan directories
        async function scanDir(currentPath, depth = 0) {
            const items = await fs.readdir(currentPath);
            
            for (const item of items) {
                const itemPath = path.join(currentPath, item);
                const stat = await fs.stat(itemPath);
                
                if (stat.isDirectory()) {
                    if (depth === 0) {
                        directories.push({
                            name: item,
                            path: itemPath
                        });
                    }
                    
                    // Recursively scan subdirectories
                    if (includeSubdirs && depth < 10) { // Limit depth to prevent infinite loops
                        await scanDir(itemPath, depth + 1);
                    }
                } else if (item.match(/\.(png|jpg|jpeg|gif|webp)$/i)) {
                    allImages.push({
                        name: item,
                        path: itemPath,
                        modified: stat.mtime,
                        directory: path.dirname(itemPath)
                    });
                }
            }
        }
        
        await scanDir(dirPath);
        
        // Sort images by modified time (newest first) by default
        allImages.sort((a, b) => b.modified - a.modified);
        
        res.json({ directories, images: allImages });
    } catch (error) {
        console.error('Error reading directory:', error);
        res.status(500).json({ error: 'Failed to read directory' });
    }
});

app.get('/api/directory-images', async (req, res) => {
    const dirPath = req.query.path;

    if (!dirPath) {
        return res.status(400).json({ error: 'Path required' });
    }

    const images = await scanImages(dirPath);
    // Get scores from the database (unified storage)
    const scores = db.getAllScoresAsObject();
    
    // Get all unique tags from this directory
    const allTags = new Set();
    Object.values(scores).forEach(data => {
        if (data.tags) {
            data.tags.forEach(tag => allTags.add(tag));
        }
    });
    
    // Get tags and file info for each image
    const imageInfo = await Promise.all(images.map(async (imagePath) => {
        let mtime = null;
        try {
            const stats = await fs.stat(imagePath);
            mtime = stats.mtime.toISOString();
        } catch (error) {
            console.error(`Error getting stats for ${imagePath}:`, error);
        }
        
        return {
            path: imagePath,
            name: path.basename(imagePath),
            tags: scores[imagePath]?.tags || [],
            score: scores[imagePath]?.score || 0,
            status: scores[imagePath]?.status || null,
            mtime: mtime
        };
    }));
    
    // Get subdirectories
    let subdirectories = [];
    try {
        const entries = await fs.readdir(dirPath, { withFileTypes: true });
        subdirectories = entries
            .filter(entry => entry.isDirectory())
            .map(entry => path.join(dirPath, entry.name));
    } catch (error) {
        console.error('Error reading subdirectories:', error);
    }
    
    res.json({ 
        images: imageInfo,
        allTags: Array.from(allTags).sort(),
        subdirectories: subdirectories
    });
});

app.post('/api/image-tags', async (req, res) => {
    const { imagePath, tags } = req.body;

    // Get current score data and set with new tags
    const currentScore = db.getScore(imagePath);
    db.setScore(imagePath, currentScore.score, currentScore.status);
    // Note: The database schema doesn't include tags in the current design
    // This is a placeholder for future tag support

    res.json({ success: true });
});

// Simple perceptual hash for similarity comparison
app.get('/api/similar-images', async (req, res) => {
    const { imagePath, directory } = req.query;

    if (!imagePath || !directory) {
        return res.status(400).json({ error: 'imagePath and directory required' });
    }

    try {
        // Get all images in the directory
        const allImages = await scanImages(directory);
        const scores = db.getAllScoresAsObject();
        
        // For now, we'll use a simple approach based on:
        // 1. Same tags
        // 2. Similar scores
        // 3. Same status
        
        const targetImage = {
            path: imagePath,
            tags: scores[imagePath]?.tags || [],
            score: scores[imagePath]?.score || 0,
            status: scores[imagePath]?.status || null
        };
        
        // Calculate similarity scores
        const similarities = allImages
            .filter(img => img !== imagePath)
            .map(img => {
                const imgData = scores[img] || { tags: [], score: 0, status: null };
                let similarity = 0;
                
                // Tag similarity (weighted heavily)
                if (targetImage.tags.length > 0 && imgData.tags) {
                    const commonTags = targetImage.tags.filter(tag => imgData.tags.includes(tag));
                    similarity += (commonTags.length / targetImage.tags.length) * 50;
                }
                
                // Score similarity
                const scoreDiff = Math.abs(targetImage.score - imgData.score);
                if (scoreDiff < 5) similarity += 20;
                else if (scoreDiff < 10) similarity += 10;
                
                // Status match
                if (targetImage.status && targetImage.status === imgData.status) {
                    similarity += 30;
                }
                
                return {
                    path: img,
                    name: path.basename(img),
                    tags: imgData.tags || [],
                    score: imgData.score || 0,
                    status: imgData.status || null,
                    similarity
                };
            })
            .filter(img => img.similarity > 0)
            .sort((a, b) => b.similarity - a.similarity)
            .slice(0, 20); // Top 20 similar images
        
        res.json({ 
            target: targetImage,
            similar: similarities 
        });
    } catch (error) {
        console.error('Error finding similar images:', error);
        res.status(500).json({ error: 'Failed to find similar images' });
    }
});

// Proxy for Automatic1111 API to avoid CORS issues
const SD_API_URL = 'https://einstein.za.netronome.com:7861';

// Request queue for SD API
const sdRequestQueue = [];
let isProcessingSDRequest = false;

// API queue status endpoint
app.get('/api/queue-status', (req, res) => {
    res.json({
        queueLength: sdRequestQueue.length,
        isProcessing: isProcessingSDRequest
    });
});

async function processSDQueue() {
    if (isProcessingSDRequest || sdRequestQueue.length === 0) {
        return;
    }
    
    isProcessingSDRequest = true;
    const { request, resolve, reject } = sdRequestQueue.shift();
    
    try {
        const result = await request();
        resolve(result);
    } catch (error) {
        reject(error);
    } finally {
        isProcessingSDRequest = false;
        // Process next request in queue
        processSDQueue();
    }
}

function queueSDRequest(requestFunc) {
    return new Promise((resolve, reject) => {
        sdRequestQueue.push({
            request: requestFunc,
            resolve,
            reject
        });
        processSDQueue();
    });
}

// Helper function to make HTTPS requests with self-signed cert support
async function httpsRequest(url, options = {}) {
    return new Promise((resolve, reject) => {
        const parsedUrl = new URL(url);
        const requestOptions = {
            hostname: parsedUrl.hostname,
            port: parsedUrl.port,
            path: parsedUrl.pathname + parsedUrl.search,
            method: options.method || 'GET',
            headers: options.headers || {},
            rejectUnauthorized: false // Allow self-signed certificates
        };

        const req = https.request(requestOptions, (res) => {
            let data = '';
            res.on('data', chunk => data += chunk);
            res.on('end', () => {
                if (res.statusCode >= 200 && res.statusCode < 300) {
                    try {
                        resolve({
                            ok: true,
                            status: res.statusCode,
                            json: () => Promise.resolve(JSON.parse(data)),
                            text: () => Promise.resolve(data)
                        });
                    } catch (e) {
                        resolve({
                            ok: true,
                            status: res.statusCode,
                            json: () => Promise.reject(e),
                            text: () => Promise.resolve(data)
                        });
                    }
                } else {
                    resolve({
                        ok: false,
                        status: res.statusCode,
                        json: () => Promise.resolve(JSON.parse(data)),
                        text: () => Promise.resolve(data)
                    });
                }
            });
        });

        // Set timeout for the request (10 minutes for generation)
        req.setTimeout(600000, () => {
            req.destroy();
            reject(new Error('Request timeout after 10 minutes'));
        });

        req.on('error', reject);
        
        if (options.body) {
            req.write(options.body);
        }
        
        req.end();
    });
}

app.get('/api/sd-proxy/sd-models', async (req, res) => {
    try {
        const response = await httpsRequest(`${SD_API_URL}/sdapi/v1/sd-models`, {
            headers: {
                'Accept': 'application/json'
            }
        });
        const data = await response.json();
        res.json(data);
    } catch (error) {
        console.error('Error fetching SD models:', error);
        res.status(500).json({ error: error.message });
    }
});

app.post('/api/sd-proxy/txt2img', async (req, res) => {
    try {
        console.log('=== txt2img request received ===');
        console.log('Time:', new Date().toISOString());
        console.log('From IP:', req.ip);
        console.log('Payload size:', JSON.stringify(req.body).length);
        console.log('Prompt:', req.body.prompt?.substring(0, 100) + '...');
        console.log('Target API:', SD_API_URL);
        console.log('Queue length:', sdRequestQueue.length);
        
        // Queue the request
        const data = await queueSDRequest(async () => {
            console.log('Processing txt2img request from queue');
            const response = await httpsRequest(`${SD_API_URL}/sdapi/v1/txt2img`, {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json'
                },
                body: JSON.stringify(req.body)
            });
            
            if (!response.ok) {
                const errorText = await response.text();
                console.error('SD API Error:', response.status, errorText);
                throw new Error(`SD API Error (${response.status}): ${errorText}`);
            }
            
            const data = await response.json();
            console.log('Generation successful');
            
            // Save images to disk
            try {
                const savedPaths = await saveGeneratedImages(data.images, 'txt2img', req.body);
                data.savedPaths = savedPaths;
            } catch (saveError) {
                console.error('Error saving images:', saveError);
                // Don't fail the request if saving fails
            }
            
            return data;
        });
        
        res.json(data);
    } catch (error) {
        console.error('Error generating image:', error);
        if (error.message.includes('timeout')) {
            res.status(504).json({ error: 'Generation timed out. The AI server might be busy or unresponsive.' });
        } else {
            res.status(500).json({ error: error.message });
        }
    }
});

app.post('/api/sd-proxy/img2img', async (req, res) => {
    try {
        console.log('=== img2img request received ===');
        console.log('Time:', new Date().toISOString());
        console.log('Queue length:', sdRequestQueue.length);
        
        // Queue the request
        const data = await queueSDRequest(async () => {
            console.log('Processing img2img request from queue');
            const response = await httpsRequest(`${SD_API_URL}/sdapi/v1/img2img`, {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json'
                },
                body: JSON.stringify(req.body)
            });
            
            if (!response.ok) {
                const errorText = await response.text();
                console.error('SD API Error:', response.status, errorText);
                throw new Error(`SD API Error (${response.status}): ${errorText}`);
            }
            
            const data = await response.json();
            console.log('Img2img successful');
            
            // Save images to disk
            try {
                const savedPaths = await saveGeneratedImages(data.images, 'img2img', req.body);
                data.savedPaths = savedPaths;
            } catch (saveError) {
                console.error('Error saving images:', saveError);
                // Don't fail the request if saving fails
            }
            
            return data;
        });
        
        res.json(data);
    } catch (error) {
        console.error('Error with img2img:', error);
        if (error.message.includes('timeout')) {
            res.status(504).json({ error: 'Generation timed out. The AI server might be busy or unresponsive.' });
        } else {
            res.status(500).json({ error: error.message });
        }
    }
});

// Extract metadata from PNG images
app.get('/api/image-metadata', async (req, res) => {
    const { path: imagePath } = req.query;
    
    if (!imagePath || !fs.existsSync(imagePath)) {
        return res.status(404).json({ error: 'Image not found' });
    }
    
    try {
        // Read PNG file and extract text chunks
        const buffer = fs.readFileSync(imagePath);
        let metadata = {};
        
        // Simple PNG chunk parser for tEXt chunks
        let offset = 8; // Skip PNG signature
        
        while (offset < buffer.length) {
            const length = buffer.readUInt32BE(offset);
            const type = buffer.toString('ascii', offset + 4, offset + 8);
            
            if (type === 'tEXt') {
                const data = buffer.slice(offset + 8, offset + 8 + length);
                const nullIndex = data.indexOf(0);
                if (nullIndex !== -1) {
                    const key = data.toString('latin1', 0, nullIndex);
                    const value = data.toString('latin1', nullIndex + 1);
                    
                    if (key === 'parameters') {
                        // Parse the SD WebUI parameters format
                        const lines = value.split('\n');
                        let prompt = '';
                        let negativePrompt = '';
                        let params = {};
                        
                        // Find where the Negative prompt starts
                        const negIndex = lines.findIndex(line => line.startsWith('Negative prompt:'));
                        
                        if (negIndex > -1) {
                            // Prompt is everything before negative prompt
                            prompt = lines.slice(0, negIndex).join('\n').trim();
                            
                            // Find where parameters start (after negative prompt)
                            let paramStartIndex = negIndex + 1;
                            while (paramStartIndex < lines.length && !lines[paramStartIndex].includes(': ')) {
                                paramStartIndex++;
                            }
                            
                            // Negative prompt is between "Negative prompt:" and parameters
                            negativePrompt = lines.slice(negIndex, paramStartIndex)
                                .join('\n')
                                .replace('Negative prompt:', '')
                                .trim();
                            
                            // Parse parameters from the last line
                            if (paramStartIndex < lines.length) {
                                const paramLine = lines.slice(paramStartIndex).join(' ');
                                const paramPairs = paramLine.split(', ');
                                
                                paramPairs.forEach(pair => {
                                    const [key, value] = pair.split(': ');
                                    if (key && value) {
                                        const cleanKey = key.trim();
                                        const cleanValue = value.trim();
                                        
                                        // Convert to expected format
                                        if (cleanKey === 'Steps') params.steps = parseInt(cleanValue);
                                        else if (cleanKey === 'Sampler') params.sampler_name = cleanValue;
                                        else if (cleanKey === 'CFG scale') params.cfg_scale = parseFloat(cleanValue);
                                        else if (cleanKey === 'Seed') params.seed = parseInt(cleanValue);
                                        else if (cleanKey === 'Size') {
                                            const [width, height] = cleanValue.split('x').map(v => parseInt(v));
                                            params.width = width;
                                            params.height = height;
                                        }
                                        else if (cleanKey === 'Model') params.model = cleanValue;
                                        else if (cleanKey === 'Denoising strength') params.denoising_strength = parseFloat(cleanValue);
                                    }
                                });
                            }
                        } else {
                            // No negative prompt, everything before parameters is the prompt
                            const paramLineIndex = lines.findIndex(line => line.includes(': ') && line.includes(', '));
                            if (paramLineIndex > -1) {
                                prompt = lines.slice(0, paramLineIndex).join('\n').trim();
                                
                                // Parse parameters
                                const paramLine = lines.slice(paramLineIndex).join(' ');
                                const paramPairs = paramLine.split(', ');
                                
                                paramPairs.forEach(pair => {
                                    const [key, value] = pair.split(': ');
                                    if (key && value) {
                                        const cleanKey = key.trim();
                                        const cleanValue = value.trim();
                                        
                                        if (cleanKey === 'Steps') params.steps = parseInt(cleanValue);
                                        else if (cleanKey === 'Sampler') params.sampler_name = cleanValue;
                                        else if (cleanKey === 'CFG scale') params.cfg_scale = parseFloat(cleanValue);
                                        else if (cleanKey === 'Seed') params.seed = parseInt(cleanValue);
                                        else if (cleanKey === 'Size') {
                                            const [width, height] = cleanValue.split('x').map(v => parseInt(v));
                                            params.width = width;
                                            params.height = height;
                                        }
                                        else if (cleanKey === 'Model') params.model = cleanValue;
                                        else if (cleanKey === 'Denoising strength') params.denoising_strength = parseFloat(cleanValue);
                                    }
                                });
                            } else {
                                prompt = value;
                            }
                        }
                        
                        metadata = {
                            ...params,
                            prompt: prompt,
                            negative_prompt: negativePrompt,
                            raw_parameters: value
                        };
                    }
                }
            }
            
            offset += 12 + length; // 4 (length) + 4 (type) + length + 4 (CRC)
            
            if (type === 'IEND') break;
        }
        
        res.json(metadata);
    } catch (error) {
        console.error('Error extracting metadata:', error);
        res.status(500).json({ error: 'Failed to extract metadata' });
    }
});

// Get list of generated outputs
app.get('/api/outputs', async (req, res) => {
    try {
        // Use the standard output directory
        const outputBase = '/media/ai/Lexar/Other/Gen/incoming/output/image_compare';
        
        if (!await fs.pathExists(outputBase)) {
            return res.json({ outputs: [], path: outputBase });
        }
        
        // List all date directories
        const dates = await fs.readdir(outputBase);
        const outputs = [];
        
        for (const date of dates) {
            const datePath = path.join(outputBase, date);
            const stat = await fs.stat(datePath);
            if (stat.isDirectory()) {
                const modes = await fs.readdir(datePath);
                for (const mode of modes) {
                    const modePath = path.join(datePath, mode);
                    const modeStat = await fs.stat(modePath);
                    if (modeStat.isDirectory()) {
                        const files = await fs.readdir(modePath);
                        const imageCount = files.filter(f => f.endsWith('.png')).length;
                        outputs.push({
                            date,
                            mode,
                            path: modePath,
                            imageCount
                        });
                    }
                }
            }
        }
        
        res.json({ outputs: outputs.reverse(), path: outputBase });
    } catch (error) {
        console.error('Error listing outputs:', error);
        res.status(500).json({ error: 'Failed to list outputs' });
    }
});

// Get recent generated images (last 20)
app.get('/api/recent-generations', async (req, res) => {
    try {
        const outputBase = '/media/ai/Lexar/Other/Gen/incoming/output/image_compare';
        const limit = parseInt(req.query.limit) || 20;

        if (!await fs.pathExists(outputBase)) {
            return res.json({ images: [] });
        }

        // Get all images with their stats
        const allImages = [];
        const dates = await fs.readdir(outputBase);

        for (const date of dates) {
            const datePath = path.join(outputBase, date);
            const stat = await fs.stat(datePath);

            if (stat.isDirectory()) {
                const modes = await fs.readdir(datePath);

                for (const mode of modes) {
                    const modePath = path.join(datePath, mode);
                    const modeStat = await fs.stat(modePath);

                    if (modeStat.isDirectory()) {
                        const files = await fs.readdir(modePath);

                        for (const file of files) {
                            if (file.endsWith('.png')) {
                                const filePath = path.join(modePath, file);
                                const fileStat = await fs.stat(filePath);

                                allImages.push({
                                    path: filePath,
                                    name: file,
                                    date: date,
                                    mode: mode,
                                    mtime: fileStat.mtime,
                                    size: fileStat.size,
                                    created: fileStat.mtime.toISOString()
                                });
                            }
                        }
                    }
                }
            }
        }

        // Sort by modification time (newest first) and take the limit
        allImages.sort((a, b) => b.mtime - a.mtime);
        const recentImages = allImages.slice(0, limit);

        res.json({ images: recentImages });
    } catch (error) {
        console.error('Error getting recent generations:', error);
        res.status(500).json({ error: 'Failed to get recent generations' });
    }
});

// API endpoint for generated images gallery (returns relative paths for frontend)
app.get('/api/generated-images', async (req, res) => {
    try {
        const outputBase = '/media/ai/Lexar/Other/Gen/incoming/output/image_compare';
        const limit = parseInt(req.query.limit) || 20;

        if (!await fs.pathExists(outputBase)) {
            return res.json({ images: [] });
        }

        // Get all images with their paths
        const allImages = [];
        const dates = await fs.readdir(outputBase);

        for (const date of dates) {
            const datePath = path.join(outputBase, date);
            const stat = await fs.stat(datePath);

            if (stat.isDirectory()) {
                const modes = await fs.readdir(datePath);

                for (const mode of modes) {
                    const modePath = path.join(datePath, mode);
                    const modeStat = await fs.stat(modePath);

                    if (modeStat.isDirectory()) {
                        const files = await fs.readdir(modePath);

                        for (const file of files) {
                            if (file.endsWith('.png')) {
                                const filePath = path.join(modePath, file);
                                const fileStat = await fs.stat(filePath);

                                allImages.push({
                                    path: filePath,
                                    mtime: fileStat.mtime
                                });
                            }
                        }
                    }
                }
            }
        }

        // Sort by modification time (newest first) and take the limit
        allImages.sort((a, b) => b.mtime - a.mtime);
        const recentImages = allImages.slice(0, limit);

        // Return just the paths for the frontend to use with /images/ endpoint
        res.json({ images: recentImages.map(img => img.path) });
    } catch (error) {
        console.error('Error getting generated images:', error);
        res.status(500).json({ error: 'Failed to get generated images', images: [] });
    }
});

// New API endpoints for React app

// Get directories list for explorer
app.get('/api/directories', async (req, res) => {
    try {
        const settings = await getSettings();
        const basePath = settings.sourcePath;
        const allDirs = [];
        
        async function scanForDirs(dir, depth = 0, maxDepth = 3) {
            if (depth > maxDepth) return;
            
            try {
                const entries = await fs.readdir(dir, { withFileTypes: true });
                
                for (const entry of entries) {
                    if (entry.isDirectory() && !entry.name.startsWith('.')) {
                        const fullPath = path.join(dir, entry.name);
                        const relativePath = path.relative(basePath, fullPath);
                        allDirs.push(relativePath || '.');
                        await scanForDirs(fullPath, depth + 1, maxDepth);
                    }
                }
            } catch (error) {
                console.error(`Error scanning ${dir}:`, error);
            }
        }
        
        await scanForDirs(basePath);
        res.json({ directories: allDirs.sort() });
    } catch (error) {
        console.error('Error getting directories:', error);
        res.status(500).json({ error: 'Failed to get directories' });
    }
});

// Get comparison images endpoint
app.get('/api/comparison-images', async (req, res) => {
    try {
        const settings = await getSettings();
        const images = await scanImages(settings.sourcePath);
        const scores = db.getAllScoresAsObject();
        
        // Filter out already scored images and trashed images
        const unscoredImages = images.filter(img => {
            const score = scores[img];
            return (!score || score.comparisons === 0) && (!score || score.status !== 'trash');
        });
        
        // Shuffle and pick 2
        const shuffled = unscoredImages.sort(() => Math.random() - 0.5);
        const selectedImages = shuffled.slice(0, 2);
        
        const imageData = {};
        selectedImages.forEach(img => {
            imageData[img] = scores[img] || { score: 0, comparisons: 0 };
        });
        
        res.json({
            images: selectedImages,
            imageData,
            total: unscoredImages.length
        });
    } catch (error) {
        console.error('Error getting comparison images:', error);
        res.status(500).json({ error: 'Failed to get comparison images' });
    }
});

// Skip images endpoint
app.post('/api/skip-images', async (req, res) => {
    const { images } = req.body;
    // Just mark as seen but don't score
    res.json({ success: true });
});

// Get images with filters
app.get('/api/images-filtered', async (req, res) => {
    try {
        const { directory, sort, limit, offset, search, showTrashed, status, dateFrom, dateTo } = req.query;
        const settings = await getSettings();
        const basePath = directory ? path.join(settings.sourcePath, directory) : settings.sourcePath;

        let images = await scanImages(basePath);

        // Get scores to check for trashed status
        const scores = db.getAllScoresAsObject();

        // Filter out trashed images unless specifically requested
        if (showTrashed !== 'true') {
            images = images.filter(img => {
                const imageScore = scores[img];
                return !imageScore || imageScore.status !== 'trash';
            });
        } else {
            // If showTrashed is true, only show trashed images
            images = images.filter(img => {
                const imageScore = scores[img];
                return imageScore && imageScore.status === 'trash';
            });
        }

        // Apply search filter
        if (search) {
            const searchLower = search.toLowerCase();
            images = images.filter(img =>
                path.basename(img).toLowerCase().includes(searchLower)
            );
        }

        // Get file stats for filtering and sorting
        const imageData = await Promise.all(images.map(async (imagePath) => {
            const stats = await fs.stat(imagePath);
            const imageScore = scores[imagePath];
            return {
                path: imagePath,
                name: path.basename(imagePath),
                size: stats.size,
                created: stats.mtime.toISOString(),
                mtime: stats.mtime,
                score: imageScore?.score,
                status: imageScore?.status
            };
        }));

        // Apply status filter
        let filteredData = imageData;
        if (status) {
            if (status === 'none') {
                // Filter for images with no status
                filteredData = filteredData.filter(img => !img.status);
            } else {
                // Filter for specific status
                filteredData = filteredData.filter(img => img.status === status);
            }
        }

        // Apply date range filter
        if (dateFrom || dateTo) {
            filteredData = filteredData.filter(img => {
                const imgDate = new Date(img.mtime);
                const fromDate = dateFrom ? new Date(dateFrom) : null;
                const toDate = dateTo ? new Date(dateTo + 'T23:59:59') : null; // End of day

                if (fromDate && imgDate < fromDate) return false;
                if (toDate && imgDate > toDate) return false;
                return true;
            });
        }

        // Sort the filtered data
        switch (sort) {
            case 'newest':
                filteredData.sort((a, b) => b.mtime - a.mtime);
                break;
            case 'oldest':
                filteredData.sort((a, b) => a.mtime - b.mtime);
                break;
            case 'name':
                filteredData.sort((a, b) => a.name.localeCompare(b.name));
                break;
            case 'size':
                filteredData.sort((a, b) => b.size - a.size);
                break;
        }

        // Paginate
        const start = parseInt(offset) || 0;
        const end = limit ? start + parseInt(limit) : undefined;
        const paginatedImages = filteredData.slice(start, end);

        res.json({
            images: paginatedImages,
            total: filteredData.length,
            hasMore: end ? end < filteredData.length : false
        });
    } catch (error) {
        console.error('Error getting filtered images:', error);
        res.status(500).json({ error: 'Failed to get images' });
    }
});

// Get progress endpoint for SD API
app.get('/api/sd-proxy/progress', async (req, res) => {
    try {
        const response = await httpsRequest(`${SD_API_URL}/sdapi/v1/progress`, {
            headers: {
                'Accept': 'application/json'
            }
        });
        const data = await response.json();
        res.json(data);
    } catch (error) {
        console.error('Error fetching progress:', error);
        res.status(500).json({ error: error.message });
    }
});

// Delete image endpoint
app.delete('/api/images/:imagePath', async (req, res) => {
    try {
        const imagePath = decodeURIComponent(req.params.imagePath);

        if (!path.isAbsolute(imagePath)) {
            return res.status(400).json({ error: 'Invalid path' });
        }

        if (await fs.pathExists(imagePath)) {
            await fs.unlink(imagePath);

            // Also remove from database
            db.deleteScore(imagePath);

            res.json({ success: true });
        } else {
            res.status(404).json({ error: 'Image not found' });
        }
    } catch (error) {
        console.error('Error deleting image:', error);
        res.status(500).json({ error: 'Failed to delete image' });
    }
});

app.listen(PORT, HOST, () => {
    console.log(`Image comparison server running at http://${HOST === '0.0.0.0' ? 'localhost' : HOST}:${PORT}`);
    if (HOST === '0.0.0.0') {
        console.log(`Available on your network at http://${require('os').networkInterfaces().eth0?.[0]?.address || require('os').networkInterfaces().en0?.[0]?.address || require('os').networkInterfaces().wlan0?.[0]?.address || '0.0.0.0'}:${PORT}`);
    }
});
