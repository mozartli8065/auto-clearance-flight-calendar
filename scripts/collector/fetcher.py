"""Playwright 網頁渲染與乾淨含連結文本擷取模組。"""

from __future__ import annotations

import logging
import re
import time
from collections.abc import Callable
from typing import Any
from urllib.parse import urljoin

from bs4 import BeautifulSoup, NavigableString, Tag

from .adapters.base import FetchResult, get_adapter
from .models import SourceConfig

logger = logging.getLogger(__name__)

# 真實桌機 Chrome User-Agent（繁體中文環境）
DEFAULT_USER_AGENT = (
    "Mozilla/5.0 (Windows NT 10.0; Win64; x64) "
    "AppleWebKit/537.36 (KHTML, like Gecko) "
    "Chrome/131.0.0.0 Safari/537.36"
)

# 須移除之雜訊標籤
NOISE_TAGS: tuple[str, ...] = (
    "script",
    "style",
    "noscript",
    "header",
    "footer",
    "nav",
    "svg",
    "iframe",
    "canvas",
    "template",
    "form",
)

BLOCK_TAGS: set[str] = {
    "address",
    "article",
    "aside",
    "blockquote",
    "br",
    "dd",
    "div",
    "dl",
    "dt",
    "fieldset",
    "figcaption",
    "figure",
    "h1",
    "h2",
    "h3",
    "h4",
    "h5",
    "h6",
    "hr",
    "li",
    "main",
    "ol",
    "p",
    "pre",
    "section",
    "table",
    "tbody",
    "td",
    "th",
    "thead",
    "tr",
    "ul",
}

INVALID_LINK_PREFIXES: tuple[str, ...] = (
    "#",
    "javascript:",
    "mailto:",
    "tel:",
    "data:",
)

_WHITESPACE_RE = re.compile(r"[ \t\r\f\v]+")
_HIDDEN_STYLE_RE = re.compile(r"display\s*:\s*none|visibility\s*:\s*hidden", re.IGNORECASE)


def _create_soup(html: str) -> BeautifulSoup:
    """優先使用 lxml 解析器，若環境缺少則自動降級內建 html.parser。"""
    try:
        return BeautifulSoup(html, "lxml")
    except Exception:
        return BeautifulSoup(html, "html.parser")


def _is_hidden_tag(tag: Tag) -> bool:
    """判斷標籤是否為隱藏元素。"""
    if tag.has_attr("hidden"):
        return True
    style = str(tag.get("style", ""))
    if style and _HIDDEN_STYLE_RE.search(style):
        return True
    aria_hidden = str(tag.get("aria-hidden", "")).lower()
    if aria_hidden == "true":
        return True
    return False


def _normalize_inline(text: str) -> str:
    return _WHITESPACE_RE.sub(" ", text).strip()


def _resolve_url(href: str, base_url: str) -> str | None:
    cleaned = href.strip()
    if not cleaned:
        return None
    lower = cleaned.lower()
    if any(lower.startswith(prefix) for prefix in INVALID_LINK_PREFIXES):
        return None
    absolute = urljoin(base_url, cleaned)
    if not absolute.lower().startswith(("http://", "https://")):
        return None
    return absolute


def html_to_linked_text(
    html: str,
    base_url: str,
    post_clean: Callable[[BeautifulSoup], BeautifulSoup] | None = None,
) -> tuple[str, int]:
    """清理 HTML 並保留超連結轉為精簡 Markdown 文本。

    範例：<a href="/detail/123">東京5日計畫票 7999</a>
         → [東京5日計畫票 7999](https://domain/detail/123)

    回傳：(乾淨文本, 保留的有效超連結數量)
    """
    soup = _create_soup(html)

    # 1. 移除雜訊標籤
    for tag_name in NOISE_TAGS:
        for el in soup.find_all(tag_name):
            el.decompose()

    # 2. 移除隱藏元素
    for el in list(soup.find_all(True)):
        if isinstance(el, Tag) and el.parent is not None and _is_hidden_tag(el):
            el.decompose()

    # 3. 允許客製化 Adapter 進行二次清理
    if post_clean is not None:
        soup = post_clean(soup)

    root = soup.body if soup.body is not None else soup

    # 4. 將有效超連結轉為 [文字](絕對URL) 並移除嵌套干擾
    link_count = 0
    for anchor in list(root.find_all("a")):
        if not isinstance(anchor, Tag) or anchor.parent is None:
            continue
        href = str(anchor.get("href", ""))
        abs_url = _resolve_url(href, base_url)
        label = _normalize_inline(anchor.get_text(" ", strip=True))
        if abs_url and label:
            # 限制過長連結文字，避免單張卡片佔據過多 token
            if len(label) > 220:
                label = label[:220] + "…"
            # 移除多餘的追蹤參數片段過長不影響主頁辨識，但維持原網址可直達
            anchor.replace_with(NavigableString(f"[{label}]({abs_url})"))
            link_count += 1
        elif label:
            anchor.replace_with(NavigableString(label))
        else:
            anchor.decompose()

    # 5. 於區塊元素前後插入換行符號以保留商品邊界
    for tag in root.find_all(BLOCK_TAGS):
        if isinstance(tag, Tag) and tag.parent is not None:
            tag.insert_before(NavigableString("\n"))
            tag.insert_after(NavigableString("\n"))

    # 6. 逐行壓縮空白與去除連續重複行
    raw_lines = root.get_text().splitlines()
    clean_lines: list[str] = []
    prev_line = ""
    for line in raw_lines:
        normalized = _normalize_inline(line)
        if not normalized:
            continue
        if normalized == prev_line:
            continue
        clean_lines.append(normalized)
        prev_line = normalized

    return "\n".join(clean_lines), link_count


def chunk_text(
    text: str,
    max_chars: int = 25_000,
    max_chunks: int = 3,
) -> list[str]:
    """依換行邊界將長文本切塊，確保單筆超連結與商品資訊不被腰斬。"""
    stripped = text.strip()
    if not stripped:
        return []

    chunks: list[str] = []
    current_lines: list[str] = []
    current_len = 0

    for line in stripped.splitlines():
        if len(line) > max_chars:
            line = line[:max_chars]

        added_len = len(line) + (1 if current_lines else 0)
        if current_lines and current_len + added_len > max_chars:
            chunks.append("\n".join(current_lines))
            if len(chunks) >= max_chunks:
                return chunks
            current_lines = [line]
            current_len = len(line)
        else:
            current_lines.append(line)
            current_len += added_len

    if current_lines and len(chunks) < max_chunks:
        chunks.append("\n".join(current_lines))

    return chunks


def fetch_source_with_context(
    context: Any,
    source: SourceConfig,
    max_retries: int = 2,
    max_chars: int = 25_000,
) -> FetchResult:
    """使用既有 Playwright BrowserContext 載入單一來源網頁並回傳乾淨文字切塊。"""
    adapter = get_adapter(source.adapter)
    last_error = ""

    for attempt in range(max_retries + 1):
        page = None
        try:
            page = context.new_page()
            # 阻擋圖片、影音與字型以加速載入並節省流量
            page.route(
                "**/*",
                lambda route: route.abort()
                if route.request.resource_type in {"image", "media", "font"}
                else route.continue_(),
            )

            logger.info(
                "[%s] 正在載入 (%d/%d)：%s",
                source.id,
                attempt + 1,
                max_retries + 1,
                source.url,
            )
            page.goto(source.url, wait_until="domcontentloaded", timeout=source.timeout_ms)

            # 嘗試短暫等待網路閒置，逾時不報錯（部分旅行社網站長連線不斷）
            try:
                page.wait_for_load_state("networkidle", timeout=6_000)
            except Exception:
                pass

            if source.wait_ms > 0:
                page.wait_for_timeout(source.wait_ms)

            adapter.dismiss_popups(page, source)

            for _ in range(source.scroll_times):
                page.evaluate("window.scrollTo(0, document.body.scrollHeight)")
                page.wait_for_timeout(900)

            # 捲動完若還有懶載入元素稍微等待
            if source.scroll_times > 0:
                page.wait_for_timeout(600)

            title = ""
            try:
                title = page.title()
            except Exception:
                title = ""

            html = adapter.extract_html(page, source)
            clean_text, link_count = html_to_linked_text(
                html,
                base_url=source.url,
                post_clean=lambda s: adapter.post_clean_soup(s, source),
            )

            if len(clean_text.strip()) < 30:
                raise RuntimeError("頁面渲染後有效文字過少，可能載入失敗或遭反爬蟲攔截。")

            chunks = chunk_text(clean_text, max_chars=max_chars, max_chunks=source.max_chunks)
            logger.info(
                "[%s] 擷取成功：標題='%s'，字元=%d，連結=%d，切塊=%d",
                source.id,
                title[:40],
                len(clean_text),
                link_count,
                len(chunks),
            )
            return FetchResult(
                source_id=source.id,
                source_name=source.name,
                url=source.url,
                title=title,
                chunks=chunks,
                raw_text_length=len(clean_text),
                link_count=link_count,
                status="ok",
            )
        except Exception as exc:
            last_error = str(exc)
            logger.warning(
                "[%s] 第 %d 次擷取失敗：%s",
                source.id,
                attempt + 1,
                last_error,
            )
            if attempt < max_retries:
                backoff = 2 ** (attempt + 1)
                time.sleep(backoff)
        finally:
            if page is not None:
                try:
                    page.close()
                except Exception:
                    pass

    return FetchResult(
        source_id=source.id,
        source_name=source.name,
        url=source.url,
        status="error",
        error_message=last_error or "未知抓取錯誤",
    )


def fetch_all_sources(
    sources: list[SourceConfig],
    max_retries: int = 2,
    max_chars: int = 25_000,
) -> dict[str, FetchResult]:
    """啟動單一 Playwright Chromium 實例，依序擷取所有已啟用來源。"""
    from playwright.sync_api import sync_playwright

    results: dict[str, FetchResult] = {}
    enabled_sources = [s for s in sources if s.enabled]

    if not enabled_sources:
        return results

    with sync_playwright() as p:
        browser = p.chromium.launch(
            headless=True,
            args=[
                "--disable-blink-features=AutomationControlled",
                "--no-sandbox",
                "--disable-dev-shm-usage",
            ],
        )
        try:
            context = browser.new_context(
                user_agent=DEFAULT_USER_AGENT,
                locale="zh-TW",
                timezone_id="Asia/Taipei",
                viewport={"width": 1440, "height": 900},
                extra_http_headers={
                    "Accept-Language": "zh-TW,zh;q=0.9,en-US;q=0.8,en;q=0.7",
                },
            )
            # 基礎降低 webdriver 特徵
            context.add_init_script(
                "Object.defineProperty(navigator, 'webdriver', {get: () => undefined});"
            )
            try:
                for source in enabled_sources:
                    results[source.id] = fetch_source_with_context(
                        context=context,
                        source=source,
                        max_retries=max_retries,
                        max_chars=max_chars,
                    )
            finally:
                context.close()
        finally:
            browser.close()

    return results
