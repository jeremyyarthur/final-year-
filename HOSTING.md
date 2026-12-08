# Hosting AsaaseCheck so anyone can use it

AsaaseCheck is a **static web app**: plain HTML, CSS, JavaScript and data files, with no database or application server. Any web host that serves files can run it. Once hosted, anyone can open it from a phone or computer, share report links, and install it to their home screen.

## Which option?

| Option | Cost | Difficulty | Best for |
|---|---|---|---|
| **A. GitHub Pages** (recommended) | Free | Easy | Final-year project: free HTTPS link, code visible to your supervisor, updates when you push |
| **B. Netlify / Vercel** | Free tier | Easiest | Fastest way to get a link (auto-deploys from GitHub) |
| **C. Your own server (VPS)** | From about US$4–6 a month | Medium | Full control, your own domain, "hosted on a server" for the report |
| **D. Docker** | Depends on platform | Medium | Cloud platforms such as Render, Railway, Google Cloud Run or Azure |

All four give a public **HTTPS** address. HTTPS is required for the "install app" and offline features to work.

**Which files go online:** `index.html`, `manifest.webmanifest`, `sw.js` and the folders `css/`, `js/`, `lib/`, `data/` and `icons/`. The folders `tools/`, `gee/`, `exports/` and `deploy/` are for the team only.

---

## A. GitHub Pages (recommended)

1. Create a free account at <https://github.com>. One team member creates a new repository called `asaasecheck` and adds the others under **Settings → Collaborators**.
   *Free GitHub Pages needs a **public** repository. Students can get GitHub Pro free through the GitHub Student Developer Pack, which also allows private repositories.*
2. Put the project in the repository. The easiest way is to install **GitHub Desktop**, then **File → Add local repository** (choose the `asaasecheck` folder) → **Publish repository**. Or, in the VS Code terminal:
   ```bash
   git init
   git add .
   git commit -m "AsaaseCheck"
   git branch -M main
   git remote add origin https://github.com/YOUR-USERNAME/asaasecheck.git
   git push -u origin main
   ```
3. On GitHub, open the repository → **Settings → Pages → Build and deployment → Source: GitHub Actions**.
4. Go to the **Actions** tab. The workflow *Deploy AsaaseCheck to GitHub Pages* (already included in `.github/workflows/`) runs automatically. When it shows a green tick, the app is live at:
   **`https://YOUR-USERNAME.github.io/asaasecheck/`**
5. **Updating:** commit and push. The site updates in about a minute.

---

## B. Netlify

1. Sign up free at <https://app.netlify.com>.
2. **Quickest:** go to <https://app.netlify.com/drop> and drag the `asaasecheck` folder onto the page.
   **Better:** **Add new site → Import an existing project → GitHub**, then pick the repository. Every push then redeploys automatically.
3. Netlify reads `netlify.toml` (included). Rename the site under **Site configuration → Change site name**, for example `asaasecheck.netlify.app`.

---

## B2. Vercel

1. Sign up or log in at <https://vercel.com>.
2. Click **Add New… → Project → Import Git Repository** and select your GitHub repository.
3. Keep the defaults (**Framework Preset:** `Other`, **Build Command:** empty, **Output Directory:** empty) and click **Deploy**.
4. Vercel reads `vercel.json` (headers for GeoJSON, service worker, and manifest) and `.vercelignore` (excludes `tools/`, `gee/`, `exports/`, and `deploy/`). Every push to `main` redeploys automatically.

---

## C. Your own server (Ubuntu VPS with Nginx and free HTTPS)

You need a small Linux server (any provider: DigitalOcean, Hetzner, AWS Lightsail, Vultr, or a Ghanaian host offering Ubuntu VPS) and, ideally, a domain name.

**1. Install Nginx on the server** (connect with `ssh root@SERVER_IP`):
```bash
sudo apt update && sudo apt install -y nginx
sudo ufw allow OpenSSH && sudo ufw allow 'Nginx Full' && sudo ufw enable
```

**2. Copy the app to the server.** Run this on your own computer, in the project folder:
```bash
scp -r index.html manifest.webmanifest sw.js css js lib data icons root@SERVER_IP:/tmp/asaasecheck/
```
Then on the server:
```bash
sudo mkdir -p /var/www/asaasecheck
sudo cp -r /tmp/asaasecheck/* /var/www/asaasecheck/
```

**3. Add the site configuration** (included as `deploy/nginx/asaasecheck.conf`):
```bash
scp deploy/nginx/asaasecheck.conf root@SERVER_IP:/tmp/                          # on your computer
sudo cp /tmp/asaasecheck.conf /etc/nginx/sites-available/asaasecheck              # on the server
sudo nano /etc/nginx/sites-available/asaasecheck      # change server_name to your domain (or the server IP)
sudo ln -s /etc/nginx/sites-available/asaasecheck /etc/nginx/sites-enabled/
sudo rm -f /etc/nginx/sites-enabled/default
sudo nginx -t && sudo systemctl reload nginx
```
The app now works at `http://SERVER_IP`.

**4. Point your domain at the server.** At your domain registrar, add an **A record**: name `@` (or a subdomain such as `asaasecheck`) → the server's IP address. Allow up to a few hours for it to take effect.

**5. Turn on free HTTPS** with Let's Encrypt:
```bash
sudo apt install -y certbot python3-certbot-nginx
sudo certbot --nginx -d yourdomain.com
```
Certbot renews the certificate automatically.

**Updating:** copy the changed files again (step 2), or use `rsync -av --delete` for the same folders.

The configuration compresses the data layers (about six times smaller), sets correct file types, caches code for a week, and blocks the team folders if they are copied by mistake. It was tested with Nginx 1.24.

---

## D. Docker (Render, Railway, Cloud Run, Azure…)

The included `Dockerfile` packages the app with Nginx:
```bash
docker build -t asaasecheck .
docker run -p 8080:80 asaasecheck        # open http://localhost:8080
```
On **Render**: **New → Web Service →** connect the GitHub repository → Render detects the Dockerfile → **Create**. Other platforms work the same way: point them at the repository or push the image.

---

## Before you share it publicly

- [ ] **Replace the sample data** with the Google Earth Engine exports (README §4). Until then the app clearly shows "Sample data". Do not present sample results as real.
- [ ] **Check map service terms.** OpenFreeMap / OpenStreetMap base maps and Esri imagery are used free for non-commercial and educational purposes, with the credits shown on the map. Heavy public use may need a (free) account or API key from the provider. If AsaaseCheck ever becomes a commercial service, it needs commercial licences, including for Google Earth Engine.
- [ ] **Test on real phones** (Android and iPhone) over mobile data.
- [ ] **Try "Add to Home screen"** on a phone: it installs like an app.
- [ ] Share a report link and open it on another device. It should show the same report.

## How the app works once hosted

- **Shareable links:** every report has its own address (`…/#r-555300-m30900-20261208`) that opens the same report on any device, and can be sent by email or WhatsApp from the Share button.
- **Installable and offline:** `manifest.webmanifest` and `sw.js` let users install AsaaseCheck to their home screen. The last-used version reopens even without internet. Map and satellite images still need a connection, because their licences do not allow storing them.
- **Updates:** the app always checks for the newest files first, so changes reach users as soon as you publish them.
