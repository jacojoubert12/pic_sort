const Database = require('better-sqlite3');
const path = require('path');
const fs = require('fs-extra');

const DB_PATH = path.join(__dirname, 'data', 'scores.db');

// Initialize database with schema
function initializeDatabase() {
    const db = new Database(DB_PATH);

    // Enable foreign keys and WAL mode for better concurrency
    db.pragma('journal_mode = WAL');
    db.pragma('foreign_keys = ON');

    // Create scores table
    db.exec(`
        CREATE TABLE IF NOT EXISTS scores (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            path TEXT UNIQUE NOT NULL,
            score INTEGER DEFAULT 0,
            status TEXT,
            comparisons INTEGER DEFAULT 0,
            created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
            updated_at DATETIME DEFAULT CURRENT_TIMESTAMP
        );

        CREATE INDEX IF NOT EXISTS idx_score ON scores(score DESC);
        CREATE INDEX IF NOT EXISTS idx_status ON scores(status);
        CREATE INDEX IF NOT EXISTS idx_updated_at ON scores(updated_at DESC);
    `);

    return db;
}

// Get database instance
function getDB() {
    if (!global.scoreDB) {
        global.scoreDB = initializeDatabase();
    }
    return global.scoreDB;
}

// Get single score
function getScore(imagePath) {
    const db = getDB();
    const stmt = db.prepare('SELECT score, status, comparisons FROM scores WHERE path = ?');
    const result = stmt.get(imagePath);
    return result || { score: 0, status: null, comparisons: 0 };
}

// Get all scores (paginated)
function getAllScores(limit = null, offset = 0) {
    const db = getDB();
    let query = 'SELECT path, score, status, comparisons FROM scores';
    let stmt;

    if (limit) {
        query += ' LIMIT ? OFFSET ?';
        stmt = db.prepare(query);
        const rows = stmt.all(limit, offset);
        return rows;
    } else {
        query += ' ORDER BY path';
        stmt = db.prepare(query);
        return stmt.all();
    }
}

// Get all scores as object (for API compatibility)
function getAllScoresAsObject() {
    const db = getDB();
    const stmt = db.prepare('SELECT path, score, status, comparisons FROM scores');
    const rows = stmt.all();

    const result = {};
    rows.forEach(row => {
        result[row.path] = {
            score: row.score,
            status: row.status,
            comparisons: row.comparisons
        };
    });
    return result;
}

// Adjust score
function adjustScore(imagePath, adjustment) {
    const db = getDB();

    // Use transaction for atomic operation
    const insertOrUpdate = db.transaction((path, adj) => {
        // Get current score
        let stmt = db.prepare('SELECT score FROM scores WHERE path = ?');
        let row = stmt.get(path);

        const oldScore = row ? row.score : 0;
        const newScore = oldScore + adj;

        if (row) {
            // Update existing
            stmt = db.prepare('UPDATE scores SET score = ?, updated_at = CURRENT_TIMESTAMP WHERE path = ?');
            stmt.run(newScore, path);
        } else {
            // Insert new
            stmt = db.prepare('INSERT INTO scores (path, score) VALUES (?, ?)');
            stmt.run(path, newScore);
        }

        return newScore;
    });

    return insertOrUpdate(imagePath, adjustment);
}

// Set score directly
function setScore(imagePath, score, status = null) {
    const db = getDB();

    const stmt = db.prepare(`
        INSERT INTO scores (path, score, status) VALUES (?, ?, ?)
        ON CONFLICT(path) DO UPDATE SET
            score = ?,
            status = ?,
            updated_at = CURRENT_TIMESTAMP
    `);

    stmt.run(imagePath, score, status, score, status);
}

// Mark status
function markStatus(imagePath, status) {
    const db = getDB();

    const stmt = db.prepare(`
        INSERT INTO scores (path, status) VALUES (?, ?)
        ON CONFLICT(path) DO UPDATE SET
            status = ?,
            updated_at = CURRENT_TIMESTAMP
    `);

    stmt.run(imagePath, status, status);
}

// Get results (filtered by score > 0 or has status, excluding trash/bad)
function getResults() {
    const db = getDB();
    const stmt = db.prepare(`
        SELECT path, score, status, comparisons
        FROM scores
        WHERE (score > 0 OR status NOT IN ('trash', 'bad'))
        AND status NOT IN ('trash', 'bad')
        ORDER BY score DESC
    `);

    return stmt.all();
}

// Get results filtered by source directory path
function getResultsByPath(sourcePath) {
    const db = getDB();
    // Filter to only include paths that start with the source directory
    const stmt = db.prepare(`
        SELECT path, score, status, comparisons
        FROM scores
        WHERE path LIKE ?
        AND (score > 0 OR status NOT IN ('trash', 'bad'))
        AND status NOT IN ('trash', 'bad')
        ORDER BY score DESC
    `);

    return stmt.all(`${sourcePath}%`);
}

// Get count of all scores
function getTotalCount() {
    const db = getDB();
    const stmt = db.prepare('SELECT COUNT(*) as count FROM scores');
    const result = stmt.get();
    return result.count;
}

// Delete image score
function deleteScore(imagePath) {
    const db = getDB();
    const stmt = db.prepare('DELETE FROM scores WHERE path = ?');
    stmt.run(imagePath);
}

// Clear all scores (for reset)
function clearAllScores() {
    const db = getDB();
    db.exec('DELETE FROM scores');
}

// Migrate from JSON
function migrateFromJSON(jsonPath) {
    const db = getDB();
    const data = fs.readJsonSync(jsonPath);

    const insertStmt = db.prepare(`
        INSERT INTO scores (path, score, status, comparisons) VALUES (?, ?, ?, ?)
        ON CONFLICT(path) DO UPDATE SET
            score = ?,
            status = ?,
            comparisons = ?,
            updated_at = CURRENT_TIMESTAMP
    `);

    const transaction = db.transaction((entries) => {
        let count = 0;
        for (const [path, scoreData] of Object.entries(entries)) {
            insertStmt.run(
                path,
                scoreData.score || 0,
                scoreData.status || null,
                scoreData.comparisons || 0,
                scoreData.score || 0,
                scoreData.status || null,
                scoreData.comparisons || 0
            );
            count++;
        }
        return count;
    });

    return transaction(data);
}

// Close database
function closeDatabase() {
    if (global.scoreDB) {
        global.scoreDB.close();
        global.scoreDB = null;
    }
}

module.exports = {
    getDB,
    getScore,
    getAllScores,
    getAllScoresAsObject,
    adjustScore,
    setScore,
    markStatus,
    getResults,
    getResultsByPath,
    getTotalCount,
    deleteScore,
    clearAllScores,
    migrateFromJSON,
    closeDatabase,
    initializeDatabase
};
