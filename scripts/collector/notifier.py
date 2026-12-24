"""Telegram Bot / Discord Webhook 低價新票推播模組。"""

from __future__ import annotations

import logging
import os
from pathlib import Path

import httpx
import yaml

from .models import AlertRule, FlightDeal

logger = logging.getLogger(__name__)

DISCORD_MAX_CHARS = 1900
TELEGRAM_MAX_CHARS = 3900


def load_alert_rules(path: Path) -> list[AlertRule]:
    """讀取 config/alerts.yaml 推播門檻清單。"""
    if not path.exists():
        logger.warning("找不到推播設定檔 %s，將跳過推播比對。", path)
        return []
    raw = yaml.safe_load(path.read_text(encoding="utf-8")) or {}
    items = raw.get("rules") or []
    return [AlertRule.model_validate(item) for item in items]


def find_alert_matches(
    deals: list[FlightDeal],
    rules: list[AlertRule],
    brand_new_ids: set[str],
    newly_dropped_ids: set[str],
) -> list[tuple[FlightDeal, AlertRule]]:
    """找出本次「新上架」或「新降價」且命中低價規則之機票（每張票最多推播一次）。"""
    if not rules:
        return []

    candidate_ids = brand_new_ids | newly_dropped_ids
    if not candidate_ids:
        return []

    matches: list[tuple[FlightDeal, AlertRule]] = []
    for deal in deals:
        if deal.id not in candidate_ids:
            continue
        for rule in rules:
            if rule.matches(deal):
                matches.append((deal, rule))
                break

    # 依價格升冪排列，讓最划算的排在最上面
    matches.sort(key=lambda pair: (pair[0].price, pair[0].depart_date))
    return matches


def _split_blocks(header: str, blocks: list[str], max_chars: int) -> list[str]:
    messages: list[str] = []
    current = header
    for block in blocks:
        addition = f"\n\n{block}"
        if len(current) + len(addition) > max_chars and current != header:
            messages.append(current)
            current = f"{header}\n\n{block}"
        else:
            current = f"{current}{addition}"
    if current:
        messages.append(current)
    return messages


def format_alert_messages(
    matches: list[tuple[FlightDeal, AlertRule]],
    newly_dropped_ids: set[str],
    max_chars: int = DISCORD_MAX_CHARS,
) -> list[str]:
    """將命中機票格式化為繁體中文推播訊息，必要時自動分段。"""
    if not matches:
        return []

    header = f"🔥 清倉機票低價快報（共 {len(matches)} 筆命中門檻）"
    blocks: list[str] = []

    for deal, rule in matches:
        tag = "📉 降價" if deal.id in newly_dropped_ids else "✨ 新上架"
        days_text = f"（{deal.days}天）" if deal.days else ""
        drop_text = ""
        if deal.previous_price and deal.previous_price > deal.price:
            diff = deal.previous_price - deal.price
            drop_text = f"（原價 NT${deal.previous_price:,}，省 NT${diff:,}）"
        block_lines = [
            f"{tag}｜{deal.destination}{days_text} NT${deal.price:,}{drop_text}",
            f"📅 出發：{deal.depart_date}｜✈️ {deal.airline}｜來源：{deal.source_name}",
            f"🎯 命中：{rule.describe()}",
            f"🔗 {deal.source_url}",
        ]
        blocks.append("\n".join(block_lines))

    return _split_blocks(header, blocks, max_chars=max_chars)


def _send_telegram(messages: list[str], token: str, chat_id: str) -> bool:
    url = f"https://api.telegram.org/bot{token}/sendMessage"
    all_ok = True
    with httpx.Client(timeout=15.0) as client:
        for text in messages:
            try:
                res = client.post(
                    url,
                    json={
                        "chat_id": chat_id,
                        "text": text,
                        "disable_web_page_preview": True,
                    },
                )
                if res.status_code >= 400:
                    logger.warning("Telegram 推播失敗 HTTP %d：%s", res.status_code, res.text[:200])
                    all_ok = False
            except Exception as exc:
                logger.warning("Telegram 推播例外：%s", exc)
                all_ok = False
    return all_ok


def _send_discord(messages: list[str], webhook_url: str) -> bool:
    all_ok = True
    with httpx.Client(timeout=15.0) as client:
        for text in messages:
            try:
                res = client.post(webhook_url, json={"content": text})
                if res.status_code >= 400:
                    logger.warning("Discord 推播失敗 HTTP %d：%s", res.status_code, res.text[:200])
                    all_ok = False
            except Exception as exc:
                logger.warning("Discord 推播例外：%s", exc)
                all_ok = False
    return all_ok


def send_notifications(
    matches: list[tuple[FlightDeal, AlertRule]],
    newly_dropped_ids: set[str],
) -> dict[str, bool]:
    """發送 Telegram / Discord 通知；未設定環境變數時靜默跳過。"""
    results: dict[str, bool] = {}
    if not matches:
        return results

    tg_token = os.getenv("TELEGRAM_BOT_TOKEN", "").strip()
    tg_chat_id = os.getenv("TELEGRAM_CHAT_ID", "").strip()
    if tg_token and tg_chat_id:
        tg_messages = format_alert_messages(matches, newly_dropped_ids, max_chars=TELEGRAM_MAX_CHARS)
        results["telegram"] = _send_telegram(tg_messages, tg_token, tg_chat_id)
        logger.info("Telegram 推播結果：%s", "成功" if results["telegram"] else "失敗")

    discord_url = os.getenv("DISCORD_WEBHOOK_URL", "").strip()
    if discord_url:
        dc_messages = format_alert_messages(matches, newly_dropped_ids, max_chars=DISCORD_MAX_CHARS)
        results["discord"] = _send_discord(dc_messages, discord_url)
        logger.info("Discord 推播結果：%s", "成功" if results["discord"] else "失敗")

    return results
