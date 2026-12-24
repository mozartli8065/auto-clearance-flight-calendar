#!/usr/bin/env python3
"""全自動清倉機票蒐集引擎主進入點。

使用範例：
  # 本機單次抓取並覆寫 public/data/flights.json（立刻在本地前端看到真實資料）
  python scripts/run_collector.py --local

  # 僅測試單一來源且不寫入檔案
  python scripts/run_collector.py --only-source kkday_planned --dry-run

  # 雲端排程模式：抓取完成後 POST 推送到 Cloudflare Pages Functions SYNC_ENDPOINT
  python scripts/run_collector.py --push
"""

from __future__ import annotations

import argparse
import logging
import os
import sys
from pathlib import Path
from typing import Any

import httpx
import yaml

# 確保不論從專案根目錄或 scripts/ 目錄執行，都能正確匯入 collector 套件
SCRIPT_DIR = Path(__file__).resolve().parent
PROJECT_ROOT = SCRIPT_DIR.parent
if str(SCRIPT_DIR) not in sys.path:
    sys.path.insert(0, str(SCRIPT_DIR))

from collector.extractor import extract_deals_for_source
from collector.fetcher import fetch_all_sources
from collector.models import FlightPayload, SourceConfig, now_taipei, today_taipei_str
from collector.notifier import find_alert_matches, load_alert_rules, send_notifications
from collector.processor import SourceHealthInput, process_collection

logger = logging.getLogger("run_collector")

DEFAULT_SOURCES_PATH = PROJECT_ROOT / "config" / "sources.yaml"
DEFAULT_ALERTS_PATH = PROJECT_ROOT / "config" / "alerts.yaml"
DEFAULT_OUTPUT_PATH = PROJECT_ROOT / "public" / "data" / "flights.json"


def _load_dotenv_if_available() -> None:
    env_path = PROJECT_ROOT / ".env"
    if not env_path.exists():
        return
    try:
        from dotenv import load_dotenv

        load_dotenv(env_path)
        logger.debug("已載入環境變數檔：%s", env_path)
    except ImportError:
        logger.debug("未安裝 python-dotenv，略過自動載入 .env。")


def load_sources_config(path: Path) -> list[SourceConfig]:
    """讀取並驗證 config/sources.yaml。"""
    if not path.exists():
        raise FileNotFoundError(f"找不到來源設定檔：{path}")
    raw = yaml.safe_load(path.read_text(encoding="utf-8")) or {}
    items = raw.get("sources") or []
    return [SourceConfig.model_validate(item) for item in items]


def load_previous_local_payload(path: Path) -> FlightPayload | None:
    """讀取既有本地 JSON 快照以供歷史比價與容錯保留。"""
    if not path.exists():
        return None
    try:
        text = path.read_text(encoding="utf-8")
        return FlightPayload.model_validate_json(text)
    except Exception as exc:
        logger.warning("讀取既有本地快照 %s 失敗（將以空白歷史繼續）：%s", path, exc)
        return None


def _resolve_read_endpoint(sync_endpoint: str) -> str:
    explicit = os.getenv("FLIGHTS_READ_ENDPOINT", "").strip()
    if explicit:
        return explicit
    if sync_endpoint.endswith("/api/sync"):
        return sync_endpoint[: -len("/api/sync")] + "/api/flights"
    return ""


def load_previous_remote_payload(sync_endpoint: str) -> FlightPayload | None:
    """從遠端 /api/flights 讀取上一輪快照（失敗則以空白歷史繼續）。"""
    read_url = _resolve_read_endpoint(sync_endpoint)
    if not read_url:
        return None
    try:
        with httpx.Client(timeout=20.0) as client:
            res = client.get(read_url, headers={"Accept": "application/json"})
            if res.status_code != 200:
                logger.warning("讀取遠端歷史快照 HTTP %d：%s", res.status_code, read_url)
                return None
            return FlightPayload.model_validate(res.json())
    except Exception as exc:
        logger.warning("讀取遠端歷史快照失敗（將以空白歷史繼續）：%s", exc)
        return None


def push_payload_remote(payload: FlightPayload, sync_endpoint: str, sync_secret: str) -> None:
    """將最新快照 POST 推送至 Cloudflare Pages Functions /api/sync。"""
    body = payload.to_json_dict()
    with httpx.Client(timeout=30.0) as client:
        res = client.post(
            sync_endpoint,
            json=body,
            headers={
                "Content-Type": "application/json",
                "X-Sync-Secret": sync_secret,
            },
        )
        res.raise_for_status()
    logger.info("已成功推送 %d 筆機票至遠端：%s", len(payload.deals), sync_endpoint)


def save_payload_local(payload: FlightPayload, output_path: Path) -> None:
    """將最新快照寫入本地 JSON 檔案。"""
    output_path.parent.mkdir(parents=True, exist_ok=True)
    output_path.write_text(payload.to_json_str(indent=2) + "\n", encoding="utf-8")
    logger.info("已寫入 %d 筆機票至本地檔案：%s", len(payload.deals), output_path)


def parse_args(argv: list[str] | None = None) -> argparse.Namespace:
    parser = argparse.ArgumentParser(
        description="全自動個人清倉機票蒐集與 Gemini 2.5 Flash 解析引擎"
    )
    mode = parser.add_mutually_exclusive_group(required=True)
    mode.add_argument(
        "--local",
        action="store_true",
        help="本機模式：抓取並覆寫 public/data/flights.json",
    )
    mode.add_argument(
        "--push",
        action="store_true",
        help="雲端模式：抓取後推送至 SYNC_ENDPOINT（需設定 SYNC_SECRET）",
    )
    mode.add_argument(
        "--dry-run",
        action="store_true",
        help="預演模式：執行抓取、解析與比價摘要，不寫入檔案也不推送",
    )
    parser.add_argument(
        "--only-source",
        type=str,
        default=None,
        help="僅執行指定的 source id（方便單站除錯）",
    )
    parser.add_argument(
        "--skip-notify",
        action="store_true",
        help="略過 Telegram / Discord 低價推播",
    )
    parser.add_argument(
        "--sources-config",
        type=Path,
        default=DEFAULT_SOURCES_PATH,
        help="sources.yaml 路徑（預設 config/sources.yaml）",
    )
    parser.add_argument(
        "--alerts-config",
        type=Path,
        default=DEFAULT_ALERTS_PATH,
        help="alerts.yaml 路徑（預設 config/alerts.yaml）",
    )
    parser.add_argument(
        "--output",
        type=Path,
        default=DEFAULT_OUTPUT_PATH,
        help="--local 模式輸出 JSON 路徑（預設 public/data/flights.json）",
    )
    parser.add_argument(
        "--verbose",
        action="store_true",
        help="顯示詳細 debug 記錄",
    )
    return parser.parse_args(argv)


def main(argv: list[str] | None = None) -> int:
    args = parse_args(argv)
    logging.basicConfig(
        level=logging.DEBUG if args.verbose else logging.INFO,
        format="%(asctime)s [%(levelname)s] %(name)s: %(message)s",
        datefmt="%H:%M:%S",
    )
    _load_dotenv_if_available()

    sync_endpoint = os.getenv("SYNC_ENDPOINT", "").strip()
    sync_secret = os.getenv("SYNC_SECRET", "").strip()
    if args.push and (not sync_endpoint or not sync_secret):
        logger.error("--push 模式必須設定環境變數 SYNC_ENDPOINT 與 SYNC_SECRET。")
        return 2

    all_sources = load_sources_config(args.sources_config)
    if args.only_source:
        sources = [s for s in all_sources if s.id == args.only_source]
        if not sources:
            logger.error("在 %s 中找不到來源 id：%s", args.sources_config, args.only_source)
            return 2
        # 單站除錯時視為啟用
        sources = [s.model_copy(update={"enabled": True}) for s in sources]
    else:
        sources = [s for s in all_sources if s.enabled]

    if not sources:
        logger.warning("沒有已啟用的來源網站，結束執行。")
        return 0

    now = now_taipei()
    today_str = today_taipei_str(now)
    logger.info("啟動清倉機票蒐集引擎（台灣日期：%s，來源數：%d）", today_str, len(sources))

    # 1. 讀取歷史快照
    if args.push:
        previous_payload = load_previous_remote_payload(sync_endpoint)
    else:
        previous_payload = load_previous_local_payload(args.output)

    # 2. Playwright 抓取渲染網頁文字
    fetch_results = fetch_all_sources(sources)

    # 3. Gemini 2.5 Flash 結構化萃取
    extracted_by_source: dict[str, list[dict[str, Any]]] = {}
    health_inputs: dict[str, SourceHealthInput] = {}
    for source in sources:
        fetch_res = fetch_results[source.id]
        deals, status, err_msg = extract_deals_for_source(
            fetch_result=fetch_res,
            source=source,
            today_str=today_str,
        )
        extracted_by_source[source.id] = deals
        health_inputs[source.id] = SourceHealthInput(status=status, error_message=err_msg)

    # 4. 去重、歷史比價、容錯保留與過期清理
    result = process_collection(
        sources=sources,
        extracted_by_source=extracted_by_source,
        health_inputs=health_inputs,
        previous_payload=previous_payload,
        now=now,
    )

    stats = result.stats
    logger.info(
        "處理完成：總筆數=%d｜新上架=%d｜新降價=%d｜容錯沿用=%d｜來源狀態 ok=%d partial=%d error=%d",
        stats["total_deals"],
        stats["brand_new"],
        stats["newly_dropped"],
        stats["fallback_kept"],
        stats["sources_ok"],
        stats["sources_partial"],
        stats["sources_error"],
    )

    # 若所有來源全數失敗且有舊資料，仍保留狀態回報；非 dry-run 照常輸出讓監控面板能看到紅燈
    if args.local:
        save_payload_local(result.payload, args.output)
    elif args.push:
        push_payload_remote(result.payload, sync_endpoint, sync_secret)
    else:
        logger.info("--dry-run 模式：不寫入檔案也不推送至遠端。")

    # 5. 低價新票推播
    if not args.skip_notify and not args.dry_run:
        rules = load_alert_rules(args.alerts_config)
        matches = find_alert_matches(
            deals=result.payload.deals,
            rules=rules,
            brand_new_ids=result.brand_new_ids,
            newly_dropped_ids=result.newly_dropped_ids,
        )
        if matches:
            logger.info("命中 %d 筆低價推播條件，準備發送通知…", len(matches))
            send_notifications(matches, result.newly_dropped_ids)
        else:
            logger.info("本次無新上架或新降價機票命中推播條件。")

    # 若全部來源皆 error，回傳非 0 讓 CI 標示異常
    if stats["sources_ok"] == 0 and stats["sources_partial"] == 0:
        logger.error("所有來源皆抓取或解析失敗。")
        return 1

    return 0


if __name__ == "__main__":
    raise SystemExit(main())
