# File Cleaner

Two Android apps:

- **File Cleaner**: finds and clears files. It has no Internet permission, so Android blocks it from going online.
- **File Cleaner Updater**: goes online only to fetch new versions from this repo's releases. It has no permission to read files.

`engine/` is the cleaning logic (plain Kotlin, tested without a phone). `updater/` is the Updater app.

Hard rules: left = delete, right = keep. Protected files never enter the delete list. Nothing is erased without the user's tap.
Each release holds `latest.json`, the File Cleaner APK and the Updater APK, all signed with the same key.
