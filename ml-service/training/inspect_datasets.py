"""Download and inspect the Hugging Face datasets for Resume Intelligence."""

from pathlib import Path
from datasets import load_dataset
import pandas as pd


DATA_DIR = Path(__file__).resolve().parent.parent / "data"
DATA_DIR.mkdir(parents=True, exist_ok=True)


def inspect_job_resume_fit() -> None:
    print("=" * 72)
    print("Loading Dataset A: batuhanmtl/job_resume_fit")
    ds = load_dataset("batuhanmtl/job_resume_fit")
    print("Splits:", list(ds.keys()))

    for split_name, split_ds in ds.items():
        df = split_ds.to_pandas()
        out_path = DATA_DIR / f"resume_job_fit_{split_name}.csv"
        df.to_csv(out_path, index=False)
        print(f"\nSplit '{split_name}': shape={df.shape}, saved to {out_path}")
        print("Columns:", list(df.columns))
        print("Dtypes:\n", df.dtypes)
        print("Null counts:\n", df.isnull().sum())
        print("\nHead(2):")
        for col in df.columns:
            val = str(df[col].iloc[0])
            print(f"  {col}: {val[:160]!r}")

        # Check unique counts for text/category columns
        for col in df.columns:
            if df[col].dtype == object or str(df[col].dtype) == "string":
                print(f"  nunique({col}) = {df[col].nunique()}")

        if "ai_match_score" in df.columns:
            print("\nai_match_score summary:")
            print(df["ai_match_score"].describe())


def inspect_resume_dataset() -> None:
    print("\n" + "=" * 72)
    print("Attempting to load Dataset B: C0ldSmi1e/resume-dataset")
    try:
        ds = load_dataset("C0ldSmi1e/resume-dataset")
        print("Splits:", list(ds.keys()))
        for split_name, split_ds in ds.items():
            df = split_ds.to_pandas()
            out_path = DATA_DIR / f"resume_dataset_{split_name}.csv"
            df.to_csv(out_path, index=False)
            print(f"Split '{split_name}': shape={df.shape}, saved to {out_path}")
            print("Columns:", list(df.columns))
    except Exception as exc:
        print(f"Could not load C0ldSmi1e/resume-dataset (may require HF login/approval): {exc}")


if __name__ == "__main__":
    inspect_job_resume_fit()
    inspect_resume_dataset()
