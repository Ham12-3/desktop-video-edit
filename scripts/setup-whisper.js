const https = require('https');
const fs = require('fs');
const path = require('path');
const { execSync } = require('child_process');

const VENDOR_DIR = path.join(__dirname, '..', 'vendor', 'whisper');
const MODELS_DIR = path.join(VENDOR_DIR, 'models');

// Whisper.cpp release info — repo moved to ggml-org
const WHISPER_VERSION = '1.8.4';
const WHISPER_BASE_URL = `https://github.com/ggml-org/whisper.cpp/releases/download/v${WHISPER_VERSION}`;

// Model from HuggingFace
const MODEL_URL =
  'https://huggingface.co/ggerganov/whisper.cpp/resolve/main/ggml-tiny.en-q5_1.bin';
const MODEL_FILE = 'ggml-tiny.en-q5_1.bin';

function getPlatformBinary() {
  const platform = process.platform;
  const arch = process.arch;

  if (platform === 'win32') {
    return {
      url: `${WHISPER_BASE_URL}/whisper-bin-x64.zip`,
      binaryName: 'whisper-cli.exe',
      archive: 'zip',
    };
  } else if (platform === 'darwin') {
    // macOS doesn't have prebuilt binaries in this release — fallback to x64 naming
    return {
      url: `${WHISPER_BASE_URL}/whisper-bin-x64.zip`,
      binaryName: 'whisper-cli',
      archive: 'zip',
    };
  } else {
    return {
      url: `${WHISPER_BASE_URL}/whisper-bin-x64.zip`,
      binaryName: 'whisper-cli',
      archive: 'zip',
    };
  }
}

function download(url, destPath) {
  return new Promise((resolve, reject) => {
    console.log(`  Downloading: ${url}`);

    const request = (reqUrl) => {
      const proto = reqUrl.startsWith('https') ? https : require('http');
      proto
        .get(reqUrl, (response) => {
          // Follow redirects
          if (response.statusCode >= 300 && response.statusCode < 400 && response.headers.location) {
            response.resume(); // drain the response
            request(response.headers.location);
            return;
          }

          if (response.statusCode !== 200) {
            response.resume();
            reject(new Error(`HTTP ${response.statusCode} for ${reqUrl}`));
            return;
          }

          // Only create the file once we have a 200 response
          const file = fs.createWriteStream(destPath);
          const total = parseInt(response.headers['content-length'] || '0', 10);
          let downloaded = 0;

          response.on('data', (chunk) => {
            downloaded += chunk.length;
            if (total > 0) {
              const pct = ((downloaded / total) * 100).toFixed(1);
              process.stdout.write(`\r  Progress: ${pct}% (${(downloaded / 1048576).toFixed(1)} MB)`);
            }
          });

          response.pipe(file);
          file.on('finish', () => {
            file.close();
            console.log('');
            resolve();
          });
          file.on('error', (err) => {
            file.close();
            if (fs.existsSync(destPath)) fs.unlinkSync(destPath);
            reject(err);
          });
        })
        .on('error', (err) => {
          if (fs.existsSync(destPath)) fs.unlinkSync(destPath);
          reject(err);
        });
    };

    request(url);
  });
}

function extractZip(zipPath, destDir) {
  console.log('  Extracting archive...');
  if (process.platform === 'win32') {
    execSync(
      `powershell -Command "Expand-Archive -Path '${zipPath}' -DestinationPath '${destDir}' -Force"`,
      { stdio: 'inherit' }
    );
  } else {
    execSync(`unzip -o "${zipPath}" -d "${destDir}"`, { stdio: 'inherit' });
  }
}

async function main() {
  console.log('=== Whisper.cpp Setup ===\n');

  // Create directories
  fs.mkdirSync(VENDOR_DIR, { recursive: true });
  fs.mkdirSync(MODELS_DIR, { recursive: true });

  const { url, binaryName } = getPlatformBinary();
  const binaryPath = path.join(VENDOR_DIR, binaryName);

  // Download binary if not present
  if (fs.existsSync(binaryPath)) {
    console.log(`[OK] Binary already exists: ${binaryPath}`);
  } else {
    console.log('[1/2] Downloading whisper.cpp binary...');
    const archivePath = path.join(VENDOR_DIR, 'whisper-cli.zip');
    await download(url, archivePath);

    extractZip(archivePath, VENDOR_DIR);
    fs.unlinkSync(archivePath);

    // Make binary executable on Unix
    if (process.platform !== 'win32' && fs.existsSync(binaryPath)) {
      fs.chmodSync(binaryPath, 0o755);
    }

    if (fs.existsSync(binaryPath)) {
      console.log(`[OK] Binary installed: ${binaryPath}`);
    } else {
      // The zip may contain the binary in a subdirectory — search for it
      const files = fs.readdirSync(VENDOR_DIR, { recursive: true });
      const found = files.find(
        (f) => path.basename(f.toString()) === binaryName
      );
      if (found) {
        const foundPath = path.join(VENDOR_DIR, found.toString());
        fs.renameSync(foundPath, binaryPath);
        if (process.platform !== 'win32') fs.chmodSync(binaryPath, 0o755);
        console.log(`[OK] Binary found and moved to: ${binaryPath}`);
      } else {
        console.error('[ERROR] Could not find whisper binary after extraction.');
        console.error('  Available files:', files.join(', '));
        process.exit(1);
      }
    }
  }

  // Download model if not present
  const modelPath = path.join(MODELS_DIR, MODEL_FILE);
  if (fs.existsSync(modelPath)) {
    console.log(`[OK] Model already exists: ${modelPath}`);
  } else {
    console.log('\n[2/2] Downloading whisper tiny.en model (quantized)...');
    await download(MODEL_URL, modelPath);
    console.log(`[OK] Model installed: ${modelPath}`);
  }

  console.log('\n=== Setup complete! ===');
}

main().catch((err) => {
  console.error('Setup failed:', err.message);
  process.exit(1);
});
