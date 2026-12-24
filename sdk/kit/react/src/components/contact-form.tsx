import { words } from '../i18n/index.ts'

const siteKey = process.env.TURNSTILE_SITE_KEY

/** Works without JavaScript. With it, the page stays in place and the answer appears under the button. */
export function ContactForm({ language, path }: { language: string; path: string }) {
  const t = words(language)
  return (
    <site-form>
      <form
        action="/api/contact"
        method="post"
        className="grid gap-5"
        data-sending={t.formSending}
        data-failed={t.formFailed}
      >
        <input type="hidden" name="page" value={path} />
        <input type="hidden" name="language" value={language} />
        <label className="field">
          {t.formName}
          <input name="name" autoComplete="name" required maxLength={120} />
        </label>
        <label className="field">
          {t.formEmail}
          <input name="email" type="email" autoComplete="email" required maxLength={254} />
        </label>
        <label className="field">
          {t.formMessage}
          <textarea name="message" rows={6} required minLength={5} maxLength={5000} />
        </label>
        {/* People do not see this field. Programs that fill in everything do. */}
        <div hidden>
          <label>
            Website
            <input name="website" tabIndex={-1} autoComplete="off" />
          </label>
        </div>
        {siteKey && <div className="cf-turnstile" data-sitekey={siteKey} data-language={language} />}
        <p>
          <button type="submit" className="button">
            {t.formSend}
          </button>
        </p>
        <p role="status" data-status="" />
        {(['formSent', 'formInvalid', 'formTooMany', 'formFailed'] as const).map((id) => (
          <p key={id} id={id} className="form-answer">
            {t[id]}
          </p>
        ))}
      </form>
      {siteKey && <script src="https://challenges.cloudflare.com/turnstile/v0/api.js" async defer />}
    </site-form>
  )
}
