#!/usr/bin/env node

const fs = require('fs');
const path = require('path');

// ALL score files in priority order
const scoreFiles = [
  // REACT - Most recent and complete
  './image-compare-react/data/scores.json',
  './image-compare-react/data/scores.backup.20250808_071730.json',
  './image-compare-react/data/scores.backup.20250805_183610.json',

  // V1 - Original comprehensive
  './image-compare/data/scores.json',

  // ALL DIRECTORY-SPECIFIC SCORES (these have important specialized data)
  // React versions
  './image-compare-react/data/scores__media_ai_lexar_other_gen.json',
  './image-compare-react/data/scores__media_ai_lexar_other_gen_incoming_output_.json',
  './image-compare-react/data/scores__media_ai_lexar_other_gen_incoming_output.json',
  './image-compare-react/data/scores__media_ai_lexar_other_civit_pony_specific_modelversion_1920896.json',
  './image-compare-react/data/scores__media_ai_lexar_other_gen_incoming_output_img2img_2025_07_26.json',
  './image-compare-react/data/scores__media_ai_lexar_other_gen_incoming_output_img2img_2025_07_25.json',
  './image-compare-react/data/scores__media_ai_lexar_other_gen_incoming_output_image_compare_2025_08_02_txt2img.json',

  // V1 versions
  './image-compare/data/scores__media_ai_lexar_other_gen.json',
  './image-compare/data/scores__media_ai_lexar_other_gen_incoming_output_.json',
  './image-compare/data/scores__media_ai_lexar_other_gen_incoming_output.json',
  './image-compare/data/scores__media_ai_lexar_other_civit_pony_specific_modelversion_1920896.json',
  './image-compare/data/scores__media_ai_lexar_other_gen_incoming_output_img2img_2025_07_26.json',
  './image-compare/data/scores__media_ai_lexar_other_gen_incoming_output_img2img_2025_07_25.json',
  './image-compare/data/scores__media_ai_lexar_other_gen_incoming_output_image_compare_2025_08_02_txt2img.json',
];

const targetPath = './image-compare-v2/data/scores.json';
const backupPath = './image-compare-v2/data/scores_complete_merge_backup.json';

console.log('=== COMPLETE COMPREHENSIVE SCORES MERGE ===\n');

try {
  // Create backup of current v2 scores
  if (fs.existsSync(targetPath)) {
    fs.copyFileSync(targetPath, backupPath);
    console.log(`✓ Backup created: ${backupPath}`);
  }

  const mergedScores = {};
  const fileStats = {};
  let filesLoaded = 0;
  let totalProcessed = 0;

  // Load and merge all files
  for (const filePath of scoreFiles) {
    if (!fs.existsSync(filePath)) {
      continue;
    }

    try {
      const fileContent = fs.readFileSync(filePath, 'utf8');
      const data = JSON.parse(fileContent);
      const entryCount = Object.keys(data).length;

      if (entryCount === 0) {
        console.log(`⊘ Skipped: ${path.basename(filePath)} (empty)`);
        continue;
      }

      filesLoaded++;
      console.log(`✓ Loading: ${path.basename(filePath)} (${entryCount} entries)`);
      fileStats[filePath] = entryCount;

      // Merge entries with sophisticated logic
      for (const [imagePath, scoreData] of Object.entries(data)) {
        if (!mergedScores[imagePath]) {
          // New entry - take all data
          mergedScores[imagePath] = { ...scoreData };
        } else {
          // Entry exists - merge smartly
          const existing = mergedScores[imagePath];

          // For score: keep the HIGHER value (better rating)
          if (scoreData.score !== undefined && scoreData.score !== null) {
            const newScore = typeof scoreData.score === 'string'
              ? parseInt(scoreData.score)
              : scoreData.score;
            const existingScore = existing.score || 0;

            if (newScore > existingScore) {
              existing.score = newScore;
            }
          } else if (existing.score === undefined) {
            existing.score = scoreData.score;
          }

          // For status: prefer meaningful ones
          if (scoreData.status !== undefined) {
            // Only override if current status is empty or new one is more specific
            if (!existing.status ||
                (scoreData.status !== 'bad' && scoreData.status !== 'trash')) {
              existing.status = scoreData.status;
            }
          }

          // Keep comparisons count if present (max)
          if (scoreData.comparisons !== undefined) {
            const newComparisons = scoreData.comparisons;
            const existingComparisons = existing.comparisons || 0;
            if (newComparisons > existingComparisons) {
              existing.comparisons = newComparisons;
            }
          }

          // Merge any other fields
          for (const [key, value] of Object.entries(scoreData)) {
            if (!['score', 'status', 'comparisons'].includes(key)) {
              if (!existing[key]) {
                existing[key] = value;
              }
            }
          }
        }

        totalProcessed++;
      }
    } catch (error) {
      console.error(`✗ Error reading ${filePath}:`, error.message);
    }
  }

  console.log(`\n✓ Loaded ${filesLoaded} files (${totalProcessed} total entries processed)`);

  // Clean up and normalize
  let nullScores = 0;
  let stringScores = 0;

  for (const [imagePath, data] of Object.entries(mergedScores)) {
    // Convert string scores to numbers
    if (data.score !== undefined && typeof data.score === 'string') {
      data.score = parseInt(data.score) || 0;
      stringScores++;
    }

    // Handle null scores
    if (data.score === null) {
      data.score = 0;
      nullScores++;
    }

    // Remove comparisons field as it's not used in v2
    delete data.comparisons;
  }

  // Write merged scores atomically
  const tempPath = targetPath + '.tmp';
  fs.writeFileSync(tempPath, JSON.stringify(mergedScores, null, 2));

  // Remove old file and move new one
  if (fs.existsSync(targetPath)) {
    fs.unlinkSync(targetPath);
  }
  fs.renameSync(tempPath, targetPath);

  // Verify the merge
  const verifyData = JSON.parse(fs.readFileSync(targetPath, 'utf8'));
  const mergedCount = Object.keys(verifyData).length;

  // Statistics
  const scoredCount = Object.values(verifyData).filter(d => (d.score || 0) > 0).length;
  const statusCount = Object.values(verifyData).filter(d => d.status).length;

  console.log('\n=== MERGE SUMMARY ===');
  console.log(`Total files merged: ${filesLoaded}`);
  console.log(`Total entries in final merged file: ${mergedCount}`);
  console.log(`Entries with scores > 0: ${scoredCount}`);
  console.log(`Entries with status tags: ${statusCount}`);
  console.log(`String scores converted: ${stringScores}`);
  console.log(`Null scores fixed: ${nullScores}`);
  console.log(`\n✓ Merged scores written to: ${targetPath}`);
  console.log(`✓ Backup saved at: ${backupPath}`);

  // Show distribution
  console.log('\n=== TOP SCORES ===');
  const topScores = Object.values(verifyData)
    .filter(d => d.score)
    .sort((a, b) => (b.score || 0) - (a.score || 0))
    .slice(0, 15);

  const scoreFrequency = {};
  for (const data of Object.values(verifyData)) {
    const score = data.score || 0;
    scoreFrequency[score] = (scoreFrequency[score] || 0) + 1;
  }

  Object.entries(scoreFrequency)
    .map(([score, count]) => [parseInt(score), count])
    .sort((a, b) => b[0] - a[0])
    .slice(0, 15)
    .forEach(([score, count]) => {
      console.log(`Score ${score}: ${count} images`);
    });

  // Status distribution
  const statusFrequency = {};
  for (const data of Object.values(verifyData)) {
    if (data.status) {
      statusFrequency[data.status] = (statusFrequency[data.status] || 0) + 1;
    }
  }

  console.log('\n=== STATUS TAGS ===');
  Object.entries(statusFrequency)
    .sort((a, b) => b[1] - a[1])
    .forEach(([status, count]) => {
      console.log(`${status}: ${count} images`);
    });

  console.log('\n✓ Merge completed successfully!');
} catch (error) {
  console.error('✗ CRITICAL ERROR during merge:', error.message);
  process.exit(1);
}
