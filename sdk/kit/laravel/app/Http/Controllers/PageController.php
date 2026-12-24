<?php

namespace App\Http\Controllers;

use App\Site\Address;
use App\Site\Content;
use App\Site\Destination;
use App\Site\Files;
use App\Site\Languages;
use App\Site\Seo;
use Illuminate\Http\Request;
use Symfony\Component\HttpFoundation\BinaryFileResponse;
use Symfony\Component\HttpFoundation\Response;
use Symfony\Component\Mime\MimeTypes;

/** Answers every address that is not an API: pages, files made from content, files on disk and the Studio. */
final class PageController
{
    private const STUDIO_MISSING = 'Run "npm run setup" to connect a Sanity project, then "npm run studio".';

    public function __invoke(Request $request): Response
    {
        $path = Address::raw($request);
        $draft = PreviewController::isPreview($request);
        // Not getQueryString: that sorts the parameters.
        $query = explode('?', $request->getRequestUri(), 2)[1] ?? '';
        $to = Destination::of($path, $query, $request->headers);

        return match ($to->type) {
            'invalid' => response('Bad request', 400, ['content-type' => 'text/plain; charset=utf-8']),
            // The redirect of the homepage depends on the visitor.
            'redirect' => response('', $to->status, ['location' => $to->to, 'cache-control' => 'no-store']),
            'markdown' => Files::markdown($to->to),
            'file' => Files::of($to->to, $to->language) ?? $this->page($path, false),
            'pass' => $this->file($request, $path) ?? $this->page($path, $draft),
            'page' => $this->page($path, $draft),
        };
    }

    private function file(Request $request, string $path): ?Response
    {
        return match (true) {
            $path === '/sitemap.xml' => Files::sitemap(),
            $path === '/robots.txt' => Files::robots(),
            str_starts_with($path, '/api/') => Files::missing(),
            // The Studio is one page that reads the rest of the address itself.
            $path === '/studio', str_starts_with($path, '/studio/') => $this->publicFile($request, $path)
                ?? $this->publicFile($request, '/studio/index.html')
                ?? response(self::STUDIO_MISSING, 200, ['content-type' => 'text/plain; charset=utf-8']),
            // Without a file, an old address such as /about.html can have a redirect.
            default => $this->publicFile($request, $path),
        };
    }

    /** A file in public/. The names stay the same after a deploy, so the browser asks each time. */
    private function publicFile(Request $request, string $path): ?Response
    {
        $file = realpath(public_path(rawurldecode($path)));
        $inside = $file && str_starts_with($file, realpath(public_path()).DIRECTORY_SEPARATOR);
        $ending = pathinfo((string) $file, PATHINFO_EXTENSION);
        // .htaccess and index.php are for the web server.
        if (! $inside || ! is_file($file) || $ending === 'php' || str_starts_with(basename($file), '.')) {
            return null;
        }
        $type = MimeTypes::getDefault()->getMimeTypes($ending)[0] ?? 'application/octet-stream';
        $response = new BinaryFileResponse($file, 200, ['content-type' => $type, 'cache-control' => 'no-cache']);
        $response->isNotModified($request);

        return $response;
    }

    private function page(string $address, bool $draft): Response
    {
        $path = Address::clean($address);
        $language = Languages::of($path);
        app()->setLocale($language);
        $page = Content::page($path, $draft);
        // The site document is not published yet when there is none.
        $site = ['name' => 'Website', ...array_filter(Content::site($language, $draft) ?? [], fn (mixed $value): bool => $value !== null)];
        if (! $page && $moved = Content::redirect($path)) {
            [$to, $permanent] = $moved;

            return response('', $permanent ? 308 : 307, ['location' => $to]);
        }
        $translations = array_column($page['translations'] ?? [], 'path', 'language');
        // What shell.blade.php needs around every page.
        $shared = [
            'language' => $language,
            'home' => Languages::home($language),
            'site' => $site,
            'languages' => array_map(
                fn (array $other): array => [...$other, 'path' => $translations[$other['id']] ?? Languages::home($other['id'])],
                Languages::public(),
            ),
            'preview' => $draft,
        ];
        if (! $page) {
            return $this->html('not-found', $shared, 404, 'no-store');
        }

        return $this->html(
            'page',
            [...$shared, 'page' => $page, 'seo' => Seo::page($page, $site), 'structured' => Seo::json(Seo::structured($page, $site))],
            200,
            $draft ? 'private, no-store' : 'public, max-age=0, must-revalidate',
        );
    }

    /** @param  array<string, mixed>  $data */
    private function html(string $view, array $data, int $status, string $caching): Response
    {
        // The same address answers with Markdown.
        return response()->view($view, $data, $status, ['cache-control' => $caching, 'vary' => 'Accept']);
    }
}
