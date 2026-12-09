# MGT 171 operations simulations

Seven browser simulations for MGT 171 in the UC San Diego theme. Plain HTML and JavaScript with no build step and no outside libraries, so GitHub Pages hosts it for free and it loads fast.

| Sim | File | Chapter | Time for students |
|---|---|---|---|
| Triton Outfitters (strategy) | sims/strategy.html | 1 | 45 to 60 min |
| Triton Biolab (process, Littlefield style) | sims/process.html | 2 | 60 to 90 min |
| Geisel Bottling (SPC) | sims/quality.html | 3 | 60 min |
| Price Center Coffee (forecasting) | sims/forecasting.html | 4 | 60 to 75 min |
| Campus Pharmacy and Sun God (stochastic inventory) | sims/inventory.html | 6 | 60 min |
| Triton Beer Game (bullwhip) | sims/beergame.html | 8 | 45 min |
| Scripps Print and Bind (job scheduling) | sims/scheduling.html | 7 | 45 to 60 min |

## Setup (about 10 minutes, once)

### 1. Make the results sheet
1. Create a new Google Sheet (for example "MGT 171 Sim Results").
2. Open Extensions then Apps Script. Delete what is there and paste in `apps-script/Code.gs`. Save.
3. Click Deploy then New deployment. Pick type Web app. Set Execute as **Me** and Who has access **Anyone**. Click Deploy and approve the permissions.
4. Copy the Web app URL that ends in `/exec`.

### 2. Connect the site to the sheet
Open `config.js` and paste the URL between the quotes after `SHEET_URL`. Change `CLASS_CODE` if you want a different code. Give the code to students in class or on Canvas.

### 3. Put it on GitHub Pages
1. On github.com create a new public repository, for example `mgt171-sims`.
2. Click "uploading an existing file" and drag in everything in this folder (index.html, config.js, README.md and the assets, sims and apps-script folders). Commit.
3. Go to Settings then Pages. Under Branch pick `main` and `/ (root)`. Save.
4. After about a minute your site is at `https://YOUR-USERNAME.github.io/mgt171-sims/`. Post that link on Canvas.

To change anything later, edit the file on GitHub and commit. Pages updates in about a minute.

## Time windows
Each simulation opens and closes on the times in `schedule.json` (San Diego time, `YYYY-MM-DD HH:MM`, 24 hour clock). Leave both blank to keep a simulation always open.

* Before it opens, students see a countdown and cannot sign in. After it closes, they cannot start.
* Students who already started get a 10 minute warning, then `graceMinutes` extra minutes to submit, then the page locks. Everything they did is already saved.
* The time comes from GitHub's server clock, so changing a laptop clock does not help.
* The sheet stamps every row with the server time and a Window column (ok, grace, BEFORE OPEN, AFTER CLOSE), because a determined student could bypass any check that runs in the browser.
* To test outside the window, add `?preview=` plus the `previewKey` from `schedule.json` to a simulation link, for example `sims/strategy.html?preview=shirin-preview`. Preview attempts are marked "preview" in the Summary tab. Anyone can read `schedule.json`, so this key only keeps honest students out.

## What gets saved
Every simulation writes to its own tab (strategy, process, quality, forecasting, inventory, beergame, scheduling). Each row has the time, student ID, name, section, attempt number, session id, event and full data as JSON. Saved events include

* sign in with browser and screen details
* the student's scenario (hidden events, demand parameters)
* every decision, setting change, purchase, order and checkpoint answer, with the correct answer and points
* round or period results and full histories
* debrief answers
* integrity events (leaving the tab and for how long, blocked copy, paste, print and shortcut attempts)

A **Summary** tab gets one row per finished attempt with the auto score, the score breakdown, tab leaves and blocked actions.

If the network drops, rows wait in the browser and resend on their own. The dot next to the student's name is green when everything is saved.

## Scoring
Every simulation is graded automatically out of 100. Finishing earns 20. Performance against a do nothing plan and a strong benchmark earns up to 40, and getting halfway to the benchmark earns all 40. Hand calculation checkpoints earn up to 25, and 90% right earns all 25. A three question quiz earns 15. Hints are free.

Students get 3 attempts per simulation and the best score counts. The **Grades** tab shows each student's best score and attempts used for every simulation. Attempts are counted in the sheet by student ID, so a new browser does not reset them. Closing or refreshing the page uses up the attempt.

Every attempt gets new numbers, generated from the student ID and the attempt number.

## AI and integrity
Text selection, copy, cut, right click, printing and common shortcuts are blocked. Paste is blocked in written answers. Leaving the tab is logged with time away, and a faint name and student ID watermark covers the page. No web page can stop a phone photo, so the strongest protections are the per student scenarios, the hand calculation checkpoints and the debriefs that must cite the student's own numbers.

## Testing yourself
Open any sim, sign in with a test student ID such as 200000000 and the class code, play it through, and check that rows appear in your sheet.
