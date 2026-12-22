# Hosting and voice research (November 2026)

## 1. Hosting

### What the app needs

- A **Node.js 20+** process running all the time (Express API and login)
- **LibreOffice, FFmpeg and Poppler** for the MP4 export
- A **persistent disk** for `content.json`, which holds the admins' edits
- About **2 GB RAM or more**, because LibreOffice and FFmpeg use a lot of memory while a video renders
- **HTTPS**, because the login cookie must not travel over plain HTTP

### "Virtual hosting": what this means here

| Kind of hosting | Works? | Why |
|---|---|---|
| Shared webhosting (PHP/static, cPanel), e.g. basic Wedos/Vedos, Forpsi, Active24 webhosting | ❌ | It has no long-running Node process and no LibreOffice or FFmpeg. The preview might load, but logins, saving and exports would not work. |
| **VPS, a virtual private server** (your own small Linux machine) | ✅ **Recommended** | You get full control and can run the Docker image as-is. Low fixed monthly price. |
| PaaS (Render, Railway, Fly.io) | ✅ | Easier setup, but you need a paid plan with a persistent disk. Free plans sleep when idle and lose data. More expensive per GB of RAM. |
| Company server or Azure (App Service for Containers / Container Apps) | ✅ | A good fit if Vema/Seyfor IT already runs Azure, especially with Azure Speech (see section 2). |

If "virtual hosting" means a **VPS**, that is the recommended option.

### Recommended setup: VPS + Docker + Caddy

The project now includes `deploy/docker-compose.yml` and `deploy/Caddyfile`. Caddy gets and renews a
Let's Encrypt HTTPS certificate on its own.

```bash
# On a fresh Ubuntu 24.04 VPS
curl -fsSL https://get.docker.com | sh
git clone <repo> vema && cd vema/deploy
cp ../.env.example .env      # set USER_PASSWORD, ADMIN_PASSWORD, SESSION_SECRET, DOMAIN
docker compose up -d --build
```

Point the domain's DNS A record at the VPS IP before the first start.

### Provider options

| Provider | Plan to look at | Approx. price | Notes |
|---|---|---|---|
| **Hetzner Cloud** (DE/FI data centers) | CX23: 2 vCPU / 4 GB / 40 GB | about €4–6/month | The best value for this workload. CX22 is being replaced by CX23. |
| **Vedos (formerly Wedos)**, CZ | VPS ON | check vedos.cz | A Czech company with Czech data centers and Czech invoicing. |
| **Váš Hosting**, CZ | VPS with Docker | check vas-hosting.cz | Czech, with an offer built around Docker. |
| Render / Railway | Starter plan + disk | about $7–25/month | Least admin work. `render.yaml` is already in the project. |

All prices are indicative. Check them on the providers' own pages before ordering.

**Recommendation:** a 4 GB VPS (Hetzner CX23, or a Czech provider if data must stay in the
Czech Republic) running the included Docker Compose setup. Add backups of the `vema-data` volume,
for example the provider's daily snapshot (about +20 % of the price) or the admin page's JSON export.

## 2. More natural voices

Today the app uses **Microsoft Edge TTS**, an unofficial free endpoint, with `cs-CZ-VlastaNeural` /
`cs-CZ-AntoninNeural`. These are older "standard neural" voices, which is why they sound mechanical. The
endpoint also has no SLA and could stop working at any time.

| Option | Czech | Naturalness | Price (indicative) | Notes |
|---|---|---|---|---|
| **ElevenLabs** Multilingual v2 (and v3) | ✅ Czech is officially supported in v2 | ★★★★★ The most human-sounding | ≈ $0.10 per 1,000 characters through the API; subscription plans from a few $/month | Voice cloning is possible, e.g. a real Vema salesperson's voice with their consent. Data goes to a US company (EU data residency is available on enterprise plans). |
| **Google Cloud TTS Chirp 3: HD Premium** | ✅ `cs-CZ`; Google lists 30 Czech HD voices as Premium | ★★★★☆ | First 1M characters/month free, then $30 per 1M characters | EU endpoint is supported. The app offers selectable Czech HD Premium voices; it does not offer the cheaper Standard voice tier. |
| **Azure AI Speech** (official) | ✅ Vlasta / Antonín; HD/multilingual voices may also speak Czech | ★★★☆☆ for the current voices | ≈ $15–16 per 1M characters for neural voices | The same voices as today, but official, with an SLA and an EU region. Best if the company already uses Microsoft. Try the multilingual "Dragon HD" voices with Czech text. |
| Keep Edge TTS + prosody tuning | ✅ | ★★★☆☆ | free | The installed Edge library can adjust rate, pitch and volume. This can improve pacing, but it does not add an expressive acting style. |

**Google cost in practice:** Google counts input characters including spaces and newlines. The first
1,000,000 Chirp 3: HD characters are free each month; above that, the current rate is $30 per million.
At an estimated 4,000 characters per video, 250 videos use about 1,000,000 characters, so the
estimated TTS charge is **$0/month** while the free monthly allowance applies. At 5,000 characters
per video, 250 videos use 1.25M characters and cost about **$7.50/month** after the free allowance;
at 8,000 each, about **$30/month**. Voice samples and re-rendered videos also consume characters.
This estimate covers TTS only, not other Google Cloud services or taxes. Actual usage depends on
the narration text in the selected deck.

**Recommendation:**
1. Do a blind listening test: generate the same 2–3 slides with ElevenLabs (Multilingual v2),
   Google Chirp 3 HD (cs-CZ) and Azure, and let the Vema team pick.
2. ✅ **Ready to configure:** ElevenLabs and Google Chirp 3 HD are built into `server/tts.js`.
   Google is enabled by a server-side API key. The builder keeps Edge available and can generate a
   voice sample from custom text without rendering a video. A Google API error is shown as an error;
   it never silently changes the selected voice to Edge.
3. Check with Vema/Seyfor whether sending narration text to the chosen provider is allowed. The text
   is public marketing content, but the customer's name appears in the cover narration.

### Enable Google Chirp 3 HD for a local test

1. In [Google Cloud Console](https://console.cloud.google.com/), select or create a project and
   attach an active billing account. Billing is required even when expected usage fits the free tier.
2. Open **APIs & Services → Library**, find **Cloud Text-to-Speech API**, and enable it.
3. Open **APIs & Services → Credentials → Create credentials → API key**. In the key settings, use
   **API restrictions** to allow only **Cloud Text-to-Speech API** (`texttospeech.googleapis.com`).
   If the server has a stable public outgoing IP, add it under **Application restrictions → IP
   addresses**. Do not use an HTTP-referrer restriction for this server-to-server request.
4. Put the key in the backend environment as `GOOGLE_TTS_API_KEY=...`. For local development,
   stop the combined `npm run dev`, then use two terminals: run
   `GOOGLE_TTS_API_KEY='your-key' npm run dev:api` in the backend terminal and `npm run dev:web`
   in the other. The key is passed only to the API process. For Docker/hosting, set it in the
   backend's environment variables. Never use a `VITE_` variable, put the key in frontend code,
   or commit it to the repository.
5. Restart the backend. The Czech **HD Premium** voices then appear in the voice selector. Choose a
   voice, edit the sample text (up to 500 characters), and click **Vytvořit hlasovou ukázku**.
   The app defaults to Google's EU endpoint. If Google rejects a request, its error appears beside
   the sample player or in the video job; Edge remains a separate manual choice.

For a local evaluation, an API key restricted to the Text-to-Speech API is enough. Google recommends
stronger server-side credentials such as Application Default Credentials/service-account identity
for production rather than long-lived API keys; if the app moves to a managed Google Cloud runtime,
we should switch authentication to its attached service account.

### Adjust the delivery

- **Chirp 3: HD:** `GOOGLE_TTS_SPEAKING_RATE` adjusts pace from `0.25` (very slow) to `2.0` (very
  fast); `1.0` is the default. Start by comparing `1.0`, `0.95`, and `0.9` on the same sample.
  The Czech voice controls currently do not support Chirp's special pause markup or custom
  pronunciation feature, so use normal punctuation and complete sentences instead. A selectable
  voice changes the speaker; the API does not expose a separate “more emotional / less robotic”
  style switch for Czech Chirp.
- **Edge TTS:** the app exposes `EDGE_TTS_RATE` (`0.5`–`1.5`), `EDGE_TTS_PITCH_HZ` (`-200`–`200`),
  and `EDGE_TTS_VOLUME` (`0`–`100`). The defaults preserve Edge's current neutral settings. A
  small rate or pitch adjustment may make it sound less rushed or better suited to the narration,
  but it cannot change the underlying voice model's synthetic character. Compare the same sample
  at a time and restart the backend after changing these environment variables.
- Both providers benefit from concise, spoken Czech: write abbreviations as they should be read,
  split long sentences, and use commas and full stops to signal natural phrasing. For a noticeably
  more expressive voice, choosing a better model usually matters more than changing pitch.

## Sources

- Hetzner CX22 → CX23 change and pricing: https://vpsfor.dev/posts/hetzner-cx22-pricing-2026/
- Vedos VPS ON: https://vedos.cz/en/vps-on/
- Váš Hosting Docker: https://www.vas-hosting.com/docker
- Google Chirp 3 HD voices (cs-CZ listed): https://docs.cloud.google.com/text-to-speech/docs/chirp3-hd
- Google supported voices and voice types: https://docs.cloud.google.com/text-to-speech/docs/list-voices-and-types
- Google Cloud TTS pricing: https://cloud.google.com/text-to-speech/pricing
- Google regional endpoints: https://docs.cloud.google.com/text-to-speech/docs/endpoints
- Google API key security: https://docs.cloud.google.com/docs/authentication/api-keys-best-practices
- Chirp 3: HD pace and Czech voice-control support: https://docs.cloud.google.com/text-to-speech/docs/chirp3-hd
- Microsoft prosody controls: https://learn.microsoft.com/en-us/azure/ai-services/speech-service/speech-synthesis-markup-voice
- ElevenLabs supported languages: https://elevenlabs.io/docs/help-center/other/what-languages-do-you-support
- ElevenLabs API pricing: https://elevenlabs.io/pricing/api
- Azure Speech language support: https://learn.microsoft.com/azure/ai-services/speech-service/language-support
- Azure HD voices: https://learn.microsoft.com/azure/ai-services/speech-service/high-definition-voices
- Azure Speech pricing (CZ): https://azure.microsoft.com/cs-cz/pricing/details/speech/
