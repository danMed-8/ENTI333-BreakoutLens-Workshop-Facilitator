---
name: Browser audio initialization
description: A misleading AudioWorklet capability in the workspace's headless browser
---

The workspace's headless Chromium can expose AudioWorklet and advance an AudioContext while worklet module loading never resolves, including a trivial inline module. Merely detecting the API is not a reliable readiness check.

**Why:** Browser verification encountered this in both headed and headless modes, despite a successfully served JavaScript module and a functioning microphone stream. Changing browser audio sandbox flags did not resolve it.

**How to apply:** Bound initialization and retain a real compatible capture path. When verifying microphone capture, use an actual fake-device audio fixture through the browser's media subsystem; do not substitute fabricated transcription responses.
