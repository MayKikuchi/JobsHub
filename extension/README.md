# JobsHub Saver (Chrome extension)

Saves the job posting you're viewing to your local JobsHub (server must be running on :1989).

## Install (once)
1. Open `chrome://extensions` and turn on **Developer mode** (top right).
2. Click **Load unpacked** and select this `extension/` folder.
3. Pin it: puzzle-piece icon → pin **JobsHub Saver**.

After editing these files, click the reload icon on the extension's card in `chrome://extensions`.

## Use
1. Open a job: Google Jobs (search e.g. "software engineer jobs vancouver" and click a posting),
   LinkedIn, Indeed, or any company careers page.
2. Click the extension icon (or press **Alt+Shift+S**).
3. Check the pre-filled fields, edit if needed, then **Save job**.
   - Tip: if the description looks messy, select the description text on the page first,
     then open the extension. Selected text is used when nothing better is found.
4. **Open in JobsHub** goes to the job's page in the app. Saving the same posting again shows
   "Already saved" instead of creating a duplicate.

## How it reads pages
Structured data (JSON-LD `JobPosting`) first, then site-specific readers for Google Jobs, LinkedIn,
and Indeed, then a generic fallback. It only reads a page when you click the icon (`activeTab`).
