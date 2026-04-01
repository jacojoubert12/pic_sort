#!/usr/bin/env node

const fs = require('fs');
const path = require('path');

// All score files to merge, in priority order (highest priority first)
const scoreFiles = [
  // Primary sources - most comprehensive
  './image-compare-react/data/scores.json',
  './image-compare-react/data/scores.backup.20250808_071730.json',
  './image-compare-react/data/scores.backup.20250805_183610.json',
  './image-compare/data/scores.json',

  // Directory-specific scores (sorted by source to get best data)
  './image-compare-react/data/scores__media_ai_lexar_other_gen.json',
  './image-compare-react/data/scores__media_ai_lexar_other_gen_incoming_output_.json',
  './image-compare-react/data/scores__media_ai_lexar_other_gen_incoming_output.json',
  './image-compare-react/data/scores__media_ai_lexar_other_civit_pony_specific_modelversion_1920896.json',
  './image-compare-react/data/scores__media_ai_lexar_other_gen_incoming_output_img2img_2025_07_26.json',
  './image-compare-react/data/scores__media_ai_lexar_other_gen_incoming_output_img2img_2025_07_25.json',

  './image-compare/data/scores__media_ai_lexar_other_gen.json',
  './image-compare/data/scores__media_ai_lexar_other_gen_incoming_output_.json',
  './image-compare/data/scores__media_ai_lexar_other_gen_incoming_output.json',
  './image-compare/data/scores__media_ai_lexar_other_civit_pony_specific_modelversion_1920896.json',
  './image-compare/data/scores__media_ai_lexar_other_gen_incoming_output_img2img_2025_07_26.json',
  './image-compare/data/scores__media_ai_lexar_other_gen_incoming_output_img2img_2025_07_25.json',
];

const targetPath = './image-compare-v2/data/scores.json';
const backupPath = './image-compare-v2/data/scores_before_full_merge.json';

console.log('=== Complete Scores Merge ===\n');

try {
  // Create backup of current v2 scores
  if (fs.existsSync(targetPath)) {
    fs.copyFileSync(targetPath, backupPath);
    console.log(`✓ Backup created: ${backupPath}`);
  }

  const mergedScores = {};
  let filesLoaded = 0;
  let totalEntries = 0;
  const fileStats = {};

  // Load and merge all files
  for (const filePath of scoreFiles) {
    if (!fs.existsSync(filePath)) {
      continue;
    }

    try {
      const data = JSON.parse(fs.readFileSync(filePath, 'utf8'));
      const entryCount = Object.keys(data).length;

      if (entryCount === 0) {
        continue;
      }

      filesLoaded++;
      console.log(`Loading: ${path.basename(filePath)} (${entryCount} entries)`);
      fileStats[filePath] = entryCount;

      // Merge entries
      for (const [imagePath, scoreData] of Object.entries(data)) {
        if (!mergedScores[imagePath]) {
          mergedScores[imagePath] = {};
        }

        // Merge score: keep the higher score
        if (scoreData.score !== undefined && scoreData.score !== null) {
          const currentScore = mergedScores[imagePath].score || 0;
          const newScore = typeof scoreData.score === 'string' ? parseInt(scoreData.score) : scoreData.score;
          if (newScore > currentScore) {
            mergedScores[imagePath].score = newScore;
          } else if (mergedScores[imagePath].score === undefined) {
            mergedScores[imagePath].score = newScore;
          }
        }

        // Merge status: keep existing if present, add new if not
        if (scoreData.status !== undefined && !mergedScores[imagePath].status) {
          mergedScores[imagePath].status = scoreData.status;
        }

        // Merge comparisons count if present (for reference)
        if (scoreData.comparisons !== undefined) {
          if (!mergedScores[imagePath].comparisons) {
            mergedScores[imagePath].comparisons = scoreData.comparisons;
          }
        }

        totalEntries++;
      }
    } catch (error) {
      console.error(`✗ Error reading ${filePath}:`, error.message);
    }
  }

  console.log(`\n✓ Loaded ${filesLoaded} files\n`);

  // Clean up: ensure all scores are numbers
  for (const [imagePath, data] of Object.entries(mergedScores)) {
    if (data.score !== undefined && typeof data.score === 'string') {
      data.score = parseInt(data.score) || 0;
    }
    // Remove comparisons field as it's not used in v2
    delete data.comparisons;
  }

  // Write merged scores
  fs.writeFileSync(targetPath, JSON.stringify(mergedScores, null, 2));

  // Statistics
  const mergedCount = Object.keys(mergedScores).length;
  const scoredCount = Object.values(mergedScores).filter(d => (d.score || 0) > 0).length;
  const statusCount = Object.values(mergedScores).filter(d => d.status).length;

  console.log('=== Merge Summary ===');
  console.log(`Total files merged: ${filesLoaded}`);
  console.log(`Total entries processed: ${totalEntries}`);
  console.log(`Final merged entries: ${mergedCount}`);
  console.log(`Entries with scores > 0: ${scoredCount}`);
  console.log(`Entries with status: ${statusCount}`);
  console.log(`\nMerged scores written to: ${targetPath}`);
  console.log(`Backup created at: ${backupPath}`);

  // Show score distribution
  console.log('\n=== Score Distribution ===');
  const scoreDistribution = {};
  for (const data of Object.values(mergedScores)) {
    const score = data.score || 0;
    scoreDistribution[score] = (scoreDistribution[score] || 0) + 1;
  }

  const sortedScores = Object.entries(scoreDistribution)
    .map(([score, count]) => [parseInt(score), count])
    .sort((a, b) => b[0] - a[0])
    .slice(0, 20);

  for (const [score, count] of sortedScores) {
    console.log(`Score ${score}: ${count} entries`);
  }

  // Show status distribution
  const statusDistribution = {};
  for (const data of Object.values(mergedScores)) {
    if (data.status) {
      statusDistribution[data.status] = (statusDistribution[data.status] || 0) + 1;
    }
  }

  console.log('\n=== Status Distribution ===');
  for (const [status, count] of Object.entries(statusDistribution).sort((a, b) => b[1] - a[1])) {
    console.log(`${status}: ${count} entries`);
  }

  console.log('\n✓ Merge completed successfully!');
} catch (error) {
  console.error('✗ Error during merge:', error.message);
  process.exit(1);
}
