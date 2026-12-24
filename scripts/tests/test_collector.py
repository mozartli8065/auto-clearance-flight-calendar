"""Phase 2 自動蒐集引擎純邏輯單元測試（無需網路或 GEMINI_API_KEY）。"""

from __future__ import annotations

import sys
from datetime import datetime, timedelta
from pathlib import Path

import yaml

SCRIPT_DIR = Path(__file__).resolve().parent.parent
PROJECT_ROOT = SCRIPT_DIR.parent
if str(SCRIPT_DIR) not in sys.path:
    sys.path.insert(0, str(SCRIPT_DIR))

from collector.extractor import ExtractedFlightDeal, normalize_extracted_deal
from collector.fetcher import chunk_text, html_to_linked_text
from collector.models import AlertRule, SourceConfig, TAIPEI_TZ
from collector.notifier import find_alert_matches, format_alert_messages, load_alert_rules
from collector.processor import SourceHealthInput, compute_deal_id, process_collection


def test_configs_are_valid() -> None:
    sources_raw = yaml.safe_load((PROJECT_ROOT / "config" / "sources.yaml").read_text(encoding="utf-8"))
    sources = [SourceConfig.model_validate(item) for item in sources_raw["sources"]]
    assert len(sources) == 4
    assert {s.id for s in sources} == {
        "kkday_planned",
        "ezfly_clearance",
        "startravel_onsale",
        "lion_planned",
    }

    rules = load_alert_rules(PROJECT_ROOT / "config" / "alerts.yaml")
    assert len(rules) == 5
    assert any(r.destination == "東京" and r.max_price == 8000 for r in rules)
    assert any(r.region == "se_asia" and r.max_price == 7000 for r in rules)


def test_html_to_linked_text_strips_noise_and_resolves_urls() -> None:
    sample_html = """
    <html>
      <head><style>.x { color: red; }</style><script>console.log(1)</script></head>
      <body>
        <header><nav><a href="/home">首頁導覽</a></nav></header>
        <main>
          <div style="display:none"><a href="/hidden">隱藏元素</a></div>
          <article>
            <a href="/detail/123">東京5日計畫票 7999</a>
            <p>早去晚回 含20kg托運</p>
            <a href="javascript:void(0)">立即查看</a>
          </article>
        </main>
        <footer>版權所有</footer>
      </body>
    </html>
    """
    text, link_count = html_to_linked_text(sample_html, "https://travel.example.com/list")
    assert "首頁導覽" not in text
    assert "版權所有" not in text
    assert "隱藏元素" not in text
    assert "console.log" not in text
    assert "[東京5日計畫票 7999](https://travel.example.com/detail/123)" in text
    assert "早去晚回 含20kg托運" in text
    assert "javascript:void" not in text
    assert link_count == 1


def test_chunk_text_respects_boundaries_and_limits() -> None:
    lines = [f"商品線 {i:03d} 東京清倉機票 NT$7999" for i in range(40)]
    full = "\n".join(lines)
    chunks = chunk_text(full, max_chars=200, max_chunks=2)
    assert len(chunks) == 2
    assert all(len(c) <= 200 for c in chunks)
    # 確認切塊沒有把單行腰斬
    for line in chunks[0].splitlines():
        assert line in lines


def test_normalize_extracted_deal_aliases_dates_and_guards() -> None:
    raw = ExtractedFlightDeal(
        depart_date="2027-01-15",
        return_date=None,
        days=5,
        origin="桃園(TPE)",
        destination="成田機場",
        region="other",
        airline="酷航",
        price=6999,
        source_url="/invalid-relative-path",
        note="含稅",
    )
    normalized = normalize_extracted_deal(raw, fallback_url="https://example.com/list")
    assert normalized is not None
    assert normalized["destination"] == "東京"
    assert normalized["region"] == "japan"
    assert normalized["return_date"] == "2027-01-19"
    assert normalized["source_url"] == "https://example.com/list"

    # 過濾明顯異常的訂金或錯誤價格
    deposit_like = raw.model_copy(update={"price": 500})
    assert normalize_extracted_deal(deposit_like, fallback_url="https://example.com/list") is None


def test_process_collection_dedupe_price_drop_fallback_and_expiry() -> None:
    now1 = datetime(2026, 12, 24, 10, 0, 0, tzinfo=TAIPEI_TZ)
    src_a = SourceConfig(id="src_a", name="來源A", url="https://a.example.com")
    src_b = SourceConfig(id="src_b", name="來源B", url="https://b.example.com")

    # 第一輪：同來源內有重複 id（保留較低價 8500）、並混入一筆已過期機票
    run1 = process_collection(
        sources=[src_a, src_b],
        extracted_by_source={
            "src_a": [
                {
                    "depart_date": "2027-01-10",
                    "return_date": "2027-01-14",
                    "days": 5,
                    "origin": "桃園(TPE)",
                    "destination": "東京",
                    "region": "japan",
                    "airline": "酷航",
                    "price": 9200,
                    "baggage": "含20kg托運",
                    "source_url": "https://a.example.com/1",
                },
                {
                    "depart_date": "2027-01-10",
                    "return_date": None,
                    "days": 5,
                    "origin": "桃園(TPE)",
                    "destination": "東京",
                    "region": "japan",
                    "airline": "酷航",
                    "price": 8500,
                    "source_url": "https://a.example.com/2",
                },
                {
                    "depart_date": "2026-12-20",
                    "days": 4,
                    "origin": "桃園(TPE)",
                    "destination": "沖繩",
                    "region": "japan",
                    "airline": "台灣虎航",
                    "price": 4999,
                    "source_url": "https://a.example.com/expired",
                },
            ],
            "src_b": [
                {
                    "depart_date": "2027-01-18",
                    "days": 4,
                    "origin": "桃園(TPE)",
                    "destination": "首爾",
                    "region": "korea",
                    "airline": "濟州航空",
                    "price": 6200,
                    "source_url": "https://b.example.com/icn",
                }
            ],
        },
        health_inputs={
            "src_a": SourceHealthInput(status="ok"),
            "src_b": SourceHealthInput(status="ok"),
        },
        previous_payload=None,
        now=now1,
    )

    assert run1.stats["total_deals"] == 2
    tokyo_id = compute_deal_id("src_a", "2027-01-10", "東京", "酷航", 5)
    tokyo = next(d for d in run1.payload.deals if d.id == tokyo_id)
    assert tokyo.price == 8500
    assert tokyo.baggage == "含20kg托運"
    assert tokyo.is_new is True
    assert tokyo_id in run1.brand_new_ids

    # 確認 camelCase 輸出對齊前端 TypeScript 介面
    dumped = run1.payload.to_json_dict()
    assert "lastSyncedAt" in dumped
    assert "departDate" in dumped["deals"][0]
    assert "sourceId" in dumped["deals"][0]
    assert "isNew" in dumped["deals"][0]
    assert "dealCount" in dumped["sources"][0]

    # 第二輪（6 小時後）：src_a 東京降價至 7500，src_b 抓取 error → 應沿用 24h 內舊票
    now2 = now1 + timedelta(hours=6)
    run2 = process_collection(
        sources=[src_a, src_b],
        extracted_by_source={
            "src_a": [
                {
                    "depart_date": "2027-01-10",
                    "return_date": "2027-01-14",
                    "days": 5,
                    "origin": "桃園(TPE)",
                    "destination": "東京",
                    "region": "japan",
                    "airline": "酷航",
                    "price": 7500,
                    "source_url": "https://a.example.com/2",
                }
            ],
            "src_b": [],
        },
        health_inputs={
            "src_a": SourceHealthInput(status="ok"),
            "src_b": SourceHealthInput(status="error", error_message="連線逾時"),
        },
        previous_payload=run1.payload,
        now=now2,
    )
    assert run2.stats["total_deals"] == 2
    assert run2.stats["fallback_kept"] == 1
    assert tokyo_id in run2.newly_dropped_ids
    tokyo2 = next(d for d in run2.payload.deals if d.id == tokyo_id)
    assert tokyo2.previous_price == 8500
    assert tokyo2.price == 7500

    # 推播比對：只應命中新降價的東京，不重複轟炸舊的首爾票
    rules = [
        AlertRule(destination="東京", max_price=8000),
        AlertRule(destination="首爾", max_price=6500),
    ]
    matches = find_alert_matches(
        run2.payload.deals,
        rules,
        brand_new_ids=run2.brand_new_ids,
        newly_dropped_ids=run2.newly_dropped_ids,
    )
    assert len(matches) == 1
    assert matches[0][0].id == tokyo_id
    messages = format_alert_messages(matches, run2.newly_dropped_ids)
    assert "東京" in messages[0]
    assert "降價" in messages[0]

    # 第三輪（30 小時後）：src_b 持續 error，舊票超過 24 小時應被清理不再沿用
    now3 = now1 + timedelta(hours=30)
    run3 = process_collection(
        sources=[src_a, src_b],
        extracted_by_source={
            "src_a": [
                {
                    "depart_date": "2027-01-10",
                    "return_date": "2027-01-14",
                    "days": 5,
                    "origin": "桃園(TPE)",
                    "destination": "東京",
                    "region": "japan",
                    "airline": "酷航",
                    "price": 7500,
                    "source_url": "https://a.example.com/2",
                }
            ],
            "src_b": [],
        },
        health_inputs={
            "src_a": SourceHealthInput(status="ok"),
            "src_b": SourceHealthInput(status="error", error_message="持續逾時"),
        },
        previous_payload=run2.payload,
        now=now3,
    )
    assert run3.stats["total_deals"] == 1
    assert run3.stats["fallback_kept"] == 0
    assert tokyo_id not in run3.newly_dropped_ids
    tokyo3 = run3.payload.deals[0]
    assert tokyo3.is_new is False
    assert tokyo3.previous_price == 8500
