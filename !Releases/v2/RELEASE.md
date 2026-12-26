# PainMap 3D — v2

Released 2026-12-25. Git tag `v2`. Live page: https://guyanonymous-x.github.io/guyanonymous_PainMap/

This release is closed. Any further change is a new version.

## Files

| File | Use |
|---|---|
| `painmap-3d-offline.html` | Single file that works with no internet. Save it to a Windows PC or Android device and open it in a browser. |
| `painmap-3d.html` | Web version. Needs `body-male.txt` and `body-female.txt` beside it, and internet for its 3D libraries. |
| `body-male.txt`, `body-female.txt` | Precomputed body models and anatomy layers (gzip, base64). |
| `SHA256SUMS.txt` | Checksums to confirm the files are unchanged. |

## New since v1

- The single file works with no internet and contacts nobody.
- A live web page.
- "Clear and start mine" now removes the example person's details.
- Pain levels show "not rated" until you choose them.
- "Start a separate area" keeps two pains of the same type apart.
- Your edits to the prompt are kept.
- Credits and licences are inside the app, and body pictures carry a credit line.

## Known problems

- The body pictures cut off the hands.
- On phones and upright tablets the controls sit below the body, so you have to scroll.

## Credits

Bones, muscles, cartilage, organs and major blood vessels: BodyParts3D, © The Database Center for Life Science licensed under CC Attribution 4.0 International. Re-posed and simplified for this app. Library notices are in `THIRD_PARTY_NOTICES.md`.

This tool helps describe pain clearly. It does not diagnose.
