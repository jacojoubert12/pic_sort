# Score Saving Issue - Debug Guide

## Current Status
- ✅ **API Backend**: WORKING PERFECTLY (verified with tests)
- ✅ **Scores Database**: 33,018 images with complete history (restored and merged)
- ✅ **Results Showing**: 4,965 quality images displayed correctly
- ❌ **Frontend Voting**: Not saving scores from the UI

## The Problem
When you vote on an image in the Lightbox, the score doesn't save. The backend API works fine (we tested it), so the issue is in the frontend React code not properly calling or handling the API.

## How to Debug - Step by Step

### Method 1: Check Browser Console (Easiest)

**Step 1:** Open the app in your browser
```
http://localhost:4173  (or http://ai:4173)
```

**Step 2:** Open Developer Tools
```
Press F12 (Windows/Linux) or Cmd+Option+I (Mac)
```

**Step 3:** Click the "Console" tab

**Step 4:** Go to the Explorer or Results tab

**Step 5:** Click any image to open the Lightbox

**Step 6:** Click the UP arrow (▲) to upvote the image

**Step 7:** Check the console - you should see one of these messages:

**EXPECTED (Good):**
```
[LIGHTBOX] Calling adjustScore for: /media/ai/Lexar/Other/Gen/incoming/output/img2img/2025-07-26/152819_00001-2968041924.png, adjustment: 1
[LIGHTBOX] Score adjustment successful
```

**UNEXPECTED (Problem):**
- No messages appear at all
- Only error messages appear
- Network error appears

### Method 2: Check Network Activity

**Step 1:** Open Developer Tools (F12)

**Step 2:** Click the "Network" tab

**Step 3:** Open an image in Lightbox

**Step 4:** Click the upvote button

**Step 5:** Look for a request to `/adjust-score`
- Should be a POST request
- Status should be 200 (success)
- Response should show `{"success": true, "newScore": X}`

**If you don't see the request:**
- The frontend isn't calling the API
- The click handler isn't firing

**If you see the request but it fails:**
- Status might be 4xx or 5xx
- Response might show an error message

### Method 3: Check if Click Handlers Work

**Step 1:** Open Lightbox for an image

**Step 2:** Try other buttons:
- Close button (X) - should close
- Navigation arrows - should navigate between images
- Fullscreen button - should go fullscreen

**If only score buttons don't work:**
- Issue is specific to vote handlers
- Check the `startVoting` and `stopVoting` functions

**If no buttons work:**
- Issue is the Lightbox component isn't rendering properly

## What to Report

When you reproduce the issue, please tell us:

1. **Did you see `[LIGHTBOX]` messages in the console?**
   - Yes → API call is being made (problem is elsewhere)
   - No → Frontend isn't calling API

2. **Do you see a Network request to `/adjust-score`?**
   - Yes → Check the response status and body
   - No → Frontend isn't making the request

3. **What error messages appear (if any)?**
   - Copy and paste them exactly

4. **Which tab were you in?**
   - Explorer, Results, Compare, etc.

5. **Does closing and reopening the image show the old score or the new score?**

## Possible Root Causes

### Cause 1: Frontend Not Calling API
**Signs:**
- No [LIGHTBOX] messages in console
- No /adjust-score request in Network tab

**Solution:**
- Check if `handleVote()` function is being called
- Check if `imageApi.adjustScore()` is defined
- Check browser errors in console

### Cause 2: API Call Fails Silently
**Signs:**
- [LIGHTBOX] console message appears
- But no "successful" message
- Image closes without saving

**Solution:**
- Add try/catch error logging (already done)
- Check network response for errors

### Cause 3: Async Race Condition
**Signs:**
- Vote works once, but then fails
- Score updates but doesn't persist after reload
- Other buttons interfere with voting

**Solution:**
- Ensure vote handler prevents multiple simultaneous requests
- Add request cancellation for pending votes

### Cause 4: State Management Issue
**Signs:**
- UI updates (score changes in display)
- But backend doesn't get the request

**Solution:**
- Verify axios instance is configured correctly
- Check baseURL is '/api'

## Immediate Actions

### For User:
1. Open browser console (F12)
2. Go to Lightbox
3. Try to vote
4. Screenshot console output
5. Send us the messages

### For Developer:
1. Check if `[LIGHTBOX]` messages appear
2. Check Network tab for `/adjust-score` request
3. If request fails, check response body for error
4. If no request, debug `handleVote()` function

## Quick Test

Run this in the browser console while in Lightbox:

```javascript
// Test if the function exists
console.log('imageApi:', typeof imageApi !== 'undefined' ? 'loaded' : 'missing');
console.log('adjustScore:', typeof imageApi?.adjustScore === 'function' ? 'function' : 'missing');

// Test API directly
const testPath = '/media/ai/Lexar/Other/Gen/incoming/output/test.png';
fetch('/api/adjust-score', {
  method: 'POST',
  headers: {'Content-Type': 'application/json'},
  body: JSON.stringify({path: testPath, adjustment: 1})
})
.then(r => r.json())
.then(d => console.log('Direct API call result:', d))
.catch(e => console.error('Direct API call error:', e));
```

If this works but voting doesn't, the issue is in the React component setup.

## Files to Check

If you're debugging the code:
1. `frontend/src/components/Lightbox.tsx` - Vote handlers
2. `frontend/src/services/api.ts` - API client
3. `frontend/src/App.tsx` - Provider setup
4. Browser console - Error messages

## One Minute Diagnostic

```
1. Open console (F12)
2. Vote once
3. Send us screenshot showing:
   - Any messages (or "no messages")
   - Any errors (or "no errors")
   - The score you voted for
4. Tell us if you saw Network request to /adjust-score
```

That's enough information to fix the issue!
