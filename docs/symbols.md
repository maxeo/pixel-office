# What every symbol means

*[Italiano](simboli.md)*

On the left is the tower, with one floor per conversation; on the right the room of the chosen floor. With the mouse over it, an object lights up. A click opens its card, which explains everything in words. The button at the top, "Who works with whom", brings down the diagram of the agents. Tab opens a list of the same things, for keyboard users.

## On the phone

![The tower, a room and a card on a narrow screen](images/phone.png)

On a narrow screen, or in a narrow window, you see one thing at a time. It starts from the tower: under each floor it says who is working, who is on hold and who wants an answer. Touch a floor to enter the room; go back with the arrow at the top or with the back key.

The room is split into two halves, one below the other, and further down there is the list in words. Turn the phone to see it whole. A touch opens the card; close it with the × or by touching outside. The yellow buttons of those waiting for an answer always stay on the screen.

## People

| Sign | Meaning |
|---|---|
| Grey-haired person in the room on the right | leads the floor. The title (Director, Team leader, Coordinator…) is fixed for each floor; a name written in `workers.json` wins |
| Person with a crown | the boss: arrives when you write, leaves after the answer |
| Courier with an orange cap | brings the task of an automation; if the agent is busy, waits |
| Same person but smaller, with a "+" | the same agent with a second job |
| Name plate with a golden edge | main agent; without the edge, a helper |
| Two-letter tag on the desk | the subscription in use, in the colour chosen in T3 Code |
| Raised hand and yellow bell | waiting for your answer |
| Red "!" | an error still open |
| Percentage above the head | progress of the build; "…" if not known |
| Flying sheet of paper | a message between two agents |
| Cardboard box in the hands | is moving to another floor, with the agents it called; the card says where it comes from |

The icon next to the head says what the agent is doing:

| Icon | Meaning |
|---|---|
| `>_` | running a command |
| pencil | writing a file |
| open book | reading |
| magnifying glass | searching |
| cloud | thinking |
| two people | talking to another agent |
| gear | using another tool |
| hourglass | waiting for a result: a background command or another agent. The card says which and for how long |
| X | stopped by an error |

Sentences in italics in the bubbles are jokes. The ones in bold are real data.

## This PC

![A floor without builds](images/floor.png)

The agents work on this computer, so its area is on every floor. The cabinet shows the load **of the whole computer**, not just of that floor. If a build of another floor is running on it, the card says so, but the build is shown only on its own floor.

The other computers, the build desks, the queue and the emulators are only on the floor chosen with `main`. On the other floors the desks belong to the agents: main ones in front, helpers behind, and whoever does not fit in the rows just below.

## Builds

![The card with the phases](images/phases.png)

The strip above the desk has four icons: **setup** (gear), **code** (brackets), **package** (box), **tests** (tick). The lit one is running. The others do not mean "done" or "to do": that is not known.

- **Cabinet of each computer**: three columns of lights, for processor, memory and graphics card. Smoke comes out at full load.
- **Phones on the bench**: the emulators. Bright screen if testing, blue if free, black if starting up.
- **Pinboard**: the last finished things. Tick: succeeded. X: failed. Dash: interrupted. "?": result not read.
- **Queue**: who is waiting for a slot.

## Pull requests

Green sheet with a tick: checks passed. Yellow with dots: running. Red with an X: failed. Grey: no checks, or state not read. The board holds four; "+2" means two more, and a click on the board lists them all.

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

One floor for every open conversation, grouped by project. A click takes you to that floor. Of the closed ones there is only the number, at the bottom.

| Sign | Meaning |
|---|---|
| Lit windows | someone is working; the silhouettes are the agents |
| Scaffolding | floor born less than ten minutes ago |
| Moon | snoozed conversation |
| Small clock next to the name | has automations on; red if one went badly |
| Person with a crown | the last floor you wrote to |
| Person with a box in the lift shaft | an agent is moving from one floor to another |
| Yellow "?", red "!" | someone is waiting for you; someone is stopped by an error |
| Front desk | automations without an open conversation |
