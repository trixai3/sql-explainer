import importlib.util
import json
import subprocess
import sys
import tempfile
import unittest
from pathlib import Path


ROOT = Path(__file__).resolve().parents[1]
SKILL_ROOT = ROOT / ".agents" / "skills" / "sql-explainer"
SCRIPT_PATH = SKILL_ROOT / "scripts" / "render_sql_explainer.py"
FIXTURES = ROOT / "tests" / "fixtures"


def load_module():
    spec = importlib.util.spec_from_file_location("render_sql_explainer", SCRIPT_PATH)
    module = importlib.util.module_from_spec(spec)
    assert spec.loader is not None
    spec.loader.exec_module(module)
    return module


class RenderSqlExplainerTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.renderer = load_module()

    def load_fixture(self, name):
        with (FIXTURES / name).open("r", encoding="utf-8") as handle:
            return json.load(handle)

    def test_render_html_embeds_assets_and_metadata(self):
        analysis = self.renderer.normalize_analysis(self.load_fixture("basic_analysis.json"))

        html = self.renderer.render_html(analysis)

        self.assertIn("<title>Customer Spend Pipeline</title>", html)
        self.assertIn('id="analysis-data"', html)
        self.assertIn("https://unpkg.com/cytoscape@3/dist/cytoscape.min.js", html)
        self.assertIn("Ranks customers by completed-order lifetime spend", html)
        self.assertIn("SELECT * FROM orders WHERE status = 'completed'", html)
        self.assertIn("node-legend", html)
        self.assertNotIn("__INLINE_CSS__", html)
        self.assertNotIn("__INLINE_JS__", html)
        self.assertNotIn("__ANALYSIS_JSON__", html)

    def test_render_html_escapes_title_and_script_terminators(self):
        analysis = {
            "metadata": {
                "title": 'Revenue <Stage> & "Risk"',
                "summary": "Checks escaping in the HTML shell",
            },
            "nodes": [
                {
                    "id": "dangerous",
                    "label": "dangerous",
                    "type": "transform_cte",
                    "lane": "data",
                    "what": "Carries a script-like payload",
                    "why": "Ensures JSON is safely embedded",
                    "sql": "SELECT '</script>' AS dangerous_value",
                    "risks": [],
                }
            ],
            "edges": [],
        }

        html = self.renderer.render_html(self.renderer.normalize_analysis(analysis))

        self.assertIn("<title>Revenue &lt;Stage&gt; &amp; &quot;Risk&quot;</title>", html)
        self.assertIn("<\\/script>", html)
        self.assertNotIn("</script>' AS dangerous_value", html)

    def test_ops_fixture_preserves_ops_lane_payload(self):
        analysis = self.renderer.normalize_analysis(self.load_fixture("ops_analysis.json"))

        html = self.renderer.render_html(analysis)

        self.assertIn('"lane": "ops"', html)
        self.assertIn('id="ops-toggle"', html)
        self.assertIn("Refresh Daily Customer Summary", html)
        self.assertIn("No idempotency guard", html)

    def test_cli_writes_output_file_from_fixture(self):
        fixture = FIXTURES / "basic_analysis.json"
        with tempfile.TemporaryDirectory() as tmpdir:
            output_path = Path(tmpdir) / "rendered.html"
            proc = subprocess.run(
                [sys.executable, str(SCRIPT_PATH), "--input", str(fixture), "--output", str(output_path)],
                capture_output=True,
                text=True,
                check=True,
                cwd=ROOT,
            )

            self.assertEqual(proc.stdout.strip(), str(output_path.resolve()))
            self.assertTrue(output_path.exists())
            html = output_path.read_text(encoding="utf-8")
            self.assertIn("Customer Spend Pipeline", html)
            self.assertIn('"nodeCount": 4', html)
            self.assertIn('"riskCount": 1', html)

    def test_cli_generates_default_timestamped_name(self):
        fixture = FIXTURES / "basic_analysis.json"
        with tempfile.TemporaryDirectory() as tmpdir:
            proc = subprocess.run(
                [sys.executable, str(SCRIPT_PATH), "--input", str(fixture)],
                capture_output=True,
                text=True,
                check=True,
                cwd=tmpdir,
            )

            output_path = Path(proc.stdout.strip())
            self.assertTrue(output_path.exists())
            self.assertEqual(output_path.parent.resolve(), Path(tmpdir).resolve())
            self.assertRegex(output_path.name, r"^sql_explain_\d{8}_\d{6}\.html$")


if __name__ == "__main__":
    unittest.main()
