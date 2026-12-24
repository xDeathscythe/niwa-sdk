<?php

namespace App\Providers;

use Illuminate\Support\Facades\Http;
use Illuminate\Support\ServiceProvider;

class SiteServiceProvider extends ServiceProvider
{
    public function boot(): void
    {
        // The words of the interface: `__('menu')` in a view.
        $this->loadJsonTranslationsFrom(base_path('src/i18n'));

        Http::globalOptions([
            'timeout' => 8,
            // PHP on Windows comes without root certificates. curl can use those of the system.
            'curl' => windows_os() ? [CURLOPT_SSL_OPTIONS => CURLSSLOPT_NATIVE_CA] : [],
        ]);
    }
}
