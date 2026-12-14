# MLS General Manager

A browser game where you run an MLS club. It starts in the week of MLS Cup 2026, plays the 2027 Sprint Season, and then moves into the summer-to-spring calendar.

## Hosting

The game is a static site with no build step and no server code. You can serve this folder from anywhere:

- **GitHub Pages / Netlify / Cloudflare Pages / Vercel:** upload the folder as-is. `index.html` is the entry point.
- **Your own machine:** `python3 -m http.server 8000` in this folder, then open http://localhost:8000.
- **No server:** opening `index.html` directly also works in most browsers. Saving may be limited on `file://`.

Leagues save to the browser's IndexedDB. To share a league, go to **Settings → Download league file**. Anyone can load that file with **Import league file**, so a commissioner can host one league and hand it around. You can also control several clubs in one league for hot-seat play (Settings → Clubs you control).

## New in this version

- **Live match centre:** play any of your matches live, styled after FotMob. It has a running clock, speed controls (1x to 8x, and the space bar pauses), live player ratings, a momentum chart, a Facts timeline, lineups on a pitch, full team and player stats, and commentary. You can make substitutions and change mentality mid-match. Finished matches keep the same report page.
- **Full match engine:** every match, watched or not, is simulated minute by minute. It tracks possession, xG, shots, big chances, passes, tackles, cards, corners, offsides, saves and injuries, and these feed season stats, team stats and award races.
- **Real 2026 salaries:** MLSPA guaranteed compensation from the April 2026 salary guide, for every player listed there. Later signings are estimates, marked with *.
- **Real 2026 stats:** appearances, goals and assists from ESPN club stat pages (missing for NYCFC, the Red Bulls and Austin).
- **Faces:** illustrated faces made with facesjs (Apache-2.0). They are not likenesses of the real players.
- **New pages:** Free agents (with player interest), Transfer market, Re-sign players, Trading block (the AI sends offers), Power rankings, Team stats, Award races, Injuries, player search, and a Play menu with "Watch next match live" and "Sim to next match".

## What's modelled

- **Rosters:** all 30 clubs from their published squad lists (Sept–Oct 2026), with loans in and out. Ratings, ages and salaries are estimates.
- **2026 roster rules:**
  - $6,425,000 Salary Budget and $803,125 maximum charge
  - Senior and Supplemental slots (21–24 and 25–30), plus imputed charges for empty Senior slots
  - DPs with young-DP charges, and the U22 Initiative under both roster models
  - TAM ($2,025,000 for 2027) and GAM buy-downs
  - International slots, including the Canadian-club rules
  - Off-roster Homegrowns, waivers and buyouts, and the Roster Compliance date and Roster Freeze
- **Seasons:**
  - MLS Cup 2026: Vancouver vs. New England, December 18
  - The 2027 Sprint Season: 14 intra-conference games, then 8-team single-elimination playoffs
  - Projected 2027–28 format: 34 games, Wild Card, and a best-of-three Round One
- **Cups:**
  - Concacaf Champions Cup, starting from the real 2027 field
  - Leagues Cup: 18 MLS vs. 18 Liga MX clubs, with straight-to-penalties points
  - U.S. Open Cup, Canadian Championship and Campeones Cup
- **Front office:**
  - Trades with players, GAM, international slots and SuperDraft picks; the AI answers and can tell you what would make a deal work
  - Free agency, overseas scouting during transfer windows, the SuperDraft, and academy intake
  - Contract extensions, progression and retirements
- **God Mode:** edit any player, club or league rule, force trades, create players, and ignore compliance.

## Files

- `js/data-rosters.js`: one block per club. To update a roster, edit the lines there; each line is `number|pos|nat|name|age|ovr|pot|salary $k|designation|contract through|R or E` (R = MLSPA salary, E = estimate).
- `js/data-league.js`: clubs, 2026 tables, honours, and the non-MLS clubs used in cups.
- `js/rules.js`: roster-rule logic and the default rule values.
- `js/match.js`: the minute-by-minute match engine and ratings.
- `js/live.js`: the match centre (live and finished matches).
- `js/faces.js`, `js/vendor-faces.js`: generated faces (facesjs, licence in `js/vendor-faces.LICENSE.txt`).
- `js/data-stats2026.js`: real 2026 appearances, goals and assists.
- `js/season.js`: calendars, standings and competitions.
- `js/game.js`: the day loop, offseason, draft, transfer market and AI clubs.
- `js/trade.js`: trades.
- `js/ui.js` and `js/app.js`: the interface.

## v3

- **Match engine:** players now have six attributes (GK: six keeper ones), and the engine uses them. Finishing uses shooting, chances come from passing and dribbling, duels pit dribbling against defending, and pace matters on the break. Match fitness drains with pressing, altitude (RSL, Colorado) and age, and recovers day by day. Tired players get rotated. Injuries last days or weeks. There are also own goals, direct free kicks and corner headers. Calibrated to about 3.0 goals, 13 shots and 1.6 xG per team per game, with a realistic home edge.
- **Tactics:** pressing (low/mid/high), tempo (slow/normal/fast) and a "rest tired players" switch. AI clubs have their own styles.
- **Trades:** clubs value players by whether they're contending or rebuilding, by contract surplus and by age curve. Contenders buy from rebuilders. AI clubs send you unsolicited offers (**Trade offers** page), which you can accept, counter or decline.
- **Rosters:** AI clubs sign for their weakest starting position. Club options (estimated) are exercised by the AI or by you. Young players need minutes to develop. Morale moves with playing time and results, and it affects re-signing.
- **New pages:** Team of the Matchday, Compare players, playoff projections on Standings and the Dashboard (400 simulations of the remaining schedule), and condition, morale and form on the roster and player pages.
- **Your own photos:** Settings → Player photos. Drop image files named after players (e.g. `Hany Mukhtar.jpg`), or use the Photo button on a player page. Photos are resized and kept only in your browser; they are not part of league files.

## v3.1

- **Live sim fixed:** "▶ Next match live" in the top bar sims straight to your next match and opens it live, even across the offseason. Previously it stopped at the first news item if your club wasn't in the MLS Cup final.
- **Required tasks:** the sim won't move on until you've dealt with them, and Play takes you straight to the page:
  - contract decisions at the end of each season (re-sign or let go)
  - SuperDraft picks
  - at least 18 players and 2 goalkeepers before your matches
  - roster compliance from the Roster Compliance Date on
- Each required task shows as a red banner with a **Let assistant do it** button. A red "N to do" chip next to Play links to it. Suggested tasks (offers, injured starters, unhappy players, thin roster) appear in a To do list on the dashboard.
- **Momentum chart** redrawn as a smoothed wave with goal markers.

## Markets (v3.2)

A Kalshi-style prediction market played with fake money. Every contract is a yes/no question that pays $1 if it happens and $0 if it doesn't. The price in cents is the market's chance of it happening. You start with $1,000.

- **Games:** MLS games in the next 10 days. Home / Draw / Away and Over 2.5 goals are priced after 90 minutes. Playoff games have "to advance" contracts, which include extra time and penalties.
- **Live, in-play:** while you watch a match live, a Live market card on the match page reprices every minute from the score, the time left and red cards. Opening a ticket pauses the match.
- **Futures:** MLS Cup and the Supporters' Shield, with small price charts.
- **Awards:** Landon Donovan MVP and the Golden Boot, priced from 500 simulations of the rest of the season. Early numbers regress toward what's normal for each player.
- **Portfolio:** sell any open position back at the bid before it settles. History lists every settled or sold contract with its profit or loss.
- Yes and No prices add up to $1.01–$1.02; the extra is the spread. Contracts settle automatically when the match ends, the regular season ends (Shield and awards), or MLS Cup is decided. Your cash shows in the top bar. In God Mode you can reset the balance to $1,000.

