{{-- RichText escapes the text and makes paragraphs, lists and links. Media stays a component. --}}
@use('App\Site\RichText')
@props(['value'])
@if ($value)
<div {{ $attributes->class('prose') }}>
  @foreach (RichText::parts($value) as $part)
  @if (isset($part['media']))
  <x-media :value="$part['media']" sizes="(min-width: 48rem) 42rem, 100vw" class="my-8 w-full rounded" />
  @else
  {!! $part['html'] !!}
  @endif
  @endforeach
</div>
@endif
