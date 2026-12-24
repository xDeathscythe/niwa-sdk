@use('App\Site\Languages')
@use('App\Site\Links')
@php($place = $site['address'] ?? [])
@php($city = implode(' ', array_filter([$place['postalCode'] ?? '', $place['city'] ?? ''])))
@php($address = implode(', ', array_filter([$place['street'] ?? '', $city, Languages::country($place['country'] ?? '', $language)])))
<footer class="border-line mt-24 border-t">
  <div class="wrap grid gap-10 py-14 md:grid-cols-[1.4fr_1fr_auto]">
    <div class="text-soft space-y-3">
      <p class="font-display text-ink text-xl">{{ $site['name'] }}</p>
      @if ($address)
      <address class="not-italic">{{ $address }}</address>
      @endif
      @if ($site['email'] ?? null)
      <p><a href="{{ Links::href(['kind' => 'email', 'email' => $site['email']]) }}" class="text-link">{{ $site['email'] }}</a></p>
      @endif
      @if ($site['phone'] ?? null)
      <p><a href="{{ Links::href(['kind' => 'phone', 'phone' => $site['phone']]) }}" class="text-link">{{ $site['phone'] }}</a></p>
      @endif
      @if ($site['footerText'] ?? null)
      <p>{{ $site['footerText'] }}</p>
      @endif
    </div>
    <ul class="space-y-2">
      @foreach ($site['footerLinks'] ?? [] as $link)
      <li><x-site-link :value="$link" class="nav-link" /></li>
      @endforeach
    </ul>
    {{-- This page in the other languages, or their homepage when there is no translation. --}}
    @if (count($languages) > 1)
    <nav aria-label="{{ __('language') }}">
      <ul class="flex flex-wrap gap-5">
        @foreach ($languages as $item)
        <li><a href="{{ $item['path'] }}" lang="{{ $item['id'] }}" hreflang="{{ $item['id'] }}" @if ($item['id'] === $language) aria-current="true" @endif class="nav-link">{{ $item['title'] }}</a></li>
        @endforeach
      </ul>
    </nav>
    @endif
  </div>
</footer>
