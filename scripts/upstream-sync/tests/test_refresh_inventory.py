import importlib.util
import unittest
from pathlib import Path

SCRIPT = Path(__file__).resolve().parents[1] / "refresh_inventory.py"
spec = importlib.util.spec_from_file_location("refresh_inventory", SCRIPT)
module = importlib.util.module_from_spec(spec)
assert spec and spec.loader
spec.loader.exec_module(module)


class InventoryTests(unittest.TestCase):
    def test_path_delta_classifies_add_modify_delete(self):
        base = {"same.txt": "a", "changed.txt": "b", "removed.txt": "c"}
        head = {"same.txt": "a", "changed.txt": "d", "added.txt": "e"}
        rows = module.path_delta(base, head)
        self.assertEqual(
            [(r["status"], r["path"]) for r in rows],
            [("ADDED", "added.txt"), ("MODIFIED", "changed.txt"), ("DELETED", "removed.txt")],
        )

    def test_overlap_preserves_human_decision_by_path(self):
        upstream = [
            {"status": "MODIFIED", "path": "shared.txt", "base_blob": "a", "head_blob": "b"},
        ]
        qaspa = [
            {"status": "MODIFIED", "path": "shared.txt", "base_blob": "a", "head_blob": "c"},
        ]
        prior = {
            "shared.txt": {
                "review_status": "REVIEWED_SOURCE",
                "disposition": "ADAPT",
                "evidence": "reviewed with tests",
                "reviewed_at": "2026-12-05",
            }
        }
        rows = module.overlap_delta(upstream, qaspa, prior)
        self.assertEqual(len(rows), 1)
        self.assertEqual(rows[0]["qaspa_blob"], "c")
        self.assertEqual(rows[0]["disposition"], "ADAPT")
        self.assertEqual(rows[0]["review_status"], "REVIEWED_SOURCE")

    def test_new_overlap_is_review_required(self):
        upstream = [
            {"status": "ADDED", "path": "new.txt", "base_blob": "-", "head_blob": "b"},
        ]
        qaspa = [
            {"status": "ADDED", "path": "new.txt", "base_blob": "-", "head_blob": "c"},
        ]
        rows = module.overlap_delta(upstream, qaspa, {})
        self.assertEqual(rows[0]["review_status"], "NOT_REVIEWED")
        self.assertEqual(rows[0]["disposition"], "REVIEW_REQUIRED")


if __name__ == "__main__":
    unittest.main()
