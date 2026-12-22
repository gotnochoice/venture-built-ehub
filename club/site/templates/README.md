# Team templates (/templates)

- `templates.js`: the library. One entry per template plus its draw function.
- `app.js`: gallery, editor, export. Should not need changes to add a template.

## Add a template
1. Add an entry to `TEMPLATES` with `category`, `name`, `hint`, `fields` and `draw` (optional: `note`, `photo: 'req'|'opt'`).
2. Write the draw function for 1080x1350 and 1080x1080 (`H` tells you which).
3. It appears in the gallery, search and filters on its own, at `/templates#/<key>`.

Layout, colour and type are fixed in code on purpose. Members only change words and photos.
Follow the brand guidelines at `/brand`.

Text sizes itself: set `max` high so short text grows, and `min` as the smallest readable size. Handle every optional field being empty, and a missing photo (initials are used).
