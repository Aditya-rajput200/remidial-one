# CBSE 2026-27 starter syllabi (Classes 3–12, core subjects)

Import with **Admin → Curriculum → Syllabus library → Import syllabi** (tick "Create missing subjects"), or:

```
npx tsx --conditions=react-server --tsconfig tsconfig.json scripts/import-syllabus.ts prisma/data/syllabus/cbse-2026-27 --commit
```

Everything is imported as **DRAFT**. A teacher must check each syllabus against the NCERT textbook, fix it in the editor, and publish it before students see it.

## What's reliable and what isn't

- **Chapter lists** come from third-party listings of the current NCERT books, read 2026-12-03 (learncbse.net, supercop.in, kedovo.com, pw.live), plus the rationalised (2023) NCERT books for Classes 10–12, which those sources confirm are unchanged for 2026-27. Where sources disagreed, the choice is noted in each syllabus's `notes`.
- **Topics under each chapter are drafts.** The sources list no section headings, so topics were written from the chapter's content. They are a reasonable outline, not the textbook's own headings. Check them.
- **Language books** (English/Hindi) use one chapter per lesson or poem, with the same skill topics under each (reading, vocabulary, grammar in context, writing/speaking). That's a suggested template, not NCERT's structure.
- **Not included** (no reliable list found, so nothing was invented): EVS / *Our Wondrous World* (Classes 3–5); English *Santoor* and Hindi *Veena* (Classes 3–4); English *Poorvi* (Classes 6–8, only unit names were available); Hindi *Malhar* (Classes 6–8); the Class 9 English and Hindi books; Class 10 Hindi (*Kshitij*/*Kritika*); Social Science *Understanding Society* Part 2 (Class 9).
- Class 9 *Ganita Manjari* Part 2 chapter titles weren't published in full in the sources. Chapters 9–14 use descriptive names; rename them from the book.
