# Bot Calendar

Your bots' week on one page, without the noise. Most automations do the same thing every day and go
fine, so Bot Calendar counts those and shows what stands out.

![Eight of Orca's bot mascots looking over a week in Bot Calendar, with sample data](images/cover.png)

- **Problems, by cause.** Ten jobs stopped by one usage limit are one card, not ten.
- **What still needs you.** A problem stays red only while one of its jobs hasn't worked since. Once they
  all have, it folds into a line such as "5 jobs failed, working again".
- **What's different each day.** One-time follow-ups, weekly jobs and work started by an event get a
  card with their bot's picture.
- **The rest is a count.** "36 routine jobs ran"; click it to see each job and when it runs. Routine
  means at least five days of every week. Turn on **Routine jobs** at the top to list them on each day
  instead; your choice is kept.
- **Details.** Click a card for its automations, times and Orca's own words for what went wrong.
- **Open bot** goes from a card to that bot in Orca.
- **Only some bots.** Click their pictures at the top. Your pick is kept for next time.
- **Pause or resume** an automation from its details. Orca asks you first. Once its details close, an
  automation you paused is resumed from Orca's Automations page.

It opens two days back, so yesterday's problems are there, and the arrows move a week at a time.
Needs Orca **1.4.330** or later, in the desktop app; open it from the calendar icon in Orca's navigation.

![The details of a usage limit: the five jobs it stopped and which work again, with sample data](images/details.png)

## What it doesn't show

- Automations waiting only for an event, such as a pull request merging: they have no time.
- Bots and automations of other computers or paired Orca servers.
- Outfits on bot pictures.
- Runs Orca skipped on purpose: a check that said there was nothing to do, or an earlier run still
  waiting to start.

## Access and privacy

It makes no network requests. It asks for:

- **Its own code on your computer** (`trusted-worker`). Orca's plugin API leaves out bots, one-time
  runs and run history, so the worker runs `orca automations list`, `orca automations runs` and
  `orca bot list`. It also reads `bot.json` and `avatar.png` in each bot's folder for its picture, and
  asks your system to open an `orca://bot/…` link when you press Open bot.
- **Read automations**, to notice changes without starting a process.
- **Change automations**, only to pause or resume one when you press the button.

Prompts, transcripts and run output stay in the worker and are never sent to the page. The page keeps
automation names, schedules, run times and error messages, and small copies of bot pictures, in its
own storage on this computer so it can open at once.

## How it stays fast

- The page draws from its saved copy first, then catches up. Nothing runs while it is closed.
- A catch-up reads only runs newer than the saved ones. Older weeks are read when you go to them.
- While open, it asks Orca once a minute whether anything changed, and starts `orca` only if so, if
  something is running, or if there are more automations than that answer holds (200).
- Only days whose contents changed are written to the page.

## Development

Plain ES modules with no build step and no dependencies. Load this folder in Orca with
**Settings → Plugins → Development folders…**, or work on it in a browser:

```sh
node scripts/preview.mjs          # made-up bots; add ?dark or ?light to the address
node scripts/preview.mjs --live   # your own bots, read only
node --test tests/*.test.mjs      # ORCA_DIR=/path/to/orca also compares schedules with Orca's own
orca plugin test .                # the same, and the worker against Orca's checks
```

| File | What it does |
| --- | --- |
| `worker/` | Runs `orca`, reads bot pictures, and passes on only the fields the page draws |
| `panel/schedule.js` | When an automation runs, by Orca's rules |
| `panel/week.js` | What each day shows: problems, cards and the routine count |
| `panel/store.js` | The saved copy, and catching up with new and older runs |
| `panel/pictures.js` | Each bot's picture and color |
| `panel/calendar.js` | The page |

The listing images show the made-up bots. To make them again, start the preview with `NOW` set to a
Wednesday morning, save `images/week.png` (light) and `images/details.png` (dark) from a 1280 × 800
window at 1.25×, then `images/cover.png` from `scripts/cover.html` in a 1600 × 1000 window.

## License

MIT. The mascots are Orca's own.
