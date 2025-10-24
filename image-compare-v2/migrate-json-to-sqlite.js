#!/usr/bin/env node

/**
 * Migration script: Convert JSON scores to SQLite database
 * Usage: node migrate-json-to-sqlite.js
 */

const fs = require('fs-extra');
const path = require('path');
const db = require('./db');

const BACKUP_FILE = path.join(__dirname, 'data', 'scores_complete_merge_backup.json');
const WORKING_FILE = path.join(__dirname, 'data', 'scores.json');

async function migrate() {
    try {
        console.log('🔄 Starting migration from JSON to SQLite...\n');

        // Check if backup exists
        if (!await fs.pathExists(BACKUP_FILE)) {
            console.error('❌ Backup file not found:', BACKUP_FILE);
            process.exit(1);
        }

        // Initialize database (creates tables)
        console.log('📦 Initializing SQLite database...');
        const database = db.getDB();
        console.log('✅ Database initialized\n');

        // Read backup data
        console.log('📖 Reading backup data...');
        const backupData = await fs.readJson(BACKUP_FILE);
        const totalEntries = Object.keys(backupData).length;
        console.log(`✅ Backup contains ${totalEntries} entries\n`);

        // Migrate data
        console.log('🔄 Migrating data to SQLite...');
        const migratedCount = db.migrateFromJSON(BACKUP_FILE);
        console.log(`✅ Migrated ${migratedCount} entries\n`);

        // Verify migration
        console.log('🔍 Verifying migration...');
        const dbCount = db.getTotalCount();
        console.log(`Database now contains: ${dbCount} entries`);

        if (dbCount === totalEntries) {
            console.log(`✅ Verification PASSED: All ${totalEntries} entries migrated successfully!\n`);
        } else {
            console.warn(`⚠️ Mismatch: Backup has ${totalEntries} but DB has ${dbCount}`);
        }

        // Show sample data
        console.log('📋 Sample entries from database:');
        const samples = db.getAllScores(5);
        samples.forEach(row => {
            console.log(`  - ${row.path.split('/').pop()} (score: ${row.score})`);
        });
        console.log('');

        // Backup the old JSON file
        const backupPath = WORKING_FILE + '.old';
        if (await fs.pathExists(WORKING_FILE)) {
            await fs.copy(WORKING_FILE, backupPath);
            console.log(`📁 Old JSON file backed up to: ${backupPath}`);
        }

        console.log('\n✨ Migration complete!');
        console.log('📊 You can now start the app - it will use SQLite instead of JSON\n');

        process.exit(0);

    } catch (error) {
        console.error('❌ Migration failed:', error.message);
        console.error(error);
        process.exit(1);
    }
}

// Run migration
migrate();
