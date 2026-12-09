# Diamonds & Thieves: website version

This folder is the whole game as a website. Anyone with the link can play solo, pass-and-play, or online with friends. It doesn't need a Claude account or any sign-in.

- `public/index.html`: the game itself
- `public/room-ws.js`: connects online players through the server
- `server.js`: a tiny server that serves the game and relays online moves (no extra packages needed)
- `package.json`: tells the host how to start it

## Put it online for free (about 10 minutes)

You need a free GitHub account, which holds the files, and a free Render account, which runs the server. Neither asks for a credit card.

### 1. Put the files on GitHub
1. Sign up at https://github.com, then click **New repository**.
2. Name it `diamonds-and-thieves` and click **Create repository**.
3. On the next page, click **uploading an existing file**.
4. Unzip this folder on your computer. Drag everything inside it into the upload box: `server.js`, `package.json`, `README.md` and the whole `public` folder.
5. Click **Commit changes**.

### 2. Run it on Render
1. Sign up at https://render.com using **Sign in with GitHub**.
2. Click **New +**, then **Web Service**, and choose your `diamonds-and-thieves` repository.
3. Use these settings:
   - **Language/Runtime:** Node
   - **Build command:** `npm install`
   - **Start command:** `node server.js`
   - **Instance type:** Free
4. Click **Deploy**. After a minute or two you get a link like `https://diamonds-and-thieves.onrender.com`.

### 3. Play
Send that link to your friends.
1. **You:** tap **Play online with friends**, then **Host a game**.
2. **Friends:** open the link, tap **Play online with friends**, enter your 4-letter code, and tap **Join**.

## Good to know
- **Waking up:** the free server goes to sleep after 15 minutes with nobody on it. The first person to open the link afterwards waits up to a minute while it wakes. Open the link a minute before game night. It stays awake while people are playing.
- **The host's device runs the game.** Keep your page open until the game ends. If a friend drops out, they can tap **Rejoin game**. If they don't come back, you can let a bot take their seat.
- **Restarts are survivable:** if the server restarts mid-game, everyone reconnects by themselves within a few seconds.
- **Updating the game:** upload the new `public/index.html` to GitHub, replacing the old one. Render redeploys by itself.
- **Add to your home screen:** on a phone, open the link, then use **Share → Add to Home Screen** (iPhone) or **⋮ → Add to Home screen** (Android). It then opens full-screen like an app.

## Run it on your own computer
With Node.js 18 or newer installed, open a terminal in this folder and run `node server.js`. Then go to http://localhost:3000. Friends on the same Wi-Fi can use `http://<your computer's IP>:3000`.
