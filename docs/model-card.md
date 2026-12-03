# Model Card: `resume-match-v1`

## Overview

`resume-match-v1` is an XGBoost regression model trained to estimate resume–job alignment (`0–100`) using semantic embeddings from `sentence-transformers/all-MiniLM-L6-v2` and explicit skill-overlap features.

**Intended use:** Advisory resume–job comparison and skill-gap diagnostics.  
**Out-of-scope use:** Automated hiring decisions, candidate ranking, eligibility screening, or predicting interview/offer probability.

---

## Training Data & Splits

- **Primary dataset:** `batuhanmtl/job_resume_fit` (2,385 raw rows; 23 categories; 23 unique job templates).
- **Auxiliary vocabulary source:** `C0ldSmi1e/resume-dataset` (`train` split, 2,257 rows) merged with Dataset A skills and core tech skills to produce a 26,410-term normalized skill vocabulary.
- **Deduplication:** Exact normalized `resume_text` duplicates removed before splitting (`2,385 -> 2,383` rows).
- **Stratified split (`random_state=42`):**
  - Train: `1,668`
  - Validation: `357`
  - Test: `358`
  - Zero normalized `resume_text` overlap across splits.

---

## Model Selection & Feature Ablation Results

Because Dataset A contains only **23 unique job descriptions** (one per category), raw job-embedding features can memorize per-template score offsets. To evaluate generalization to unseen job descriptions, we ran both standard validation (same 23 templates) and **5-fold `GroupKFold` grouped by `category`/`job_text`** (all instances of held-out job descriptions excluded from training).

### Validation Split (Known Job Templates, `n = 357`)

| Configuration | Features | MAE | RMSE | R² |
| --- | ---: | ---: | ---: | ---: |
| Mean baseline | — | 21.7517 | 25.2561 | 0.0000 |
| Category-average baseline | — | 13.8128 | 17.3226 | 0.5296 |
| `resume_emb_only` | 384 | 16.1160 | 19.0244 | 0.4326 |
| `job_emb_only` | 384 | 13.8193 | 17.3322 | 0.5290 |
| `skill_sim_only` (**selected**) | 6 | 12.0919 | 15.4808 | 0.6243 |
| `resume_emb_plus_skill_sim` | 390 | 11.5561 | 14.4559 | 0.6724 |
| `resume_job_emb_plus_skill_sim` | 774 | 10.9312 | 13.6851 | 0.7064 |
| `all_features` | 1,542 | 10.5484 | 13.3251 | 0.7216 |

### Unseen Job-Template Generalization (5-Fold `GroupKFold`, `n = 2,383`)

| Configuration | Features | MAE | RMSE | R² |
| --- | ---: | ---: | ---: | ---: |
| `skill_sim_only` (**selected**) | 6 | **13.4949** | **16.7500** | **0.5375** |
| `resume_emb_plus_skill_sim` | 390 | 14.2514 | 17.3835 | 0.5019 |
| `all_features` | 1,542 | 16.6808 | 19.9682 | 0.3428 |

### Final Held-Out Test Split (`n = 358`)

| Configuration | Features | MAE | RMSE | R² |
| --- | ---: | ---: | ---: | ---: |
| `skill_sim_only` (**frozen**) | 6 | 11.5195 | 15.0296 | 0.6228 |
| `resume_emb_plus_skill_sim` | 390 | 11.8895 | 15.1458 | 0.6169 |
| `all_features` | 1,542 | 11.2828 | 14.5262 | 0.6476 |

### Selection Decision

We froze **`skill_sim_only`** (`cosine_similarity`, `skill_coverage`, `skill_jaccard`, `resume_skill_count`, `required_skill_count`, `matched_skill_count`) as `resume-match-v1`:
1. On unseen job descriptions (`GroupKFold`), `all_features` loses 0.379 R² (0.722 -> 0.343), showing heavy memorization of the 23 job templates.
2. `skill_sim_only` achieves the strongest unseen-job generalization (`MAE 13.49`, `R² 0.538`) without encoding category or job-template bias.

---

## Known Limitations

- Training target is `ai_match_score` (AI-generated score), not verified human recruiter judgments or hiring outcomes.
- Only 23 distinct job descriptions exist in the training corpus; broader multi-job training data is required before claiming strong generalization across diverse industries.
- Skill matching in raw-text mode depends on deterministic normalized vocabulary extraction (`skill_vocabulary.json`); unlisted synonyms or phrasing variations are surfaced separately via semantic `related_skills` rather than altering the score.
- Validation errors are compressed toward the center across bands (`Low` mean actual `22.18` vs pred `30.52`; `High` mean actual `82.61` vs pred `68.87`), so extreme scores should be interpreted alongside matched/missing skill evidence.
