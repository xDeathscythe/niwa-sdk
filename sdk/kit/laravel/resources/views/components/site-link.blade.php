{{-- Every kind of link from the Studio. Without a published target nothing is shown. --}}
@use('App\Site\Links')
@props(['value'])
@if ($href = Links::href($value))
<a href="{{ $href }}" {{ $attributes }} @if ($value['newTab'] ?? null) target="_blank" rel="noopener" @endif>{{ $value['label'] ?? '' }}</a>
@endif
