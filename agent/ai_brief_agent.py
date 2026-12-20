#!/usr/bin/env python3
"""
AI Brief — Autonomous AI News Research & Verification Agent
-----------------------------------------------------------
Runs automatically (via GitHub Actions cron or local scheduler) with ZERO manual intervention.
1. Fetches official RSS/Atom feeds, sitemaps, and release pages of the 8 Priority AI Leaders
   + other major AI companies.
2. Enforces 100% official domain verification (rejects unofficial sources).
3. Deduplicates against data/news.json.
4. Reads GEMINI_API_KEY strictly from os.environ and uses Gemini API (gemini-3.5-flash-lite)
   to produce accurate Arabic & English summaries, full structured briefings, and key highlights.
5. Writes updated data/news.json sorted with Priority Leaders first, then Others by importance.
"""

import html
import json
import os
import re
from datetime import datetime, timedelta, timezone
from pathlib import Path
from urllib.parse import urlparse

import feedparser
import requests

ROOT_DIR = Path(__file__).resolve().parent.parent
DATA_PATH = ROOT_DIR / "data" / "news.json"
USER_AGENT = "AIBrief-Autonomous-Agent/1.3 (+https://mihwarcode.web.app)"
ARABIC_RE = re.compile(r"[\u0600-\u06FF]")
DATE_RE = re.compile(r"^\d{4}-\d{2}-\d{2}$")
MAX_AGE_DAYS = 45
MAX_BACKFILL_PER_RUN = 15
GEMINI_MODELS = ("gemini-3.5-flash-lite", "gemini-3.5-flash", "gemini-flash-lite-latest")

# Track Gemini API health per run so we fail fast on 401/403/429/all-404 instead of spamming requests
_GEMINI_DISABLED = False
_GEMINI_KEY_WARNED = False

# Official Verified Sources Registry (Strict Domain Allowlist)
SOURCES = [
    # --- Tier 1: Priority 8 AI Leaders ---
    {
        "companyId": "openai",
        "companyName": "OpenAI",
        "tier": 1,
        "baseImportance": 98,
        "sourceType": "rss",
        "feedUrl": "https://openai.com/news/rss.xml",
        "allowedDomains": ["openai.com"],
    },
    {
        "companyId": "google",
        "companyName": "Google",
        "tier": 1,
        "baseImportance": 97,
        "sourceType": "rss",
        "feedUrl": "https://blog.google/technology/ai/rss/",
        "allowedDomains": ["blog.google", "deepmind.google", "ai.google"],
    },
    {
        "companyId": "google",
        "companyName": "Google",
        "tier": 1,
        "baseImportance": 97,
        "sourceType": "rss",
        "feedUrl": "https://deepmind.google/blog/rss.xml",
        "allowedDomains": ["deepmind.google", "blog.google", "ai.google"],
    },
    {
        "companyId": "anthropic",
        "companyName": "Anthropic",
        "tier": 1,
        "baseImportance": 96,
        "sourceType": "anthropic_sitemap",
        "feedUrl": "https://www.anthropic.com/sitemap.xml",
        "allowedDomains": ["anthropic.com"],
    },
    {
        "companyId": "microsoft",
        "companyName": "Microsoft",
        "tier": 1,
        "baseImportance": 94,
        "sourceType": "rss",
        "feedUrl": "https://www.microsoft.com/en-us/microsoft-cloud/blog/feed/",
        "allowedDomains": ["microsoft.com", "blogs.microsoft.com"],
    },
    {
        "companyId": "microsoft",
        "companyName": "Microsoft",
        "tier": 1,
        "baseImportance": 94,
        "sourceType": "rss",
        "feedUrl": "https://www.microsoft.com/en-us/copilot/blog/feed/",
        "allowedDomains": ["microsoft.com", "blogs.microsoft.com"],
    },
    {
        "companyId": "nvidia",
        "companyName": "NVIDIA",
        "tier": 1,
        "baseImportance": 93,
        "sourceType": "rss",
        "feedUrl": "https://blogs.nvidia.com/feed/",
        "allowedDomains": ["blogs.nvidia.com", "nvidianews.nvidia.com", "nvidia.com"],
    },
    {
        "companyId": "alibaba",
        "companyName": "Alibaba Cloud",
        "tier": 1,
        "baseImportance": 92,
        "sourceType": "rss",
        "feedUrl": "https://qwenlm.github.io/blog/index.xml",
        "allowedDomains": ["qwenlm.github.io", "alibabacloud.com", "qwen.ai"],
    },
    {
        "companyId": "deepseek",
        "companyName": "DeepSeek",
        "tier": 1,
        "baseImportance": 95,
        "sourceType": "deepseek_updates",
        "feedUrl": "https://api-docs.deepseek.com/updates",
        "allowedDomains": ["deepseek.com"],
    },
    {
        "companyId": "meta",
        "companyName": "Meta",
        "tier": 1,
        "baseImportance": 91,
        "sourceType": "rss",
        "feedUrl": "https://about.fb.com/news/feed/",
        "allowedDomains": ["about.fb.com", "ai.meta.com", "meta.com"],
    },
    # --- Tier 2: Other Major AI Companies ---
    {
        "companyId": "xai",
        "companyName": "xAI (Grok)",
        "tier": 2,
        "baseImportance": 89,
        "sourceType": "rss",
        "feedUrl": "https://x.ai/blog/rss.xml",
        "allowedDomains": ["x.ai", "grok.com"],
    },
    {
        "companyId": "mistral",
        "companyName": "Mistral AI",
        "tier": 2,
        "baseImportance": 87,
        "sourceType": "rss",
        "feedUrl": "https://mistral.ai/news/rss",
        "allowedDomains": ["mistral.ai"],
    },
    {
        "companyId": "huggingface",
        "companyName": "Hugging Face",
        "tier": 2,
        "baseImportance": 86,
        "sourceType": "rss",
        "feedUrl": "https://huggingface.co/blog/feed.xml",
        "allowedDomains": ["huggingface.co"],
    },
    {
        "companyId": "cloudflare",
        "companyName": "Cloudflare",
        "tier": 2,
        "baseImportance": 84,
        "sourceType": "rss",
        "feedUrl": "https://blog.cloudflare.com/rss/",
        "allowedDomains": ["cloudflare.com", "blog.cloudflare.com"],
    },
]


def get_gemini_api_key() -> str:
    """Reads GEMINI_API_KEY strictly from process environment variables (os.environ)."""
    global _GEMINI_KEY_WARNED
    key = os.environ.get("GEMINI_API_KEY", "").strip()
    if not key and not _GEMINI_KEY_WARNED:
        print("[WARN] GEMINI_API_KEY is not set in os.environ; skipping Arabic AI enrichment.")
        _GEMINI_KEY_WARNED = True
    return key


def is_official_domain(url: str, allowed_domains: list[str]) -> bool:
    try:
        host = urlparse(url).netloc.lower()
        return any(host == d or host.endswith("." + d) for d in allowed_domains)
    except Exception:
        return False


def strip_html(raw: str) -> str:
    cleaned = re.sub(r"<[^>]+>", " ", raw or "")
    cleaned = html.unescape(cleaned)
    return re.sub(r"\s+", " ", cleaned).strip()


def slugify(text: str) -> str:
    return re.sub(r"[^a-z0-9]+", "-", text.lower()).strip("-")[:60]


def has_arabic(text: str) -> bool:
    return bool(ARABIC_RE.search(text or ""))


def safe_date(raw_date: str) -> str:
    d = (raw_date or "").strip()[:10]
    if DATE_RE.match(d):
        return d
    return datetime.now(timezone.utc).strftime("%Y-%m-%d")


def is_valid_enrichment(data: object) -> bool:
    if not isinstance(data, dict):
        return False
    for key in ("category", "title", "summary", "fullText", "highlights"):
        block = data.get(key)
        if not isinstance(block, dict) or "ar" not in block or "en" not in block:
            return False
    if not has_arabic(str(data["title"]["ar"])) or not has_arabic(str(data["summary"]["ar"])):
        return False
    return True


def enrich_with_gemini(title: str, raw_summary: str, company: str) -> dict | None:
    """Uses Gemini API (GEMINI_API_KEY from os.environ) for accurate AR/EN summarization."""
    global _GEMINI_DISABLED
    if _GEMINI_DISABLED:
        return None
    api_key = get_gemini_api_key()
    if not api_key:
        return None

    prompt = f"""You are a strict AI news verifier and professional Arabic/English translator for AI Brief.
Summarize and translate ONLY verified facts from the official announcement below without adding any speculation or unverified claims.
Company: {company}
Title: {title}
Content: {raw_summary[:1800]}

Return STRICT JSON only (with accurate Modern Standard Arabic in all "ar" fields and crisp English in all "en" fields):
{{
  "category": {{"ar": "...", "en": "..."}},
  "title": {{"ar": "...", "en": "..."}},
  "summary": {{"ar": "...", "en": "..."}},
  "fullText": {{"ar": ["...", "..."], "en": ["...", "..."]}},
  "highlights": {{"ar": ["...", "..."], "en": ["...", "..."]}}
}}"""

    not_found_models = []
    for model in GEMINI_MODELS:
        endpoint = f"https://generativelanguage.googleapis.com/v1beta/models/{model}:generateContent"
        try:
            res = requests.post(
                endpoint,
                headers={"x-goog-api-key": api_key, "Content-Type": "application/json"},
                json={
                    "contents": [{"parts": [{"text": prompt}]}],
                    "generationConfig": {"responseMimeType": "application/json"},
                },
                timeout=30,
            )
            if res.ok:
                text = res.json()["candidates"][0]["content"]["parts"][0]["text"]
                parsed = json.loads(text)
                if is_valid_enrichment(parsed):
                    return parsed
                print(f"[WARN] Gemini ({model}) returned incomplete AR/EN JSON for '{title[:60]}'")
                return None

            err_reason = ""
            err_msg = ""
            try:
                err_info = res.json().get("error", {})
                err_msg = str(err_info.get("message", "")).replace(api_key, "[REDACTED]")
                details = err_info.get("details") or []
                if details and isinstance(details[0], dict):
                    err_reason = details[0].get("reason", "")
            except Exception:
                err_msg = f"HTTP {res.status_code}"

            if res.status_code in (401, 403):
                print(
                    f"[WARN] Gemini API auth failed (HTTP {res.status_code}"
                    f"{', ' + err_reason if err_reason else ''}): {err_msg}. "
                    "Skipping Gemini enrichment for this run."
                )
                _GEMINI_DISABLED = True
                return None

            if res.status_code == 429:
                print(
                    f"[WARN] Gemini API quota/rate limit hit (HTTP 429, {model}): {err_msg}. "
                    "Skipping remaining Gemini calls for this run."
                )
                _GEMINI_DISABLED = True
                return None

            if res.status_code == 404:
                not_found_models.append(model)
                print(f"[WARN] Gemini model unavailable (HTTP 404, {model}): {err_msg}")
                continue

            print(f"[WARN] Gemini HTTP {res.status_code} ({model}) for '{title[:50]}': {err_msg}")
            return None
        except Exception as exc:
            safe_err = str(exc).replace(api_key, "[REDACTED]")
            print(f"[WARN] Gemini enrichment skipped ({model}) for '{title[:50]}': {safe_err}")
            return None

    if len(not_found_models) == len(GEMINI_MODELS):
        print(
            f"[WARN] All configured Gemini models returned HTTP 404 ({', '.join(not_found_models)}). "
            "Skipping remaining Gemini calls for this run."
        )
        _GEMINI_DISABLED = True
    return None


def clean_summary_text(summary: str, title: str) -> str:
    s = re.sub(r"\s*The post\s+.+?\s+appeared first on\s+.+?\.?\s*$", "", summary or "", flags=re.I).strip()
    if not s or len(s) < 25:
        return title
    return s[:600]


def is_recent(iso_date: str, max_age_days: int = MAX_AGE_DAYS) -> bool:
    try:
        dt = datetime.strptime(safe_date(iso_date), "%Y-%m-%d").replace(tzinfo=timezone.utc)
        cutoff = datetime.now(timezone.utc) - timedelta(days=max_age_days)
        return dt >= cutoff
    except Exception:
        return True


def build_article(source: dict, link: str, title_en: str, summary_en: str, pub_date: str) -> dict:
    clean_summary = clean_summary_text(summary_en, title_en)
    enriched = enrich_with_gemini(title_en, clean_summary, source["companyName"])
    domain = urlparse(link).netloc.lower().replace("www.", "")

    return {
        "id": f"{source['companyId']}-{slugify(title_en)}-{pub_date}",
        "companyId": source["companyId"],
        "companyName": source["companyName"],
        "tier": source["tier"],
        "importance": source["baseImportance"],
        "date": pub_date,
        "officialDomain": domain,
        "officialUrl": link,
        "category": enriched["category"] if enriched else {"ar": "تحديث رسمي", "en": "Official Update"},
        "title": enriched["title"] if enriched else {"ar": title_en, "en": title_en},
        "summary": enriched["summary"] if enriched else {"ar": clean_summary, "en": clean_summary},
        "fullText": enriched["fullText"] if enriched else {"ar": [clean_summary], "en": [clean_summary]},
        "highlights": enriched["highlights"] if enriched else {"ar": [title_en], "en": [title_en]},
    }


def fetch_rss_source(source: dict, existing_urls: set[str], existing_titles: set[tuple[str, str]], max_items: int = 3) -> list[dict]:
    found = []
    resp = requests.get(
        source["feedUrl"],
        headers={"User-Agent": USER_AGENT},
        timeout=15,
    )
    if not resp.ok:
        print(f"[SKIP] {source['companyName']} ({source['feedUrl']}): HTTP {resp.status_code}")
        return found

    parsed = feedparser.parse(resp.content)
    if not parsed.entries:
        print(f"[SKIP] {source['companyName']} ({source['feedUrl']}): 0 feed entries")
        return found

    for entry in parsed.entries[:max_items]:
        link = (entry.get("link") or "").strip()
        if not link or link in existing_urls:
            continue
        if not is_official_domain(link, source["allowedDomains"]):
            continue

        title_en = strip_html(entry.get("title", ""))
        summary_en = strip_html(entry.get("summary", entry.get("description", "")))[:600]
        if not title_en:
            continue

        title_key = (source["companyId"], slugify(title_en))
        if title_key in existing_titles:
            continue

        dt_struct = entry.get("published_parsed") or entry.get("updated_parsed")
        if dt_struct:
            pub_date = datetime(*dt_struct[:6], tzinfo=timezone.utc).strftime("%Y-%m-%d")
        else:
            pub_date = datetime.now(timezone.utc).strftime("%Y-%m-%d")

        pub_date = safe_date(pub_date)
        if not is_recent(pub_date):
            continue

        found.append(build_article(source, link, title_en, summary_en, pub_date))
        existing_urls.add(link)
        existing_titles.add(title_key)
        print(f"[VERIFIED] {source['companyName']} -> {title_en}")
    return found


def fetch_anthropic_sitemap(source: dict, existing_urls: set[str], existing_titles: set[tuple[str, str]], max_items: int = 3) -> list[dict]:
    """Reads official anthropic.com/sitemap.xml /news/ entries and verifies page metadata."""
    found = []
    resp = requests.get(source["feedUrl"], headers={"User-Agent": USER_AGENT}, timeout=15)
    resp.encoding = "utf-8"
    if not resp.ok:
        print(f"[SKIP] Anthropic sitemap: HTTP {resp.status_code}")
        return found

    pairs = re.findall(
        r"<url>\s*<loc>(https://www\.anthropic\.com/news/[^<]+)</loc>(?:\s*<lastmod>([^<]+)</lastmod>)?",
        resp.text,
    )
    pairs.sort(key=lambda item: item[1] or "", reverse=True)

    candidates = []
    for link, lastmod in pairs[:8]:
        link = link.strip()
        if not link or link in existing_urls or not is_official_domain(link, source["allowedDomains"]):
            continue
        try:
            page = requests.get(link, headers={"User-Agent": USER_AGENT}, timeout=12)
            page.encoding = "utf-8"
            if not page.ok:
                continue
            t_match = re.search(r"<title[^>]*>(.*?)</title>", page.text, re.S | re.I)
            d_match = re.search(
                r'<meta[^>]+name=["\']description["\'][^>]+content=["\']([^"\']+)["\']',
                page.text,
                re.I,
            )
            p_match = re.search(
                r'<meta[^>]+property=["\']article:published_time["\'][^>]+content=["\']([^"\']+)["\']',
                page.text,
                re.I,
            )
            title_en = strip_html(t_match.group(1) if t_match else "")
            title_en = re.sub(r"\s*[\\|\-—]\s*Anthropic\s*$", "", title_en, flags=re.I).strip()
            summary_en = strip_html(d_match.group(1) if d_match else "")[:600]
            pub_date = safe_date((p_match.group(1) if p_match else lastmod) or "")
            if title_en:
                candidates.append((pub_date, link, title_en, summary_en))
        except Exception:
            continue

    candidates.sort(key=lambda item: item[0], reverse=True)
    for pub_date, link, title_en, summary_en in candidates[:max_items]:
        title_key = (source["companyId"], slugify(title_en))
        if title_key in existing_titles or not is_recent(pub_date):
            continue
        found.append(build_article(source, link, title_en, summary_en, pub_date))
        existing_urls.add(link)
        existing_titles.add(title_key)
        print(f"[VERIFIED] Anthropic -> {title_en} ({pub_date})")
    return found


def fetch_deepseek_updates(source: dict, existing_urls: set[str], existing_titles: set[tuple[str, str]], max_items: int = 2) -> list[dict]:
    """Parses official api-docs.deepseek.com/updates changelog headings."""
    found = []
    resp = requests.get(source["feedUrl"], headers={"User-Agent": USER_AGENT}, timeout=15)
    resp.encoding = "utf-8"
    if not resp.ok:
        print(f"[SKIP] DeepSeek updates: HTTP {resp.status_code}")
        return found

    sections = re.findall(
        r"Date:\s*(\d{4}-\d{2}-\d{2}).*?<h3[^>]*>(.*?)</h3>\s*<p>(.*?)</p>",
        resp.text,
        re.S | re.I,
    )
    for pub_date, raw_title, raw_summary in sections[:max_items]:
        title_en = strip_html(raw_title).replace("\u200b", "").strip()
        summary_en = strip_html(raw_summary)[:600]
        anchor = slugify(title_en)
        link = f"{source['feedUrl']}#{anchor}" if anchor else source["feedUrl"]
        title_key = (source["companyId"], slugify(title_en))
        pub_safe = safe_date(pub_date)
        if not title_en or link in existing_urls or title_key in existing_titles or not is_recent(pub_safe):
            continue
        if not is_official_domain(link, source["allowedDomains"]):
            continue
        found.append(build_article(source, link, title_en, summary_en, pub_safe))
        existing_urls.add(link)
        existing_titles.add(title_key)
        print(f"[VERIFIED] DeepSeek -> {title_en} ({pub_safe})")
    return found


def fetch_source(source: dict, existing_urls: set[str], existing_titles: set[tuple[str, str]]) -> list[dict]:
    try:
        stype = source.get("sourceType", "rss")
        if stype == "anthropic_sitemap":
            return fetch_anthropic_sitemap(source, existing_urls, existing_titles)
        if stype == "deepseek_updates":
            return fetch_deepseek_updates(source, existing_urls, existing_titles)
        return fetch_rss_source(source, existing_urls, existing_titles)
    except Exception as exc:
        print(f"[WARN] Failed scanning {source['companyName']}: {exc}")
        return []


def backfill_missing_arabic(articles: list[dict], max_items: int = MAX_BACKFILL_PER_RUN) -> int:
    """Translates existing English-in-Arabic articles (up to max_items per run) via os.environ GEMINI_API_KEY."""
    if _GEMINI_DISABLED or not get_gemini_api_key():
        return 0
    updated = 0
    for item in articles:
        if _GEMINI_DISABLED or updated >= max_items:
            break
        ar_title = (item.get("title") or {}).get("ar", "")
        if has_arabic(ar_title):
            continue
        en_title = (item.get("title") or {}).get("en", "")
        en_summary = (item.get("summary") or {}).get("en", "")
        if not en_title:
            continue
        enriched = enrich_with_gemini(en_title, en_summary, item.get("companyName", ""))
        if enriched:
            item["category"] = enriched["category"]
            item["title"] = enriched["title"]
            item["summary"] = enriched["summary"]
            item["fullText"] = enriched["fullText"]
            item["highlights"] = enriched["highlights"]
            updated += 1
            print(f"[TRANSLATED] {item.get('companyName')} -> {item['title']['ar'][:60]}")
    return updated


def main() -> None:
    if DATA_PATH.exists():
        data = json.loads(DATA_PATH.read_text(encoding="utf-8"))
    else:
        data = {"articles": []}

    articles = data.get("articles", [])
    prev_last_updated = data.get("last_updated", "")
    existing_urls = {a.get("officialUrl", "") for a in articles}
    existing_titles = {
        (a.get("companyId", ""), slugify((a.get("title") or {}).get("en", "")))
        for a in articles
        if (a.get("title") or {}).get("en")
    }

    translated_existing = backfill_missing_arabic(articles)

    new_articles = []
    for src in SOURCES:
        new_articles.extend(fetch_source(src, existing_urls, existing_titles))

    if new_articles:
        articles = new_articles + articles

    # Deduplicate by id and keep latest 80 verified briefings
    seen_ids = set()
    unique_articles = []
    for item in articles:
        if item["id"] not in seen_ids:
            seen_ids.add(item["id"])
            item["date"] = safe_date(item.get("date", ""))
            unique_articles.append(item)

    # Sort: Tier 1 first, then newest date, then highest importance
    unique_articles.sort(
        key=lambda x: (
            x.get("tier", 2),
            -int(safe_date(x.get("date", "2000-01-01")).replace("-", "")),
            -x.get("importance", 0),
        )
    )

    has_changes = bool(new_articles) or translated_existing > 0 or not DATA_PATH.exists()
    last_updated = (
        datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")
        if has_changes
        else (prev_last_updated or datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ"))
    )

    payload = {
        "last_updated": last_updated,
        "agent_version": "1.3.0",
        "verification_policy": "100% official company domains only",
        "priority_companies": [
            "OpenAI", "Google", "Anthropic", "Microsoft",
            "NVIDIA", "Alibaba Cloud", "DeepSeek", "Meta",
        ],
        "articles": unique_articles[:80],
    }

    DATA_PATH.parent.mkdir(parents=True, exist_ok=True)
    DATA_PATH.write_text(json.dumps(payload, ensure_ascii=False, indent=2), encoding="utf-8")
    print(
        f"Done! Saved {len(payload['articles'])} verified articles "
        f"({len(new_articles)} new, {translated_existing} backfilled AR)."
    )


if __name__ == "__main__":
    main()
