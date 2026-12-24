"""Gemini 2.5 Flash Structured Output 機票結構化解析模組。"""

from __future__ import annotations

import logging
import os
import re
import time
from datetime import date, timedelta
from typing import Any

from pydantic import BaseModel, Field

from .adapters.base import FetchResult
from .models import FlightRegion, SourceConfig, SourceStatus

logger = logging.getLogger(__name__)

DEFAULT_GEMINI_MODEL = "gemini-2.5-flash"

# 常見機場／別名 → 台灣常用標準中文城市名
DESTINATION_ALIASES: dict[str, str] = {
    "成田": "東京",
    "羽田": "東京",
    "東京成田": "東京",
    "東京羽田": "東京",
    "關西": "大阪",
    "大阪關西": "大阪",
    "仁川": "首爾",
    "金浦": "首爾",
    "首爾仁川": "首爾",
    "首爾金浦": "首爾",
    "新千歲": "札幌",
    "千歲": "札幌",
    "北海道札幌": "札幌",
    "那霸": "沖繩",
    "琉球": "沖繩",
    "沖繩那霸": "沖繩",
    "金海": "釜山",
    "釜山金海": "釜山",
    "濟州": "濟州島",
    "素萬那普": "曼谷",
    "廊曼": "曼谷",
    "曼谷廊曼": "曼谷",
    "曼谷素萬那普": "曼谷",
    "香港國際": "香港",
    "浦東": "上海",
    "虹橋": "上海",
    "中部國際": "名古屋",
    "名古屋中部": "名古屋",
    "桃機": "桃園",
}

# 常見航點區域校正表（防止 AI 誤分類）
DESTINATION_REGION_OVERRIDES: dict[str, FlightRegion] = {
    "東京": "japan",
    "大阪": "japan",
    "沖繩": "japan",
    "札幌": "japan",
    "北海道": "japan",
    "福岡": "japan",
    "名古屋": "japan",
    "仙台": "japan",
    "函館": "japan",
    "旭川": "japan",
    "熊本": "japan",
    "高松": "japan",
    "岡山": "japan",
    "鹿兒島": "japan",
    "小松": "japan",
    "花卷": "japan",
    "首爾": "korea",
    "釜山": "korea",
    "濟州島": "korea",
    "大邱": "korea",
    "清州": "korea",
    "曼谷": "se_asia",
    "清邁": "se_asia",
    "普吉島": "se_asia",
    "富國島": "se_asia",
    "峴港": "se_asia",
    "河內": "se_asia",
    "胡志明市": "se_asia",
    "芽莊": "se_asia",
    "宿霧": "se_asia",
    "長灘島": "se_asia",
    "馬尼拉": "se_asia",
    "吉隆坡": "se_asia",
    "檳城": "se_asia",
    "新加坡": "se_asia",
    "峇里島": "se_asia",
    "香港": "hk_mo_cn",
    "澳門": "hk_mo_cn",
    "上海": "hk_mo_cn",
    "北京": "hk_mo_cn",
    "廣州": "hk_mo_cn",
    "廈門": "hk_mo_cn",
    "雪梨": "long_haul",
    "墨爾本": "long_haul",
    "布里斯本": "long_haul",
    "奧克蘭": "long_haul",
    "洛杉磯": "long_haul",
    "舊金山": "long_haul",
    "西雅圖": "long_haul",
    "紐約": "long_haul",
    "倫敦": "long_haul",
    "巴黎": "long_haul",
    "米蘭": "long_haul",
    "羅馬": "long_haul",
    "阿姆斯特丹": "long_haul",
    "維也納": "long_haul",
    "布拉格": "long_haul",
    "法蘭克福": "long_haul",
}

_DATE_RE = re.compile(r"^\d{4}-\d{2}-\d{2}$")
MIN_VALID_PRICE = 1500
MAX_VALID_PRICE = 250_000


class ExtractedFlightDeal(BaseModel):
    """Gemini Structured Output 單筆機票 Schema。"""

    depart_date: str = Field(description="出發日期 YYYY-MM-DD（必須推算完整西元年）")
    return_date: str | None = Field(default=None, description="回程日期 YYYY-MM-DD（無則填 null）")
    days: int | None = Field(default=None, description="旅遊天數整數，例如 5（無則填 null）")
    origin: str = Field(default="桃園(TPE)", description="出發地，預設 '桃園(TPE)'，如為高雄/台中請照實填入")
    destination: str = Field(description="目的地標準中文簡稱，例如 '東京'、'大阪'、'首爾'、'曼谷'")
    region: FlightRegion = Field(description="區域代碼：japan / korea / se_asia / hk_mo_cn / long_haul / other")
    airline: str = Field(description="航空公司中文簡稱，例如 '台灣虎航'、'酷航'、'樂桃航空'、'長榮航空'")
    price: int = Field(description="每人含稅最低總價整數（TWD）；若為買一送一總價請除以 2")
    seats: int | None = Field(default=None, description="剩餘名額整數，未標示填 null")
    baggage: str | None = Field(default=None, description="行李資訊，例如 '含20kg托運'，無則填 null")
    flight_time: str | None = Field(default=None, description="航班時段，例如 '早去晚回'、'午去晚回'，無則填 null")
    source_url: str = Field(description="該筆機票對應的原始商品獨立網址；無獨立網址時填來源列表頁網址")
    note: str | None = Field(default=None, description="補充備註（例如 '買一送一均價'、'含稅'）")


class ExtractionBatch(BaseModel):
    """Gemini 單次切塊回傳容器。"""

    deals: list[ExtractedFlightDeal] = Field(default_factory=list)


def build_system_prompt(today_str: str, source: SourceConfig) -> str:
    """建構嚴格約束純機票萃取的 Gemini System Prompt。"""
    hint_section = f"\n7. **此網站額外規則**：{source.extraction_hint}" if source.extraction_hint else ""
    return f"""你是專業的台灣清倉機票與計畫機票資料萃取引擎。
請從提供的網頁純文字（含 `[連結文字](URL)` Markdown 超連結）中，精準萃取出所有符合條件的機票商品並輸出 JSON。

今天的台灣日期是：**{today_str}**
來源名稱：**{source.name}**
來源預設網址：**{source.url}**

### 嚴格規則（務必遵守）：
1. **嚴格過濾雜訊**：只輸出「純機票、計畫機票、清倉機票、團體湊票、神秘機票」。若項目明顯是「跟團旅遊、含飯店/住宿自由行機加酒、一日遊、門票、網卡/eSIM、交通券」，一律忽略不輸出！
2. **多日期拆分**：若單一商品列出多個出發日期（例如 `1/12、1/19、1/26`），必須拆成多筆獨立物件，每筆填入各自對應的 `depart_date`。
3. **日期與跨年推算**：若日期未標註年份（例如 `01/15`、`2月4日`），若該月日早於今日（{today_str}），必須自動推算為明年；無法辨識明確出發日則跳過該筆。
4. **地名標準化**：統一轉為台灣常用中文簡稱（例：成田/羽田 → `東京`、關西 → `大阪`、仁川/金浦 → `首爾`、新千歲 → `札幌`、那霸 → `沖繩`、金海 → `釜山`）。
5. **價格淨化**：擷取每人含稅最低總價為純整數（TWD）。若寫「買一送一 $9,998」則將每人均價 `4999` 填入 `price`，並在 `note` 註明「買一送一均價，原活動總價 $9,998」。忽略明顯只是「訂金」的金額。
6. **網址保留（嚴禁編造）**：優先從 Markdown 連結中擷取該商品對應的獨立網址填入 `source_url`；若該項目沒有獨立連結，則直接填入 `{source.url}`。{hint_section}

若本段文本中完全沒有符合條件的純機票／計畫機票，請回傳 `{{"deals": []}}`。"""


def normalize_destination(raw_dest: str) -> str:
    """標準化目的地中文名稱。"""
    cleaned = raw_dest.strip().replace("機場", "").replace("市", "") if raw_dest else ""
    if not cleaned:
        return ""
    if cleaned in DESTINATION_ALIASES:
        return DESTINATION_ALIASES[cleaned]
    for alias, canonical in DESTINATION_ALIASES.items():
        if alias in cleaned:
            return canonical
    # 恢復少數需要「市」的標準名
    if cleaned == "胡志明":
        return "胡志明市"
    return raw_dest.strip()


def _parse_iso_date(value: str | None) -> date | None:
    if not value or not _DATE_RE.match(value.strip()):
        return None
    try:
        return date.fromisoformat(value.strip())
    except ValueError:
        return None


def normalize_extracted_deal(
    raw: ExtractedFlightDeal,
    fallback_url: str,
) -> dict[str, Any] | None:
    """對 Gemini 回傳之單筆資料進行確定性驗證與補齊。

    若缺乏必要欄位（合法日期、目的地、合理價格）則回傳 None。
    """
    depart = _parse_iso_date(raw.depart_date)
    if depart is None:
        return None

    destination = normalize_destination(raw.destination)
    if not destination:
        return None

    price = int(raw.price)
    if price < MIN_VALID_PRICE or price > MAX_VALID_PRICE:
        logger.debug("略過異常價格機票：%s %s price=%s", raw.depart_date, destination, price)
        return None

    airline = raw.airline.strip() if raw.airline else ""
    if not airline:
        airline = "依原網站公告"

    origin = raw.origin.strip() if raw.origin else "桃園(TPE)"

    ret = _parse_iso_date(raw.return_date)
    days = raw.days if isinstance(raw.days, int) and 1 <= raw.days <= 60 else None

    if ret is not None and ret < depart:
        ret = None
    if ret is None and days is not None and days >= 2:
        ret = depart + timedelta(days=days - 1)
    elif ret is not None and days is None:
        days = (ret - depart).days + 1

    region: FlightRegion = DESTINATION_REGION_OVERRIDES.get(destination, raw.region)

    seats: int | None = None
    if isinstance(raw.seats, int) and 0 <= raw.seats <= 500:
        seats = raw.seats

    source_url = (raw.source_url or "").strip()
    if not source_url.lower().startswith(("http://", "https://")):
        source_url = fallback_url

    baggage = raw.baggage.strip() if raw.baggage and raw.baggage.strip() else None
    flight_time = (
        raw.flight_time.strip() if raw.flight_time and raw.flight_time.strip() else None
    )
    note = raw.note.strip() if raw.note and raw.note.strip() else None

    return {
        "depart_date": depart.isoformat(),
        "return_date": ret.isoformat() if ret else None,
        "days": days,
        "origin": origin,
        "destination": destination,
        "region": region,
        "airline": airline,
        "price": price,
        "seats": seats,
        "baggage": baggage,
        "flight_time": flight_time,
        "source_url": source_url,
        "note": note,
    }


def _is_retryable_gemini_error(exc: Exception) -> bool:
    msg = str(exc).lower()
    return any(
        token in msg
        for token in ("429", "503", "500", "resource_exhausted", "unavailable", "timeout")
    )


def _call_gemini_chunk(
    client: Any,
    model_name: str,
    system_prompt: str,
    chunk: str,
    max_retries: int = 2,
) -> list[ExtractedFlightDeal]:
    """呼叫 Gemini 2.5 Flash Structured Output 解析單一文本切塊。"""
    from google.genai import types

    last_error: Exception | None = None
    for attempt in range(max_retries + 1):
        try:
            response = client.models.generate_content(
                model=model_name,
                contents=f"以下是網頁內容，請依規則萃取所有純機票／計畫機票：\n\n{chunk}",
                config=types.GenerateContentConfig(
                    system_instruction=system_prompt,
                    response_mime_type="application/json",
                    response_schema=ExtractionBatch,
                    temperature=0.1,
                ),
            )

            parsed = getattr(response, "parsed", None)
            if isinstance(parsed, ExtractionBatch):
                return parsed.deals
            if isinstance(parsed, dict):
                return ExtractionBatch.model_validate(parsed).deals

            raw_text = (getattr(response, "text", None) or "").strip()
            if not raw_text:
                return []
            return ExtractionBatch.model_validate_json(raw_text).deals
        except Exception as exc:
            last_error = exc
            if attempt < max_retries and _is_retryable_gemini_error(exc):
                backoff = 2 ** (attempt + 1)
                logger.warning("Gemini 暫時性錯誤，%ds 後重試：%s", backoff, exc)
                time.sleep(backoff)
                continue
            raise

    if last_error is not None:
        raise last_error
    return []


def extract_deals_for_source(
    fetch_result: FetchResult,
    source: SourceConfig,
    today_str: str,
    api_key: str | None = None,
    model_name: str | None = None,
) -> tuple[list[dict[str, Any]], SourceStatus, str | None]:
    """將單一來源所有切塊送入 Gemini 進行結構化萃取與確定性後處理。

    回傳：(正規化機票字典清單, 狀態 'ok'/'partial'/'error', 錯誤訊息)
    """
    if fetch_result.status == "error":
        return [], "error", fetch_result.error_message

    if not fetch_result.chunks:
        return [], "error", "網頁未擷取到可送入 AI 解析的有效內容。"

    resolved_key = api_key or os.getenv("GEMINI_API_KEY", "").strip()
    if not resolved_key:
        return [], "error", "缺少 GEMINI_API_KEY 環境變數，無法呼叫 Gemini 解析。"

    resolved_model = model_name or os.getenv("GEMINI_MODEL", DEFAULT_GEMINI_MODEL).strip() or DEFAULT_GEMINI_MODEL

    from google import genai

    client = genai.Client(api_key=resolved_key)
    system_prompt = build_system_prompt(today_str, source)

    normalized_deals: list[dict[str, Any]] = []
    chunk_errors: list[str] = []
    succeeded_chunks = 0

    for idx, chunk in enumerate(fetch_result.chunks, start=1):
        try:
            raw_deals = _call_gemini_chunk(
                client=client,
                model_name=resolved_model,
                system_prompt=system_prompt,
                chunk=chunk,
            )
            succeeded_chunks += 1
            for item in raw_deals:
                normalized = normalize_extracted_deal(item, fallback_url=source.url)
                if normalized is not None:
                    normalized_deals.append(normalized)
            logger.info(
                "[%s] Gemini 切塊 %d/%d 完成，取得 %d 筆有效機票",
                source.id,
                idx,
                len(fetch_result.chunks),
                len(raw_deals),
            )
        except Exception as exc:
            err_msg = f"切塊 {idx} 解析失敗：{exc}"
            chunk_errors.append(err_msg)
            logger.warning("[%s] %s", source.id, err_msg)

    if succeeded_chunks == 0:
        return [], "error", "；".join(chunk_errors) or "所有切塊皆解析失敗。"

    if chunk_errors:
        return normalized_deals, "partial", "；".join(chunk_errors)

    return normalized_deals, "ok", None
