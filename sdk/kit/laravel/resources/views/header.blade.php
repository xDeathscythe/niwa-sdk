@use('App\Site\Image')
@php($logo = Image::source($site['logo'] ?? null))
@php($links = $site['headerLinks'] ?? [])
<header class="border-line border-b">
  <a href="#content" class="skip-link">{{ __('skip') }}</a>
  <div class="wrap flex min-h-18 items-center justify-between gap-6">
    <a href="{{ $home }}" class="font-display text-xl">
      @if ($logo)
      <img src="{{ $logo['src'] }}" width="{{ $logo['width'] }}" height="{{ $logo['height'] }}" alt="{{ $site['name'] }}" class="h-8 w-auto">
      @else
      {{ $site['name'] }}
      @endif
    </a>
    @if ($links)
    <nav aria-label="{{ __('menu') }}">
      <ul class="hidden gap-7 md:flex">
        @foreach ($links as $link)
        <li><x-site-link :value="$link" class="nav-link" /></li>
        @endforeach
      </ul>
      {{-- Opens and closes without JavaScript. --}}
      <details class="menu md:hidden">
        <summary>{{ __('menu') }}</summary>
        <ul>
          @foreach ($links as $link)
          <li><x-site-link :value="$link" class="nav-link" /></li>
          @endforeach
        </ul>
      </details>
    </nav>
    @endif
  </div>
</header>
