#!/usr/bin/env node

/**
 * Utility to list database entries by source directory
 * Usage: node list-db-entries.js [directory-path] [limit]
 *
 * Examples:
 *   node list-db-entries.js                                    # Use default source dir
 *   node list-db-entries.js "/path/to/directory"               # Query specific directory
 *   node list-db-entries.js "/path/to/directory" 50            # Limit results to 50
 */

const db = require('./db');
const fs = require('fs-extra');
const path = require('path');

const SETTINGS_FILE = path.join(__dirname, 'data', 'settings.json');

async function main() {
    try {
        // Get source directory
        let sourceDir = null;

        // Check command line argument first
        if (process.argv[2]) {
            sourceDir = process.argv[2];
        } else {
            // Fall back to settings file
            if (await fs.pathExists(SETTINGS_FILE)) {
                const settings = await fs.readJson(SETTINGS_FILE);
                sourceDir = settings.sourcePath;
            }
        }

        if (!sourceDir) {
            console.error('Error: No source directory provided and no settings found');
            console.error('Usage: node list-db-entries.js [directory-path] [limit]');
            process.exit(1);
        }

        const limit = process.argv[3] ? parseInt(process.argv[3]) : 20;

        console.log(`\n📁 Querying database for directory: ${sourceDir}\n`);

        // Query database
        const query = `
            SELECT path, score, status, comparisons, created_at
            FROM scores
            WHERE path LIKE ?
            ORDER BY updated_at DESC
            LIMIT ?
        `;

        const database = db.getDB();
        const stmt = database.prepare(query);
        const rows = stmt.all(`${sourceDir}%`, limit);

        if (rows.length === 0) {
            console.log('❌ No entries found for this directory');
        } else {
            console.log(`✅ Found ${rows.length} entries:\n`);

            // Display entries
            rows.forEach((row, index) => {
                const filename = path.basename(row.path);
                const dirname = path.dirname(row.path).split('/').pop();
                const statusStr = row.status ? `[${row.status}]` : '';
                const score = row.score !== null ? row.score : '—';

                console.log(`${index + 1}. ${filename}`);
                console.log(`   Path: ${row.path}`);
                console.log(`   Score: ${score} ${statusStr}`);
                if (row.comparisons) {
                    console.log(`   Comparisons: ${row.comparisons}`);
                }
                console.log('');
            });
        }

        // Show statistics
        console.log('\n📊 Statistics for this directory:\n');

        const statsQuery = `
            SELECT
                COUNT(*) as total,
                COUNT(CASE WHEN score > 0 THEN 1 END) as with_score,
                COUNT(CASE WHEN status IS NOT NULL THEN 1 END) as with_status,
                AVG(score) as avg_score,
                MAX(score) as max_score,
                MIN(score) as min_score
            FROM scores
            WHERE path LIKE ?
        `;

        const statsStmt = database.prepare(statsQuery);
        const stats = statsStmt.get(`${sourceDir}%`);

        if (stats && stats.total > 0) {
            console.log(`Total entries: ${stats.total}`);
            console.log(`With score: ${stats.with_score}`);
            console.log(`With status: ${stats.with_status}`);
            console.log(`Average score: ${stats.avg_score ? stats.avg_score.toFixed(2) : 'N/A'}`);
            console.log(`Max score: ${stats.max_score}`);
            console.log(`Min score: ${stats.min_score}`);
        }

        console.log('\n');

    } catch (error) {
        console.error('Error:', error.message);
        process.exit(1);
    }
}

main();
