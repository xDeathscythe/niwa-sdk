@if ($articles)
<div class="wrap">
  <x-heading :title="$heading" />
  <x-article-list :articles="array_slice($articles, 0, $count)" />
</div>
@endif
