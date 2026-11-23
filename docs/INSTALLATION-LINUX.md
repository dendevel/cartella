# Installing Cartella on Debian/Ubuntu

Requirements: a 64-bit system (x86_64) with Debian 12 or later, or Ubuntu 22.04 or later.

## Install

In a terminal, in the folder containing the downloaded file:

```
sudo apt install ./Cartella-*-amd64.deb
```

`apt` also installs missing dependencies (for example `perl`). Afterwards
**Cartella** is in your application menu, or start it from a terminal with
`cartella`.

## Where is my data?

All profiles, CVs, applications, photos and attachments stay **on your computer only**.
Nothing is sent to the internet. Everything is stored in this folder:

```
~/.config/Cartella/data
```

Back up this folder and your data is backed up.

## Updating

Same as the first install: `sudo apt install ./….deb`. **Your data is kept.**

## Uninstalling

```
sudo apt remove cartella-desktop
```

To delete all data as well, also delete the folder `~/.config/Cartella`.
