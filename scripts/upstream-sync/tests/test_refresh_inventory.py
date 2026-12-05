import importlib.util
import json
import subprocess
import tempfile
import unittest
from pathlib import Path

SCRIPT = Path(__file__).resolve().parents[1] / "refresh_inventory.py"
spec = importlib.util.spec_from_file_location("refresh_inventory", SCRIPT)
module = importlib.util.module_from_spec(spec)
assert spec and spec.loader
spec.loader.exec_module(module)


def run_git(repo: Path, *args: str) -> str:
    return subprocess.check_output(["git", "-C", str(repo), *args], text=True).strip()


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

    def test_upstream_ancestry_is_not_double_counted_as_qaspa_only(self):
        with tempfile.TemporaryDirectory() as tmp:
            repo = Path(tmp)
            run_git(repo, "init", "-b", "main")
            run_git(repo, "config", "user.name", "Sync Inventory Test")
            run_git(repo, "config", "user.email", "sync-inventory@example.invalid")

            (repo / "base.txt").write_text("base\n", encoding="utf-8")
            run_git(repo, "add", "base.txt")
            run_git(repo, "commit", "-m", "base")
            base = run_git(repo, "rev-parse", "HEAD")

            run_git(repo, "checkout", "-b", "upstream")
            (repo / "upstream.txt").write_text("upstream\n", encoding="utf-8")
            run_git(repo, "add", "upstream.txt")
            run_git(repo, "commit", "-m", "upstream change")
            upstream_commit = run_git(repo, "rev-parse", "HEAD")

            run_git(repo, "checkout", "-b", "qaspa", base)
            (repo / "qaspa.txt").write_text("qaspa\n", encoding="utf-8")
            run_git(repo, "add", "qaspa.txt")
            run_git(repo, "commit", "-m", "Qaspa change")
            qaspa_commit = run_git(repo, "rev-parse", "HEAD")
            run_git(repo, "merge", "--no-ff", "upstream", "-m", "merge upstream")
            qaspa_head = run_git(repo, "rev-parse", "HEAD")

            self.assertEqual(module.rev_list(repo, upstream, base), [upstream_commit])
            qaspa_only = module.rev_list(repo, qaspa_head, base, upstream)
            self.assertEqual(set(qaspa_only), {qaspa_commit, qaspa_head})

            metadata = module.commit_metadata(repo, qaspa_head)
            self.assertEqual(metadata["merge"], "true")
            self.assertEqual(json.loads(metadata["changed_path_list"]), ["qaspa.txt", "upstream.txt"])

    def test_unresolved_review_required_prefix_fails(self):
        self.assertTrue(module.needs_review("REVIEWED_SOURCE", "REVIEW_REQUIRED_PARENT_DIFF", "evidence", "reviewer"))
        self.assertTrue(module.needs_review("NOT_REVIEWED", "DEFER", "evidence", "reviewer"))

    def test_explicit_defer_with_evidence_is_a_decision(self):
        self.assertFalse(module.needs_review("REVIEWED_SOURCE", "DEFER_UNTIL_OWNER_PROTOCOL_CHOICE", "owner choice documented", "source-review"))


    def test_non_overlap_review_validates_one_sided_path_and_blob_evidence(self):
        rows = [{
            "path": "upstream-only.txt",
            "classification": "UPSTREAM_ONLY_DELTA",
            "common_base_sha": "base-blob",
            "upstream_head_sha": "upstream-blob",
            "qaspa_head_sha": "base-blob",
            "review_status": "REVIEWED_SOURCE",
            "disposition": "PORT",
            "evidence": "source reviewed",
        }]
        problems = module.validate_non_overlap_review(
            rows,
            [{"path": "upstream-only.txt"}],
            [],
            {"upstream-only.txt": "base-blob"},
            {"upstream-only.txt": "upstream-blob"},
            {"upstream-only.txt": "base-blob"},
        )
        self.assertEqual(problems, [])

    def test_non_overlap_review_rejects_overlap_and_stale_blob(self):
        rows = [{
            "path": "shared.txt",
            "classification": "QASPA_ONLY_DELTA",
            "common_base_sha": "base",
            "upstream_head_sha": "upstream",
            "qaspa_head_sha": "qaspa",
            "review_status": "REVIEWED_SOURCE",
            "disposition": "KEEP_QASPA",
            "evidence": "source reviewed",
        }]
        problems = module.validate_non_overlap_review(
            rows,
            [{"path": "shared.txt"}],
            [{"path": "shared.txt"}],
            {"shared.txt": "base"},
            {"shared.txt": "upstream"},
            {"shared.txt": "qaspa"},
        )
        self.assertTrue(any("actually an overlap" in problem for problem in problems))

        one_sided = [{
            "path": "upstream-only.txt",
            "classification": "UPSTREAM_ONLY_DELTA",
            "common_base_sha": "stale-base",
            "upstream_head_sha": "upstream-blob",
            "qaspa_head_sha": "stale-base",
            "review_status": "REVIEWED_SOURCE",
            "disposition": "ADAPT",
            "evidence": "source reviewed",
        }]
        stale_problems = module.validate_non_overlap_review(
            one_sided,
            [{"path": "upstream-only.txt"}],
            [],
            {"upstream-only.txt": "actual-base"},
            {"upstream-only.txt": "upstream-blob"},
            {"upstream-only.txt": "actual-base"},
        )
        self.assertTrue(any("common_base_sha mismatch" in problem for problem in stale_problems))

    def test_non_overlap_review_supports_explicit_absent_blobs(self):
        rows = [{
            "path": "qaspa-added.txt",
            "classification": "QASPA_ONLY_DELTA",
            "common_base_sha": "ABSENT",
            "upstream_head_sha": "ABSENT",
            "qaspa_head_sha": "qaspa-blob",
            "review_status": "REVIEWED_SOURCE",
            "disposition": "KEEP_QASPA",
            "evidence": "source reviewed",
        }]
        problems = module.validate_non_overlap_review(
            rows,
            [],
            [{"path": "qaspa-added.txt"}],
            {},
            {},
            {"qaspa-added.txt": "qaspa-blob"},
        )
        self.assertEqual(problems, [])


    def test_dependency_review_accepts_complete_upstream_decision(self):
        rows = [{
            "upstream_commit": "upstream-sha",
            "crate": "h2",
            "upstream_before": "0.4.6",
            "upstream_after": "0.4.21",
            "qaspa_current": "0.4.13",
            "decision": "ADAPT_HTTP2",
            "reason": "reviewed",
            "required_validation": "gRPC tests",
        }]
        self.assertEqual(
            module.validate_dependency_review(rows, {"upstream-sha"}),
            [],
        )

    def test_dependency_review_rejects_missing_fields_and_unknown_commit(self):
        rows = [{
            "upstream_commit": "not-upstream",
            "crate": "h2",
            "upstream_before": "0.4.6",
            "upstream_after": "0.4.21",
            "qaspa_current": "0.4.13",
            "decision": "ADAPT_HTTP2",
            "reason": "reviewed",
            "required_validation": "gRPC tests",
        }]
        problems = module.validate_dependency_review(rows, {"upstream-sha"})
        self.assertTrue(any("non-inventoried upstream commit" in p for p in problems))
        rows[0]["required_validation"] = ""
        missing = module.validate_dependency_review(rows, {"upstream-sha"})
        self.assertTrue(any("missing fields" in p for p in missing))


if __name__ == "__main__":
    unittest.main()
