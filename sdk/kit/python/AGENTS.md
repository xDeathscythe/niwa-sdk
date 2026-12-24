## Python

- FastAPI answers every page in `src/server/pages.py`. Content does not get routes. `src/server/app.py` lists the few API routes.
- The HTML is in `templates/`, in the part of Jinja that Jinja2 and MiniJinja share. `src/server/templates.py` lists the functions that templates can call.
- Content stays a `dict` with the fields of the query. `load.py` removes empty values, so read an optional field with `.get("name", default)`.
- Write `section["items"]`, not `section.items`: in Python that is a method. Only `rich_text_parts` and `json_for_script` make text that a template prints with `|safe`.
- The program reads `templates/`, `sanity/export.json`, `src/i18n/` and `public/` from the folder it is started in.
- Everything runs in one event loop. Use `await` and `loader.http` for the network, never a call that blocks.
- uv manages the packages: `uv add NAME==VERSION`, never `pip install`. mypy is strict, and Python tests are in `tests/test_*.py`.
- `npm run dev` starts the program again after a change of a `.py` file. A template needs only a reload. After a change of the schema run `npm run studio`.
