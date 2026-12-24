{{-- `ratio` is width divided by height, and the hotspot stays in the picture. `first` is for the first image of a page. --}}
{{-- A picture with the same `name` on two pages moves from one to the other. --}}
@use('App\Site\Image')
@props(['value', 'ratio' => null, 'sizes' => '100vw', 'first' => false, 'name' => null])
@if ($source = Image::source($value, $ratio))
<img
  src="{{ $source['src'] }}"
  @if ($source['srcset']) srcset="{{ $source['srcset'] }}" sizes="{{ $sizes }}" @endif
  width="{{ $source['width'] }}"
  height="{{ $source['height'] }}"
  alt="{{ $value['alt'] ?? '' }}"
  loading="{{ $first ? 'eager' : 'lazy' }}"
  @if ($first) fetchpriority="high" @endif
  decoding="async"
  {{ $attributes }}
  @style([
    "aspect-ratio:{$ratio};object-fit:cover" => $ratio,
    'background-image:url('.($value['asset']['preview'] ?? '').');background-size:cover' => $value['asset']['preview'] ?? null,
    'view-transition-name:cover-'.str_replace('.', '', $name ?? '') => $name,
  ])
>
@endif
