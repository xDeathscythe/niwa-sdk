<?php

use App\Site\Content;
use App\Site\SharedCache;
use Illuminate\Foundation\Console\ClosureCommand;
use Illuminate\Support\Facades\Artisan;

Artisan::command('site:start', function (): int {
    /** @var ClosureCommand $this */
    if ($problem = Content::problem()) {
        $this->error($problem);

        return 1;
    }
    // Answers from the last time can be old: Sanity cannot tell this computer about a publish.
    SharedCache::clear();
    $address = config('site.host').':'.config('site.port');

    chdir(public_path());
    $options = ['-q', '-S', $address, base_path('server.php')];
    // This program becomes the server where PHP can do that, so a signal stops both.
    if (function_exists('pcntl_exec')) {
        pcntl_exec(PHP_BINARY, $options);
    }
    $server = proc_open([PHP_BINARY, ...$options], [STDIN, STDOUT, STDERR], $pipes);

    return $server ? proc_close($server) : 1;
})->purpose('Starts the site on this computer. It answers one request at a time, so a server uses PHP-FPM instead.');
