{{-- Image, Mux video, Rive or Lottie. The space is reserved before the file arrives. --}}
@props(['value', 'ratio' => null, 'sizes' => '100vw', 'first' => false])
@php($kind = $value['kind'] ?? 'image')
@php($label = $value['image']['alt'] ?? '')
@if ($kind !== 'image' && ($value['file'] ?? null))
<site-media kind="{{ $kind }}" src="{{ $value['file'] }}" @if ($value['loop'] ?? null) loop="true" @endif label="{{ $label }}" style="aspect-ratio:{{ $value['width'] ?? 16 }} / {{ $value['height'] ?? 9 }}">
  <x-picture :value="$value['image']" :$ratio :$sizes :$first {{ $attributes }} />
</site-media>
{{-- kit:mux --}}
@elseif ($kind === 'mux' && ($value['video']['playbackId'] ?? null))
<site-media kind="mux" src="{{ $value['video']['playbackId'] }}" @if ($value['loop'] ?? null) loop="true" @endif label="{{ $label }}" style="aspect-ratio:{{ str_replace(':', ' / ', $value['video']['ratio'] ?? '16:9') }}">
  <x-picture :value="$value['image']" :$ratio :$sizes :$first {{ $attributes }} />
</site-media>
{{-- /kit:mux --}}
@else
<x-picture :value="$value['image'] ?? null" :$ratio :$sizes :$first {{ $attributes }} />
@endif
