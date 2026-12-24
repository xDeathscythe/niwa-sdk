<?php

use App\Http\Middleware\Gate;
use App\Site\Address;
use App\Site\Languages;
use Illuminate\Foundation\Application;
use Illuminate\Foundation\Configuration\Exceptions;
use Illuminate\Foundation\Configuration\Middleware;
use Illuminate\Foundation\Http\Middleware\ConvertEmptyStringsToNull;
use Illuminate\Foundation\Http\Middleware\TrimStrings;
use Illuminate\Http\Middleware\HandleCors;
use Illuminate\Http\Request;
use Illuminate\Http\Response;
use Symfony\Component\HttpKernel\Exception\HttpExceptionInterface;

if (! extension_loaded('intl')) {
    http_response_code(500);
    echo 'The PHP extension "intl" is missing. Turn it on with the line extension=intl in '.(php_ini_loaded_file() ?: 'php.ini').'.', PHP_EOL;
    exit(1);
}

return Application::configure(basePath: dirname(__DIR__))
    ->withRouting(web: __DIR__.'/../routes/web.php', commands: __DIR__.'/../routes/console.php')
    ->withMiddleware(function (Middleware $middleware): void {
        $middleware->prepend(Gate::class);
        // HandleCors opens /api to pages of other sites. The other two change what a form sends.
        $middleware->remove([HandleCors::class, TrimStrings::class, ConvertEmptyStringsToNull::class]);
        // No sessions, and no cookies to encrypt. The contact form compares the origin instead of a token.
        $middleware->group('web', []);
    })
    ->withExceptions(function (Exceptions $exceptions): void {
        $exceptions->render(function (Throwable $error, Request $request): ?Response {
            $headers = ['cache-control' => 'no-store'];
            if ($error instanceof HttpExceptionInterface) {
                $status = $error->getStatusCode();
                $headers += ['content-type' => 'text/plain; charset=utf-8', ...$error->getHeaders()];

                return response(Response::$statusTexts[$status] ?? 'Error', $status, $headers);
            }
            // `npm run dev` shows the error page of Laravel.
            if (config('app.debug')) {
                return null;
            }
            app()->setLocale(Languages::of(Address::raw($request)));

            return response()->view('error', [], 503, $headers);
        });
    })->create();
