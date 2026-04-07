const { execFile, spawn } = require('child_process');
const path = require('path');
const fs = require('fs');
const os = require('os');
const { getClaudePath } = require('./claude-path');
const ffmpegPath = require('ffmpeg-static');

// Whisper paths
const VENDOR_DIR = path.join(__dirname, '..', '..', 'vendor', 'whisper');
const WHISPER_DLL_DIR = path.join(VENDOR_DIR, 'Release');
const WHISPER_BIN = path.join(VENDOR_DIR, process.platform === 'win32' ? 'whisper-cli.exe' : 'whisper-cli');
const WHISPER_MODEL = path.join(VENDOR_DIR, 'models', 'ggml-tiny.en-q5_1.bin');
const HAS_WHISPER = fs.existsSync(WHISPER_BIN) && fs.existsSync(WHISPER_MODEL);

function safeTempName(filePath) {
  const base = path.basename(filePath, path.extname(filePath));
  return base.replace(/[^a-zA-Z0-9._-]/g, '_');
}

function buildOutputPath(inputPath) {
  const dir = path.dirname(inputPath);
  const base = path.basename(inputPath, path.extname(inputPath));
  return path.join(dir, `${base}_edited.mp4`);
}

// ── FFmpeg ──────────────────────────────────────────────────────────

function parseCommandString(cmd) {
  const parts = [];
  let current = '';
  let inQuote = null;
  for (let i = 0; i < cmd.length; i++) {
    const ch = cmd[i];
    if (inQuote) {
      if (ch === inQuote) inQuote = null;
      else current += ch;
    } else if (ch === '"' || ch === "'") {
      inQuote = ch;
    } else if (ch === ' ') {
      if (current) { parts.push(current); current = ''; }
    } else {
      current += ch;
    }
  }
  if (current) parts.push(current);
  return parts;
}

function runFFmpeg(args, opts = {}) {
  return new Promise((resolve, reject) => {
    console.log('[ffmpeg] Running:', args.slice(0, 6).join(' '), '...');
    execFile(ffmpegPath, args, { timeout: 300000, ...opts }, (error, stdout, stderr) => {
      if (error) reject(new Error(`FFmpeg error: ${stderr || error.message}`));
      else resolve({ stdout, stderr });
    });
  });
}

function executeFFmpegCommand(command) {
  const parts = parseCommandString(command.trim());
  return runFFmpeg(parts.slice(1));
}

// ── Whisper ─────────────────────────────────────────────────────────

function runWhisperTranscription(videoPath) {
  return new Promise(async (resolve, reject) => {
    if (!HAS_WHISPER) {
      reject(new Error('Whisper not installed. Run: npm run setup-whisper'));
      return;
    }

    const tmpDir = os.tmpdir();
    const safe = safeTempName(videoPath);
    const ts = Date.now();
    const wavPath = path.join(tmpDir, `${safe}_${ts}.wav`);
    const srtBase = path.join(tmpDir, `${safe}_${ts}`);
    const srtPath = `${srtBase}.srt`;

    try {
      console.log('[whisper] Extracting audio...');
      await runFFmpeg(['-i', videoPath, '-ar', '16000', '-ac', '1', '-c:a', 'pcm_s16le', '-y', wavPath]);

      console.log('[whisper] Transcribing...');
      await new Promise((res, rej) => {
        execFile(WHISPER_BIN, ['-m', WHISPER_MODEL, '-f', wavPath, '--output-srt', '--output-file', srtBase], {
          timeout: 120000,
          cwd: fs.existsSync(WHISPER_DLL_DIR) ? WHISPER_DLL_DIR : VENDOR_DIR,
        }, (err, stdout, stderr) => {
          if (err) rej(new Error(`Whisper error: ${stderr || err.message}`));
          else res();
        });
      });

      try { fs.unlinkSync(wavPath); } catch {}

      if (!fs.existsSync(srtPath)) {
        reject(new Error('Whisper produced no SRT file.'));
        return;
      }
      console.log('[whisper] Transcription complete:', srtPath);
      resolve(srtPath);
    } catch (err) {
      try { fs.unlinkSync(wavPath); } catch {}
      reject(err);
    }
  });
}

// ── Claude CLI ──────────────────────────────────────────────────────

function askClaude(prompt) {
  return new Promise((resolve, reject) => {
    const claudeBin = getClaudePath();
    console.log('[claude] Asking Claude, prompt length:', prompt.length);
    const child = spawn(claudeBin, ['-p', '--model', 'sonnet'], {
      stdio: ['pipe', 'pipe', 'pipe'],
    });

    child.stdin.write(prompt);
    child.stdin.end();

    let stdout = '';
    let stderr = '';
    let killed = false;

    const timer = setTimeout(() => { killed = true; child.kill('SIGTERM'); }, 90000);
    child.stdout.on('data', (d) => { stdout += d.toString(); });
    child.stderr.on('data', (d) => { stderr += d.toString(); });

    child.on('close', (code) => {
      clearTimeout(timer);
      console.log(`[claude] Exited code=${code}, stdout=${stdout.length}B`);
      if (killed) reject(new Error('Claude timed out after 90 seconds.'));
      else if (stdout.trim()) resolve(stdout);
      else reject(new Error(`Claude returned empty. code=${code} stderr=${stderr.slice(0, 300)}`));
    });

    child.on('error', (err) => {
      clearTimeout(timer);
      reject(new Error(`Failed to launch Claude: ${err.message}`));
    });
  });
}

function extractFFmpegCommand(raw) {
  const codeBlockMatch = raw.match(/```(?:\w*\n)?([\s\S]*?)```/);
  if (codeBlockMatch) {
    const content = codeBlockMatch[1].trim().replace(/\\\n\s*/g, ' ').replace(/\n/g, ' ').trim();
    if (content.startsWith('ffmpeg')) return content;
  }
  for (const line of raw.split('\n').map((l) => l.trim()).filter(Boolean)) {
    if (line.startsWith('ffmpeg ')) return line;
  }
  const stripped = raw.replace(/```[\w]*\n?/g, '').replace(/```/g, '').replace(/`/g, '').trim();
  for (const line of stripped.split('\n').map((l) => l.trim()).filter(Boolean)) {
    if (line.startsWith('ffmpeg ')) return line;
  }
  return null;
}

// ── SRT parsing ─────────────────────────────────────────────────────

function parseSrt(srtContent) {
  const segments = [];
  const blocks = srtContent.trim().split(/\n\s*\n/);
  for (const block of blocks) {
    const lines = block.trim().split('\n');
    if (lines.length < 3) continue;
    const m = lines[1].match(
      /(\d{2}):(\d{2}):(\d{2})[,.](\d{3})\s*-->\s*(\d{2}):(\d{2}):(\d{2})[,.](\d{3})/
    );
    if (!m) continue;
    const start = +m[1] * 3600 + +m[2] * 60 + +m[3] + +m[4] / 1000;
    const end = +m[5] * 3600 + +m[6] * 60 + +m[7] + +m[8] / 1000;
    const text = lines.slice(2).join(' ').trim();
    if (text) segments.push({ start, end, text });
  }
  return segments;
}

// ── ASS subtitle generation (in code — full control) ────────────────

function formatAssTime(sec) {
  const h = Math.floor(sec / 3600);
  const m = Math.floor((sec % 3600) / 60);
  const s = sec % 60;
  return `${h}:${String(m).padStart(2, '0')}:${s.toFixed(2).padStart(5, '0')}`;
}

function generateStyledAss(segments) {
  // PlayRes: 1280x720
  // Position: 60% from top → y = 432.  MarginV is from-bottom for alignment 2.
  // We use \an5 (middle-center) + \pos(640,432) on each line for exact placement.
  //
  // Two visual states achieved with inline overrides:
  //   Normal words:  white text, thin black outline (default style)
  //   Active word:   white text, thick colored border = visible "box" highlight
  //
  // The thick border + colored outline creates a rounded-box look around the word.

  const header = [
    '[Script Info]',
    'ScriptType: v4.00+',
    'PlayResX: 1280',
    'PlayResY: 720',
    'WrapStyle: 0',
    'ScaledBorderAndShadow: yes',
    '',
    '[V4+ Styles]',
    'Format: Name, Fontname, Fontsize, PrimaryColour, SecondaryColour, OutlineColour, BackColour, Bold, Italic, Underline, StrikeOut, ScaleX, ScaleY, Spacing, Angle, BorderStyle, Outline, Shadow, Alignment, MarginL, MarginR, MarginV, Encoding',
    'Style: Default,Arial,28,&H00FFFFFF,&H00FFFFFF,&H00000000,&H00000000,1,0,0,0,100,100,0,0,1,2,0,5,10,10,0,1',
    '',
    '[Events]',
    'Format: Layer, Start, End, Style, Name, MarginL, MarginR, MarginV, Effect, Text',
  ].join('\n') + '\n';

  let events = '';

  for (const seg of segments) {
    const words = seg.text.split(/\s+/).filter(Boolean);
    if (words.length === 0) continue;

    const segDur = seg.end - seg.start;
    const totalChars = words.reduce((s, w) => s + w.length, 0) || 1;

    // Calculate per-word start/end times (proportional to character count)
    let cursor = seg.start;
    const wt = words.map((word) => {
      const dur = Math.max(0.08, (word.length / totalChars) * segDur);
      const obj = { word, start: cursor, end: cursor + dur };
      cursor += dur;
      return obj;
    });

    // One dialogue line per word — full sentence shown, active word gets highlight box
    for (let i = 0; i < wt.length; i++) {
      const startStr = formatAssTime(wt[i].start);
      const endStr = formatAssTime(wt[i].end);

      // Build text: position tag + words with active one highlighted
      // Active word: thick orange border (\xbord8\ybord5) + orange outline color → looks like a colored box
      // \3c = outline colour, \xbord/\ybord = horizontal/vertical border size
      // \1c = primary (text) colour stays white for readability
      let text = '{\\an5\\pos(640,432)}';
      for (let j = 0; j < words.length; j++) {
        if (j > 0) text += ' ';
        if (j === i) {
          text += '{\\1c&H00FFFFFF&\\3c&H000098FF&\\xbord8\\ybord5\\shad0}' + words[j] + '{\\r}';
        } else {
          text += words[j];
        }
      }

      events += `Dialogue: 0,${startStr},${endStr},Default,,0,0,0,,${text}\n`;
    }
  }

  return header + events;
}

// ── Filler word detection ───────────────────────────────────────────

const FILLER_WORDS = new Set(['um', 'uh', 'uhm', 'hmm', 'er', 'erm', 'ah']);

function detectFillersInCode(segments) {
  const fillers = [];
  for (const seg of segments) {
    const words = seg.text.split(/\s+/).filter(Boolean);
    const segDur = seg.end - seg.start;
    const totalChars = words.reduce((s, w) => s + w.length, 0) || 1;

    let cursor = seg.start;
    for (const word of words) {
      const dur = (word.length / totalChars) * segDur;
      const clean = word.replace(/[^a-zA-Z]/g, '').toLowerCase();
      if (FILLER_WORDS.has(clean)) {
        fillers.push({ word: clean, start: cursor, end: cursor + dur });
      }
      cursor += dur;
    }
  }
  return fillers.sort((a, b) => a.start - b.start);
}

async function detectFillersWithClaude(segments) {
  const transcript = segments.map((seg, i) =>
    `[${i}] ${formatAssTime(seg.start)} --> ${formatAssTime(seg.end)}: ${seg.text}`
  ).join('\n');

  const prompt =
    `You are a transcript analyst. Identify ALL filler words/phrases in this transcript.\n\n` +
    `Transcript:\n${transcript}\n\n` +
    `Filler words to find: um, uh, hmm, er, ah, like (ONLY when verbal filler, NOT "I like"), ` +
    `you know, basically, actually, I mean, kind of, sort of, right (only as filler tag).\n\n` +
    `Return ONLY a JSON array. Each entry: {"segmentIndex":0,"wordIndex":2,"word":"um"}\n` +
    `segmentIndex = segment number (0-based), wordIndex = word position in that segment (0-based).\n` +
    `If no fillers found, return: []\n` +
    `Return ONLY the JSON array, nothing else.`;

  const raw = await askClaude(prompt);
  const match = raw.match(/\[[\s\S]*?\]/);
  if (!match) return [];

  const items = JSON.parse(match[0]);
  const fillers = [];

  for (const item of items) {
    const seg = segments[item.segmentIndex];
    if (!seg) continue;
    const words = seg.text.split(/\s+/).filter(Boolean);
    if (item.wordIndex >= words.length) continue;

    const segDur = seg.end - seg.start;
    const totalChars = words.reduce((s, w) => s + w.length, 0) || 1;

    // Calculate the filler word's time position
    let cursor = seg.start;
    for (let w = 0; w < item.wordIndex; w++) {
      cursor += (words[w].length / totalChars) * segDur;
    }
    const fillerDur = (words[item.wordIndex].length / totalChars) * segDur;
    fillers.push({ word: item.word, start: cursor, end: cursor + fillerDur });
  }

  return fillers.sort((a, b) => a.start - b.start);
}

// ── Filler trimming ─────────────────────────────────────────────────

async function trimFillerSegments(videoPath, fillers, outputPath) {
  const sorted = [...fillers].sort((a, b) => a.start - b.start);

  // Build keep-segments (gaps between fillers)
  const keeps = [];
  let cursor = 0;
  for (const f of sorted) {
    if (f.start > cursor + 0.05) {
      keeps.push({ start: cursor, end: f.start });
    }
    cursor = Math.max(cursor, f.end);
  }
  keeps.push({ start: cursor }); // to end of video

  if (keeps.length === 0) throw new Error('No segments to keep after trimming.');

  const filterParts = [];
  const concatInputs = [];

  keeps.forEach((seg, i) => {
    const endClause = seg.end !== undefined ? `:end=${seg.end}` : '';
    filterParts.push(`[0:v]trim=start=${seg.start}${endClause},setpts=PTS-STARTPTS[v${i}]`);
    filterParts.push(`[0:a]atrim=start=${seg.start}${endClause},asetpts=PTS-STARTPTS[a${i}]`);
    concatInputs.push(`[v${i}][a${i}]`);
  });

  const filterComplex = filterParts.join(';') + ';' +
    concatInputs.join('') + `concat=n=${keeps.length}:v=1:a=1[outv][outa]`;

  console.log(`[trim] Keeping ${keeps.length} segments, removing ${fillers.length} fillers`);
  await runFFmpeg([
    '-i', videoPath,
    '-filter_complex', filterComplex,
    '-map', '[outv]', '-map', '[outa]',
    '-c:v', 'libx264', '-c:a', 'aac',
    '-y', outputPath,
  ]);
}

// Adjust segment timestamps and text after filler removal
function adjustSegmentsForTrim(segments, fillers) {
  if (fillers.length === 0) return segments;
  const sorted = [...fillers].sort((a, b) => a.start - b.start);

  function removedBefore(t) {
    let removed = 0;
    for (const f of sorted) {
      if (f.end <= t) removed += (f.end - f.start);
      else if (f.start < t) removed += (t - f.start);
    }
    return removed;
  }

  const adjusted = [];
  for (const seg of segments) {
    const words = seg.text.split(/\s+/).filter(Boolean);
    const segDur = seg.end - seg.start;
    const totalChars = words.reduce((s, w) => s + w.length, 0) || 1;

    // Check each word — keep only non-filler ones
    let cursor = seg.start;
    const kept = [];
    for (const word of words) {
      const dur = (word.length / totalChars) * segDur;
      const mid = cursor + dur / 2;
      const isFiller = sorted.some((f) => mid >= f.start && mid <= f.end);
      if (!isFiller) kept.push(word);
      cursor += dur;
    }

    if (kept.length === 0) continue;

    const newStart = seg.start - removedBefore(seg.start);
    const newEnd = seg.end - removedBefore(seg.end);
    if (newEnd <= newStart) continue;

    adjusted.push({ start: Math.max(0, newStart), end: Math.max(0, newEnd), text: kept.join(' ') });
  }
  return adjusted;
}

// ── Task detection ──────────────────────────────────────────────────

function needsTranscription(prompt) {
  const lower = prompt.toLowerCase();
  return lower.includes('caption') || lower.includes('subtitle') ||
    lower.includes('filler') || lower.includes('transcri');
}

function buildFileList(mediaFiles) {
  let videoIdx = 1, imageIdx = 1;
  const lines = [];
  for (const file of mediaFiles) {
    if (file.type === 'video') lines.push(`- Video ${videoIdx++}: "${file.filePath}"`);
    else lines.push(`- Image ${imageIdx++}: "${file.filePath}"`);
  }
  return lines.join('\n');
}

// ── Main entry point ────────────────────────────────────────────────

async function processVideoEdit(mediaFiles, userPrompt, onProgress) {
  const primaryVideo = mediaFiles.find((f) => f.type === 'video');
  if (!primaryVideo) throw new Error('At least one video file is required.');

  for (const file of mediaFiles) {
    if (!fs.existsSync(file.filePath)) throw new Error(`File not found: ${file.filePath}`);
  }

  // ── Caption / subtitle / filler tasks ──
  if (needsTranscription(userPrompt) && HAS_WHISPER) {
    const tmpDir = os.tmpdir();
    const ts = Date.now();
    const outputPath = buildOutputPath(primaryVideo.filePath);
    const wantsTrim = userPrompt.toLowerCase().includes('filler');

    // Step 1: Whisper transcription → SRT → parsed segments
    console.log('[caption] Step 1/4: Transcribing with Whisper...');
    const srtPath = await runWhisperTranscription(primaryVideo.filePath);
    const srtContent = fs.readFileSync(srtPath, 'utf-8');
    let segments = parseSrt(srtContent);
    console.log('[caption] Got', segments.length, 'segments');

    // Step 2: Detect filler words (Claude for smart detection, fallback to code)
    let fillers = [];
    if (wantsTrim) {
      console.log('[caption] Step 2/4: Detecting filler words...');
      try {
        fillers = await detectFillersWithClaude(segments);
        console.log('[caption] Claude found', fillers.length, 'fillers');
      } catch (e) {
        console.warn('[caption] Claude filler detection failed:', e.message, '— using code fallback');
        fillers = detectFillersInCode(segments);
        console.log('[caption] Code found', fillers.length, 'fillers');
      }
    } else {
      console.log('[caption] Step 2/4: No filler detection needed');
    }

    // Step 3: Trim filler segments from video (if any)
    let videoForCaptions = primaryVideo.filePath;
    if (wantsTrim && fillers.length > 0) {
      console.log(`[caption] Step 3/4: Trimming ${fillers.length} filler segments...`);
      const trimmedPath = path.join(tmpDir, `trimmed_${ts}.mp4`);
      try {
        await trimFillerSegments(primaryVideo.filePath, fillers, trimmedPath);
        videoForCaptions = trimmedPath;
        // Adjust subtitle segments for the trimmed video
        segments = adjustSegmentsForTrim(segments, fillers);
        console.log('[caption] Trimmed video ready,', segments.length, 'adjusted segments');
      } catch (e) {
        console.error('[caption] Trim failed:', e.message, '— using original video');
      }
    } else {
      console.log('[caption] Step 3/4: No trimming needed');
    }

    // Step 4: Generate ASS subtitles (in code) and burn onto video
    console.log('[caption] Step 4/4: Generating styled captions and burning...');
    const assContent = generateStyledAss(segments);
    const assFilename = `captions_${ts}.ass`;
    const assPath = path.join(tmpDir, assFilename);
    fs.writeFileSync(assPath, assContent, 'utf-8');
    console.log('[caption] ASS file:', assPath, '(' + assContent.length + ' chars)');

    try {
      await runFFmpeg([
        '-i', videoForCaptions,
        '-vf', `ass=${assFilename}`,
        '-c:v', 'libx264', '-c:a', 'aac',
        '-y', outputPath,
      ], { cwd: tmpDir });
    } catch (assErr) {
      // Fallback: plain SRT subtitles
      console.error('[caption] ASS burn failed:', assErr.message, '— trying SRT fallback');
      await runFFmpeg([
        '-i', videoForCaptions,
        '-vf', `subtitles=${path.basename(srtPath)}`,
        '-c:v', 'libx264', '-c:a', 'aac', '-y', outputPath,
      ], { cwd: path.dirname(srtPath) });
    }

    // Cleanup
    if (videoForCaptions !== primaryVideo.filePath) {
      try { fs.unlinkSync(videoForCaptions); } catch {}
    }
    try { fs.unlinkSync(assPath); } catch {}

    if (!fs.existsSync(outputPath)) throw new Error('FFmpeg failed to create output.');
    return { success: true, outputPath };
  }

  // ── Non-caption tasks: ask Claude for FFmpeg command ──
  const outputPath = buildOutputPath(primaryVideo.filePath);
  const fileList = buildFileList(mediaFiles);
  const prompt =
    `You are an FFmpeg expert. Output ONLY the raw FFmpeg command, nothing else.\n\n` +
    `Media files:\n${fileList}\n\n` +
    `Task: ${userPrompt}\n\n` +
    `Output path: "${outputPath}"\n` +
    `Rules: Use -y flag. Use libx264/aac codecs. Always output .mp4. ` +
    `Preserve audio unless told otherwise. ` +
    `For multi-file tasks use filter_complex or concat. ` +
    `Output ONLY the ffmpeg command. No explanation, no markdown, no backticks.`;

  const rawOutput = await askClaude(prompt);
  const command = extractFFmpegCommand(rawOutput);

  if (!command) {
    throw new Error(`Claude did not return a valid FFmpeg command.\nResponse: ${rawOutput.slice(0, 400)}`);
  }

  console.log('[edit] FFmpeg command:', command.slice(0, 200));
  await executeFFmpegCommand(command);

  if (!fs.existsSync(outputPath)) throw new Error('FFmpeg failed to create output.');
  return { success: true, outputPath };
}

module.exports = { processVideoEdit };
