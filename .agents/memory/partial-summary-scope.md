---
name: Partial organization summary policy
description: User-requested partial knowledge summaries must not relax room-record privacy.
---

Organization knowledge summaries should support the subset of rooms the requesting account is authorized to read, rather than requiring access to every room.

**Why:** On 2026-11-28 the user explicitly requested partial summaries as a correction to the earlier all-or-nothing restriction.

**How to apply:** Keep locked rooms out of model context, citations, response text and exports. Label incomplete coverage and avoid claims of organization-wide consensus or verified absent discussion. Cache/retrieve partial summaries according to their authorized source scope, never as an unrestricted organization-wide result. Partial access does not itself authorize generating summaries as a non-admin.
