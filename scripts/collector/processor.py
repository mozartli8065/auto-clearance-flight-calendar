"""資料去重、歷史價格追蹤（isNew / previousPrice）、容錯保留與過期清理模組。"""

from __future__ import annotations

import hashlib
from dataclasses import dataclass, field
from datetime import date, datetime, timedelta
from typing import Any

from .models import (
    FlightDeal,
    FlightPayload,
    SourceConfig,
    SourceHealth,
    SourceStatus,
    TAIPEI_TZ,
    now_taipei,
    today_taipei_str,
)

NEW_DEAL_WINDOW = timedelta(hours=24)
STALE_FALLBACK_WINDOW = timedelta(hours=24)
MAX_FUTURE_DAYS = 540


@dataclass
class SourceHealthInput:
    """單一來源在擷取與 AI 解析階段後的狀態輸入。"""

    status: SourceStatus
    error_message: str | None = None


@dataclass
class ProcessOutput:
    """處理完成後的快照與推播追蹤集合。"""

    payload: FlightPayload
    brand_new_ids: set[str] = field(default_factory=set)
    newly_dropped_ids: set[str] = field(default_factory=set)
    stats: dict[str, int] = field(default_factory=dict)


def compute_deal_id(
    source_id: str,
    depart_date: str,
    destination: str,
    airline: str,
    days: int | None,
) -> str:
    """依來源、出發日、目的地、航空與天數產生穩定 SHA-1 識別碼。"""
    days_key = str(days) if days is not None else ""
    parts = [
        source_id.strip().lower(),
        depart_date.strip(),
        destination.strip().lower(),
        airline.strip().lower(),
        days_key,
    ]
    raw = "|".join(parts).encode("utf-8")
    return hashlib.sha1(raw).hexdigest()[:16]


def _parse_iso_datetime(value: str | None) -> datetime | None:
    if not value:
        return None
    try:
        dt = datetime.fromisoformat(value.replace("Z", "+00:00"))
        if dt.tzinfo is None:
            dt = dt.replace(tzinfo=TAIPEI_TZ)
        return dt.astimezone(TAIPEI_TZ)
    except ValueError:
        return None


def _is_valid_depart_date(depart_str: str, today_date: date, max_date: date) -> bool:
    try:
        d = date.fromisoformat(depart_str)
    except ValueError:
        return False
    return today_date <= d <= max_date


def _dedupe_source_deals(
    raw_deals: list[dict[str, Any]],
    source: SourceConfig,
) -> dict[str, dict[str, Any]]:
    """單一來源內依穩定 ID 去重，保留最低價並補齊非空選填欄位。"""
    deduped: dict[str, dict[str, Any]] = {}
    optional_fields = ("return_date", "baggage", "flight_time", "seats", "note")

    for raw in raw_deals:
        deal_id = compute_deal_id(
            source_id=source.id,
            depart_date=str(raw["depart_date"]),
            destination=str(raw["destination"]),
            airline=str(raw["airline"]),
            days=raw.get("days"),
        )
        candidate = dict(raw)
        candidate["id"] = deal_id

        existing = deduped.get(deal_id)
        if existing is None:
            deduped[deal_id] = candidate
            continue

        # 保留較低價格版本，同時補齊缺漏欄位
        if candidate["price"] < existing["price"]:
            merged = dict(candidate)
            for field_name in optional_fields:
                if merged.get(field_name) is None and existing.get(field_name) is not None:
                    merged[field_name] = existing[field_name]
            deduped[deal_id] = merged
        else:
            for field_name in optional_fields:
                if existing.get(field_name) is None and candidate.get(field_name) is not None:
                    existing[field_name] = candidate[field_name]

    return deduped


def process_collection(
    sources: list[SourceConfig],
    extracted_by_source: dict[str, list[dict[str, Any]]],
    health_inputs: dict[str, SourceHealthInput],
    previous_payload: FlightPayload | None = None,
    now: datetime | None = None,
) -> ProcessOutput:
    """整合所有來源解析結果、歷史比價、容錯保留與過期清理。"""
    current_dt = now.astimezone(TAIPEI_TZ) if now else now_taipei()
    now_iso = current_dt.isoformat(timespec="seconds")
    today_str = today_taipei_str(current_dt)
    today_date = date.fromisoformat(today_str)
    max_date = today_date + timedelta(days=MAX_FUTURE_DAYS)

    # 建立歷史資料索引
    prev_deals_by_id: dict[str, FlightDeal] = {}
    prev_deals_by_source: dict[str, list[FlightDeal]] = {}
    prev_health_by_source: dict[str, SourceHealth] = {}
    if previous_payload is not None:
        for deal in previous_payload.deals:
            prev_deals_by_id[deal.id] = deal
            prev_deals_by_source.setdefault(deal.source_id, []).append(deal)
        for src_health in previous_payload.sources:
            prev_health_by_source[src_health.source_id] = src_health

    final_deals: list[FlightDeal] = []
    source_health_list: list[SourceHealth] = []
    brand_new_ids: set[str] = set()
    newly_dropped_ids: set[str] = set()
    fallback_kept_count = 0

    for source in sources:
        if not source.enabled:
            continue

        health_in = health_inputs.get(source.id, SourceHealthInput(status="error", error_message="未執行"))
        prev_health = prev_health_by_source.get(source.id)
        source_deals: list[FlightDeal] = []

        if health_in.status == "error":
            # 容錯保護：沿用 24 小時內且未過期的舊資料，避免暫時異常清空日曆
            for old in prev_deals_by_source.get(source.id, []):
                if not _is_valid_depart_date(old.depart_date, today_date, max_date):
                    continue
                old_updated = _parse_iso_datetime(old.updated_at)
                if old_updated is not None and (current_dt - old_updated) <= STALE_FALLBACK_WINDOW:
                    first_seen_dt = _parse_iso_datetime(old.first_seen_at)
                    still_new = (
                        first_seen_dt is not None and (current_dt - first_seen_dt) <= NEW_DEAL_WINDOW
                    )
                    kept = old.model_copy(update={"is_new": still_new})
                    source_deals.append(kept)
                    fallback_kept_count += 1

            source_health_list.append(
                SourceHealth(
                    source_id=source.id,
                    source_name=source.name,
                    url=source.url,
                    status="error",
                    deal_count=len(source_deals),
                    last_success_at=prev_health.last_success_at if prev_health else None,
                    last_run_at=now_iso,
                    error_message=health_in.error_message,
                )
            )
            final_deals.extend(source_deals)
            continue

        # 正常或 partial 狀態：去重、過濾過期、歷史比價
        raw_list = extracted_by_source.get(source.id, [])
        deduped_map = _dedupe_source_deals(raw_list, source)

        for deal_id, raw in deduped_map.items():
            if not _is_valid_depart_date(str(raw["depart_date"]), today_date, max_date):
                continue

            new_price = int(raw["price"])
            old = prev_deals_by_id.get(deal_id)

            if old is None:
                is_new = True
                first_seen_at = now_iso
                previous_price: int | None = None
                brand_new_ids.add(deal_id)
            else:
                first_seen_at = old.first_seen_at
                first_seen_dt = _parse_iso_datetime(old.first_seen_at)
                is_new = (
                    first_seen_dt is not None and (current_dt - first_seen_dt) <= NEW_DEAL_WINDOW
                )
                if new_price < old.price:
                    previous_price = old.price
                    newly_dropped_ids.add(deal_id)
                elif new_price == old.price and old.previous_price and old.previous_price > new_price:
                    previous_price = old.previous_price
                else:
                    previous_price = None

            source_deals.append(
                FlightDeal(
                    id=deal_id,
                    depart_date=str(raw["depart_date"]),
                    return_date=raw.get("return_date"),
                    days=raw.get("days"),
                    origin=str(raw.get("origin") or "桃園(TPE)"),
                    destination=str(raw["destination"]),
                    region=raw["region"],
                    airline=str(raw["airline"]),
                    price=new_price,
                    previous_price=previous_price,
                    is_new=is_new,
                    seats=raw.get("seats"),
                    baggage=raw.get("baggage"),
                    flight_time=raw.get("flight_time"),
                    source_id=source.id,
                    source_name=source.name,
                    source_url=str(raw.get("source_url") or source.url),
                    note=raw.get("note"),
                    first_seen_at=first_seen_at,
                    updated_at=now_iso,
                )
            )

        source_health_list.append(
            SourceHealth(
                source_id=source.id,
                source_name=source.name,
                url=source.url,
                status=health_in.status,
                deal_count=len(source_deals),
                last_success_at=now_iso,
                last_run_at=now_iso,
                error_message=health_in.error_message,
            )
        )
        final_deals.extend(source_deals)

    # 依出發日與價格由低到高排序，讓前端渲染與 diff 更穩定
    final_deals.sort(key=lambda d: (d.depart_date, d.price, d.destination, d.source_id))

    payload = FlightPayload(
        last_synced_at=now_iso,
        deals=final_deals,
        sources=source_health_list,
    )

    stats = {
        "total_deals": len(final_deals),
        "brand_new": len(brand_new_ids),
        "newly_dropped": len(newly_dropped_ids),
        "fallback_kept": fallback_kept_count,
        "sources_ok": sum(1 for s in source_health_list if s.status == "ok"),
        "sources_partial": sum(1 for s in source_health_list if s.status == "partial"),
        "sources_error": sum(1 for s in source_health_list if s.status == "error"),
    }

    return ProcessOutput(
        payload=payload,
        brand_new_ids=brand_new_ids,
        newly_dropped_ids=newly_dropped_ids,
        stats=stats,
    )
