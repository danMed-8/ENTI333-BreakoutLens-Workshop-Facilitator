---
name: Transcript import integrity
description: Why imported transcript fields must validate length after paste instead of clipping browser input.
---

Keep oversized pasted transcripts intact in the editor, show the import limit clearly, and block saving until the user splits the text.

**Why:** A browser textarea's `maxLength` can silently clip a long paste before the application can warn the user. Imported meeting text must not appear to have been preserved when part was discarded.

**How to apply:** When changing external-note capture or adding another transcript import surface, use explicit length validation rather than browser clipping. Prevent edits while saving so a successful request cannot clear newly edited, unsaved text.
