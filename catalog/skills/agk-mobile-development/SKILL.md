---
name: agk-mobile-development
description: "Implement an accessible mobile application flow"
category: engineering
keywords: ["mobile development"]
---
# Implement an accessible mobile application flow

Define the screen state machine across foreground, background, lost network and process recreation. Keep drafts local and request permissions at the action that needs them.

## Verify the result

Test rotation, larger fonts, offline retry, permission denial and a cold launch on representative device sizes.

## Practical checks

For SwiftUI and Compose validate lifecycle restoration. In Flutter check constraints with a narrow screen. In React Native measure list recycling and input focus on both platforms. Test offline edits after a full process restart.
