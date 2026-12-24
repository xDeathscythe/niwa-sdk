## Rust

- Axum answers every page in `src/server/pages.rs`. Content does not get routes. `src/server/mod.rs` lists the few API routes.
- The HTML is in `templates/`, in the part of Jinja that MiniJinja and Jinja2 share. `src/server/templates.rs` lists the functions that templates can call.
- Templates see every field that a query returns, in `page` and `site`. A field needs a line in `src/server/content.rs` only when Rust code reads it.
- Write `section["items"]`, not `section.items`. Only `rich_text_parts` and `json_for_script` make text that a template prints with `|safe`.
- The program reads `templates/`, `sanity/export.json`, `src/i18n/` and `public/` from the folder it is started in.
- `unwrap`, `expect` and `panic` fail the check outside tests. Errors have types, and `pages.rs` turns them into a plain page.
- Tests are at the end of each file and need no server.
- `npm run dev` starts the program again after a change of a `.rs` file. A template needs only a reload. After a change of the schema run `npm run studio`.
