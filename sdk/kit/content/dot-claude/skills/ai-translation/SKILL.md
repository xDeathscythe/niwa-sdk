---
name: ai-translation
description: Translate content with AI in the Studio and control what the AI may change. Use for the Translations screen, style guides, limits and translations that look wrong.
---

# Translation with AI

Editors use **Translate with AI** in the publish menu of a document, or the **Translations** screen for the whole site. Both save drafts. The requests use the AI credits of the Sanity organization, one per document and language.

The schema has to be known to Sanity. After a change of the schema run `npx sanity schemas deploy`.

**What is protected**
- `mergeCopy` in `sanity/copy.ts` takes only the fields in `copyFields` from the AI. Links, images, numbers and settings come from the source.
- A paragraph that comes back without its links stays in the source language, and the editor is told.
- `translation.source` and `translation.result` are fingerprints. They tell "source changed" from "edited by hand". The whole-site run never touches text that a person edited.
- Limits per run and per day are in **Translation settings**. A run of more than 50 requests asks for its number.

**A bad translation.** Add the term to the glossary of that language or to the protected phrases. The style guide and glossary share 2,000 characters.

**A new text field.** Put its name into `copyFields` or `fixedFields`. Otherwise `npm test` fails.

After a change here run `node --test tests/translation.test.ts tests/translate.test.ts`. They cover what an AI could break.
