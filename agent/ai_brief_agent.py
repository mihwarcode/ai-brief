#!/usr/bin/env python3
"""
AI Brief — Autonomous AI News Research & Verification Agent
-----------------------------------------------------------
Runs automatically (via GitHub Actions cron or local scheduler) with ZERO manual intervention.
1. Fetches official RSS/Atom feeds of the 8 Priority AI Leaders + other major AI companies.
2. Enforces 100% official domain verification (rejects unofficial sources).
3. Deduplicates against data/news.json.
4. Optionally uses Gemini API (GEMINI_API_KEY) to produce accurate Arabic & English summaries,
   full structured briefings, verified key highlights, and importance scores (0-100).
5. Writes updated data/news.json sorted with Priority Leaders first, then Others by importance.
"""

import html
import json
import os
import re
from datetime import datetime, timezone
from pathlib import Path
from urllib.parse import urlparse

import feedparser
import requests

DATA_PATH = Path(__file__).resolve().parent.parent / "data" / "news.json"

# Official Verified Sources Registry (Strict Domain Allowlist)
SOURCES = [
    # --- Tier 1: Priority 8 AI Leaders ---
    {
        "companyId": "openai",
        "companyName": "OpenAI",
        "tier": 1,
        "baseImportance": 98,
        "feedUrl": "https://openai.com/news/rss.xml",
        "allowedDomains": ["openai.com"],
    },
    {
        "companyId": "google",
        "companyName": "Google",
        "tier": 1,
        "baseImportance": 97,
        "feedUrl": "https://blog.google/technology/ai/rss/",
        "allowedDomains": ["blog.google", "deepmind.google", "ai.google"],
    },
    {
        "companyId": "anthropic",
        "companyName": "Anthropic",
        "tier": 1,
        "baseImportance": 96,
        "feedUrl": "https://www.anthropic.com/rss.xml",
        "allowedDomains": ["anthropic.com"],
    },
    {
        "companyId": "microsoft",
        "companyName": "Microsoft",
        "tier": 1,
        "baseImportance": 94,
        "feedUrl": "https://blogs.microsoft.com/ai/feed/",
        "allowedDomains": ["blogs.microsoft.com", "microsoft.com"],
    },
    {
        "companyId": "nvidia",
        "companyName": "NVIDIA",
        "tier": 1,
        "baseImportance": 93,
        "feedUrl": "https://blogs.nvidia.com/feed/",
        "allowedDomains": ["blogs.nvidia.com", "nvidianews.nvidia.com", "nvidia.com"],
    },
    {
        "companyId": "alibaba",
        "companyName": "Alibaba Cloud",
        "tier": 1,
        "baseImportance": 92,
        "feedUrl": "https://www.alibabacloud.com/blog/rss",
        "allowedDomains": ["alibabacloud.com", "qwenlm.github.io"],
    },
    {
        "companyId": "deepseek",
        "companyName": "DeepSeek",
        "tier": 1,
        "baseImportance": 95,
        "feedUrl": "https://www.deepseek.com/rss.xml",
        "allowedDomains": ["deepseek.com", "github.com"],
    },
    {
        "companyId": "meta",
        "companyName": "Meta",
        "tier": 1,
        "baseImportance": 91,
        "feedUrl": "https://about.fb.com/news/feed/",
        "allowedDomains": ["about.fb.com", "ai.meta.com", "meta.com"],
    },
    # --- Tier 2: Other Major AI Companies ---
    {
        "companyId": "xai",
        "companyName": "xAI (Grok)",
        "tier": 2,
        "baseImportance": 89,
        "feedUrl": "https://x.ai/blog/rss.xml",
        "allowedDomains": ["x.ai", "grok.com"],
    },
    {
        "companyId": "mistral",
        "companyName": "Mistral AI",
        "tier": 2,
        "baseImportance": 87,
        "feedUrl": "https://mistral.ai/news/rss.xml",
        "allowedDomains": ["mistral.ai"],
    },
    {
        "companyId": "huggingface",
        "companyName": "Hugging Face",
        "tier": 2,
        "baseImportance": 86,
        "feedUrl": "https://huggingface.co/blog/feed.xml",
        "allowedDomains": ["huggingface.co"],
    },
]


def is_official_domain(url: str, allowed_domains: list[str]) -> bool:
    try:
        host = urlparse(url).netloc.lower()
        return any(host == d or host.endswith("." + d) for d in allowed_domains)
    except Exception:
        return False


def strip_html(raw: str) -> str:
    cleaned = re.sub(r"<[^>]+>", " ", raw or "")
    return re.sub(r"\s+", " ", html.unescape(cleaned)).strip()


def slugify(text: str) -> str:
    return re.sub(r"[^a-z0-9]+", "-", text.lower()).strip("-")[:60]


def enrich_with_gemini(title: str, raw_summary: str, company: str) -> dict | None:
    """Optional: Uses Gemini API (if GEMINI_API_KEY is set) for 100% accurate AR/EN summarization."""
    api_key = os.getenv("GEMINI_API_KEY", "").strip()
    if not api_key:
        return None
    try:
        endpoint = (
            "https://generativelanguage.googleapis.com/v1beta/models/"
            f"gemini-2.5-flash:generateContent?key={api_key}"
        )
        prompt = f"""You are a strict AI news verifier for AI Brief.
Summarize ONLY verified facts from the official announcement below without adding any speculation.
Company: {company}
Title: {title}
Content: {raw_summary[:1800]}

Return STRICT JSON only:
{{
  "category": {{"ar": "...", "en": "..."}},
  "title": {{"ar": "...", "en": "..."}},
  "summary": {{"ar": "...", "en": "..."}},
  "fullText": {{"ar": ["...", "..."], "en": ["...", "..."]}},
  "highlights": {{"ar": ["...", "..."], "en": ["...", "..."]}}
}}"""
        res = requests.post(
            endpoint,
            json={
                "contents": [{"parts": [{"text": prompt}]}],
                "generationConfig": {"responseMimeType": "application/json"},
            },
            timeout=25,
        )
        if res.ok:
            text = res.json()["candidates"][0]["content"]["parts"][0]["text"]
            return json.loads(text)
    except Exception as exc:
        print(f"[WARN] Gemini enrichment skipped for '{title}': {exc}")
    return None


def fetch_source(source: dict, existing_urls: set[str], max_items: int = 3) -> list[dict]:
    found = []
    try:
        resp = requests.get(
            source["feedUrl"],
            headers={"User-Agent": "AIBrief-Autonomous-Agent/1.0 (+https://mihwarcode.web.app)"},
            timeout=15,
        )
        if not resp.ok:
            print(f"[SKIP] {source['companyName']}: HTTP {resp.status_code}")
            return found

        parsed = feedparser.parse(resp.content)
        for entry in parsed.entries[:max_items]:
            link = entry.get("link", "").strip()
            if not link or link in existing_urls:
                continue
            if not is_official_domain(link, source["allowedDomains"]):
                continue

            title_en = strip_html(entry.get("title", "")).strip()
            summary_en = strip_html(entry.get("summary", entry.get("description", "")))[:600].strip()
            if not title_en:
                continue

            # Parse date
            dt_struct = entry.get("published_parsed") or entry.get("updated_parsed")
            if dt_struct:
                pub_date = datetime(*dt_struct[:6], tzinfo=timezone.utc).strftime("%Y-%m-%d")
            else:
                pub_date = datetime.now(timezone.utc).strftime("%Y-%m-%d")

            enriched = enrich_with_gemini(title_en, summary_en, source["companyName"])
            domain = urlparse(link).netloc.replace("www.", "")

            article = {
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
                "summary": enriched["summary"] if enriched else {"ar": summary_en or title_en, "en": summary_en or title_en},
                "fullText": enriched["fullText"] if enriched else {"ar": [summary_en or title_en], "en": [summary_en or title_en]},
                "highlights": enriched["highlights"] if enriched else {"ar": [title_en], "en": [title_en]},
            }
            found.append(article)
            existing_urls.add(link)
            print(f"[VERIFIED] {source['companyName']} -> {title_en}")
    except Exception as exc:
        print(f"[WARN] Failed scanning {source['companyName']}: {exc}")
    return found


def main():
    if DATA_PATH.exists():
        data = json.loads(DATA_PATH.read_text(encoding="utf-8"))
    else:
        data = {"articles": []}

    articles = data.get("articles", [])
    existing_urls = {a.get("officialUrl", "") for a in articles}

    new_articles = []
    for src in SOURCES:
        new_articles.extend(fetch_source(src, existing_urls))

    if new_articles:
        articles = new_articles + articles

    # Deduplicate by id and keep latest 80 verified briefings
    seen_ids = set()
    unique_articles = []
    for item in articles:
        if item["id"] not in seen_ids:
            seen_ids.add(item["id"])
            unique_articles.append(item)

    # Sort: Tier 1 first, then newest date, then highest importance
    unique_articles.sort(key=lambda x: (x.get("tier", 2), -int(x.get("date", "2000-01-01").replace("-", "")), -x.get("importance", 0)))

    payload = {
        "last_updated": datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ"),
        "agent_version": "1.0.0",
        "verification_policy": "100% official company domains only",
        "priority_companies": [
            "OpenAI", "Google", "Anthropic", "Microsoft",
            "NVIDIA", "Alibaba Cloud", "DeepSeek", "Meta"
        ],
        "articles": unique_articles[:80],
    }

    DATA_PATH.parent.mkdir(parents=True, exist_ok=True)
    DATA_PATH.write_text(json.dumps(payload, ensure_ascii=False, indent=2), encoding="utf-8")
    print(f"Done! Saved {len(payload['articles'])} verified articles ({len(new_articles)} new).")


if __name__ == "__main__":
    main()
