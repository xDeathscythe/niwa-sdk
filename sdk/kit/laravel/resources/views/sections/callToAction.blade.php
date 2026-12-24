<div class="wrap">
  <div class="bg-ink text-paper rounded px-8 py-14 md:px-14">
    <h2 class="title-2 max-w-2xl">{{ $heading }}</h2>
    @if ($text)
    <p class="mt-4 max-w-xl text-lg opacity-85">{{ $text }}</p>
    @endif
    <x-buttons :$links />
  </div>
</div>
