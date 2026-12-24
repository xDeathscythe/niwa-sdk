@extends('shell')
@section('content')
<div class="wrap py-28">
  <h1 class="title-1">{{ __('notFoundTitle') }}</h1>
  <p class="lead mt-5">{{ __('notFoundText') }}</p>
  <p class="mt-8"><a href="{{ $home }}" class="button">{{ __('goHome') }}</a></p>
</div>
@endsection
