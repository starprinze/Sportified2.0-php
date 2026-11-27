<?php

namespace App\Modules\Exports\Services;

/**
 * Minimal dependency-free PDF writer: A4, Helvetica, text lines with automatic pagination.
 * Text is converted to WinAnsi; unsupported characters become '?'.
 */
final class SimplePdf
{
    /** @param  list<array{0:string,1:int,2?:bool}>  $lines  [text, size, bold] */
    public static function render(string $title, array $lines): string
    {
        $pages = [];
        $cur = [];
        $y = 800;
        foreach ($lines as $l) {
            $size = $l[1];
            if ($y < 50) {
                $pages[] = $cur;
                $cur = [];
                $y = 800;
            }
            $cur[] = [$l[0], $size, $l[2] ?? false, $y];
            $y -= $size + 5;
        }
        $pages[] = $cur;

        $objs = [1 => '<< /Type /Catalog /Pages 2 0 R >>', 3 => '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>',
            4 => '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold /Encoding /WinAnsiEncoding >>'];
        $kids = [];
        $n = 5;
        foreach ($pages as $p) {
            $stream = '';
            foreach ($p as [$text, $size, $bold, $y]) {
                $stream .= sprintf("BT /%s %d Tf 40 %d Td (%s) Tj ET\n", $bold ? 'F2' : 'F1', $size, $y, self::esc($text));
            }
            $objs[$n] = '<< /Length '.strlen($stream)." >>\nstream\n{$stream}endstream";
            $objs[$n + 1] = "<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Resources << /Font << /F1 3 0 R /F2 4 0 R >> >> /Contents {$n} 0 R >>";
            $kids[] = ($n + 1).' 0 R';
            $n += 2;
        }
        $objs[2] = '<< /Type /Pages /Kids ['.implode(' ', $kids).'] /Count '.count($kids).' >>';
        $objs[$n] = '<< /Title ('.self::esc($title).') /Producer (SPORTIFIED) >>';
        ksort($objs);

        $out = "%PDF-1.4\n";
        $off = [];
        foreach ($objs as $i => $body) {
            $off[$i] = strlen($out);
            $out .= "{$i} 0 obj\n{$body}\nendobj\n";
        }
        $xref = strlen($out);
        $out .= "xref\n0 ".($n + 1)."\n0000000000 65535 f \n";
        for ($i = 1; $i <= $n; $i++) {
            $out .= sprintf("%010d 00000 n \n", $off[$i]);
        }

        return $out."trailer\n<< /Size ".($n + 1)." /Root 1 0 R /Info {$n} 0 R >>\nstartxref\n{$xref}\n%%EOF\n";
    }

    private static function esc(string $s): string
    {
        $w = @iconv('UTF-8', 'Windows-1252//TRANSLIT//IGNORE', $s);
        $w = $w === false ? preg_replace('/[^\x20-\x7E]/', '?', $s) : $w;

        return str_replace(['\\', '(', ')', "\r", "\n"], ['\\\\', '\\(', '\\)', ' ', ' '], $w);
    }
}
