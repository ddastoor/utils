// The Photo Organizer's ExifTool (potentials #63): Phil Harvey's Image::ExifTool library on zeroperl — the Perl the EXIF tab
// runs ExifTool on (public/vendor/exiftool/zeroperl.wasm, nothing new to fetch) — driven by scripts of our own, so that one run
// reads the dates of a whole batch of photos (the EXIF tab's command line starts ExifTool afresh for every photo, ~0.3 s; here
// ~30 ms a photo) and one run writes a file's dates and reads them back. The photos are zeroperl's files (a File is read a
// slice at a time — only the bytes ExifTool asks for); the worker (src/workers/photoorg.worker.ts) and the unit suite (Node)
// run the same scripts.

/** The interpreter's environment: files opened without Perl's buffer (PerlIO's :unix layer), so that ExifTool's 64 KB reads are
 *  one read each, not eight of 8 KB (each an asynchronous call out of WebAssembly). ExifTool reads these files with read and
 *  seek, never line by line. */
export const PERL_ENV = { PERLIO: ':unix' };

/** What these runs need of zeroperl: an interpreter, its file system and what it printed. */
export interface PerlRun {
  perl: { eval(code: string, args?: string[]): Promise<{ success: boolean; error?: string }>; setVariable(name: string, value: string): void; flush(): void };
  fs: { addFile(path: string, content: Uint8Array | Blob): void; removeFile(path: string): void; lookup(path: string): any };
  out: { text: string };
}

/** The tags read for each photo, as ExifTool's -G1 names them ("ExifIFD:DateTimeOriginal", "Keys:CreationDate" …). */
export const READ_TAGS = [
  'DateTimeOriginal', 'CreateDate', 'ModifyDate', 'SubSecTimeOriginal', 'SubSecTimeDigitized', 'OffsetTimeOriginal', 'OffsetTimeDigitized',
  'OffsetTime', 'DateCreated', 'CreationDate', 'MediaCreateDate', 'TrackCreateDate', 'CreationTime', 'GPSDateTime',
  'Make', 'Model', 'SerialNumber', 'InternalSerialNumber', 'FileType', 'FileTypeExtension', 'MIMEType', 'ImageWidth', 'ImageHeight', 'Duration',
];

/** Reads the files named in @ARGV (zeroperl's paths) and prints one JSON array: for each, its tags by "Group:Tag" (family 1),
 *  the values as ExifTool prints them without conversion of dates (-d is not set: "2026:11:02 19:07:12") — a value that looks
 *  like a number as a number, as exiftool -j writes it (its EscapeJSON) — and ExifTool's error and warning. FastScan 1: a JPEG
 *  is not read to its end for a trailer (exiftool -fast). */
export const READ_SCRIPT = String.raw`
use strict; use warnings;
use Image::ExifTool;
use JSON::PP;
my $J = JSON::PP->new->utf8->canonical;
no warnings 'redefine';
sub jv { my $v = shift; return $v + 0 if $v =~ /^-?(\d|[1-9]\d{1,14})(\.\d{1,16})?(e[-+]?\d{1,3})?$/i; return "$v"; }
my @tags = split /,/, $main::q_tags;
my $et = Image::ExifTool->new;
$et->Options(FastScan => 1, Duplicates => 1, PrintConv => 1, CoordFormat => '%.6f', LargeFileSupport => 1);
my @out;
for my $f (@ARGV) {
  my %one;
  my $ok = eval {
    my $info = $et->ImageInfo($f, @tags, 'Error', 'Warning');
    for my $k (keys %$info) {
      my $v = $info->{$k};
      next if ref $v;
      my $base = $k; $base =~ s/ \(\d+\)$//;
      my $g = $et->GetGroup($k, 1);
      if ($base eq 'Error' || $base eq 'Warning') { $one{$base} //= "$v"; next; }
      $one{"$g:$base"} //= jv($v);
    }
    1;
  };
  $one{Error} = "$@" unless $ok;
  push @out, \%one;
}
print $J->encode(\@out);
`;

/** One file's change: its dates shifted (the tags given, each by `shift` — "Y:M:D h:m:s" — forwards or back), set, or taken
 *  out; the new file written into `dst` through a handle — a file the page made ready, as long as the old one and a margin:
 *  zeroperl's memory file system copies a file whole each time a write makes it longer (ExifTool writes 64 KB at a time — the
 *  time grew with the square of the size), and a new file made in a Perl string grew Perl's memory past 2 GB for a 92 MB
 *  video. Prints {result, length, error, warning}. */
export const WRITE_SCRIPT = String.raw`
use strict; use warnings;
use Image::ExifTool;
use JSON::PP;
my $J = JSON::PP->new->utf8->canonical;
my $q = $J->decode($main::q_json);
my $et = Image::ExifTool->new;
$et->Options(LargeFileSupport => 1);
my @err;
for my $op (@{$q->{ops}}) {
  my ($n, $e);
  if (defined $op->{shift}) { ($n, $e) = $et->SetNewValue($op->{tag}, $op->{shift}, Shift => ($op->{sign} < 0 ? -1 : 1)); }
  elsif ($op->{delete}) { ($n, $e) = $et->SetNewValue($op->{tag}); }
  else { ($n, $e) = $et->SetNewValue($op->{tag}, $op->{value}); }
  push @err, "$op->{tag}: $e" if $e && !$n;
}
my %out;
if (@err) { $out{error} = join('; ', @err); $out{result} = 0; print $J->encode(\%out); exit 0; }
my $fh;
unless (open($fh, '+<:raw', $q->{dst})) { $out{error} = "the new file could not be opened: $!"; $out{result} = 0; print $J->encode(\%out); exit 0; }
my $r = $et->WriteInfo($q->{src}, $fh);
$out{length} = tell($fh);
close $fh;
$out{result} = $r;
my $e = $et->GetValue('Error'); my $w = $et->GetValue('Warning');
$out{error} = "$e" if defined $e; $out{warning} = "$w" if defined $w;
print $J->encode(\%out);
`;

/** A file as zeroperl reads it. zeroperl asks for each read's bytes with `slice(a, b).arrayBuffer()`, a read of the file each time
 *  (8 – 64 KB: 1,400 for a 92 MB video, 15 s in Node); this answers them from windows of the file — 64 KB, twice as long each
 *  time the reads go on where the last ended (to 8 MB), small again after a jump (a photo's few reads at its start, a video's at
 *  its end). */
export function windowed(f: Blob): Blob {
  const w = new Blob();
  let win: Uint8Array | null = null, at = 0, span = 64 << 10, next = -1;
  const size = f.size;
  Object.defineProperty(w, 'size', { value: size });
  Object.defineProperty(w, 'slice', {
    value: (start = 0, end = size) => {
      const a = Math.max(0, Math.min(size, start)), b = Math.max(a, Math.min(size, end));
      return {
        size: b - a,
        arrayBuffer: async (): Promise<ArrayBuffer> => {
          if (!(win && a >= at && b <= at + win.length)) {
            span = a === next ? Math.min(span * 2, 8 << 20) : 64 << 10;
            const to = Math.min(size, Math.max(b, a + span));
            win = new Uint8Array(await f.slice(a, to).arrayBuffer()); at = a;
          }
          next = b;
          return win.slice(a - at, b - at).buffer;
        },
      };
    },
  });
  return w;
}

export type Tags = Record<string, string | number>;

/** The tags of a batch of files (each a File or bytes): its order kept; a file ExifTool cannot read has its Error. */
export async function readBatch(run: PerlRun, files: Array<{ data: Blob | Uint8Array; ext: string }>, start = 0): Promise<Tags[]> {
  const paths = files.map((f, i) => `/in/${start + i}.${f.ext || 'bin'}`);
  files.forEach((f, i) => run.fs.addFile(paths[i], f.data instanceof Blob ? windowed(f.data) : f.data));
  try {
    run.out.text = '';
    run.perl.setVariable('q_tags', READ_TAGS.join(','));
    const r = await run.perl.eval(READ_SCRIPT, paths);
    run.perl.flush();
    let a: Tags[];
    try { a = JSON.parse(run.out.text); } catch { throw new Error(`ExifTool stopped: ${r.error || 'no answer'}`); }
    if (a.length !== files.length) throw new Error('ExifTool answered for another number of files');
    return a;
  } finally {
    for (const p of paths) { try { run.fs.removeFile(p); } catch { /* gone */ } }
  }
}

/** A change to a file's dates. */
export type DateOp = { tag: string; shift: string; sign: 1 | -1 } | { tag: string; value: string } | { tag: string; delete: true };
/** The file with its dates changed — its bytes, and the dates read back from it — or why not (`error`); unchanged: ExifTool
 *  found nothing to change (result 2). */
export async function writeDates(run: PerlRun, data: Blob | Uint8Array, ext: string, ops: DateOp[]): Promise<{ bytes?: Uint8Array; unchanged?: boolean; tags?: Tags; error?: string; warning?: string }> {
  const src = `/w/src.${ext || 'bin'}`, dst = `/w/dst.${ext || 'bin'}`;
  const size = data instanceof Blob ? data.size : data.length;
  run.fs.addFile(src, data instanceof Blob ? windowed(data) : data);
  run.fs.addFile(dst, new Uint8Array(size + Math.max(1 << 20, Math.ceil(size / 50))));
  let a: any;
  try {
    run.out.text = '';
    run.perl.setVariable('q_json', JSON.stringify({ src, dst, ops }));
    const r = await run.perl.eval(WRITE_SCRIPT);
    run.perl.flush();
    try { a = JSON.parse(run.out.text); } catch { return { error: `ExifTool stopped: ${r.error || 'no answer'}` }; }
    if (!a.result) return { error: a.error || 'ExifTool could not write the file', warning: a.warning };
    if (a.result === 2) return { unchanged: true, warning: a.warning };
    const node = run.fs.lookup(dst);
    if (!node || node.type !== 'file' || !(node.content instanceof Uint8Array) || !(a.length > 0) || a.length > node.content.length) return { error: 'ExifTool wrote no file' };
    a.bytes = (node.content as Uint8Array).subarray(0, a.length);
  } finally {
    for (const p of [src, dst]) { try { run.fs.removeFile(p); } catch { /* gone */ } }
  }
  // the dates read back from the new file
  const [tags] = await readBatch(run, [{ data: a.bytes, ext }]);
  if (tags.Error) return { error: `the new file could not be read back: ${tags.Error}` };
  return { bytes: a.bytes, tags, warning: a.warning };
}
