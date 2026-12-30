# PainMap 3D - v2.3

Released 2026-12-30. Git tag `v2.3`. Live page: https://guyanonymous-x.github.io/guyanonymous_PainMap/

This release is closed. Any further change is a new version.

## Files

| File | Use |
|---|---|
| `painmap-3d-offline.html` | Single file that works with no internet. Save it to a Windows PC or Android device and open it in a browser. |
| `painmap-3d.html` | Web version. Needs `body-male.txt` and `body-female.txt` beside it, and internet for its 3D libraries. |
| `body-male.txt`, `body-female.txt` | Precomputed body models and anatomy layers (gzip, base64). Unchanged since v2.2. |
| `SHA256SUMS.txt` | Checksums to confirm the files are unchanged. |

## New since v2.2

Fixes for the two known problems in v2.2.

- The body pictures (the "Body images" button) show the whole body, hands included. Each picture is now fitted to the body's real width and height.
- On phones and upright tablets the body stays pinned at the top of the screen, and the tools and pain types sit right under it, so you can see them together without scrolling. The panels scroll under the body.
- On an upright tablet all the pain types and the brush size show under the body. On a phone the pain types sit in two rows that slide sideways, and the header takes two rows instead of four.
- While you type in a panel on a phone or upright tablet, the body shrinks so the on-screen keyboard does not cover the field, and it comes back when you finish.
- The desktop layout is unchanged. Phones held sideways keep the old layout, as the screen is too short to pin the body.

## Known problems

- None listed.

## Credits

Bones, muscles, cartilage, organs and major blood vessels: BodyParts3D, (c) The Database Center for Life Science licensed under CC Attribution 4.0 International. Re-posed and simplified for this app. Library notices are in `THIRD_PARTY_NOTICES.md`.

This tool helps describe pain clearly. It does not diagnose.
