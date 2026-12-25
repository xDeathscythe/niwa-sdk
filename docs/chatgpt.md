# Use your ChatGPT plan

Niwa can answer with the ChatGPT plan you already pay for. A small program from the npm package `niwa-ai` signs in to ChatGPT on your own computer or server and sends Niwa's requests to OpenAI from there.

- Your sign-in stays in one file on that computer. Niwa's servers never receive or store it. They learn the email address of the ChatGPT account and its list of models, to show them in the settings.
- Messages still pass through Niwa, as with every other AI account.
- While the program is off, Niwa cannot answer. It does not switch to a paid key by itself.
- Niwa's requests count toward your ChatGPT plan. Review or limit them under [ChatGPT Settings, Usage](https://chatgpt.com/settings/usage).
- Pictures and audio transcription are not part of this route. For them add an OpenAI API key next to ChatGPT.

## Connect

1. Install [Node.js](https://nodejs.org) 22 or newer on the computer that should answer.
2. In Niwa open **Settings, AI connection, Sign in with ChatGPT** and choose **Continue with ChatGPT**.
3. Copy the command, run it on that computer and allow Niwa to use your plan when ChatGPT opens in the browser:

```sh
npx niwa-ai chatgpt --code CODE
```

The code works once, for 15 minutes. Shopify stores and other Hubs show the command with `--base` and their address. Niwa sends one short request through the new connection. Once OpenAI has answered it, the connection is in use and the page shows **Using ChatGPT plan** and **Online**.

After a restart of the computer run `npx niwa-ai chatgpt` again. Let your system start it for you if the computer runs all day.

## Run it on a server

ChatGPT sends its answer to the computer that runs the browser, so sign in on your own computer first and then move the file.

1. Connect on your computer as above, then stop the program there with Ctrl+C.
2. Copy the sign-in file to the server over SSH. It is `%APPDATA%\niwa\chatgpt.json` on Windows and `~/.config/niwa/chatgpt.json` on macOS and Linux. Leave the file `host-id` where it is: every computer has its own.
3. Start `npx niwa-ai chatgpt` on the server, or start it with your own Node.js server:

```js
import {startChatGPT} from 'niwa-ai/chatgpt'

const niwa=startChatGPT()   // {stop, done}
process.once('SIGTERM',()=>niwa.stop())
```

Run one copy only. The server renews the sign-in from then on, and a second copy that renews it too ends the session at OpenAI. When a second copy starts, the first one stops. `NIWA_CHATGPT_FILE` or `--file` names another place for the file. Use one file for each store. Functions that stop after a request cannot run the program.

The file is as sensitive as a password. The program gives only your user access to it. Keep it out of source control and backups that others can read.

## When something stops

| Niwa says | What to do |
| --- | --- |
| Offline | Start `npx niwa-ai chatgpt` on that computer. |
| The usage limit is reached | Open [ChatGPT Settings, Usage](https://chatgpt.com/settings/usage). The limit can belong to your plan or to Niwa in it. |
| OpenAI does not allow this account | The account, its workspace or the region cannot use the plan in apps. Use another account with `--new-account`, or an API key. |
| The ChatGPT sign-in has ended | Run `npx niwa-ai chatgpt` and sign in again. |

`npx niwa-ai chatgpt --sign-out` ends the sign-in at OpenAI and deletes it from the file. **Disconnect** in Niwa ends the connection of the program to your store.

## Connecting with a code (beta)

Under **Connect with a code** OpenAI gives a short code, the owner enters it on OpenAI's page, and Niwa connects by itself. No program has to run. The page marks this a **Beta connection**: OpenAI asks the owner to allow the Codex CLI, warns there about codes from other places, and can end this way of connecting. The sign-in is then kept, encrypted, on the server of the Hub.

**Reconnect** moves the store to the way above. The beta connection works until the new one has answered, then its sign-in is deleted here and ended at OpenAI. If Google Calendar is connected, confirm the data controls once more, because OpenAI registers the new sign-in as another account.

## For operators

The program asks the Hub for work at `POST /ai-runner/next`, which stays open for up to 25 seconds, and returns answers in small batches at `POST /ai-runner/events`. No WebSocket and no change to the proxy is needed, as long as it allows 60 seconds without data and bodies of 1 MB. Requests that wait are kept in the memory of the one Hub process. After a restart the programs connect again by themselves within seconds.

The key of a program is stored as a keyed hash, belongs to one store and ends with **Disconnect**, with a new program that takes over, and when the store changes its owner. One store can have 6 requests at once and 24 open ones.
