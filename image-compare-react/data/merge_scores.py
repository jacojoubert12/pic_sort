#!/usr/bin/env python3
"""
Merge scores from the original scores file with the current scores.
For duplicate entries, keep the one with the highest score.
"""

import json
import sys
from pathlib import Path

def merge_scores(current_file, original_file, output_file=None):
    """Merge scores from two files, keeping highest scores for duplicates."""
    
    # Read current scores
    print(f"Reading current scores from {current_file}...")
    with open(current_file, 'r') as f:
        current_scores = json.load(f)
    
    # Read original scores
    print(f"Reading original scores from {original_file}...")
    with open(original_file, 'r') as f:
        original_scores = json.load(f)
    
    print(f"Current scores: {len(current_scores)} entries")
    print(f"Original scores: {len(original_scores)} entries")
    
    # Merge scores
    merged_scores = current_scores.copy()
    
    added = 0
    updated = 0
    
    for path, data in original_scores.items():
        if path not in merged_scores:
            # Add new entry
            merged_scores[path] = data
            added += 1
        else:
            # Compare scores and keep the highest
            current_score = merged_scores[path].get('score', 0)
            original_score = data.get('score', 0)
            
            if original_score > current_score:
                # Keep original data but preserve any new fields from current
                merged_data = merged_scores[path].copy()
                merged_data.update(data)
                merged_scores[path] = merged_data
                updated += 1
            elif original_score == current_score:
                # If scores are equal, keep the one with more comparisons
                current_comparisons = merged_scores[path].get('comparisons', 0)
                original_comparisons = data.get('comparisons', 0)
                
                if original_comparisons > current_comparisons:
                    merged_data = merged_scores[path].copy()
                    merged_data.update(data)
                    merged_scores[path] = merged_data
                    updated += 1
    
    print(f"\nMerge complete:")
    print(f"  - Added {added} new entries")
    print(f"  - Updated {updated} entries with higher scores")
    print(f"  - Total merged entries: {len(merged_scores)}")
    
    # Save merged scores
    if output_file is None:
        output_file = current_file
    
    print(f"\nSaving merged scores to {output_file}...")
    with open(output_file, 'w') as f:
        json.dump(merged_scores, f, indent=2)
    
    print("Done!")
    
    return merged_scores

if __name__ == "__main__":
    # Default files
    current_file = "scores.json"
    original_file = "scores__media_ai_lexar_other_gen.json"
    
    # Check if files exist
    if not Path(current_file).exists():
        print(f"Error: Current scores file '{current_file}' not found!")
        sys.exit(1)
    
    if not Path(original_file).exists():
        print(f"Error: Original scores file '{original_file}' not found!")
        sys.exit(1)
    
    # Merge scores
    merge_scores(current_file, original_file)