# Usernames and public rooms

## Why
Players want to play party games with strangers, not only friends who share a room code. Strangers need a name that
means something (a unique username) and hosts need control over who is in their room.

## Owner's decisions (2026-12-06)
- Public rooms are open to guests too (typed name, no account). Private rooms by code are unchanged.
- Every account gets a username now: new sign-ups pick one, existing players are asked once on their next visit.
- Safety: host can kick, players can report, host can lock the room, 18+ rooms hidden unless the player turned on 18+.
- Host options: room size, game picked up front, public or unlisted, auto-start when full.

## Part A: usernames (own PR, ships first)
- `User.username` (shown as typed) and `User.usernameKey` (lowercase, unique). 3 to 20 characters: letters, numbers,
  underscore; starts with a letter. Reserved words refused (admin, owner, toppic, mod, support, system, guest, host).
  Runs through the existing name moderation. Can change once every 30 days (`usernameChangedAt`).
- Sign-up form asks for it. Google sign-ups and every existing account without one get a "Pick your username" step
  the next time they open the site signed in; it can't be skipped (they can sign out instead).
- API: `GET /auth/username?u=` (free or taken, with the reason), `PUT /auth/username`. `/auth/me` and sign-in return it.
- Shown as the author on community games, decks and ranked lists (falls back to display name until picked), on the
  account page, and in the admin Users page (searchable).

## Part B: public rooms (own PR, after A)
- Creating a room (party host flow) gains: Public / Unlisted (today's code-only rooms are Unlisted), room size
  (2 to the game's cap: 12 party, fewer for drafts), room name, auto-start when full. The game is picked up front
  for public rooms so the listing says what you're joining; the host can still change it in the lobby.
- "Find a room" page (from Party): public rooms in the lobby, newest first, with name, game, players n/size, host.
  Full, locked and playing rooms show but can't be joined. 18+ rooms (an 18+ deck) only show with 18+ turned on.
- Joining: signed-in players join as their username (seat linked to the account, shown with no badge); guests type a
  name and show a "Guest" badge. Banned accounts join only as guests.
- Host tools in the lobby: Kick (that account or that guest's network address can't rejoin this room), Lock/Unlock,
  room size, Public/Unlisted.
- Report: any player can report a player or the room name, with a reason. Reports are stored (`RoomReport`) and shown
  to admins on a new Reports page in the admin hub, with the account linked when the player was signed in.
- Auto-start: when the last seat fills, the game starts as if the host pressed Start.
- Rooms stay in memory on the one API machine as today, so the listing is that machine's rooms.

## Part C: Online matchmaking (own PR, after B). Owner approved 2026-12-06.
- Every game that can be played in a room gets an "Online" button on its setup screen. It finds a stranger to play
  that game with, instead of the player making a room.
- Pressing it shows a warning first: Online is new and few people may be searching, so it may take a while or find no
  one. Then "Looking for a player…" with how many are waiting for that game, and a Cancel button.
- The queue is per game (format and topic, with the setup the player picked). When enough players for that game are
  waiting (2, or the game's minimum), the server makes an unlisted room with them, starts it, and sends everyone in.
- Signed-in players queue as their username, guests with a typed name. Waiting players poll; a player who stops
  polling for 30 seconds leaves the queue. Banned accounts queue only as guests.
- Games that only run on one device (the daily puzzles) don't get the button.

## Not doing
Chat, matchmaking by skill, friends lists, or more API machines.
