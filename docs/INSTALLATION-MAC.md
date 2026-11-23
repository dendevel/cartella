# Installing Cartella on macOS

Requirements: a Mac with Apple silicon (M1, M2, M3, M4 …) and macOS 12 or later.
You can check whether your Mac has Apple silicon under  › *About This Mac* ("Chip").

## Install

1. Double-click the `Cartella-….dmg` file.
2. Drag **Cartella** into the **Applications** folder.
3. Eject the DMG volume (click ⏏ next to it in the Finder sidebar).

## First launch: allow the app once

The app is not registered with Apple (that costs money and is not worth it for a
free hobby project), so macOS blocks it on first launch. Allow it like this; you
only have to do this **once**:

1. Open **Cartella** from *Applications*.
   macOS says that Apple could not verify the app. Click **Done**.
2. Open  › **System Settings** › **Privacy & Security**.
3. Scroll down to the *Security* section. It says
   "Cartella was blocked …". Click **Open Anyway** next to it.
4. Confirm with your Mac password or Touch ID and click **Open Anyway** again.

From now on the app starts normally with a double-click.

### If macOS says "… is damaged and can't be opened" instead

The app is not damaged. macOS shows this message for apps downloaded from the
internet that are not registered with Apple. Open **Terminal** (Spotlight: ⌘ + Space),
paste this line and press Enter:

```
xattr -dr com.apple.quarantine /Applications/Cartella.app
```

Then start the app again.

## Where is my data?

All profiles, CVs, applications, photos and attachments stay **on your Mac only**.
Nothing is sent to the internet. Everything is stored in this folder:

```
~/Library/Application Support/Cartella/data
```

In Finder, use *Go* › *Go to Folder …* (⇧⌘G) with the path above. Back up this folder
(for example with Time Machine or a copy on a USB stick) and your data is backed up.

## Updating

Same as the first install: open the new `.dmg` and drag the app into *Applications*,
replacing the old version ("Replace"). **Your data is kept**, because it does not live
inside the app but in the folder above. After an update you may have to allow the app
once more (see above).

## Uninstalling

Drag the app from *Applications* to the Trash. To delete all data as well, also delete
the folder `~/Library/Application Support/Cartella`.
