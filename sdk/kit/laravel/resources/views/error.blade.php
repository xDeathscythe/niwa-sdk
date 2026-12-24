{{-- Shown when Sanity does not answer, so it uses nothing from there. --}}
<!doctype html>
<html lang="{{ app()->getLocale() }}">
  <head>
    <meta charset="utf-8">
    <meta name="viewport" content="width=device-width, initial-scale=1">
    <meta name="robots" content="noindex">
    <link rel="icon" href="/icon.svg" type="image/svg+xml">
    <link rel="stylesheet" href="/assets/site.css">
    <title>{{ __('errorTitle') }}</title>
  </head>
  <body>
    <main class="wrap py-28">
      <h1 class="title-1">{{ __('errorTitle') }}</h1>
      <p class="mt-8"><a href="" class="button">{{ __('retry') }}</a></p>
    </main>
  </body>
</html>
