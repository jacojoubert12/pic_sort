#!/usr/bin/env node

const fs = require('fs');
const path = require('path');

// Paths to score files
const oldScoresPath = './image-compare/data/scores.json';
const newScoresPath = './image-compare-v2/data/scores.json';
const backupPath = './image-compare-v2/data/scores_backup.json';

console.log('Starting score merge process...');

try {
  // Read old scores
  let oldScores = {};
  if (fs.existsSync(oldScoresPath)) {
    const oldData = fs.readFileSync(oldScoresPath, 'utf8');
    oldScores = JSON.parse(oldData);
    console.log(`Loaded ${Object.keys(oldScores).length} entries from old scores`);
  } else {
    console.log('Old scores file not found, starting with empty object');
  }

  // Read new scores
  let newScores = {};
  if (fs.existsSync(newScoresPath)) {
    const newData = fs.readFileSync(newScoresPath, 'utf8');
    newScores = JSON.parse(newData);
    console.log(`Loaded ${Object.keys(newScores).length} entries from new scores`);

    // Create backup
    fs.writeFileSync(backupPath, newData);
    console.log('Created backup of new scores');
  }

  // Merge scores with priority: new scores > old scores
  // But preserve old score data if new doesn't have it
  const mergedScores = { ...oldScores };

  let mergeCount = 0;
  let updateCount = 0;
  let newCount = 0;

  // Add/update with new scores
  for (const [imagePath, newData] of Object.entries(newScores)) {
    if (mergedScores[imagePath]) {
      // Merge existing entry, giving priority to new data
      mergedScores[imagePath] = {
        ...mergedScores[imagePath],
        ...newData
      };
      updateCount++;
    } else {
      mergedScores[imagePath] = newData;
      newCount++;
    }
  }

  // Convert old format scores to new format if needed
  for (const [imagePath, data] of Object.entries(mergedScores)) {
    // If it's in old format (has comparisons), normalize it
    if (data.comparisons !== undefined && !data.status) {
      // Determine status based on score
      if (data.score >= 100) {
        data.status = 'wow';
      } else if (data.score >= 50) {
        data.status = 'almost';
      } else if (data.score <= -10) {
        data.status = 'bad';
      }
      mergeCount++;
    }

    // Ensure score is a number
    if (data.score && typeof data.score === 'string') {
      data.score = parseInt(data.score) || 0;
    }

    // Remove legacy fields that aren't needed
    delete data.comparisons;
  }

  // Write merged scores
  const mergedData = JSON.stringify(mergedScores, null, 2);
  fs.writeFileSync(newScoresPath, mergedData);

  console.log('\n=== Merge Summary ===');
  console.log(`Total entries in merged file: ${Object.keys(mergedScores).length}`);
  console.log(`Entries updated from new: ${updateCount}`);
  console.log(`New entries added: ${newCount}`);
  console.log(`Old entries converted: ${mergeCount}`);
  console.log(`Merged scores written to: ${newScoresPath}`);
  console.log(`Backup created at: ${backupPath}`);

  // Show some sample merged entries
  console.log('\n=== Sample Merged Entries ===');
  const sampleEntries = Object.entries(mergedScores).slice(0, 3);
  sampleEntries.forEach(([path, data]) => {
    console.log(`${path.split('/').pop()}: ${JSON.stringify(data)}`);
  });

} catch (error) {
  console.error('Error during merge:', error.message);
  process.exit(1);
}

console.log('\nScore merge completed successfully!');