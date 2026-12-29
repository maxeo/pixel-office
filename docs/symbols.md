# What every symbol means

*[Italiano](simboli.md)*

On the left is the tower, with one floor per conversation; on the right the room of the chosen floor. With the mouse over it, an object lights up. A click opens its card, which explains everything in words. The button at the top, "Who works with whom", brings down the diagram of the agents. Tab opens a list of the same things, for keyboard users.

## On the phone

![The tower, a room and a card on a narrow screen](images/phone.png)

On a narrow screen, or in a narrow window, you see one thing at a time. It starts from the tower: under each floor it says who is working, who is on hold and who wants an answer. Touch a floor to enter the room; go back with the arrow at the top or with the back key.

The room is split into two halves, one below the other, and further down there is the list in words. Turn the phone to see it whole. A touch opens the card; close it with the × or by touching outside. The yellow buttons of those waiting for an answer always stay on the screen.

## On a small screen

![The whole room on a 630×420 screen](images/small.png)

On a low and wide screen, such as a little display kept on beside you, the whole room is visible at once and nothing scrolls. At the top there is a single line, with whoever is waiting for an answer on any floor. Below, if there is space left, there are the floors: a click changes room. The stripe on the left is yellow if someone is working there. The little building at the top left opens the tower, the four corners at the top right make the page full screen. On a larger screen the page goes back to normal, without reloading.

## People

| Sign | Meaning |
|---|---|
| Grey-haired person in the room on the right | leads the floor. The title (Director, Team leader, Coordinator…) is fixed for each floor; a name written in `workers.json` wins |
| Person with a crown | you, with the name from the settings (`person`), or "CEO" if there is none: arrives when you write, leaves after the answer |
| Courier with an orange cap | brings the task of an automation; if the agent is busy, waits |
| Same person but smaller, with a "+" | the same agent with a second job |
| Name plate with a golden edge | main agent; without the edge, a helper |
| Two coloured letters on the name plate | the subscription in use, in the colour chosen in T3 Code |
| Tag raised above the head, then another one on the chest | is switching provider or subscription: takes the old tag off the name plate and puts the new one there; the bubble says from which to which, the card what was used before and how long ago it changed. During a build only the tag changes, with the bubble |
| Notches on the name plate | [the grade of the model](#the-grade-of-the-model), from 1 to 4 |
| Raised hand and yellow bell | waiting for your answer |
| Red "!" | an error still open |
| Remote control in hand | using the T3 Code built-in browser |
| Percentage above the head | progress of the build; "…" if not known |
| Flying sheet of paper | a message between two agents |
| Grey-haired person coming out of the photocopier | a fork was born from the conversation: the second director goes to open the new floor, and carries its name |
| Amber folder in the hands | a floor born from another merges back: its leader takes the folder down, hands it over and goes back up |
| Cardboard box in the hands | is moving to another floor, with the agents it called; the card says where it comes from |

The icon next to the head says what the agent is doing:

| Icon | Meaning |
|---|---|
| `>_` | running a command |
| pencil | writing a file |
| open book | reading |
| magnifying glass | searching |
| window with tabs | uses the built-in browser |
| cloud | thinking |
| two people | talking to another agent |
| gear | using another tool |
| hourglass | waiting for a result: a background command or another agent. The card says which and for how long |
| X | stopped by an error |

Sentences in italics in the bubbles are jokes. The ones in bold are real data.

### An empty room

If nobody on a floor is working, waiting, asking or stopped by an error, there is no one in the room and the light is low. The conversation is still there: whoever leads the floor is in "Who works with whom", and the card says how long ago the work ended.

When a message arrives, whoever leads the floor runs in and turns the light back on: sometimes braking too late and overshooting the desk, sometimes dropping the papers and picking them up, sometimes losing hold of the coffee, sometimes facing the wrong way in the lift. If the message is a phone call, the phone keeps ringing until someone gets there. If you were looking at another floor and open this one within a minute and a half, you still see the entrance, once; if the turn is already over, or there is a question or an error, they are already at the desk.

After the answer everyone stays for another minute, then goes to the lift; whoever leads the floor is the last one out and turns off the light. If a message arrives in the meantime, they come back.

## The grade of the model

On the name plate there are one to four **notches**: how capable the model used by the agent is. Four are golden. At a desk they are under the name, to the right of the subscription tag; for someone standing they are next to the name, and if there is no room only the name shows. The colour of the tag tells the subscription, the notches the model. The name of the model and its grade are in the card, on click.

| Notches | Claude | OpenAI | Google (estimate) | Others (estimate) |
|---|---|---|---|---|
| 4, golden | Fable | Astra | | |
| 3 | Opus | Sol | Gemini 4 Neon, Gemini 4 Carbon | |
| 2 | Sonnet | Terra | Gemini Helium, Gemini 4 Hydrogen, Gemini 4 Argon | Kimi K3.2 Flash, Kimi K3.1 Pro, MiniMax M4 |
| 1 | Haiku | Luna | | DeepSeek V4 Pro, MiniMax M3.1 Flash, MiniMax M3, MiMo V2.6 Pro, MiMo V2.6 Flash, Hy4.1 Flash, Nemotron 3.5 Super VL, Nemotron 3.5 Lightning |

**It is not an official ranking.** The grades of Claude and OpenAI were chosen by the author of the page, by family, and hold for every version. Those of Google and the others are an estimate as of 28 December 2026, based on <https://artificialanalysis.ai/leaderboards/models>: they hold only for the version written here, and the card adds "estimate". Every other model has no notch and the card says "grade not known": it does not mean it is worth little. Effort does not count.

## This PC

![A floor without builds](images/floor.png)

The agents work on this computer, so its area is on every floor. The cabinet shows the load **of the whole computer**, not just of that floor. If a build of another floor is running on it, the card says so, but the build is shown only on its own floor.

The other computers, the build desks, the queue and the emulators are only on the floor chosen with `main`. On the other floors the desks belong to the agents: main ones in front, helpers behind, and whoever does not fit in the rows just below.

## The projector

![The screen is down: two agents are using the built-in browser](images/projector.png)

When an agent on the floor uses the T3 Code built-in browser, the screen comes down and the projector lights up. The plate has the agent's name; if there are more than one it says how many, and a click lists them. Each tab at the top of the screen is one of them, in the colour of their shirt. The page is made up and always the same: the real one is never read.

The screen goes back up when the browser is closed, when the turn ends, or a minute after the last time. Screen up means nobody is using it, not that the tab is closed: that is not known. The real Chrome does not count.

## Builds

![The card with the phases](images/phases.png)

The strip above the desk has four icons: **setup** (gear), **code** (brackets), **package** (box), **tests** (tick). The lit one is running. The others do not mean "done" or "to do": that is not known.

- **Cabinet of each computer**: three columns of lights, for processor, memory and graphics card. Smoke comes out at full load.
- **Phones on the bench**: the emulators. Bright screen if testing or if it is known who uses it, blue if on and nobody is known to use it, black if starting up. Whoever it belongs to stands by it. On another computer the tests cannot be read: the card only says it is on or in use.
- **Computer not answering**: its area is covered and the sign says so; the line at the top names it, and its builds are not counted as zero.
- **Work with no name**: a build whose owner cannot be told has nobody at a desk; it is listed on the card of that computer’s cabinet.
- **Pinboard**: the last finished things. Tick: succeeded. X: failed. Dash: interrupted. "?": result not read.
- **Queue**: who is waiting for a slot.

## Pull requests

Green sheet with a tick: checks passed. Yellow with dots: running. Red with an X: failed. Grey: no checks, or state not read. The board holds four; "+2" means two more, and a click on the board lists them all.

When the project of the floor publishes something to GitHub (a push from this PC), a **parcel** is packed near the lift, a balloon inflates and the parcel leaves through the ceiling. The bubble says which project. Nobody carries it, because git does not say who did it: if the project has several floors, it shows on all of them. Several pushes within half a minute make one parcel, and those made before the page was opened are not replayed.

## Subscriptions

![The board and its card](images/subscriptions.png)

For each one, the top bar is the 5-hour limit and the bottom one the week. The number is what is left. If there is a monthly limit too, it is the lilac strip attached below.

The **white notch** is the time left before the reset. If the bar goes past it, all is well; the hatching is what is missing to get there.

| Sign | Meaning |
|---|---|
| Green ▲ | on track |
| Yellow ▬ | just below, within 10 points |
| Red ▼ | off track or used up |

When T3 Code has not refreshed a figure for more than half an hour, it stays on the board, **dimmed**: it is the last known value, with no notch and no sign, because those depend on the present time. The card says how old it is. A **dash** in the bar is a figure that was never there, or that no longer holds because the period has reset since.

The sign follows the worst period. The bar turns yellow below 25%, red below 10%.

## Automations

![The courier waits for the agent to be free](images/automations.png)

The diary on the wall lists the ones of the conversation. Green clock: on, with the time it starts. Moon: paused. Red stamp: it went badly last time. When one goes off, the bell rings and its line lights up.

## The tower

![The tower](images/tower.png)

One floor for every open conversation, grouped by project, the most recent at the top. A click takes you to that floor. Of the closed ones there is only the number, at the bottom. When a conversation opens, the other floors make room and its floor appears; when it closes the workers come to take it down.

| Sign | Meaning |
|---|---|
| Lit windows | someone is working; the silhouettes are the agents. They light up and go dark gently, one after the other |
| Scaffolding | floor born less than ten minutes ago |
| Moon | snoozed conversation |
| Small clock next to the name | has automations on; red if one went badly |
| Person with a crown | the last floor you wrote to |
| Wooden ladder | the floor above was born from the one below (a T3 Code fork) |
| Same colour, lighter | floors of the same family; lighter at every step |
| Person with a box in the lift shaft | an agent is moving from one floor to another |
| Person with a sheet or a folder in the shaft | is going to open a new floor; or is merging back into the original one |
| Yellow "?", red "!" | someone is waiting for you; someone is stopped by an error |
| Workers with helmets and a crane | a conversation has just closed: its floor is going away |
| "Idle floors" | floors where nothing has happened for over 3 hours; a click opens them again |
| Porter with a cardboard box | is putting an idle floor away, or bringing it back |
| Winch on the roof | a floor is going up to the top: it has woken up, or you have just written to it |
| Front desk | automations without an open conversation |

### The order of the floors

When the page opens the order is worked out from scratch. At the top are the floors where someone has something to do, starting from the one you wrote to last; below are the idle ones, by last activity. A project sits where its highest floor sits. A floor born from another one stays right above it, even if the other is more recent.

While the page is open the floors stay where they are: work alone does not move them, and a floor that stops does not go down. Only a floor that wakes up, or that you write to, goes up to the top, and the others make room. That is why after a while the order may differ from the one you get by reloading.

![The winch takes a floor that has just been written to up to the top](images/rising.png)

The winch on the roof lowers its hook, pulls the floor up and drops it into place: it takes less than three seconds. If the whole project has to go up, it goes up in one piece. If a floor is closing in the meantime, one of the two waits. While the pointer or the keyboard is on the floors nothing moves, until it leaves or half a minute goes by without moving. On a small display, or if the floor is not in view, the floors simply slide.

### A floor that goes away

![The workers take a floor apart and the crane knocks it away](images/dismantling.png)

The lights go off, the workers carry the windows away and knock down the wall, then the foreman raises the sign and the crane's ball sends the floor flying. The ones above drop into place. It takes about seven seconds. If several floors close together there is only one full scene: the crane deals with the others straight away. If the conversation opens again, the workers put everything back.

It happens only if the conversation closes while you are watching. On a small display, or if the floor is not fully in view, the lights go off and the others move back together; with reduced motion there is no animation at all.

### Idle floors

A floor where nobody is working, waiting or asking, and with no error, leaves the tower 3 hours after its last activity and goes into the "Idle floors" line at the bottom. Open the line to read its name, its project and how long it has been idle; a click takes you to the floor. If a project has only idle floors its name goes away too. The floor you are looking at stays in place until you choose another one, and if all of them are idle the most recent one stays as well.

The porter puts it away: he pulls the shutter down, folds the floor into a cardboard box and rides it down to the line. It takes three and a half seconds; if there are several floors there is one full scene and the others are quick. When a message arrives you see the opposite: the box comes out of the line, the floor opens, the windows light up and whoever leads it runs up. There is no scene when the page opens, on a small display, with reduced motion, or if the floor is not fully in view.

### Floors born from others

![Three floors born from another one, with their ladders](images/ladders.png)

When a conversation is forked into another one, the two floors stay close together, joined by a ladder. If more than one is born they share the same ladder, which has a landing at every floor it leads to; the floors it passes without a landing have nothing to do with it. A floor born from a floor born from another has its own ladder, a little further right. The ladder is built one rung at a time from the original floor, when someone goes to open the new one; before the floor closes it is taken down the same way.

The card of whoever leads the floor says "Born from the floor…" and, after a merge, "Merged back into the floor…" and how long ago. While the merge is pending the card says so in words: the folder is handed over only when T3 Code counts it as delivered. Afterwards the ladder is taken down and the floor stays as long as the conversation is open. If the original floor is closed there is no ladder, but the page still says where the floor comes from.
