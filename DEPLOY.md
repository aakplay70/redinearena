# Deploying Redline Arena

This is a pure client-side static app (no build step, no server, no runtime
dependencies). Any static host works. Two browser-only paths below — pick one.

Keys (OpenRouter, Perspective) are **entered in the app at runtime** and stored in
your browser's `localStorage`. They are never committed and never baked into the
deployed files, so it's safe to deploy the code as-is.

---

## Option A — Firebase Studio + Firebase Hosting

Firebase Studio (firebase.studio) is a browser IDE with a terminal and preview —
works fully on a Chromebook.

1. Open https://firebase.studio and sign in with your Google account.
2. **Import this repo**: "Import repo" → paste the GitHub URL of `redinearena`
   → pick the branch that has the code (see note at the bottom).
3. Open the built-in **Terminal** and run:
   ```bash
   # one-time: point the CLI at your Firebase project
   firebase login --no-localhost        # opens a Google auth flow
   firebase use --add                   # pick/create a project; sets .firebaserc
   ```
   (Or edit `.firebaserc` and replace the placeholder with your project id.)
4. **Preview** locally in the IDE:
   ```bash
   firebase emulators:start --only hosting
   ```
   Use the preview pane / forwarded port to open it.
5. **Deploy**:
   ```bash
   firebase deploy --only hosting
   ```
   The CLI prints your live `https://<project>.web.app` URL.

`firebase.json` in this repo already serves the app root and excludes `docs/`,
markdown, and dotfiles from the upload.

If Firebase asks to create a project first: console.firebase.google.com →
Add project (the free **Spark** plan is enough for Hosting).

---

## Option B — GitHub Pages (zero terminal, easiest on a Chromebook)

No CLI or Firebase account needed — everything in the GitHub web UI.

1. On GitHub: **Settings → Pages**.
2. Under "Build and deployment", Source = **Deploy from a branch**.
3. Branch = the branch with the code, folder = **/ (root)** → **Save**.
4. Wait ~1 minute; GitHub shows the live `https://<user>.github.io/redinearena/` URL.

Because the app uses ES modules and relative paths, it works from the repo
subpath without changes.

---

## Note on which branch to deploy

The repository is currently empty except for the feature branch
`claude/file-review-system-build-eg1it6`. Both options above are simplest when the
code is on the repo's **default branch (`main`)**. If the code isn't on `main`
yet, either merge the feature branch into `main` first, or select the feature
branch explicitly in the import/Pages step.
