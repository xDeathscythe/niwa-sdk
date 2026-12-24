"""Starts the web server: `python src/main.py`, in the folder of the project."""

import os
import sys

import uvicorn
from dotenv import load_dotenv

from server.app import create_app
from server.config import Config, ConfigError

if __name__ == "__main__":
    # Variables that are already set win over the file.
    load_dotenv(".env", interpolate=False)
    try:
        app = create_app(Config.read(os.environ))
    except ConfigError as error:
        sys.exit(str(error))
    host, port = os.environ.get("HOST") or "127.0.0.1", int(os.environ.get("PORT") or 3000)
    # contact.py reads X-Forwarded-For itself.
    uvicorn.run(app, host=host, port=port, proxy_headers=False, server_header=False, log_level="warning")
