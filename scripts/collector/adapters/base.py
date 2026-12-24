"""客製化網站 Adapter 基底類別與預設通用實作。"""

from __future__ import annotations

import logging
from abc import ABC
from dataclasses import dataclass, field
from typing import Any

from bs4 import BeautifulSoup

from ..models import SourceConfig, SourceStatus

logger = logging.getLogger(__name__)

# 常見 Cookie 同意條或促銷彈窗關閉按鈕選擇器
COMMON_DISMISS_SELECTORS: tuple[str, ...] = (
    "button:has-text('接受')",
    "button:has-text('同意')",
    "button:has-text('我知道了')",
    "button:has-text('關閉')",
    "button:has-text('Accept')",
    "[aria-label='Close']",
    "[aria-label='關閉']",
    ".cookie-close",
    ".modal-close",
)


@dataclass
class FetchResult:
    """單一來源網頁擷取結果。"""

    source_id: str
    source_name: str
    url: str
    title: str = ""
    chunks: list[str] = field(default_factory=list)
    raw_text_length: int = 0
    link_count: int = 0
    status: SourceStatus = "ok"
    error_message: str | None = None


class BaseSourceAdapter(ABC):
    """來源網站擷取擴充基底類別。

    一般旅行社頁面可直接使用 DefaultSourceAdapter；若特定網站需要特殊
    DOM 容器篩選或點擊「載入更多」，可繼承此類別並於 ADAPTER_REGISTRY 註冊。
    """

    name: str = "base"

    def dismiss_popups(self, page: Any, source: SourceConfig) -> None:
        """安全嘗試關閉 Cookie 彈窗或行銷遮罩，失敗時靜默忽略。"""
        for selector in COMMON_DISMISS_SELECTORS:
            try:
                locator = page.locator(selector).first
                if locator.count() > 0 and locator.is_visible(timeout=400):
                    locator.click(timeout=800)
                    logger.debug("[%s] 已關閉彈窗：%s", source.id, selector)
            except Exception:
                continue

    def extract_html(self, page: Any, source: SourceConfig) -> str:
        """擷取完整渲染後的 HTML 內容。"""
        _ = source
        return str(page.content())

    def post_clean_soup(self, soup: BeautifulSoup, source: SourceConfig) -> BeautifulSoup:
        """對清理後的 BeautifulSoup 文件進行客製化篩選（預設原樣回傳）。"""
        _ = source
        return soup


class DefaultSourceAdapter(BaseSourceAdapter):
    """通用型預設 Adapter，適用於大多數 SPA／靜態旅行社清單頁。"""

    name: str = "default"


ADAPTER_REGISTRY: dict[str, type[BaseSourceAdapter]] = {
    "default": DefaultSourceAdapter,
}


def get_adapter(adapter_name: str) -> BaseSourceAdapter:
    """依名稱取得對應 Adapter 實例；未知名稱時降級回 DefaultSourceAdapter。"""
    key = (adapter_name or "default").strip().lower()
    adapter_cls = ADAPTER_REGISTRY.get(key)
    if adapter_cls is None:
        logger.warning("找不到 adapter '%s'，改用 default 通用擷取器。", adapter_name)
        return DefaultSourceAdapter()
    return adapter_cls()
