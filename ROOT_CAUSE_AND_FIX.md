# Root Cause Analysis: Score Loss & "Wrap to 0" Bug

## Problem Statement

When a user adjusts a score in the lightbox:
1. The score appears to "wrap to 0" (e.g., score 91 + 1 = 1, not 92)
2. After adjustment, only the recently changed image(s) appear in results
3. All other scores disappear from the results tab (33,000+ entries → 1-3 entries)

## Root Cause Identified

### PRIMARY ISSUE: Stale Score in Lightbox Component
**File**: `image-compare-v2/frontend/src/components/Lightbox.tsx`

The lightbox loads the score ONCE when the image is opened, but this loaded score can become stale:

```tsx
useEffect(() => {
  const loadScore = async () => {
    if (currentImage) {
      const scoreData = await imageApi.getImageScore(currentImage.path);
      setCurrentScore(scoreData.score);  // ← Loaded here
    }
  };
  loadScore();
}, [currentImage]);

const handleVote = async (adjustment: number) => {
  // Score loaded above, but it's local state that may not match backend file
  const newScore = await imageApi.adjustScore(currentImage.path, adjustment);
  setCurrentScore(newScore);  // ← Frontend uses backend's returned value
};
```

**Issue**: If the scores.json file on the backend is corrupted or missing the image entry, the `/api/image-score` endpoint will return `{ score: 0 }`.

Then when upvoting:
- Frontend displays score 91
- Backend file has score 0 (corrupted/missing)
- Backend calculates: 0 + 1 = 1
- Frontend gets back 1, updates display to 1
- **Result**: "wrap to 0" effect (displays as reverting, then adjusting from lower value)

### SECONDARY ISSUE: File Corruption Mechanism
**File**: `image-compare-v2/server.js`, line 362-366

```javascript
app.get('/api/scores', async (req, res) => {
    const settings = await getSettings();
    const scores = await getScores(settings.sourcePath);
    res.json(scores);  // ← Returns ENTIRE 33MB file
});
```

This endpoint is called by the frontend every time images are fetched to show scores alongside them. If the scores.json file has been corrupted to 1-3 entries, the frontend will display ALL entries in the results as having no scores.

### TERTIARY ISSUE: Race Condition with Large File Writes
**File**: `image-compare-v2/server.js`, line 135-189 (saveScores function)

When a score is adjusted:
1. Entire 33MB+ scores.json is read into memory
2. One entry is modified
3. Atomic write sequence: write to .tmp file, then move to final location

**Problem**: If multiple requests arrive in quick succession on a slow disk or network:
- Request 1 reads file with 33,000 entries
- Request 2 reads file with 33,000 entries
- Request 1 modifies one entry, writes 33,000 entries back
- Request 2 (which read stale data) modifies a different entry, writes back
- Now only 2 entries exist (both writes were in sequence)

The atomic write prevents file corruption during a single write, but doesn't prevent data loss from concurrent read-modify-write cycles.

## Why It Got Worse Over Time

1. **Initial state**: 33,018 score entries
2. **First upvote**: Reads all 33,018, modifies 1, writes all 33,018 ✓
3. **If another upvote happens while first is saving** (or disk is slow):
   - Second request reads stale data with fewer entries
   - Second request writes only those entries back
   - DATA LOSS

4. **Repeated upvotes/adjustments**: File gets progressively smaller
   - 33,018 → 30,000 → 15,000 → 100 → 3 entries

## The Fix

### Short-term Fix (Data Preservation)

**Change `/api/adjust-score` to:**

```javascript
app.post('/api/adjust-score', async (req, res) => {
    const { path: imagePath, adjustment } = req.body;

    if (!imagePath || typeof adjustment !== 'number') {
        return res.status(400).json({ error: 'Invalid request' });
    }

    const settings = await getSettings();
    const scores = await getScores(settings.sourcePath);

    // CRITICAL: Get entry count BEFORE modification
    const entryCountBefore = Object.keys(scores).length;
    console.log(`[ADJUST-SCORE] Before: ${entryCountBefore} entries`);

    if (!scores[imagePath]) {
        scores[imagePath] = { score: 0 };
    }

    const oldScore = scores[imagePath].score || 0;
    scores[imagePath].score = oldScore + adjustment;

    // SAFETY CHECK: Verify we still have the same entries
    const entryCountAfter = Object.keys(scores).length;
    if (entryCountAfter < entryCountBefore) {
        // Something went wrong - entries were lost
        const error = `[ADJUST-SCORE] DATA LOSS DETECTED: ${entryCountBefore} → ${entryCountAfter}`;
        console.error(error);
        return res.status(500).json({ error: 'Data loss prevented' });
    }

    await saveScores(scores, settings.sourcePath);

    // VERIFY: Read file back immediately to confirm save
    const savedScores = await getScores(settings.sourcePath);
    const finalCount = Object.keys(savedScores).length;
    console.log(`[ADJUST-SCORE] After save: ${finalCount} entries`);

    if (finalCount < entryCountBefore * 0.95) {
        console.warn(`[ADJUST-SCORE] WARNING: Only ${finalCount}/${entryCountBefore} entries saved!`);
    }

    res.json({
        success: true,
        newScore: scores[imagePath].score,
        entriesPreserved: finalCount
    });
});
```

### Medium-term Fix (Prevent Race Conditions)

**Implement file locking or sequential writes:**

```javascript
const scores = await getScores(settings.sourcePath);

// Create a lock file to prevent concurrent writes
const lockFile = scoresFile + '.lock';
const lockHandle = await fs.open(lockFile, 'w');

try {
    // Do modifications while holding lock
    const oldCount = Object.keys(scores).length;
    // ... modify scores ...
    const newCount = Object.keys(scores).length;

    // Only write if entry count is preserved
    if (newCount >= oldCount * 0.9) {
        await saveScores(scores, sourcePath);
    }
} finally {
    await lockHandle.close();
    await fs.remove(lockFile);
}
```

### Long-term Fix (Architecture Change)

Instead of reading/writing entire 33MB file for each adjustment, use:

1. **SQLite database** instead of JSON (indexed by path, fast queries)
2. **Or**: Keep scores in memory with periodic persistence
3. **Or**: Use individual files per image path
4. **Or**: Implement a proper queue system for score updates

## How to Verify the Fix Works

1. Open app at http://localhost:4173
2. Navigate to Results tab - note count (should be ~4,900)
3. Open an image in lightbox - note its score
4. Click upvote 5 times
5. Check server logs for `[ADJUST-SCORE] After save` messages
6. Close lightbox and refresh page
7. Check Results count - should STILL be ~4,900 (not 1-3)
8. Check that upvoted image's score increased correctly

## Files Affected

- `/home/ai/proj/scratch/utils/img_compare/image-compare-v2/server.js` - Lines 523-562 (adjust-score endpoint)
- `/home/ai/proj/scratch/utils/img_compare/image-compare-v2/server.js` - Lines 135-189 (saveScores function)
- `/home/ai/proj/scratch/utils/img_compare/image-compare-v2/frontend/src/components/Lightbox.tsx` - Lines 29-45, 101-137 (score loading/adjustment)

## Why Current Data Loss Protection Doesn't Work

The `/api/scores` POST endpoint has this check:

```javascript
if (newCount < currentCount * 0.9) {  // Allow up to 10% reduction
    return res.status(400).json({ error: 'Data loss detected...' });
}
```

**But**: This only protects against data POSTed from the frontend. The corruption is happening during concurrent read-modify-write cycles in `/api/adjust-score`, which reads/writes complete files.
