# boardgames

Private rooms for playing Tien Len, Blackjack, Poker, Tic-tac-toe and Battleship with friends. Terms are defined in `GLOSSARY.md`.

## Run

```powershell
npm install
npm start
```

Open http://localhost:3000. To test several players in one browser, add `?as=2`, `?as=3` and so on to the invite link.

For development, run `npm run dev:server` and `npm run dev:client` in two terminals and open the Vite address.

## Run in a container

One image serves the site and the live connection. Start Docker Desktop, then run:

```powershell
docker build -t card-games .
docker run --rm --name card-games -p 3000:3000 card-games
```

Open http://localhost:3000. To use another port inside the container, set `PORT` and publish the same one:

```powershell
docker run --rm --name card-games -e PORT=8080 -p 8080:8080 card-games
```

Stop it from another terminal. Players are disconnected and the app exits within a few seconds:

```powershell
docker stop card-games
```

## Deploy

`render.yaml` describes a free web service on [Render](https://render.com), built from the `Dockerfile`:

1. In the Render dashboard, choose **New > Blueprint** and connect this repository.
2. Check that the plan is Free, then apply. The region cannot be changed later.
3. Open the `onrender.com` address that Render shows. Invite links use that address.

What to expect on the free plan:

- The service sleeps after 15 minutes without traffic. The next visit wakes it, which takes about a minute.
- A restart or a deploy ends all Rounds and Matches in progress. Render deploys on each push to `main` and may restart a free service at any time.
- Keep it at one instance, because rooms are kept in memory.

## Check

```powershell
npm test
npm run typecheck
npm run lint
```

## Layout

- `engine`: game rules, with no network code
- `server`: rooms, turn clock, reconnecting (Socket.IO)
- `client`: React app

Rooms are kept in memory. A restart ends every game, and the app must run as a single instance.
