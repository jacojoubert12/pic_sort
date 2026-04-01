#!/usr/bin/env node

const fs = require('fs');
const path = require('path');

const BASE = '/home/ai/proj/scratch/utils/img_compare';

// Define all score files with priority (higher number = higher priority)
const scoreFiles = [
  // Backups (lowest priority - oldest data)
  { file: path.join(BASE, 'image-compare-react/data/scores.backup.20250805_183610.json'), priority: 1, label: 'React Backup 08-05' },
  { file: path.join(BASE, 'image-compare-react/data/scores.backup.20250808_071730.json'), priority: 2, label: 'React Backup 08-08' },
  { file: path.join(BASE, 'image-compare-v2/data/scores_backup.json'), priority: 3, label: 'V2 Backup' },
  { file: path.join(BASE, 'image-compare-v2/data/scores_before_full_merge.json'), priority: 4, label: 'V2 Before Merge' },
  { file: path.join(BASE, 'image-compare-v2/data/scores_complete_merge_backup.json'), priority: 5, label: 'V2 Complete Merge Backup' },
  { file: path.join(BASE, 'image-compare-v2/data/scores_incorrect_merge_backup.json'), priority: 6, label: 'V2 Incorrect Merge Backup' },

  // Directory-specific scores (medium priority)
  { file: path.join(BASE, 'image-compare/data/scores__media_ai_lexar_other_gen_incoming_output_image_compare_2025_08_02_txt2img.json'), priority: 10, label: 'V1 txt2img' },
  { file: path.join(BASE, 'image-compare/data/scores__media_ai_lexar_other_gen_incoming_output_img2img_2025_07_25.json'), priority: 11, label: 'V1 img2img 07-25' },
  { file: path.join(BASE, 'image-compare/data/scores__media_ai_lexar_other_gen_incoming_output_img2img_2025_07_26.json'), priority: 12, label: 'V1 img2img 07-26' },
  { file: path.join(BASE, 'image-compare/data/scores__media_ai_lexar_other_gen_incoming_output.json'), priority: 13, label: 'V1 incoming output' },
  { file: path.join(BASE, 'image-compare/data/scores__media_ai_lexar_other_gen_incoming_output_.json'), priority: 14, label: 'V1 incoming output_' },
  { file: path.join(BASE, 'image-compare/data/scores__media_ai_lexar_other_gen.json'), priority: 15, label: 'V1 /other/gen' },
  { file: path.join(BASE, 'image-compare/data/scores__media_ai_lexar_other_civit_pony_specific_modelversion_1920896.json'), priority: 16, label: 'V1 civit/pony' },

  // React versions (higher priority - more recent)
  { file: path.join(BASE, 'image-compare-react/data/scores__media_ai_lexar_other_gen_incoming_output_image_compare_2025_08_02_txt2img.json'), priority: 20, label: 'React txt2img' },
  { file: path.join(BASE, 'image-compare-react/data/scores__media_ai_lexar_other_gen_incoming_output_img2img_2025_07_25.json'), priority: 21, label: 'React img2img 07-25' },
  { file: path.join(BASE, 'image-compare-react/data/scores__media_ai_lexar_other_gen_incoming_output_img2img_2025_07_26.json'), priority: 22, label: 'React img2img 07-26' },
  { file: path.join(BASE, 'image-compare-react/data/scores__media_ai_lexar_other_gen_incoming_output.json'), priority: 23, label: 'React incoming output' },
  { file: path.join(BASE, 'image-compare-react/data/scores__media_ai_lexar_other_gen_incoming_output_.json'), priority: 24, label: 'React incoming output_' },
  { file: path.join(BASE, 'image-compare-react/data/scores__media_ai_lexar_other_gen.json'), priority: 25, label: 'React /other/gen' },
  { file: path.join(BASE, 'image-compare-react/data/scores__media_ai_lexar_other_civit_pony_specific_modelversion_1920896.json'), priority: 26, label: 'React civit/pony' },

  // V2 versions
  { file: path.join(BASE, 'image-compare-v2/data/scores__media_ai_lexar_other_gen_incoming_output_image_compare_2025_08_02_txt2img.json'), priority: 30, label: 'V2 txt2img' },
  { file: path.join(BASE, 'image-compare-v2/data/scores__media_ai_lexar_other_gen_incoming_output_img2img_2025_07_25.json'), priority: 31, label: 'V2 img2img 07-25' },
  { file: path.join(BASE, 'image-compare-v2/data/scores__media_ai_lexar_other_gen_incoming_output_img2img_2025_07_26.json'), priority: 32, label: 'V2 img2img 07-26' },
  { file: path.join(BASE, 'image-compare-v2/data/scores__media_ai_lexar_other_gen_incoming_output.json'), priority: 33, label: 'V2 incoming output' },
  { file: path.join(BASE, 'image-compare-v2/data/scores__media_ai_lexar_other_gen_incoming_output_.json'), priority: 34, label: 'V2 incoming output_' },
  { file: path.join(BASE, 'image-compare-v2/data/scores__media_ai_lexar_other_gen.json'), priority: 35, label: 'V2 /other/gen' },
  { file: path.join(BASE, 'image-compare-v2/data/scores__media_ai_lexar_other_civit_pony_specific_modelversion_1920896.json'), priority: 36, label: 'V2 civit/pony' },

  // Main scores (highest priority - most recent)
  { file: path.join(BASE, 'image-compare-react/data/scores.json'), priority: 100, label: 'React Main' },
  { file: path.join(BASE, 'image-compare-v2/data/scores.json'), priority: 101, label: 'V2 Main' },
  { file: path.join(BASE, 'image-compare/data/scores.json'), priority: 102, label: 'V1 Main' },
];

console.log('=== COMPREHENSIVE SCORE MERGE ===\n');
console.log('Reading and merging score files...\n');

const merged = {};
const sourceStats = {};
const filesRead = [];

// Read all files and merge with priority
scoreFiles.forEach(({ file, priority, label }) => {
  if (fs.existsSync(file)) {
    try {
      const data = JSON.parse(fs.readFileSync(file, 'utf8'));
      filesRead.push({ label, entries: Object.keys(data).length, priority });
      sourceStats[label] = { entries: Object.keys(data).length, scored: 0, withStatus: 0 };

      // Merge data - only add if not present or if higher priority
      Object.entries(data).forEach(([imgPath, scoreData]) => {
        if (!merged[imgPath]) {
          // First time seeing this image
          merged[imgPath] = { ...scoreData, _source: label, _priority: priority };
          sourceStats[label].scored += (scoreData.score > 0) ? 1 : 0;
          sourceStats[label].withStatus += (scoreData.status) ? 1 : 0;
        } else if (priority > merged[imgPath]._priority) {
          // Higher priority source - update it
          merged[imgPath] = { ...scoreData, _source: label, _priority: priority };
          sourceStats[label].scored += (scoreData.score > 0) ? 1 : 0;
          sourceStats[label].withStatus += (scoreData.status) ? 1 : 0;
        }
      });

      console.log('✓ ' + label);
      console.log('  Entries: ' + Object.keys(data).length + ', Priority: ' + priority);
    } catch (e) {
      console.log('✗ ' + label + ' - ERROR: ' + e.message);
    }
  } else {
    console.log('⊘ ' + label + ' - NOT FOUND');
  }
});

console.log('\n=== MERGE STATISTICS ===\n');
console.log('Total unique images: ' + Object.keys(merged).length);

const withScores = Object.values(merged).filter(v => v.score > 0).length;
const withStatus = Object.values(merged).filter(v => v.status).length;
const maxScore = Math.max(...Object.values(merged).map(v => v.score || 0));

console.log('Images with score > 0: ' + withScores);
console.log('Images with status tags: ' + withStatus);
console.log('Max score: ' + maxScore);

// Count status distribution
const statusCounts = {};
Object.values(merged).forEach(data => {
  if (data.status) {
    statusCounts[data.status] = (statusCounts[data.status] || 0) + 1;
  }
});

console.log('\nStatus distribution:');
Object.entries(statusCounts).sort((a, b) => b[1] - a[1]).forEach(([status, count]) => {
  console.log('  ' + status + ': ' + count);
});

// Remove source tracking before saving
const finalData = {};
Object.entries(merged).forEach(([path, data]) => {
  const { _source, _priority, ...cleanData } = data;
  finalData[path] = cleanData;
});

// Backup current file
const targetFile = path.join(BASE, 'image-compare/data/scores.json');
const backupFile = path.join(BASE, 'image-compare/data/scores_before_comprehensive_merge_' + Date.now() + '.json');

if (fs.existsSync(targetFile)) {
  fs.copyFileSync(targetFile, backupFile);
  console.log('\n✓ Backed up current scores.json to: ' + path.basename(backupFile));
}

// Write merged result
fs.writeFileSync(targetFile, JSON.stringify(finalData, null, 2));
console.log('✓ Wrote ' + Object.keys(finalData).length + ' entries to: image-compare/data/scores.json');

console.log('\n=== MERGE COMPLETE ===');
console.log('Files read: ' + filesRead.length);
console.log('Total merged entries: ' + Object.keys(finalData).length);
console.log('Images with scores: ' + withScores);
console.log('Images with status: ' + withStatus);
