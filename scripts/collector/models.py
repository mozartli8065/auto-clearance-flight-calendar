"""核心資料模型（與前端 src/types/flight.ts 完全對齊）。"""

from __future__ import annotations

import json
from datetime import datetime, timedelta, timezone
from typing import Any, Literal

from pydantic import BaseModel, ConfigDict, Field, model_validator
from pydantic.alias_generators import to_camel

# 台灣固定 UTC+8，無夏令時間；使用標準庫 timezone 避免 Windows 缺少 tzdata。
TAIPEI_TZ = timezone(timedelta(hours=8))

FlightRegion = Literal[
    "japan",
    "korea",
    "se_asia",
    "hk_mo_cn",
    "long_haul",
    "other",
]

SourceStatus = Literal["ok", "partial", "error"]

REGION_LABELS_ZH: dict[FlightRegion, str] = {
    "japan": "日本",
    "korea": "韓國",
    "se_asia": "東南亞",
    "hk_mo_cn": "港澳中",
    "long_haul": "歐美紐澳",
    "other": "其他",
}


def now_taipei() -> datetime:
    """回傳目前台灣時間（含 +08:00 時區資訊）。"""
    return datetime.now(TAIPEI_TZ)


def today_taipei_str(now: datetime | None = None) -> str:
    """回傳台灣今日日期字串 YYYY-MM-DD。"""
    current = now.astimezone(TAIPEI_TZ) if now else now_taipei()
    return current.strftime("%Y-%m-%d")


class CamelModel(BaseModel):
    """Pydantic 基底類別：內部使用 snake_case，序列化 JSON 自動輸出 camelCase。"""

    model_config = ConfigDict(
        alias_generator=to_camel,
        populate_by_name=True,
        extra="ignore",
    )


class SourceConfig(BaseModel):
    """對應 config/sources.yaml 單一來源設定。"""

    model_config = ConfigDict(extra="ignore")

    id: str = Field(min_length=1)
    name: str = Field(min_length=1)
    enabled: bool = True
    url: str = Field(min_length=1)
    wait_ms: int = Field(default=3500, ge=0, le=60_000)
    scroll_times: int = Field(default=2, ge=0, le=15)
    extraction_hint: str = ""
    timeout_ms: int = Field(default=45_000, ge=5_000, le=120_000)
    max_chunks: int = Field(default=3, ge=1, le=10)
    adapter: str = "default"


class AlertRule(BaseModel):
    """對應 config/alerts.yaml 單一低價推播規則。"""

    model_config = ConfigDict(extra="ignore")

    destination: str | None = None
    region: FlightRegion | None = None
    max_price: int = Field(gt=0)

    @model_validator(mode="after")
    def validate_target(self) -> AlertRule:
        dest = (self.destination or "").strip()
        if not dest and not self.region:
            raise ValueError("AlertRule 必須至少指定 destination 或 region 其中之一")
        self.destination = dest or None
        return self

    def matches(self, deal: FlightDeal) -> bool:
        """判斷單筆機票是否符合此推播規則。"""
        if deal.price > self.max_price:
            return False
        if self.destination is not None and deal.destination != self.destination:
            return False
        if self.region is not None and deal.region != self.region:
            return False
        return True

    def describe(self) -> str:
        """回傳規則的繁體中文簡短描述。"""
        if self.destination:
            return f"{self.destination} ≤ NT${self.max_price:,}"
        if self.region:
            label = REGION_LABELS_ZH.get(self.region, self.region)
            return f"{label}區 ≤ NT${self.max_price:,}"
        return f"≤ NT${self.max_price:,}"


class FlightDeal(CamelModel):
    """單筆結構化清倉／計畫機票，對應前端 FlightDeal。"""

    id: str
    depart_date: str
    return_date: str | None = None
    days: int | None = None
    origin: str = "桃園(TPE)"
    destination: str
    region: FlightRegion
    airline: str
    price: int = Field(gt=0)
    previous_price: int | None = None
    is_new: bool = False
    seats: int | None = None
    baggage: str | None = None
    flight_time: str | None = None
    source_id: str
    source_name: str
    source_url: str
    note: str | None = None
    first_seen_at: str
    updated_at: str


class SourceHealth(CamelModel):
    """單一來源爬蟲執行健康狀態，對應前端 SourceHealth。"""

    source_id: str
    source_name: str
    url: str
    status: SourceStatus
    deal_count: int = 0
    last_success_at: str | None = None
    last_run_at: str
    error_message: str | None = None


class FlightPayload(CamelModel):
    """全站機票快照 payload，對應前端 FlightPayload。"""

    last_synced_at: str
    deals: list[FlightDeal] = Field(default_factory=list)
    sources: list[SourceHealth] = Field(default_factory=list)

    def to_json_dict(self) -> dict[str, Any]:
        """輸出與前端 TypeScript 介面完全一致的 camelCase JSON 字典。"""
        return self.model_dump(by_alias=True, exclude_none=True)

    def to_json_str(self, indent: int = 2) -> str:
        """序列化為 UTF-8 繁體中文可讀 JSON 字串。"""
        return json.dumps(self.to_json_dict(), ensure_ascii=False, indent=indent)
