#!/usr/bin/env node

/**
 * Database Explorer - Analyze scores by directory
 * Usage:
 *   node db-explorer.js                              # Show directory breakdown
 *   node db-explorer.js --dir "/path/to/dir"         # List entries from specific dir
 *   node db-explorer.js --all                         # Show all entries (first 50)
 *   node db-explorer.js --search "keyword"            # Search paths
 */

const db = require('./db');
const fs = require('fs-extra');
const path = require('path');

async function main() {
    const args = process.argv.slice(2);
    const database = db.getDB();

    try {
        if (args.length === 0) {
            // Show directory breakdown
            showDirectoryBreakdown(database);
        } else if (args[0] === '--dir' && args[1]) {
            // List entries from directory
            listEntriesByDirectory(database, args[1]);
        } else if (args[0] === '--all') {
            // Show all entries
            showAllEntries(database);
        } else if (args[0] === '--search' && args[1]) {
            // Search entries
            searchEntries(database, args[1]);
        } else if (args[0] === '--stats') {
            // Show database statistics
            showDatabaseStats(database);
        } else {
            console.log(`Database Explorer
Usage:
  node db-explorer.js                              # Show directory breakdown
  node db-explorer.js --dir "/path/to/dir"         # List entries from specific dir
  node db-explorer.js --all                         # Show all entries (first 50)
  node db-explorer.js --search "keyword"            # Search paths containing keyword
  node db-explorer.js --stats                       # Show database statistics
`);
        }
    } catch (error) {
        console.error('Error:', error.message);
        process.exit(1);
    }
}

function showDirectoryBreakdown(database) {
    console.log('\n📊 Database Structure - Entries by Root Directory\n');

    // Get all paths and extract root directory in JavaScript
    const query = `SELECT path FROM scores`;
    const stmt = database.prepare(query);
    const rows = stmt.all();

    // Group by root directory
    const dirMap = {};
    rows.forEach(row => {
        // Extract root directory (first two path components)
        const parts = row.path.split('/').filter(p => p);
        const rootDir = parts.length >= 2
            ? '/' + parts.slice(0, 2).join('/')
            : row.path;

        if (!dirMap[rootDir]) {
            dirMap[rootDir] = {
                count: 0,
                scores: [],
                paths: []
            };
        }
        dirMap[rootDir].count++;
        dirMap[rootDir].paths.push(row.path);
        if (row.score) {
            dirMap[rootDir].scores.push(row.score);
        }
    });

    // Sort by count
    const sortedDirs = Object.entries(dirMap)
        .sort((a, b) => b[1].count - a[1].count);

    let totalEntries = 0;
    sortedDirs.forEach((entry, index) => {
        const [dir, data] = entry;
        totalEntries += data.count;
        const avgScore = data.scores.length > 0
            ? (data.scores.reduce((a, b) => a + b, 0) / data.scores.length).toFixed(2)
            : 'N/A';

        console.log(`${index + 1}. ${dir}`);
        console.log(`   Total entries: ${data.count}`);
        console.log(`   With scores: ${data.scores.length}`);
        console.log(`   Average score: ${avgScore}`);
        console.log('');
    });

    console.log(`\n✅ Total database entries: ${totalEntries}\n`);
}

function listEntriesByDirectory(database, targetDir) {
    console.log(`\n📁 Entries from: ${targetDir}\n`);

    const query = `
        SELECT path, score, status, comparisons, updated_at
        FROM scores
        WHERE path LIKE ?
        ORDER BY updated_at DESC
        LIMIT 30
    `;

    const stmt = database.prepare(query);
    const rows = stmt.all(`${targetDir}%`);

    if (rows.length === 0) {
        console.log('❌ No entries found for this directory\n');
        return;
    }

    console.log(`✅ Found ${rows.length} entries:\n`);
    rows.forEach((row, index) => {
        const filename = path.basename(row.path);
        const statusStr = row.status ? ` [${row.status}]` : '';
        console.log(`${index + 1}. ${filename}`);
        console.log(`   Score: ${row.score}${statusStr}`);
        console.log(`   Path: ${row.path}`);
        console.log('');
    });
}

function showAllEntries(database) {
    console.log('\n📋 All Database Entries (first 50)\n');

    const query = `
        SELECT path, score, status
        FROM scores
        ORDER BY updated_at DESC
        LIMIT 50
    `;

    const stmt = database.prepare(query);
    const rows = stmt.all();

    rows.forEach((row, index) => {
        const filename = path.basename(row.path);
        const statusStr = row.status ? ` [${row.status}]` : '';
        console.log(`${index + 1}. ${filename} - Score: ${row.score}${statusStr}`);
    });

    console.log(`\n(Showing 50 of total entries)\n`);
}

function searchEntries(database, keyword) {
    console.log(`\n🔍 Search results for "${keyword}"\n`);

    const query = `
        SELECT path, score, status
        FROM scores
        WHERE path LIKE ?
        ORDER BY updated_at DESC
        LIMIT 30
    `;

    const stmt = database.prepare(query);
    const rows = stmt.all(`%${keyword}%`);

    if (rows.length === 0) {
        console.log(`❌ No entries found containing "${keyword}"\n`);
        return;
    }

    console.log(`✅ Found ${rows.length} entries containing "${keyword}":\n`);
    rows.forEach((row, index) => {
        const filename = path.basename(row.path);
        const statusStr = row.status ? ` [${row.status}]` : '';
        console.log(`${index + 1}. ${filename}`);
        console.log(`   Score: ${row.score}${statusStr}`);
        console.log(`   Path: ${row.path}`);
        console.log('');
    });
}

function showDatabaseStats(database) {
    console.log('\n📈 Database Statistics\n');

    const totalQuery = `SELECT COUNT(*) as count FROM scores`;
    const total = database.prepare(totalQuery).get();

    const scoreQuery = `
        SELECT
            COUNT(*) as total,
            COUNT(CASE WHEN score > 0 THEN 1 END) as positive,
            COUNT(CASE WHEN score < 0 THEN 1 END) as negative,
            COUNT(CASE WHEN score = 0 THEN 1 END) as zero,
            AVG(score) as avg_score,
            MIN(score) as min_score,
            MAX(score) as max_score
        FROM scores
    `;
    const scores = database.prepare(scoreQuery).get();

    const statusQuery = `
        SELECT status, COUNT(*) as count
        FROM scores
        WHERE status IS NOT NULL
        GROUP BY status
        ORDER BY count DESC
    `;
    const statuses = database.prepare(statusQuery).all();

    console.log(`Total entries: ${total.count}`);
    console.log(`\nScore Distribution:`);
    console.log(`  Positive (>0): ${scores.positive}`);
    console.log(`  Zero (=0): ${scores.zero}`);
    console.log(`  Negative (<0): ${scores.negative}`);
    console.log(`  Average score: ${scores.avg_score.toFixed(2)}`);
    console.log(`  Score range: ${scores.min_score} to ${scores.max_score}`);

    if (statuses.length > 0) {
        console.log(`\nStatus Breakdown:`);
        statuses.forEach(s => {
            console.log(`  ${s.status}: ${s.count}`);
        });
    }

    console.log('');
}

main();
