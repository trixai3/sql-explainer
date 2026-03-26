#!/usr/bin/env python3
"""Render SQL explainer analysis JSON into a single HTML artifact."""

from __future__ import annotations

import argparse
import json
import sys
from datetime import datetime
from pathlib import Path
from typing import Any


ROOT = Path(__file__).resolve().parents[1]
ASSETS_DIR = ROOT / "assets"
TEMPLATE_PATH = ASSETS_DIR / "sql_explainer_template.html"
CSS_PATH = ASSETS_DIR / "sql_explainer.css"
JS_PATH = ASSETS_DIR / "sql_explainer.js"


def parse_args() -> argparse.Namespace:
    parser = argparse.ArgumentParser(
        description="Render SQL explainer analysis JSON into a single HTML file."
    )
    parser.add_argument(
        "--input",
        default="-",
        help="Path to analysis JSON. Use '-' to read from stdin.",
    )
    parser.add_argument(
        "--output",
        help="Output HTML path. Defaults to sql_explain_<timestamp>.html in the current directory.",
    )
    return parser.parse_args()


def load_json(input_arg: str) -> dict[str, Any]:
    if input_arg == "-":
        return json.load(sys.stdin)

    with Path(input_arg).open("r", encoding="utf-8") as handle:
        return json.load(handle)


def normalize_analysis(raw: dict[str, Any]) -> dict[str, Any]:
    metadata = raw.get("metadata", {}) if isinstance(raw.get("metadata"), dict) else {}
    nodes = raw.get("nodes", []) if isinstance(raw.get("nodes"), list) else []
    edges = raw.get("edges", []) if isinstance(raw.get("edges"), list) else []

    risk_count = 0
    for node in nodes:
        risks = node.get("risks", [])
        if isinstance(risks, list):
            risk_count += len(risks)

    metadata.setdefault("title", "SQL Explainer")
    metadata.setdefault("summary", "Interactive SQL flow explainer")
    metadata["nodeCount"] = len(nodes)
    metadata["edgeCount"] = len(edges)
    metadata["riskCount"] = risk_count

    return {
        "metadata": metadata,
        "nodes": nodes,
        "edges": edges,
    }


def choose_output_path(output_arg: str | None) -> Path:
    if output_arg:
        return Path(output_arg).expanduser().resolve()

    timestamp = datetime.now().strftime("%Y%m%d_%H%M%S")
    return Path.cwd() / f"sql_explain_{timestamp}.html"


def escape_json_for_script(data: dict[str, Any]) -> str:
    text = json.dumps(data, ensure_ascii=False)
    return text.replace("</", "<\\/")


def render_html(analysis: dict[str, Any]) -> str:
    template = TEMPLATE_PATH.read_text(encoding="utf-8")
    css = CSS_PATH.read_text(encoding="utf-8")
    js = JS_PATH.read_text(encoding="utf-8")
    json_blob = escape_json_for_script(analysis)

    title = str(analysis.get("metadata", {}).get("title") or "SQL Explainer")

    return (
        template.replace("__HTML_TITLE__", html_escape(title))
        .replace("__INLINE_CSS__", css)
        .replace("__INLINE_JS__", js)
        .replace("__ANALYSIS_JSON__", json_blob)
    )


def html_escape(text: str) -> str:
    return (
        text.replace("&", "&amp;")
        .replace("<", "&lt;")
        .replace(">", "&gt;")
        .replace('"', "&quot;")
        .replace("'", "&#39;")
    )


def main() -> int:
    args = parse_args()
    analysis = normalize_analysis(load_json(args.input))
    output_path = choose_output_path(args.output)
    output_path.parent.mkdir(parents=True, exist_ok=True)
    output_path.write_text(render_html(analysis), encoding="utf-8")
    print(output_path)
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
