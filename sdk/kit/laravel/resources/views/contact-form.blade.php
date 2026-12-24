{{-- Works without JavaScript. With it, the page stays in place and the answer appears under the button. --}}
@php($turnstile = config('site.turnstile.key'))
<site-form>
  <form action="/api/contact" method="post" class="grid gap-5" data-sending="{{ __('formSending') }}" data-failed="{{ __('formFailed') }}">
    <input type="hidden" name="page" value="{{ $page['path'] }}">
    <input type="hidden" name="language" value="{{ $language }}">
    <label class="field">
      {{ __('formName') }}
      <input name="name" autocomplete="name" required maxlength="120">
    </label>
    <label class="field">
      {{ __('formEmail') }}
      <input name="email" type="email" autocomplete="email" required maxlength="254">
    </label>
    <label class="field">
      {{ __('formMessage') }}
      <textarea name="message" rows="6" required minlength="5" maxlength="5000"></textarea>
    </label>
    {{-- People do not see this field. Programs that fill in everything do. --}}
    <div hidden>
      <label>
        Website
        <input name="website" tabindex="-1" autocomplete="off">
      </label>
    </div>
    @if ($turnstile)
    <div class="cf-turnstile" data-sitekey="{{ $turnstile }}" data-language="{{ $language }}"></div>
    @endif
    <p><button type="submit" class="button">{{ __('formSend') }}</button></p>
    <p role="status" data-status></p>
    {{-- Without JavaScript the server answers with the address of the page and one of these IDs. --}}
    @foreach (['formSent', 'formInvalid', 'formTooMany', 'formFailed'] as $id)
    <p id="{{ $id }}" class="form-answer">{{ __($id) }}</p>
    @endforeach
  </form>
  @if ($turnstile)
  <script src="https://challenges.cloudflare.com/turnstile/v0/api.js" async defer></script>
  @endif
</site-form>
