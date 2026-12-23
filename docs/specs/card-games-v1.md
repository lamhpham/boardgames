# Card games for friends, v1

Published as https://github.com/lamhpham/boardgames/issues/1. Terms in bold are defined in `GLOSSARY.md`.

A working prototype covers every user story below except 48 and 49. "Further Notes" lists what is still unverified.

## Problem Statement

I want to play card games online with my friends in real time. Existing sites such as dautri.com surround that with public rooms, ranking, world chat and accounts. I want to pick a game, send a link and start playing, on whatever device each of us has.

## Solution

A website where a **Player** creates a **Private Room** for Tien Len, Blackjack or Poker and shares its **Room Code** or invite link. Friends join without an account, each with a random name. The server runs the rules, keeps every **Hand** secret, limits each turn to the Response Time the **Host** chose, and holds a dropped Player's seat for 30 seconds.

Tic-tac-toe and Battleship, two Games for exactly two Players without cards, were added later. Their stories and rules are in https://github.com/lamhpham/boardgames/issues/31. The decisions below cover them where they name them.
## User Stories

### Rooms

1. As a Player, I want to create a Room by choosing a Game, so that I can start quickly.
2. As a Player, I want a random name without signing up, so that I can play at once.
3. As a Host, I want a Room Code, so that I can read it out to friends.
4. As a Host, I want to copy an invite link, so that friends join in one tap.
5. As a Player, I want to join by code or link, so that I reach the right Room.
6. As a Player, I want a clear message when a code is wrong, the Room has closed or it is full, so that I know what to do.
7. As a Host, I want my Room to be reachable only by code or link, so that strangers do not find it.
8. As a Player, I want to see who is seated, who is the Host and who is ready, so that I know what we are waiting for.
9. As a Player, I want to say I am ready or not ready, so that the first Round does not start without me.
10. As a Host, I want to start only with enough Players for the Game and everyone else ready, so that nobody is caught out.
11. As a Player, I want to read the rules inside the Room, so that I can check them while playing.
12. As a Player, I want to leave a Room, with a warning during play, so that I do not lose my seat by accident.
13. As a Player, I want the Host role to pass to the next connected Player when the Host leaves or times out, so that the Room can go on.

The Host also chooses the maximum number of Players and the Response Time when creating a Room, and can change both while nothing is being played. Stories for this are in https://github.com/lamhpham/boardgames/issues/22. In Tic-tac-toe and Battleship the Host chooses who goes first in place of the maximum, and in Battleship also whether a hit lets a Player shoot again.

### Turns and connection

14. As a Player, I want to see whose turn it is and how much time is left when there is a limit, so that I can follow the play.
15. As a Player, I want a safe automatic move when someone runs out of time, so that nobody blocks the table.
16. As a Player, I want my seat, Hand and score back after a refresh or a short disconnection, so that a bad connection does not end my game.
17. As a Player, I want to see who is reconnecting, so that I understand a delay.
18. As a Player, I want a seat to be freed after 30 seconds of disconnection, so that the Room is not stuck.
19. As a Player, I want nobody else to be able to see my Hand, even with browser tools, so that play is fair.
20. As a Player, I want illegal moves refused with a reason, so that I can correct them.
21. As a Spectator, I want to watch without seeing hidden cards, so that I can follow until I may play.

### Tien Len

22. As a Player, I want 13 cards in the order they were dealt, which I can drag to another place or put in order with a Sort button, so that I arrange my Hand myself and can plan my plays.
23. As a Player, I want the holder of the lowest card to open the first Round with it, and the previous winner to open later ones, so that the order follows the usual rules.
24. As a Player, I want to play singles, pairs, triples, fours, straights and runs of pairs, so that the full game is available.
25. As a Player, I want to pass and stay out until the next trick, so that play follows the usual rules.
26. As a Player, I want to chop 2s with bombs and be paid for it, so that holding bombs matters.
27. As a Player, I want four pairs in a row to chop out of turn, so that the southern rule is kept.
28. As a Player, I want instant-win Hands recognised at the deal, so that I do not have to claim them.
29. As a Player, I want penalties for held 2s and bombs, and double loss for playing no cards, so that the risks are real.
30. As a Player, I want Points to add up across Rounds, so that we can compare over an evening.
31. As a Late Arrival, I want to play from the next Round, so that I do not wait long.

### Blackjack

32. As a Player, I want everyone to start a **Match** with 1,000 **Chips**, so that it is fair.
33. As a Player, I want to bet 10 to 100 Chips each Round, so that I can manage my risk.
34. As a Player, I want to hit, stand or double, so that I have real choices.
35. As a Player, I want an automatic dealer that stands on 17, so that nobody has to deal.
36. As a Player, I want blackjack to pay 3 to 2, so that it feels special.
37. As a Player, I want the Match to end when one Player has Chips left, with no limit on the number of Rounds, so that we play as long as we like.
38. As a Player, I want the dealer to win when the last Players run out of Chips in the same Round, and a tie for the most Chips to be a draw when the Host ends the Match, so that the result is clear and honest.

One Player can also play a Solo Match, until they run out of Chips and the dealer wins. A Late Arrival can play from the next Round when the Host accepts them. The Host can end any Blackjack Match early. Stories for this are in https://github.com/lamhpham/boardgames/issues/22.

### Poker

39. As a Player, I want no-limit Texas Hold'em, so that I play the version I know.
40. As a Player, I want to fold, check, call, raise or go all in, so that I can play fully.
41. As a Player, I want correct side pots, so that all-ins of different sizes pay fairly.
42. As a Player, I want blinds from 5/10 that double every 5 Rounds, so that the Match ends.
43. As a Player, I want cards shown at a showdown but not after everyone else folds, so that bluffs stay secret.
44. As an **Eliminated** Player, I want to keep watching, so that I can stay with my friends.
45. As a Late Arrival, I want to join when the Match ends, so that nobody enters with an unfair stack.

### Devices and hosting

46. As a phone Player, I want cards large enough to tap, so that I do not misplay.
47. As a desktop Player, I want a layout that uses the wider screen, so that everything is visible at once.
48. As a Host, I want the site on a public address, so that friends outside my network can join.
49. As the owner, I want hosting to be free, so that a hobby project costs nothing.

## Implementation Decisions

- **Three modules:** an engine with the rules and no I/O, a server with Rooms, clocks and connections, and a web client. They share types.
- **One table interface.** Every Game implements it, so the server knows nothing about specific rules. From the prototype:

  ```ts
  interface Table<View> {
    readonly playing: boolean;      // from the start of a round until its result
    readonly matchActive: boolean;  // an unfinished match, also between rounds
    readonly step: number;          // changes when the turn clock must restart
    readonly stepSeconds?: number;  // its own limit for this step
    start(ids: string[], deck: Card[], settings: Settings): void; // the Room settings of that moment
    act(id: string, action: unknown): void;
    timeout(): void;                // what the rules say when time runs out
    leave(id: string): void;
    readonly lateArrivals?: {       // only in Blackjack
      canAdd(id: string): boolean;  // may this person join the active match
      add(id: string): void;        // seats them for the next round
    };
    endMatch?(): void;              // ends the match early, only in Blackjack
    view(viewer: string): View;     // only what this viewer may see
  }
  ```

- **Games for two.** Tic-tac-toe and Battleship share their Points, giving up, leaving and result through one base class. The Room passes the Players in playing order, and works out who goes first from the settings and the Host at the moment a Round starts. In the card games that order is the order of arrival.
- **The server decides everything.** Clients send intentions, and each Player receives only their own view. The server shuffles with a cryptographic random source, and gives every table one when it creates it. Tests pass a fixed one.
- **Client messages:** create, join, leave, ready, settings, start, end match, answer and act. Create carries the Game and the Room settings, settings carries every new value and the Players the Host agreed to remove, and answer carries a Late Arrival's id and whether the Host accepts. Each is answered with an error message or nothing. The server sends an identity on connection and a full Room view after every change.
- **Identity:** the browser keeps a secret token, which it makes itself or, where it cannot, gets from the server. The public id and random name are derived from it, so the server stores no accounts.
- **Room settings:** maximum Players, from the Game's minimum (1 for Blackjack, 2 for the others) to its limit (always 2 in Tic-tac-toe and Battleship, where the Host is not asked), and Response Time, which is 10, 20 or 30 seconds or no limit. Tic-tac-toe and Battleship also have who goes first: random, drawn again for every Round, the Host, or the other Player. Battleship also has whether a hit lets a Player shoot again. The defaults are the Game's limit, 20 seconds, random and shooting again. The Host chooses them when creating the Room and can change them while no Match is active and no Round is being played. In the Games without a Match that includes the wait between Rounds, and the wait carries on. A change keeps everyone's readiness, and a maximum below the number of seated Players removes the newest arrivals, never the Host, until the Room fits. The Host confirms their names first, and the server refuses the change if other Players would go. Removal has the same effect as leaving, and a removed Player is told why, at the next connection within an hour if they were offline. The server checks the values and that the sender is the Host, and the Room view shows them to everyone.
- **Clock:** the Response Time covers each turn and each Blackjack bet. With no limit no turn clock runs, and a connected Player is waited for however long it takes. A lost seat is still freed after 30 seconds, and the next Round is still dealt after 15 seconds. Automatic moves are: pass, or the lowest card when leading (Tien Len); the minimum bet, then stand (Blackjack); check, or else fold (Poker). In Tic-tac-toe, running out of time loses the Round, and in Battleship it fires a random Shot at a free square. The Response Time starts again after every Shot. A table can name its own number of seconds for a step: placing a Battleship Fleet takes at most 60, whatever the Response Time, and one Player being ready does not restart them. When they end, a Fleet with touching ships is placed at random and any other stays.
- **Leaving:** pressing Leave acts at once and disconnection acts after 30 seconds. The Player places last in Tien Len, loses the Round in Tic-tac-toe and Battleship, and is Eliminated in Blackjack and Poker. Chips already in a Poker pot stay there.
- **Rooms:** one Game per Room, with 2 seats for Tic-tac-toe and Battleship, at most 4 for Tien Len and 6 for the others, or fewer if the Host chose so. A Room closes when it has no Players.
- **Starting Rounds:** the Host starts the first Round in a Room and the first of each Match. Later Rounds are dealt 15 seconds after the last one ends, or sooner by the Host. Readiness is needed only when no Match is in progress; in the Games without a Match, a Round that is due waits for it.
- **Battleship Fleets:** the client sends the whole Fleet after each move or turn of a ship, so the server always has the latest one. Ships that touch are accepted until the Player is ready, and any other wrong Fleet is refused. Until the result, a Player's view holds only their own Fleet and the other one's sunk ships. After it, it holds both.
- **Battleship Shots:** a miss passes the turn. A hit gives another one, unless the Host has switched that off, and then every Shot passes it. A random Shot follows the same rule. A Shot out of turn, off the grid or at a square already shot is refused. The Round ends as soon as a Fleet is sunk. The view lists the Shots of both Players in the order they were fired, each with hit or miss, so a client knows a new one by its place at the end. In the client, every Shot needs a second press on the same square or the button.
- **Battleship effects:** the client animates only a Shot that arrives while it is connected. The Shots in the first view of a connection, also after a reload or a reconnection, are drawn in their final state. The effects of a Shot take about 2 seconds, and only the result of a Round waits for them, with everything that would give it away: the Points, the ships that were not sunk and the next Round. The 15 seconds on the server do not wait. The clock and the moves never do. With reduced motion there are no effects, and the final state shows at once.
- **Tien Len instant win:** each other Player pays the winner the last-place amount. The source rules do not cover this.
- **Tien Len late chop:** before a trick that four pairs in a row could beat closes, each passed Player with at least 8 cards who has not passed on that exact top play gets one turn to chop or pass, unless the play leaves one Player in the Round, which ends it at once. It depends only on public facts, so the pause does not reveal a bomb.
- **Blackjack ending:** a Match is a Solo Match while only one Player has ever played in it, and goes on until that Player runs out of Chips, which the dealer wins, or leaves, which has no winner. Any other Match ends when one Player has Chips left, and that Player wins. If nobody has Chips left, the dealer wins. A Player also wins when everyone else leaves, and their undecided bet is returned. If their Hand is already over 21 the bet is lost, and if those were their last Chips, the dealer wins.
- **Ending a Blackjack Match early:** only the Host can, at any time, also when Eliminated. Every undecided bet of an unfinished Round is returned, including doubled ones. A Hand already over 21 has lost, so its bet is not returned. Then the Player with the most Chips wins, and a tie is a draw. A Solo Match shows the final Chips and has no winner. The result says that the Host ended the Match. Tien Len Rounds and Poker Matches always play to their end, also when the Response Time has no limit, and the server refuses the request there.
- **Blackjack Late Arrivals:** joining during a Match opens a request, unless that person already played in the Match. The Host has 10 seconds to accept or refuse, kept by the server for each request, and no answer is a refusal. An accepted Player gets 1,000 Chips at the next deal without having to be ready. Others watch until the Match ends, or leave and join again to ask once more. A request passes to a new Host. If the Late Arrival is the only connected person when the Host leaves, they become Host and may answer their own request, which is accepted behaviour. A request ends when the Late Arrival leaves or the Match ends. In Poker a Late Arrival waits for the Match to end.
- **Blackjack doubling:** the 100-Chip limit applies to the opening bet, so doubling may reach 200.
- **State is in memory.** There is no database, a restart ends live games, and the app must run as one instance.
- **Stack:** TypeScript, Node, Socket.IO, React, Vite and Jest. TypeScript stays on 6.0 until the lint tools support 7.
- **Hosting:** one container that serves both client and server, intended for Render's free tier. Vercel was rejected because its Hobby plan closes connections after 5 minutes and may put one Room's Players on different instances.

## Testing Decisions

- A good test drives behaviour through a public interface and checks what a Player would see. It does not inspect private state.
- **Seam 1, the running server:** real Socket.IO clients against a server on a free port. Covers joining, secrecy of Hands, reconnecting and bad requests.
- **Seam 2, the table interface:** a known deck, then moves, then the view. Covers the rules, which are too many and too dependent on exact cards to test through the network.
- Both seams exist in the prototype. Room timing (30-second seats, each Response Time and no limit) is tested on the Room itself with fake timers, because waiting in real time would be slow.
- Small rule functions, such as Hand ranking, side pots and set recognition, have table-driven tests.
- Random play-throughs check that Tien Len, Tic-tac-toe and Battleship Rounds and Poker Matches always end, and that Poker never creates or loses Chips when nobody leaves.
- The client has no automated tests. It was checked by hand with Playwright.

## Out of Scope

- Public Rooms, matchmaking, ranking and leaderboards
- Accounts, chosen names, friends lists and match history
- Chat, voice and emoji
- A database, or games that survive a restart
- Real money in any form
- Blackjack split and insurance, and a Player acting as dealer (xì dách)
- Changing Game within a Room
- Languages other than English, and native apps

## Further Notes

Still to verify or do:

- The container builds and runs locally. Nothing is deployed yet.
- Render's free tier sleeps after 15 minutes without traffic and takes about a minute to wake. `render.yaml` deploys the container there; a plain Node service is the fallback.
- No real phone has been used, only a phone-sized window.

The app is called "Game Night". The name has not been checked for use by others.
