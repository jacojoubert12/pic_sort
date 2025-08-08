#!/usr/bin/env python3
"""
Emergency script to merge all scores and fix the data loss issue.
This will combine scores from all backup files, keeping the highest score for each image.
"""

import json
import os
from pathlib import Path
from datetime import datetime

def load_scores(filepath):
    """Safely load scores from a file."""
    try:
        with open(filepath, 'r') as f:
            return json.load(f)
    except Exception as e:
        print(f"Warning: Could not load {filepath}: {e}")
        return {}

def merge_all_scores():
    """Merge all score files, keeping the highest scores."""
    
    # List of all score files to merge
    score_files = [
        'scores.json',
        'scores.backup.20250805_183610.json', 
        'scores__media_ai_lexar_other_gen.json',
        'scores__media_ai_lexar_other_gen_incoming_output.json',
        'scores__media_ai_lexar_other_gen_incoming_output_.json',
        'scores__media_ai_lexar_other_civit_pony_specific_modelversion_1920896.json',
        'scores__media_ai_lexar_other_gen_incoming_output_image_compare_2025_08_02_txt2img.json',
        'scores__media_ai_lexar_other_gen_incoming_output_img2img_2025_07_25.json',
        'scores__media_ai_lexar_other_gen_incoming_output_img2img_2025_07_26.json'
    ]
    
    # Start with empty merged scores
    merged_scores = {}
    total_files = 0
    total_entries = 0
    non_zero_scores = 0
    
    print("Merging scores from all available files...")
    print("-" * 60)
    
    for score_file in score_files:
        if not Path(score_file).exists():
            print(f"Skipping {score_file} (not found)")
            continue
            
        scores = load_scores(score_file)
        if not scores:
            continue
            
        total_files += 1
        file_non_zero = 0
        file_entries = len(scores)
        
        for path, data in scores.items():
            total_entries += 1
            score = data.get('score', 0)
            comparisons = data.get('comparisons', 0)
            
            if score != 0:
                file_non_zero += 1
            
            # If this path is not in merged scores, add it
            if path not in merged_scores:
                merged_scores[path] = data
                if score != 0:
                    non_zero_scores += 1
            else:
                # Compare and keep the better data
                existing_score = merged_scores[path].get('score', 0)
                existing_comparisons = merged_scores[path].get('comparisons', 0)
                
                # Keep the entry with the highest absolute score
                # If scores are equal, keep the one with more comparisons
                if abs(score) > abs(existing_score) or \
                   (abs(score) == abs(existing_score) and comparisons > existing_comparisons):
                    if existing_score == 0 and score != 0:
                        non_zero_scores += 1
                    merged_scores[path] = data
        
        print(f"Processed {score_file}:")
        print(f"  - Entries: {file_entries}")
        print(f"  - Non-zero scores: {file_non_zero}")
    
    print("-" * 60)
    print(f"\nMerge complete!")
    print(f"Files processed: {total_files}")
    print(f"Total unique images: {len(merged_scores)}")
    print(f"Images with non-zero scores: {non_zero_scores}")
    
    # Create backup of current scores
    backup_name = f"scores.backup.{datetime.now().strftime('%Y%m%d_%H%M%S')}.json"
    if Path('scores.json').exists():
        print(f"\nBacking up current scores.json to {backup_name}")
        os.rename('scores.json', backup_name)
    
    # Save merged scores
    print("Saving merged scores to scores.json...")
    with open('scores.json', 'w') as f:
        json.dump(merged_scores, f, indent=2)
    
    print("Done! Scores have been restored.")
    
    # Verification
    print("\nVerification:")
    merged_non_zero = sum(1 for data in merged_scores.values() if data.get('score', 0) != 0)
    print(f"  - Non-zero scores in merged file: {merged_non_zero}")
    
    return merged_scores

if __name__ == "__main__":
    merge_all_scores()