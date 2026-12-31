# Demo data for client presentations

`prisma/seed-demo.mjs` fills the app with realistic fictional members so the matching, inbox and chat can be shown properly.
It is **demo-only**: remove it all before launch (one command).

## What it creates
* **60 members by default** (30 Pakistan-based, 30 United States-based, a few US-based members born in Pakistan), half men / half women.
  `--per-country N` (10-90) makes more: `--per-country 90` = 180 members.
* Real-looking profiles: realistic names for each country, real city locations (and birth places), ages 22-37, a short bio, hobbies, interests,
  activities, love languages, relationship style, "looking for" and age range, 3 photos, ~half with the verified badge, ~1 in 8 with a private profile,
  last-active times spread over the past two weeks, joined over the past two months.
* **Real astrology:** each member's Sun, Moon, Rising, Venus and Mars (plus all planets and houses) are *calculated* from their birth date, time and place by the same
  engine the app uses. So the compatibility percentages are genuine output of the matching algorithm, not random numbers.
* All emails end with `@demo.soulties.test` (a reserved domain that can never receive mail or belong to a real person), so demo accounts are easy to tell apart and remove.

## Commands (run on the server, in the project folder, after `git pull`)
```bash
# 1. create the members (re-running is safe: existing ones are skipped)
DEMO_PASSWORD='ChooseAStrongOne1' node prisma/seed-demo.mjs

# 2. give your real test account a ready-made inbox: 2 conversations + 3 incoming signals + notifications
#    (the account must already be registered in the app and have its birth details)
DEMO_PASSWORD='ChooseAStrongOne1' node prisma/seed-demo.mjs --for client.tester@gmail.com

# bigger pool
DEMO_PASSWORD='ChooseAStrongOne1' node prisma/seed-demo.mjs --per-country 60

# remove every demo member (and their matches, signals and chats)
node prisma/seed-demo.mjs --remove
```
Options: `--photos initials` (plain letter avatars instead of portrait photos), `--allow-production` (needed when `NODE_ENV=production`).
`DEMO_PASSWORD` is the password for all demo members (10+ characters, letters and numbers); it is never stored in the code.

## What the client sees
Log in as the test account: **Home** shows today's five matches from both countries with names, ages, sun signs and percentages; **Match detail** shows the
breakdown; the **Inbox** has two conversations (one unread); **Signals** shows people who reached out. Answering a signal (`POST /energy-signal`) unlocks chat live,
which demonstrates the "both people reach out" rule. Demo members never reply by themselves — their messages are pre-written.

## Good to know
* **`MESSAGE_ENCRYPTION_KEY` must be valid** (32 random bytes). The `--for` step stops with a clear message if it is not.
* **Match percentages are modest** (about 25-55%, average ~35%) because the score blends astrology with shared interests and love languages. That is the real algorithm's scale.
  If it should look higher for presentations, that is a product decision (rescaling the score) — ask before changing it.
* **Photos** load from public placeholder services (randomuser.me, picsum.photos). They look like real people but are not the person described, and they will not match
  Pakistani names ethnically. Use `--photos initials` if that is a concern. Photos need internet access on the phone.
* Demo members count in the admin dashboard statistics and will receive the daily generated horoscopes like everyone else (negligible cost). Remove them before launch.
* Do **not** leave demo accounts on a live production server: they share a password.
