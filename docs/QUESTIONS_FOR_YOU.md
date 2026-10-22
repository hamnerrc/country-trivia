# Questions for you

Write your answer after each `Answer:`. Short answers are fine, and you can skip anything you
don't care about yet. Background for each question is in `GAME_DESIGN.md` and `GAMEMODES.md`.

## Players and setup
**Q1.** How many players per game? (I proposed 2–6.)
Answer: yes

**Q2.** Real-time only (everyone online at once), or also asynchronous, like Words With Friends,
where you take your turn whenever you like?
Answer: real time

**Q3.** Should players also be able to play solo, or against a computer opponent?
Answer: no solo

**Q4.** Who picks the gamemode: the host, a random draw, or a vote?
Answer: random player

**Q5.** Is the gamemode **revealed at the start** (strategy), **hidden until the end**
(bluffing), or a lobby option?
Answer: revealed at the start, but mystery option allowed. The game would never show how many points opponents have till end for all modes though.

## Turns and rules
**Q6.** After a wrong answer, should the country stay open for everyone? Should the player who
got it wrong be blocked from that country for a while?
Answer: blocked is good

**Q7.** Should there be an answer timer? If so, how long? (I proposed 20 seconds.)
Answer: 20 is good

**Q8.** Do you like the **risk/reward** rule, where more valuable countries get harder
questions? Or should difficulty be one setting for the whole game?
Answer: thats a great idea

**Q9.** Score with **raw values** (Russia = 17.1 million km²) or **ranks** (the biggest country
is worth 194 points, the smallest 1)?
Answer: real values is more fun

**Q10.** How does a game end: a fixed number of rounds, a time limit, all countries claimed,
or first to a target score?
Answer: first to a target score

**Q11.** Do you want stealing or challenging claimed countries, or are claims permanent?
Answer: I guess maybe steal if you answer the hardest question, but i dont want people stealing the best one over and over from each other.

**Q12.** Any bonuses, like owning a whole region or a chain of bordering countries?
Answer: sure if you are in like napoleon mode or something.

## Content
**Q13.** I added the 5 UN members that were missing (Bhutan, Bosnia and Herzegovina,
Liechtenstein, Montenegro, North Macedonia). Taiwan is also included. Should I add Vatican City,
Palestine, Kosovo, or territories like Greenland and Puerto Rico? (Some of these are politically
sensitive, which is your call.)
Answer: yes, add those too.

**Q14.** Questions are multiple choice (4 options). Do you also want other formats, like typing
the answer, picking a flag, or "higher or lower"?
Answer: multiple choice for now

**Q15.** Should players see a short explanation or fun fact after answering? (I can add a
`fact` line to every question.)
Answer: sure

**Q16.** Are any topics off-limits? Some current questions mention wars, genocides and
dictators, written factually. Should I keep, soften or remove those for your audience? Who is
the audience: friends, a class, the public?
Answer: just friends, its fine

## Accounts and tech
**Q17.** How should sign-in work: Google, email, a guest username, or several of these?
Answer: google / email is good

**Q18.** Are you happy to use a hosted backend like Supabase or Firebase (free tiers), or do you
want to run your own server?
Answer: free tier only

**Q19.** Web only, or also mobile?
Answer: web

## Gamemodes
**Q20.** Tick the gamemodes you approve for data collection (details in `GAMEMODES.md`):

- [-] Area
- [-] Population
- [-] Coastline
- [-] High Ground (highest point)
- [ ] Neighbours (land borders)
- [-] Crowded (population density)
- [-] Wide Open (lowest density, reverse)
- [-] Tiny Titans (smallest area, reverse)
- [-] Birdwatcher (bird species)
- [-] Wild Kingdom (mammal species)
- [-] Forest Cover
- [ ] Ring of Fire (volcanoes)
- [ ] Protected Planet
- [-] Big Money (GDP)
- [-] Rich List (GDP per capita)
- [-] Black Gold (oil reserves)
- [-] Coffee Run
- [-] Tourist Trap
- [ ] Heritage (UNESCO sites)
- [-] Podium (Olympic medals)
- [-] World Cup appearances
- [-] Nobel laureates
- [-] Babel (languages)
- [-] Mystery (random hidden mode)
- [-] Mixed Bag (mode changes each round)
- [-] Alphabet
- [-] Flag Colours
- Your own ideas:
