"""Execute the analysis notebooks in order to refresh docs/data.

Usage:
    python scripts/run_notebooks.py            # run without touching the notebook files
    python scripts/run_notebooks.py --inplace  # also save cell outputs into the notebooks
"""
import argparse
import subprocess
import sys
import tempfile
import time
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
NOTEBOOKS = [
    "01_anomaly_detection.ipynb",
    "02_stock_clustering.ipynb",
    "03_similarity_universe.ipynb",
]


def run(nb: Path, inplace: bool, out_dir: str) -> None:
    cmd = [sys.executable, "-m", "jupyter", "nbconvert", "--to", "notebook", "--execute",
           "--ExecutePreprocessor.timeout=1800", str(nb)]
    cmd += ["--inplace"] if inplace else ["--output-dir", out_dir]
    subprocess.run(cmd, check=True)


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__.splitlines()[0])
    parser.add_argument("--inplace", action="store_true", help="save outputs into the notebooks")
    args = parser.parse_args()

    with tempfile.TemporaryDirectory() as tmp:
        for name in NOTEBOOKS:
            started = time.time()
            print(f"[run] {name}", flush=True)
            try:
                run(ROOT / "notebooks" / name, args.inplace, tmp)
            except subprocess.CalledProcessError:
                print(f"[fail] {name}", file=sys.stderr)
                return 1
            print(f"[done] {name} ({time.time() - started:.0f}s)")
    return 0


if __name__ == "__main__":
    sys.exit(main())
