# Using Udaan for free

Udaan doesn't sell you AI credits. You bring your own AI, and it runs on your machine. That means there are
several ways to use the whole app without paying anyone anything — including without a credit card.

There are three ways to get AI into Udaan, easiest first:

| Option                         | Cost     | Needs a card? | Good for                                                |
| ------------------------------ | -------- | ------------- | ------------------------------------------------------- |
| **Your assistant, via MCP**    | Free-ish | No            | You already pay for Claude or Codex                     |
| **Ollama (fully local)**       | Free     | No account    | Privacy, offline, unlimited use, decent hardware        |
| **OpenAI-compatible endpoint** | Varies   | Often no      | OpenRouter free models, NVIDIA NIM, Gemini, self-hosted |

> **Privacy note up front:** on some free tiers (Google's, OpenRouter's), your data may be used to improve the
> provider's models. Your resume contains your name, address, phone number and full work history. If that
> bothers you, use **Ollama** (Option B) — it never leaves your machine — or pay for a tier that excludes
> training. Udaan itself never sends your data anywhere except to the AI you chose.

---

## Option 0: No AI at all

Udaan works without any AI. You can add a job by pasting the posting (you type the title and company; the app
pre-fills them when it can), save bookmarks from a URL, edit the resume by hand, write the cover letter yourself
and export to PDF. A new job starts with a copy of your base resume.

What needs AI is marked "Needs AI" in the app: tailoring the resume to a job, the review, the fit check,
generating a cover letter, checking profile wording and importing a resume from text. The options below add
that, all for free.

## Option A: Your own assistant (MCP)

If you already pay for Claude or a ChatGPT plan that includes Codex, you don't need an AI key in Udaan at
all. The tested and supported routes are Claude Desktop, Claude Code and Codex; other assistants that speak MCP
may work but are untested. Udaan's MCP server lets your assistant drive the same flows — reading jobs,
tailoring, review, editing your profile with a diff preview before anything saves — while the thinking happens
on your existing subscription. Udaan keeps your data, enforces your resume rules and makes the PDF. Your contact
details are hidden from the assistant by default (it sees placeholders; the PDF has the real values).

Want to see the app first? The in-app sample run needs no AI and no setup.

Open **Settings → Connect your assistant** (`/settings#assistant`):

- **Claude Desktop or Codex** (Codex runs on a ChatGPT Plus/Pro plan): click **Connect**, restart the app, then
  ask it to tailor your resume.
- **A chat in your browser** that can add an MCP server by its address, such as claude.ai (any plan, even free):
  click **Get a private link** and add it there as a custom connector. Nothing to install.
- **Claude Code**: run `/plugin marketplace add Pranavraut033/udaan-plugin` and
  `/plugin install udaan@udaan` — nothing to download.

Full setup: [docs/MCP.md](./MCP.md). This is the best option if you're already paying for a chat assistant,
since you're not adding a second bill.

---

## Option B: Ollama (completely local, no account, no limits)

Ollama runs an AI model directly on your own computer. No API key, no account, no rate limits, and nothing
you write ever leaves your machine.

### Steps

1. Install [Ollama](https://ollama.com) for your OS.
2. Pull a model from a terminal — for example:
   ```bash
   ollama pull llama3.1:8b
   ```
3. In Udaan, open **Settings → Built-in AI (optional)** → **Ollama**. No key needed; the default host
   `http://localhost:11434` is already filled in.

### Trade-offs

- **Pro:** unlimited, private, works offline, genuinely free forever.
- **Con:** you need the hardware. An 8B model wants roughly 8 GB of free RAM; larger models want much more. On
  a modest laptop it will be noticeably slower than a hosted model, and smaller local models write weaker
  resume prose than the big hosted ones.

---

## Option C: Any OpenAI-compatible endpoint

Most AI providers speak the same API shape as OpenAI. Udaan has one **OpenAI-compatible endpoint** slot: give
it a base URL and a key, and it populates the model dropdown from whatever that endpoint actually offers. Set
it up in **Settings → Built-in AI (optional) → OpenAI-compatible endpoint**.

### OpenRouter (free models, no card)

OpenRouter is a single API that routes to many AI providers. Some models on it cost nothing, and you don't
need to enter a payment method to use them.

1. Go to [openrouter.ai](https://openrouter.ai) and sign up (Google/GitHub sign-in works — no card).
2. Go to [openrouter.ai/keys](https://openrouter.ai/keys) and create a new API key. Copy it.
3. In Udaan, set the base URL to `https://openrouter.ai/api/v1`, paste the key and save.
4. Open the model dropdown and **pick any model whose name ends in `:free`**.

The free lineup changes constantly, so filter for yourself: browse
[openrouter.ai/models](https://openrouter.ai/models) with the **Free** price filter, or look for the `:free`
suffix in Udaan's model list. What matters for resume work is a large context window (100K+ is comfortable)
and solid instruction-following. If a model errors or vanishes, it was probably pulled — pick another
`:free` one. Nothing in your saved data is tied to the model you chose.

Limits, from [OpenRouter's rate-limit docs](https://openrouter.ai/docs/api-reference/limits):

- **20 requests per minute**
- **50 requests per day** on free models, if you've never bought credits
- **1,000 requests per day** if you've ever purchased at least $10 in credits

Tailoring one application uses a handful of requests (parse the job posting, tailor the resume, generate the
cover letter, run a fit check), so 50/day is roughly five to ten full applications in a day.

**One gotcha:** if your OpenRouter account balance ever goes _negative_, you'll get `402` errors **even on free
models**. Bring it back to zero or above.

### Other base URLs that work

| Provider                  | Base URL                                                           | Free tier                                   |
| ------------------------- | ------------------------------------------------------------------ | ------------------------------------------- |
| **OpenRouter**            | `https://openrouter.ai/api/v1`                                     | `:free` models, ~50/day without credits     |
| **Google Gemini**         | `https://generativelanguage.googleapis.com/v1beta/openai/`         | Free tier from AI Studio, no card           |
| **NVIDIA NIM**            | `https://integrate.api.nvidia.com/v1`                              | Free, no card (phone verification), ~40/min |
| **Qwen** (international)  | `https://dashscope-intl.aliyuncs.com/compatible-mode/v1`           | Free trial quota per model                  |
| **Cloudflare Workers AI** | `https://api.cloudflare.com/client/v4/accounts/<ACCOUNT_ID>/ai/v1` | 10,000 neurons/day free                     |
| **Self-hosted**           | e.g. `http://localhost:8000/v1`                                    | Free — it's your own machine                |

For **Cloudflare**, replace `<ACCOUNT_ID>` with your own account ID from the Cloudflare dashboard (it isn't a
secret). For **Qwen**, use the `dashscope-intl` host above unless you're in mainland China, where it's
`dashscope.aliyuncs.com` instead. For **Gemini**, get a key at [aistudio.google.com](https://aistudio.google.com);
the free tier covers Flash and Flash-Lite models only (Pro models left it in April 2026).

### Two things to know

- **The URL must be `https://`** — your API key and your resume are both sent to whatever address you enter,
  so Udaan refuses plain `http://` for anything except `localhost`, where there's no network to intercept.
- **It usually ends in `/v1`.** If the model dropdown stays empty after saving, a missing or doubled `/v1` is
  the most common cause. Check the provider's own "OpenAI compatibility" docs page for the exact string.

One endpoint at a time: configuring a second one replaces the first. If you want several side by side,
[open an issue](https://github.com/Pranavraut033/resume-builder/issues) and say so.

---

## Which should you pick?

- **Already pay for Claude or Codex:** Option A (your assistant via MCP).
- **Care most about privacy, or want unlimited use:** Option B (Ollama).
- **Want a hosted model with no card:** Option C — OpenRouter `:free` models or NVIDIA NIM.

You can set up more than one and switch from the model picker in the header — there's no lock-in, and your
resumes and job data live in a local database on your machine regardless of which one you use.

---

## Troubleshooting

| Symptom                               | Fix                                                                          |
| ------------------------------------- | ---------------------------------------------------------------------------- |
| `402` error on a free model           | Your OpenRouter balance is negative. Bring it to zero or above.              |
| `429` / rate-limited                  | You've hit a per-minute or per-day cap. Wait, or switch endpoints.           |
| A model disappeared from the dropdown | It was pulled from the free tier. Pick another `:free` model.                |
| Ollama option does nothing            | Ollama isn't running. Start it and confirm you've pulled at least one model. |
| Key saved but nothing generates       | Re-check the key was pasted whole — keys are long and easy to truncate.      |
| Custom endpoint saves, no models      | The base URL is wrong — usually a missing or doubled `/v1`.                  |
| Custom endpoint rejects your URL      | It must be `https://` (or `localhost`). See Option C.                        |

Your API keys are encrypted on disk on desktop (keyed off your OS keychain) and never sent to any server of
ours — there is no server of ours. See the [README](../README.md) for the details.

---

_Last verified 2026-12-20. Free tiers change often — if something here doesn't match what you see, trust the
providers' own pages over this one: [Gemini rate limits](https://ai.google.dev/gemini-api/docs/rate-limits),
[OpenRouter models](https://openrouter.ai/models),
[OpenRouter rate limits](https://openrouter.ai/docs/api-reference/limits),
[NVIDIA build.nvidia.com](https://build.nvidia.com),
[Alibaba Model Studio OpenAI compatibility](https://www.alibabacloud.com/help/en/model-studio/compatibility-of-openai-with-dashscope).
Please [open an issue](https://github.com/Pranavraut033/resume-builder/issues) if you spot a stale number._
