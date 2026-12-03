# GitHub Wrapped

Type any GitHub username and get their year as a story: up to 16 animated cards with a four question quiz along the way. Pick other years at the end. Save any card as a PNG or the whole story as an MP4. The video is rendered and encoded in your browser.

**Live: https://aspire488.github.io/github-wrapped/**

Link straight to anyone with `?u=USERNAME&y=YEAR`. The year defaults to the current one.

## Where the data comes from

The page tries these in order:

1. `api/wrapped?user=NAME&year=YEAR`, a server route (Vercel). It needs a `GITHUB_TOKEN`, and adds top repos by commits, languages by commits and the most starred repo you sent a pull request to. Without a token, or if GitHub fails, the page moves on to 2 and 3.
2. `docs/data/NAME-YEAR.json`, a saved snapshot. Make one with `GITHUB_TOKEN=... node snapshot.mjs NAME YEAR`, using a token with no scopes. Private repos are left out and the calendar always comes from the public page. For the current year the calendar is still read live, so it ends on the day you look.
3. In the browser: the calendar and yearly totals from [github-contributions-api](https://github.com/grubersjoe/github-contributions-api), a third party service that receives the username, and the rest from GitHub's public API. GitHub limits that to 60 requests an hour per visitor. Past the limit the story still works, with fewer cards.

GitHub Pages has no server, so the live link uses 2 and 3.

## Run it

```
npm install --ignore-scripts
npm run dev    # http://localhost:4173
npm test
```

To host the server route, import this repo in Vercel. `vercel.json` has the settings. If you add a `GITHUB_TOKEN`, use one with no scopes: the route is public.

## How it works

- `docs/shader.js`: one WebGL fragment shader draws the glow, grain, text shadow and progress bar.
- `docs/player.js`: the cards. Every frame is a pure function of time.
- `docs/rewards.js`: the rules behind the rewards, tags and dev card rating.
- `docs/quiz.js`: the questions. They are part of the live story, not the saved video.
- `docs/export.js`: steps time at 30 fps and encodes H.264 with [Mediabunny](https://mediabunny.dev) (MPL 2.0, in `docs/vendor`). Falls back to MediaRecorder.

Built from the prompt in [Avi Vashishta's post](https://www.avivashishta.com/blog/github-wrapped-video-webgl). Not affiliated with GitHub or Spotify.
