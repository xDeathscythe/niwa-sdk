<div class="wrap grid gap-10 md:grid-cols-[1fr_1.3fr]">
  <div>
    <h2 class="title-2">{{ $heading }}</h2>
    @if ($text)
    <p class="lead mt-4">{{ $text }}</p>
    @endif
  </div>
  @include('contact-form')
</div>
