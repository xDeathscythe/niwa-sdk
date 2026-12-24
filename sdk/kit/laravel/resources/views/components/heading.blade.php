{{-- The heading of a section, with a line under it. --}}
@props(['title', 'text' => null])
@if ($title)
<div class="mb-10 max-w-2xl">
  <h2 class="title-2">{{ $title }}</h2>
  @if ($text)
  <p class="lead mt-4">{{ $text }}</p>
  @endif
</div>
@endif
