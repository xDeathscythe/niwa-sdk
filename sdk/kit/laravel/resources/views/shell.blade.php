{{-- The document around every page, the "not found" page included. --}}
<!doctype html>
<html lang="{{ $language }}">
  <head>
    <meta charset="utf-8">
    <meta name="viewport" content="width=device-width, initial-scale=1">
    <link rel="icon" href="/icon.svg" type="image/svg+xml">
    <link rel="stylesheet" href="/assets/site.css">
    @if ($preview)
    <link rel="stylesheet" href="/assets/preview.css">
    @endif
    @include('head')
  </head>
  <body>
    @include('header')
    <main id="content" tabindex="-1">
      @yield('content')
    </main>
    @include('footer')
    @if ($preview)
    <form action="/api/draft/disable" method="post" class="preview-bar">
      {{ __('previewing') }} <button type="submit">{{ __('stopPreview') }}</button>
    </form>
    <script type="module" src="/assets/preview.js"></script>
    @endif
    <script type="module" src="/assets/elements.js"></script>
    {{-- kit:niwa --}}
    @if (config('site.niwa.store'))
    <script defer src="{{ config('site.niwa.base') }}/embed.js" data-store="{{ config('site.niwa.store') }}" data-locale="{{ $language }}"></script>
    @endif
    {{-- /kit:niwa --}}
  </body>
</html>
